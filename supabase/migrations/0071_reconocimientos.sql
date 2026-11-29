-- RECONOCIMIENTOS DEL PROFE Y MISIONES DEL JUGADOR: el profe deja
-- reconocimientos rápidos de un entrenamiento («gran defensa hoy») y el
-- jugador lee los suyos y sus misiones evaluadas, que alimentan las stats TAC
-- y ACT de su carta. Spec:
-- docs/superpowers/specs/2026-11-29-vitrina-fase-1-design.md (§0071). Plan:
-- docs/superpowers/plans/2026-11-29-vitrina-fase-1.md (task 2).
--
-- Antes de aplicar: npm run backup (docs/guias/BACKUP.md). Orden: backup,
-- `npx supabase db push`, tests/verificarReconocimientos.sql y recién después
-- el código que lee estas funciones. Rollback (sólo base local): tests/rollback0071.sql.
--
-- Son datos de menores:
--   * reconocimiento_entrenamiento la lee el cuerpo técnico con la misma regla
--     que asistencia_ver (0064): puede_ver_plantel del plantel de la fila. El
--     coordinador puro no lee ninguna fila (regla de 0018); familias, nada.
--   * Se escribe por guardar_reconocimientos(), que reemplaza el día entero de
--     un plantel en una transacción, como guardar_asistencia (0066). Es la
--     puerta por la que entrará la nota rápida procesada con IA (origen 'ia'):
--     el modelo propone, pero lo que entra pasa por las mismas reglas que lo
--     que carga el profe a mano. Los puntos de cada tipo no viven acá: los
--     fija la lista de src/data/reconocimientos.js en la fase 2.
--   * El jugador no tiene grants sobre la tabla (no es entrenador de nadie:
--     la policy no le muestra filas). Lee lo suyo por mis_reconocimientos(),
--     que NUNCA devuelve quién lo escribió ni de dónde vino.
--   * mis_misiones() le devuelve sus misiones ya evaluadas de 0055, sin el
--     comentario del profe ni quién la evaluó.
--   * A diferencia de practica_jugador (0068), un reconocimiento es del profe,
--     como la asistencia: no se borra al cerrarse la cuenta del chico.
--
-- La lista de `tipo` la espeja TIPOS_DE_RECONOCIMIENTO y la de `origen`,
-- ORIGENES_DE_RECONOCIMIENTO, en src/data/reconocimientos.js; el largo de
-- `mensaje`, LIMITE.mensajeReconocimiento en src/data/limites.js
-- (tests/contratoReconocimientos.test.js y tests/contratoLimites.test.js las
-- comparan).

do $$
begin
  if to_regclass('public.mision_jugador') is null or to_regclass('public.previa_partido') is null then
    raise exception '0071 necesita 0055 aplicada (no existen mision_jugador ni previa_partido).';
  end if;
  if to_regprocedure('public.mi_jugador()') is null then
    raise exception '0071 necesita 0030 aplicada (no existe mi_jugador()).';
  end if;
  if to_regprocedure('public.puede_ver_plantel(uuid)') is null
     or to_regprocedure('public.puede_escribir_plantel(uuid)') is null then
    raise exception '0071 necesita 0016 aplicada (no existen puede_ver_plantel ni puede_escribir_plantel).';
  end if;
  if to_regclass('public.pertenencia') is null then
    raise exception '0071 necesita la tabla pertenencia.';
  end if;
end $$;


/* =====================================================================
   1. reconocimiento_entrenamiento
   ===================================================================== */

create table reconocimiento_entrenamiento (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references club(id),
  plantel_id uuid not null,
  jugador_id uuid not null,
  -- El día del entrenamiento. No hace falta que exista la fila de
  -- `entrenamiento`: el profe puede reconocer sin haber tomado asistencia.
  fecha date not null,
  -- Lista cerrada: la carta y la fase 2 (puntos) cuentan por tipo, así que
  -- sumar uno es una decisión de diseño y pasa por una migración.
  tipo text not null check (tipo in (
    'defensa', 'esfuerzo', 'companerismo', 'concentracion', 'liderazgo', 'mejora')),
  -- Una línea opcional para el chico. Null, nunca ''.
  mensaje text check (char_length(mensaje) <= 140),
  -- 'ia' = vino de la nota rápida procesada con IA (todavía no existe). Es
  -- procedencia, no permiso: el profe que guarda es el responsable igual.
  origen text not null default 'profe' check (origen in ('profe', 'ia')),
  creado_por uuid not null default auth.uid() references auth.users(id),
  creado_en timestamptz not null default now(),
  -- Un reconocimiento de cada tipo por chico y día, aunque esté en dos
  -- planteles: dos «esfuerzo» el mismo día no dicen más que uno.
  unique (jugador_id, fecha, tipo),
  constraint reconocimiento_mensaje_no_vacio check (mensaje is null or btrim(mensaje) <> ''),
  foreign key (club_id, plantel_id) references plantel (club_id, id),
  foreign key (club_id, jugador_id) references jugador (club_id, id)
);

create index reconocimiento_plantel_fecha_idx on reconocimiento_entrenamiento (plantel_id, fecha);
create index reconocimiento_club_id_idx on reconocimiento_entrenamiento (club_id);

-- La autoría y la fecha de carga las pone el servidor. Una fila no se edita:
-- corregir un día es volver a guardarlo entero (guardar_reconocimientos borra
-- y vuelve a insertar). Sin grant de update, esto sólo frena al service role.
create function sellar_reconocimiento()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if tg_op = 'UPDATE' then
    raise exception 'RECONOCIMIENTO_INMUTABLE' using errcode = 'P0001';
  end if;
  if new.fecha > (now() at time zone 'America/Argentina/Buenos_Aires')::date then
    raise exception 'FECHA_FUTURA' using errcode = 'P0001';
  end if;
  new.creado_por := auth.uid();
  new.creado_en := now();
  return new;
end;
$fn$;

create trigger reconocimiento_sellar
  before insert or update on reconocimiento_entrenamiento
  for each row execute function sellar_reconocimiento();

alter table reconocimiento_entrenamiento enable row level security;

-- Como asistencia_ver: sin rama del coordinador. El jugador y la familia no
-- son entrenadores de ningún plantel, así que tampoco ven filas.
create policy reconocimiento_ver on reconocimiento_entrenamiento
  for select using (puede_ver_plantel(plantel_id));

-- Como asistencia_crear: el chico tiene que haber estado en el plantel ese
-- día (no mira desde; sí que no se haya ido antes de la fecha).
create policy reconocimiento_crear on reconocimiento_entrenamiento
  for insert with check (
    puede_escribir_plantel(plantel_id)
    and exists (
      select 1 from pertenencia pe
      where pe.plantel_id = reconocimiento_entrenamiento.plantel_id
        and pe.jugador_id = reconocimiento_entrenamiento.jugador_id
        and (pe.hasta is null or pe.hasta >= reconocimiento_entrenamiento.fecha)));

-- Se borra para reemplazar el día. No es memoria institucional: es un gesto
-- del profe, y uno puesto al chico equivocado se tiene que poder sacar.
create policy reconocimiento_borrar on reconocimiento_entrenamiento
  for delete using (puede_escribir_plantel(plantel_id));

-- Supabase concede ALL por defecto sobre tablas nuevas (ver 0017): se revoca
-- todo y se concede lo mínimo, por columna. Autoría y fecha de carga, nunca;
-- sin update.
revoke all on reconocimiento_entrenamiento from public, anon, authenticated;
grant select, delete on reconocimiento_entrenamiento to authenticated;
grant insert (club_id, plantel_id, jugador_id, fecha, tipo, mensaje, origen)
  on reconocimiento_entrenamiento to authenticated;

comment on table reconocimiento_entrenamiento is
  'Reconocimiento del profe a un chico en un entrenamiento: tipo de lista cerrada, mensaje opcional (≤ 140), origen profe/ia. Uno por chico, día y tipo. La lee el cuerpo técnico del plantel (no el coordinador puro); se escribe por guardar_reconocimientos; el jugador lee lo suyo por mis_reconocimientos(), sin autor. v0071.';


/* =====================================================================
   2. guardar_reconocimientos(): lo llama el profe
   ===================================================================== */

-- Reemplaza los reconocimientos de un plantel en un día por los que vienen,
-- en una transacción: con el wifi del gimnasio, medio día guardado sería un
-- chico reconocido y otro no sin saber por qué. p_filas es
-- [{ jugadorId, tipo, mensaje?, origen? }]; [] vacía el día. Reintentar deja
-- lo mismo. Devuelve cuántos quedaron guardados.
--
-- Errores con código (P0001), antes de tocar nada: SIN_PERMISO (no escribe
-- ese plantel), FECHA_INVALIDA (sin fecha), FECHA_FUTURA, FILAS_INVALIDAS (no
-- es una lista) y JUGADOR_FUERA_DEL_PLANTEL (un chico sin pertenencia en ese
-- plantel ese día). Un tipo o un mensaje fuera de regla los frenan los checks.
--
-- Si el chico ya tiene ese tipo ese día por otro plantel suyo, no se duplica:
-- queda el que entró primero y no cuenta en lo que devuelve.
--
-- security invoker: RLS como un insert directo, igual que guardar_asistencia.
create function guardar_reconocimientos(p_plantel_id uuid, p_fecha date, p_filas jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $fn$
declare
  v_club_id uuid;
  v_filas jsonb := coalesce(p_filas, '[]'::jsonb);
  v_guardados integer := 0;
  v_n integer;
  f jsonb;
begin
  -- Explícito y no sólo RLS: sin esto, un payload vacío de alguien sin el
  -- plantel no diría nada, y uno lleno contestaría un error de policy.
  if not public.puede_escribir_plantel(p_plantel_id) then
    raise exception 'SIN_PERMISO' using errcode = 'P0001';
  end if;
  if p_fecha is null then
    raise exception 'FECHA_INVALIDA' using errcode = 'P0001';
  end if;
  if p_fecha > (now() at time zone 'America/Argentina/Buenos_Aires')::date then
    raise exception 'FECHA_FUTURA' using errcode = 'P0001';
  end if;
  if jsonb_typeof(v_filas) <> 'array' then
    raise exception 'FILAS_INVALIDAS' using errcode = 'P0001';
  end if;

  -- Todos antes de borrar nada: un chico ajeno no deja el día a medias.
  if exists (
    select 1 from jsonb_array_elements(v_filas) as x(fila)
    where not exists (
      select 1 from public.pertenencia pe
      where pe.plantel_id = p_plantel_id
        and pe.jugador_id = (x.fila->>'jugadorId')::uuid
        and (pe.hasta is null or pe.hasta >= p_fecha))
  ) then
    raise exception 'JUGADOR_FUERA_DEL_PLANTEL' using errcode = 'P0001';
  end if;

  select pl.club_id into v_club_id from public.plantel pl where pl.id = p_plantel_id;

  delete from public.reconocimiento_entrenamiento r
  where r.plantel_id = p_plantel_id and r.fecha = p_fecha;

  for f in select * from jsonb_array_elements(v_filas)
  loop
    insert into public.reconocimiento_entrenamiento (club_id, plantel_id, jugador_id, fecha, tipo, mensaje, origen)
    values (v_club_id, p_plantel_id, (f->>'jugadorId')::uuid, p_fecha, f->>'tipo',
            nullif(btrim(f->>'mensaje'), ''), coalesce(nullif(f->>'origen', ''), 'profe'))
    on conflict (jugador_id, fecha, tipo) do nothing;
    get diagnostics v_n = row_count;
    v_guardados := v_guardados + v_n;
  end loop;

  return v_guardados;
end;
$fn$;


/* =====================================================================
   3. mis_reconocimientos(): lo que lee el jugador
   ===================================================================== */

-- [{ fecha, tipo, mensaje }] de los últimos 12 meses, más nuevos primero.
-- Nunca quién lo escribió, de qué plantel ni si vino de la IA: la Vitrina dice
-- «del profe», y alcanza. Null (no []) sin cuenta de jugador vigente.
create function mis_reconocimientos()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_jugador uuid := public.mi_jugador();
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  if v_jugador is null then
    return null;
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object('fecha', r.fecha, 'tipo', r.tipo, 'mensaje', r.mensaje)
                     order by r.fecha desc, r.tipo)
    from public.reconocimiento_entrenamiento r
    where r.jugador_id = v_jugador
      and r.fecha >= (v_hoy - interval '12 months')::date
  ), '[]'::jsonb);
end;
$fn$;


/* =====================================================================
   4. mis_misiones(): sus misiones evaluadas
   ===================================================================== */

-- [{ fecha, estado, metrica, valor, texto }] de sus misiones ya evaluadas
-- (estado no null) de los últimos 12 meses, más nuevas primero. fecha es la
-- de la previa. Una misión es con número (metrica + valor) o con texto: lo
-- otro sale null. Sin el comentario del profe ni quién la evaluó. Null (no [])
-- sin cuenta de jugador vigente.
create function mis_misiones()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_jugador uuid := public.mi_jugador();
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  if v_jugador is null then
    return null;
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
                       'fecha', p.fecha, 'estado', m.estado,
                       'metrica', m.metrica, 'valor', m.valor, 'texto', m.texto)
                     order by p.fecha desc, m.orden)
    from public.mision_jugador m
    join public.previa_partido p on p.id = m.previa_id
    where m.jugador_id = v_jugador
      and m.estado is not null
      and p.fecha >= (v_hoy - interval '12 months')::date
  ), '[]'::jsonb);
end;
$fn$;


/* =====================================================================
   5. Permisos de ejecución
   ===================================================================== */

-- La de sellado es del disparador: nadie la llama.
revoke execute on function sellar_reconocimiento()                     from public, anon, authenticated;

revoke execute on function guardar_reconocimientos(uuid, date, jsonb)  from public, anon;
revoke execute on function mis_reconocimientos()                       from public, anon;
revoke execute on function mis_misiones()                              from public, anon;

grant execute on function guardar_reconocimientos(uuid, date, jsonb)   to authenticated;
grant execute on function mis_reconocimientos()                        to authenticated;
grant execute on function mis_misiones()                               to authenticated;
