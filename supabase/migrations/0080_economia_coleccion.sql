-- ECONOMÍA DE LA VITRINA (1/2): catálogo único, colección ganada, sobres con
-- premios, compras, buffs, protectores de racha y la libreta de puntos con
-- gastos. Spec: docs/gamificacion-visual/ECONOMIA-SPEC.md. Tasks:
-- docs/gamificacion-visual/ECONOMIA-TASKS.md (E2). La ruleta v2 y la Tienda
-- (comprar, rotación) son 0081.
--
-- Antes de aplicar: npm run backup (docs/guias/BACKUP.md). Necesita 0072, 0073,
-- 0077, 0078 y 0079. Orden: backup, `npx supabase db push --remote`,
-- tests/verificarEconomia.sql y recién después el código que llama a esto.
--
-- Son datos de menores. Mismas reglas que 0077:
--   * Las tablas nuevas con datos de un chico (coleccion_jugador, sobre_jugador,
--     compra, buff_jugador, protector_racha) no tienen grants ni policies: las
--     escriben y leen sólo las funciones de abajo, que corren como dueño y
--     arrancan por mi_jugador(). Un sello frena lo que no puede pasar aunque
--     escriba el service role.
--   * El catálogo (coleccionable) no es dato personal: authenticated lo lee.
--   * La base sortea con random(); el cliente sólo anima.
--
-- Decisiones que quedan a la vista:
--   * El tipo de los escenarios sigue siendo `fondo` (giro_semanal, coleccion_de
--     y la app ya lo usan así). `fondo_carta` es el fondo de adentro de la carta.
--   * Los dominios id_de_sticker e id_de_fondo dejan de llevar la lista: sólo el
--     formato. La lista vive en coleccionable (un sticker nuevo es un insert).
--   * `merito` nunca sale de un sobre, de la Tienda ni de la ruleta: lo filtran
--     los sorteos y el sello de coleccion_jugador exige origen `merito` para él.
--   * Repetido: se re-sortea dentro de la misma rareza entre lo que falta; si
--     no queda nada, se muestra uno repetido de esa rareza y se compensa con
--     puntos (motivo `duplicado`).
--   * Sobres por hito: al cambiar de calidad, uno de la calidad nueva; al
--     cambiar sólo de división, uno de Bronce. Sólo hitos desde el lunes
--     2026-12-07 (sin retroactivos). Se acreditan al leer mis_sobres().
--   * Cuenta de prueba (0079, «admin»): abre sobres sin guardar premios ni
--     puntos, y abrir_sobre_de_prueba sortea cualquier calidad sin escribir.
--
-- Los valores fijos (probabilidades, compensaciones, catálogo, errores) los
-- espejan src/data/economia.js y src/data/coleccion.js:
-- tests/contratoEconomia.test.js compara.

do $$
begin
  if to_regprocedure('public.es_cuenta_de_prueba(uuid)') is null
     or to_regprocedure('public.stickers_de_escenario_validos(jsonb)') is null
     or to_regclass('public.movimiento_puntos') is null then
    raise exception '0080 necesita 0073, 0077, 0078 y 0079 aplicadas.';
  end if;
end $$;


/* =====================================================================
   1. coleccionable: el catálogo único
   ===================================================================== */

create table coleccionable (
  tipo text not null check (tipo in ('sticker', 'fondo', 'fondo_carta', 'titulo')),
  id text not null check (id ~ '^[a-z0-9-]{1,40}$'),
  rareza text not null check (rareza in ('comun', 'raro', 'epico', 'legendario')),
  -- inicial: lo tiene todo jugador. sobre: sale de sobres, Tienda y ruleta.
  -- merito: sólo por un logro real (nunca sorteado ni vendido).
  origen text not null check (origen in ('inicial', 'sobre', 'merito')),
  primary key (tipo, id)
);

-- El catálogo crece con inserts en migraciones; lo que ya existe no se
-- renombra ni se borra (rompería colecciones y escenarios guardados).
create function sellar_coleccionable()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if tg_op = 'DELETE' then
    raise exception 'CATALOGO_NO_SE_BORRA' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and (new.tipo, new.id) is distinct from (old.tipo, old.id) then
    raise exception 'CATALOGO_NO_SE_RENOMBRA' using errcode = 'P0001';
  end if;
  return new;
end;
$fn$;

create trigger coleccionable_sellar
  before update or delete on coleccionable
  for each row execute function sellar_coleccionable();

alter table coleccionable enable row level security;
revoke all on coleccionable from public, anon, authenticated;
grant select (tipo, id, rareza, origen) on coleccionable to authenticated;
create policy coleccionable_leer on coleccionable for select to authenticated using (true);

comment on table coleccionable is
  'Catálogo de la Vitrina: stickers, escenarios (tipo fondo), fondos de carta y títulos, con rareza y origen (inicial, sobre, merito). Lectura para authenticated; se escribe sólo en migraciones. v0080.';

-- Los 38 stickers de 0078, los 4 escenarios de 0077 y lo nuevo. Inicial = lo
-- que coleccion_inicial() daba en 0078 (los comunes y parquet y
-- cancha-nocturna), así nadie pierde nada.
insert into coleccionable (tipo, id, rareza, origen) values
  ('sticker', 'zapatillas', 'comun', 'inicial'),
  ('sticker', 'triple', 'comun', 'inicial'),
  ('sticker', 'tapon', 'comun', 'inicial'),
  ('sticker', 'bandera', 'comun', 'inicial'),
  ('sticker', 'latido-leproso', 'comun', 'inicial'),
  ('sticker', 'glorioso', 'comun', 'inicial'),
  ('sticker', 'megafono', 'comun', 'inicial'),
  ('sticker', 'escudo-historico', 'comun', 'inicial'),
  ('sticker', 'escudo-estrellas', 'comun', 'inicial'),
  ('sticker', 'escudo-clasico', 'comun', 'inicial'),
  ('sticker', 'amar-estos-colores', 'comun', 'inicial'),
  ('sticker', 'nob-letras', 'comun', 'inicial'),
  ('sticker', 'nob-ovalo', 'comun', 'inicial'),
  ('sticker', 'nob-1903', 'comun', 'inicial'),
  ('sticker', 'newells-letras', 'comun', 'inicial'),
  ('sticker', 'silencio-no-es-mi-idioma', 'comun', 'inicial'),
  ('sticker', 'prohibido-el-silencio', 'comun', 'inicial'),
  ('sticker', 'dejarlo-todo', 'comun', 'inicial'),
  ('sticker', 'dos-colores-una-pasion', 'comun', 'inicial'),
  ('sticker', 'banner-rojinegro', 'comun', 'inicial'),
  ('sticker', 'tablero', 'comun', 'inicial'),
  ('sticker', 'red-limpia', 'comun', 'inicial'),
  ('sticker', 'adentro', 'comun', 'inicial'),
  ('sticker', 'pizarra', 'comun', 'inicial'),
  ('sticker', 'ice-in-my-veins', 'raro', 'sobre'),
  ('sticker', 'volcada', 'raro', 'sobre'),
  ('sticker', 'estadio-cubierto', 'raro', 'sobre'),
  ('sticker', 'fundado-1903', 'raro', 'sobre'),
  ('sticker', 'estrella-74', 'raro', 'sobre'),
  ('sticker', 'si-muero-lepra', 'raro', 'sobre'),
  ('sticker', 'mas-grande-del-interior', 'raro', 'sobre'),
  ('sticker', 'corona', 'epico', 'sobre'),
  ('sticker', 'escudo-monograma', 'epico', 'sobre'),
  ('sticker', 'cero-uno', 'epico', 'sobre'),
  ('sticker', 'coloso', 'raro', 'merito'),
  ('sticker', 'aro-en-llamas', 'epico', 'merito'),
  ('sticker', 'copa', 'epico', 'merito'),
  ('sticker', 'tablero-roto', 'epico', 'merito'),
  ('fondo', 'parquet', 'comun', 'inicial'),
  ('fondo', 'cancha-nocturna', 'comun', 'inicial'),
  ('fondo', 'tunel', 'comun', 'sobre'),
  ('fondo', 'estadio', 'raro', 'sobre'),
  ('fondo', 'tribuna-rojinegra', 'raro', 'sobre'),
  ('fondo', 'vestuario', 'epico', 'sobre'),
  ('fondo', 'coloso-de-noche', 'legendario', 'sobre'),
  ('fondo', 'noche-de-campeon', 'epico', 'merito'),
  ('fondo_carta', 'tactica', 'comun', 'inicial'),
  ('fondo_carta', 'marmol', 'comun', 'inicial'),
  ('fondo_carta', 'fuego', 'raro', 'sobre'),
  ('fondo_carta', 'rayos', 'raro', 'sobre'),
  ('fondo_carta', 'holograma', 'epico', 'sobre'),
  ('fondo_carta', 'destacado', 'epico', 'merito'),
  ('fondo_carta', 'en-llamas', 'epico', 'merito'),
  ('fondo_carta', 'volvio', 'epico', 'merito'),
  ('fondo_carta', 'record', 'epico', 'merito'),
  ('titulo', 'sexto-hombre', 'comun', 'sobre'),
  ('titulo', 'incansable', 'comun', 'sobre'),
  ('titulo', 'buen-companero', 'comun', 'sobre'),
  ('titulo', 'motor', 'comun', 'sobre'),
  ('titulo', 'francotirador', 'raro', 'sobre'),
  ('titulo', 'muralla', 'raro', 'sobre'),
  ('titulo', 'ladron-de-pelotas', 'raro', 'sobre'),
  ('titulo', 'rey-del-rebote', 'raro', 'sobre'),
  ('titulo', 'clutch', 'epico', 'sobre'),
  ('titulo', 'todo-terreno', 'epico', 'sobre'),
  ('titulo', 'corazon-rojinegro', 'legendario', 'sobre'),
  ('titulo', 'leyenda-del-coloso', 'legendario', 'sobre'),
  ('titulo', 'capitan', 'epico', 'merito'),
  ('titulo', 'mano-caliente', 'epico', 'merito'),
  ('titulo', 'hombre-de-hierro', 'epico', 'merito'),
  ('titulo', 'record-personal', 'raro', 'merito');


/* =====================================================================
   2. Los dominios: sólo el formato; la lista es coleccionable
   ===================================================================== */

do $$
declare
  r record;
begin
  for r in
    select t.typname, c.conname
    from pg_catalog.pg_constraint c
    join pg_catalog.pg_type t on t.oid = c.contypid
    where c.contype = 'c'
      and c.contypid in ('public.id_de_sticker'::regtype, 'public.id_de_fondo'::regtype)
  loop
    execute format('alter domain public.%I drop constraint %I', r.typname, r.conname);
  end loop;
end $$;

alter domain id_de_sticker add constraint id_de_sticker_formato check (value ~ '^[a-z0-9-]{1,40}$');
alter domain id_de_fondo add constraint id_de_fondo_formato check (value ~ '^[a-z0-9-]{1,40}$');

create function existe_coleccionable(p_tipo text, p_id text)
returns boolean
language sql
stable
set search_path = ''
as $fn$
  select exists (select 1 from public.coleccionable c where c.tipo = p_tipo and c.id = p_id);
$fn$;


/* =====================================================================
   3. coleccion_jugador: lo ganado (sobres, Tienda, ruleta, mérito)
   ===================================================================== */

create table coleccion_jugador (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references club(id),
  jugador_id uuid not null,
  tipo text not null,
  item_id text not null,
  variante text not null default 'normal' check (variante in ('normal', 'holo')),
  origen text not null check (origen in ('sobre', 'tienda', 'ruleta', 'merito')),
  creado_en timestamptz not null default now(),
  unique (jugador_id, tipo, item_id, variante),
  constraint coleccion_jugador_holo_es_sticker check (variante = 'normal' or tipo = 'sticker'),
  foreign key (tipo, item_id) references coleccionable (tipo, id),
  foreign key (club_id, jugador_id) references jugador (club_id, id)
);

create index coleccion_jugador_club_id_idx on coleccion_jugador (club_id);

-- No se edita. Lo de mérito sólo entra como mérito, y lo inicial no se
-- «gana» (salvo su variante holo).
create function sellar_coleccion_jugador()
returns trigger
language plpgsql
set search_path = ''
as $fn$
declare
  v_origen text;
begin
  if tg_op = 'UPDATE' then
    raise exception 'COLECCION_INMUTABLE' using errcode = 'P0001';
  end if;
  select c.origen into v_origen from public.coleccionable c where c.tipo = new.tipo and c.id = new.item_id;
  if (v_origen = 'merito') <> (new.origen = 'merito')
     or (v_origen = 'inicial' and new.variante = 'normal') then
    raise exception 'ORIGEN_FUERA_DE_REGLA' using errcode = 'P0001';
  end if;
  new.creado_en := now();
  return new;
end;
$fn$;

create trigger coleccion_jugador_sellar
  before insert or update on coleccion_jugador
  for each row execute function sellar_coleccion_jugador();

alter table coleccion_jugador enable row level security;
revoke all on coleccion_jugador from public, anon, authenticated;
-- Sin grant y sin policy a propósito.

comment on table coleccion_jugador is
  'Lo que cada jugador ganó de la Vitrina (sobres, Tienda, ruleta v2, mérito), con su variante (normal u holo). Cerrada a todos: la escriben las funciones de 0080/0081 y se lee por mi_coleccion. No se edita. v0080.';


/* =====================================================================
   4. La colección calculada, con lo ganado
   ===================================================================== */

-- Lo inicial sale del catálogo (antes, una lista aparte en 0078).
create or replace function coleccion_inicial()
returns table (tipo text, id text)
language sql
stable
set search_path = ''
as $fn$
  select c.tipo, c.id from public.coleccionable c where c.origen = 'inicial';
$fn$;

-- Todo el catálogo, para la cuenta de prueba (antes leía los dominios).
create or replace function coleccion_completa()
returns table (tipo text, id text)
language sql
stable
set search_path = ''
as $fn$
  select c.tipo, c.id from public.coleccionable c;
$fn$;

-- [tipo, id]: inicial, giros viejos, lo ganado (un holo cuenta como tenerlo)
-- y, a la cuenta de prueba, todo.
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
  where g.jugador_id = p_jugador and g.premio_tipo in ('sticker', 'fondo')
  union
  select c.tipo, c.item_id
  from public.coleccion_jugador c
  where c.jugador_id = p_jugador
  union
  select c.tipo, c.id from public.coleccion_completa() c
  where public.es_cuenta_de_prueba(p_jugador);
$fn$;

create function tiene_holo(p_jugador uuid, p_sticker text)
returns boolean
language sql
stable
set search_path = ''
as $fn$
  select exists (
           select 1 from public.coleccion_jugador c
           where c.jugador_id = p_jugador and c.tipo = 'sticker' and c.item_id = p_sticker and c.variante = 'holo')
      or (public.es_cuenta_de_prueba(p_jugador) and public.existe_coleccionable('sticker', p_sticker));
$fn$;


/* =====================================================================
   5. escenario_jugador: título, fondo de carta y stickers holo
   ===================================================================== */

-- Como en 0078, con una octava clave opcional: `variante` (normal u holo).
create or replace function stickers_de_escenario_validos(p jsonb)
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
  v_claves text[];
  v_vistos text[] := '{}';
begin
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > c_max_stickers then
    return false;
  end if;
  for e in select x from jsonb_array_elements(p) x loop
    if jsonb_typeof(e) <> 'object' then
      return false;
    end if;
    select array_agg(k order by k) into v_claves from jsonb_object_keys(e) k where k <> 'variante';
    if v_claves is distinct from array['instanceId', 'rotation', 'scale', 'stickerId', 'xPct', 'yPct', 'zIndex']
       or (e ? 'variante' and (jsonb_typeof(e->'variante') <> 'string' or e->>'variante' not in ('normal', 'holo')))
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

alter table escenario_jugador
  add column titulo_id text check (titulo_id ~ '^[a-z0-9-]{1,40}$'),
  add column fondo_carta_id text check (fondo_carta_id ~ '^[a-z0-9-]{1,40}$');

-- Si un escenario guardado lleva algo que el jugador no tiene (o no existe).
-- Interna: la usan el sello y guardar_mi_vitrina.
create function escenario_falta_algo(p_jugador uuid, p_fondo text, p_carta text, p_stickers jsonb,
                                     p_titulo text, p_fondo_carta text)
returns boolean
language sql
stable
set search_path = ''
as $fn$
  select (p_fondo is not null and not public.coleccion_tiene(p_jugador, 'fondo', p_fondo))
      or (p_carta is not null and not public.coleccion_tiene(p_jugador, 'sticker', p_carta))
      or (p_titulo is not null and not public.coleccion_tiene(p_jugador, 'titulo', p_titulo))
      or (p_fondo_carta is not null and not public.coleccion_tiene(p_jugador, 'fondo_carta', p_fondo_carta))
      or exists (
           select 1 from jsonb_array_elements(p_stickers) s
           where not public.coleccion_tiene(p_jugador, 'sticker', s->>'stickerId')
              or (s->>'variante' = 'holo' and not public.tiene_holo(p_jugador, s->>'stickerId')));
$fn$;

create or replace function sellar_escenario_jugador()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if tg_op = 'UPDATE' and (new.jugador_id, new.club_id) is distinct from (old.jugador_id, old.club_id) then
    raise exception 'ESCENARIO_DE_OTRO' using errcode = 'P0001';
  end if;
  if public.escenario_falta_algo(new.jugador_id, new.fondo_id, new.sticker_carta, new.stickers,
                                 new.titulo_id, new.fondo_carta_id) then
    raise exception 'NO_LO_TENES' using errcode = 'P0001';
  end if;
  new.cambiado_en := now();
  return new;
end;
$fn$;


/* =====================================================================
   6. Sobres, compras, buffs y protectores
   ===================================================================== */

create table sobre_jugador (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references club(id),
  jugador_id uuid not null,
  calidad text not null check (calidad in ('bronce', 'plata', 'oro', 'club', 'leyenda')),
  origen text not null check (origen in ('tienda', 'ruleta', 'hito')),
  -- Lo que lo hace único: la compra, el lunes del giro o el del hito.
  referencia text not null check (char_length(referencia) between 1 and 64),
  creado_en timestamptz not null default now(),
  abierto_en timestamptz,
  -- Los 3 premios que sorteó la base al abrirlo.
  contenido jsonb,
  unique (jugador_id, origen, referencia),
  constraint sobre_abierto_con_contenido check ((abierto_en is null) = (contenido is null)),
  foreign key (club_id, jugador_id) references jugador (club_id, id)
);

create index sobre_jugador_club_id_idx on sobre_jugador (club_id);
create index sobre_jugador_sin_abrir_idx on sobre_jugador (jugador_id) where abierto_en is null;

-- Un sobre nace cerrado y sólo se abre una vez; nada más cambia.
create function sellar_sobre_jugador()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if tg_op = 'INSERT' then
    if new.abierto_en is not null then
      raise exception 'SOBRE_NACE_CERRADO' using errcode = 'P0001';
    end if;
    new.creado_en := now();
    return new;
  end if;
  if old.abierto_en is not null
     or (new.id, new.club_id, new.jugador_id, new.calidad, new.origen, new.referencia, new.creado_en)
        is distinct from (old.id, old.club_id, old.jugador_id, old.calidad, old.origen, old.referencia, old.creado_en) then
    raise exception 'SOBRE_INMUTABLE' using errcode = 'P0001';
  end if;
  new.abierto_en := now();
  return new;
end;
$fn$;

create trigger sobre_jugador_sellar
  before insert or update on sobre_jugador
  for each row execute function sellar_sobre_jugador();

alter table sobre_jugador enable row level security;
revoke all on sobre_jugador from public, anon, authenticated;

comment on table sobre_jugador is
  'Sobres de la Vitrina de cada jugador (Tienda, ruleta, hitos de la carta): cerrados hasta que se abren una vez, con los 3 premios que sorteó la base. Cerrada a todos: mis_sobres y abrir_sobre (el jugador). v0080.';


create table compra (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references club(id),
  jugador_id uuid not null,
  articulo_tipo text not null check (articulo_tipo in ('sobre', 'protector', 'sticker', 'fondo', 'fondo_carta', 'titulo')),
  articulo_id text check (articulo_id ~ '^[a-z0-9-]{1,40}$'),
  variante text not null default 'normal' check (variante in ('normal', 'holo')),
  -- El precio de ese momento: la fila negativa de la libreta lo copia.
  precio integer not null check (precio > 0),
  creado_en timestamptz not null default now(),
  foreign key (club_id, jugador_id) references jugador (club_id, id)
);

create index compra_jugador_idx on compra (jugador_id);
create index compra_club_id_idx on compra (club_id);

create function sellar_compra()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if tg_op = 'UPDATE' then
    raise exception 'COMPRA_INMUTABLE' using errcode = 'P0001';
  end if;
  new.creado_en := now();
  return new;
end;
$fn$;

create trigger compra_sellar
  before insert or update on compra
  for each row execute function sellar_compra();

alter table compra enable row level security;
revoke all on compra from public, anon, authenticated;

comment on table compra is
  'Compras de la Tienda con puntos (nunca plata): qué y a qué precio. Cerrada a todos: la escribe comprar (0081). No se edita. v0080.';


create table buff_jugador (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references club(id),
  jugador_id uuid not null,
  tipo text not null check (tipo in ('suerte_epica_x2', 'puntos_x2')),
  origen text not null check (origen in ('ruleta', 'tienda')),
  referencia text not null check (char_length(referencia) between 1 and 64),
  -- puntos_x2: de `desde` a `hasta` (7 días). suerte_epica_x2: los próximos
  -- sobres_restantes sobres abiertos.
  desde date not null,
  hasta date,
  sobres_restantes smallint,
  creado_en timestamptz not null default now(),
  unique (jugador_id, origen, referencia),
  constraint buff_forma check (
    (tipo = 'puntos_x2' and hasta is not null and hasta >= desde and sobres_restantes is null)
    or (tipo = 'suerte_epica_x2' and hasta is null and sobres_restantes between 0 and 2)),
  foreign key (club_id, jugador_id) references jugador (club_id, id)
);

create index buff_jugador_jugador_idx on buff_jugador (jugador_id, tipo);
create index buff_jugador_club_id_idx on buff_jugador (club_id);

-- Lo único que cambia es la suerte que se gasta, de a un sobre.
create function sellar_buff_jugador()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if tg_op = 'INSERT' then
    new.creado_en := now();
    return new;
  end if;
  if (new.id, new.club_id, new.jugador_id, new.tipo, new.origen, new.referencia, new.desde, new.hasta, new.creado_en)
     is distinct from (old.id, old.club_id, old.jugador_id, old.tipo, old.origen, old.referencia, old.desde, old.hasta, old.creado_en)
     or new.sobres_restantes is distinct from old.sobres_restantes - 1 then
    raise exception 'BUFF_INMUTABLE' using errcode = 'P0001';
  end if;
  return new;
end;
$fn$;

create trigger buff_jugador_sellar
  before insert or update on buff_jugador
  for each row execute function sellar_buff_jugador();

alter table buff_jugador enable row level security;
revoke all on buff_jugador from public, anon, authenticated;

comment on table buff_jugador is
  'Buffs de la Vitrina (Suerte Épica x2 por sobres, Puntos x2 por 7 días). Cerrada a todos: los escriben la ruleta y la Tienda (0081). v0080.';


create table protector_racha (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references club(id),
  jugador_id uuid not null,
  origen text not null check (origen in ('ruleta', 'tienda')),
  referencia text not null check (char_length(referencia) between 1 and 64),
  creado_en timestamptz not null default now(),
  -- El día que cubrió (E12). Null: guardado.
  usado_en date,
  unique (jugador_id, origen, referencia),
  foreign key (club_id, jugador_id) references jugador (club_id, id)
);

create index protector_racha_jugador_idx on protector_racha (jugador_id) where usado_en is null;
create index protector_racha_club_id_idx on protector_racha (club_id);

-- A lo sumo 2 guardados (MAX_PROTECTORES de economia.js); al usarse sólo
-- cambia usado_en, una vez.
create function sellar_protector_racha()
returns trigger
language plpgsql
set search_path = ''
as $fn$
declare
  c_max constant integer := 2;
begin
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtextextended('protector:' || new.jugador_id::text, 0));
    if new.usado_en is not null
       or (select count(*) from public.protector_racha p where p.jugador_id = new.jugador_id and p.usado_en is null) >= c_max then
      raise exception 'TOPE_DE_PROTECTORES' using errcode = 'P0001';
    end if;
    new.creado_en := now();
    return new;
  end if;
  if old.usado_en is not null or new.usado_en is null
     or (new.id, new.club_id, new.jugador_id, new.origen, new.referencia, new.creado_en)
        is distinct from (old.id, old.club_id, old.jugador_id, old.origen, old.referencia, old.creado_en) then
    raise exception 'PROTECTOR_INMUTABLE' using errcode = 'P0001';
  end if;
  return new;
end;
$fn$;

create trigger protector_racha_sellar
  before insert or update on protector_racha
  for each row execute function sellar_protector_racha();

alter table protector_racha enable row level security;
revoke all on protector_racha from public, anon, authenticated;

comment on table protector_racha is
  'Protectores de racha de cada jugador (máximo 2 guardados). Cerrada a todos: los escriben la ruleta y la Tienda (0081); el uso, E12. v0080.';


/* =====================================================================
   7. La libreta de puntos: gastos, compensaciones y Puntos x2
   ===================================================================== */

alter table movimiento_puntos
  drop constraint movimiento_puntos_motivo_check,
  add constraint movimiento_puntos_motivo_check check (motivo in (
    'presente', 'racha', 'reconocimiento', 'marca_personal', 'volvio_de_lesion', 'ruleta',
    'compra', 'duplicado', 'bonus_x2'));

-- Si los puntos de un movimiento son los de su regla. Los motivos de 0073 y
-- 0077 siguen fijos; `ruleta` suma 10 y 15 (gajos de 0081); `compra` es menos
-- el precio de su compra; `duplicado`, la compensación de una rareza
-- (COMPENSACION_POR_RAREZA de economia.js); `bonus_x2`, lo mismo que el
-- movimiento que duplica («motivo:referencia»). Interna.
create function puntos_validos(p_jugador uuid, p_motivo text, p_referencia text, p_puntos integer)
returns boolean
language sql
stable
set search_path = ''
as $fn$
  select case p_motivo
    when 'ruleta' then p_puntos in (5, 10, 15)
    when 'compra' then exists (
      select 1 from public.compra c
      where c.id::text = p_referencia and c.jugador_id = p_jugador and p_puntos = -c.precio)
    when 'duplicado' then p_puntos in (5, 10, 20, 40)
    when 'bonus_x2' then exists (
      select 1 from public.movimiento_puntos m
      where m.jugador_id = p_jugador and m.motivo || ':' || m.referencia = p_referencia
        and m.motivo in ('presente', 'racha', 'reconocimiento', 'marca_personal', 'volvio_de_lesion')
        and m.puntos = p_puntos)
    else p_puntos is not distinct from public.puntos_por_motivo(p_motivo)
  end;
$fn$;

-- La de 0073 con puntos_validos en vez del valor fijo.
create or replace function sellar_movimiento_puntos()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if tg_op = 'UPDATE' then
    raise exception 'MOVIMIENTO_INMUTABLE' using errcode = 'P0001';
  end if;
  if not public.puntos_validos(new.jugador_id, new.motivo, new.referencia, new.puntos) then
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

-- Puntos x2: un logro de entrenamiento con el buff activo ese día trae una
-- fila `bonus_x2` igual. Va por trigger para no reescribir puntos_acreditar
-- (0073), y se borra con el original (un reconocimiento borrado).
create function puntos_bonus_x2()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if tg_op = 'DELETE' then
    delete from public.movimiento_puntos m
    where m.jugador_id = old.jugador_id and m.motivo = 'bonus_x2' and m.referencia = old.motivo || ':' || old.referencia;
    return old;
  end if;
  if exists (
    select 1 from public.buff_jugador b
    where b.jugador_id = new.jugador_id and b.tipo = 'puntos_x2' and new.fecha between b.desde and b.hasta
  ) then
    insert into public.movimiento_puntos (club_id, jugador_id, fecha, motivo, referencia, puntos)
    values (new.club_id, new.jugador_id, new.fecha, 'bonus_x2', new.motivo || ':' || new.referencia, new.puntos)
    on conflict (jugador_id, motivo, referencia) do nothing;
  end if;
  return new;
end;
$fn$;

-- Dos triggers: el WHEN de uno de DELETE no puede mirar NEW.
create trigger movimiento_puntos_bonus_x2_alta
  after insert on movimiento_puntos
  for each row
  when (new.motivo in ('presente', 'racha', 'reconocimiento', 'marca_personal', 'volvio_de_lesion'))
  execute function puntos_bonus_x2();

create trigger movimiento_puntos_bonus_x2_baja
  after delete on movimiento_puntos
  for each row
  when (old.motivo in ('presente', 'racha', 'reconocimiento', 'marca_personal', 'volvio_de_lesion'))
  execute function puntos_bonus_x2();


/* =====================================================================
   8. El sorteo de un sobre
   ===================================================================== */

-- {comun, raro, epico, legendario} en porcentajes enteros (PROBABILIDADES y
-- probabilidadesConSuerte de economia.js). Interna.
create function sobre_probabilidades(p_calidad text, p_suerte boolean)
returns integer[]
language plpgsql
immutable
set search_path = ''
as $fn$
declare
  p integer[] := case p_calidad
    when 'bronce' then array[75, 20, 4, 1]
    when 'plata' then array[60, 28, 10, 2]
    when 'oro' then array[45, 35, 16, 4]
    when 'club' then array[30, 38, 24, 8]
    when 'leyenda' then array[10, 35, 35, 20]
  end;
  v_libre integer;
  v_leg integer;
  v_epi integer;
  v_de_comun integer;
begin
  if p is null or not p_suerte then
    return p;
  end if;
  v_libre := p[1] + p[2];
  v_leg := least(p[4], v_libre);
  v_libre := v_libre - v_leg;
  v_epi := least(p[3], v_libre);
  v_de_comun := least(v_leg + v_epi, p[1]);
  return array[p[1] - v_de_comun, p[2] - (v_leg + v_epi - v_de_comun), p[3] + v_epi, p[4] + v_leg];
end;
$fn$;

create function sobre_compensacion(p_rareza text)
returns integer
language sql
immutable
set search_path = ''
as $fn$
  select case p_rareza when 'comun' then 5 when 'raro' then 10 when 'epico' then 20 when 'legendario' then 40 end;
$fn$;

-- Lo que puede salir de una rareza: lo del catálogo con origen `sobre` y, en
-- legendario, la variante holo de cada sticker que no es de mérito. Con
-- p_filtrar, sólo lo que el jugador todavía no tiene. Interna.
create function sobre_pool(p_jugador uuid, p_rareza text, p_filtrar boolean)
returns table (tipo text, id text, variante text)
language sql
stable
set search_path = ''
as $fn$
  select c.tipo, c.id, 'normal'
  from public.coleccionable c
  where c.origen = 'sobre' and c.rareza = p_rareza
    and (not p_filtrar or not public.coleccion_tiene(p_jugador, c.tipo, c.id))
  union all
  select 'sticker', c.id, 'holo'
  from public.coleccionable c
  where p_rareza = 'legendario' and c.tipo = 'sticker' and c.origen <> 'merito'
    and (not p_filtrar or not public.tiene_holo(p_jugador, c.id));
$fn$;

-- Los 3 premios: [{ tipo, id, variante, rareza, repetido, puntos }]. Sin
-- repetir dentro del sobre. Si de esa rareza no queda nada nuevo, uno
-- cualquiera de esa rareza con repetido = true y su compensación. No escribe
-- nada. Interna.
create function sobre_sortear(p_jugador uuid, p_calidad text, p_suerte boolean, p_filtrar boolean)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $fn$
declare
  c_premios constant integer := 3;
  v_p integer[] := public.sobre_probabilidades(p_calidad, p_suerte);
  v_rarezas constant text[] := array['comun', 'raro', 'epico', 'legendario'];
  v_salieron jsonb := '[]'::jsonb;
  v_n numeric;
  v_acum integer;
  v_rareza text;
  v_tipo text;
  v_id text;
  v_variante text;
begin
  if v_p is null then
    raise exception 'NO_EXISTE' using errcode = 'P0001';
  end if;
  for i in 1 .. c_premios loop
    v_n := random() * 100;
    v_acum := 0;
    v_rareza := 'legendario';
    for k in 1 .. 4 loop
      v_acum := v_acum + v_p[k];
      if v_n < v_acum then
        v_rareza := v_rarezas[k];
        exit;
      end if;
    end loop;

    select x.tipo, x.id, x.variante into v_tipo, v_id, v_variante
    from public.sobre_pool(p_jugador, v_rareza, p_filtrar) x
    where not v_salieron @> jsonb_build_array(jsonb_build_object('tipo', x.tipo, 'id', x.id, 'variante', x.variante))
    order by random()
    limit 1;

    if found then
      v_salieron := v_salieron || jsonb_build_array(jsonb_build_object(
        'tipo', v_tipo, 'id', v_id, 'variante', v_variante, 'rareza', v_rareza, 'repetido', false, 'puntos', 0));
    else
      select x.tipo, x.id, x.variante into v_tipo, v_id, v_variante
      from public.sobre_pool(p_jugador, v_rareza, false) x
      order by random()
      limit 1;
      v_salieron := v_salieron || jsonb_build_array(jsonb_build_object(
        'tipo', v_tipo, 'id', v_id, 'variante', v_variante, 'rareza', v_rareza, 'repetido', true,
        'puntos', public.sobre_compensacion(v_rareza)));
    end if;
  end loop;
  return v_salieron;
end;
$fn$;

-- Acredita los sobres de los hitos de la carta desde c_desde (ver arriba).
-- Idempotente: un hito es un (origen 'hito', lunes). Interna.
create function sobres_de_hitos(p_jugador uuid)
returns void
language plpgsql
volatile
set search_path = ''
as $fn$
declare
  c_desde constant date := date '2026-12-07';
  v_club uuid;
begin
  select j.club_id into v_club from public.jugador j where j.id = p_jugador;
  insert into public.sobre_jugador (club_id, jugador_id, calidad, origen, referencia)
  select v_club, p_jugador,
         case when x.calidad is distinct from x.calidad_ant then x.calidad else 'bronce' end,
         'hito', to_char(x.lunes, 'YYYY-MM-DD')
  from (
    select s.lunes, s.j->>'calidad' as calidad,
           lag(s.j->>'calidad') over (order by s.lunes) as calidad_ant,
           s.j->>'division' as division,
           lag(s.j->>'division') over (order by s.lunes) as division_ant,
           row_number() over (order by s.lunes) as n
    from (
      select c.lunes, public.carta_en_json(p_jugador, c.lunes) as j
      from public.carta_semana c
      where c.jugador_id = p_jugador
    ) s
  ) x
  where x.n > 1
    and x.lunes >= c_desde
    and (x.calidad is distinct from x.calidad_ant or x.division is distinct from x.division_ant)
    and x.calidad in ('bronce', 'plata', 'oro', 'club', 'leyenda')
  on conflict (jugador_id, origen, referencia) do nothing;
end;
$fn$;

-- La suerte que queda: los sobres con Suerte Épica x2 por abrir. Interna.
create function suerte_restante(p_jugador uuid)
returns integer
language sql
stable
set search_path = ''
as $fn$
  select coalesce(sum(b.sobres_restantes), 0)::integer
  from public.buff_jugador b
  where b.jugador_id = p_jugador and b.tipo = 'suerte_epica_x2';
$fn$;


/* =====================================================================
   9. Las RPC del jugador
   ===================================================================== */

-- { stickers, fondos, fondosCarta, titulos, holo, escenario }: lo que tiene
-- (ids ordenados; `fondos` son los escenarios, como en 0077) y su escenario
-- { fondo, carta, stickers, titulo, fondoCarta }. Null si quien llama no es
-- un jugador con cuenta vigente.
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
    'fondosCarta', coalesce((select jsonb_agg(c.id order by c.id) from public.coleccion_de(v_jugador) c
                             where c.tipo = 'fondo_carta'), '[]'::jsonb),
    'titulos', coalesce((select jsonb_agg(c.id order by c.id) from public.coleccion_de(v_jugador) c
                         where c.tipo = 'titulo'), '[]'::jsonb),
    'holo', coalesce((select jsonb_agg(c.id order by c.id) from public.coleccionable c
                      where c.tipo = 'sticker' and public.tiene_holo(v_jugador, c.id)), '[]'::jsonb),
    'escenario', coalesce((
      select jsonb_build_object('fondo', e.fondo_id, 'carta', e.sticker_carta, 'stickers', e.stickers,
                                'titulo', e.titulo_id, 'fondoCarta', e.fondo_carta_id)
      from public.escenario_jugador e
      where e.jugador_id = v_jugador
    ), jsonb_build_object('fondo', null, 'carta', null, 'stickers', '[]'::jsonb, 'titulo', null, 'fondoCarta', null))
  );
end;
$fn$;

-- Guarda toda la vitrina (escenario, stickers, título y fondo de carta) y
-- devuelve mi_coleccion(). Errores con código (P0001), antes de tocar nada:
-- STICKERS_INVALIDOS, NO_EXISTE (un id fuera del catálogo), NO_LO_TENES. Null
-- si quien llama no es un jugador con cuenta vigente.
create function guardar_mi_vitrina(p_fondo text, p_carta text, p_stickers jsonb, p_titulo text, p_fondo_carta text)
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
  if (p_fondo is not null and not public.existe_coleccionable('fondo', p_fondo))
     or (p_carta is not null and not public.existe_coleccionable('sticker', p_carta))
     or (p_titulo is not null and not public.existe_coleccionable('titulo', p_titulo))
     or (p_fondo_carta is not null and not public.existe_coleccionable('fondo_carta', p_fondo_carta))
     or exists (select 1 from jsonb_array_elements(p_stickers) s
                where not public.existe_coleccionable('sticker', s->>'stickerId')) then
    raise exception 'NO_EXISTE' using errcode = 'P0001';
  end if;
  if public.escenario_falta_algo(v_jugador, p_fondo, p_carta, p_stickers, p_titulo, p_fondo_carta) then
    raise exception 'NO_LO_TENES' using errcode = 'P0001';
  end if;

  select j.club_id into v_club from public.jugador j where j.id = v_jugador;
  insert into public.escenario_jugador (jugador_id, club_id, fondo_id, sticker_carta, stickers, titulo_id, fondo_carta_id)
  values (v_jugador, v_club, p_fondo, p_carta, p_stickers, p_titulo, p_fondo_carta)
  on conflict (jugador_id) do update set
    fondo_id = excluded.fondo_id,
    sticker_carta = excluded.sticker_carta,
    stickers = excluded.stickers,
    titulo_id = excluded.titulo_id,
    fondo_carta_id = excluded.fondo_carta_id;

  return public.mi_coleccion();
end;
$fn$;

-- La de 0078, para la app que todavía la llama: guarda lo mismo y deja el
-- título y el fondo de carta como estaban.
create or replace function guardar_mi_escenario(p_fondo text, p_carta text, p_stickers jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $fn$
declare
  v_jugador uuid := public.mi_jugador();
  v_titulo text;
  v_fondo_carta text;
begin
  if v_jugador is null then
    return null;
  end if;
  select e.titulo_id, e.fondo_carta_id into v_titulo, v_fondo_carta
  from public.escenario_jugador e where e.jugador_id = v_jugador;
  return public.guardar_mi_vitrina(p_fondo, p_carta, p_stickers, v_titulo, v_fondo_carta);
end;
$fn$;

-- { sinAbrir: [{ id, calidad, origen, creadoEn }], suerte }: los sobres por
-- abrir (antes acredita los de hitos) y cuántos sobres de Suerte Épica x2
-- quedan. Null si quien llama no es un jugador con cuenta vigente.
create function mis_sobres()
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
  perform public.sobres_de_hitos(v_jugador);
  return jsonb_build_object(
    'sinAbrir', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'calidad', s.calidad, 'origen', s.origen, 'creadoEn', s.creado_en)
                       order by s.creado_en)
      from public.sobre_jugador s
      where s.jugador_id = v_jugador and s.abierto_en is null
    ), '[]'::jsonb),
    'suerte', public.suerte_restante(v_jugador)
  );
end;
$fn$;

-- Abre un sobre suyo: { id, calidad, premios, conSuerte, yaAbierto }. Sortea
-- la base (con Suerte Épica x2 si le queda, y la gasta), guarda lo nuevo y
-- compensa lo repetido. Abrirlo de nuevo devuelve lo mismo con yaAbierto. A la
-- cuenta de prueba no le guarda premios ni puntos. NO_EXISTE si el sobre no es
-- suyo. Null si quien llama no es un jugador con cuenta vigente.
create function abrir_sobre(p_sobre uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $fn$
declare
  v_jugador uuid := public.mi_jugador();
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_sobre public.sobre_jugador%rowtype;
  v_buff uuid;
  v_prueba boolean;
  v_premios jsonb;
  v_i integer := 0;
  e jsonb;
begin
  if v_jugador is null then
    return null;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('economia:' || v_jugador::text, 0));

  select * into v_sobre from public.sobre_jugador s where s.id = p_sobre and s.jugador_id = v_jugador;
  if not found then
    raise exception 'NO_EXISTE' using errcode = 'P0001';
  end if;
  if v_sobre.abierto_en is not null then
    return jsonb_build_object('id', v_sobre.id, 'calidad', v_sobre.calidad, 'premios', v_sobre.contenido,
                              'conSuerte', false, 'yaAbierto', true);
  end if;

  v_prueba := public.es_cuenta_de_prueba(v_jugador);
  select b.id into v_buff
  from public.buff_jugador b
  where b.jugador_id = v_jugador and b.tipo = 'suerte_epica_x2' and b.sobres_restantes > 0
  order by b.creado_en
  limit 1;

  v_premios := public.sobre_sortear(v_jugador, v_sobre.calidad, v_buff is not null, not v_prueba);

  if v_buff is not null then
    update public.buff_jugador set sobres_restantes = sobres_restantes - 1 where id = v_buff;
  end if;

  if not v_prueba then
    for e in select x from jsonb_array_elements(v_premios) x loop
      v_i := v_i + 1;
      if (e->>'repetido')::boolean then
        insert into public.movimiento_puntos (club_id, jugador_id, fecha, motivo, referencia, puntos)
        values (v_sobre.club_id, v_jugador, v_hoy, 'duplicado', v_sobre.id::text || ':' || v_i, (e->>'puntos')::integer);
      else
        insert into public.coleccion_jugador (club_id, jugador_id, tipo, item_id, variante, origen)
        values (v_sobre.club_id, v_jugador, e->>'tipo', e->>'id', e->>'variante', 'sobre');
      end if;
    end loop;
  end if;

  update public.sobre_jugador set contenido = v_premios where id = v_sobre.id;

  return jsonb_build_object('id', v_sobre.id, 'calidad', v_sobre.calidad, 'premios', v_premios,
                            'conSuerte', v_buff is not null, 'yaAbierto', false);
end;
$fn$;

-- Sólo la cuenta de prueba: sortea un sobre de cualquier calidad (con o sin
-- suerte) sin filtrar lo que tiene y sin escribir nada. Para probar drops y
-- animaciones. Null a cualquier otro.
create function abrir_sobre_de_prueba(p_calidad text, p_suerte boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $fn$
declare
  v_jugador uuid := public.mi_jugador();
begin
  if v_jugador is null or not public.es_cuenta_de_prueba(v_jugador) then
    return null;
  end if;
  return jsonb_build_object('id', null, 'calidad', p_calidad,
                            'premios', public.sobre_sortear(v_jugador, p_calidad, coalesce(p_suerte, false), false),
                            'conSuerte', coalesce(p_suerte, false), 'yaAbierto', false, 'dePrueba', true);
end;
$fn$;


/* =====================================================================
   10. Permisos de ejecución
   ===================================================================== */

revoke execute on function sellar_coleccionable()                         from public, anon, authenticated;
revoke execute on function existe_coleccionable(text, text)               from public, anon, authenticated;
revoke execute on function sellar_coleccion_jugador()                     from public, anon, authenticated;
revoke execute on function tiene_holo(uuid, text)                         from public, anon, authenticated;
revoke execute on function escenario_falta_algo(uuid, text, text, jsonb, text, text) from public, anon, authenticated;
revoke execute on function sellar_sobre_jugador()                         from public, anon, authenticated;
revoke execute on function sellar_compra()                                from public, anon, authenticated;
revoke execute on function sellar_buff_jugador()                          from public, anon, authenticated;
revoke execute on function sellar_protector_racha()                       from public, anon, authenticated;
revoke execute on function puntos_validos(uuid, text, text, integer)      from public, anon, authenticated;
revoke execute on function puntos_bonus_x2()                              from public, anon, authenticated;
revoke execute on function sobre_probabilidades(text, boolean)            from public, anon, authenticated;
revoke execute on function sobre_compensacion(text)                       from public, anon, authenticated;
revoke execute on function sobre_pool(uuid, text, boolean)                from public, anon, authenticated;
revoke execute on function sobre_sortear(uuid, text, boolean, boolean)    from public, anon, authenticated;
revoke execute on function sobres_de_hitos(uuid)                          from public, anon, authenticated;
revoke execute on function suerte_restante(uuid)                          from public, anon, authenticated;
-- create or replace conserva los permisos de coleccion_inicial,
-- coleccion_completa, coleccion_de, stickers_de_escenario_validos,
-- sellar_escenario_jugador, sellar_movimiento_puntos, mi_coleccion y
-- guardar_mi_escenario.

revoke execute on function guardar_mi_vitrina(text, text, jsonb, text, text) from public, anon;
revoke execute on function mis_sobres()                                   from public, anon;
revoke execute on function abrir_sobre(uuid)                              from public, anon;
revoke execute on function abrir_sobre_de_prueba(text, boolean)           from public, anon;

grant execute on function guardar_mi_vitrina(text, text, jsonb, text, text) to authenticated;
grant execute on function mis_sobres()                                    to authenticated;
grant execute on function abrir_sobre(uuid)                               to authenticated;
grant execute on function abrir_sobre_de_prueba(text, boolean)            to authenticated;
