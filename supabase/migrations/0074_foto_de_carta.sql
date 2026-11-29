-- FOTO DE LA CARTA: el jugador sube una foto suya para la carta de la Vitrina;
-- el profe del plantel la ve y la puede sacar. Spec:
-- docs/superpowers/specs/2026-11-29-carta-con-foto-design.md (§2 y §3). Plan:
-- docs/superpowers/plans/2026-11-29-vitrina-fase-2a.md (task 13).
--
-- Antes de aplicar: npm run backup (docs/guias/BACKUP.md). Orden: backup,
-- `npx supabase db push`, tests/verificarFoto.sql y recién después el código
-- que sube fotos (task 14). Rollback (sólo base local): tests/rollback0074.sql.
-- La limpieza de archivos: docs/guias/FOTOS-DE-CARTA.md.
--
-- Es la foto de un menor. Las reglas se hacen cumplir acá, no en la pantalla:
--   * Bucket PRIVADO `fotos-de-carta` (public = false: sin URL pública; se lee
--     con enlaces firmados), sólo image/webp, tope 300 KB. Ruta
--     <club_id>/<jugador_id>.webp: la columna `ruta` es generada, nadie la elige.
--   * foto_de_carta: una fila por jugador. Sin grants ni policies (patrón de
--     movimiento_puntos, 0073): la escriben subir_mi_foto() y
--     sacar_foto_de_carta(), que corren como dueño. Un sello frena aunque
--     escriba el service role.
--   * Las policies de storage.objects leen esa tabla por dos helpers security
--     definer (foto_de_carta_puede_ver, foto_de_carta_puede_subir) que sólo
--     devuelven un booleano sobre una ruta, para quien llama.
--   * Ver: el chico (mi_jugador(), 0030) y el entrenador vigente de un plantel
--     donde el chico tiene pertenencia vigente (puede_ver_plantel, 0018). El
--     coordinador puro no (0018), anon no, otro profe no. Sin pertenencia
--     vigente (dejó el club) nadie la ve, ni él. Sacada, nadie.
--   * Escribir el archivo: sólo el chico, en su ruta, en los MINUTOS_PARA_SUBIR
--     que le abre subir_mi_foto(). Nadie borra desde la app (sin policy de
--     delete): la limpieza la hace el club con fotos_de_carta_para_borrar().
--
-- Decisiones que no están en la spec y quedan acá a la vista:
--   * La subida es en dos pasos: subir_mi_foto() chequea el plazo y abre una
--     ventana de 15 minutos (ventana_hasta); en esa ventana el celular sube el
--     archivo a su ruta (con upsert: puede reintentar si se corta). El cambio
--     cuenta desde ese momento (subida_en). Si la ventana se cierra sin archivo
--     nuevo, el cambio no cuenta: subir_mi_foto() vuelve a dejar.
--   * Un archivo sólo se ve si es posterior a la última subida_en: si el profe
--     sacó una foto y el chico abre otra ventana pero no llega a subir, la
--     sacada no vuelve a aparecer. Durante su ventana, el chico ve su propio
--     archivo viejo (lo necesita el upsert); el profe, no.
--   * Una foto nueva deja sin efecto la sacada anterior (sacada_en/por vuelven
--     a null): la fila es la foto vigente, no un historial.
--   * sacar_foto_de_carta la puede llamar el entrenador que ESCRIBE en un
--     plantel del chico (puede_escribir_plantel): el coordinador puro, no.
--
-- El plazo, el tope, el tipo, el bucket y la ventana los espejan
-- DIAS_ENTRE_CAMBIOS, TOPE_KB, TIPO_DE_FOTO, BUCKET_DE_FOTOS y
-- MINUTOS_PARA_SUBIR de src/data/fotoDeCarta.js; tests/contratoFoto.test.js
-- compara.

do $$
begin
  if to_regprocedure('public.mi_jugador()') is null
     or to_regprocedure('public.puede_ver_plantel(uuid)') is null
     or to_regprocedure('public.puede_escribir_plantel(uuid)') is null then
    raise exception '0074 necesita 0018 y 0030 aplicadas (mi_jugador, puede_ver_plantel, puede_escribir_plantel).';
  end if;
  if to_regclass('storage.objects') is null or to_regclass('storage.buckets') is null then
    raise exception '0074 necesita Supabase Storage (no existen storage.objects ni storage.buckets).';
  end if;
end $$;


/* =====================================================================
   1. El bucket privado
   ===================================================================== */

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos-de-carta', 'fotos-de-carta', false, 300 * 1024, array['image/webp']);


/* =====================================================================
   2. foto_de_carta: la foto vigente de cada chico
   ===================================================================== */

create table foto_de_carta (
  jugador_id uuid primary key,
  club_id uuid not null references club(id),
  ruta text generated always as (club_id::text || '/' || jugador_id::text || '.webp') stored,
  -- Cuándo cuenta el último cambio (lo pone el servidor).
  subida_en timestamptz not null default now(),
  -- Hasta cuándo el chico puede escribir el archivo; null fuera de una subida.
  ventana_hasta timestamptz,
  -- Si el profe la sacó: quién y cuándo (lo pone el servidor).
  sacada_por uuid references auth.users(id),
  sacada_en timestamptz,
  foreign key (club_id, jugador_id) references jugador (club_id, id)
);

create index foto_de_carta_club_id_idx on foto_de_carta (club_id);
create unique index foto_de_carta_ruta_idx on foto_de_carta (ruta);

-- Los tiempos y la autoría los pone el servidor, nunca lo que llegue en la
-- sentencia. Tres movimientos posibles, uno por sentencia:
--   * alta, cambio de subida_en o sacada_en de algo a null: una subida nueva
--     (abre la ventana y deja sin efecto una sacada anterior; el archivo viejo
--     no reaparece porque es anterior a la subida nueva);
--   * sacada_en de null a algo: el profe la saca (cierra la ventana);
--   * nada más: el chico y el club no cambian, la ventana y la autoría no se
--     tocan a mano.
create function sellar_foto_de_carta()
returns trigger
language plpgsql
set search_path = ''
as $fn$
declare
  c_minutos_para_subir constant integer := 15;
begin
  if tg_op = 'UPDATE' then
    if new.jugador_id is distinct from old.jugador_id or new.club_id is distinct from old.club_id then
      raise exception 'FOTO_INMUTABLE' using errcode = 'P0001';
    end if;
    if new.subida_en is distinct from old.subida_en
       or (old.sacada_en is not null and new.sacada_en is null) then
      null;  -- una subida nueva: se sella abajo como un alta
    elsif old.sacada_en is null and new.sacada_en is not null then
      new.sacada_en := now();
      new.sacada_por := auth.uid();
      new.ventana_hasta := null;
      return new;
    elsif new.ventana_hasta is distinct from old.ventana_hasta
          or new.sacada_por is distinct from old.sacada_por
          or new.sacada_en is distinct from old.sacada_en then
      raise exception 'FOTO_INMUTABLE' using errcode = 'P0001';
    else
      return new;
    end if;
  end if;

  new.subida_en := now();
  new.ventana_hasta := now() + make_interval(mins => c_minutos_para_subir);
  new.sacada_en := null;
  new.sacada_por := null;
  return new;
end;
$fn$;

create trigger foto_de_carta_sellar
  before insert or update on foto_de_carta
  for each row execute function sellar_foto_de_carta();

alter table foto_de_carta enable row level security;
revoke all on foto_de_carta from public, anon, authenticated;
-- Sin grant y sin policy a propósito. Las funciones de abajo corren como dueño.

comment on table foto_de_carta is
  'La foto vigente de la carta de cada jugador (el archivo vive en el bucket privado fotos-de-carta, en `ruta`). Cerrada a todos: la escriben subir_mi_foto (el chico, una vez cada 180 días) y sacar_foto_de_carta (el profe del plantel); la leen las policies de storage.objects por foto_de_carta_puede_ver/puede_subir. v0074.';


/* =====================================================================
   3. Los helpers de las policies de storage.objects
   ===================================================================== */

-- Si quien llama puede LEER el archivo `p_ruta` cuya última escritura fue
-- `p_cambiado_en`: la foto no está sacada, el archivo es posterior a la última
-- subida, el chico tiene pertenencia vigente, y quien llama es el chico o el
-- entrenador vigente de uno de esos planteles. Sólo un booleano.
--
-- security definer porque la tabla está cerrada y la llama la policy con el
-- rol authenticated. search_path vacío, todo calificado.
create function foto_de_carta_puede_ver(p_ruta text, p_cambiado_en timestamptz)
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select exists (
    select 1
    from public.foto_de_carta f
    where f.ruta = p_ruta
      and f.sacada_en is null
      and p_cambiado_en >= f.subida_en
      and exists (
        select 1
        from public.pertenencia pe
        where pe.jugador_id = f.jugador_id and pe.club_id = f.club_id and pe.hasta is null
          and (f.jugador_id = public.mi_jugador() or public.puede_ver_plantel(pe.plantel_id))
      )
  );
$fn$;

-- Si quien llama puede ESCRIBIR el archivo `p_ruta` ahora: es su ruta, tiene
-- pertenencia vigente, la foto no está sacada y está dentro de la ventana que
-- le abrió subir_mi_foto(). Sólo un booleano.
create function foto_de_carta_puede_subir(p_ruta text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select exists (
    select 1
    from public.foto_de_carta f
    where f.ruta = p_ruta
      and f.jugador_id = public.mi_jugador()
      and f.sacada_en is null
      and f.ventana_hasta is not null and now() < f.ventana_hasta
      and exists (
        select 1 from public.pertenencia pe
        where pe.jugador_id = f.jugador_id and pe.club_id = f.club_id and pe.hasta is null
      )
  );
$fn$;


/* =====================================================================
   4. Las policies de storage.objects (sólo este bucket)
   ===================================================================== */

-- Leer (también lo que pide un enlace firmado): quien puede ver, o el chico
-- durante su ventana (el upsert de Storage necesita ver la fila que pisa).
create policy fotos_de_carta_ver on storage.objects
  for select to authenticated
  using (
    bucket_id = 'fotos-de-carta'
    and (public.foto_de_carta_puede_ver(name, coalesce(updated_at, created_at))
         or public.foto_de_carta_puede_subir(name))
  );

create policy fotos_de_carta_subir on storage.objects
  for insert to authenticated
  with check (bucket_id = 'fotos-de-carta' and public.foto_de_carta_puede_subir(name));

create policy fotos_de_carta_reemplazar on storage.objects
  for update to authenticated
  using (bucket_id = 'fotos-de-carta' and public.foto_de_carta_puede_subir(name))
  with check (bucket_id = 'fotos-de-carta' and public.foto_de_carta_puede_subir(name));

-- Sin policy de delete a propósito: nadie borra desde la app. La limpieza
-- (sacadas, reemplazadas, de quien dejó el club) la hace el club con
-- fotos_de_carta_para_borrar() y el panel de Storage.


/* =====================================================================
   5. Lo que se otorga: el chico y el profe
   ===================================================================== */

-- La llama la Vitrina cuando el chico confirma la foto, justo antes de subir
-- el archivo. No recibe nada del cliente: el chico, el club y la ruta salen de
-- la base. Devuelve { ruta, subidaEn, ventanaHasta, proximoCambio } (la fecha
-- del próximo cambio, hora de Argentina). Idempotente dentro de la ventana:
-- llamar otra vez devuelve la misma.
--
-- Errores con código (P0001): SIN_CUENTA (sin cuenta de jugador vigente),
-- FUERA_DEL_CLUB (sin pertenencia vigente), FOTO_EN_PLAZO (no pasaron 180 días
-- desde el último cambio que llegó a tener archivo; detail = la fecha del
-- próximo cambio).
create function subir_mi_foto()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $fn$
declare
  c_dias_entre_cambios constant integer := 180;
  v_jugador uuid := public.mi_jugador();
  v_club uuid;
  v_foto public.foto_de_carta;
begin
  if v_jugador is null then
    raise exception 'SIN_CUENTA' using errcode = 'P0001';
  end if;

  select j.club_id into v_club from public.jugador j where j.id = v_jugador;
  if not exists (
    select 1 from public.pertenencia pe
    where pe.jugador_id = v_jugador and pe.club_id = v_club and pe.hasta is null
  ) then
    raise exception 'FUERA_DEL_CLUB' using errcode = 'P0001';
  end if;

  select * into v_foto from public.foto_de_carta f where f.jugador_id = v_jugador for update;

  if found and v_foto.sacada_en is null then
    if v_foto.ventana_hasta is not null and now() < v_foto.ventana_hasta then
      null;  -- ya tiene la ventana abierta: la misma, sin estirarla
    elsif v_foto.subida_en + make_interval(days => c_dias_entre_cambios) > now()
          and exists (
            select 1 from storage.objects o
            where o.bucket_id = 'fotos-de-carta' and o.name = v_foto.ruta
              and coalesce(o.updated_at, o.created_at) >= v_foto.subida_en
          ) then
      raise exception 'FOTO_EN_PLAZO' using errcode = 'P0001',
        detail = to_char((v_foto.subida_en + make_interval(days => c_dias_entre_cambios))
                         at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD');
    else
      update public.foto_de_carta f set subida_en = now()
      where f.jugador_id = v_jugador
      returning * into v_foto;
    end if;
  elsif found then
    -- La sacó el profe: puede subir otra en el momento.
    update public.foto_de_carta f set subida_en = now(), sacada_en = null
    where f.jugador_id = v_jugador
    returning * into v_foto;
  else
    insert into public.foto_de_carta (jugador_id, club_id)
    values (v_jugador, v_club)
    returning * into v_foto;
  end if;

  return jsonb_build_object(
    'ruta', v_foto.ruta,
    'subidaEn', v_foto.subida_en,
    'ventanaHasta', v_foto.ventana_hasta,
    'proximoCambio', to_char((v_foto.subida_en + make_interval(days => c_dias_entre_cambios))
                             at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD')
  );
end;
$fn$;

-- La llama el profe desde la ficha del chico cuando la foto no corresponde.
-- Desde ese momento nadie la ve y el chico puede subir otra en el momento. El
-- archivo queda hasta la limpieza. Devuelve true si había una foto vigente para
-- sacar, false si no (ya sacada o nunca subida).
--
-- Error con código (P0001), antes de tocar nada: SIN_PERMISO (quien llama no
-- escribe en ningún plantel donde el chico tenga pertenencia vigente: otro
-- profe, coordinador puro, el propio chico, anon).
create function sacar_foto_de_carta(p_jugador_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $fn$
begin
  if not exists (
    select 1 from public.pertenencia pe
    where pe.jugador_id = p_jugador_id and pe.hasta is null
      and public.puede_escribir_plantel(pe.plantel_id)
  ) then
    raise exception 'SIN_PERMISO' using errcode = 'P0001';
  end if;

  update public.foto_de_carta f set sacada_en = now()
  where f.jugador_id = p_jugador_id and f.sacada_en is null;
  return found;
end;
$fn$;


/* =====================================================================
   6. La limpieza de archivos (la corre el club)
   ===================================================================== */

-- Los archivos del bucket que ya no ve nadie y hay que borrar desde el panel
-- de Storage (Supabase no deja borrar storage.objects desde SQL):
--   sin_ficha       un archivo sin fila en foto_de_carta;
--   sacada          el profe la sacó;
--   fuera_del_club  el chico no tiene ninguna pertenencia vigente;
--   reemplazada     el archivo es anterior a la última subida y la ventana ya
--                   se cerró (abrió una subida y no llegó a subir).
-- Sólo service role (el SQL Editor corre como dueño). Guía:
-- docs/guias/FOTOS-DE-CARTA.md.
create function fotos_de_carta_para_borrar()
returns table (ruta text, motivo text)
language sql
stable
security definer
set search_path = ''
as $fn$
  select o.name,
         case
           when f.jugador_id is null then 'sin_ficha'
           when f.sacada_en is not null then 'sacada'
           when not exists (
             select 1 from public.pertenencia pe
             where pe.jugador_id = f.jugador_id and pe.club_id = f.club_id and pe.hasta is null
           ) then 'fuera_del_club'
           else 'reemplazada'
         end
  from storage.objects o
  left join public.foto_de_carta f on f.ruta = o.name
  where o.bucket_id = 'fotos-de-carta'
    and (
      f.jugador_id is null
      or f.sacada_en is not null
      or not exists (
        select 1 from public.pertenencia pe
        where pe.jugador_id = f.jugador_id and pe.club_id = f.club_id and pe.hasta is null
      )
      or (coalesce(o.updated_at, o.created_at) < f.subida_en
          and (f.ventana_hasta is null or now() >= f.ventana_hasta))
    )
  order by o.name;
$fn$;


/* =====================================================================
   7. Permisos de ejecución
   ===================================================================== */

-- El sello no se otorga a nadie.
revoke execute on function sellar_foto_de_carta()                         from public, anon, authenticated;

-- Los helpers de las policies: authenticated los tiene que poder ejecutar
-- (la policy corre con su rol). Sólo dicen sí o no sobre una ruta.
revoke execute on function foto_de_carta_puede_ver(text, timestamptz)     from public, anon;
revoke execute on function foto_de_carta_puede_subir(text)                from public, anon;
grant execute on function foto_de_carta_puede_ver(text, timestamptz)      to authenticated;
grant execute on function foto_de_carta_puede_subir(text)                 to authenticated;

-- La limpieza: sólo el service role.
revoke execute on function fotos_de_carta_para_borrar()                   from public, anon, authenticated;
grant execute on function fotos_de_carta_para_borrar()                    to service_role;

revoke execute on function subir_mi_foto()                                from public, anon;
revoke execute on function sacar_foto_de_carta(uuid)                      from public, anon;
grant execute on function subir_mi_foto()                                 to authenticated;
grant execute on function sacar_foto_de_carta(uuid)                       to authenticated;
