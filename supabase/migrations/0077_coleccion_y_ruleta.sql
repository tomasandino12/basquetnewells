-- COLECCIÓN, ESCENARIO, RULETA SEMANAL E HITOS DE LA CARTA: la base decide qué
-- stickers y fondos tiene cada jugador, qué eligió para su escenario, qué le
-- salió en la ruleta de la semana y en qué semanas su carta cambió de escalón.
-- Spec: docs/gamificacion-visual/SPEC.md (§3 «Personalización» y §4 «Ruleta
-- semanal» y «Contrato de backend»). Tasks: docs/gamificacion-visual/TASKS.md
-- (TASK-04).
--
-- Antes de aplicar: npm run backup (docs/guias/BACKUP.md). Necesita 0072 y 0073
-- aplicadas (lee carta_semana y carta_asistencia_dias, y escribe la libreta de
-- puntos). Orden: backup, `npx supabase db push`, tests/verificarColeccion.sql y
-- recién después el código que llama a estas funciones.
--
-- Son datos de menores. Las reglas se hacen cumplir acá, no en la pantalla
-- (patrón de carta_semana 0072 y movimiento_puntos 0073):
--   * giro_semanal y escenario_jugador NO tienen grants ni policies: nadie las
--     lee ni las escribe directo, ni el jugador ni el cuerpo técnico ni el
--     coordinador. Las escriben sólo las funciones de abajo, que corren como
--     dueño, y un sello frena lo que no puede pasar aunque escriba el service
--     role.
--   * El jugador entra sólo por RPC security definer que arrancan por
--     mi_jugador() (0030) y no reciben ningún jugador del cliente. A quien no
--     es jugador con cuenta vigente (profe, coordinador, familia) le devuelven
--     null. El profe y el coordinador no leen nada de esto.
--   * La colección no se guarda: se CALCULA (coleccion_de) con lo inicial más
--     lo que salió en la ruleta. Así no hay forma de «darse» un sticker.
--   * La ruleta la sortea la base con random(), una vez por semana: un segundo
--     pedido de la misma semana devuelve el mismo resultado.
--
-- Decisiones que no están en la spec y quedan acá a la vista:
--   * La semana es de lunes a domingo, en hora de Argentina (como la carta).
--     «Entrenamientos» son los días de esa semana, hasta hoy, con vino = true en
--     carta_asistencia_dias (0072): la asistencia que carga el profe.
--   * Con menos de 3, girar_ruleta tira FALTAN_ENTRENAMIENTOS (P0001), como los
--     errores con código de cerrar_practica (0073). ruleta_estado nunca tira.
--   * Si el gajo sorteado es un premio que ya tiene, se elige al azar otro gajo
--     con un premio que no tenga, y el `gajo` devuelto es ESE (la ruleta frena
--     donde está el premio que se lleva). Si ya tiene todo, un gajo de puntos.
--     Un gajo de puntos sorteado se da aunque queden premios nuevos: los puntos
--     no son un «premio repetido».
--   * Los puntos de la ruleta van a la libreta con motivo `ruleta` (+5) y
--     referencia el lunes (AAAA-MM-DD): a lo sumo uno por semana.
--   * Un mismo sticker puede ir en más de un slot: la spec no lo prohíbe y no
--     cuesta nada.
--   * mis_hitos_de_carta lee lo ya guardado (no procesa semanas: eso lo hace
--     actualizar_mi_carta al abrir la Vitrina). Como la carta nunca baja, hay a
--     lo sumo 11 escalones: el tope de 20 es una salvaguarda.
--
-- Los ids, los gajos, la meta y los errores los espeja src/data/coleccion.js, y
-- el motivo `ruleta`, src/data/puntos.js: tests/contratoColeccion.test.js
-- compara.

do $$
begin
  if to_regprocedure('public.mi_jugador()') is null then
    raise exception '0077 necesita 0030 aplicada (no existe mi_jugador()).';
  end if;
  if to_regclass('public.carta_semana') is null
     or to_regprocedure('public.carta_asistencia_dias(uuid, date, date)') is null
     or to_regprocedure('public.carta_en_json(uuid, date)') is null then
    raise exception '0077 necesita 0072 aplicada (no existen carta_semana, carta_asistencia_dias ni carta_en_json).';
  end if;
  if to_regclass('public.movimiento_puntos') is null
     or to_regprocedure('public.puntos_por_motivo(text)') is null then
    raise exception '0077 necesita 0073 aplicada (no existen movimiento_puntos ni puntos_por_motivo).';
  end if;
end $$;


/* =====================================================================
   1. El catálogo: listas cerradas
   ===================================================================== */

-- Los ids de STICKERS y FONDOS_DE_ESCENARIO de src/data/coleccion.js. Un
-- dominio: la lista vive en un solo lugar y vale para todas las columnas.
create domain id_de_sticker as text check (value in (
  'zapatillas', 'escudo', 'triple', 'tapon', 'ice-in-my-veins', 'volcada', 'figura',
  'aro-en-llamas', 'copa', 'corona'));

create domain id_de_fondo as text check (value in (
  'parquet', 'cancha-nocturna', 'estadio', 'vestuario'));

-- Lo que tiene cualquier jugador desde el arranque (STICKERS_INICIALES y
-- FONDOS_INICIALES de coleccion.js). Interna.
create function coleccion_inicial()
returns table (tipo text, id text)
language sql
immutable
set search_path = ''
as $fn$
  select v.tipo, v.id
  from (values
    ('sticker', 'zapatillas'),
    ('sticker', 'escudo'),
    ('sticker', 'triple'),
    ('sticker', 'tapon'),
    ('fondo', 'parquet'),
    ('fondo', 'cancha-nocturna')
  ) as v(tipo, id);
$fn$;

-- Los 8 gajos de la ruleta, en orden (GAJOS_DE_LA_RULETA de coleccion.js).
-- `aro-en-llamas` y `copa` no están: quedan para logros futuros. Interna.
create function ruleta_gajos()
returns table (gajo smallint, premio_tipo text, premio_id text)
language sql
immutable
set search_path = ''
as $fn$
  select v.gajo::smallint, v.premio_tipo, v.premio_id
  from (values
    (0, 'puntos', null::text),
    (1, 'sticker', 'ice-in-my-veins'),
    (2, 'fondo', 'estadio'),
    (3, 'sticker', 'volcada'),
    (4, 'puntos', null::text),
    (5, 'sticker', 'figura'),
    (6, 'sticker', 'corona'),
    (7, 'fondo', 'vestuario')
  ) as v(gajo, premio_tipo, premio_id);
$fn$;


/* =====================================================================
   2. giro_semanal: un giro por jugador y por semana, cerrada a todos
   ===================================================================== */

create table giro_semanal (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references club(id),
  jugador_id uuid not null,
  -- El lunes (Argentina) de la semana del giro.
  lunes date not null,
  gajo smallint not null check (gajo between 0 and 7),
  premio_tipo text not null check (premio_tipo in ('puntos', 'sticker', 'fondo')),
  -- El id del sticker o del fondo; null en un gajo de puntos.
  premio_id text,
  creado_en timestamptz not null default now(),
  unique (jugador_id, lunes),
  -- Nunca el mismo sticker o fondo dos veces (los puntos, premio_id null, sí).
  unique (jugador_id, premio_tipo, premio_id),
  constraint giro_lunes_es_lunes check (extract(isodow from lunes) = 1),
  constraint giro_premio_forma check ((premio_tipo = 'puntos') = (premio_id is null)),
  foreign key (club_id, jugador_id) references jugador (club_id, id)
);

create index giro_semanal_club_id_idx on giro_semanal (club_id);

-- Defensa en profundidad: nadie la escribe directo, pero si algún día alguien
-- lo hace (service role, SQL Editor), un giro no se edita, no es de una semana
-- futura y su premio es el de su gajo.
create function sellar_giro_semanal()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if tg_op = 'UPDATE' then
    raise exception 'GIRO_INMUTABLE' using errcode = 'P0001';
  end if;
  if new.lunes > (now() at time zone 'America/Argentina/Buenos_Aires')::date then
    raise exception 'FECHA_FUTURA' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.ruleta_gajos() g
    where g.gajo = new.gajo
      and g.premio_tipo = new.premio_tipo
      and g.premio_id is not distinct from new.premio_id
  ) then
    raise exception 'PREMIO_FUERA_DE_REGLA' using errcode = 'P0001';
  end if;
  new.creado_en := now();
  return new;
end;
$fn$;

create trigger giro_semanal_sellar
  before insert or update on giro_semanal
  for each row execute function sellar_giro_semanal();

alter table giro_semanal enable row level security;
revoke all on giro_semanal from public, anon, authenticated;
-- Sin grant y sin policy a propósito. Las funciones de abajo corren como dueño.

comment on table giro_semanal is
  'La ruleta semanal de la Vitrina: un giro por (jugador, lunes) con el gajo y el premio que sorteó la base. Cerrada a todos: la escribe ruleta_girar (interna, desde girar_ruleta) y se lee por ruleta_estado y mi_coleccion (el jugador). No se edita. v0077.';


/* =====================================================================
   3. La colección: se calcula, no se guarda
   ===================================================================== */

-- [tipo, id] de lo que tiene el jugador: lo inicial más lo que le salió en la
-- ruleta. Interna (recibe un jugador cualquiera).
create function coleccion_de(p_jugador uuid)
returns table (tipo text, id text)
language sql
stable
set search_path = ''
as $fn$
  select i.tipo, i.id from public.coleccion_inicial() i
  union
  select g.premio_tipo, g.premio_id
  from public.giro_semanal g
  where g.jugador_id = p_jugador and g.premio_tipo <> 'puntos';
$fn$;

create function coleccion_tiene(p_jugador uuid, p_tipo text, p_id text)
returns boolean
language sql
stable
set search_path = ''
as $fn$
  select exists (
    select 1 from public.coleccion_de(p_jugador) c
    where c.tipo = p_tipo and c.id = p_id
  );
$fn$;


/* =====================================================================
   4. escenario_jugador: lo que eligió, cerrada a todos
   ===================================================================== */

create table escenario_jugador (
  jugador_id uuid primary key,
  club_id uuid not null references club(id),
  -- Null es «sin fondo»: sólo los reflectores, como antes de esta migración.
  fondo_id id_de_fondo,
  -- El slot de la carta, en el dorso.
  sticker_carta id_de_sticker,
  -- Los 3 slots del escenario (SLOTS_DEL_ESCENARIO de coleccion.js).
  slot_alto_izq id_de_sticker,
  slot_alto_der id_de_sticker,
  slot_bajo_der id_de_sticker,
  cambiado_en timestamptz not null default now(),
  foreign key (club_id, jugador_id) references jugador (club_id, id)
);

create index escenario_jugador_club_id_idx on escenario_jugador (club_id);

-- Defensa en profundidad: el escenario no cambia de dueño y sólo lleva lo que
-- el jugador tiene, aunque escriba el service role. La fecha la pone el
-- servidor.
create function sellar_escenario_jugador()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if tg_op = 'UPDATE' and (new.jugador_id, new.club_id) is distinct from (old.jugador_id, old.club_id) then
    raise exception 'ESCENARIO_DE_OTRO' using errcode = 'P0001';
  end if;
  if (new.fondo_id is not null and not public.coleccion_tiene(new.jugador_id, 'fondo', new.fondo_id))
     or exists (
       select 1
       from unnest(array[new.sticker_carta, new.slot_alto_izq, new.slot_alto_der, new.slot_bajo_der]::text[]) s(id)
       where s.id is not null and not public.coleccion_tiene(new.jugador_id, 'sticker', s.id)
     ) then
    raise exception 'NO_LO_TENES' using errcode = 'P0001';
  end if;
  new.cambiado_en := now();
  return new;
end;
$fn$;

create trigger escenario_jugador_sellar
  before insert or update on escenario_jugador
  for each row execute function sellar_escenario_jugador();

alter table escenario_jugador enable row level security;
revoke all on escenario_jugador from public, anon, authenticated;
-- Sin grant y sin policy a propósito. Las funciones de abajo corren como dueño.

comment on table escenario_jugador is
  'El escenario de la Vitrina de cada jugador: fondo, sticker del dorso de la carta y los 3 slots alrededor. Cerrada a todos: se escribe por guardar_mi_escenario y se lee por mi_coleccion (el jugador). Sólo lleva lo que el jugador tiene. v0077.';


/* =====================================================================
   5. El motivo `ruleta` en la libreta de puntos
   ===================================================================== */

-- La de 0073 con `ruleta` al final (PUNTOS_POR_MOTIVO de src/data/puntos.js).
-- create or replace conserva los permisos (revocada a todos en 0073).
create or replace function puntos_por_motivo(p_motivo text)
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
    when 'ruleta' then 5
  end;
$fn$;

-- El check de 0073 (nombre automático de un check de columna) con `ruleta`.
alter table movimiento_puntos
  drop constraint movimiento_puntos_motivo_check,
  add constraint movimiento_puntos_motivo_check check (motivo in (
    'presente', 'racha', 'reconocimiento', 'marca_personal', 'volvio_de_lesion', 'ruleta'));


/* =====================================================================
   6. La ruleta: internas con fecha, para poder probarlas
   ===================================================================== */

-- Los días con presente del jugador en la semana de p_lunes, hasta p_hoy.
-- Interna.
create function ruleta_entrenamientos(p_jugador uuid, p_lunes date, p_hoy date)
returns integer
language sql
stable
set search_path = ''
as $fn$
  select count(*)::integer
  from public.carta_asistencia_dias(p_jugador, p_lunes, least(p_lunes + 6, p_hoy)) d
  where d.vino is true;
$fn$;

-- { gajo, premio: { tipo, id } } de un giro guardado. Interna.
create function ruleta_resultado(p_giro public.giro_semanal)
returns jsonb
language sql
immutable
set search_path = ''
as $fn$
  select jsonb_build_object(
    'gajo', p_giro.gajo,
    'premio', jsonb_build_object('tipo', p_giro.premio_tipo, 'id', p_giro.premio_id)
  );
$fn$;

-- { disponible, entrenamientos, meta, lunes, resultado }: `resultado` es el
-- { gajo, premio } de esta semana, o null si todavía no giró. `disponible` es
-- «puede girar ahora»: no giró y llegó a la meta. Recibe la fecha para que
-- tests/verificarColeccion.sql la pruebe con días fijos. Interna.
create function ruleta_estado_de(p_jugador uuid, p_hoy date)
returns jsonb
language plpgsql
stable
set search_path = ''
as $fn$
declare
  c_meta constant integer := 3;
  v_lunes date := date_trunc('week', p_hoy::timestamp)::date;
  v_n integer := public.ruleta_entrenamientos(p_jugador, v_lunes, p_hoy);
  v_giro public.giro_semanal%rowtype;
begin
  select * into v_giro from public.giro_semanal g where g.jugador_id = p_jugador and g.lunes = v_lunes;
  return jsonb_build_object(
    'disponible', not found and v_n >= c_meta,
    'entrenamientos', v_n,
    'meta', c_meta,
    'lunes', v_lunes,
    'resultado', case when found then public.ruleta_resultado(v_giro) end
  );
end;
$fn$;

-- Gira la ruleta de la semana de p_hoy: { gajo, premio, yaGirada }. Si ya giró
-- esa semana, devuelve lo mismo con yaGirada = true (idempotente). Con menos de
-- 3 entrenamientos, FALTAN_ENTRENAMIENTOS. Una a la vez por jugador (dos
-- celulares a la vez no sortean dos veces). Interna: recibe un jugador
-- cualquiera y una fecha.
create function ruleta_girar(p_jugador uuid, p_hoy date)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $fn$
declare
  c_meta constant integer := 3;
  c_total_gajos constant integer := 8;
  v_lunes date := date_trunc('week', p_hoy::timestamp)::date;
  v_club uuid;
  v_giro public.giro_semanal%rowtype;
  v_gajo integer;
  v_tipo text;
  v_id text;
begin
  perform pg_advisory_xact_lock(hashtextextended('giro_semanal:' || p_jugador::text, 0));

  select * into v_giro from public.giro_semanal g where g.jugador_id = p_jugador and g.lunes = v_lunes;
  if found then
    return public.ruleta_resultado(v_giro) || jsonb_build_object('yaGirada', true);
  end if;

  if public.ruleta_entrenamientos(p_jugador, v_lunes, p_hoy) < c_meta then
    raise exception 'FALTAN_ENTRENAMIENTOS' using errcode = 'P0001';
  end if;

  select j.club_id into v_club from public.jugador j where j.id = p_jugador;

  v_gajo := floor(random() * c_total_gajos)::integer;
  select g.premio_tipo, g.premio_id into v_tipo, v_id from public.ruleta_gajos() g where g.gajo = v_gajo;

  -- Ya lo tiene: otro gajo con un premio nuevo, al azar; si no queda ninguno,
  -- uno de puntos.
  if v_tipo <> 'puntos' and public.coleccion_tiene(p_jugador, v_tipo, v_id) then
    select g.gajo, g.premio_tipo, g.premio_id into v_gajo, v_tipo, v_id
    from public.ruleta_gajos() g
    where g.premio_tipo <> 'puntos' and not public.coleccion_tiene(p_jugador, g.premio_tipo, g.premio_id)
    order by random()
    limit 1;
    if not found then
      select g.gajo, g.premio_tipo, g.premio_id into v_gajo, v_tipo, v_id
      from public.ruleta_gajos() g
      where g.premio_tipo = 'puntos'
      order by random()
      limit 1;
    end if;
  end if;

  insert into public.giro_semanal (club_id, jugador_id, lunes, gajo, premio_tipo, premio_id)
  values (v_club, p_jugador, v_lunes, v_gajo, v_tipo, v_id)
  returning * into v_giro;

  if v_tipo = 'puntos' then
    insert into public.movimiento_puntos (club_id, jugador_id, fecha, motivo, referencia, puntos)
    values (v_club, p_jugador, p_hoy, 'ruleta', to_char(v_lunes, 'YYYY-MM-DD'), public.puntos_por_motivo('ruleta'))
    on conflict (jugador_id, motivo, referencia) do nothing;
  end if;

  return public.ruleta_resultado(v_giro) || jsonb_build_object('yaGirada', false);
end;
$fn$;


/* =====================================================================
   7. Lo que se otorga: sólo el jugador, por mi_jugador()
   ===================================================================== */

-- El estado de la ruleta de esta semana (ver ruleta_estado_de). Null si quien
-- llama no es un jugador con cuenta vigente.
create function ruleta_estado()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_jugador uuid := public.mi_jugador();
begin
  if v_jugador is null then
    return null;
  end if;
  return public.ruleta_estado_de(v_jugador, (now() at time zone 'America/Argentina/Buenos_Aires')::date);
end;
$fn$;

-- Gira la ruleta de esta semana (ver ruleta_girar): { gajo, premio, yaGirada }.
-- El cliente no manda nada: ni el jugador, ni el premio, ni la fecha. Null si
-- quien llama no es un jugador con cuenta vigente.
create function girar_ruleta()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $fn$
declare
  v_jugador uuid := public.mi_jugador();
begin
  if v_jugador is null then
    return null;
  end if;
  return public.ruleta_girar(v_jugador, (now() at time zone 'America/Argentina/Buenos_Aires')::date);
end;
$fn$;

-- { stickers, fondos, escenario }: los ids que tiene (ordenados) y su
-- escenario { fondo, carta, slots: [alto-izq, alto-der, bajo-der] }; sin
-- escenario guardado, todo null. Null si quien llama no es un jugador con
-- cuenta vigente.
create function mi_coleccion()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_jugador uuid := public.mi_jugador();
begin
  if v_jugador is null then
    return null;
  end if;
  return jsonb_build_object(
    'stickers', coalesce((select jsonb_agg(c.id order by c.id) from public.coleccion_de(v_jugador) c
                          where c.tipo = 'sticker'), '[]'::jsonb),
    'fondos', coalesce((select jsonb_agg(c.id order by c.id) from public.coleccion_de(v_jugador) c
                        where c.tipo = 'fondo'), '[]'::jsonb),
    'escenario', coalesce((
      select jsonb_build_object(
               'fondo', e.fondo_id,
               'carta', e.sticker_carta,
               'slots', jsonb_build_array(e.slot_alto_izq, e.slot_alto_der, e.slot_bajo_der))
      from public.escenario_jugador e
      where e.jugador_id = v_jugador
    ), jsonb_build_object('fondo', null, 'carta', null, 'slots', jsonb_build_array(null, null, null)))
  );
end;
$fn$;

-- Guarda su escenario y devuelve mi_coleccion(). p_slots son los 3 del
-- escenario, en orden (un null deja ese slot vacío). Errores con código
-- (P0001), antes de tocar nada: SLOTS_INVALIDOS (no son 3), NO_EXISTE (un id
-- que no es del catálogo), NO_LO_TENES (uno que todavía no ganó). Null si quien
-- llama no es un jugador con cuenta vigente.
create function guardar_mi_escenario(p_fondo text, p_carta text, p_slots text[])
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $fn$
declare
  v_jugador uuid := public.mi_jugador();
  v_club uuid;
begin
  if v_jugador is null then
    return null;
  end if;
  if p_slots is null or cardinality(p_slots) <> 3 or array_ndims(p_slots) <> 1 then
    raise exception 'SLOTS_INVALIDOS' using errcode = 'P0001';
  end if;

  -- El catálogo es el dominio: un id que no está, no pasa el cast.
  begin
    perform p_fondo::public.id_de_fondo, p_carta::public.id_de_sticker,
            p_slots[1]::public.id_de_sticker, p_slots[2]::public.id_de_sticker, p_slots[3]::public.id_de_sticker;
  exception when check_violation then
    raise exception 'NO_EXISTE' using errcode = 'P0001';
  end;

  if (p_fondo is not null and not public.coleccion_tiene(v_jugador, 'fondo', p_fondo))
     or exists (
       select 1 from unnest(array[p_carta] || p_slots) s(id)
       where s.id is not null and not public.coleccion_tiene(v_jugador, 'sticker', s.id)
     ) then
    raise exception 'NO_LO_TENES' using errcode = 'P0001';
  end if;

  select j.club_id into v_club from public.jugador j where j.id = v_jugador;
  insert into public.escenario_jugador
    (jugador_id, club_id, fondo_id, sticker_carta, slot_alto_izq, slot_alto_der, slot_bajo_der)
  values (v_jugador, v_club, p_fondo, p_carta, p_slots[1], p_slots[2], p_slots[3])
  on conflict (jugador_id) do update set
    fondo_id = excluded.fondo_id,
    sticker_carta = excluded.sticker_carta,
    slot_alto_izq = excluded.slot_alto_izq,
    slot_alto_der = excluded.slot_alto_der,
    slot_bajo_der = excluded.slot_bajo_der;

  return public.mi_coleccion();
end;
$fn$;

-- Hasta 20 [{ lunes, ovr, calidad, division }], del más viejo al más nuevo: la
-- primera semana guardada de su carta y cada una en que cambió el escalón
-- (calidad o división). Lee lo guardado, no procesa. Null si quien llama no es
-- un jugador con cuenta vigente.
create function mis_hitos_de_carta()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  c_tope constant integer := 20;
  v_jugador uuid := public.mi_jugador();
begin
  if v_jugador is null then
    return null;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('lunes', h.lunes, 'ovr', h.j->'ovr',
                                        'calidad', h.j->'calidad', 'division', h.j->'division')
                     order by h.lunes)
    from (
      select x.lunes, x.j
      from (
        select s.lunes, s.j,
               lag(s.j->'calidad') over (order by s.lunes) as calidad_ant,
               lag(s.j->'division') over (order by s.lunes) as division_ant,
               row_number() over (order by s.lunes) as n
        from (
          select c.lunes, public.carta_en_json(v_jugador, c.lunes) as j
          from public.carta_semana c
          where c.jugador_id = v_jugador
        ) s
      ) x
      where x.n = 1
         or x.j->'calidad' is distinct from x.calidad_ant
         or x.j->'division' is distinct from x.division_ant
      order by x.lunes desc
      limit c_tope
    ) h
  ), '[]'::jsonb);
end;
$fn$;


/* =====================================================================
   8. Permisos de ejecución
   ===================================================================== */

-- Las de los disparadores y las internas no se otorgan a nadie.
revoke execute on function sellar_giro_semanal()                        from public, anon, authenticated;
revoke execute on function sellar_escenario_jugador()                   from public, anon, authenticated;
revoke execute on function coleccion_inicial()                          from public, anon, authenticated;
revoke execute on function ruleta_gajos()                               from public, anon, authenticated;
revoke execute on function coleccion_de(uuid)                           from public, anon, authenticated;
revoke execute on function coleccion_tiene(uuid, text, text)            from public, anon, authenticated;
revoke execute on function ruleta_entrenamientos(uuid, date, date)      from public, anon, authenticated;
revoke execute on function ruleta_resultado(giro_semanal)               from public, anon, authenticated;
revoke execute on function ruleta_estado_de(uuid, date)                 from public, anon, authenticated;
revoke execute on function ruleta_girar(uuid, date)                     from public, anon, authenticated;
-- puntos_por_motivo ya venía revocada (0073); create or replace conserva los permisos.

revoke execute on function ruleta_estado()                              from public, anon;
revoke execute on function girar_ruleta()                               from public, anon;
revoke execute on function mi_coleccion()                               from public, anon;
revoke execute on function guardar_mi_escenario(text, text, text[])     from public, anon;
revoke execute on function mis_hitos_de_carta()                         from public, anon;

grant execute on function ruleta_estado()                               to authenticated;
grant execute on function girar_ruleta()                                to authenticated;
grant execute on function mi_coleccion()                                to authenticated;
grant execute on function guardar_mi_escenario(text, text, text[])      to authenticated;
grant execute on function mis_hitos_de_carta()                          to authenticated;
