# Gamificación visual de la carta: SPEC

**Fecha:** 03/12/2026 · **Estado:** para revisar con Tomás · **Ejecuta:** `TASKS.md` (una task por commit, `/clear` entre tasks).
**Investigación previa:** `docs/Semillero sistema visual de cartas, sobres y ruleta.md` (librerías, pesos, licencias, fuentes de assets).

Suma brillos por calidad, una capa de mérito, el giro de la carta, un escenario personalizable, el sobre de subida de nivel y la ruleta semanal a la carta del portal del jugador (`/jugador/carrera`). **Se extiende lo que ya existe; no se reemplaza.**

## 0. Lo que ya existe (auditoría del 03/12)

| Pieza | Dónde | Qué hay que respetar |
|---|---|---|
| Escala y cortes | `src/data/calidad.js` (`CORTES_DE_CALIDAD`), espejo SQL `carta_calidad()` en 0072, contrato en `tests/contratoCarta.test.js` | OVR de 40 a 99. Bronce I 40, II 45, III 50 · Plata I 55, II 59, III 63 · Oro I 67, II 71, III 75 · **Edición Club 80** · **Leyenda 90**. Club y Leyenda no tienen división. **No se tocan.** La interfaz dice «Edición Club», no «Versión Club». |
| Tipos | `web/src/vitrina/rareza.ts` (`Rareza = 'bronce'…'leyenda'`, `Division = 1\|2\|3\|null`), `ovr.ts` (`calcularOvr`, `null` con < 4 stats) | El OVR que se muestra sale de la base (`actualizar_mi_carta`, 0072). La interfaz nunca calcula una calidad propia. |
| Carta | `web/src/vitrina/CartaDeJugador.tsx` + `vitrina.css` (prefijo `vt-`) | Capas: fondo → foto → HUD → bisel SVG → `.vt-capa-de-brillo`. Recorte `clipPath` por `useId`. Medidas en `cqw`. Variables de metal por `data-rareza`. Ya se inclina con `motion` (sin inclinar al tocar). Ya destella al cambiar de división. |
| Reflectores | `reflectores.ts` + `EscenarioDeCarta.tsx` (`LucesDelEscenario`) | **Ya cumplen la matriz pedida:** I = 1 haz suave, II = 2 cruzados, III = intensos + halo con pulso. Club y Leyenda, siempre III en rojo con dorado. Sólo se conectan al sandbox. |
| Fondos | `fondos.ts` = fondos **de adentro de la carta** (táctica, fuego…). `catalogo.ts` `FONDOS` = fondos **de escenario** (parquet, nocturna, estadio, vestuario) | Son dos catálogos distintos: este plan personaliza el de escenario. |
| Stickers | `catalogo.ts` `STICKERS` (10, con rareza), `LienzoDeStickers.tsx` (arrastre libre, sólo en el prototipo) | El prototipo `/laboratorio/vitrina` queda como está. Lo nuevo usa slots fijos, no arrastre libre. |
| Sobre | `AperturaDeSobre.tsx` (premio al azar, tienda del prototipo) | Queda para el prototipo. El sobre de subida es un componente nuevo. |
| Cambio de escalón | `ultimaCartaVista.ts` + `useSubidasDeLaCarta` (`cambios.nuevoEscalon`) | Es el disparador del sobre: ya detecta el cruce una sola vez por teléfono. |
| Laboratorio | `/laboratorio/jugador?tier=&nivel=` (`LaboratorioJugador.tsx`) | Se publica en producción con datos inventados. El sandbox nuevo es otra cosa: sólo en `DEV`. |
| Dependencias | `web/package.json`: `motion` 14.4.0 ya está. **No** están `react-parallax-tilt` ni `canvas-confetti`. | Versiones exactas, publicadas hace ≥ 2 semanas: `react-parallax-tilt@1.7.353` (16/11, MIT), `canvas-confetti@1.9.4` (ISC), `@types/canvas-confetti@1.9.0` (dev). Las instala Tomás. |
| Temas | `web/src/estilos.css` `.portal-jugador`: claro crema `#F4EFE6` / marfil `#FBF8F3`; oscuro `#121212` / `#1A1A1A` | La carta es oscura en los dos temas. El escenario ya ajusta la luz por tema (`--luz-tema`). |
| CSP | `vercel.json`, `/app/:path*`: sin `worker-src` | **`canvas-confetti` con `useWorker` se rompe en producción.** Hay que sumar `worker-src 'self' blob:` (y actualizar `tests/csp.test.js`). |
| Peso | `tests/pesoMudanzaReact.test.js`: tope de 475 kB, la vitrina va en trozos aparte (`VITRINA`) | Todo lo nuevo va en el trozo de la Vitrina o en uno propio, nunca en la entrada. |

## 1. Stack y licencias

- **`react-parallax-tilt` (MIT):** inclinación de la carta principal. Reemplaza al tilt propio de `motion` sólo en modo vivo. Sin giroscopio, porque iOS pide permiso. Usa `onMove` para escribir las variables de puntero. Al tocar, la carta se inclina sólo con el dedo apoyado sobre ella y lleva `touch-action: pan-y`, para que el scroll vertical siga andando.
- **`motion` (MIT, ya instalado):** el arrastre del sobre, los resortes, el giro de la carta y de la ruleta.
- **`canvas-confetti` (ISC):** con `confetti.create(canvas, { useWorker: true, resize: true, disableForReducedMotion: true })`. Se importa con `import()` dinámico dentro del sobre y de la ruleta, nunca en la entrada.
- **Prohibido:** copiar código, valores o texturas de `pokemon-cards-css` (GPL-3.0). Se puede estudiar la técnica, pero cada gradiente lo escribimos nosotros.
- **Arquitectura de capas:** `.vt-carta` lleva `isolation: isolate`. Las capas nuevas llevan `pointer-events: none`, van recortadas con el mismo `clipPath` del escudo y van **debajo del HUD**, así nombre, OVR y stats no se mezclan. Variables:
  - `--px`, `--py`: 0–100 %, la posición del puntero; en reposo, 50 %.
  - `--pointer-from-center`: 0–1, la distancia del puntero al centro de la carta.
  - `--tilt-x`, `--tilt-y`: los grados de inclinación.
- **Mezclas:** sólo `overlay`, `color-dodge`, `hard-light` y `soft-light` (Leyenda suma `color-burn`).
- **Rendimiento:** nada de `<feTurbulence>` ni filtros SVG en vivo. El grano y el metal son gradientes CSS repetidos o, si no alcanza, un mosaico WebP propio de ≤ 60 kB por calidad, que se carga sólo con esa calidad.
  - `CartaDeJugador` suma la prop `vivo` (por defecto `false`). Sin `vivo` (miniaturas, Inicio, lienzo) no hay tilt, ni bucles, ni escucha del puntero: el material queda quieto en su posición de reposo.
  - Con `vivo` hay como mucho 3 capas mezcladas a la vez. Los bucles se pausan fuera de pantalla (IntersectionObserver) y con la pestaña oculta.
- **Movimiento reducido:** sin tilt, sin bucles, el material quieto. El giro y el sobre se vuelven un fundido instantáneo, y no hay confetti. DESIGN.md suma las excepciones de bucle (el barrido de Plata y el borde de Leyenda) con estas condiciones.

## 2. Matriz de prestigio, mérito y giro

**Tokens** (en `vitrina.css`, por `data-rareza`): `--acabado-base`, `--acabado-brillo`, `--acabado-borde`, `--acabado-textura`, `--acabado-mezcla-1`, `--acabado-mezcla-2`. Un juego por calidad.

| Calidad | Textura | Mezcla | Movimiento |
|---|---|---|---|
| Bronce | Grano mate sutil | Reflejo diagonal `overlay` | Sigue al puntero; quieto en reposo |
| Plata | Metal cepillado (líneas finas repetidas) | Gradiente ancho `color-dodge` + radial `hard-light` | Barrido suave cada 6 s (bucle, sólo vivo) |
| Oro | Dos capas de destellos cálidos | `overlay` + `color-dodge` | Las capas se desplazan en sentidos opuestos según `--px`/`--py` |
| Edición Club | Bandas diagonales del color del club con negro + grano | `color-dodge` + `soft-light` | Dos diagonales en sentidos opuestos |
| Leyenda | Polvo + líneas de cancha, con paralaje sutil | Arcoíris `color-dodge` / `color-burn` | Paralaje y borde cónico que gira (bucle, sólo vivo) |

- La **división** no cambia el material: ya se ve en los rombos del bisel y en los reflectores.
- **Club usa `var(--club)`**, no un rojo fijo: la app es multi-club. En el piloto se ve rojinegro.

**Capa de mérito (independiente de la calidad).** Hay como mucho una activa. Suma una trama cruzada a ±45° en `color-dodge`, un pulso en el borde y un sello sobre la stat que corresponde, sin tocar el material.
- **Primer mérito, «Mano Caliente»:** las últimas 4 sesiones de tiro que sirven (las que no son `esMuestraChica` de `src/data/estadisticas.js`) superan, cada una, el % propio acumulado de las sesiones que sirvieron antes que ella.
- Hacen falta ≥ 3 sesiones previas para tener ese promedio. Sólo se compara con el propio chico.
- Lógica pura en `src/data/merito.js`, sobre las filas de `mi_progreso` (`tiro`) que la app ya lee.
- Se calcula en el cliente porque es sólo visual y no da nada canjeable. Si algún día da puntos o premios, pasa a SQL.

**Giro (frente / dorso).** El botón «Dar vuelta» (`aria-pressed`), o tocar la carta en modo vivo, la rota 180° en Y con `backface-visibility: hidden`. Del lado oculto se usa `inert`, así el lector de pantalla y el foco sólo ven la cara visible. El dorso tiene:
- **Resumen de carrera:** escalón, OVR, racha y puntos.
- **Medallas del profe:** `mis_reconocimientos`, contados por tipo.
- **Hitos:** cada cambio de escalón con su semana, desde la RPC nueva `mis_hitos_de_carta()`.
- **El slot de sticker de la carta.**

## 3. Personalización: carta y escenario

- **Catálogo:** los ids (stickers, fondos de escenario, slots, gajos) viven en `src/data/coleccion.js`, que es puro. `catalogo.ts` sólo les pone el arte (ícono de lucide o `imageUrl` SVG/WebP). Un coleccionable nuevo es una entrada en cada lado, y el contrato vigila las dos listas.
- **Qué tiene cada jugador:**
  - Desde el arranque: los stickers comunes y los fondos `parquet` y `cancha-nocturna`.
  - Lo demás llega por la ruleta.
  - Lo calcula la base, nunca el cliente.
- **Slot de carta (1):** va **en el dorso**, en un lugar fijo y grande. No tapa ni la foto ni los números.
- **Escenario «Vitrina» (3 slots):**
  - Los slots `alto-izq`, `alto-der` y `bajo-der` están anclados en % del escenario, fuera de `CARTA_EN_LIENZO` y de `ZONAS_PROTEGIDAS`. Como el escenario es proporcional, valen igual en celular y en compu. Un test con `colision.ts` lo verifica.
  - El escenario puede tener un fondo de `FONDOS` y los reflectores a la vez: hoy son excluyentes, así que `EscenarioDeCarta` deja de serlo.
  - Sin fondo elegido, se ve como hoy: sólo los reflectores.
- **Modo «Personalizar escenario»:** una hoja (`Hoja`) con el fondo como fila de miniaturas estáticas, y cada slot (3 del escenario + 1 de la carta) como selector «vacío / sticker».
  - Se guarda con un botón. No hay arrastre libre.
  - Con teclado se recorre todo; cada slot tiene etiqueta.

## 4. Sobres y ruleta

**Sobre de subida (`SobreDeSubida.tsx`).**
- **Variantes:** un único componente con `variante = bronce | plata | oro | elite`. Club y Leyenda comparten `elite`.
- **Cuándo sale:** cuando `cambios.nuevoEscalon` existe, o sea, cuando se cruza un corte real de `CORTES_DE_CALIDAD`. Sale una vez por cruce y por teléfono (`ultimaCartaVista`).
- **Rasgado:** la tira superior va separada con un `clip-path` en zigzag y arrastre `drag="x"` de motion.
  - Si pasa el 70 % del ancho, se rasga con una línea de luz.
  - Si no, vuelve con resorte.
  - Al lado, siempre, un botón accesible «Abrir».
- **Revelado:** sube la carta nueva con giro 3D, el OVR cuenta del viejo al nuevo y recién ahí salta el confetti.
- **Al cerrar:** la carta queda con los valores nuevos, sin repetir la secuencia de +1.
- **Movimiento reducido:** sólo el botón, revelado directo, sin conteo ni confetti.

**Ruleta semanal (`RuletaSemanal.tsx`).**
- **El dibujo:** SVG propio de 8 gajos en negro, `#E30613` (`var(--club)`) y crema, con filete dorado, el escudo al centro y una aguja tipo marcador.
- **Sin estética de casino:** no hay luces que parpadean, monedas, compras, «casi ganás» ni frenadas al borde de un gajo.
- **Qué se ve antes de girar:** la lista de lo que puede salir, siempre a la vista.
- **El servidor decide:**
  - El cliente pide `girar_ruleta()`, recibe `{ gajo, premio }` y anima 3,5 s (ease-out) hasta el **centro** de ese gajo.
  - El ángulo lo calcula `ruleta.ts`, que es puro y tiene test.
  - Con movimiento reducido no hay giro: se muestra el resultado.
- **Gajos (8, fijos, en `coleccion.js` y en SQL):**
  - 2 de puntos (+5, motivo nuevo `ruleta`).
  - Los 3 stickers raros.
  - El fondo `estadio`.
  - El sticker `corona`.
  - El fondo `vestuario`.
  - `aro-en-llamas` y `copa` quedan reservados para logros futuros.
- **Siempre da algo:** si el premio sorteado ya lo tiene, la base elige otro que no tenga. Si ya tiene todo, da puntos.

**Contrato de backend (migración `0077_coleccion_y_ruleta.sql`).** Patrón de 0072/0073:
- **Tablas:** sin grants ni policies, con trigger de sellado.
- **Acceso:** sólo por RPC `security definer` que arrancan por `mi_jugador()`. A quien no es jugador vigente le devuelven `null`. El profe y el coordinador no leen nada de esto.

| Objeto | Contrato |
|---|---|
| `giro_semanal (id, club_id, jugador_id, lunes, gajo smallint, premio_tipo, premio_id, creado_en)` | `unique (jugador_id, lunes)`. `lunes` es el de Argentina. No se edita. |
| `escenario_jugador (jugador_id pk, club_id, fondo_id, sticker_carta, slot_alto_izq, slot_alto_der, slot_bajo_der, cambiado_en)` | Cada id tiene un `check` contra la lista cerrada de `coleccion.js`. |
| `ruleta_estado()` | → `{ disponible, entrenamientos, meta: 3, lunes, resultado \| null }`. Cuenta los días con `vino = true` de la semana en curso, con `carta_asistencia_dias` (la asistencia que carga el profe). |
| `girar_ruleta()` | Sortea con `random()` en el servidor, inserta y devuelve `{ gajo, premio, yaGirada }`. Idempotente: un segundo pedido de la misma semana devuelve el mismo resultado. Si hay ≥ 3 entrenamientos o no, lo decide la base. El gajo de puntos inserta en `movimiento_puntos` con `on conflict do nothing`. |
| `mi_coleccion()` | → stickers y fondos que tiene, más su escenario. |
| `guardar_mi_escenario(p_fondo, p_carta, p_slots text[])` | Rechaza ids que no tiene o que no existen. |
| `mis_hitos_de_carta()` | → hasta 20 `{ lunes, ovr, calidad, division }`: las semanas de `carta_semana` donde cambió el escalón, más la primera. |

El motivo `ruleta` se suma a `src/data/puntos.js`, a `puntos_por_motivo` y al `check` de `movimiento_puntos`, con su test de contrato. La migración la diseña Opus, y antes de `db push` va el backup.

## 5. Sandbox de desarrollo

- **Dónde:** la ruta `/dev/vitrina`, registrada en `rutas.tsx` sólo si `import.meta.env.DEV`. El armado de producción no la incluye, y `npm run build` más un grep en `web/dist` lo verifican.
- **Qué tiene el panel flotante:**
  - Escalón (los 11 cortes).
  - Mérito sí/no.
  - Foto sí/no.
  - Tema claro/oscuro.
  - Vivo/estático.
  - Movimiento reducido forzado (`MotionConfig reducedMotion="always"`).
  - Dar vuelta.
  - Fondo y slots del escenario.
  - «Abrir sobre de A → B».
  - «Girar → gajo N».
- **Datos:** sólo inventados (`datosDePrueba.ts`). No usa el repositorio.

## 6. Créditos

La pantalla «Créditos» va en Recursos del jugador (`/jugador/creditos`, con un enlace al pie de `JugadorRecursos`).
- **Qué lista:** cada librería que llega al navegador, con su licencia, y cada asset que pida atribución (CC BY: game-icons, Figma, si se usan).
- **De dónde sale:** de `web/src/vitrina/creditos.ts`.
- **Test:** toda dependencia de `dependencies` de `web/package.json` tiene que estar en esa lista.

## Fuera de alcance

Tienda y gasto de puntos, compartir la carta (pide permiso de la familia), giroscopio, más méritos, logros con `copa`/`aro-en-llamas`, avisos al celular.

## Decisiones tomadas acá (a confirmar por Tomás)

1. **Edición Club** es una calidad por OVR (80–89), como ya está en el código, no una edición superpuesta.
2. El slot de sticker de la carta va en el **dorso**.
3. **Mano Caliente** se calcula en el cliente: es sólo visual.
4. La ruleta tiene 8 gajos, con 2 de puntos (+5).
5. Se agrega `worker-src 'self' blob:` al CSP de `/app`.
