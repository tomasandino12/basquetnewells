# Plan: pulido de la Vitrina, ronda 2

Spec: `docs/vitrina-pulido/SPEC-2.md`. Rama `pruebas`, una task = un commit en español.

Antes de commitear corré:
- `npm --prefix web test`;
- `npm --prefix web run check`;
- `npm run test:q` si tocaste algo fuera de `web/`. `tests/pesoMudanzaReact.test.js` ya fallaba antes: si sigue igual, no es tuyo.

## Estado
| Task | Estado | Commit |
|---|---|---|
| 1 | hecha | ver `git log` (fix(vitrina): jugador sólido) |
| 2 | hecha | Sin repeating-*, grillas ni capa de mérito; flash radial suave |
| 3 | hecha | scripts/stickers/hojas_de_referencia.py; PNG en el escritorio |
| 4 | hecha | 0085 escrita y probada en local; sin db push (falta backup + el sí de Tomás) |
| 5 | hecha | 27 stickers rehechos en HD desde `mejora-tanda1/2.jpg` (`feat(stickers)`) |
| 6 | hecha | 13 stickers nuevos de Newell's desde `newells.jpg` dentro de la 0085 (renombrada `0085_stickers_ronda_2.sql`, probada en local con rollback; sin db push) |

## Task 1 · Jugador sólido y orden de capas
- **Archivos:** `web/src/vitrina/CartaDeJugador.tsx` y `web/src/vitrina/vitrina.css`.
- **Hacer:**
  - Darle a `.vt-escudo` capas con z-index explícito: arte 1, acabado y mérito 2, foto 3, HUD 4. Si hace falta, mover el `.vt-acabado` y el `.vt-merito` en el DOM para que queden antes de la foto.
  - La foto: `opacity: 1`, `mix-blend-mode: normal` y el `drop-shadow(0 8px 16px rgba(0,0,0,.9))`.
  - La máscara de la foto: que sólo desvanezca por debajo del borde superior de la banda del nombre. Medí ese borde en la carta (en % de la ventana de la foto) y ajustá los cortes.
  - Sacar la máscara radial de `.vt-acabado`.
  - `.vt-brillo`: opacidad de 0,12 como máximo en todas las calidades, sin mezcla que aclare.
  - Que no quede ninguna opacidad menor a 1 heredada sobre la foto ni sobre sus contenedores (revisar las clases Tailwind del componente).
- **Aceptación:** en `/nueva/dev/vitrina`, con una foto de prueba (un PNG recortado cualquiera puesto en el sandbox si no hay), nada del fondo, del acabado ni del mérito se ve a través de cara, hombros o pecho. Mirarlo en Bronce, Rojinegro y Leyenda, con mérito y sin mérito.
- **Tests:** en `fondos.test.ts` o en un test de estilos que lea el CSS:
  - «la foto no tiene opacidad ni mezcla»;
  - «el acabado y el mérito van debajo de la foto»: z-index del CSS, o el orden del DOM en el render de `CartaDeJugador`;
  - «el reflejo no pasa de 0,12».

## Task 2 · Fuera rayas, grillas y puntos
- **Archivos:** `vitrina.css` y `EvolucionDeCarta.tsx` (el flash).
- **Hacer:**
  - Sacar todos los `repeating-*-gradient`, las tramas de ±45° y las grillas de puntos del acabado (las 5 calidades) y del mérito.
  - Lo que se usa en su lugar:
    - textura: nada;
    - extra de Oro y de Rojinegro: un barrido liso o nada;
    - mérito: sin capa de trama (el filete del bisel y el sello alcanzan). Si `.vt-merito` queda vacío, sacarlo del componente.
  - Actualizar los comentarios que hablan de tramas, bandas o polvo.
  - El flash de la evolución: un radial suave, sin bordes duros.
- **Aceptación:** la carta Rojinegro 80 y la evolución Oro III 79 → Rojinegro 80 se ven sin rayas ni puntos.
- **Tests:** «el CSS de la Vitrina no tiene gradientes repetidos» (cero `repeating-` en `vitrina.css`) y «ninguna capa tiene grilla de puntos» (sin `radial-gradient(... ) … / Ncqw`). Ajustar los tests que buscaban `data-capa-de-merito`.

## Task 3 · Hojas de referencia de los 32 stickers
- **Archivos:** nuevo `scripts/stickers/hojas_de_referencia.py`.
- **Hacer:** las listas de los lotes como constantes (copiarlas del spec). Para cada lote:
  - grilla de 4×4, cada celda de unos 320 px;
  - fondo `#222222`;
  - el sticker centrado y escalado para caber, sin agrandar más que ×2 y con LANCZOS;
  - el id abajo, en letra chica clara.
  - Si falta un archivo, el script se corta con un error que lo nombra.
  - Salida por defecto: `C:\Users\PC\Desktop\stickers-referencia\referencia-lote-{1,2}.png`, o `--salida DIR`.
  - No escribe nada adentro del repo.
- **Correrlo** y abrir las dos imágenes para revisarlas: que estén los 16 en cada una, con su id legible.
- **Test:** no lleva. Va un docstring con el uso. Commitear sólo el script.

## Task 4 · Borrar los 6 stickers descartados
- **Archivos:**
  - `public/stickers/{estadio-cubierto,tablero-roto,cero-uno,mano-pelota,aro-y-red,basketball}.webp`;
  - `web/src/vitrina/catalogo.ts`;
  - `src/data/coleccion.js` y `src/data/economia.js`;
  - `scripts/stickers/stickers.json`;
  - `web/src/pantallas/dev/auditoriaDeStickers.json` (volver a correr `auditar.py`);
  - la nueva `supabase/migrations/0085_stickers_descartados.sql` (después renombrada `0085_stickers_ronda_2.sql`, Task 6);
  - los tests de contrato que comparan las listas JS con 0078, 0080 o 0082. Que lean la 0085: no se editan las migraciones viejas.
- **Hacer:**
  1. Buscar con grep todos los usos de los 6 ids (fuera de `backups/`, `dist/` y `graphify-out/`).
  2. Ver si algún logro o RPC entrega `tablero-roto` y reportarlo antes de decidir.
  3. La 0085 hace, en este orden:
     - borra los 6 de `coleccion_jugador`, de lo equipado o colocado en el escenario (buscar en qué tablas guarda ids de sticker) y de `coleccionable`;
     - recrea el check del dominio `id_de_sticker` sin ellos.
     Seguí el patrón de 0082. Probala en local con psql, como dice la memoria del proyecto. **No hacer `db push`.**
- **Aceptación:** `rg` de los 6 ids sólo encuentra coincidencias en las migraciones viejas, los backups y la 0085. Los tests pasan.
- **Tests:** el contrato que existía ahora incluye la 0085, y se suma uno nuevo: «el catálogo no tiene los stickers descartados».

## Task 5 · Rehacer 27 stickers en HD
- **Archivos:** `scripts/stickers/recortar.py` (filtro por ids al exportar y por planchas al listar), `scripts/stickers/stickers.json`, los 27 `public/stickers/*.webp` y `auditoriaDeStickers.json`.
- **Hecho:** las planchas nuevas (`mejora-tanda1.jpg`, `mejora-tanda2.jpg`, modo «borde») viven en `docs/privado/stickers-fuente/`. Los 27 ids cambian de plancha y punto; `nba-warriors` y `nba-bulls-23` no estaban en `stickers.json` y se agregan. No se agregan ni sacan ids; la 0085 no cambia.
- **Aceptación:** el texto del id no entra en ningún recorte, el canto es limpio y ninguno quedó peor que antes (`auditar.py`). Hoja de revisión en el escritorio (`stickers-rehechos`).

## Task 6 · Stickers nuevos de Newell's (en la 0085)
- **Por qué acá:** la 0085 todavía no está aplicada; Tomás quiere que la base cambie una sola vez. Se renombra a `0085_stickers_ronda_2.sql` y suma el insert en `coleccionable`. Sin `db push`.
- **Arreglo previo (Task 5):** `nba-bulls-23` volvió a su webp de `46cd20c~1` (127×308) y a no tener entrada en `stickers.json`.
- **Fuente:** `newells.jpg` (grilla 4×4, copiada a `docs/privado/stickers-fuente/`). Entran 13 (celdas 3 y 4 repetidas, no entran): `estrella-74` (reemplaza imagen, mismo id), `rosario`, `idolo-gambeta`, `idolo-capitan`, `idolo-pibe`, `idolo-dt`, `idolo-saludo`, `idolo-melena`, `idolo-dedo-arriba`, `idolo-orejas`, `idolo-sonrisa` (raros); `messi-10`, `maxi-11`, `idolo-beso-escudo` (épicos). Categoría `newells`, origen `sobre`.
- **Archivos:** `scripts/stickers/stickers.json`, `public/stickers/*.webp`, `catalogo.ts`, `coleccion.js`, `economia.js`, la 0085, tests de contrato, `tests/verificarEconomia.sql`, `auditoriaDeStickers.json`.
- **Aceptación:** `auditar.py` sin sospechosos nuevos, hoja de revisión de los 14 en el escritorio, 0085 probada en local con rollback, tests verdes (salvo `pesoMudanzaReact`).
