# Pulido de la Vitrina: evolución de la carta, foto sobre fondos y auditoría de stickers

Pedido de Tomás del 06/12/2026. Todo vive en `web/` (React). Paleta: la actual (oscuro `#121212`, crema, rojo del club `--club`, verde lima de las acciones principales: el `Boton` por defecto). **No se borra ningún sticker ni se toca el catálogo**: la auditoría sólo lee.

## 1. Evolución de la carta (reemplaza `CelebracionDeSubida`)
Escena a pantalla completa (`fixed inset-0 z-50 overflow-hidden`, `role="dialog" aria-modal`, Escape cierra, foco en el botón al terminar, `body` sin scroll mientras está abierta y restaurado al cerrar). Fondo `bg-black/90 backdrop-blur-md` y un halo radial detrás de la carta que pasa del color de la calidad anterior al de la nueva.

Usa la **`CartaDeJugador` real** (mismo jugador, foto, fondo equipado) con `perspective: 1200px`. Coreografía de ~3,5 s con `motion`:
1. **Acercamiento** (0–0,6 s): carta con calidad y OVR anteriores, `scale` 0,85 → 1,18.
2. **Impulso** (0,6–1,8 s): vibración leve y glow que crece; gira con aceleración sobre Y (720° o 1080°).
3. **Punto ciego**: cuando la carta queda de canto (90° antes de frenar) se cambian las props a la calidad y OVR nuevos; al frenar de frente (0°) flash radial + confetti con los colores del rango nuevo (`confeti.ts`, colores de `CONFETI`).
4. **Felicitación** (1,8 s+): arriba «¡NUEVO ESCALÓN ALCANZADO!» y el escalón en grande (`ORO I`, `ROJINEGRO`…); abajo el OVR que cuenta con su `+n`, un mensaje motivador según el escalón alcanzado que nombra el próximo objetivo (`proximoEscalon`) y el botón «SEGUIR ENTRENANDO».

Con `prefers-reduced-motion`: sin giro ni confetti, la carta nueva de entrada y el texto final. El lector de pantalla oye una sola vez el resultado.

Los botones de prueba de Tu Carrera (cuenta de prueba) abren esta escena desde el último OVR del escalón anterior al primero del elegido (ej. Oro III 79 → Rojinegro 80). Bronce no lleva botón: es el piso (40) y no tiene escalón anterior.

## 2. Foto del jugador sobre fondos llamativos
- Máscara de `.vt-foto`: opaca `#000 0%, #000 84%` y recién `transparent 98%`.
- Capas dentro del escudo: fondo (1) con viñeta radial oscura suave (25–30 %) detrás de cabeza/torso; foto (2) con `drop-shadow(0 6px 14px rgba(0,0,0,.85))`; acabados/holo con opacidad acotada en la zona del rostro para no lavar los negros; banda del nombre, cinta y placa de stats (3) tapando limpio el borde inferior de la foto.
- Categoría bajo el OVR: formato compacto sin puntos suspensivos («Sub-21 Masculino» → «U21 MASC», «Sub-17 Femenino» → «U17 FEM»); lo que no siga ese patrón queda igual, en mayúsculas, y la letra se achica en vez de cortar.

## 3. Auditoría de stickers (sólo desarrollo)
- Script `scripts/stickers/auditar.py` (Pillow + numpy, como `recortar.py`): lee `public/stickers/*.webp` y escribe `web/src/pantallas/dev/auditoriaDeStickers.json` con `archivo`, `ancho`, `alto`, `kb`, `sospechoso` y `motivos` (lado menor < 200 px; borde semitransparente ruidoso: mucha proporción de alfa intermedio en el contorno; halo gris/blanco). No modifica nada.
- Ruta `/dev/audit-stickers`, registrada como `/dev/vitrina` (sólo con `import.meta.env.DEV`: no llega a producción ni a la vista previa de Vercel). Junta el JSON con `catalogo.ts` (id, nombre, categoría, archivo) y avisa de archivos sin catálogo o catálogo sin archivo.
- Grilla única sin paginar; filtros: Todos, Sospechosos, Newell's, NBA Equipos, NBA Jugadores, Básquet, Logros. NBA Jugadores = ids con número de camiseta (`lakers-24`, `nba-bulls-23`…) más `tres-leyendas`, `warriors-festejo`, `jugador-pelota`; el resto de la categoría `nba` es Equipos.
- Fondo de prueba: Fucsia `#FF00FF`, Oscuro `#121212`, Crema `#F4EFE6`; slider de zoom.
- Por sticker: nombre, resolución y tres estados (Queda por defecto, Rehacer HD, Borrar) guardados en `localStorage`. Íconos de `lucide-react`, no emojis (`sinEmojis.test.ts`).
- «Copiar reporte»: copia JSON + Markdown con `para_recuperar` y `para_borrar` (id, nombre, archivo).

## Fuera de alcance
Borrar o regenerar stickers, cambios de base o migraciones, acceso a la auditoría desde la app publicada.
