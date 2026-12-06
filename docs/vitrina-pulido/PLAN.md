# Plan: pulido de la Vitrina

Spec: `docs/vitrina-pulido/SPEC.md`. Rama `pruebas`, una task = un commit (mensaje en español, `feat(vitrina): …` / `fix(vitrina): …`). Para la lógica pura, TDD (test primero). Antes de commitear cada task: `npm --prefix web test`, `npm --prefix web run check` y, si tocaste algo fuera de `web/`, `npm run test:q`. **Nunca** borrar ni mover archivos de `public/stickers/` ni editar el catálogo.

## Estado
| Task | Estado | Commit |
|---|---|---|
| 1 | hecha | 4e7ad80 |
| 2 | hecha | git log |
| 3 | hecha | git log |
| 4 | hecha | git log |
| 5 | hecha | git log |
| 6 | hecha | git log |
| 7 | hecha | git log |

## Task 1 · Foto nítida sobre fondos llamativos
- Archivos: `web/src/vitrina/vitrina.css`, `web/src/vitrina/CartaDeJugador.tsx` (sólo capas/z-index si hace falta).
- Hacer: máscara de `.vt-foto` `#000 0%, #000 84%, transparent 98%`; `drop-shadow(0 6px 14px rgba(0,0,0,.85))` en la foto; viñeta radial oscura (25–30 %) en la capa del fondo detrás de cabeza/torso (sin apagar bordes); orden explícito fondo `z-1` → foto `z-2` → acabado/mérito con opacidad acotada sobre la zona del rostro → HUD (nombre, cinta, placa) `z-3`. Revisar `vt-acabado-*` por calidad para que no lave negros.
- Aceptación: en `/dev/vitrina` con fondos de imagen (fuego, alas, cristales) el torso no se transparenta y el borde inferior de la foto queda tapado por la banda del nombre. Monograma sin cambios.
- Tests: en `web/src/vitrina/CartaDeJugador.test.tsx` o `estilos.test.ts`, «la máscara de la foto es opaca hasta 84 %» leyendo `vitrina.css` (patrón de los tests que ya leen CSS).

## Task 2 · Categoría compacta sin puntos suspensivos
- Archivos: nuevo `web/src/vitrina/categoriaCompacta.ts` + test; `JugadorVitrina.tsx:199` (y cualquier otro lugar que pase `categoria` como `posicion` a la carta: buscar con grep); `CartaDeJugador.tsx:262` (sacar `truncate`, `whitespace-nowrap`, letra que se achica si el texto es largo).
- Aceptación: «Sub-21 Masculino» → «U21 MASC», «Sub-17 Femenino» → «U17 FEM», «Sub 13 Mixto» → «U13 MIX», «Escolta» → «ESCOLTA», «Primera» → «PRIMERA»; nunca aparece «…» en la carta.
- Tests: `categoriaCompacta.test.ts`: «abrevia Sub-N y el género», «tolera espacios y mayúsculas», «deja igual lo que no es categoría».

## Task 3 · Mensaje motivador de la subida
- Archivos: nuevo `web/src/vitrina/mensajeDeSubida.ts` + test.
- Hacer: `mensajeDeSubida(ovr)` → texto en voseo según la calidad alcanzada, que felicita el esfuerzo y nombra el próximo objetivo con `proximoEscalon` («Te faltan 4 de OVR para Oro II»); Leyenda tiene uno propio sin próximo. `colorDeCalidad(calidad)` para el halo (mismos tonos que `CONFETI` de `CelebracionDeSubida.tsx`, rojinegro con `--club`): mover `CONFETI`/`coloresDeConfeti` a este módulo o a uno vecino para no duplicarlos.
- Tests: «nombra el próximo escalón y cuánto falta», «Leyenda no promete otro escalón», «cada calidad tiene su mensaje».

## Task 4 · Escena de evolución a pantalla completa
- Archivos: nuevo `web/src/vitrina/EvolucionDeCarta.tsx` + test; borrar `CelebracionDeSubida.tsx` y reemplazar sus usos en `JugadorVitrina.tsx` y `pantallas/dev/SandboxDeVitrina.tsx`.
- Props: `abierta`, `jugador` (el `JugadorDeCarta` y lo que la carta necesita: foto, fondo, escudo, edición, título), `desde`, `hasta`, `alCerrar`. Renderiza `CartaDeJugador` real sin Tilt (`animada` falsa o equivalente) y cambia sus props de OVR/atributos en el punto ciego.
- Coreografía según el spec (fases 1–4, ~3,5 s, `useAnimate`/`animate` de `motion`, `perspective: 1200px`, `backface-visibility` cuidada). Confetti con `lanzarConfeti` al frenar; `frenarConfeti` al cerrar. `createPortal` a `document.body`. Bloqueo de scroll de `body` con restauración. Escape y botón «SEGUIR ENTRENANDO» (`Boton` por defecto, verde lima) cierran.
- Movimiento reducido: carta nueva directa, sin giro ni confetti.
- Aceptación: se ve la carta vieja, gira, sale la nueva con su calidad; textos de fase 4; cierra limpio; `body.style.overflow` vuelve al valor previo.
- Tests (`EvolucionDeCarta.test.tsx`, con movimiento reducido simulado donde haga falta): «con movimiento reducido muestra de entrada la calidad y el OVR nuevos», «muestra ¡NUEVO ESCALÓN ALCANZADO! y el nombre del escalón», «Seguir entrenando y Escape llaman a alCerrar», «bloquea y restaura el scroll del body», «el mensaje nombra el próximo objetivo». Ajustar `JugadorVitrina.test.tsx` si buscaba textos del festejo viejo.

## Task 5 · Botones de prueba desde el escalón anterior
- Archivos: `JugadorVitrina.tsx` (`CelebracionesDePrueba`, `PRIMER_OVR_DE_CALIDAD`, estado `celebracionDePrueba`).
- Hacer: un botón por calidad salvo Bronce, rotulado «Oro III 79 → Rojinegro 80»; abre `EvolucionDeCarta` con `desde = corte − 1`, `hasta = corte`, con la carta real del jugador. Atributos de la carta de prueba coherentes con esos OVR (reusar `atributosDeOvr` del sandbox moviéndolo a un módulo compartido si hace falta).
- Tests: en `JugadorVitrina.test.tsx`, «el botón de Rojinegro abre la evolución de 79 a 80» y «no hay botón de Bronce».

## Task 6 · Script de diagnóstico de stickers
- Archivos: nuevo `scripts/stickers/auditar.py`; salida `web/src/pantallas/dev/auditoriaDeStickers.json` (commiteada).
- Hacer: sólo lectura. Por cada `public/stickers/*.webp`: `archivo`, `ancho`, `alto`, `kb`, `sospechoso`, `motivos` (`baja-resolucion` si el lado menor < 200 px; `borde-ruidoso` si el contorno tiene mucha proporción de alfa intermedio; `halo-claro` si los píxeles semitransparentes del contorno son gris/blancos). Umbrales como constantes con comentario; calibrar mirando 3–4 casos y dejar en el reporte cuántos marca cada motivo. Docstring con el uso (`python scripts/stickers/auditar.py`).
- Tests: `web/src/pantallas/dev/auditoriaDeStickers.test.ts`: «el diagnóstico cubre todos los webp del catálogo» (cruza con `STICKERS` de `catalogo.ts`), «cada entrada tiene medidas y motivos coherentes con sospechoso».

## Task 7 · Pantalla `/dev/audit-stickers`
- Archivos: nuevo `web/src/pantallas/dev/auditoriaDeStickers.ts` (puro) + test; nuevo `web/src/pantallas/dev/AuditoriaDeStickers.tsx`; `web/src/rutas.tsx` (junto a `/dev/vitrina`, sólo `import.meta.env.DEV`).
- Puro: unir diagnóstico + catálogo (y listar huérfanos de los dos lados), `grupoDeSticker` (newells, basquet, logros, nba-equipos, nba-jugadores según el spec), filtrar, leer/guardar estados en `localStorage` (clave `semillero.auditoria-stickers`, tolera que no exista), `armarReporte` → `{ para_recuperar, para_borrar }` con id, nombre, archivo, en JSON y en Markdown.
- UI: barra arriba con filtros (con contador), fondo (Fucsia/Oscuro/Crema), slider de zoom y «Copiar reporte»; grilla única sin paginar, sticker sobre el fondo elegido, nombre, `ancho×alto px`, `kb`, motivos si es sospechoso, y tres botones de estado (íconos lucide `Check`, `Wrench`, `Trash2`; sin emojis). Funciona en claro y oscuro.
- Tests: `auditoriaDeStickers.test.ts`: «agrupa jugadores y equipos NBA», «filtra sospechosos», «el estado por defecto es queda», «el reporte lista sólo recuperar y borrar con su archivo», «tolera localStorage roto». Un test de render liviano de la pantalla: «muestra todos los stickers y cambia el estado al tocar».
- Aceptación: `npm --prefix web run build` pasa y el armado no contiene la pantalla (grep de `audit-stickers` en `web/dist*`/salida: no debe aparecer).
