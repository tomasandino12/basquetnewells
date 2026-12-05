-- ECONOMÍA DE LA VITRINA: los stickers de básquet NBA (logos de equipos, el
-- Jumpman, jugadores, la pelota, el trofeo). Spec:
-- docs/gamificacion-visual/ECONOMIA-SPEC.md. Tasks:
-- docs/gamificacion-visual/ECONOMIA-TASKS.md (E10).
--
-- Antes de aplicar: npm run backup (docs/guias/BACKUP.md). Necesita 0080.
-- Orden: backup, `npx supabase db push --remote`, tests/verificarEconomia.sql
-- (y verificarColeccion, verificarCuentaDePrueba, verificarTienda) y recién
-- después el código que los muestra (sin el arte, un id de la base no se
-- dibuja: catalogo.ts rompe al cargar a propósito).
--
-- Sólo inserts en el catálogo (coleccionable no es dato personal; 0080 ya le
-- da lectura a authenticated). Nada de grants, tablas ni funciones nuevas.
--
-- Decisiones que quedan a la vista:
--   * Se incluyen todos los stickers de la plancha de NBA, con marcas de
--     terceros (decisión de Tomás, 05/12, sabiendo que el repo es público y
--     que la app es de menores). Antes se habían dejado afuera a propósito.
--   * Origen `sobre`, nunca `inicial`: se consiguen en sobres, Tienda y
--     ruleta (y su variante holo, como cualquier sticker que no es de mérito).
--   * Rareza: los logos y objetos, comunes; los jugadores, la zapatilla y el
--     logo de la liga, raros; los cuatro más icónicos (Bulls, Jumpman,
--     Lakers y el trofeo), épicos. Ninguno legendario: eso queda para el club.
--   * Los ids son lo que se ve en el dibujo, sin nombres de jugadores (el
--     equipo y el número: `lakers-23`).
--
-- Los ids, la rareza y el origen los espejan src/data/economia.js (CATALOGO)
-- y src/data/coleccion.js (STICKERS): tests/contratoEconomia.test.js compara.

do $$
begin
  if to_regclass('public.coleccionable') is null then
    raise exception '0082 necesita 0080 aplicada.';
  end if;
end $$;

insert into coleccionable (tipo, id, rareza, origen) values
  ('sticker', 'pelota-corona', 'comun', 'sobre'),
  ('sticker', 'nuggets', 'comun', 'sobre'),
  ('sticker', 'mano-pelota', 'comun', 'sobre'),
  ('sticker', 'aro-y-red', 'comun', 'sobre'),
  ('sticker', 'knicks', 'comun', 'sobre'),
  ('sticker', 'raptors', 'comun', 'sobre'),
  ('sticker', 'basketball', 'comun', 'sobre'),
  ('sticker', 'gorra-nba', 'comun', 'sobre'),
  ('sticker', 'heat', 'comun', 'sobre'),
  ('sticker', 'warriors-festejo', 'comun', 'sobre'),
  ('sticker', 'orlando-magic', 'comun', 'sobre'),
  ('sticker', 'pelota-nba', 'comun', 'sobre'),
  ('sticker', 'spurs-espuela', 'comun', 'sobre'),
  ('sticker', 'bulls-letras', 'comun', 'sobre'),
  ('sticker', 'jugador-pelota', 'comun', 'sobre'),
  ('sticker', 'entradas-nba', 'comun', 'sobre'),
  ('sticker', 'spurs', 'comun', 'sobre'),
  ('sticker', 'mano-lakers', 'comun', 'sobre'),
  ('sticker', 'magic-1', 'raro', 'sobre'),
  ('sticker', 'zapatilla-retro', 'raro', 'sobre'),
  ('sticker', 'logo-nba', 'raro', 'sobre'),
  ('sticker', 'lakers-24', 'raro', 'sobre'),
  ('sticker', 'warriors-30', 'raro', 'sobre'),
  ('sticker', 'lakers-23', 'raro', 'sobre'),
  ('sticker', 'spurs-1', 'raro', 'sobre'),
  ('sticker', 'bulls', 'epico', 'sobre'),
  ('sticker', 'jumpman', 'epico', 'sobre'),
  ('sticker', 'lakers', 'epico', 'sobre'),
  ('sticker', 'trofeo-nba', 'epico', 'sobre');
