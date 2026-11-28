import { useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { animate, motion, useMotionValue, useReducedMotion } from 'motion/react';
import { RotateCcw, RotateCw, Trash2 } from 'lucide-react';
import { Boton } from '../components/ui/button';
import { cn } from '../lib/cn';
import { CartaDeJugador } from './CartaDeJugador';
import { stickerPorId, type Fondo } from './catalogo';
import { acotar, soltar, type Rect } from './colision';
import type { JugadorDeCarta } from './datosDePrueba';
import { ImagenDeSticker } from './ImagenDeSticker';
import { CARTA_EN_LIENZO, PROPORCION_DEL_LIENZO, TAMANIO_DE_STICKER, ZONAS_PROTEGIDAS } from './lienzo';

/** Un sticker puesto en el lienzo. `x` e `y` son la esquina de arriba a la izquierda, en % del lienzo. */
export type StickerPegado = { uid: string; stickerId: string; x: number; y: number; giro: number };

// Cuánto se mueve una flecha del teclado, en % del lienzo.
const PASO_DE_FLECHA = 2;
const PASO_DE_GIRO = 15;
const TOPE_DE_GIRO = 30;

// El sticker es cuadrado en píxeles: su alto en % del lienzo sale de su ancho y de la proporción del lienzo.
export const rectDeSticker =(p: Pick<StickerPegado, 'x' | 'y'>): Rect => ({
  x: p.x,
  y: p.y,
  ancho: TAMANIO_DE_STICKER,
  alto: TAMANIO_DE_STICKER * PROPORCION_DEL_LIENZO,
});

// Dos decimales bastan (un píxel en un lienzo de 1000 px es 0,1 %) y evitan restos de coma flotante.
const redondear = (n: number) => Math.round(n * 100) / 100;

const FLECHAS: Record<string, [number, number]> = {
  ArrowLeft: [-PASO_DE_FLECHA, 0],
  ArrowRight: [PASO_DE_FLECHA, 0],
  ArrowUp: [0, -PASO_DE_FLECHA],
  ArrowDown: [0, PASO_DE_FLECHA],
};

/**
 * El fondo, la carta y los stickers que se arrastran encima. Todo en % del lienzo: la carta, las zonas
 * protegidas y los stickers comparten las medidas de lienzo.ts, así funciona igual a cualquier ancho.
 * No guarda los stickers: los recibe y avisa con `alCambiar` (la pantalla es la dueña del estado).
 */
export function LienzoDeStickers({
  fondo,
  pegados,
  alCambiar,
  jugador,
}: {
  fondo: Fondo;
  pegados: StickerPegado[];
  alCambiar: (pegados: StickerPegado[]) => void;
  jugador: JugadorDeCarta;
}) {
  const lienzo = useRef<HTMLDivElement>(null);
  const [elegido, setElegido] = useState<string | null>(null);
  const [arrastrando, setArrastrando] = useState(false);

  const elegidoActual = pegados.find((p) => p.uid === elegido) ?? null;
  const stickerElegido = elegidoActual ? stickerPorId(elegidoActual.stickerId) : undefined;

  /**
   * Intenta llevar el sticker a (x, y) respetando el lienzo y las zonas protegidas. Devuelve false si
   * cayó sobre una zona (se queda donde estaba) para que quien arrastra pueda rebotar.
   */
  function mover(uid: string, x: number, y: number): boolean {
    const actual = pegados.find((p) => p.uid === uid);
    if (!actual) return false;
    const anterior = rectDeSticker(actual);
    const final = soltar({ ...anterior, x, y }, anterior, ZONAS_PROTEGIDAS);
    if (final === anterior) return false;
    if (final.x !== actual.x || final.y !== actual.y) {
      alCambiar(pegados.map((p) => (p.uid === uid ? { ...p, x: final.x, y: final.y } : p)));
    }
    return true;
  }

  function girar(grados: number) {
    if (!elegidoActual) return;
    const giro = Math.min(Math.max(elegidoActual.giro + grados, -TOPE_DE_GIRO), TOPE_DE_GIRO);
    alCambiar(pegados.map((p) => (p.uid === elegidoActual.uid ? { ...p, giro } : p)));
  }

  function quitar() {
    if (!elegidoActual) return;
    alCambiar(pegados.filter((p) => p.uid !== elegidoActual.uid));
    setElegido(null);
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        ref={lienzo}
        className={cn('relative w-full overflow-hidden rounded-[0.6875rem] border border-linea', fondo.clase)}
        style={{ aspectRatio: PROPORCION_DEL_LIENZO }}
        // Tocar el fondo o la carta suelta la selección; tocar un sticker la mantiene (lo maneja él).
        onPointerDown={(e) => {
          if (!(e.target as HTMLElement).closest('[data-sticker]')) setElegido(null);
        }}
      >
        <div
          className="absolute"
          style={{ left: `${CARTA_EN_LIENZO.x}%`, top: `${CARTA_EN_LIENZO.y}%`, width: `${CARTA_EN_LIENZO.ancho}%`, height: `${CARTA_EN_LIENZO.alto}%` }}
        >
          <CartaDeJugador jugador={jugador} className="h-full" />
        </div>

        {/* Una franja tenue sobre lo que no admite stickers, sólo mientras se arrastra. */}
        {arrastrando &&
          ZONAS_PROTEGIDAS.map((z, i) => (
            <div
              key={i}
              aria-hidden
              data-zona-protegida
              className="pointer-events-none absolute rounded-md border-2 border-dashed border-white/80 bg-white/20"
              style={{ left: `${z.x}%`, top: `${z.y}%`, width: `${z.ancho}%`, height: `${z.alto}%` }}
            />
          ))}

        {pegados.map((p) => {
          const sticker = stickerPorId(p.stickerId);
          if (!sticker) return null;
          return (
            <StickerEnLienzo
              key={p.uid}
              pegado={p}
              nombre={sticker.nombre}
              imagen={<ImagenDeSticker sticker={sticker} />}
              elegido={p.uid === elegido}
              lienzo={lienzo}
              alElegir={() => setElegido(p.uid)}
              alEmpezar={() => setArrastrando(true)}
              alTerminar={() => setArrastrando(false)}
              mover={(x, y) => mover(p.uid, x, y)}
            />
          );
        })}
      </div>

      {elegidoActual && (
        <div role="group" aria-label={`Sticker elegido: ${stickerElegido?.nombre ?? ''}`} className="flex flex-wrap items-center gap-2">
          <Boton variante="contorno" tamano="chico" aria-label="Girar a la izquierda" disabled={elegidoActual.giro <= -TOPE_DE_GIRO} onClick={() => girar(-PASO_DE_GIRO)}>
            <RotateCcw aria-hidden className="size-5" />
            <span aria-hidden>−15°</span>
          </Boton>
          <Boton variante="contorno" tamano="chico" aria-label="Girar a la derecha" disabled={elegidoActual.giro >= TOPE_DE_GIRO} onClick={() => girar(PASO_DE_GIRO)}>
            <RotateCw aria-hidden className="size-5" />
            <span aria-hidden>+15°</span>
          </Boton>
          <Boton variante="contorno" tamano="chico" aria-label="Quitar" onClick={quitar}>
            <Trash2 aria-hidden className="size-5" />
            <span aria-hidden>Quitar</span>
          </Boton>
        </div>
      )}
    </div>
  );
}

type PropsDeSticker = {
  pegado: StickerPegado;
  nombre: string;
  imagen: React.ReactNode;
  elegido: boolean;
  lienzo: RefObject<HTMLDivElement | null>;
  alElegir: () => void;
  alEmpezar: () => void;
  alTerminar: () => void;
  mover: (x: number, y: number) => boolean;
};

function StickerEnLienzo({ pegado, nombre, imagen, elegido, lienzo, alElegir, alEmpezar, alTerminar, mover }: PropsDeSticker) {
  const reducido = useReducedMotion();
  // Mientras se arrastra, el sticker se desplaza en píxeles con `transform` (sin tocar left/top, que sólo
  // cambian al soltar); así el gesto no obliga a recalcular el layout en cada movimiento.
  const dx = useMotionValue(0);
  const dy = useMotionValue(0);
  const gesto = useRef<{ id: number; px: number; py: number; destino: { x: number; y: number } } | null>(null);
  const rect = rectDeSticker(pegado);

  function volver() {
    if (reducido) {
      dx.set(0);
      dy.set(0);
      return;
    }
    // Un rebote corto: avisa que ahí no se puede sin enojar.
    const resorte = { type: 'spring', stiffness: 520, damping: 14 } as const;
    animate(dx, 0, resorte);
    animate(dy, 0, resorte);
  }

  function alBajar(e: PointerEvent<HTMLButtonElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    alElegir();
    gesto.current = { id: e.pointerId, px: e.clientX, py: e.clientY, destino: { x: pegado.x, y: pegado.y } };
    try {
      // Con la captura, el sticker sigue al dedo aunque salga del lienzo.
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Sin captura el arrastre igual anda mientras el puntero esté encima.
    }
    alEmpezar();
  }

  function alMover(e: PointerEvent<HTMLButtonElement>) {
    const g = gesto.current;
    const caja = lienzo.current?.getBoundingClientRect();
    if (!g || e.pointerId !== g.id || !caja || caja.width === 0 || caja.height === 0) return;
    const nuevo = acotar({
      ...rect,
      x: pegado.x + ((e.clientX - g.px) / caja.width) * 100,
      y: pegado.y + ((e.clientY - g.py) / caja.height) * 100,
    });
    g.destino = { x: redondear(nuevo.x), y: redondear(nuevo.y) };
    dx.set(((nuevo.x - pegado.x) / 100) * caja.width);
    dy.set(((nuevo.y - pegado.y) / 100) * caja.height);
  }

  function alSoltar(e: PointerEvent<HTMLButtonElement>, cancelado: boolean) {
    const g = gesto.current;
    if (!g || e.pointerId !== g.id) return;
    gesto.current = null;
    alTerminar();
    const { x, y } = g.destino;
    if (cancelado || (x === pegado.x && y === pegado.y)) {
      volver();
      return;
    }
    // Si se acepta, left/top pasan a la posición nueva y el desplazamiento vuelve a 0 en el mismo cuadro.
    if (mover(x, y)) {
      dx.set(0);
      dy.set(0);
    } else {
      volver();
    }
  }

  function alTeclear(e: KeyboardEvent<HTMLButtonElement>) {
    const paso = FLECHAS[e.key];
    if (!paso) return;
    e.preventDefault();
    mover(pegado.x + paso[0], pegado.y + paso[1]);
  }

  return (
    <motion.button
      type="button"
      data-sticker
      aria-label={nombre}
      aria-pressed={elegido}
      className={cn(
        'absolute cursor-grab touch-none rounded-full outline-offset-2 select-none active:cursor-grabbing',
        elegido ? 'z-10 outline-2 outline-lima' : 'focus-visible:outline-2 focus-visible:outline-lima',
      )}
      style={{ left: `${pegado.x}%`, top: `${pegado.y}%`, width: `${rect.ancho}%`, height: `${rect.alto}%`, x: dx, y: dy, rotate: pegado.giro }}
      onPointerDown={alBajar}
      onPointerMove={alMover}
      onPointerUp={(e) => alSoltar(e, false)}
      onPointerCancel={(e) => alSoltar(e, true)}
      onFocus={alElegir}
      onKeyDown={alTeclear}
    >
      {imagen}
    </motion.button>
  );
}
