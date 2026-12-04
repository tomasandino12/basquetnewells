// El confetti del sobre (y, más adelante, de la ruleta). `canvas-confetti` se baja recién la primera vez que hace falta
// (import dinámico): nunca viaja en la entrada ni en el trozo de la Vitrina. Dibuja en un worker (`useWorker`), así el
// hilo de la pantalla queda libre para el conteo del OVR; por eso el CSP de /app permite `worker-src blob:`.
import type { CreateTypes } from 'canvas-confetti';

// Un canvas que ya se pasó al worker no se puede volver a pasar (`transferControlToOffscreen` va una sola vez):
// se guarda su instancia y se reusa mientras el canvas exista.
const instancias = new WeakMap<HTMLCanvasElement, CreateTypes>();

async function instanciaPara(canvas: HTMLCanvasElement): Promise<CreateTypes> {
  const guardada = instancias.get(canvas);
  if (guardada) return guardada;
  const { default: confetti } = await import('canvas-confetti');
  // `disableForReducedMotion` es la red de abajo: quien llama ya no lo dispara con movimiento reducido.
  const instancia = confetti.create(canvas, { useWorker: true, resize: true, disableForReducedMotion: true });
  instancias.set(canvas, instancia);
  return instancia;
}

/** Dos ráfagas desde abajo, una de cada lado, con los colores que se le pasan. Si la librería no carga, no pasa nada. */
export async function lanzarConfeti(canvas: HTMLCanvasElement, colores: string[]): Promise<void> {
  try {
    const disparar = await instanciaPara(canvas);
    const base = { particleCount: 70, spread: 62, startVelocity: 48, ticks: 180, colors: colores, scalar: 0.9 };
    void disparar({ ...base, angle: 62, origin: { x: 0.1, y: 1 } });
    void disparar({ ...base, angle: 118, origin: { x: 0.9, y: 1 } });
  } catch {
    // Es festejo, no dato: sin confetti la carta nueva se ve igual.
  }
}

/** Corta lo que esté cayendo (al cerrar el sobre). */
export function frenarConfeti(canvas: HTMLCanvasElement | null): void {
  if (canvas) instancias.get(canvas)?.reset();
}
