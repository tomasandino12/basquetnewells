# Plan: Vitrina, fase 2a

Spec: `docs/superpowers/specs/2026-11-29-vitrina-fase-2a-design.md` (leerla entera antes de cada task). Rama: **`pruebas`** (antes de arrancar: `git merge main`). Una task por commit, cada una en una sesión nueva. Al terminar cada task: `npm run test:q` (y `npm --prefix web test`, `run check` y `run build` si se tocó `web/`), commit en `pruebas`, **sin push** y sin `db push`. Si algo de la spec no cierra con el código, se para y se avisa: no se inventa.

**Corte:** las tasks 1–4 arreglan la carta de la fase 1. Con 0072 aplicada y la 4 verificada, `pruebas` puede pasar a `main` aunque falte el resto.

| # | Task | Modelo | Estado |
|---|---|---|---|
| 1 | `carta.js`: esfuerzo semanal, experiencia, calidad y división | Sonnet | pendiente |
| 2 | Migración 0072: `carta_semana` y `actualizar_mi_carta` | Opus | pendiente |
| 3 | Repos y consultas de la carta | Sonnet | pendiente |
| 4 | Vitrina: escenario, barras, +1 animado y ediciones | Sonnet | pendiente |
| 5 | Migración 0073: puntos y cierre de práctica | Opus | pendiente |
| 6 | `anonimizar.js` | Sonnet | pendiente |
| 7 | Edge Function `nota-rapida` y aviso de privacidad | Opus | pendiente |
| 8 | «Cerrar la práctica» del profe | Sonnet | pendiente |
| 9 | Puntos en la Vitrina y en la ficha | Sonnet | pendiente |
| 10 | Cierre: ESQUEMA, backlog y pasos para Tomás | Sonnet | pendiente |

## Task 1 — `carta.js` progresiva
- **Archivos:** `src/data/carta.js`, `tests/carta.test.js`; nuevo `tests/fixtures/sintetico/carta-semanas.json` (un jugador sintético con 12 semanas de datos y el resultado esperado semana a semana); `web/src/vitrina/rareza.ts` y `rareza.test.ts`.
- **Cómo:** las funciones `statCon…statAct` pasan a `esfuerzoCon…esfuerzoAct(insumos, lunes)` → 0–1 o null (sin dato esa semana = 0 de esfuerzo, no null, salvo que la fuente no se haya podido leer). Nuevo `avanzarSemana(carta, esfuerzos)` → `{ stats, xp, subieron }` y `edicionDeSemana(logros)`. Constantes exportadas: `ESCALA_MIN = 40`, `COSTO_BASE = 1`, `COSTO_PASO = 15`, `TOPE_POR_SEMANA = 1`, metas semanales por stat, `ORDEN_DE_EDICIONES`. `rarezaDeOvr` → `calidadDeOvr(ovr)` → `{ calidad, division }` con los cortes de la spec (40/45/50, 55/59/63, 67/71/75, 80, 90) y `proximoEscalon(ovr)` → `{ nombre, faltan }`.
- **Aceptación:** arranca en 40; nunca baja; +1 como mucho por stat y semana; el costo crece con `1 + (v − 40) / 15`; el fixture da lo esperado.
- **Tests:** `carta: arranca en 40`, `una semana perfecta sube 1`, `media semana no sube pero acumula`, `no baja con semanas en 0`, `el tope de +1 aunque sobre experiencia`, `fixture de 12 semanas`; `calidadDeOvr` en cada corte y uno abajo; `proximoEscalon` en 54 y en 90 (null).

## Task 2 — Migración 0072: carta semanal
- **Archivos:** `supabase/migrations/0072_carta_semana.sql`, `tests/verificarCarta.sql`, nuevo `tests/contratoCarta.test.js`, `src/data/accesoJugador.js`, `supabase/ESQUEMA.md`.
- **Cómo:** `/nueva-migracion`. Tabla `carta_semana` (spec), sin escritura directa; `actualizar_mi_carta()` security definer desde `mi_jugador()`: procesa en orden las semanas cerradas faltantes desde el alta del jugador en el club, con las mismas fuentes que la fase 1 (leer 0068, 0070, 0071 y `mi_progreso`), y devuelve `{ actual, anterior }`. `carta_de_mis_jugadores(p_plantel_id)` para el cuerpo técnico. Idempotente.
- **Aceptación:** la del spec; `verificarCarta.sql` carga el jugador sintético del fixture y compara semana a semana con los mismos números esperados.
- **Tests:** `contratoCarta`: constantes y cortes de JS = SQL, y los esperados de `verificarCarta.sql` = los del fixture; `contratoAccesoJugador` (grants nuevos).

## Task 3 — Repos y consultas de la carta
- **Archivos:** `src/data/repos/miCuenta.js` (`actualizarMiCarta` con mapper `cartaDesdeFila`), `src/data/repos/jugadores.js` (`cartaDeMisJugadores`), `web/src/datos/repositorio.ts`, `web/src/datos/consultasJugador.ts` (`useMiCarta` lee `actualizarMiCarta`; deja de armar las stats en el celular).
- **Aceptación:** `tests/arquitectura.test.js` en verde; ningún repo devuelve filas crudas; los hooks que ya no usa nadie se borran.
- **Tests:** Vitest de `useMiCarta` (devuelve actual y anterior; error → `Consulta` con error).

## Task 4 — Vitrina: escenario, barras, +1 y ediciones
- **Archivos:** `web/src/pantallas/jugador/JugadorVitrina.tsx` y su test, `web/src/vitrina/CartaDeJugador.tsx` (calidad con división, edición especial con su marco y etiqueta), nuevo `web/src/vitrina/SubidaDeStat.tsx` (el +1), nuevo `web/src/vitrina/ultimaCartaVista.ts` (`localStorage`), el escenario del prototipo (`VitrinaDelJugador.tsx`: sacar el fondo a una pieza reusable sin stickers).
- **Aceptación:** la carta sobre el escenario con el fondo por defecto; «Plata II · te faltan 2 de OVR para Plata III»; barrita por stat hacia su próximo +1; «Se actualizó tu carta» y el +1 verde de a una stat sólo si cambió desde la última vista; con `prefers-reduced-motion`, sólo texto. Tokens y movimiento de `DESIGN.md`.
- **Tests:** `muestra la división y lo que falta`, `anima sólo las stats que subieron`, `sin cambios no anima`, `reducir movimiento: sin animación`, `edición especial muestra su etiqueta`.
- **Después:** pasos para Tomás: backup, `db push` de 0072, correr `verificarCarta.sql`, mirar la Vitrina en la vista previa. Con eso, `pruebas` → `main`.

## Task 5 — Migración 0073: puntos y cierre de práctica
- **Archivos:** `supabase/migrations/0073_puntos_y_cierre.sql`, `tests/verificarPuntos.sql`, nuevo `src/data/puntos.js` (`PUNTOS_POR_MOTIVO`, `MOTIVOS`, márgenes de marca personal, `rachasCumplidas`), nuevos `tests/puntos.test.js` y `tests/contratoPuntos.test.js`, `src/data/accesoJugador.js`, `supabase/ESQUEMA.md`.
- **Cómo:** `/nueva-migracion`. `cierre_practica`, `movimiento_puntos`, `uso_ia` (spec). `cerrar_practica` reusa la lógica de `guardar_reconocimientos` (0071) sin copiarla; acredita el día y los no cerrados de los 7 anteriores. `mis_puntos()` sin autor; `puntos_del_plantel(p_plantel_id)`. La vuelta de lesión lee `lesion.hasta` (0064). Los logros del día se guardan también como edición de esa semana en `carta_semana`.
- **Aceptación:** la del spec; cerrar dos veces no suma dos veces; coordinador puro sin acceso; fecha fuera de hoy/ayer o sin asistencia → error con código.
- **Tests:** `puntos`: racha cada 5, marca personal sólo fuera del margen (tiro, salto, sprint, Yo-Yo); `contratoPuntos`: motivos y valores JS = SQL; `contratoAccesoJugador`.

## Task 6 — `anonimizar.js`
- **Archivos:** nuevo `src/data/anonimizar.js`, nuevo `tests/anonimizar.test.js`, `src/data/limites.js` (nota 600) y `tests/contratoLimites.test.js` si corresponde.
- **Cómo:** `anonimizar(texto, presentes, plantel)` → `{ texto, mapa, sospechosas, ausentesNombrados }`; `traducir(propuestas, mapa)`. Nombres, apellidos y apodos (`contratoApodos`), sin importar tildes ni mayúsculas, palabra completa.
- **Tests:** `reemplaza nombre, apellido y apodo`, `misma persona = mismo Jugador N`, `tildes y mayúsculas`, `no corta palabras que contienen un nombre`, `ausente nombrado se reemplaza y se avisa`, `marca mayúsculas desconocidas`, `ningún nombre del plantel queda en la salida` (plantel sintético de 40).

## Task 7 — Edge Function y privacidad
- **Archivos:** nuevos `supabase/functions/nota-rapida/index.ts`, `supabase/functions/nota-rapida/validar.js`, `tests/notaRapida.test.js`; `public/legal/privacidad.html` (§2, §4, §6), `src/data/legal.js` (`VERSION_LEGAL`), `docs/guias/` (cómo poner la clave y desplegar la función).
- **Cómo:** antes de escribir, verificar en la doc de AI Studio el modelo gratis vigente y su salida JSON con esquema; anotarlo en la guía. `validar.js`: rechazar texto largo o con nombres del plantel, descartar tipos fuera de lista, jugadores no enviados y mensajes de más de 140. `index.ts`: sesión, cuerpo técnico del plantel, tope de 20 por día en `uso_ia`, `proponer(texto)` aislada, logs sin texto.
- **Tests:** `rechaza texto con un nombre del plantel`, `descarta tipo inventado`, `descarta Jugador N que no se mandó`, `descarta mensaje de más de 140`; contrato: los tipos de `validar.js` = `TIPOS_DE_RECONOCIMIENTO`.

## Task 8 — «Cerrar la práctica»
- **Archivos:** `src/data/repos/asistencia.js` (`cerrarPractica`, `cierresDelPlantel`), nuevo `src/data/repos/ia.js` + línea en la fachada (`proponerReconocimientos` → `functions.invoke`); `web/src/pantallas/Hoy.tsx`; nueva `web/src/pantallas/CerrarPractica.tsx` y su test; `web/src/rutas.tsx` (`/plantel/cerrar/:fecha`).
- **Aceptación:** Hoy cambia la acción principal según la spec; pregunta con 3 ideas; vista previa exacta con sospechosas resaltadas; propuestas con tilde y mensaje editable; «Cerrar sin destacar a nadie»; carga manual siempre disponible y abierta si la función falla, con lo escrito intacto. Errores con `ui/errores`.
- **Tests:** `Hoy ofrece cerrar tras la asistencia`, `la vista previa no tiene nombres`, `confirma y guarda con origen ia`, `función caída abre la carga manual`, `cerrar sin destacar`.

## Task 9 — Puntos en la Vitrina y en la ficha
- **Archivos:** `src/data/repos/miCuenta.js` (`misPuntos`), `src/data/repos/jugadores.js` (`puntosDelPlantel`), `web/src/datos/consultasJugador.ts`, `JugadorVitrina.tsx` (saldo y «Cómo los ganaste»), la ficha del jugador del profe (saldo).
- **Aceptación:** textos de la spec; sin autor; la vuelta de lesión no dice qué lesión; vacío amable.
- **Tests:** `saldo y movimientos`, `sin puntos muestra el vacío`, `la ficha del profe muestra el saldo`.

## Task 10 — Cierre
- **Archivos:** `supabase/ESQUEMA.md`, `BACKLOG.md` (B-33 con avance y pasos para Tomás), este plan (estados).
- **Pasos para Tomás:** backup; `db push --remote --dry-run` (sólo 0073) y después `--yes`; `verificarPuntos.sql`; clave de Gemini en los secretos y `functions deploy nota-rapida`; probar con un plantel de prueba: cerrar una práctica con nota, revisar la vista previa, confirmar y ver los puntos del chico.
