# Plan: Vitrina, fase 2a

Spec: `docs/superpowers/specs/2026-11-29-vitrina-fase-2a-design.md` (leerla entera antes de cada task). Rama: **`pruebas`** (antes de arrancar: `git merge main`). Una task por commit, cada una en una sesión nueva. **Orden de ejecución: 1–7, 11, 8–10, 12–15.** Las tasks 11–15 siguen además `docs/superpowers/specs/2026-11-29-carta-con-foto-design.md`. Al terminar cada task: `npm run test:q` (y `npm --prefix web test`, `run check` y `run build` si se tocó `web/`), commit en `pruebas`, **sin push** y sin `db push`. Si algo de la spec no cierra con el código, se para y se avisa: no se inventa.

**Corte:** las tasks 1–4 arreglan la carta de la fase 1. Con 0072 aplicada y la 4 verificada, `pruebas` puede pasar a `main` aunque falte el resto.

| # | Task | Modelo | Estado |
|---|---|---|---|
| 1 | `carta.js`: esfuerzo semanal, experiencia, calidad y división | Sonnet | hecha |
| 2 | Migración 0072: `carta_semana` y `actualizar_mi_carta` | Opus | hecha |
| 3 | Repos y consultas de la carta | Sonnet | hecha |
| 4 | Vitrina: escenario, barras, +1 animado y ediciones | Sonnet | hecha |
| 5 | Migración 0073: puntos y cierre de práctica | Opus | hecha |
| 6 | `anonimizar.js` | Sonnet | hecha |
| 7 | Edge Function `nota-rapida` y aviso de privacidad | Opus | hecha |
| 8 | «Cerrar la práctica» del profe | Sonnet | hecha |
| 9 | Puntos en la Vitrina y en la ficha | Sonnet | hecha |
| 10 | Cierre: ESQUEMA, backlog y pasos para Tomás | Sonnet | hecha |
| 11 | Carta estilo FIFA/2K: escudo, bisel, fondos y placa de stats (va después de la 7) | Sonnet | hecha |
| 12 | Prueba del recorte de fondo y pedido del paquete | Opus | hecha, espera el sí de Tomás |
| 13 | Migración 0074: `foto_de_carta` y bucket privado | Opus | hecha |
| 13b | Migración 0075: `mi_foto_de_carta` y `fotos_del_plantel` | Opus | hecha |
| 14 | Subir la foto: recorte, encuadre y ficha del profe (espera el paquete) | Sonnet | pendiente |
| 15 | Papeles de la foto: PRD, privacidad y cierre | Sonnet | parcial: papeles hechos (PRD, privacidad, backlog), falta cierre tras la 14 |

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

## Task 11 — Carta estilo FIFA/2K (spec de la foto, §1)
- **Archivos:** `web/src/vitrina/CartaDeJugador.tsx` y su test, `vitrina.css`, `lienzo.ts` (zonas para la forma nueva), nuevo `web/src/vitrina/fondos.ts` y su test; referencia visual `docs/prototipos/carta-referencia.html` (no va a git; leer sólo el CSS y el SVG, no la foto incrustada).
- **Cómo:** escudo con `clip-path` SVG, doble bisel por calidad con marcas de división, capas fondo → foto/iniciales → HUD → bisel → brillo, placa de stats en dos columnas. Prop `fondo?` con catálogo; uno por defecto por calidad y por edición. Prop `foto?: string | null` (URL) que ya muestra la imagen si llega; sin foto, iniciales. Sin paquetes nuevos. Tokens y movimiento de `DESIGN.md`.
- **Aceptación:** capturas en `/nueva/laboratorio/vitrina` de las 5 calidades, una edición y con/sin foto (foto de prueba sintética, no de un chico); contraste ≥ 4,5 en todos los fondos; lo que ya andaba (división, `+1`, destello, movimiento reducido) sigue igual.
- **Tests:** `cada calidad tiene su bisel y su placa`, `contraste de stats ≥ 4,5 en todos los fondos`, `sin foto muestra las iniciales`, `con foto la muestra`, `el fondo se puede cambiar`, `las zonas protegidas cubren OVR, foto y stats`.

## Task 12 — Prueba del recorte
- **Archivos:** nuevo `docs/decisiones/recorte-de-foto.md`; prueba descartable fuera de `web/src` (no se commitea código de la prueba).
- **Cómo:** probar las candidatas de la spec con fotos de adultos de stock con licencia: licencia, modelo servido desde nuestro dominio, peso, tiempo en celular de gama media, borde en pelo y manos. Sin instalar en `web/` (probar con una carpeta temporal).
- **Aceptación:** la decisión con números y el pedido a Tomás: nombre, versión exacta, fecha de publicación, licencia del código y del modelo, para qué. **Para y espera el sí.**

## Task 13 — Migración 0074: foto de la carta
- **Archivos:** `supabase/migrations/0074_foto_de_carta.sql`, `tests/verificarFoto.sql`, `tests/rollback0074.sql`, nuevo `src/data/fotoDeCarta.js` (`DIAS_ENTRE_CAMBIOS = 180`, `TOPE_KB = 300`, `proximoCambio`), `tests/fotoDeCarta.test.js`, `tests/contratoFoto.test.js`, `src/data/accesoJugador.js`, `supabase/ESQUEMA.md`, `docs/guias/` (limpieza de archivos de quien deja el club).
- **Cómo:** `/nueva-migracion`. Bucket privado, tabla, `subir_mi_foto()`, `sacar_foto_de_carta(p_jugador_id)` y policies de `storage.objects` según la spec §2.
- **Aceptación:** la de la spec; errores con código.
- **Tests:** `fotoDeCarta`: próximo cambio y plazo; `contratoFoto`: 180 y 300 JS = SQL; `contratoAccesoJugador`.

## Task 14 — Subir la foto
- **Archivos:** nuevo `src/data/repos/fotos.js` + línea en la fachada (`subirMiFoto`, `urlDeFoto`, `sacarFotoDeJugador`), `web/src/datos/repositorio.ts`, `consultasJugador.ts`, nuevo `web/src/vitrina/SubirFoto.tsx` y su test, `JugadorVitrina.tsx`, ficha del jugador del profe.
- **Cómo:** los cinco pasos de la spec §2 con el paquete aprobado en la 12; canvas a webp de 600 px. Errores con `ui/errores`.
- **Tests:** `re-codifica a webp sin metadatos`, `recorte caído sigue sin recortar`, `avisa la fecha del próximo cambio`, `el profe ve y saca la foto`.
- **Versión legal:** el commit que cierra esta task sube `VERSION_LEGAL` a `2026-12-01` (en `src/data/legal.js` y en `public/legal/privacidad.html` y `terminos.html`), con el texto de la foto ya revisado contra lo que hace la pantalla. Hasta entonces no se toca.

## Task 15 — Papeles de la foto
- **Archivos:** `PRD.md`, `public/legal/privacidad.html`, `src/data/legal.js`, `BACKLOG.md`, este plan.
- **Pasos para Tomás:** backup; `db push` de 0074; `verificarFoto.sql`; subir una foto con una cuenta de prueba y verla en la ficha del profe.
- **Versión legal:** `VERSION_LEGAL` queda en `2026-11-30` (la subió la task 7 por la nota rápida con Gemini) mientras esa versión no haya llegado a `main`. Esta task sólo la sube otra vez si para entonces la `2026-11-30` ya se publicó.
