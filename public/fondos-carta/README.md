# Fondos de carta

Los arma `python scripts/process-assets.py` cortando las grillas 2×2 `merito.jpg` y `cosmeticos.jpg` (no van a git
ni al deploy). Un webp por fondo: `{id}.webp`, ids del tipo `fondo_carta` de `CATALOGO` (`src/data/economia.js`).

- Mérito (nunca salen de sobres ni de la Tienda): `quinteto-del-anio`, `gran-salto`, `en-llamas`, `sangre-fria`.
- De sobre y Tienda: `neon-shatter`, `fiesta-holo`, `destello-solar`, `alas-rojinegras`.

Los que tienen imagen llevan `imagen: true` en `web/src/vitrina/fondos.ts`. Los viejos (`tactica`, `marmol`, `fuego`,
`rayos`, `holograma`, `destacado`, `volvio`, `record`) siguen con su degradado vectorial.
