# Vitrina del jugador (prototipo) — diseño

**Fecha:** 28/11/2026 · **Estado:** aprobado en charla, falta revisión de la spec escrita.

> **29/11:** el PRD ya habilita la Vitrina como parte del producto (§2 Jugadores). La conexión con datos reales sigue en `2026-11-29-vitrina-fase-1-design.md`; este prototipo queda en `/laboratorio/vitrina` con sus datos inventados.

## Qué es y qué no

Un **prototipo visual** de la gamificación para jugadores: carta estilo FIFA/2K con OVR y rareza, vitrina con fondo y stickers que se arrastran, racha ON FIRE, misión colectiva, checklist del día y tienda del vestuario con apertura de sobre. Vive en `web/` como pantalla de ejemplo, **con datos inventados y sin base de datos**.

No entra en esta etapa: migraciones, `repositorio.js`, OVR calculado con datos reales, puntos o stickers guardados, canjes reales con el profe. El PRD (§5) hoy dice «cromos de jugadores: por ahora no» y define al jugador como cuenta de sólo lectura: **conectar esto a datos reales pide primero cambiar el PRD** y una spec aparte (economía de puntos, antitrampa y RLS para datos de menores).

## Dónde y cómo se llega

- Ruta `/laboratorio/vitrina`, sumada a `EJEMPLOS` de `web/src/laboratorio.tsx` (datos inventados, fuera del menú; la prueba de rutas lo controla).
- Carpeta `web/src/vitrina/`. Claro/oscuro: el interruptor de tema que ya tiene el menú (no se hace otro).

## Piezas

| Archivo | Qué hace |
|---|---|
| `VitrinaDelJugador.tsx` | La pantalla: pestañas **Inicio / Racha** y **Mi espacio & tienda** (con `pestanas.tsx`). Tiene el estado (puntos, inventario, stickers pegados, fondo elegido). Inicio = banner de racha + misión colectiva (barra de `barras.tsx`, «85 % de asistencia del plantel este mes → torneo 3x3») + checklist del día (rutina en casa y jugada a repasar, que suman puntos). Sin tabla de posiciones. |
| `BannerDeRacha.tsx` | Entrenamientos seguidos; desde 3, modo ON FIRE (reusa `Fueguito` de `interacciones/ManoCaliente.tsx`); badge de escudo si hay uno equipado. |
| `CartaDeJugador.tsx` | OVR, posición, avatar (iniciales; sin fotos, PRD §5), nombre, arquetipo y grilla `CON TEC TIR TAC FIS ACT`. Acabado según rareza; leve inclinación 3D al mover el puntero. Expone sus zonas protegidas. |
| `LienzoDeStickers.tsx` | Fondo + carta + capa de stickers arrastrables. |
| `TiendaDelVestuario.tsx` | Sobre, Escudo de racha, Ficha x2 (48 h) y comodines (DJ del vestuario, Duelo al profe, Zafar de prenda). |
| `AperturaDeSobre.tsx` | Modal (`Dialog` de `radix-ui`): sacudida → rasgado → volteo → premio con brillo de su rareza. |
| `catalogo.ts` / `datosDePrueba.ts` | Stickers, fondos y el jugador de prueba. |

**Lógica pura (con test Vitest cada una):**
- `rareza.ts` — OVR → `bronce` 60–69, `plata` 70–77, `oro` 78–84, `club` 85–90, `leyenda` 91–99.
- `ovr.ts` — promedio redondeado de los atributos conocidos, acotado a 60–99. Un atributo `null` se muestra «—», nunca 0; con menos de 4 conocidos el OVR es `null` («sin medir»).
- `racha.ts` — `normal` / `en-fuego` (≥ 3) / con escudo.
- `puntos.ts` — sumar con **tope diario** para lo autogestionado (TEC, TAC, ACT), con la ficha x2 activa cada punto vale doble y el tope del día también, y comprar falla si no alcanza.
- `sobre.ts` — sortea rareza (común/raro/épico) y premio con un `rng` inyectable.
- `colision.ts` — choque de rectángulos en % del lienzo, acotar al lienzo, y volver a la última posición válida.

## Estilo

Sólo carta, fondo, stickers, sobre y fueguito son «videojuego»: metálicos con degradados por rareza, holográfico tornasolado para leyenda, edición club con `--club` y negro. Todo lo demás (pestañas, tienda, checklist, barras) sigue `DESIGN.md`: tokens, Barlow/Inter/Plex Mono, `tabular-nums`. Nada de rojo fijo: el color es `--club`. Fondos con degradados CSS (parquet con `repeating-linear-gradient`, cancha nocturna, estadio, vestuario).

**Sin ilustraciones a mano.** Cada sticker es `{ id, nombre, rareza, imageUrl?, icono }`: con `imageUrl` va la imagen con contorno blanco troquelado (`drop-shadow` apilado); sin ella, un ícono de `lucide-react` en una insignia blanca troquelada. Así se enchufan PNG/WebP reales cambiando el catálogo.

**Movimiento:** `motion` (ya instalado) y `transform`/`opacity`. Sin loops: el fueguito flamea tres veces y queda encendido. Con `prefers-reduced-motion`: sin inclinación ni sacudida, el sobre muestra el premio directo.

## Arrastrar stickers

- Pointer events propios con captura (dedo y mouse iguales, `touch-action: none`); la posición se guarda en **% del lienzo**, así funciona en cualquier ancho.
- **Zonas protegidas:** el avatar y el bloque de OVR + 6 stats. Mientras se arrastra se marcan con una franja tenue; si se suelta encima, el sticker vuelve con rebote a su última posición válida. El borde de la carta y todo el fondo sí aceptan stickers.
- El sticker elegido muestra girar −15°/+15° y quitar; se mueve también con las flechas del teclado (con la misma validación).
- Del inventario al lienzo: tocar un sticker del inventario lo pega en un lugar libre.

## Estado

Todo en memoria de React: ni `localStorage` ni red. Recargar vuelve al inicio, y el prototipo no deja datos guardados.

## Pruebas y verificación

- Vitest: los seis módulos puros, más un render de la vitrina (pestañas, comprar sin puntos suficientes avisa, soltar sobre zona protegida no cambia la posición) y la ruta en `EJEMPLOS`.
- `npm --prefix web test`, `npm --prefix web run check`, `npm --prefix web run build` y `npm run test:q`.
- En el navegador integrado: arrastrar, zona protegida, abrir un sobre, ON FIRE, claro y oscuro, ancho de celular.
