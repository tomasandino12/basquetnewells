# Pulido de la Vitrina, ronda 2: jugador sólido, sin tramas y limpieza de stickers

Pedido de Tomás del 06/12/2026, después de ver la ronda 1 (`SPEC.md`). La paleta no cambia.

## 1. El jugador no se ve fantasmal
Hoy, en `CartaDeJugador.tsx`, el acabado (`.vt-acabado`, línea ~235) y el mérito (`.vt-merito`, ~243) se pintan **después** de la foto (~220), con `mix-blend-mode` (overlay, color-dodge…), y el reflejo (`.vt-capa-de-brillo`, ~351) queda encima de todo. Por eso las luces del fondo y los brillos le cruzan cara, hombros y pecho.

Orden nuevo dentro del escudo (z-index explícito):
1. Fondo de la carta (`.vt-arte`: degradado o `fondos-carta/*.webp`, viñeta y fundido).
2. Acabado de la calidad y mérito, **siempre detrás de la foto**.
3. Foto: `opacity: 1`, `mix-blend-mode: normal`, `filter: drop-shadow(0 8px 16px rgba(0,0,0,.9))`. Sin máscara radial ni lateral. El único corte es el desvanecido de abajo, y tiene que caer entero debajo del borde superior de la banda del nombre (medirlo). Cabeza, cuello, hombros y pecho quedan 100 % opacos.
4. HUD: banda del nombre, placa de stats, OVR, categoría y escudo del club, sobre una placa oscura opaca que tapa la base del torso.
5. Reflejo del tilt (`.vt-brillo`): un destello liso con opacidad de 0,12 como máximo, sin mezcla que aclare la piel. Si queda mejor, que pase sólo por el marco y el fondo.

Ninguna mezcla (`mix-blend-mode`) de las capas de calidad o de mérito alcanza la foto. Como la foto queda encima y es opaca, eso ya se cumple. La máscara del acabado sobre la zona del rostro (de la ronda 1) sobra y se saca.

## 2. Sin rayas, grillas ni puntos hechos con CSS
Se sacan todas las texturas geométricas de las calidades (`--acabado-textura`) y del mérito:
- los `repeating-linear-gradient` y `repeating-radial-gradient`;
- las tramas a ±45°;
- las grillas de puntos (`radial-gradient … / Ncqw Ncqw`);
- los destellos de Oro y Leyenda;
- las bandas del Rojinegro.

El prestigio de cada calidad queda en:
- el bisel y el marco metálico;
- los reflectores y resplandores de atrás (`box-shadow` y luces);
- un barrido de luz liso (un solo `linear-gradient` suave, sin repetir).

El borde cónico de Leyenda sí puede quedar porque va en el marco. El mérito se reconoce por el filete brasa del bisel y el sello en la stat, y pierde la trama cruzada.

La escena de evolución (`EvolucionDeCarta.tsx`) también cambia: el flash queda como un resplandor radial suave y limpio, sin líneas ni artefactos.

## 3. Stickers
- **Borrar** `estadio-cubierto`, `tablero-roto`, `cero-uno`, `mano-pelota`, `aro-y-red` y `basketball`. El borrado alcanza:
  - el archivo en `public/stickers/`;
  - `web/src/vitrina/catalogo.ts`;
  - `src/data/coleccion.js` y `src/data/economia.js`;
  - `scripts/stickers/stickers.json`;
  - el JSON de auditoría;
  - la base. Hoy los 6 viven en `coleccionable` (0080 y 0082) y en el dominio `id_de_sticker` (0078 y 0082), así que hace falta la migración `0085`. Esa migración los saca de las colecciones de los jugadores, del escenario y del catálogo, y deja de aceptarlos en el dominio.
  - La foto «sede» del portal se llama igual, pero vive en `public/img/fotos/` y no se toca.
  - `tablero-roto` es premio de mérito. Si algún logro o RPC lo entrega, ese premio se saca o se cambia por otro sticker que ya exista; la decisión la toma Opus al revisar.
  - **La 0085 no se aplica sin el sí de Tomás**. Antes se prueba en local, y por la regla del backup se pregunta.
- **Hojas de referencia**: el script nuevo `scripts/stickers/hojas_de_referencia.py` (Pillow, sólo lectura) arma dos PNG con 16 stickers cada uno.
  - Formato: grilla de 4×4 sobre fondo `#222222`, con el id en letra chica abajo de cada sticker.
  - Destino: el escritorio de Tomás, en `C:\Users\PC\Desktop\stickers-referencia\`. Ahí no se versionan ni se publican (hay marcas NBA). La ruta de salida se puede cambiar con un argumento.
  - Lote 1, Newell's: `escudo-historico`, `escudo-estrellas`, `escudo-clasico`, `amar-estos-colores`, `nob-letras`, `nob-ovalo`, `nob-1903`, `newells-letras`, `silencio-no-es-mi-idioma`, `prohibido-el-silencio`, `dejarlo-todo`, `dos-colores-una-pasion`, `banner-rojinegro`, `si-muero-lepra`, `mas-grande-del-interior`, `escudo-monograma`.
  - Lote 2, Básquet/NBA: `pelota-corona`, `raptors`, `gorra-nba`, `orlando-magic`, `pelota-nba`, `spurs-espuela`, `bulls-letras`, `entradas-nba`, `mano-lakers`, `magic-1`, `zapatilla-retro`, `lakers-23`, `jumpman`, `trofeo-nba`, `nba-warriors`, `nba-bulls-23`.
