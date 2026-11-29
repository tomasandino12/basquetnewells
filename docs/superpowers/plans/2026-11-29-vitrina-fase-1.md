# Plan: Vitrina, fase 1

Spec: `docs/superpowers/specs/2026-11-29-vitrina-fase-1-design.md`. Rama: **`pruebas`** (antes de arrancar: `git merge main`). Una task por commit, cada una en una sesión nueva (contexto limpio). Al terminar cada task: `npm run test:q` (y los tres comandos de `web/` si se tocó `web/`), commit en `pruebas`, **sin push** y sin `db push`. Si algo de la spec no cierra con el código, se para y se avisa: no se inventa.

| # | Task | Modelo | Estado |
|---|---|---|---|
| 1 | Migración 0070: repaso de jugadas | Opus | pendiente |
| 2 | Migración 0071: reconocimientos y misiones del jugador | Opus | pendiente |
| 3 | `src/data/carta.js`: las 6 stats | Sonnet | pendiente |
| 4 | Repos y consultas del jugador | Sonnet | pendiente |
| 5 | Jugadas del jugador: «La repasé» con pregunta | Sonnet | pendiente |
| 6 | Editor de jugada: pregunta opcional | Sonnet | pendiente |
| 7 | Vitrina real del jugador | Sonnet | pendiente |
| 8 | Cierre: verificación, ESQUEMA y backlog | Sonnet | pendiente |

## Task 1 — Migración 0070: repaso de jugadas
- **Archivos:** `supabase/migrations/0070_repaso_jugadas.sql`, `tests/verificarRepasos.sql`, `src/data/constancia.js` (`TIPOS_DE_PRACTICA` suma `'jugada'`), `src/data/accesoJugador.js` (RPC nuevas), `src/data/preguntaJugada.js` (topes de enunciado, opciones y cantidad), `supabase/ESQUEMA.md` (sección nueva).
- **Cómo:** con `/nueva-migracion`. Leer antes 0068 entera (patrón de `practica_jugador`, `sellar_practica`, `marcar_practica`, `practicas_del_plantel`) y 0035 (`mis_jugadas`, quién edita una jugada). Chequeos de dependencias al principio, como 0068.
- **Aceptación:** lo de la spec §0070. Un intento por jugada y día; `correcta` no sale nunca hacia el jugador; borrar la jugada deja el día con `jugada_id` null; `mis_practicas()` no cambia.
- **Tests:** `tests/contratoConstancia.test.js` (tipos), `tests/contratoAccesoJugador.test.js` (grants), nuevo `tests/contratoPreguntaJugada.test.js` (topes JS = checks SQL).

## Task 2 — Migración 0071: reconocimientos y misiones del jugador
- **Archivos:** `supabase/migrations/0071_reconocimientos.sql`, `tests/verificarReconocimientos.sql`, nuevo `src/data/reconocimientos.js` (`TIPOS_DE_RECONOCIMIENTO`, nombres para mostrar, validar filas), `src/data/limites.js` (mensaje 140), `src/data/accesoJugador.js`, `supabase/ESQUEMA.md`.
- **Cómo:** `/nueva-migracion`, patrón `0026_material.sql` para la tabla; `guardar_reconocimientos` como `guardar_asistencia` (0066); policy de lectura igual a `asistencia_ver` (0064); `mis_misiones` lee `mision_jugador` + `previa_partido` (0055).
- **Aceptación:** spec §0071. El coordinador puro no lee la tabla; el jugador sólo lo suyo y sin autor; fecha futura o jugador de otro plantel → error con código.
- **Tests:** nuevo `tests/contratoReconocimientos.test.js` (tipos JS = check SQL), `tests/reconocimientos.test.js` (validar filas), `tests/contratoLimites.test.js`, `tests/contratoAccesoJugador.test.js`.

## Task 3 — `src/data/carta.js`
- **Archivos:** nuevo `src/data/carta.js` (una función por stat + `statsDeCarta(insumos, hoy)` que devuelve `{ CON, TEC, TIR, TAC, FIS, ACT }`), nuevo `tests/carta.test.js`.
- **Cómo:** puro, sin reloj (`hoy` llega de afuera, como `constancia.js`). Reusar `asistenciaSeguida`/semanas de `constancia.js` y la regla de muestra chica que ya usa `progresoDelJugador.js`/tiro; no copiarlas.
- **Aceptación:** la tabla de la spec, con las constantes exportadas. Cada stat vacía cuando corresponde (null, nunca 0).
- **Tests:** por stat: vacía, mínimo (60), máximo (99), un caso intermedio; FIS con sprint (menos es mejor) y con una sola medición (75); TAC cuenta `acerto` null y no cuenta `false`.

## Task 4 — Repos y consultas del jugador
- **Archivos:** `src/data/repos/jugadas.js` (`misPreguntasDeJugadas`, `marcarRepaso`, `misRepasos`, `guardarPreguntaJugada`, `borrarPreguntaJugada`), `src/data/repos/miCuenta.js` (`misMisiones`, `misReconocimientos`), mappers a camelCase; `web/src/datos/repositorio.ts` (tipos); `web/src/datos/consultasJugador.ts` (hooks, más `useMiCarta` que junta todo con cada fuente fallando sola).
- **Aceptación:** la UI sigue sin importar `repos/` ni `cliente.js` (`tests/arquitectura.test.js`); ningún repo devuelve filas crudas.
- **Tests:** los de arquitectura; Vitest de `useMiCarta` con una fuente que falla → esa stat null, las otras bien.

## Task 5 — «La repasé» en las jugadas del jugador
- **Archivos:** `web/src/pantallas/jugador/JugadorJugadas.tsx` (+ su test en `Jugador.test.tsx` o uno nuevo).
- **Aceptación:** sin pregunta, un toque marca y queda «Repasada hoy»; con pregunta, `Dialog` con opciones, después muestra si acertó y queda marcada; errores con `mensajeDeGuardado`. Tokens de `DESIGN.md`.
- **Tests:** Vitest: los dos caminos, y que ya marcada hoy no ofrece el botón.

## Task 6 — Pregunta opcional en el editor de jugada
- **Archivos:** `web/src/pantallas/EditorDeJugada.tsx` (o una pieza nueva al lado), su test.
- **Aceptación:** sólo el autor la ve; enunciado y opciones con `maxlength` de `preguntaJugada.js`; elegir la correcta; borrar la pregunta. Sin pregunta, el editor anda igual que hoy.
- **Tests:** Vitest: guardar, validar (menos de 2 opciones no guarda), borrar.

## Task 7 — Vitrina real
- **Archivos:** nuevo `web/src/pantallas/jugador/JugadorVitrina.tsx`, `web/src/rutas.tsx` (`/jugador/vitrina`, perezosa como la del laboratorio), `web/src/pantallas/jugador/JugadorInicio.tsx` (tarjeta «Tu carta»), test nuevo.
- **Cómo:** reusar `CartaDeJugador`, `BannerDeRacha`, `calcularOvr` y `rareza` de `web/src/vitrina/`; stats de `useMiCarta`; «Del profe» con nombres de `reconocimientos.js`; «Cómo sube cada stat» en texto corto. Sin tienda, sobres ni stickers.
- **Aceptación:** spec §Pantallas; la barra de abajo no cambia; `tests/contratoMudanzaReact.test.js` y `rutas.test.tsx` en verde.
- **Tests:** Vitest: carta con stats parciales («—»), racha ON FIRE desde 3, reconocimientos vacíos con texto amable.

## Task 8 — Cierre
- **Archivos:** el aviso de privacidad y `VERSION_LEGAL` (como hizo B-31: buscar dónde vive con `Grep "VERSION_LEGAL"`), sumando repaso de jugadas y reconocimientos; `BACKLOG.md` (B-32 con el avance y cómo probarla; anotar fases 2 y 3 como tareas nuevas); este plan (estados).
- **Aceptación:** `npm run test:q`, `npm --prefix web test`, `npm --prefix web run check`, `npm --prefix web run build` en verde; recorrida en el navegador integrado de `/jugador/vitrina` y `/jugador/jugadas` con datos de prueba (o la base local si está levantada), en ancho de celular, claro y oscuro; `graphify update .`. Dejar escrito para Tomás: backup, `npx supabase db push --remote` (0070 y 0071), los dos `verificar*.sql`, y recién ahí probar contra la base real.
