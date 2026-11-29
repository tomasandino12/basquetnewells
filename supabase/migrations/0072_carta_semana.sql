-- CARTA SEMANAL: la carta de la Vitrina progresa durante años y la calcula la
-- base. Spec: docs/superpowers/specs/2026-11-29-vitrina-fase-2a-design.md
-- («Carta que progresa» y «Base de datos»). Plan:
-- docs/superpowers/plans/2026-11-29-vitrina-fase-2a.md (task 2).
--
-- Antes de aplicar: npm run backup (docs/guias/BACKUP.md). Orden: backup,
-- `npx supabase db push`, tests/verificarCarta.sql y recién después el código
-- que lee estas funciones. Rollback (sólo base local): tests/rollback0072.sql.
--
-- Qué hace: cada lunes se cierra la semana anterior. Las fuentes del chico dan,
-- por stat, un esfuerzo de 0 a 1; el esfuerzo se acumula como experiencia (xp) y
-- subir un punto desde `v` cuesta 1 + (v − 40) / 15 semanas de esfuerzo
-- completo. Como mucho +1 por stat y por semana, y nunca baja. Todos arrancan
-- en 40. Es la misma cuenta que src/data/carta.js (esfuerzoCon … avanzarSemana,
-- edicionDeSemana): ahí se prueba con un fixture, acá con tests/verificarCarta.sql
-- y el MISMO fixture (tests/fixtures/sintetico/carta-semanas.json), y
-- tests/contratoCarta.test.js compara las constantes y los cortes. Si una
-- constante cambia, cambia en los dos lados. Esta SQL es la que manda: la
-- hace la base para que nadie se ponga 99 desde el navegador y para que sea la
-- misma carta en cualquier celular.
--
-- Son datos de menores. Las reglas se hacen cumplir acá, no en la pantalla:
--   * carta_semana NO tiene grants ni policies: nadie la lee ni la escribe
--     directo, ni el jugador ni el cuerpo técnico ni el coordinador (patrón de
--     practica_jugador, 0068). Una fila sólo la inserta carta_procesar_semanas
--     (interna), y un trigger de sellado frena lo que no puede pasar aunque
--     alguien escriba con service role: semana que no es lunes ni futura,
--     stats que bajan o suben más de un punto por semana, filas que se editan
--     (sólo `edicion`, que la va a completar 0073 con el «Récord»).
--   * El jugador la lee por actualizar_mi_carta(): no recibe nada del cliente,
--     arranca por mi_jugador() (0030) y devuelve null a quien no tiene cuenta
--     de jugador vigente (profe, coordinador y familia). Procesa las semanas
--     cerradas que faltan y devuelve la carta y la anterior.
--   * El profe lee la carta ACTUAL de los chicos de su plantel por
--     carta_de_mis_jugadores(): null a quien no es entrenador vigente del
--     plantel (el coordinador puro no ve datos individuales, 0018). Sin la
--     xp: es el detalle del chico.
--   * Las fuentes son las mismas que la fase 1 (mis_asistencia 0069,
--     mis_practicas 0068, mis_recursos 0069, mi_progreso 0030…0050,
--     mis_repasos 0070, mis_reconocimientos y mis_misiones 0071), leídas de las
--     tablas y de TODO el historial del chico (no sólo 12 semanas).
--   * Todo lo que lee se compara con el propio chico: nada de rankings ni
--     promedios del plantel.
--
-- Decisiones que no están en la spec y quedan acá a la vista:
--   * El alta del chico en el club es su primera `pertenencia.desde`; la
--     primera semana a procesar es la de ese día. Tope de 520 semanas hacia
--     atrás (10 años): un `desde` mal cargado no puede disparar miles de pasos.
--   * `edicion` en 0072 sólo conoce «destacado», «en_llamas» y «volvio». El
--     «Récord» necesita los márgenes de error de las marcas personales, que
--     define 0073 (puntos): ahí se reemplaza carta_edicion. El check ya los
--     admite a los cuatro.
--   * carta_semana no se borra sola cuando el chico se queda sin pertenencia o
--     sin cuenta (a diferencia de practica_jugador, 0068): un cambio de
--     categoría cierra una pertenencia antes de abrir la otra y borraría años
--     de carta. Si Tomás quiere que se borre al irse del club, es otra
--     migración con su propia regla.
--
-- La lista de `edicion` la espeja ORDEN_DE_EDICIONES de src/data/carta.js.

do $$
begin
  if to_regprocedure('public.mi_jugador()') is null then
    raise exception '0072 necesita 0030 aplicada (no existe mi_jugador()).';
  end if;
  if to_regprocedure('public.puede_ver_plantel(uuid)') is null then
    raise exception '0072 necesita 0016 aplicada (no existe puede_ver_plantel).';
  end if;
  if to_regclass('public.entrenamiento') is null or to_regclass('public.asistencia') is null
     or to_regclass('public.lesion') is null then
    raise exception '0072 necesita 0064 aplicada (no existen entrenamiento, asistencia ni lesion).';
  end if;
  if to_regclass('public.practica_jugador') is null or not exists (
       select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'practica_jugador' and column_name = 'acerto') then
    raise exception '0072 necesita 0070 aplicada (practica_jugador sin el tipo jugada).';
  end if;
  if to_regclass('public.reconocimiento_entrenamiento') is null then
    raise exception '0072 necesita 0071 aplicada (no existe reconocimiento_entrenamiento).';
  end if;
  if to_regclass('public.mision_jugador') is null or to_regclass('public.previa_partido') is null then
    raise exception '0072 necesita 0055 aplicada (no existen mision_jugador ni previa_partido).';
  end if;
  if to_regclass('public.medicion_salto') is null or to_regclass('public.medicion_sprint') is null
     or to_regclass('public.medicion_yoyo') is null then
    raise exception '0072 necesita 0043, 0048 y 0049 aplicadas (no existen medicion_salto, medicion_sprint ni medicion_yoyo).';
  end if;
end $$;


/* =====================================================================
   1. La tabla: cerrada a todos
   ===================================================================== */

create table carta_semana (
  jugador_id uuid not null,
  club_id uuid not null references club(id),
  -- El lunes de la semana CERRADA que esta fila resume (lunes a domingo).
  lunes date not null,
  -- Las seis stats al cerrar esa semana, de 40 a 99. Arrancan en 40.
  con smallint not null check (con between 40 and 99),
  tec smallint not null check (tec between 40 and 99),
  tir smallint not null check (tir between 40 and 99),
  tac smallint not null check (tac between 40 and 99),
  fis smallint not null check (fis between 40 and 99),
  act smallint not null check (act between 40 and 99),
  -- La experiencia que sobra en cada stat hacia su próximo punto:
  -- { "CON": 0.5, "TEC": 0, … }. Redondeada a 6 decimales en cada paso.
  xp jsonb not null,
  -- La edición especial de esa semana (el marco y la etiqueta de la carta), o
  -- null. Orden de rareza: destacado, en_llamas, volvio, record.
  edicion text check (edicion in ('destacado', 'en_llamas', 'volvio', 'record')),
  calculado_en timestamptz not null default now(),
  primary key (jugador_id, lunes),
  constraint carta_lunes_es_lunes check (extract(isodow from lunes) = 1),
  constraint carta_xp_forma check (jsonb_typeof(xp) = 'object' and xp ?& array['CON', 'TEC', 'TIR', 'TAC', 'FIS', 'ACT']),
  foreign key (club_id, jugador_id) references jugador (club_id, id)
);

create index carta_semana_club_id_idx on carta_semana (club_id);

alter table carta_semana enable row level security;
revoke all on carta_semana from public, anon, authenticated;
-- Sin grant y sin policy a propósito. Las funciones de abajo corren como dueño
-- de la tabla.

-- Defensa en profundidad: nadie la escribe directo, pero si algún día alguien lo
-- hace por error (service role, SQL Editor), el sello frena lo que no puede
-- pasar. La fila de una semana no se edita: sólo `edicion`. Una carta nunca
-- baja y sube como mucho un punto por stat y por semana (comparada con la
-- fila anterior, sea o no la de la semana de al lado).
create function sellar_carta_semana()
returns trigger
language plpgsql
set search_path = ''
as $fn$
declare
  v_ant public.carta_semana%rowtype;
  v_semanas integer;
begin
  if tg_op = 'UPDATE' then
    if (new.jugador_id, new.club_id, new.lunes, new.con, new.tec, new.tir, new.tac, new.fis, new.act, new.xp, new.calculado_en)
       is distinct from
       (old.jugador_id, old.club_id, old.lunes, old.con, old.tec, old.tir, old.tac, old.fis, old.act, old.xp, old.calculado_en) then
      raise exception 'CARTA_INMUTABLE' using errcode = 'P0001';
    end if;
    return new;
  end if;

  if new.lunes > (now() at time zone 'America/Argentina/Buenos_Aires')::date then
    raise exception 'FECHA_FUTURA' using errcode = 'P0001';
  end if;
  new.calculado_en := now();

  select * into v_ant
  from public.carta_semana c
  where c.jugador_id = new.jugador_id and c.lunes < new.lunes
  order by c.lunes desc
  limit 1;
  if found then
    v_semanas := (new.lunes - v_ant.lunes) / 7;
    if new.con < v_ant.con or new.con > v_ant.con + v_semanas
       or new.tec < v_ant.tec or new.tec > v_ant.tec + v_semanas
       or new.tir < v_ant.tir or new.tir > v_ant.tir + v_semanas
       or new.tac < v_ant.tac or new.tac > v_ant.tac + v_semanas
       or new.fis < v_ant.fis or new.fis > v_ant.fis + v_semanas
       or new.act < v_ant.act or new.act > v_ant.act + v_semanas then
      raise exception 'CARTA_FUERA_DE_REGLA' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$fn$;

create trigger carta_semana_sellar
  before insert or update on carta_semana
  for each row execute function sellar_carta_semana();

comment on table carta_semana is
  'La carta de la Vitrina al cerrar cada semana (lunes a domingo): seis stats de 40 a 99, la xp hacia el próximo punto y la edición especial. Cerrada a todos: la escribe carta_procesar_semanas (interna) y se lee por actualizar_mi_carta (el jugador) y carta_de_mis_jugadores (el profe, sin xp). Nunca baja y sube como mucho 1 por stat y semana. v0072.';


/* =====================================================================
   2. La calidad (Bronce … Leyenda): los cortes
   ===================================================================== */

-- Los mismos cortes que CORTES_DE_CALIDAD de src/data/calidad.js (tests/
-- contratoCarta.test.js los compara). Por debajo del primero, Bronce I.
create function carta_calidad(p_ovr integer)
returns jsonb
language sql
immutable
set search_path = ''
as $fn$
  select coalesce((
    select jsonb_build_object('calidad', c.calidad, 'division', c.division)
    from (values
      (40, 'bronce', 1),
      (45, 'bronce', 2),
      (50, 'bronce', 3),
      (55, 'plata', 1),
      (59, 'plata', 2),
      (63, 'plata', 3),
      (67, 'oro', 1),
      (71, 'oro', 2),
      (75, 'oro', 3),
      (80, 'club', null::integer),
      (90, 'leyenda', null::integer)
    ) as c(desde, calidad, division)
    where c.desde <= p_ovr
    order by c.desde desc
    limit 1
  ), jsonb_build_object('calidad', 'bronce', 'division', 1));
$fn$;


/* =====================================================================
   3. Las fuentes: la asistencia por día
   ===================================================================== */

-- Un renglón por día con práctica entre p_desde y p_hasta: `vino` true, false o
-- null (null es «no se tomó» o «pausa por lesión»: ni suma ni corta la racha).
-- La misma regla de cada día que mi_asistencia() (0068, con la pertenencia de
-- 0069), sin el límite de 12 meses. En orden:
--   1. presente en alguno                  -> true
--   2. lesionado ese día                   -> null (hasta es el día del alta: ya no cuenta)
--   3. ausente o justificada en alguno     -> false
--   4. nada de lo anterior                 -> null
-- Interna: no se otorga a nadie. Sólo la llaman las funciones de abajo, que
-- corren como dueño.
create function carta_asistencia_dias(p_jugador uuid, p_desde date, p_hasta date)
returns table (fecha date, vino boolean)
language sql
stable
set search_path = ''
as $fn$
  select e.fecha,
         case
           when bool_or(a.estado = 'presente') then true
           when exists (select 1 from public.lesion l
                        where l.jugador_id = p_jugador and l.desde <= e.fecha
                          and (l.hasta is null or e.fecha < l.hasta)) then null
           when bool_or(a.estado in ('ausente', 'justificada')) then false
           else null
         end
  from public.entrenamiento e
  left join public.asistencia a
    on a.entrenamiento_id = e.id and a.jugador_id = p_jugador
  where e.hubo
    and e.fecha >= p_desde
    and e.fecha <= p_hasta
    and exists (select 1 from public.pertenencia pe
                where pe.jugador_id = p_jugador and pe.plantel_id = e.plantel_id
                  and (pe.hasta is null or pe.hasta >= e.fecha)
                  -- Antes de su alta, sólo si el profe lo tomó ese día.
                  and (pe.desde <= e.fecha or exists (
                    select 1 from public.asistencia a2
                    where a2.entrenamiento_id = e.id and a2.jugador_id = p_jugador)))
  group by e.fecha;
$fn$;


/* =====================================================================
   4. El esfuerzo de una semana, por stat
   ===================================================================== */

-- { "CON": 0–1, "TEC": …, "TIR": …, "TAC": …, "FIS": …, "ACT": … } de la semana
-- que arranca en p_lunes (lunes a domingo). Es esfuerzoCon … esfuerzoAct de
-- src/data/carta.js, una por una; las constantes de abajo las compara
-- tests/contratoCarta.test.js. Sin dato esa semana es 0 (la stat no avanza y
-- tampoco baja). La base siempre puede leer sus fuentes, así que no hay el
-- `null` de «no se pudo leer» que tiene JS.
-- Interna: no se otorga a nadie.
create function carta_esfuerzos(p_jugador uuid, p_lunes date)
returns jsonb
language plpgsql
stable
set search_path = ''
as $fn$
declare
  c_tec_objetivo_por_defecto constant integer := 2;
  c_umbral_intentos constant integer := 10;
  c_tir_objetivo constant numeric := 0.7;
  c_tac_peso_mision constant integer := 2;
  c_tac_meta_semanal constant integer := 3;
  c_fis_meta_mejora constant integer := 12;
  c_g constant numeric := 9.81;
  c_act_peso_reconocimiento constant integer := 3;
  c_act_peso_mision constant integer := 2;
  c_act_peso_rutina constant integer := 1;
  c_act_meta_semanal constant integer := 3;
  c_estado_mision_lograda constant text := 'logrado';

  v_fin date := p_lunes + 6;
  v_con numeric;
  v_tec numeric;
  v_tir numeric;
  v_tac numeric;
  v_fis numeric;
  v_act numeric;
  v_practicables integer;
  v_frecuencia integer;
  v_dias integer;
  v_anotados numeric;
  v_intentos numeric;
  v_repasos integer;
  v_logradas integer;
  v_reconocimientos integer;
  v_rutina boolean;
begin
  -- CON: presentes sobre días con asistencia tomada esa semana.
  select coalesce((count(*) filter (where d.vino))::numeric
                  / nullif(count(*) filter (where d.vino is not null), 0), 0)
  into v_con
  from public.carta_asistencia_dias(p_jugador, p_lunes, v_fin) d;

  -- TEC: días con alguna práctica sobre el objetivo semanal. El objetivo es la
  -- mayor frecuencia_semanal de sus recursos practicables (los de lectura de
  -- juego se miran, no se practican), o 2 si ninguno la trae. Dos prácticas el
  -- mismo día son un día. Sin recursos practicables, 0.
  select count(*), max(r.frecuencia_semanal) filter (where r.frecuencia_semanal > 0)
  into v_practicables, v_frecuencia
  from public.envio_recurso e
  join public.recurso r on r.id = e.recurso_id
  where e.jugador_id = p_jugador and r.tipo is distinct from 'lectura';
  if v_practicables = 0 then
    v_tec := 0;
  else
    select count(distinct pj.fecha) into v_dias
    from public.practica_jugador pj
    where pj.jugador_id = p_jugador and pj.tipo = 'recurso'
      and pj.fecha between p_lunes and v_fin;
    v_tec := least(v_dias::numeric / coalesce(v_frecuencia, c_tec_objetivo_por_defecto), 1);
  end if;

  -- TIR: el porcentaje de acierto de las sesiones de tiro de la semana,
  -- descartando las de muestra chica (menos de 10 intentos medidos), contra el
  -- objetivo del 70 %. Un par sin anotados (ausente) no suma. Sin sesiones que
  -- sirvan, 0.
  select coalesce(sum(s.anotados), 0), coalesce(sum(s.intentos), 0)
  into v_anotados, v_intentos
  from (
    select sum(mt.anotados) as anotados, sum(mt.intentos) as intentos
    from public.medicion_tiro mt
    join public.sesion_medicion sm on sm.id = mt.sesion_id
    where mt.jugador_id = p_jugador and sm.tipo = 'tiro'
      and sm.fecha between p_lunes and v_fin
      and mt.anotados is not null
    group by mt.sesion_id
    having sum(mt.intentos) >= c_umbral_intentos
  ) s;
  if v_intentos > 0 then
    v_tir := least(greatest(v_anotados / v_intentos / c_tir_objetivo, 0), 1);
  else
    v_tir := 0;
  end if;

  -- Las misiones logradas de la semana (la fecha es la de la previa): las usan
  -- TAC y ACT.
  select count(*) into v_logradas
  from public.mision_jugador m
  join public.previa_partido p on p.id = m.previa_id
  where m.jugador_id = p_jugador and m.estado = c_estado_mision_lograda
    and p.fecha between p_lunes and v_fin;

  -- TAC: (repasos que cuentan + 2 · misiones logradas) / 3. Un repaso cuenta si
  -- acertó o si la jugada no tenía pregunta (acerto null); uno errado no suma,
  -- pero tampoco resta.
  select count(*) into v_repasos
  from public.practica_jugador pj
  where pj.jugador_id = p_jugador and pj.tipo = 'jugada'
    and pj.fecha between p_lunes and v_fin
    and pj.acerto is distinct from false;
  v_tac := least((v_repasos + c_tac_peso_mision * v_logradas)::numeric / c_tac_meta_semanal, 1);

  -- FIS: contra sí mismo, nunca contra compañeros. Por cada prueba que midió
  -- esa semana (cada test de salto, cada distancia de sprint, el Yo-Yo): la
  -- mejora de su mejor valor de la semana contra su PRIMERA medición, en %,
  -- sobre la meta (12 %), de 0 a 1 (un retroceso no resta). La primera medición
  -- vale 0: no hay contra qué comparar. El esfuerzo es el promedio de las
  -- pruebas medidas esa semana; sin ninguna, 0.
  --   * Salto: el mayor tiempo de vuelo de la sesión (que es la mayor altura,
  --     h = g·tv²/8 en cm, como salto.js). Menos es peor.
  --   * Sprint: el menor tiempo total de la sesión. Menos es mejor.
  --   * Yo-Yo: las idas; un ausente (null) no es dato. Más es mejor.
  -- La «primera» es la sesión más vieja de esa prueba; si dos son del mismo
  -- día, la cargada antes (en JS ese empate lo resolvía el orden de la consulta).
  with sesiones as (
    select 'salto:' || sm.test_salto as prueba, false as menos_es_mejor,
           sm.fecha, sm.creado_en, sm.id,
           (c_g * power(max(ms.tiempo_vuelo_ms) / 1000, 2) / 8) * 100 as valor
    from public.sesion_medicion sm
    join public.medicion_salto ms on ms.sesion_id = sm.id and ms.jugador_id = p_jugador
    where sm.tipo = 'salto' and ms.tiempo_vuelo_ms is not null
    group by sm.id, sm.test_salto, sm.fecha, sm.creado_en
    union all
    select 'sprint:' || sm.distancia_sprint_m::text, true,
           sm.fecha, sm.creado_en, sm.id, min(mp.tiempo_ms)::numeric
    from public.sesion_medicion sm
    join public.medicion_sprint mp on mp.sesion_id = sm.id and mp.jugador_id = p_jugador
    where sm.tipo = 'sprint' and mp.tiempo_ms is not null
    group by sm.id, sm.distancia_sprint_m, sm.fecha, sm.creado_en
    union all
    select 'yoyo', false, sm.fecha, sm.creado_en, sm.id, my.idas::numeric
    from public.sesion_medicion sm
    join public.medicion_yoyo my on my.sesion_id = sm.id and my.jugador_id = p_jugador
    where sm.tipo = 'yoyo' and my.idas is not null
  )
  select coalesce(avg(f.fraccion), 0) into v_fis
  from (
    select case
             when p.primera > 0 then
               least(greatest(
                 case when p.menos_es_mejor then p.primera - p.mejor else p.mejor - p.primera end
                 / p.primera * 100 / c_fis_meta_mejora, 0), 1)
             else 0
           end as fraccion
    from (
      select s.prueba, s.menos_es_mejor,
             (array_agg(s.valor order by s.fecha, s.creado_en, s.id))[1] as primera,
             case when s.menos_es_mejor
                  then min(s.valor) filter (where s.fecha between p_lunes and v_fin)
                  else max(s.valor) filter (where s.fecha between p_lunes and v_fin)
             end as mejor
      from sesiones s
      group by s.prueba, s.menos_es_mejor
      having count(*) filter (where s.fecha between p_lunes and v_fin) > 0
    ) p
  ) f;

  -- ACT: (3 · reconocimientos + 2 · misiones logradas + 1 si hizo alguna
  -- rutina) / 3.
  select count(*) into v_reconocimientos
  from public.reconocimiento_entrenamiento r
  where r.jugador_id = p_jugador and r.fecha between p_lunes and v_fin;
  select exists (
    select 1 from public.practica_jugador pj
    where pj.jugador_id = p_jugador and pj.tipo = 'recurso'
      and pj.fecha between p_lunes and v_fin
  ) into v_rutina;
  v_act := least((c_act_peso_reconocimiento * v_reconocimientos
                  + c_act_peso_mision * v_logradas
                  + case when v_rutina then c_act_peso_rutina else 0 end)::numeric
                 / c_act_meta_semanal, 1);

  return jsonb_build_object('CON', v_con, 'TEC', v_tec, 'TIR', v_tir, 'TAC', v_tac, 'FIS', v_fis, 'ACT', v_act);
end;
$fn$;


/* =====================================================================
   5. La edición especial de una semana
   ===================================================================== */

-- La edición de la semana que arranca en p_lunes, según sus logros, o null. Si
-- coinciden varias gana la más rara (ORDEN_DE_EDICIONES de src/data/carta.js:
-- destacado, en_llamas, volvio, record). Las stats son las mismas: sólo cambia
-- el marco y la etiqueta.
--   * destacado: 3 reconocimientos o más en la semana.
--   * en_llamas: racha de 10 presentes seguidos o más al cerrar la semana (un
--     día sin tomar no corta; ausente y justificada, sí).
--   * volvio: el primer presente después del alta de una lesión cae esa semana.
--   * record: lo suma 0073 (necesita los márgenes de error de las marcas
--     personales, que define la libreta de puntos).
-- Interna: no se otorga a nadie.
create function carta_edicion(p_jugador uuid, p_lunes date)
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
  -- primera falta (asistenciaSeguida de src/data/constancia.js).
  select count(*) into v_racha
  from (
    select bool_or(not d.vino) over (order by d.fecha desc) as cortada
    from public.carta_asistencia_dias(p_jugador, date '1900-01-01', v_fin) d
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

  return null;
end;
$fn$;


/* =====================================================================
   6. La carta como JSON
   ===================================================================== */

-- La carta de un chico que todavía no tiene ninguna semana cerrada: todas las
-- stats en 40, sin xp ni edición, y lunes null.
create function carta_inicial()
returns jsonb
language plpgsql
immutable
set search_path = ''
as $fn$
declare
  c_escala_min constant integer := 40;
  v_q jsonb := public.carta_calidad(c_escala_min);
begin
  return jsonb_build_object(
    'lunes', null,
    'stats', jsonb_build_object('CON', c_escala_min, 'TEC', c_escala_min, 'TIR', c_escala_min,
                                'TAC', c_escala_min, 'FIS', c_escala_min, 'ACT', c_escala_min),
    'xp', jsonb_build_object('CON', 0, 'TEC', 0, 'TIR', 0, 'TAC', 0, 'FIS', 0, 'ACT', 0),
    'edicion', null,
    'ovr', c_escala_min,
    'calidad', v_q->'calidad',
    'division', v_q->'division'
  );
end;
$fn$;

-- La fila de una semana como la ve el cliente: { lunes, stats, xp, edicion, ovr,
-- calidad, division }. El OVR es el promedio de las seis, redondeado y
-- acotado a la escala (calcularOvr de web/src/vitrina/ovr.ts). Null si no hay
-- fila. Interna.
create function carta_en_json(p_jugador uuid, p_lunes date)
returns jsonb
language plpgsql
stable
set search_path = ''
as $fn$
declare
  c_escala_min constant integer := 40;
  c_escala_max constant integer := 99;
  v_c public.carta_semana%rowtype;
  v_ovr integer;
  v_q jsonb;
begin
  select * into v_c from public.carta_semana c where c.jugador_id = p_jugador and c.lunes = p_lunes;
  if not found then
    return null;
  end if;
  v_ovr := least(c_escala_max, greatest(c_escala_min,
             round((v_c.con + v_c.tec + v_c.tir + v_c.tac + v_c.fis + v_c.act) / 6.0)::integer));
  v_q := public.carta_calidad(v_ovr);
  return jsonb_build_object(
    'lunes', v_c.lunes,
    'stats', jsonb_build_object('CON', v_c.con, 'TEC', v_c.tec, 'TIR', v_c.tir,
                                'TAC', v_c.tac, 'FIS', v_c.fis, 'ACT', v_c.act),
    'xp', v_c.xp,
    'edicion', v_c.edicion,
    'ovr', v_ovr,
    'calidad', v_q->'calidad',
    'division', v_q->'division'
  );
end;
$fn$;

-- { actual, anterior }: las dos últimas semanas guardadas del chico. Sin
-- ninguna, la carta inicial y anterior null. Con una sola, anterior null.
-- Interna.
create function carta_vista(p_jugador uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $fn$
declare
  v_lunes date[];
begin
  select array_agg(x.lunes order by x.lunes desc) into v_lunes
  from (
    select c.lunes from public.carta_semana c
    where c.jugador_id = p_jugador
    order by c.lunes desc
    limit 2
  ) x;
  if v_lunes is null then
    return jsonb_build_object('actual', public.carta_inicial(), 'anterior', null);
  end if;
  return jsonb_build_object(
    'actual', public.carta_en_json(p_jugador, v_lunes[1]),
    'anterior', case when v_lunes[2] is not null then public.carta_en_json(p_jugador, v_lunes[2]) end
  );
end;
$fn$;


/* =====================================================================
   7. Procesar las semanas que faltan
   ===================================================================== */

-- Procesa, en orden, las semanas CERRADAS (de lunes a domingo, ya terminadas
-- a la fecha p_hoy) que faltan desde la última guardada del chico, o desde la
-- semana de su alta si no tiene ninguna. Devuelve cuántas semanas guardó.
-- Idempotente: volver a llamarla no suma nada. Es avanzarSemana de
-- src/data/carta.js: la xp se redondea a 6 decimales en cada paso, subir un
-- punto desde v cuesta 1 + (v − 40) / 15, hasta 1 punto por stat y semana, y en
-- 99 la stat no avanza más.
--
-- Corre una a la vez por chico (dos celulares que abren la Vitrina juntos no
-- duplican semanas). p_hoy es la fecha de Argentina; se recibe para que
-- tests/verificarCarta.sql pueda correrla con las fechas del fixture.
-- Interna: no se otorga a nadie (recibe un jugador cualquiera).
create function carta_procesar_semanas(p_jugador uuid, p_hoy date)
returns integer
language plpgsql
volatile
set search_path = ''
as $fn$
declare
  c_escala_min constant integer := 40;
  c_escala_max constant integer := 99;
  c_costo_base constant integer := 1;
  c_costo_paso constant integer := 15;
  c_tope_por_semana constant integer := 1;
  c_xp_decimales constant integer := 6;
  -- Una salvaguarda, no una regla: un `desde` mal cargado no dispara miles de pasos.
  c_semanas_maximas constant integer := 520;
  c_stats constant text[] := array['CON', 'TEC', 'TIR', 'TAC', 'FIS', 'ACT'];

  v_club uuid;
  v_alta date;
  v_ultimo_cerrado date := date_trunc('week', p_hoy::timestamp)::date - 7;
  v_lunes date;
  v_guardada public.carta_semana%rowtype;
  v_stats jsonb;
  v_xp jsonb;
  v_esfuerzos jsonb;
  v_stat text;
  v_valor integer;
  v_acumulada numeric;
  v_costo numeric;
  v_guardadas integer := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended('carta_semana:' || p_jugador::text, 0));

  select j.club_id into v_club from public.jugador j where j.id = p_jugador;
  select min(pe.desde) into v_alta from public.pertenencia pe where pe.jugador_id = p_jugador;
  if v_club is null or v_alta is null then
    return 0;
  end if;

  select * into v_guardada
  from public.carta_semana c
  where c.jugador_id = p_jugador
  order by c.lunes desc
  limit 1;
  if found then
    v_lunes := v_guardada.lunes + 7;
    v_stats := jsonb_build_object('CON', v_guardada.con, 'TEC', v_guardada.tec, 'TIR', v_guardada.tir,
                                  'TAC', v_guardada.tac, 'FIS', v_guardada.fis, 'ACT', v_guardada.act);
    v_xp := v_guardada.xp;
  else
    v_lunes := greatest(date_trunc('week', v_alta::timestamp)::date,
                        v_ultimo_cerrado - 7 * c_semanas_maximas);
    v_stats := jsonb_build_object('CON', c_escala_min, 'TEC', c_escala_min, 'TIR', c_escala_min,
                                  'TAC', c_escala_min, 'FIS', c_escala_min, 'ACT', c_escala_min);
    v_xp := jsonb_build_object('CON', 0, 'TEC', 0, 'TIR', 0, 'TAC', 0, 'FIS', 0, 'ACT', 0);
  end if;

  while v_lunes <= v_ultimo_cerrado loop
    v_esfuerzos := public.carta_esfuerzos(p_jugador, v_lunes);

    foreach v_stat in array c_stats loop
      v_valor := (v_stats->>v_stat)::integer;
      if v_valor >= c_escala_max then
        continue;
      end if;
      v_acumulada := round((v_xp->>v_stat)::numeric + (v_esfuerzos->>v_stat)::numeric, c_xp_decimales);
      for n in 1..c_tope_por_semana loop
        exit when v_valor >= c_escala_max;
        v_costo := round(c_costo_base + (v_valor - c_escala_min)::numeric / c_costo_paso, c_xp_decimales);
        exit when v_acumulada < v_costo;
        v_acumulada := round(v_acumulada - v_costo, c_xp_decimales);
        v_valor := v_valor + 1;
      end loop;
      v_stats := jsonb_set(v_stats, array[v_stat], to_jsonb(v_valor));
      v_xp := jsonb_set(v_xp, array[v_stat], to_jsonb(v_acumulada));
    end loop;

    insert into public.carta_semana (jugador_id, club_id, lunes, con, tec, tir, tac, fis, act, xp, edicion)
    values (p_jugador, v_club, v_lunes,
            (v_stats->>'CON')::integer, (v_stats->>'TEC')::integer, (v_stats->>'TIR')::integer,
            (v_stats->>'TAC')::integer, (v_stats->>'FIS')::integer, (v_stats->>'ACT')::integer,
            v_xp, public.carta_edicion(p_jugador, v_lunes));
    v_guardadas := v_guardadas + 1;
    v_lunes := v_lunes + 7;
  end loop;

  return v_guardadas;
end;
$fn$;


/* =====================================================================
   8. Lo que se otorga: el jugador y el cuerpo técnico
   ===================================================================== */

-- Lo llama la Vitrina al abrir. No recibe nada: el chico, sus semanas y la
-- fecha de hoy (Argentina) salen de la base. Procesa las semanas cerradas que
-- faltan y devuelve { actual, anterior }, cada una { lunes, stats, xp,
-- edicion, ovr, calidad, division }. Un chico sin ninguna semana cerrada
-- recibe la carta inicial (todo en 40, lunes null) y anterior null. Null (no
-- una carta) si quien llama no tiene cuenta de jugador vigente.
create function actualizar_mi_carta()
returns jsonb
language plpgsql
volatile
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

  perform public.carta_procesar_semanas(v_jugador, v_hoy);
  return public.carta_vista(v_jugador);
end;
$fn$;

-- La carta ACTUAL de los chicos del plantel con pertenencia vigente que ya
-- tienen alguna semana guardada (los que abrieron su Vitrina): [{ jugadorId,
-- lunes, stats, edicion, ovr, calidad, division }], sin la xp. No procesa
-- nada: lee lo guardado. Null a quien no es entrenador vigente del plantel (el
-- coordinador puro no ve datos individuales).
create function carta_de_mis_jugadores(p_plantel_id uuid)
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
    select jsonb_agg((public.carta_en_json(u.jugador_id, u.lunes) - 'xp')
                     || jsonb_build_object('jugadorId', u.jugador_id)
                     order by u.jugador_id)
    from (
      select distinct on (c.jugador_id) c.jugador_id, c.lunes
      from public.carta_semana c
      where exists (select 1 from public.pertenencia pe
                    where pe.jugador_id = c.jugador_id and pe.plantel_id = p_plantel_id
                      and pe.hasta is null)
      order by c.jugador_id, c.lunes desc
    ) u
  ), '[]'::jsonb);
end;
$fn$;


/* =====================================================================
   9. Permisos de ejecución
   ===================================================================== */

-- Las internas no se otorgan a nadie: las llaman las dos de abajo (que corren
-- como dueño) y el SQL Editor.
revoke execute on function sellar_carta_semana()                       from public, anon, authenticated;
revoke execute on function carta_calidad(integer)                      from public, anon, authenticated;
revoke execute on function carta_asistencia_dias(uuid, date, date)     from public, anon, authenticated;
revoke execute on function carta_esfuerzos(uuid, date)                 from public, anon, authenticated;
revoke execute on function carta_edicion(uuid, date)                   from public, anon, authenticated;
revoke execute on function carta_inicial()                             from public, anon, authenticated;
revoke execute on function carta_en_json(uuid, date)                   from public, anon, authenticated;
revoke execute on function carta_vista(uuid)                           from public, anon, authenticated;
revoke execute on function carta_procesar_semanas(uuid, date)          from public, anon, authenticated;

revoke execute on function actualizar_mi_carta()                       from public, anon;
revoke execute on function carta_de_mis_jugadores(uuid)                from public, anon;

grant execute on function actualizar_mi_carta()                        to authenticated;
grant execute on function carta_de_mis_jugadores(uuid)                 to authenticated;
