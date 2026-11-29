# Vitrina del jugador (prototipo) — plan

> **Para quien ejecuta:** una task por turno y un commit por task. Antes de empezar: leé la spec, la tabla **Estado** y `git log --oneline -10`, y arrancá por la primera task sin commit. Al terminar, marcá la task en la tabla en el mismo commit.

**Objetivo:** pantalla `/laboratorio/vitrina` con carta FIFA/2K, lienzo con stickers arrastrables, racha ON FIRE, misión colectiva, checklist y tienda con apertura de sobre, todo con datos inventados.
**Spec:** `docs/superpowers/specs/2026-11-28-vitrina-del-jugador-design.md` (leerla entera antes de la task 1).
**Stack:** `web/` (React 19 + TS + Tailwind 4, `motion`, `lucide-react`, `radix-ui`, Vitest + Testing Library).

## Estado

| Task | Qué | Commit |
|---|---|---|
| 1 | Lógica de carta: rareza, OVR, racha | `80ee7c6` |
| 2 | Lógica de juego: puntos, sobre, choque, lienzo | `9eb5bea` |
| 3 | Catálogo, datos de prueba y `CartaDeJugador` | `972ebc6` |
| 4 | `LienzoDeStickers` (arrastrar, zonas, girar, quitar) | `8dc1753` |
| 5 | `VitrinaDelJugador` + Inicio + ruta | `63cee10` |
| 6 | Tienda y apertura de sobre | `b068a97` |
| 7 | Verificación en el navegador y cierre | este commit |

## Reglas para todas las tasks

- **Sin paquetes nuevos.** Si algo parece necesitar uno, pará y avisá (nombre, versión y para qué).
- Sin `fetch`, sin `repositorio.js`, sin `@datos/…`, sin `localStorage`: todo es estado de React en memoria.
- Colores: tokens de `DESIGN.md` y `--club`/`--sobre-club`. Nada de rojo fijo. Claro y oscuro con el tema que ya existe (`web/src/tema.ts`).
- Movimiento con `motion` y sólo `transform`/`opacity`. **Sin loops.** Con `prefers-reduced-motion` (`useReducedMotion` de `motion/react`) no hay inclinación, sacudida ni secuencia de sobre.
- Sin ilustraciones hechas a mano en `<svg>`: los íconos salen de `lucide-react` (se reusa el `Fueguito` que ya existe).
- Texto de la interfaz en español rioplatense (voseo). Los comentarios explican el porqué.
- `null` se muestra como «—» o «sin medir», nunca como 0.
- Los tests van al lado del archivo: `web/src/vitrina/<archivo>.test.ts(x)`.
- **Antes de cada commit:** `npm --prefix web test` y `npm --prefix web run check` en verde. Sólo `git add` de los archivos de la task, más este plan. No pushear.
- Mensaje de commit: `Vitrina: <qué>` (task N del plan).

---

### Task 1 · Lógica de carta

**Archivos:** crear `web/src/vitrina/rareza.ts`, `ovr.ts`, `racha.ts` y sus `.test.ts`.
**Produce:**
- `type Rareza = 'bronce' | 'plata' | 'oro' | 'club' | 'leyenda'`; `rarezaDeOvr(ovr: number): Rareza` (60–69, 70–77, 78–84, 85–90, 91–99); `NOMBRE_DE_RAREZA: Record<Rareza, string>` («Bronce», «Plata», «Oro», «Edición Club», «Leyenda»).
- `type Atributo = 'CON' | 'TEC' | 'TIR' | 'TAC' | 'FIS' | 'ACT'`; `ATRIBUTOS: readonly Atributo[]` (en ese orden); `type Atributos = Record<Atributo, number | null>`; `NOMBRE_DE_ATRIBUTO` (Constancia, Técnica, Tiro, Táctica, Físico, Actitud); `VALIDADOS_POR_EL_PROFE: readonly Atributo[]` = CON, TIR, FIS; `calcularOvr(a: Atributos): number | null`, con promedio redondeado de los conocidos, acotado a 60–99, y `null` si hay menos de 4 conocidos.
- `RACHA_EN_FUEGO = 3`; `estadoDeRacha(seguidos: number, escudo: boolean): { seguidos: number; enFuego: boolean; protegida: boolean }`.
**Tests:** `rarezaDeOvr: cada borde cae en su rareza (69/70, 77/78, 84/85, 90/91)` · `calcularOvr: promedia y redondea` · `calcularOvr: nunca baja de 60 ni pasa de 99` · `calcularOvr: un null no cuenta como 0` · `calcularOvr: con 3 conocidos da null` · `estadoDeRacha: 2 no está en fuego, 3 sí` · `estadoDeRacha: el escudo protege sin prender el fuego`.
**Listo cuando:** tests y tipos en verde.

### Task 2 · Lógica de juego

**Archivos:** crear `web/src/vitrina/puntos.ts`, `sobre.ts`, `colision.ts`, `lienzo.ts` y los tests de los tres primeros.
**Produce:**
- `TOPE_DIARIO = 60`; `type Billetera = { saldo: number; ganadosHoy: number; x2: boolean }`; `ganar(b: Billetera, puntos: number): Billetera`, que respeta el tope y, con `x2`, duplica los puntos y también el tope; `comprar(b: Billetera, costo: number): Billetera | null`, que devuelve `null` si no alcanza.
- `type RarezaDePremio = 'comun' | 'raro' | 'epico'`; `PROBABILIDAD: Record<RarezaDePremio, number>` (0,70 / 0,25 / 0,05); `sortearRareza(rng: () => number): RarezaDePremio`; `abrirSobre<T extends { rareza: RarezaDePremio }>(premios: T[], rng: () => number): T`. Si no hay premios de la rareza sorteada, baja a la de abajo.
- `type Rect = { x: number; y: number; ancho: number; alto: number }` (en % del lienzo); `seChocan(a: Rect, b: Rect): boolean`; `acotar(r: Rect): Rect` (dentro de 0–100); `soltar(nueva: Rect, anterior: Rect, protegidas: Rect[]): Rect`, que acota y devuelve `anterior` si choca con una protegida.
- `lienzo.ts`: `PROPORCION_DEL_LIENZO` (ancho/alto), `CARTA_EN_LIENZO: Rect`, `ZONAS_PROTEGIDAS: Rect[]` (avatar; OVR + 6 stats), `TAMANIO_DE_STICKER` (en % del ancho). La carta se dibuja en esos %: es la única fuente de verdad del layout.
**Tests:** `ganar: suma hasta el tope y no más` · `ganar: con x2 duplica puntos y tope` · `comprar: descuenta` · `comprar: sin saldo da null` · `sortearRareza: los cortes del rng dan cada rareza` · `abrirSobre: sin épicos cae a raro` · `seChocan: tocarse en el borde no es choque` · `soltar: encima de una zona vuelve a la anterior` · `soltar: fuera del lienzo se acota`.
**Listo cuando:** tests y tipos en verde.

### Task 3 · Catálogo, datos de prueba y carta

**Archivos:** crear `web/src/vitrina/catalogo.ts`, `datosDePrueba.ts`, `CartaDeJugador.tsx`, `CartaDeJugador.test.tsx` y `vitrina.css` (si Tailwind no alcanza para metálicos y holográfico).
**Consume:** tasks 1 y 2.
**Produce:**
- `type Sticker = { id: string; nombre: string; rareza: RarezaDePremio; imageUrl?: string; icono: LucideIcon }`, con unos 8 stickers: zapatillas, cubito «Ice in my veins», escudo, volcada, aro en llamas, etc., con el ícono de lucide más cercano.
- `type Fondo = { id: string; nombre: string; rareza: RarezaDePremio; clase: string }`, con 4 fondos: parquet clásico, cancha callejera nocturna, estadio rojo y negro, vestuario pro; todos con degradados CSS.
- `type Premio = { tipo: 'sticker'; item: Sticker } | { tipo: 'fondo'; item: Fondo }`; `PREMIOS: (Premio & { rareza: RarezaDePremio })[]`.
- `JUGADOR_DE_PRUEBA` (nombre inventado, posición, arquetipo como «Francotirador» y `atributos`), `RACHA_DE_PRUEBA`, `MISION_DEL_PLANTEL` (meta 85 %, actual, premio «Torneo 3x3 el viernes»), `TAREAS_DEL_DIA`, `BILLETERA_INICIAL`, `INVENTARIO_INICIAL` y `FONDO_INICIAL`.
- `CartaDeJugador({ jugador }: { jugador: typeof JUGADOR_DE_PRUEBA })`: avatar con iniciales (sin foto), OVR en Plex Mono `tabular-nums`, «—» si es `null`, nombre, posición, arquetipo y grilla de 6 stats con un pequeño ícono de «validado por el profe» en CON, TIR y FIS. El acabado sale de `rarezaDeOvr` vía `data-rareza`. Lleva una leve inclinación 3D con el puntero, salvo con movimiento reducido.
- `Sticker` y `ImagenDeSticker` (exportados desde `catalogo.ts` o un `Sticker.tsx`): con `imageUrl` es una imagen con contorno blanco troquelado (`drop-shadow` apilado); sin ella, el ícono en una insignia blanca troquelada.
**Tests:** `CartaDeJugador: muestra OVR, nombre y los 6 stats` · `CartaDeJugador: un stat null se ve como —` · `CartaDeJugador: data-rareza sigue al OVR`.
**Listo cuando:** tests y tipos en verde.

### Task 4 · Lienzo de stickers

**Archivos:** crear `web/src/vitrina/LienzoDeStickers.tsx` y su test.
**Consume:** `soltar`, `acotar`, `ZONAS_PROTEGIDAS`, `CARTA_EN_LIENZO`, `TAMANIO_DE_STICKER`, `Fondo`, `Sticker` y `CartaDeJugador`.
**Produce:** `type StickerPegado = { uid: string; stickerId: string; x: number; y: number; giro: number }`; `LienzoDeStickers({ fondo, pegados, alCambiar, jugador })`.
- Arrastre con pointer events y `setPointerCapture`, `touch-action: none`, posiciones en % del lienzo medidas con `getBoundingClientRect`. Mientras se arrastra, las zonas protegidas se marcan con una franja tenue. Al soltar se usa `soltar()`; si vuelve, rebota con `motion`.
- El sticker elegido es un `button` con nombre accesible. Muestra girar −15° y +15° (tope ±30°) y quitar, y se mueve con las flechas de a 2 % con la misma validación.
**Tests:** `Lienzo: flecha mueve el sticker elegido` · `Lienzo: flecha hacia una zona protegida no lo mueve` · `Lienzo: girar y quitar llaman a alCambiar` · `Lienzo: no se sale del lienzo`.
**Listo cuando:** tests y tipos en verde.

### Task 5 · Vitrina, pestaña Inicio y ruta

**Archivos:** crear `web/src/vitrina/VitrinaDelJugador.tsx`, `BannerDeRacha.tsx` y `VitrinaDelJugador.test.tsx`. Modificar `web/src/rutas.tsx` (sumar `/laboratorio/vitrina` junto a `/laboratorio/interacciones`) y `web/src/laboratorio.tsx` (sumar la ruta a `EJEMPLOS`).
**Consume:** todo lo anterior, `Pestanas`/`ListaPestanas`/`Pestana`/`PanelPestana`, `Barras` o una barra simple con tokens, `Pagina` y `Fueguito`.
**Produce:**
- `VitrinaDelJugador`: es dueña del estado (billetera, inventario, pegados, fondo, escudo equipado, x2, tareas hechas). Tiene las pestañas «Inicio / Racha» y «Mi espacio & tienda»; la segunda muestra el lienzo, la elección de fondo y el inventario (tocar un sticker lo pega en el primer lugar libre). Por ahora no lleva tienda.
- `BannerDeRacha({ seguidos, escudo })`: con 3 o más entra en ON FIRE (borde cálido y `Fueguito`); con escudo muestra un badge.
- Inicio: misión colectiva con barra y checklist del día. Marcar una tarea usa `ganar()` y no se puede desmarcar para sumar dos veces. Sin tabla de posiciones.
**Tests:** `Vitrina: arranca en Inicio con la racha en fuego` · `Vitrina: marcar una tarea suma puntos una sola vez` · `Vitrina: pasar a Mi espacio muestra la carta` · `Vitrina: tocar un sticker del inventario lo pega`. Además, `laboratorio.test.tsx` y `rutas.test.tsx` siguen en verde.
**Listo cuando:** tests y tipos en verde, y `npm --prefix web run build` anda.

### Task 6 · Tienda y apertura de sobre

**Archivos:** crear `web/src/vitrina/TiendaDelVestuario.tsx`, `AperturaDeSobre.tsx` y sus tests; modificar `VitrinaDelJugador.tsx`.
**Consume:** `comprar`, `abrirSobre`, `PREMIOS`, `Hoja` (o `Dialog` de `radix-ui` como en `sheet.tsx`) y `Boton`.
**Produce:**
- `TiendaDelVestuario({ saldo, alComprar })`: muestra Sobre, Escudo de racha, Ficha x2 (48 h) y los 3 comodines, cada uno con su costo. Sin saldo, el botón queda deshabilitado y avisa cuánto falta. Los comodines quedan «Pedido al profe» (pendiente local, no se manda nada).
- `AperturaDeSobre({ abierta, premio, alCerrar })`: hace sacudida, rasgado y volteo, y revela el premio con el brillo de su rareza. Con movimiento reducido muestra el premio directo. El premio entra al inventario o a los fondos disponibles.
**Tests:** `Tienda: sin saldo el botón está deshabilitado` · `Tienda: comprar el escudo lo equipa y descuenta` · `Sobre: con rng fijo revela ese premio y lo suma al inventario` · `Comodín: queda pedido al profe`.
**Listo cuando:** tests, tipos y build en verde.

### Task 7 · Verificación en el navegador y cierre

**Archivos:** los que haga falta corregir; agregar `vitrina` a la lista de ejemplos de `DESIGN.md` si existe una.
- Levantar `web/` con `preview_start`. Si no hay entrada en `.claude/launch.json`, sumarla con `npm --prefix web run dev`.
- En `/laboratorio/vitrina`, en claro y en oscuro, a 375 px y en escritorio:
  - arrastrar un sticker al fondo y al borde de la carta;
  - soltarlo sobre el OVR o los stats (tiene que volver);
  - girar y quitar;
  - abrir un sobre;
  - comprar sin saldo;
  - marcar tareas;
  - ver ON FIRE.
  Sin errores en consola. Dejar capturas en el scratchpad, no en el repo.
- `npm run test:q` y `graphify update .`.
**Listo cuando:** todo lo anterior anda y la tabla Estado queda completa.
