-- ESCENARIO LIBRE: los stickers se pegan donde el jugador quiera alrededor de
-- su carta, sin los 3 lugares fijos de 0077, y el catálogo pasa de 10 a 38
-- stickers (los troquelados de public/stickers).
--
-- Antes de aplicar: npm run backup (docs/guias/BACKUP.md). Necesita 0077
-- aplicada. Orden: backup, `npx supabase db push`, tests/verificarColeccion.sql
-- y recién después el código que llama a guardar_mi_escenario con stickers.
--
-- Lo que cambia y por qué:
--   * escenario_jugador pierde slot_alto_izq, slot_alto_der y slot_bajo_der y
--     gana `stickers jsonb`: hasta 12 { instanceId, stickerId, xPct, yPct,
--     rotation, scale, zIndex }. Los topes son ESCENARIO_LIBRE de
--     src/data/coleccion.js (tests/contratoColeccion.test.js compara). Lo que
--     había en los slots se descarta: todavía no hay jugadores reales y pasarlo
--     a coordenadas inventaría una ubicación que nadie eligió.
--   * guardar_mi_escenario(text, text, text[]) se reemplaza por
--     guardar_mi_escenario(text, text, jsonb). SLOTS_INVALIDOS pasa a ser
--     STICKERS_INVALIDOS.
--   * Que un sticker no quede tapado por la carta lo resuelve la pantalla (lo
--     empuja al borde al soltarlo): es estética, no una regla. La base sólo
--     exige que el centro esté dentro del escenario (0 a 100).
--   * Los 30 stickers nuevos: los comunes se tienen desde el arranque; los
--     raros y épicos quedan reservados (STICKERS_RESERVADOS) hasta que haya
--     logros que los den.
--   * Salen `escudo` (de 0077, común) y `figura` (la mano de espuma, gajo 5 de
--     la ruleta): un dorso o un slot que los tuviera queda vacío antes de
--     achicar el dominio. `zapatillas` y `tapon` siguen con el mismo id y otro
--     dibujo.
--   * El gajo 5 de la ruleta pasa a dar `mas-grande-del-interior`, que deja de
--     estar reservado. Los giros que ya dieron `figura` se borran: un giro no
--     se edita (sellar_giro_semanal) y con el premio fuera de la regla la
--     colección mostraría un sticker que ya no existe. Todavía no hay
--     jugadores reales, así que sólo se pierden giros de prueba; el jugador
--     puede volver a girar esa semana.
--
-- Sigue igual que en 0077: escenario_jugador sin grants ni policies, el
-- jugador entra sólo por RPC que arrancan por mi_jugador(), y el sello frena
-- lo que no tiene aunque escriba el service role.

do $$
begin
  if to_regclass('public.escenario_jugador') is null
     or to_regprocedure('public.guardar_mi_escenario(text, text, text[])') is null then
    raise exception '0078 necesita 0077 aplicada (no existen escenario_jugador ni guardar_mi_escenario).';
  end if;
end $$;


/* =====================================================================
   1. El catálogo: 38 stickers
   ===================================================================== */

-- Lo que sale del catálogo se despega primero: el check nuevo del dominio se
-- valida contra las columnas que ya lo usan. Los slots se vacían igual más
-- abajo, cuando se borran.
update public.escenario_jugador
set sticker_carta = case when sticker_carta in ('escudo', 'figura') then null else sticker_carta end,
    slot_alto_izq = case when slot_alto_izq in ('escudo', 'figura') then null else slot_alto_izq end,
    slot_alto_der = case when slot_alto_der in ('escudo', 'figura') then null else slot_alto_der end,
    slot_bajo_der = case when slot_bajo_der in ('escudo', 'figura') then null else slot_bajo_der end
where array[sticker_carta, slot_alto_izq, slot_alto_der, slot_bajo_der]::text[] && array['escudo', 'figura'];

-- Los giros de prueba que dieron la mano de espuma (ver arriba). El sello de
-- giro_semanal frena insert y update, no delete.
delete from public.giro_semanal
where premio_tipo = 'sticker' and premio_id = 'figura';

-- El nombre del check lo puso Postgres en 0077 (create domain ... check):
-- se busca en vez de suponerlo.
do $$
declare
  v_check text;
begin
  select c.conname into v_check
  from pg_constraint c
  where c.contypid = 'public.id_de_sticker'::regtype and c.contype = 'c';
  execute format('alter domain public.id_de_sticker drop constraint %I', v_check);
end $$;

alter domain id_de_sticker add constraint id_de_sticker_check check (value in (
  'zapatillas', 'triple', 'tapon', 'ice-in-my-veins', 'volcada',
  'aro-en-llamas', 'copa', 'corona',
  'bandera', 'latido-leproso', 'glorioso', 'megafono',
  'escudo-historico', 'escudo-estrellas', 'escudo-clasico', 'amar-estos-colores',
  'nob-letras', 'nob-ovalo', 'nob-1903', 'newells-letras', 'silencio-no-es-mi-idioma',
  'prohibido-el-silencio', 'dejarlo-todo', 'dos-colores-una-pasion', 'banner-rojinegro',
  'tablero', 'red-limpia', 'adentro', 'pizarra',
  'estadio-cubierto', 'fundado-1903', 'estrella-74', 'si-muero-lepra',
  'mas-grande-del-interior', 'coloso', 'escudo-monograma', 'tablero-roto', 'cero-uno'));

-- Lo que tiene cualquier jugador desde el arranque (STICKERS_INICIALES y
-- FONDOS_INICIALES de coleccion.js): todos los stickers comunes y dos fondos.
create or replace function coleccion_inicial()
returns table (tipo text, id text)
language sql
immutable
set search_path = ''
as $fn$
  select v.tipo, v.id
  from (values
    ('sticker', 'zapatillas'),
    ('sticker', 'triple'),
    ('sticker', 'tapon'),
    ('sticker', 'bandera'),
    ('sticker', 'latido-leproso'),
    ('sticker', 'glorioso'),
    ('sticker', 'megafono'),
    ('sticker', 'escudo-historico'),
    ('sticker', 'escudo-estrellas'),
    ('sticker', 'escudo-clasico'),
    ('sticker', 'amar-estos-colores'),
    ('sticker', 'nob-letras'),
    ('sticker', 'nob-ovalo'),
    ('sticker', 'nob-1903'),
    ('sticker', 'newells-letras'),
    ('sticker', 'silencio-no-es-mi-idioma'),
    ('sticker', 'prohibido-el-silencio'),
    ('sticker', 'dejarlo-todo'),
    ('sticker', 'dos-colores-una-pasion'),
    ('sticker', 'banner-rojinegro'),
    ('sticker', 'tablero'),
    ('sticker', 'red-limpia'),
    ('sticker', 'adentro'),
    ('sticker', 'pizarra'),
    ('fondo', 'parquet'),
    ('fondo', 'cancha-nocturna')
  ) as v(tipo, id);
$fn$;


-- Los 8 gajos, igual que en 0077 salvo el 5 (GAJOS_DE_LA_RULETA de
-- coleccion.js). Interna.
create or replace function ruleta_gajos()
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
    (5, 'sticker', 'mas-grande-del-interior'),
    (6, 'sticker', 'corona'),
    (7, 'fondo', 'vestuario')
  ) as v(gajo, premio_tipo, premio_id);
$fn$;


/* =====================================================================
   2. La forma de los stickers pegados
   ===================================================================== */

-- La misma regla que stickersDeEscenarioValidos de coleccion.js: un array de
-- hasta 12 objetos con exactamente esas 7 claves, instanceId único de 1 a 40
-- caracteres, el centro dentro del escenario, giro de -45 a 45, escala de 0.8
-- a 1.3 y capa entera de 1 a 12. No mira los ids ni la colección: eso es
-- NO_EXISTE y NO_LO_TENES. Interna (la usa el check de la tabla).
create function stickers_de_escenario_validos(p jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $fn$
declare
  c_max_stickers constant integer := 12;
  c_max_largo_de_instancia constant integer := 40;
  c_giro_maximo constant integer := 45;
  c_escala_minima constant numeric := 0.8;
  c_escala_maxima constant numeric := 1.3;
  e jsonb;
  v_vistos text[] := '{}';
begin
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > c_max_stickers then
    return false;
  end if;
  for e in select x from jsonb_array_elements(p) x loop
    if jsonb_typeof(e) <> 'object'
       or (select array_agg(k order by k) from jsonb_object_keys(e) k)
          <> array['instanceId', 'rotation', 'scale', 'stickerId', 'xPct', 'yPct', 'zIndex']
       or jsonb_typeof(e->'instanceId') <> 'string'
       or jsonb_typeof(e->'stickerId') <> 'string'
       or jsonb_typeof(e->'xPct') <> 'number'
       or jsonb_typeof(e->'yPct') <> 'number'
       or jsonb_typeof(e->'rotation') <> 'number'
       or jsonb_typeof(e->'scale') <> 'number'
       or jsonb_typeof(e->'zIndex') <> 'number' then
      return false;
    end if;
    if char_length(e->>'instanceId') not between 1 and c_max_largo_de_instancia
       or e->>'instanceId' = any (v_vistos)
       or char_length(e->>'stickerId') = 0
       or (e->>'xPct')::numeric not between 0 and 100
       or (e->>'yPct')::numeric not between 0 and 100
       or (e->>'rotation')::numeric not between -c_giro_maximo and c_giro_maximo
       or (e->>'scale')::numeric not between c_escala_minima and c_escala_maxima
       or (e->>'zIndex')::numeric <> trunc((e->>'zIndex')::numeric)
       or (e->>'zIndex')::numeric not between 1 and c_max_stickers then
      return false;
    end if;
    v_vistos := v_vistos || (e->>'instanceId');
  end loop;
  return true;
end;
$fn$;


/* =====================================================================
   3. escenario_jugador: sin slots, con stickers libres
   ===================================================================== */

alter table escenario_jugador
  drop column slot_alto_izq,
  drop column slot_alto_der,
  drop column slot_bajo_der,
  add column stickers jsonb not null default '[]'::jsonb
    constraint escenario_jugador_stickers_check check (public.stickers_de_escenario_validos(stickers));

-- Igual que en 0077, ahora con los stickers pegados en vez de los slots.
create or replace function sellar_escenario_jugador()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if tg_op = 'UPDATE' and (new.jugador_id, new.club_id) is distinct from (old.jugador_id, old.club_id) then
    raise exception 'ESCENARIO_DE_OTRO' using errcode = 'P0001';
  end if;
  if (new.fondo_id is not null and not public.coleccion_tiene(new.jugador_id, 'fondo', new.fondo_id))
     or (new.sticker_carta is not null and not public.coleccion_tiene(new.jugador_id, 'sticker', new.sticker_carta))
     or exists (
       select 1
       from jsonb_array_elements(new.stickers) s
       where not public.coleccion_tiene(new.jugador_id, 'sticker', s->>'stickerId')
     ) then
    raise exception 'NO_LO_TENES' using errcode = 'P0001';
  end if;
  new.cambiado_en := now();
  return new;
end;
$fn$;

comment on table escenario_jugador is
  'El escenario de la Vitrina de cada jugador: fondo, sticker del dorso de la carta y hasta 12 stickers pegados donde quiera alrededor (stickers). Cerrada a todos: se escribe por guardar_mi_escenario y se lee por mi_coleccion (el jugador). Sólo lleva lo que el jugador tiene. v0078.';


/* =====================================================================
   4. Las RPC
   ===================================================================== */

-- { stickers, fondos, escenario }: los ids que tiene (ordenados) y su
-- escenario { fondo, carta, stickers: [...] }; sin escenario guardado, fondo y
-- carta null y stickers []. Null si quien llama no es un jugador con cuenta
-- vigente.
create or replace function mi_coleccion()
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
      select jsonb_build_object('fondo', e.fondo_id, 'carta', e.sticker_carta, 'stickers', e.stickers)
      from public.escenario_jugador e
      where e.jugador_id = v_jugador
    ), jsonb_build_object('fondo', null, 'carta', null, 'stickers', '[]'::jsonb))
  );
end;
$fn$;

drop function guardar_mi_escenario(text, text, text[]);

-- Guarda su escenario y devuelve mi_coleccion(). p_stickers son los pegados
-- (ver stickers_de_escenario_validos). Errores con código (P0001), antes de
-- tocar nada: STICKERS_INVALIDOS (no cumplen la forma), NO_EXISTE (un id que
-- no es del catálogo), NO_LO_TENES (uno que todavía no ganó). Null si quien
-- llama no es un jugador con cuenta vigente.
create function guardar_mi_escenario(p_fondo text, p_carta text, p_stickers jsonb)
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
  if not public.stickers_de_escenario_validos(p_stickers) then
    raise exception 'STICKERS_INVALIDOS' using errcode = 'P0001';
  end if;

  -- El catálogo es el dominio: un id que no está, no pasa el cast.
  begin
    perform p_fondo::public.id_de_fondo, p_carta::public.id_de_sticker;
    perform (s->>'stickerId')::public.id_de_sticker from jsonb_array_elements(p_stickers) s;
  exception when check_violation then
    raise exception 'NO_EXISTE' using errcode = 'P0001';
  end;

  if (p_fondo is not null and not public.coleccion_tiene(v_jugador, 'fondo', p_fondo))
     or (p_carta is not null and not public.coleccion_tiene(v_jugador, 'sticker', p_carta))
     or exists (
       select 1 from jsonb_array_elements(p_stickers) s
       where not public.coleccion_tiene(v_jugador, 'sticker', s->>'stickerId')
     ) then
    raise exception 'NO_LO_TENES' using errcode = 'P0001';
  end if;

  select j.club_id into v_club from public.jugador j where j.id = v_jugador;
  insert into public.escenario_jugador (jugador_id, club_id, fondo_id, sticker_carta, stickers)
  values (v_jugador, v_club, p_fondo, p_carta, p_stickers)
  on conflict (jugador_id) do update set
    fondo_id = excluded.fondo_id,
    sticker_carta = excluded.sticker_carta,
    stickers = excluded.stickers;

  return public.mi_coleccion();
end;
$fn$;


/* =====================================================================
   5. Permisos de ejecución
   ===================================================================== */

-- create or replace conserva los permisos de coleccion_inicial, ruleta_gajos,
-- sellar_escenario_jugador y mi_coleccion (0077). Lo nuevo arranca cerrado.
revoke execute on function stickers_de_escenario_validos(jsonb)          from public, anon, authenticated;
revoke execute on function guardar_mi_escenario(text, text, jsonb)       from public, anon;
grant execute on function guardar_mi_escenario(text, text, jsonb)        to authenticated;
