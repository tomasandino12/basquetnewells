-- PUNTOS Y CIERRE DE PRÁCTICA: el profe cierra la práctica del día (con los
-- reconocimientos que salgan de la nota rápida o de la carga a mano) y la base
-- acredita los puntos del chico en una libreta que sólo escribe ella. Spec:
-- docs/superpowers/specs/2026-11-29-vitrina-fase-2a-design.md («Puntos: libreta
-- escrita sólo por la base» y «Base de datos»). Plan:
-- docs/superpowers/plans/2026-11-29-vitrina-fase-2a.md (task 5).
--
-- Antes de aplicar: npm run backup (docs/guias/BACKUP.md). Necesita 0072
-- aplicada (reemplaza carta_edicion y lee carta_asistencia_dias). Orden:
-- backup, `npx supabase db push`, tests/verificarPuntos.sql y recién después el
-- código que llama a estas funciones. Rollback (sólo base local):
-- tests/rollback0073.sql.
--
-- Son datos de menores. Las reglas se hacen cumplir acá, no en la pantalla:
--   * movimiento_puntos NO tiene grants ni policies (patrón de carta_semana,
--     0072): nadie la lee ni la escribe directo. La llena puntos_acreditar
--     (interna), que sólo llama cerrar_practica. Única por (jugador_id, motivo,
--     referencia): reintentar, cerrar dos veces o recalcular nunca suma dos
--     veces. Un sello frena aunque escriba el service role: una fila no se
--     edita y los puntos tienen que ser los de su motivo.
--   * cierre_practica la lee el cuerpo técnico del plantel (puede_ver_plantel,
--     como asistencia_ver de 0064); el coordinador puro no ve filas. Se escribe
--     sólo por cerrar_practica.
--   * uso_ia (el tope de la nota rápida por profe y día) no tiene grants para
--     anon ni authenticated: sólo la Edge Function con service role, por
--     sumar_uso_ia.
--   * El jugador lee lo suyo por mis_puntos(): arranca por mi_jugador() (0030),
--     devuelve el saldo y los últimos 30 movimientos SIN autor, sin plantel y
--     sin decir qué lesión fue. El profe del plantel lee el saldo de cada chico
--     por puntos_del_plantel(); el coordinador puro, nada (0018).
--   * Sin rankings: ninguna función devuelve el saldo de otro a un jugador.
--
-- Decisiones que no están en la spec y quedan acá a la vista:
--   * `referencia` es texto: el día (AAAA-MM-DD) para presente y racha; el id
--     del reconocimiento, de la sesión de medición o de la lesión para los
--     demás. La racha es única por el día en que llegó a 5, 10, 15…
--   * cerrar_practica con p_reconocimientos null deja los reconocimientos del
--     día como estaban (los del flujo de la fase 1); una lista (también [])
--     los reemplaza, con guardar_reconocimientos (0071), que se llama, no se
--     copia.
--   * «Asistencia tomada» es un entrenamiento con hubo = true y al menos una
--     fila de asistencia en ese plantel y día.
--   * Los días sin cerrar de los 7 anteriores se acreditan pero no se marcan
--     cerrados: cerrar es un gesto del profe sobre un día. Un día ya cerrado
--     no se vuelve a acreditar salvo que se lo cierre otra vez (hoy o ayer).
--     Si sobre un día cerrado se vuelven a guardar los reconocimientos por
--     guardar_reconocimientos, los viejos se llevan sus puntos (trigger) y los
--     nuevos suman cuando ese día se vuelva a cerrar.
--   * La vuelta de lesión y las marcas personales se revisan en los 7 días
--     hacia atrás de la fecha que se cierra, para los chicos con pertenencia
--     en el plantel en ese período, aunque la medición sea de otro plantel
--     suyo (la marca es del chico).
--   * Marca personal contra la mejor anterior de la MISMA prueba (el mismo test
--     de salto, la misma distancia de sprint), con los márgenes de
--     MARGEN_DE_MARCA (src/data/puntos.js): salto +2 cm o más; sprint 100 ms o
--     más; Yo-Yo una ida o más; tiro, la batería entera (todas sus posiciones)
--     contra la de mejor porcentaje (empate: la de más intentos), mayor y
--     concluyente como compararPorcentajes (Agresti-Caffo, z = 1,96). La
--     primera medición de una prueba no es marca.
--   * El «Récord» de la carta (0072 lo dejó pendiente) sale de esas mismas
--     marcas: carta_edicion se reemplaza acá. Al cerrar, si la semana del día
--     ya tiene fila en carta_semana (se cierra el domingo el lunes), se le
--     recalcula la edición; si no, la pone carta_procesar_semanas al cerrar la
--     semana.
--
-- Los valores y los motivos los espeja PUNTOS_POR_MOTIVO y MOTIVOS de
-- src/data/puntos.js, con RACHA_CADA, DIAS_HACIA_ATRAS, MARGEN_DE_MARCA y
-- Z_CONFIANZA (src/data/estadisticas.js); tests/contratoPuntos.test.js compara.

do $$
begin
  if to_regclass('public.carta_semana') is null
     or to_regprocedure('public.carta_asistencia_dias(uuid, date, date)') is null
     or to_regprocedure('public.carta_edicion(uuid, date)') is null then
    raise exception '0073 necesita 0072 aplicada (no existen carta_semana, carta_asistencia_dias ni carta_edicion).';
  end if;
  if to_regprocedure('public.guardar_reconocimientos(uuid, date, jsonb)') is null then
    raise exception '0073 necesita 0071 aplicada (no existe guardar_reconocimientos).';
  end if;
  if to_regclass('public.lesion') is null or to_regclass('public.entrenamiento') is null then
    raise exception '0073 necesita 0064 aplicada (no existen entrenamiento ni lesion).';
  end if;
end $$;


/* =====================================================================
   1. cierre_practica: qué días cerró el profe
   ===================================================================== */

create table cierre_practica (
  club_id uuid not null references club(id),
  plantel_id uuid not null,
  fecha date not null,
  cerrado_por uuid not null default auth.uid() references auth.users(id),
  cerrado_en timestamptz not null default now(),
  primary key (plantel_id, fecha),
  foreign key (club_id, plantel_id) references plantel (club_id, id)
);

create index cierre_practica_club_id_idx on cierre_practica (club_id);

-- El cierre lo marca el servidor: quién y cuándo, nunca lo que mande el
-- cliente. Un cierre no se edita (cerrar otra vez deja el primero).
create function sellar_cierre_practica()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if tg_op = 'UPDATE' then
    raise exception 'CIERRE_INMUTABLE' using errcode = 'P0001';
  end if;
  if new.fecha > (now() at time zone 'America/Argentina/Buenos_Aires')::date then
    raise exception 'FECHA_FUTURA' using errcode = 'P0001';
  end if;
  new.cerrado_por := auth.uid();
  new.cerrado_en := now();
  return new;
end;
$fn$;

create trigger cierre_practica_sellar
  before insert or update on cierre_practica
  for each row execute function sellar_cierre_practica();

alter table cierre_practica enable row level security;

-- Como asistencia_ver: sin rama del coordinador.
create policy cierre_practica_ver on cierre_practica
  for select using (puede_ver_plantel(plantel_id));

-- Sólo lectura, y de lo que hace falta para saber qué días están cerrados.
-- Se escribe por cerrar_practica, que corre como dueño.
revoke all on cierre_practica from public, anon, authenticated;
grant select (plantel_id, fecha, cerrado_en) on cierre_practica to authenticated;

comment on table cierre_practica is
  'Un día de práctica cerrado por el profe (después de la asistencia, con o sin reconocimientos). Lo lee el cuerpo técnico del plantel (no el coordinador puro); se escribe sólo por cerrar_practica. No se edita. v0073.';


/* =====================================================================
   2. movimiento_puntos: la libreta, cerrada a todos
   ===================================================================== */

-- Lo que vale cada motivo (PUNTOS_POR_MOTIVO de src/data/puntos.js). Null si el
-- motivo no es de la lista. Interna.
create function puntos_por_motivo(p_motivo text)
returns integer
language sql
immutable
set search_path = ''
as $fn$
  select case p_motivo
    when 'presente' then 5
    when 'racha' then 15
    when 'reconocimiento' then 10
    when 'marca_personal' then 15
    when 'volvio_de_lesion' then 20
  end;
$fn$;

create table movimiento_puntos (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references club(id),
  jugador_id uuid not null,
  -- El día del logro (el del presente, el de la medición, el de la vuelta).
  fecha date not null,
  -- Lista cerrada. La 2b sumará los gastos (filas negativas) con su motivo.
  motivo text not null check (motivo in (
    'presente', 'racha', 'reconocimiento', 'marca_personal', 'volvio_de_lesion')),
  -- Lo que hace único al logro: el día, o el id de su fila de origen.
  referencia text not null check (char_length(referencia) between 1 and 64),
  puntos integer not null,
  creado_por uuid not null default auth.uid() references auth.users(id),
  creado_en timestamptz not null default now(),
  unique (jugador_id, motivo, referencia),
  foreign key (club_id, jugador_id) references jugador (club_id, id)
);

create index movimiento_puntos_jugador_fecha_idx on movimiento_puntos (jugador_id, fecha);
create index movimiento_puntos_club_id_idx on movimiento_puntos (club_id);

-- Defensa en profundidad: nadie escribe directo, pero si algún día alguien lo
-- hace (service role, SQL Editor), una fila no se edita y sus puntos son los
-- de su motivo. Borrar sí: es como se va el punto de un reconocimiento borrado.
create function sellar_movimiento_puntos()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if tg_op = 'UPDATE' then
    raise exception 'MOVIMIENTO_INMUTABLE' using errcode = 'P0001';
  end if;
  if new.puntos is distinct from public.puntos_por_motivo(new.motivo) then
    raise exception 'PUNTOS_FUERA_DE_REGLA' using errcode = 'P0001';
  end if;
  if new.fecha > (now() at time zone 'America/Argentina/Buenos_Aires')::date then
    raise exception 'FECHA_FUTURA' using errcode = 'P0001';
  end if;
  new.creado_por := auth.uid();
  new.creado_en := now();
  return new;
end;
$fn$;

create trigger movimiento_puntos_sellar
  before insert or update on movimiento_puntos
  for each row execute function sellar_movimiento_puntos();

alter table movimiento_puntos enable row level security;
revoke all on movimiento_puntos from public, anon, authenticated;
-- Sin grant y sin policy a propósito. Las funciones de abajo corren como dueño.

comment on table movimiento_puntos is
  'La libreta de puntos de la Vitrina: un movimiento por (jugador, motivo, referencia); el saldo es la suma. Cerrada a todos: la escribe puntos_acreditar (interna, desde cerrar_practica) y se lee por mis_puntos (el jugador, sin autor) y puntos_del_plantel (el profe, sólo el saldo). No se edita. v0073.';


/* =====================================================================
   3. uso_ia: el tope de la nota rápida
   ===================================================================== */

create table uso_ia (
  usuario_id uuid not null references auth.users(id) on delete cascade,
  -- El día de Argentina.
  fecha date not null,
  cuantas integer not null default 0 check (cuantas >= 0),
  primary key (usuario_id, fecha)
);

alter table uso_ia enable row level security;
-- Ni anon ni authenticated: un profe no puede bajarse el contador. El service
-- role de la Edge Function conserva sus permisos de Supabase.
revoke all on uso_ia from public, anon, authenticated;

comment on table uso_ia is
  'Cuántas veces usó cada profe la nota rápida con IA por día (el tope lo cuenta la Edge Function antes de llamar al modelo). Sin texto: ni la nota ni la respuesta se guardan. Sólo service role. v0073.';

-- Suma un uso del día (Argentina) y devuelve cuántos lleva, en una sola
-- sentencia: dos pedidos a la vez no se saltean el tope. Sólo la Edge Function.
create function sumar_uso_ia(p_usuario_id uuid)
returns integer
language sql
volatile
security definer
set search_path = ''
as $fn$
  insert into public.uso_ia as u (usuario_id, fecha, cuantas)
  values (p_usuario_id, (now() at time zone 'America/Argentina/Buenos_Aires')::date, 1)
  on conflict (usuario_id, fecha) do update set cuantas = u.cuantas + 1
  returning u.cuantas;
$fn$;


/* =====================================================================
   4. Las fuentes de los logros
   ===================================================================== */

-- Los días con presente de un chico hasta p_hasta, con la racha que llevaba
-- ese día: la misma regla que la fase 1 (carta_asistencia_dias de 0072): un
-- día sin tomar o lesionado no suma ni corta; ausente y justificada cortan.
-- rachasCumplidas de src/data/puntos.js. Interna.
create function puntos_rachas(p_jugador uuid, p_hasta date)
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
      from public.carta_asistencia_dias(p_jugador, date '1900-01-01', p_hasta) d
      where d.vino is not null
    ) g
  ) x
  where x.vino;
$fn$;

-- Las sesiones de medición del chico entre p_desde y p_hasta que son marca
-- personal: [sesion_id, fecha, prueba] (prueba es el tipo de sesion_medicion).
-- esMarcaPersonal de src/data/puntos.js. Cada sesión se compara con las suyas
-- ANTERIORES de la misma prueba (orden: fecha, carga, id); la primera nunca es
-- marca. Interna.
create function puntos_marcas(p_jugador uuid, p_desde date, p_hasta date)
returns table (sesion_id uuid, fecha date, prueba text)
language plpgsql
stable
set search_path = ''
as $fn$
declare
  c_g constant numeric := 9.81;
  c_margen_salto constant numeric := 2;
  c_margen_sprint constant numeric := 100;
  c_margen_yoyo constant numeric := 1;
  c_z_confianza constant numeric := 1.96;
begin
  return query
  with sesiones as (
    -- Tiro: la batería entera (todas sus posiciones). Un par sin anotados
    -- (ausente) no suma.
    select sm.id, sm.fecha, sm.creado_en, 'tiro'::text as prueba, 'tiro'::text as grupo,
           sum(mt.anotados)::numeric as anotados, sum(mt.intentos)::numeric as intentos,
           round(sum(mt.anotados)::numeric / sum(mt.intentos) * 100) as valor
    from public.sesion_medicion sm
    join public.medicion_tiro mt on mt.sesion_id = sm.id and mt.jugador_id = p_jugador
    where sm.tipo = 'tiro' and mt.anotados is not null
    group by sm.id, sm.fecha, sm.creado_en
    having sum(mt.intentos) > 0
    union all
    -- Salto: la altura del mejor intento (h = g·tv²/8, en cm), por test.
    select sm.id, sm.fecha, sm.creado_en, 'salto', 'salto:' || sm.test_salto, null, null,
           (c_g * power(max(ms.tiempo_vuelo_ms)::numeric / 1000, 2) / 8) * 100
    from public.sesion_medicion sm
    join public.medicion_salto ms on ms.sesion_id = sm.id and ms.jugador_id = p_jugador
    where sm.tipo = 'salto' and ms.tiempo_vuelo_ms is not null
    group by sm.id, sm.test_salto, sm.fecha, sm.creado_en
    union all
    -- Sprint: el menor tiempo, por distancia.
    select sm.id, sm.fecha, sm.creado_en, 'sprint', 'sprint:' || sm.distancia_sprint_m::text, null, null,
           min(mp.tiempo_ms)::numeric
    from public.sesion_medicion sm
    join public.medicion_sprint mp on mp.sesion_id = sm.id and mp.jugador_id = p_jugador
    where sm.tipo = 'sprint' and mp.tiempo_ms is not null
    group by sm.id, sm.distancia_sprint_m, sm.fecha, sm.creado_en
    union all
    -- Yo-Yo: las idas; un ausente (null) no es dato.
    select sm.id, sm.fecha, sm.creado_en, 'yoyo', 'yoyo', null, null, my.idas::numeric
    from public.sesion_medicion sm
    join public.medicion_yoyo my on my.sesion_id = sm.id and my.jugador_id = p_jugador
    where sm.tipo = 'yoyo' and my.idas is not null
  )
  select s.id, s.fecha, s.prueba
  from sesiones s
  cross join lateral (
    -- La mejor anterior de la misma prueba. En tiro, la de mayor porcentaje y,
    -- si empatan, la de más intentos.
    select p.valor, p.anotados, p.intentos
    from sesiones p
    where p.grupo = s.grupo
      and (p.fecha, p.creado_en, p.id) < (s.fecha, s.creado_en, s.id)
    order by case when s.prueba = 'sprint' then p.valor end asc nulls last,
             case when s.prueba <> 'sprint' then p.valor end desc nulls last,
             p.intentos desc nulls last
    limit 1
  ) m
  where s.fecha between p_desde and p_hasta
    and case s.prueba
          when 'salto' then s.valor - m.valor >= c_margen_salto
          when 'sprint' then m.valor - s.valor >= c_margen_sprint
          when 'yoyo' then s.valor - m.valor >= c_margen_yoyo
          -- compararPorcentajes: pp en puntos de los porcentajes redondeados,
          -- margen de Agresti-Caffo con z = 1,96; mayor y concluyente.
          when 'tiro' then s.valor - m.valor > 0 and s.valor - m.valor > c_z_confianza * 100 * sqrt(
              ((s.anotados + 1) / (s.intentos + 2)) * (1 - (s.anotados + 1) / (s.intentos + 2)) / (s.intentos + 2)
            + ((m.anotados + 1) / (m.intentos + 2)) * (1 - (m.anotados + 1) / (m.intentos + 2)) / (m.intentos + 2))
        end
  order by s.fecha, s.creado_en, s.id;
end;
$fn$;


/* =====================================================================
   5. La edición de la carta, ahora con el «Récord»
   ===================================================================== */

-- La de 0072 con el «record» al final (ORDEN_DE_EDICIONES de src/data/carta.js:
-- destacado, en_llamas, volvio, record; gana la más rara): una marca personal
-- esa semana. El resto, igual.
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

  if exists (select 1 from public.puntos_marcas(p_jugador, p_lunes, v_fin)) then
    return 'record';
  end if;

  return null;
end;
$fn$;


/* =====================================================================
   6. Acreditar: la única que escribe la libreta
   ===================================================================== */

-- Acredita los puntos de un plantel al cerrar p_fecha. Devuelve cuántos
-- movimientos nuevos guardó. Idempotente: todo entra con
-- `on conflict do nothing` sobre (jugador_id, motivo, referencia).
--   1. Los días: p_fecha y los días con práctica de los 7 anteriores que el
--      plantel no cerró. Por cada uno: presente, racha (cada 5 seguidos) y los
--      reconocimientos del plantel ese día.
--   2. Hacia atrás hasta 7 días, para los chicos del plantel en ese período: la
--      vuelta de una lesión (primer presente desde su alta) y las marcas
--      personales.
--   3. La edición de las semanas de ese período que ya tienen fila en
--      carta_semana se recalcula (sólo `edicion`: el sellado de 0072 no deja
--      tocar nada más).
-- Recibe la fecha para que tests/verificarPuntos.sql pueda probarla con días
-- fijos. Interna: no se otorga a nadie (recibe un plantel cualquiera).
create function puntos_acreditar(p_plantel_id uuid, p_fecha date)
returns integer
language plpgsql
volatile
set search_path = ''
as $fn$
declare
  c_dias_hacia_atras constant integer := 7;
  c_racha_cada constant integer := 5;

  v_desde date := p_fecha - c_dias_hacia_atras;
  v_jugadores uuid[];
  v_dia date;
  v_n integer;
  v_total integer := 0;
begin
  -- 1. Los días.
  for v_dia in
    select e.fecha
    from public.entrenamiento e
    where e.plantel_id = p_plantel_id and e.hubo
      and e.fecha between v_desde and p_fecha
      and (e.fecha = p_fecha or not exists (
        select 1 from public.cierre_practica c
        where c.plantel_id = p_plantel_id and c.fecha = e.fecha))
    order by e.fecha
  loop
    insert into public.movimiento_puntos (club_id, jugador_id, fecha, motivo, referencia, puntos)
    select a.club_id, a.jugador_id, v_dia, 'presente', to_char(v_dia, 'YYYY-MM-DD'),
           public.puntos_por_motivo('presente')
    from public.asistencia a
    join public.entrenamiento e on e.id = a.entrenamiento_id
    where e.plantel_id = p_plantel_id and e.fecha = v_dia and a.estado = 'presente'
    on conflict (jugador_id, motivo, referencia) do nothing;
    get diagnostics v_n = row_count;
    v_total := v_total + v_n;

    insert into public.movimiento_puntos (club_id, jugador_id, fecha, motivo, referencia, puntos)
    select a.club_id, a.jugador_id, v_dia, 'racha', to_char(v_dia, 'YYYY-MM-DD'),
           public.puntos_por_motivo('racha')
    from public.asistencia a
    join public.entrenamiento e on e.id = a.entrenamiento_id
    cross join lateral (
      select r.racha from public.puntos_rachas(a.jugador_id, v_dia) r where r.fecha = v_dia
    ) r
    where e.plantel_id = p_plantel_id and e.fecha = v_dia and a.estado = 'presente'
      and r.racha % c_racha_cada = 0
    on conflict (jugador_id, motivo, referencia) do nothing;
    get diagnostics v_n = row_count;
    v_total := v_total + v_n;

    insert into public.movimiento_puntos (club_id, jugador_id, fecha, motivo, referencia, puntos)
    select r.club_id, r.jugador_id, r.fecha, 'reconocimiento', r.id::text,
           public.puntos_por_motivo('reconocimiento')
    from public.reconocimiento_entrenamiento r
    where r.plantel_id = p_plantel_id and r.fecha = v_dia
    on conflict (jugador_id, motivo, referencia) do nothing;
    get diagnostics v_n = row_count;
    v_total := v_total + v_n;
  end loop;

  -- 2. Hacia atrás: los chicos que estuvieron en el plantel en el período.
  select array_agg(distinct pe.jugador_id) into v_jugadores
  from public.pertenencia pe
  where pe.plantel_id = p_plantel_id
    and pe.desde <= p_fecha
    and (pe.hasta is null or pe.hasta >= v_desde);
  if v_jugadores is null then
    return v_total;
  end if;

  insert into public.movimiento_puntos (club_id, jugador_id, fecha, motivo, referencia, puntos)
  select l.club_id, l.jugador_id, v.primera, 'volvio_de_lesion', l.id::text,
         public.puntos_por_motivo('volvio_de_lesion')
  from public.lesion l
  cross join lateral (
    select min(d.fecha) as primera
    from public.carta_asistencia_dias(l.jugador_id, l.hasta, p_fecha) d
    where d.vino is true
  ) v
  where l.jugador_id = any (v_jugadores) and l.hasta is not null
    and v.primera between v_desde and p_fecha
  on conflict (jugador_id, motivo, referencia) do nothing;
  get diagnostics v_n = row_count;
  v_total := v_total + v_n;

  insert into public.movimiento_puntos (club_id, jugador_id, fecha, motivo, referencia, puntos)
  select j.club_id, j.id, m.fecha, 'marca_personal', m.sesion_id::text,
         public.puntos_por_motivo('marca_personal')
  from public.jugador j
  cross join lateral public.puntos_marcas(j.id, v_desde, p_fecha) m
  where j.id = any (v_jugadores)
  on conflict (jugador_id, motivo, referencia) do nothing;
  get diagnostics v_n = row_count;
  v_total := v_total + v_n;

  -- 3. La edición de las semanas ya guardadas del período.
  update public.carta_semana c
  set edicion = public.carta_edicion(c.jugador_id, c.lunes)
  where c.jugador_id = any (v_jugadores)
    and c.lunes between date_trunc('week', v_desde::timestamp)::date and p_fecha
    and c.edicion is distinct from public.carta_edicion(c.jugador_id, c.lunes);

  return v_total;
end;
$fn$;

-- «Si se borra un reconocimiento, se borra su movimiento»: también cuando lo
-- borra guardar_reconocimientos al reemplazar el día. Corre como dueño porque
-- nadie tiene permiso de borrar en la libreta.
create function puntos_quitar_reconocimiento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  delete from public.movimiento_puntos m
  where m.jugador_id = old.jugador_id and m.motivo = 'reconocimiento' and m.referencia = old.id::text;
  return old;
end;
$fn$;

create trigger reconocimiento_quitar_puntos
  after delete on reconocimiento_entrenamiento
  for each row execute function puntos_quitar_reconocimiento();


/* =====================================================================
   7. Lo que se otorga: el profe y el jugador
   ===================================================================== */

-- La llama el profe al «Cerrar la práctica». p_reconocimientos es lo mismo que
-- guardar_reconocimientos ([{ jugadorId, tipo, mensaje?, origen? }], que
-- reemplaza los del día) o null para dejar los del día como están. Marca el
-- día cerrado y acredita los puntos (puntos_acreditar). Idempotente: cerrar
-- otra vez no suma dos veces. Devuelve { reconocimientos, movimientos }: los
-- reconocimientos que quedaron ese día en el plantel y los movimientos nuevos.
--
-- Errores con código (P0001), antes de tocar nada: SIN_PERMISO (no escribe ese
-- plantel: otro profe, coordinador puro, jugador), FECHA_INVALIDA (sin fecha),
-- FECHA_FUERA_DE_PLAZO (no es hoy ni ayer en Argentina), SIN_ASISTENCIA (ese
-- día no se tomó asistencia), y los de guardar_reconocimientos.
--
-- security definer porque escribe tablas cerradas; guardar_reconocimientos
-- corre adentro con sus propios chequeos (plantel y pertenencia de cada chico).
create function cerrar_practica(p_plantel_id uuid, p_fecha date, p_reconocimientos jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $fn$
declare
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_club uuid;
  v_movimientos integer;
begin
  if not public.puede_escribir_plantel(p_plantel_id) then
    raise exception 'SIN_PERMISO' using errcode = 'P0001';
  end if;
  if p_fecha is null then
    raise exception 'FECHA_INVALIDA' using errcode = 'P0001';
  end if;
  if p_fecha <> v_hoy and p_fecha <> v_hoy - 1 then
    raise exception 'FECHA_FUERA_DE_PLAZO' using errcode = 'P0001';
  end if;
  if not exists (
    select 1
    from public.entrenamiento e
    join public.asistencia a on a.entrenamiento_id = e.id
    where e.plantel_id = p_plantel_id and e.fecha = p_fecha and e.hubo
  ) then
    raise exception 'SIN_ASISTENCIA' using errcode = 'P0001';
  end if;

  if p_reconocimientos is not null then
    perform public.guardar_reconocimientos(p_plantel_id, p_fecha, p_reconocimientos);
  end if;

  select pl.club_id into v_club from public.plantel pl where pl.id = p_plantel_id;
  insert into public.cierre_practica (club_id, plantel_id, fecha)
  values (v_club, p_plantel_id, p_fecha)
  on conflict (plantel_id, fecha) do nothing;

  v_movimientos := public.puntos_acreditar(p_plantel_id, p_fecha);

  return jsonb_build_object(
    'reconocimientos', (select count(*) from public.reconocimiento_entrenamiento r
                        where r.plantel_id = p_plantel_id and r.fecha = p_fecha),
    'movimientos', v_movimientos
  );
end;
$fn$;

-- { saldo, movimientos }: el saldo (la suma de toda su libreta) y los últimos
-- 30 movimientos, más nuevos primero, cada uno { fecha, motivo, puntos, tipo,
-- prueba, racha }: `tipo` es el del reconocimiento, `prueba` la de la marca
-- personal (tiro, salto, sprint, yoyo) y `racha` a cuántos seguidos llegó; lo
-- que no aplica, null. NUNCA quién lo escribió, de qué plantel, ni qué lesión
-- fue. Null (no un saldo) sin cuenta de jugador vigente.
create function mis_puntos()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  c_ultimos constant integer := 30;
  v_jugador uuid := public.mi_jugador();
begin
  if v_jugador is null then
    return null;
  end if;

  return jsonb_build_object(
    'saldo', coalesce((select sum(m.puntos) from public.movimiento_puntos m where m.jugador_id = v_jugador), 0),
    'movimientos', coalesce((
      select jsonb_agg(jsonb_build_object(
                         'fecha', u.fecha, 'motivo', u.motivo, 'puntos', u.puntos,
                         'tipo', r.tipo, 'prueba', sm.tipo, 'racha', ra.racha)
                       order by u.fecha desc, u.creado_en desc, u.motivo)
      from (
        select m.fecha, m.motivo, m.puntos, m.referencia, m.creado_en
        from public.movimiento_puntos m
        where m.jugador_id = v_jugador
        order by m.fecha desc, m.creado_en desc, m.motivo
        limit c_ultimos
      ) u
      left join public.reconocimiento_entrenamiento r
        on u.motivo = 'reconocimiento' and r.id::text = u.referencia
      left join public.sesion_medicion sm
        on u.motivo = 'marca_personal' and sm.id::text = u.referencia
      left join lateral (
        select x.racha from public.puntos_rachas(v_jugador, u.fecha) x
        where u.motivo = 'racha' and x.fecha = u.fecha
      ) ra on true
    ), '[]'::jsonb)
  );
end;
$fn$;

-- [{ jugadorId, saldo }] de los chicos con pertenencia vigente en el plantel (0
-- si todavía no ganaron nada). Sólo el saldo: los movimientos son del chico.
-- Null a quien no es entrenador vigente del plantel (el coordinador puro no ve
-- datos individuales).
create function puntos_del_plantel(p_plantel_id uuid)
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
    select jsonb_agg(jsonb_build_object('jugadorId', k.jugador_id, 'saldo', s.saldo) order by k.jugador_id)
    from (
      select distinct pe.jugador_id
      from public.pertenencia pe
      where pe.plantel_id = p_plantel_id and pe.hasta is null
    ) k
    cross join lateral (
      select coalesce(sum(m.puntos), 0) as saldo
      from public.movimiento_puntos m
      where m.jugador_id = k.jugador_id
    ) s
  ), '[]'::jsonb);
end;
$fn$;


/* =====================================================================
   8. Permisos de ejecución
   ===================================================================== */

-- Las de los disparadores y las internas no se otorgan a nadie.
revoke execute on function sellar_cierre_practica()                     from public, anon, authenticated;
revoke execute on function sellar_movimiento_puntos()                   from public, anon, authenticated;
revoke execute on function puntos_quitar_reconocimiento()               from public, anon, authenticated;
revoke execute on function puntos_por_motivo(text)                      from public, anon, authenticated;
revoke execute on function puntos_rachas(uuid, date)                    from public, anon, authenticated;
revoke execute on function puntos_marcas(uuid, date, date)              from public, anon, authenticated;
revoke execute on function puntos_acreditar(uuid, date)                 from public, anon, authenticated;
-- carta_edicion ya venía revocada (0072); create or replace conserva los permisos.

-- La del tope de la IA: sólo el service role (la Edge Function).
revoke execute on function sumar_uso_ia(uuid)                           from public, anon, authenticated;
grant execute on function sumar_uso_ia(uuid)                            to service_role;

revoke execute on function cerrar_practica(uuid, date, jsonb)           from public, anon;
revoke execute on function mis_puntos()                                 from public, anon;
revoke execute on function puntos_del_plantel(uuid)                     from public, anon;

grant execute on function cerrar_practica(uuid, date, jsonb)            to authenticated;
grant execute on function mis_puntos()                                  to authenticated;
grant execute on function puntos_del_plantel(uuid)                      to authenticated;
