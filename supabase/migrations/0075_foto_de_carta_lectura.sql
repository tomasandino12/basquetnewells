-- FOTO DE LA CARTA, LECTURA: cierra los dos huecos que dejó 0074 para la
-- pantalla de subir (task 14). Plan: docs/superpowers/plans/2026-11-29-vitrina-fase-2a.md
-- (task 13b). Spec: docs/superpowers/specs/2026-11-29-carta-con-foto-design.md §2.
--
--   * mi_foto_de_carta(): el chico mira si tiene foto y desde cuándo la puede
--     cambiar, SIN abrir una subida (subir_mi_foto() abre la ventana: sirve
--     para subir, no para mirar).
--   * fotos_del_plantel(p_plantel_id): el profe sabe qué chicos del plantel
--     tienen foto sin pedir enlaces firmados a ciegas. Sólo el booleano: la
--     ruta no sale de acá (el enlace firmado se pide sólo para mostrarla, y lo
--     filtran las policies de 0074).
--
-- Se aplica junto con 0074 en un solo `db push`, con backup antes
-- (docs/guias/BACKUP.md). Verificación: tests/verificarFoto.sql (casos 12 y
-- 13). Rollback (sólo base local): tests/rollback0075.sql.
--
-- "Tiene foto" es lo mismo que en 0074 deja ver el archivo: fila sin sacar, el
-- chico con pertenencia vigente en el club de la foto y un archivo posterior a
-- la última subida_en (una subida que no llegó a tener archivo no cuenta). Lo
-- cuenta UN helper interno, foto_de_carta_vigente, para que las dos funciones
-- no se separen. 0074 no se toca (ya está escrita y probada): sus helpers de
-- las policies siguen con su propia copia de la regla, y verificarFoto.sql
-- compara las dos (caso 13).
--
-- El plazo (c_dias_entre_cambios = 180) espeja DIAS_ENTRE_CAMBIOS de
-- src/data/fotoDeCarta.js y el de subir_mi_foto() (0074);
-- tests/contratoFoto.test.js compara los tres.

do $$
begin
  if to_regclass('public.foto_de_carta') is null
     or to_regprocedure('public.subir_mi_foto()') is null then
    raise exception '0075 necesita 0074 aplicada antes (foto_de_carta, subir_mi_foto).';
  end if;
end $$;


/* =====================================================================
   1. La regla de "tiene foto" (interna)
   ===================================================================== */

-- Si el chico tiene una foto que hoy se ve: no sacada, con pertenencia vigente
-- en el club de la foto y con archivo posterior a la última subida. No mira
-- quién llama: eso lo hacen las dos de abajo antes de llamarla.
create function foto_de_carta_vigente(p_jugador_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select exists (
    select 1
    from public.foto_de_carta f
    where f.jugador_id = p_jugador_id
      and f.sacada_en is null
      and exists (
        select 1 from public.pertenencia pe
        where pe.jugador_id = f.jugador_id and pe.club_id = f.club_id and pe.hasta is null
      )
      and exists (
        select 1 from storage.objects o
        where o.bucket_id = 'fotos-de-carta' and o.name = f.ruta
          and coalesce(o.updated_at, o.created_at) >= f.subida_en
      )
  );
$fn$;


/* =====================================================================
   2. mi_foto_de_carta(): el chico mira la suya
   ===================================================================== */

-- { tieneFoto, subidaEn, proximoCambio }. subidaEn: desde cuándo cuenta la
-- foto que tiene (null si no tiene). proximoCambio: la fecha (AAAA-MM-DD, hora
-- de Argentina, la misma cuenta y el mismo formato que el detail de
-- FOTO_EN_PLAZO) desde la que la puede cambiar; null si la puede cambiar ya.
-- Es null exactamente cuando subir_mi_foto() no diría FOTO_EN_PLAZO: sin foto
-- (nunca subió, la sacó el profe o la subida no llegó a tener archivo),
-- pasados los 180 días, o con la ventana de subida abierta (puede volver a
-- subir el archivo hasta que se cierre). Sin pertenencia vigente: tieneFoto
-- false y proximoCambio null; subir_mi_foto() dirá FUERA_DEL_CLUB.
--
-- No abre nada ni escribe nada. Null sin cuenta de jugador vigente, como las
-- otras del jugador.
create function mi_foto_de_carta()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  c_dias_entre_cambios constant integer := 180;
  v_jugador uuid := public.mi_jugador();
  v_foto public.foto_de_carta;
  v_tiene boolean := false;
begin
  if v_jugador is null then
    return null;
  end if;

  select * into v_foto from public.foto_de_carta f where f.jugador_id = v_jugador;
  if found then
    v_tiene := public.foto_de_carta_vigente(v_jugador);
  end if;

  return jsonb_build_object(
    'tieneFoto', v_tiene,
    'subidaEn', case when v_tiene then v_foto.subida_en end,
    'proximoCambio', case
      when v_tiene
           and not (v_foto.ventana_hasta is not null and now() < v_foto.ventana_hasta)
           and v_foto.subida_en + make_interval(days => c_dias_entre_cambios) > now()
      then to_char((v_foto.subida_en + make_interval(days => c_dias_entre_cambios))
                   at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD')
    end
  );
end;
$fn$;


/* =====================================================================
   3. fotos_del_plantel(): el profe sabe quién tiene
   ===================================================================== */

-- [{ jugadorId, tieneFoto }] de los chicos con pertenencia vigente en el
-- plantel. Sin la ruta ni las fechas: para verla, la pantalla pide el enlace
-- firmado de ese chico. Null a quien no es entrenador vigente del plantel (el
-- coordinador puro no ve datos individuales, 0018), como puntos_del_plantel.
create function fotos_del_plantel(p_plantel_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
begin
  if not public.puede_ver_plantel(p_plantel_id) then
    return null;
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object('jugadorId', k.jugador_id,
                                        'tieneFoto', public.foto_de_carta_vigente(k.jugador_id))
                     order by k.jugador_id)
    from (
      select distinct pe.jugador_id
      from public.pertenencia pe
      where pe.plantel_id = p_plantel_id and pe.hasta is null
    ) k
  ), '[]'::jsonb);
end;
$fn$;


/* =====================================================================
   4. Permisos de ejecución
   ===================================================================== */

-- La interna no se otorga a nadie: la llaman las dos de abajo, como dueño.
revoke execute on function foto_de_carta_vigente(uuid)                    from public, anon, authenticated;

revoke execute on function mi_foto_de_carta()                             from public, anon;
revoke execute on function fotos_del_plantel(uuid)                        from public, anon;
grant execute on function mi_foto_de_carta()                              to authenticated;
grant execute on function fotos_del_plantel(uuid)                         to authenticated;
