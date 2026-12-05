-- CUENTA DE PRUEBA: un jugador marcado a mano tiene toda la colección y gira la
-- ruleta las veces que quiera, sin entrenamientos y sin que se guarde nada. Es
-- para que Tomás pruebe la Vitrina entera con su propia cuenta de jugador, y no
-- como un chico que recién arranca (lo pidió el 04/12/2026).
--
-- Antes de aplicar: npm run backup (docs/guias/BACKUP.md). Necesita 0077 y 0078.
-- Orden: backup, `npx supabase db push --remote`, tests/verificarCuentaDePrueba.sql
-- y recién después el código que lee `dePrueba`. Rollback: tests/rollback0079.sql.
--
-- Quién es de prueba NO va en esta migración (el repo es público): se marca a
-- mano, como service role, con un insert en cuenta_de_prueba (la guía está en
-- docs/privado/, fuera de git).
--
-- Reglas, como en 0077:
--   * cuenta_de_prueba no tiene grants ni policies: nadie la lee ni la escribe
--     desde la app. Ni el propio jugador puede marcarse: se marca desde el SQL
--     Editor o la CLI. Un sello la deja inmutable (se borra la fila y listo).
--   * La colección se sigue calculando: a un jugador de prueba se le suma el
--     catálogo entero, que sale de los dominios id_de_sticker e id_de_fondo (así
--     un sticker nuevo entra solo, sin tocar esto).
--   * El giro de prueba lo sortea la base con random(), igual que el de verdad,
--     pero no escribe giro_semanal ni la libreta de puntos: no hay premio que
--     guardar (ya tiene todo) y los puntos no se inflan. ruleta_estado le dice
--     `disponible` siempre y le agrega `dePrueba: true` (a los demás no les
--     cambia ni una clave).
--   * Las internas de 0077 (ruleta_estado_de, ruleta_girar) no se tocan: el
--     desvío está en las dos RPC que llama la app.

do $$
begin
  if to_regprocedure('public.coleccion_de(uuid)') is null
     or to_regprocedure('public.stickers_de_escenario_validos(jsonb)') is null then
    raise exception '0079 necesita 0077 y 0078 aplicadas.';
  end if;
end $$;


/* =====================================================================
   1. cuenta_de_prueba: quién es de prueba, cerrada a todos
   ===================================================================== */

create table cuenta_de_prueba (
  jugador_id uuid primary key,
  club_id uuid not null references club(id),
  creado_en timestamptz not null default now(),
  foreign key (club_id, jugador_id) references jugador (club_id, id) on delete cascade
);

create index cuenta_de_prueba_club_id_idx on cuenta_de_prueba (club_id);

-- No se edita: si deja de ser de prueba, se borra la fila.
create function sellar_cuenta_de_prueba()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if tg_op = 'UPDATE' then
    raise exception 'CUENTA_DE_PRUEBA_INMUTABLE' using errcode = 'P0001';
  end if;
  new.creado_en := now();
  return new;
end;
$fn$;

create trigger cuenta_de_prueba_sellar
  before insert or update on cuenta_de_prueba
  for each row execute function sellar_cuenta_de_prueba();

alter table cuenta_de_prueba enable row level security;
revoke all on cuenta_de_prueba from public, anon, authenticated;
-- Sin grant y sin policy a propósito.

comment on table cuenta_de_prueba is
  'Jugadores de prueba: tienen toda la colección y giran la ruleta sin guardar nada. Cerrada a todos: se marca a mano como service role. v0079.';


/* =====================================================================
   2. Internas
   ===================================================================== */

create function es_cuenta_de_prueba(p_jugador uuid)
returns boolean
language sql
stable
set search_path = ''
as $fn$
  select exists (select 1 from public.cuenta_de_prueba c where c.jugador_id = p_jugador);
$fn$;

-- Todo el catálogo: los valores de los checks de los dominios de 0077/0078.
create function coleccion_completa()
returns table (tipo text, id text)
language sql
stable
set search_path = ''
as $fn$
  select case c.contypid when 'public.id_de_sticker'::regtype::oid then 'sticker' else 'fondo' end, m[1]
  from pg_catalog.pg_constraint c
  cross join lateral pg_catalog.regexp_matches(pg_catalog.pg_get_constraintdef(c.oid), '''([a-z0-9-]+)''', 'g') as m
  where c.contype = 'c'
    and c.contypid in ('public.id_de_sticker'::regtype::oid, 'public.id_de_fondo'::regtype::oid);
$fn$;

-- La de 0077 más el catálogo entero para un jugador de prueba. La usan
-- mi_coleccion, coleccion_tiene (guardar_mi_escenario) y el sello del escenario.
create or replace function coleccion_de(p_jugador uuid)
returns table (tipo text, id text)
language sql
stable
set search_path = ''
as $fn$
  select i.tipo, i.id from public.coleccion_inicial() i
  union
  select g.premio_tipo, g.premio_id
  from public.giro_semanal g
  where g.jugador_id = p_jugador and g.premio_tipo <> 'puntos'
  union
  select c.tipo, c.id from public.coleccion_completa() c
  where public.es_cuenta_de_prueba(p_jugador);
$fn$;

revoke execute on function sellar_cuenta_de_prueba() from public, anon, authenticated;
revoke execute on function es_cuenta_de_prueba(uuid) from public, anon, authenticated;
revoke execute on function coleccion_completa() from public, anon, authenticated;


/* =====================================================================
   3. Las dos RPC de la ruleta, con el desvío de prueba
   ===================================================================== */

-- Como en 0077; a un jugador de prueba: disponible siempre, sin resultado y
-- con dePrueba = true.
create or replace function ruleta_estado()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_jugador uuid := public.mi_jugador();
  v_estado jsonb;
begin
  if v_jugador is null then
    return null;
  end if;
  v_estado := public.ruleta_estado_de(v_jugador, (now() at time zone 'America/Argentina/Buenos_Aires')::date);
  if public.es_cuenta_de_prueba(v_jugador) then
    return v_estado || jsonb_build_object('disponible', true, 'resultado', null, 'dePrueba', true);
  end if;
  return v_estado;
end;
$fn$;

-- Como en 0077; a un jugador de prueba: un gajo cualquiera, sorteado acá, sin
-- escribir nada.
create or replace function girar_ruleta()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $fn$
declare
  v_jugador uuid := public.mi_jugador();
  v_salio jsonb;
begin
  if v_jugador is null then
    return null;
  end if;
  if public.es_cuenta_de_prueba(v_jugador) then
    select jsonb_build_object(
             'gajo', g.gajo,
             'premio', jsonb_build_object('tipo', g.premio_tipo, 'id', g.premio_id),
             'yaGirada', false,
             'dePrueba', true)
      into v_salio
    from public.ruleta_gajos() g
    order by random()
    limit 1;
    return v_salio;
  end if;
  return public.ruleta_girar(v_jugador, (now() at time zone 'America/Argentina/Buenos_Aires')::date);
end;
$fn$;
