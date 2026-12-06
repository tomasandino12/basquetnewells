-- ECONOMÍA DE LA VITRINA: el arte definitivo (diciembre). Más stickers de NBA (los equipos
-- que faltaban y jugadores, de las planchas nuevas) y los fondos de carta que ahora tienen
-- imagen de verdad. Los webp los arma scripts/process-assets.py.
--
-- Antes de aplicar: npm run backup (docs/guias/BACKUP.md). Necesita 0080 y 0082.
-- Orden: backup, `npx supabase db push --remote`, tests/verificarEconomia.sql y recién
-- después el código que los muestra.
--
-- Sólo inserts en el catálogo, como 0082 (coleccionable no es dato personal; 0080 ya le
-- da lectura a authenticated). Nada de grants, tablas ni funciones nuevas.
--
-- Decisiones que quedan a la vista:
--   * Los ids nuevos de NBA llevan el prefijo `nba-`, como su archivo. Los equipos que ya
--     estaban en 0082 (bulls, lakers, spurs, heat, knicks, nuggets, logo-nba) y los jugadores
--     con el mismo equipo y número (spurs-1, warriors-30, lakers-24) no se repiten: conservan
--     su id y cambian sólo el dibujo (web/src/vitrina/catalogo.ts).
--   * Rareza como en 0082: logos y objetos, comunes; jugadores, raros; los dos más icónicos
--     (Bulls #23 y las tres leyendas), épicos. Ninguno legendario.
--   * Fondos de carta: los de la grilla de mérito son `merito` (nunca salen de sobres, Tienda
--     ni ruleta: todas filtran `origen = 'sobre'`); los cosméticos, de sobre. `en-llamas` ya
--     existía (0080) y sólo suma imagen.
--
-- Los ids, la rareza y el origen los espeja src/data/economia.js (CATALOGO):
-- tests/contratoEconomia.test.js compara.

do $$
begin
  if to_regclass('public.coleccionable') is null then
    raise exception '0084 necesita 0080 aplicada.';
  end if;
end $$;

insert into coleccionable (tipo, id, rareza, origen) values
  ('sticker', 'nba-celtics', 'comun', 'sobre'),
  ('sticker', 'nba-warriors', 'comun', 'sobre'),
  ('sticker', 'nba-mavericks', 'comun', 'sobre'),
  ('sticker', 'nba-76ers', 'comun', 'sobre'),
  ('sticker', 'nba-nets', 'comun', 'sobre'),
  ('sticker', 'nba-timberwolves', 'comun', 'sobre'),
  ('sticker', 'nba-grizzlies', 'comun', 'sobre'),
  ('sticker', 'nba-thunder', 'comun', 'sobre'),
  ('sticker', 'nba-pacers', 'comun', 'sobre'),
  ('sticker', 'nba-magic', 'comun', 'sobre'),
  ('sticker', 'nba-hawks', 'comun', 'sobre'),
  ('sticker', 'nba-hornets', 'comun', 'sobre'),
  ('sticker', 'nba-cavaliers', 'comun', 'sobre'),
  ('sticker', 'nba-pistons', 'comun', 'sobre'),
  ('sticker', 'nba-rockets', 'comun', 'sobre'),
  ('sticker', 'nba-clippers', 'comun', 'sobre'),
  ('sticker', 'nba-bucks', 'comun', 'sobre'),
  ('sticker', 'nba-pelicans', 'comun', 'sobre'),
  ('sticker', 'nba-suns', 'comun', 'sobre'),
  ('sticker', 'nba-blazers', 'comun', 'sobre'),
  ('sticker', 'nba-kings', 'comun', 'sobre'),
  ('sticker', 'nba-raptors', 'comun', 'sobre'),
  ('sticker', 'nba-jazz', 'comun', 'sobre'),
  ('sticker', 'nba-wizards', 'comun', 'sobre'),
  ('sticker', 'nba-pelota-planeta', 'comun', 'sobre'),
  ('sticker', 'nba-lakers-6', 'raro', 'sobre'),
  ('sticker', 'nba-grizzlies-12', 'raro', 'sobre'),
  ('sticker', 'nba-hawks-11', 'raro', 'sobre'),
  ('sticker', 'nba-blazers-0', 'raro', 'sobre'),
  ('sticker', 'nba-spurs-20', 'raro', 'sobre'),
  ('sticker', 'nba-mavericks-77', 'raro', 'sobre'),
  ('sticker', 'nba-timberwolves-5', 'raro', 'sobre'),
  ('sticker', 'nba-nuggets-15', 'raro', 'sobre'),
  ('sticker', 'nba-bulls-23', 'epico', 'sobre'),
  ('sticker', 'nba-tres-leyendas', 'epico', 'sobre'),
  ('fondo_carta', 'neon-shatter', 'raro', 'sobre'),
  ('fondo_carta', 'fiesta-holo', 'raro', 'sobre'),
  ('fondo_carta', 'destello-solar', 'epico', 'sobre'),
  ('fondo_carta', 'alas-rojinegras', 'legendario', 'sobre'),
  ('fondo_carta', 'quinteto-del-anio', 'epico', 'merito'),
  ('fondo_carta', 'gran-salto', 'epico', 'merito'),
  ('fondo_carta', 'sangre-fria', 'epico', 'merito');
