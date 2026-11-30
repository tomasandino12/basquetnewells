// El encuadre de la foto de la carta: qué parte de la foto entra en la ventana de la carta. Lógica pura (sin canvas),
// así lo que se ve al arrastrar y lo que se sube son la misma cuenta.
import { CARTA_EN_LIENZO, FOTO_EN_CARTA } from './lienzo';

/** ancho / alto de la ventana de la foto en la carta (la zona de `lienzo.ts`, en puntos de la carta). */
export const ASPECTO_DE_LA_FOTO = (FOTO_EN_CARTA.ancho * CARTA_EN_LIENZO.ancho) / (FOTO_EN_CARTA.alto * CARTA_EN_LIENZO.alto);

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 3;
/** Cuánto de lo que sobra hacia abajo se deja arriba al empezar: la cabeza cerca del borde de arriba, como en `.vt-foto`. */
const SOBRA_ARRIBA = 0.12;

export interface Medidas {
  ancho: number;
  alto: number;
}

/** `zoom` de 1 (la foto llena la ventana) a 3; `cx`, `cy`: el centro de la ventana, en puntos de la foto. */
export interface Encuadre {
  zoom: number;
  cx: number;
  cy: number;
}

export interface Ventana {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

const entre = (v: number, min: number, max: number) => Math.min(Math.max(v, min), Math.max(min, max));

/** La ventana, en puntos de la foto, para un encuadre: del tamaño que da el zoom y sin salirse nunca de la foto. */
export function ventanaDe(foto: Medidas, aspecto: number, e: Encuadre): Ventana {
  const llenaElAncho = foto.ancho / foto.alto <= aspecto;
  const baseAncho = llenaElAncho ? foto.ancho : foto.alto * aspecto;
  const baseAlto = llenaElAncho ? foto.ancho / aspecto : foto.alto;
  const zoom = entre(e.zoom, ZOOM_MIN, ZOOM_MAX);
  const ancho = baseAncho / zoom;
  const alto = baseAlto / zoom;
  return {
    x: entre(e.cx - ancho / 2, 0, foto.ancho - ancho),
    y: entre(e.cy - alto / 2, 0, foto.alto - alto),
    ancho,
    alto,
  };
}

/** El mismo encuadre pero ya dentro de la foto (el centro de la ventana de verdad y el zoom en su rango). */
export function normalizar(foto: Medidas, aspecto: number, e: Encuadre): Encuadre {
  const v = ventanaDe(foto, aspecto, e);
  return { zoom: entre(e.zoom, ZOOM_MIN, ZOOM_MAX), cx: v.x + v.ancho / 2, cy: v.y + v.alto / 2 };
}

/** Arranca sin zoom, centrada de lado a lado y con la ventana pegada arriba (cabeza y hombros). */
export function encuadreInicial(foto: Medidas, aspecto: number): Encuadre {
  const v = ventanaDe(foto, aspecto, { zoom: 1, cx: foto.ancho / 2, cy: 0 });
  const sobra = foto.alto - v.alto;
  return normalizar(foto, aspecto, { zoom: 1, cx: foto.ancho / 2, cy: sobra * SOBRA_ARRIBA + v.alto / 2 });
}

/** Cambia el zoom dejando el centro donde estaba (y adentro de la foto). */
export function conZoom(foto: Medidas, aspecto: number, e: Encuadre, zoom: number): Encuadre {
  return normalizar(foto, aspecto, { ...e, zoom });
}

/**
 * Mueve la foto como el dedo: `dx` y `dy` son lo que se corrió el dedo, en fracciones de la ventana (0,1 = una
 * décima de su ancho o de su alto). La ventana se corre al revés, porque lo que se mueve es la foto debajo.
 */
export function arrastrar(foto: Medidas, aspecto: number, e: Encuadre, dx: number, dy: number): Encuadre {
  const v = ventanaDe(foto, aspecto, e);
  return normalizar(foto, aspecto, { zoom: e.zoom, cx: v.x + v.ancho / 2 - dx * v.ancho, cy: v.y + v.alto / 2 - dy * v.alto });
}
