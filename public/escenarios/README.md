# Escenarios

Los arma `python scripts/process-assets.py` desde los `.jpg` de esta carpeta (que no van a git ni al deploy).

El id de la base (tipo `fondo` en `CATALOGO` de `src/data/economia.js`) no siempre es el nombre del archivo:
`ARCHIVO_DE_ESCENARIO` de `web/src/vitrina/assets.ts` los une.

| id | archivo |
| --- | --- |
| `parquet` | `claudio-newell.webp` |
| `cancha-nocturna` | `cancha-terminal.webp` |
| `estadio` | `noche-de-final.webp` |
| `vestuario` | `vestuario-local.webp` |

`tunel`, `tribuna-rojinegra`, `coloso-de-noche` y `noche-de-campeon` todavía no tienen arte: la app muestra una
superficie neutra con el nombre. Para sumarles uno, `{id}.webp` en esta carpeta alcanza.
