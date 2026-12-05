-- ECONOMÍA DE LA VITRINA: el protector de racha, aplicado (E12). Un protector
-- guardado (0080/0081) cubre una falta de los últimos 7 días: ese día no corta
-- la racha, pero tampoco suma presente ni puntos de presente.
-- Spec: docs/gamificacion-visual/ECONOMIA-SPEC.md. Tasks:
-- docs/gamificacion-visual/ECONOMIA-TASKS.md (E12).
--
-- Antes de aplicar: npm run backup (docs/guias/BACKUP.md). Necesita 0081.
-- Orden: backup, `npx supabase db push --remote`, tests/verificarProtector.sql
-- (y verificarPuntos, verificarTienda) y recién después el código que llama a
-- esto.
--
-- Son datos de menores. Mismas reglas que 0080 y 0081: nada nuevo con grants
-- sobre tablas; usar_protector corre como dueño, arranca por mi_jugador() y no
-- recibe ningún jugador del cliente.
--
-- Decisiones que quedan a la vista:
--   * La falta sigue siendo falta: carta_asistencia_dias (y con ella la CON de
--     la carta, que es presentes sobre tomados) no cambia. Sólo las cuentas de
--     RACHA leen racha_dias, donde un día cubierto vale null («no corta»), como
--     un día sin tomar: puntos_rachas (los puntos de racha cada 5) y la edición
--     «En llamas» de carta_edicion.
--   * mi_asistencia() suma `cubierto` a cada día: el cliente arma la racha con
--     la misma regla (src/data/constancia.js y puntos.js, `cubierto` no corta).
--   * Al cubrir una falta vieja, los presentes de después pueden pasar por un
--     múltiplo de 5 que antes no contaban: usar_protector acredita esos puntos
--     de racha en el momento (mismo motivo y referencia que puntos_acreditar,
--     así no se duplican nunca). No se quita nada de lo ya acreditado.
--   * Un día cubierto es por jugador y fecha (índice único), sin importar en
--     cuántos planteles se tomó ese día: la racha es una sola.
--
-- Los valores fijos (7 días, los errores) los espeja src/data/economia.js:
-- tests/contratoProtector.test.js compara.

do $$
begin
  if to_regprocedure('public.comprar(text, text, text)') is null
     or to_regclass('public.protector_racha') is null
     or to_regprocedure('public.puntos_rachas(uuid, date)') is null then
    raise exception '0083 necesita 0081 aplicada.';
  end if;
end $$;


/* =====================================================================
   1. Un día cubierto, uno solo por jugador
   ===================================================================== */

create unique index protector_racha_dia_cubierto
  on protector_racha (jugador_id, usado_en) where usado_en is not null;

comment on table protector_racha is
  'Protectores de racha de cada jugador (máximo 2 guardados). Cerrada a todos: los escriben la ruleta y la Tienda (0081) y los gasta usar_protector (0083): usado_en es la falta que cubrió. v0083.';


/* =====================================================================
   2. Los días para la racha
   ===================================================================== */

-- carta_asistencia_dias con los días cubiertos por un protector en null: no
-- suman ni cortan. Sólo para contar rachas (la asistencia sigue diciendo
-- falta). Interna: no se otorga a nadie.
create function racha_dias(p_jugador uuid, p_desde date, p_hasta date)
returns table (fecha date, vino boolean)
language sql
stable
set search_path = ''
as $fn$
  select d.fecha,
         case
           when d.vino is false and exists (
             select 1 from public.protector_racha p
             where p.jugador_id = p_jugador and p.usado_en = d.fecha) then null
           else d.vino
         end
  from public.carta_asistencia_dias(p_jugador, p_desde, p_hasta) d;
$fn$;

-- La de 0073 leyendo racha_dias: un día cubierto no corta.
create or replace function puntos_rachas(p_jugador uuid, p_hasta date)
returns table (fecha date, racha integer)
language sql
stable
set search_path = ''
as $fn$
  select x.fecha, x.racha::integer
  from (
    select g.fecha, g.vino,
           count(*) filter (where g.vino) over (partition by g.tramo order by g.fecha) as racha
    from (
      select d.fecha, d.vino,
             count(*) filter (where not d.vino) over (order by d.fecha) as tramo
      from public.racha_dias(p_jugador, date '1900-01-01', p_hasta) d
      where d.vino is not null
    ) g
  ) x
  where x.vino;
$fn$;

-- La de 0073 con la racha de «En llamas» leyendo racha_dias. El resto, igual.
create or replace function carta_edicion(p_jugador uuid, p_lunes date)
returns text
language plpgsql
stable
set search_path = ''
as $fn$
declare
  c_edicion_racha constant integer := 10;
  c_edicion_reconocimientos constant integer := 3;

  v_fin date := p_lunes + 6;
  v_reconocimientos integer;
  v_racha integer;
begin
  select count(*) into v_reconocimientos
  from public.reconocimiento_entrenamiento r
  where r.jugador_id = p_jugador and r.fecha between p_lunes and v_fin;
  if v_reconocimientos >= c_edicion_reconocimientos then
    return 'destacado';
  end if;

  -- Los presentes seguidos desde el último día tomado hacia atrás, hasta la
  -- primera falta sin cubrir (asistenciaSeguida de src/data/constancia.js).
  select count(*) into v_racha
  from (
    select bool_or(not d.vino) over (order by d.fecha desc) as cortada
    from public.racha_dias(p_jugador, date '1900-01-01', v_fin) d
    where d.vino is not null
  ) x
  where not x.cortada;
  if v_racha >= c_edicion_racha then
    return 'en_llamas';
  end if;

  if exists (
    select 1
    from public.lesion l
    where l.jugador_id = p_jugador and l.hasta is not null
      and (select min(d.fecha)
           from public.carta_asistencia_dias(p_jugador, l.hasta, v_fin) d
           where d.vino is true) between p_lunes and v_fin
  ) then
    return 'volvio';
  end if;

  if exists (select 1 from public.puntos_marcas(p_jugador, p_lunes, v_fin)) then
    return 'record';
  end if;

  return null;
end;
$fn$;

-- Las faltas que puede cubrir hoy: días de los últimos 7 (hoy incluido, hora
-- de Argentina) con ausente o justificada (vino false: un día lesionado no es
-- falta) y sin cubrir. Interna.
create function protector_faltas_cubribles(p_jugador uuid, p_hoy date)
returns table (fecha date)
language sql
stable
set search_path = ''
as $fn$
  select d.fecha
  from public.racha_dias(p_jugador, p_hoy - 6, p_hoy) d
  where d.vino is false
  order by d.fecha;
$fn$;


/* =====================================================================
   3. mi_asistencia(), con los días cubiertos
   ===================================================================== */

-- La de 0069 con `cubierto` en cada día: true si un protector cubrió esa
-- falta. `vino` no cambia (sigue false). `create or replace` conserva los
-- permisos de 0068.
create or replace function mi_asistencia()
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
             'fecha', d.fecha, 'vino', d.vino,
             'cubierto', d.vino is false and exists (
               select 1 from public.protector_racha p
               where p.jugador_id = v_jugador and p.usado_en = d.fecha))
           order by d.fecha)
    from (
      select e.fecha,
             case
               when bool_or(a.estado = 'presente') then true
               when exists (select 1 from public.lesion l
                            where l.jugador_id = v_jugador and l.desde <= e.fecha
                              and (l.hasta is null or e.fecha < l.hasta)) then null
               when bool_or(a.estado in ('ausente', 'justificada')) then false
               else null
             end as vino
      from public.entrenamiento e
      left join public.asistencia a
        on a.entrenamiento_id = e.id and a.jugador_id = v_jugador
      where e.hubo
        and e.fecha <= v_hoy
        and e.fecha >= (v_hoy - interval '12 months')::date
        and exists (select 1 from public.pertenencia pe
                    where pe.jugador_id = v_jugador and pe.plantel_id = e.plantel_id
                      and (pe.hasta is null or pe.hasta >= e.fecha)
                      -- Antes de su alta, sólo si el profe lo tomó ese día.
                      and (pe.desde <= e.fecha or exists (
                        select 1 from public.asistencia a2
                        where a2.entrenamiento_id = e.id and a2.jugador_id = v_jugador)))
      group by e.fecha
    ) d
  ), '[]'::jsonb);
end;
$fn$;


/* =====================================================================
   4. La Tienda, con las faltas cubribles
   ===================================================================== */

-- La de 0081 con `faltasCubribles`: las fechas (AAAA-MM-DD) que puede cubrir
-- hoy. A la cuenta de prueba también se le muestran (usar_protector no le
-- escribe nada). El resto, igual.
create or replace function tienda_estado()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  c_max_protectores constant integer := 2;
  v_jugador uuid := public.mi_jugador();
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_lunes date := date_trunc('week', (now() at time zone 'America/Argentina/Buenos_Aires')::date::timestamp)::date;
  v_prueba boolean;
begin
  if v_jugador is null then
    return null;
  end if;
  v_prueba := public.es_cuenta_de_prueba(v_jugador);
  return jsonb_build_object(
    'saldo', coalesce((select sum(m.puntos) from public.movimiento_puntos m where m.jugador_id = v_jugador), 0),
    'protectores', (select count(*) from public.protector_racha p where p.jugador_id = v_jugador and p.usado_en is null),
    'maxProtectores', c_max_protectores,
    'faltasCubribles', coalesce((
      select jsonb_agg(f.fecha order by f.fecha) from public.protector_faltas_cubribles(v_jugador, v_hoy) f
    ), '[]'::jsonb),
    'buffs', coalesce((
      select jsonb_agg(jsonb_build_object('tipo', b.tipo, 'hasta', b.hasta, 'sobresRestantes', b.sobres_restantes)
                       order by b.creado_en)
      from public.buff_jugador b
      where b.jugador_id = v_jugador
        and ((b.tipo = 'puntos_x2' and v_hoy between b.desde and b.hasta)
             or (b.tipo = 'suerte_epica_x2' and b.sobres_restantes > 0))
    ), '[]'::jsonb),
    'sobresSinAbrir', (select count(*) from public.sobre_jugador s where s.jugador_id = v_jugador and s.abierto_en is null),
    'rotacion', coalesce((
      select jsonb_agg(jsonb_build_object(
               'tipo', r.tipo, 'id', r.id, 'variante', r.variante, 'rareza', r.rareza, 'precio', r.precio,
               'loTenes', not v_prueba and case when r.variante = 'holo' then public.tiene_holo(v_jugador, r.id)
                                                else public.coleccion_tiene(v_jugador, r.tipo, r.id) end)
             order by r.lugar)
      from public.tienda_rotacion(v_jugador, v_lunes) r
    ), '[]'::jsonb),
    'sobres', (
      select jsonb_agg(jsonb_build_object('calidad', u.calidad, 'precio', public.economia_precio('sobre', u.calidad, 'normal'))
                       order by u.n)
      from unnest(array['bronce', 'plata', 'oro', 'club', 'leyenda']) with ordinality as u(calidad, n)
    ),
    'protector', jsonb_build_object('precio', public.economia_precio('protector', null, 'normal'), 'max', c_max_protectores),
    'lunes', v_lunes,
    'cierraEn', ((v_lunes + 7)::timestamp at time zone 'America/Argentina/Buenos_Aires'),
    'dePrueba', v_prueba
  );
end;
$fn$;


/* =====================================================================
   5. Usar un protector
   ===================================================================== */

-- Cubre la falta de p_fecha con el protector guardado más viejo. Devuelve
-- { fecha, protectores (los que le quedan), puntos (de racha acreditados al
-- cubrir), dePrueba }. Errores con código (P0001), antes de tocar nada:
--   FECHA_INVALIDA  sin fecha, futura o de antes de los últimos 7 días
--   YA_CUBIERTO     ese día ya lo cubrió un protector
--   NO_HAY_FALTA    ese día no tuvo ausente ni justificada (o no se tomó)
--   SIN_PROTECTOR   no tiene ninguno guardado
-- La cuenta de prueba valida fecha y falta y no escribe nada. Null si quien
-- llama no es un jugador con cuenta vigente.
create function usar_protector(p_fecha date)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $fn$
declare
  c_dias_para_cubrir constant integer := 7;
  c_racha_cada constant integer := 5;
  v_jugador uuid := public.mi_jugador();
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_prueba boolean;
  v_protector uuid;
  v_puntos integer := 0;
begin
  if v_jugador is null then
    return null;
  end if;
  -- El mismo candado que comprar y la ruleta: el protector que compra y el que
  -- gasta no se cruzan.
  perform pg_advisory_xact_lock(hashtextextended('economia:' || v_jugador::text, 0));
  v_prueba := public.es_cuenta_de_prueba(v_jugador);

  if p_fecha is null or p_fecha > v_hoy or p_fecha < v_hoy - (c_dias_para_cubrir - 1) then
    raise exception 'FECHA_INVALIDA' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.protector_racha p where p.jugador_id = v_jugador and p.usado_en = p_fecha) then
    raise exception 'YA_CUBIERTO' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.protector_faltas_cubribles(v_jugador, v_hoy) f where f.fecha = p_fecha) then
    raise exception 'NO_HAY_FALTA' using errcode = 'P0001';
  end if;

  if v_prueba then
    return jsonb_build_object('fecha', p_fecha, 'protectores', 0, 'puntos', 0, 'dePrueba', true);
  end if;

  select p.id into v_protector
  from public.protector_racha p
  where p.jugador_id = v_jugador and p.usado_en is null
  order by p.creado_en, p.id
  limit 1;
  if v_protector is null then
    raise exception 'SIN_PROTECTOR' using errcode = 'P0001';
  end if;

  update public.protector_racha set usado_en = p_fecha where id = v_protector;

  -- Los presentes de después de la falta que ahora llegan a un múltiplo de 5
  -- (mismo motivo y referencia que puntos_acreditar: nunca se duplican).
  insert into public.movimiento_puntos (club_id, jugador_id, fecha, motivo, referencia, puntos)
  select j.club_id, v_jugador, r.fecha, 'racha', to_char(r.fecha, 'YYYY-MM-DD'), public.puntos_por_motivo('racha')
  from public.puntos_rachas(v_jugador, v_hoy) r
  join public.jugador j on j.id = v_jugador
  where r.fecha > p_fecha and r.racha % c_racha_cada = 0
  on conflict (jugador_id, motivo, referencia) do nothing;
  get diagnostics v_puntos = row_count;

  return jsonb_build_object(
    'fecha', p_fecha,
    'protectores', (select count(*) from public.protector_racha p where p.jugador_id = v_jugador and p.usado_en is null),
    'puntos', v_puntos * public.puntos_por_motivo('racha'),
    'dePrueba', false
  );
end;
$fn$;


/* =====================================================================
   6. Permisos de ejecución
   ===================================================================== */

revoke execute on function racha_dias(uuid, date, date)                   from public, anon, authenticated;
revoke execute on function protector_faltas_cubribles(uuid, date)         from public, anon, authenticated;
-- create or replace conserva los permisos de puntos_rachas y carta_edicion
-- (internas), mi_asistencia y tienda_estado (authenticated).

revoke execute on function usar_protector(date)                           from public, anon;
grant execute on function usar_protector(date)                            to authenticated;
