-- ECONOMÍA DE LA VITRINA (2/2): ruleta v2 (buffs, protector, sobres, puntos
-- variables, ítem de la rotación) y la Tienda semanal (rotación, precios,
-- comprar). Spec: docs/gamificacion-visual/ECONOMIA-SPEC.md. Tasks:
-- docs/gamificacion-visual/ECONOMIA-TASKS.md (E3).
--
-- Antes de aplicar: npm run backup (docs/guias/BACKUP.md). Necesita 0080.
-- Orden: backup, `npx supabase db push --remote`, tests/verificarTienda.sql
-- (y verificarColeccion, verificarCuentaDePrueba) y recién después el código
-- que llama a esto.
--
-- Son datos de menores. Mismas reglas que 0077 y 0080: nada nuevo con grants;
-- las RPC corren como dueño, arrancan por mi_jugador() y no reciben ningún
-- jugador del cliente. La base sortea, cobra y otorga; el cliente sólo anima.
--
-- Decisiones que quedan a la vista:
--   * La rotación es la misma para todo el club (hashtext del lunes y el id) y
--     a cada uno se le saca lo que YA TENÍA al arrancar la semana: así no
--     cambia a mitad de semana cuando compra algo (lo comprado sigue a la
--     vista, con loTenes). A la cuenta de prueba no se le saca nada (lo tiene
--     todo: si no, vería la Tienda vacía).
--   * Los 4 lugares de la rotación salen sólo de origen `sobre` (nunca mérito
--     ni lo inicial). El holo se vende al precio legendario (en los sobres, el
--     holo es el tier legendario).
--   * El gajo «ítem de la rotación» da un ítem normal (no el holo) de la
--     rotación de esa semana que todavía no tenga; si no queda, +10. El gajo de
--     protector con 2 guardados, +10. En los dos casos el gajo es el sorteado
--     (la ruleta frena ahí) y el premio guardado dice `puntos` `10`.
--   * Los puntos v2 guardan el monto en premio_id ('10', '15'); los giros
--     viejos de puntos (+5) siguen con premio_id null. El unique de premios
--     pasa a un índice parcial sobre los ítems (sticker, fondo, fondo_carta,
--     titulo): un ítem no sale dos veces de la ruleta; lo demás sí se repite.
--   * La cuenta de prueba: girar_ruleta sortea un gajo v2 sin escribir nada, y
--     girar_ruleta_de_prueba(p_forzar) elige el gajo (para probar cada uno).
--     comprar le cobra 0 y no escribe nada (ni compra ni puntos ni premio).
--
-- Los valores fijos (gajos, precios, topes, días, errores) los espeja
-- src/data/economia.js: tests/contratoEconomia.test.js compara.

do $$
begin
  if to_regprocedure('public.abrir_sobre(uuid)') is null
     or to_regclass('public.buff_jugador') is null then
    raise exception '0081 necesita 0080 aplicada.';
  end if;
end $$;


/* =====================================================================
   1. Precios (PRECIO_DE_SOBRE, PRECIO_DE_ITEM y PRECIO_DE_PROTECTOR)
   ===================================================================== */

create function precio_de_rareza(p_rareza text)
returns integer
language sql
immutable
set search_path = ''
as $fn$
  select case p_rareza when 'comun' then 30 when 'raro' then 50 when 'epico' then 80 when 'legendario' then 120 end;
$fn$;

-- Lo que cuesta algo de la Tienda, o null si no se vende (mérito, inexistente).
-- Interna.
create function economia_precio(p_tipo text, p_id text, p_variante text)
returns integer
language sql
stable
set search_path = ''
as $fn$
  select case
    when p_tipo = 'sobre' then
      case p_id when 'bronce' then 40 when 'plata' then 80 when 'oro' then 150 when 'club' then 260 when 'leyenda' then 450 end
    when p_tipo = 'protector' then 60
    when p_tipo = 'sticker' and p_variante = 'holo' then public.precio_de_rareza('legendario')
    else (select public.precio_de_rareza(c.rareza) from public.coleccionable c
          where c.tipo = p_tipo and c.id = p_id and c.origen <> 'merito')
  end;
$fn$;


/* =====================================================================
   2. La rotación semanal
   ===================================================================== */

-- Si ya lo tenía antes de que arrancara la semana de p_lunes (00:00 de
-- Argentina). Un holo cuenta sólo como holo; uno normal, con cualquier
-- variante. Interna.
create function tienda_tenia(p_jugador uuid, p_tipo text, p_id text, p_variante text, p_lunes date)
returns boolean
language sql
stable
set search_path = ''
as $fn$
  select case when p_variante = 'holo' then
    exists (select 1 from public.coleccion_jugador c
            where c.jugador_id = p_jugador and c.tipo = p_tipo and c.item_id = p_id and c.variante = 'holo'
              and c.creado_en < (p_lunes::timestamp at time zone 'America/Argentina/Buenos_Aires'))
  else
    exists (select 1 from public.coleccionable c where c.tipo = p_tipo and c.id = p_id and c.origen = 'inicial')
    or exists (select 1 from public.giro_semanal g
               where g.jugador_id = p_jugador and g.premio_tipo = p_tipo and g.premio_id = p_id and g.lunes < p_lunes)
    or exists (select 1 from public.coleccion_jugador c
               where c.jugador_id = p_jugador and c.tipo = p_tipo and c.item_id = p_id
                 and c.creado_en < (p_lunes::timestamp at time zone 'America/Argentina/Buenos_Aires'))
  end;
$fn$;

-- Los 4 lugares de la semana de p_lunes, en orden: 1 escenario o fondo de
-- carta, 2 título, 3 sticker, 4 sticker holo. Cada uno es el primero por
-- hashtext(lunes || id) entre los de origen `sobre` que no tenía al arrancar
-- la semana; un lugar sin candidatos no aparece. Interna.
create function tienda_rotacion(p_jugador uuid, p_lunes date)
returns table (lugar integer, tipo text, id text, variante text, rareza text, precio integer)
language sql
stable
set search_path = ''
as $fn$
  select distinct on (x.lugar) x.lugar, x.tipo, x.id, x.variante, x.rareza,
         public.economia_precio(x.tipo, x.id, x.variante)
  from (
    select case when c.tipo in ('fondo', 'fondo_carta') then 1 when c.tipo = 'titulo' then 2 else 3 end as lugar,
           c.tipo, c.id, 'normal'::text as variante, c.rareza,
           hashtext(to_char(p_lunes, 'YYYY-MM-DD') || c.tipo || c.id) as orden
    from public.coleccionable c
    where c.origen = 'sobre'
    union all
    select 4, 'sticker', c.id, 'holo', 'legendario',
           hashtext(to_char(p_lunes, 'YYYY-MM-DD') || 'holo' || c.id)
    from public.coleccionable c
    where c.origen = 'sobre' and c.tipo = 'sticker'
  ) x
  where public.es_cuenta_de_prueba(p_jugador)
     or not public.tienda_tenia(p_jugador, x.tipo, x.id, x.variante, p_lunes)
  order by x.lugar, x.orden, x.id;
$fn$;


/* =====================================================================
   3. Ruleta v2: gajos y giro_semanal
   ===================================================================== */

-- Los 8 gajos v2, en orden (GAJOS_V2 de economia.js). `rotacion` es «un ítem
-- de la rotación de la semana». create or replace conserva los permisos.
create or replace function ruleta_gajos()
returns table (gajo smallint, premio_tipo text, premio_id text)
language sql
immutable
set search_path = ''
as $fn$
  select v.gajo::smallint, v.premio_tipo, v.premio_id
  from (values
    (0, 'buff', 'suerte_epica_x2'),
    (1, 'puntos', '10'),
    (2, 'sobre', 'bronce'),
    (3, 'protector', null::text),
    (4, 'buff', 'puntos_x2'),
    (5, 'puntos', '15'),
    (6, 'sobre', 'plata'),
    (7, 'rotacion', null::text)
  ) as v(gajo, premio_tipo, premio_id);
$fn$;

alter table giro_semanal
  drop constraint giro_semanal_premio_tipo_check,
  drop constraint giro_premio_forma,
  drop constraint giro_semanal_jugador_id_premio_tipo_premio_id_key,
  add constraint giro_semanal_premio_tipo_check check (premio_tipo in (
    'puntos', 'sticker', 'fondo', 'fondo_carta', 'titulo', 'buff', 'sobre', 'protector')),
  -- Puntos: null en los giros de 0077 (+5), el monto en los de 0081.
  add constraint giro_premio_forma check (case premio_tipo
    when 'puntos' then premio_id is null or premio_id in ('10', '15')
    when 'protector' then premio_id is null
    else premio_id is not null
  end);

-- Un ítem nunca sale dos veces de la ruleta; buffs, sobres, protectores y
-- puntos sí.
create unique index giro_semanal_item_unico on giro_semanal (jugador_id, premio_tipo, premio_id)
  where premio_tipo in ('sticker', 'fondo', 'fondo_carta', 'titulo');

-- Si un premio guardado es uno que su gajo puede dar: el del gajo o, en el de
-- protector y el de rotación, el reemplazo de +10; en el de rotación, un ítem
-- de origen `sobre`. Interna (la usa el sello y la verificación).
create function ruleta_premio_valido(p_gajo integer, p_tipo text, p_id text)
returns boolean
language sql
stable
set search_path = ''
as $fn$
  select exists (
    select 1 from public.ruleta_gajos() g
    where g.gajo = p_gajo
      and (
        (g.premio_tipo in ('buff', 'puntos', 'sobre') and p_tipo = g.premio_tipo and p_id = g.premio_id)
        or (g.premio_tipo in ('protector', 'rotacion') and p_tipo = 'puntos' and p_id = '10')
        or (g.premio_tipo = 'protector' and p_tipo = 'protector' and p_id is null)
        or (g.premio_tipo = 'rotacion' and exists (
              select 1 from public.coleccionable c where c.tipo = p_tipo and c.id = p_id and c.origen = 'sobre'))
      )
  );
$fn$;

-- La de 0077 con los gajos v2. create or replace conserva los permisos.
create or replace function sellar_giro_semanal()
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
  if not public.ruleta_premio_valido(new.gajo, new.premio_tipo, new.premio_id) then
    raise exception 'PREMIO_FUERA_DE_REGLA' using errcode = 'P0001';
  end if;
  new.creado_en := now();
  return new;
end;
$fn$;


/* =====================================================================
   4. Ruleta v2: el giro
   ===================================================================== */

-- Gira la ruleta de la semana de p_hoy: { gajo, premio, yaGirada }, como en
-- 0077 (idempotente por semana, FALTAN_ENTRENAMIENTOS con menos de 3, una a la
-- vez por jugador). Otorga lo que salió: buff (Suerte Épica x2 por 2 sobres,
-- Puntos x2 por 7 días), protector, sobre, puntos o un ítem de la rotación
-- (ver arriba los reemplazos por +10). Todo con referencia el lunes.
-- Interna: recibe un jugador cualquiera y una fecha.
create or replace function ruleta_girar(p_jugador uuid, p_hoy date)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $fn$
declare
  c_meta constant integer := 3;
  c_total_gajos constant integer := 8;
  c_puntos_de_reemplazo constant integer := 10;
  c_sobres_con_suerte constant integer := 2;
  c_dias_de_puntos_x2 constant integer := 7;
  c_max_protectores constant integer := 2;
  v_lunes date := date_trunc('week', p_hoy::timestamp)::date;
  v_ref text := to_char(date_trunc('week', p_hoy::timestamp)::date, 'YYYY-MM-DD');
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

  if v_tipo = 'protector'
     and (select count(*) from public.protector_racha p where p.jugador_id = p_jugador and p.usado_en is null)
         >= c_max_protectores then
    v_tipo := 'puntos';
    v_id := c_puntos_de_reemplazo::text;
  elsif v_tipo = 'rotacion' then
    select r.tipo, r.id into v_tipo, v_id
    from public.tienda_rotacion(p_jugador, v_lunes) r
    where r.variante = 'normal' and not public.coleccion_tiene(p_jugador, r.tipo, r.id)
    order by random()
    limit 1;
    if not found then
      v_tipo := 'puntos';
      v_id := c_puntos_de_reemplazo::text;
    end if;
  end if;

  insert into public.giro_semanal (club_id, jugador_id, lunes, gajo, premio_tipo, premio_id)
  values (v_club, p_jugador, v_lunes, v_gajo, v_tipo, v_id)
  returning * into v_giro;

  case v_tipo
    when 'puntos' then
      insert into public.movimiento_puntos (club_id, jugador_id, fecha, motivo, referencia, puntos)
      values (v_club, p_jugador, p_hoy, 'ruleta', v_ref, v_id::integer)
      on conflict (jugador_id, motivo, referencia) do nothing;
    when 'buff' then
      insert into public.buff_jugador (club_id, jugador_id, tipo, origen, referencia, desde, hasta, sobres_restantes)
      values (v_club, p_jugador, v_id, 'ruleta', v_ref, p_hoy,
              case when v_id = 'puntos_x2' then p_hoy + (c_dias_de_puntos_x2 - 1) end,
              case when v_id = 'suerte_epica_x2' then c_sobres_con_suerte end);
    when 'sobre' then
      insert into public.sobre_jugador (club_id, jugador_id, calidad, origen, referencia)
      values (v_club, p_jugador, v_id, 'ruleta', v_ref);
    when 'protector' then
      insert into public.protector_racha (club_id, jugador_id, origen, referencia)
      values (v_club, p_jugador, 'ruleta', v_ref);
    else
      insert into public.coleccion_jugador (club_id, jugador_id, tipo, item_id, variante, origen)
      values (v_club, p_jugador, v_tipo, v_id, 'normal', 'ruleta');
  end case;

  return public.ruleta_resultado(v_giro) || jsonb_build_object('yaGirada', false);
end;
$fn$;

-- El giro de la cuenta de prueba: el premio de p_gajo como lo daría la
-- ruleta, sin escribir nada (la rotación, sin filtrar). Interna.
create function ruleta_simular(p_jugador uuid, p_lunes date, p_gajo integer)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $fn$
declare
  v_tipo text;
  v_id text;
begin
  select g.premio_tipo, g.premio_id into v_tipo, v_id from public.ruleta_gajos() g where g.gajo = p_gajo;
  if not found then
    raise exception 'NO_EXISTE' using errcode = 'P0001';
  end if;
  if v_tipo = 'rotacion' then
    select r.tipo, r.id into v_tipo, v_id
    from public.tienda_rotacion(p_jugador, p_lunes) r
    where r.variante = 'normal'
    order by random()
    limit 1;
    if not found then
      v_tipo := 'puntos';
      v_id := '10';
    end if;
  end if;
  return jsonb_build_object('gajo', p_gajo, 'premio', jsonb_build_object('tipo', v_tipo, 'id', v_id),
                            'yaGirada', false, 'dePrueba', true);
end;
$fn$;

-- Como en 0079: a un jugador de prueba, un gajo v2 cualquiera sin escribir
-- nada. create or replace conserva los permisos.
create or replace function girar_ruleta()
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
  if public.es_cuenta_de_prueba(v_jugador) then
    return public.ruleta_simular(v_jugador, date_trunc('week', v_hoy::timestamp)::date, floor(random() * 8)::integer);
  end if;
  return public.ruleta_girar(v_jugador, v_hoy);
end;
$fn$;

-- Sólo la cuenta de prueba: gira con el gajo p_forzar (0 a 7; null, al azar)
-- sin escribir nada, para probar cada premio. NO_EXISTE fuera de rango. Null a
-- cualquier otro.
create function girar_ruleta_de_prueba(p_forzar integer)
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
  if v_jugador is null or not public.es_cuenta_de_prueba(v_jugador) then
    return null;
  end if;
  return public.ruleta_simular(v_jugador, date_trunc('week', v_hoy::timestamp)::date,
                               coalesce(p_forzar, floor(random() * 8)::integer));
end;
$fn$;


/* =====================================================================
   5. La Tienda
   ===================================================================== */

-- { saldo, protectores, maxProtectores, buffs: [{ tipo, hasta, sobresRestantes }],
--   sobresSinAbrir, rotacion: [{ tipo, id, variante, rareza, precio, loTenes }],
--   sobres: [{ calidad, precio }], protector: { precio, max }, lunes, cierraEn,
--   dePrueba }. `cierraEn` es el próximo lunes 00:00 de Argentina. No escribe
-- (los sobres de hitos los acredita mis_sobres). Null si quien llama no es un
-- jugador con cuenta vigente.
create function tienda_estado()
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

-- Compra con puntos: un sobre (p_id = calidad), un protector (p_id null) o un
-- ítem de la rotación de esta semana (con su variante). Una a la vez por
-- jugador. Guarda la compra, el movimiento `compra` negativo y lo comprado
-- (el sobre, cerrado; el protector, guardado; el ítem, en la colección).
-- Devuelve { tipo, id, variante, precio, sobre, saldo, dePrueba }. Errores con
-- código (P0001), antes de tocar nada: NO_EXISTE, YA_LO_TENES,
-- FUERA_DE_ROTACION, TOPE_DE_PROTECTORES, SALDO_INSUFICIENTE. La cuenta de
-- prueba compra a costo 0 sin escribir nada. Null si quien llama no es un
-- jugador con cuenta vigente.
create function comprar(p_tipo text, p_id text, p_variante text default 'normal')
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $fn$
declare
  c_max_protectores constant integer := 2;
  v_jugador uuid := public.mi_jugador();
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_lunes date := date_trunc('week', (now() at time zone 'America/Argentina/Buenos_Aires')::date::timestamp)::date;
  v_variante text := coalesce(p_variante, 'normal');
  v_prueba boolean;
  v_precio integer;
  v_saldo integer;
  v_club uuid;
  v_compra uuid;
  v_sobre uuid;
begin
  if v_jugador is null then
    return null;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('economia:' || v_jugador::text, 0));
  v_prueba := public.es_cuenta_de_prueba(v_jugador);

  if v_variante not in ('normal', 'holo') or (v_variante = 'holo' and p_tipo is distinct from 'sticker') then
    raise exception 'NO_EXISTE' using errcode = 'P0001';
  end if;

  if p_tipo = 'sobre' then
    if p_id is null or p_id not in ('bronce', 'plata', 'oro', 'club', 'leyenda') then
      raise exception 'NO_EXISTE' using errcode = 'P0001';
    end if;
  elsif p_tipo = 'protector' then
    if p_id is not null then
      raise exception 'NO_EXISTE' using errcode = 'P0001';
    end if;
  elsif p_tipo in ('sticker', 'fondo', 'fondo_carta', 'titulo') then
    if p_id is null or not public.existe_coleccionable(p_tipo, p_id) then
      raise exception 'NO_EXISTE' using errcode = 'P0001';
    end if;
    if not v_prueba and (case when v_variante = 'holo' then public.tiene_holo(v_jugador, p_id)
                              else public.coleccion_tiene(v_jugador, p_tipo, p_id) end) then
      raise exception 'YA_LO_TENES' using errcode = 'P0001';
    end if;
    if not exists (select 1 from public.tienda_rotacion(v_jugador, v_lunes) r
                   where r.tipo = p_tipo and r.id = p_id and r.variante = v_variante) then
      raise exception 'FUERA_DE_ROTACION' using errcode = 'P0001';
    end if;
  else
    raise exception 'NO_EXISTE' using errcode = 'P0001';
  end if;

  v_precio := public.economia_precio(p_tipo, p_id, v_variante);
  v_saldo := coalesce((select sum(m.puntos) from public.movimiento_puntos m where m.jugador_id = v_jugador), 0);

  if v_prueba then
    return jsonb_build_object('tipo', p_tipo, 'id', p_id, 'variante', v_variante, 'precio', 0,
                              'sobre', null, 'saldo', v_saldo, 'dePrueba', true);
  end if;

  if p_tipo = 'protector'
     and (select count(*) from public.protector_racha p where p.jugador_id = v_jugador and p.usado_en is null)
         >= c_max_protectores then
    raise exception 'TOPE_DE_PROTECTORES' using errcode = 'P0001';
  end if;
  if v_saldo < v_precio then
    raise exception 'SALDO_INSUFICIENTE' using errcode = 'P0001';
  end if;

  select j.club_id into v_club from public.jugador j where j.id = v_jugador;

  insert into public.compra (club_id, jugador_id, articulo_tipo, articulo_id, variante, precio)
  values (v_club, v_jugador, p_tipo, p_id, v_variante, v_precio)
  returning id into v_compra;

  insert into public.movimiento_puntos (club_id, jugador_id, fecha, motivo, referencia, puntos)
  values (v_club, v_jugador, v_hoy, 'compra', v_compra::text, -v_precio);

  if p_tipo = 'sobre' then
    insert into public.sobre_jugador (club_id, jugador_id, calidad, origen, referencia)
    values (v_club, v_jugador, p_id, 'tienda', v_compra::text)
    returning id into v_sobre;
  elsif p_tipo = 'protector' then
    insert into public.protector_racha (club_id, jugador_id, origen, referencia)
    values (v_club, v_jugador, 'tienda', v_compra::text);
  else
    insert into public.coleccion_jugador (club_id, jugador_id, tipo, item_id, variante, origen)
    values (v_club, v_jugador, p_tipo, p_id, v_variante, 'tienda');
  end if;

  return jsonb_build_object('tipo', p_tipo, 'id', p_id, 'variante', v_variante, 'precio', v_precio,
                            'sobre', v_sobre, 'saldo', v_saldo - v_precio, 'dePrueba', false);
end;
$fn$;


/* =====================================================================
   6. Permisos de ejecución
   ===================================================================== */

revoke execute on function precio_de_rareza(text)                         from public, anon, authenticated;
revoke execute on function economia_precio(text, text, text)              from public, anon, authenticated;
revoke execute on function tienda_tenia(uuid, text, text, text, date)     from public, anon, authenticated;
revoke execute on function tienda_rotacion(uuid, date)                    from public, anon, authenticated;
revoke execute on function ruleta_premio_valido(integer, text, text)      from public, anon, authenticated;
revoke execute on function ruleta_simular(uuid, date, integer)            from public, anon, authenticated;
-- create or replace conserva los permisos de ruleta_gajos, sellar_giro_semanal,
-- ruleta_girar (internas, cerradas en 0077) y girar_ruleta (authenticated).

revoke execute on function girar_ruleta_de_prueba(integer)                from public, anon;
revoke execute on function tienda_estado()                                from public, anon;
revoke execute on function comprar(text, text, text)                      from public, anon;

grant execute on function girar_ruleta_de_prueba(integer)                 to authenticated;
grant execute on function tienda_estado()                                 to authenticated;
grant execute on function comprar(text, text, text)                       to authenticated;
