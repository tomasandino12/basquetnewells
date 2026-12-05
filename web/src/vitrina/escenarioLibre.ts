import { ESCENARIO_LIBRE } from '@datos/coleccion.js';
import type { StickerEnEscenario } from '../datos/repositorio';
import type { Rect } from './colision';
import { CARTA_EN_LIENZO } from './lienzo';

// El escenario libre: cada sticker es un centro en % del escenario (decimales, sin lugares fijos), con giro, escala y
// capa. Todo puro: la pantalla arrastra y dibuja, esto decide dónde queda. Los topes son los de la base (0078).

const { maxStickers, giroMaximo, escalaMinima, escalaMaxima } = ESCENARIO_LIBRE;

/** El ancho de un sticker a escala 1, en % del ancho del escenario (que es cuadrado: vale igual en alto). */
export const LADO_DE_STICKER = 17;

/** Cuánto de un sticker tiene que asomar detrás de la carta para no darlo por perdido (fracción de su lado). */
export const VISIBLE_MINIMO = 0.35;

export const PASO_DE_GIRO = 15;
export const PASO_DE_ESCALA = 0.1;

/** El giro con que se pega uno nuevo: entre -10° y 10°, para que parezca pegado a mano. */
const GIRO_INICIAL = 10;

// Dos decimales: un píxel en un escenario de 1000 px es 0,1 %, y así no viajan restos de coma flotante a la base.
const redondear = (n: number) => Math.round(n * 100) / 100;
const entre = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);

export const ladoDe = (scale: number) => LADO_DE_STICKER * scale;

/**
 * El corazón de la carta para un sticker de esa escala: si su centro cae acá, quedaría tapado casi entero (asomaría
 * menos de VISIBLE_MINIMO). Es la carta achicada en lo que el sticker puede esconderse detrás.
 */
export function corazonPara(scale: number): Rect {
  const margen = ladoDe(scale) * (0.5 - VISIBLE_MINIMO);
  return {
    x: CARTA_EN_LIENZO.x + margen,
    y: CARTA_EN_LIENZO.y + margen,
    ancho: CARTA_EN_LIENZO.ancho - 2 * margen,
    alto: CARTA_EN_LIENZO.alto - 2 * margen,
  };
}

/** Si el centro cae adentro del corazón (estricto: en el borde ya asoma lo justo). */
export function enElCorazon(x: number, y: number, scale: number): boolean {
  const c = corazonPara(scale);
  return x > c.x && x < c.x + c.ancho && y > c.y && y < c.y + c.alto;
}

/**
 * Dónde queda un centro soltado: dentro del escenario y, si cayó sepultado detrás de la carta, empujado al borde más
 * cercano del corazón. En todo el resto, exactamente donde se soltó.
 */
export function lugarAlSoltar(x: number, y: number, scale: number): { xPct: number; yPct: number } {
  let xPct = entre(x, 0, 100);
  let yPct = entre(y, 0, 100);
  if (enElCorazon(xPct, yPct, scale)) {
    const c = corazonPara(scale);
    const opciones = [
      { d: xPct - c.x, x: c.x, y: yPct },
      { d: c.x + c.ancho - xPct, x: c.x + c.ancho, y: yPct },
      { d: yPct - c.y, x: xPct, y: c.y },
      { d: c.y + c.alto - yPct, x: xPct, y: c.y + c.alto },
    ];
    const mejor = opciones.reduce((a, b) => (b.d < a.d ? b : a));
    xPct = mejor.x;
    yPct = mejor.y;
  }
  return { xPct: redondear(xPct), yPct: redondear(yPct) };
}

/** Las capas de 1 a n, en el orden que ya tenían: así nunca pasan del tope de la base. */
export function normalizarCapas(pegados: readonly StickerEnEscenario[]): StickerEnEscenario[] {
  const orden = [...pegados].sort((a, b) => a.zIndex - b.zIndex);
  return pegados.map((p) => ({ ...p, zIndex: orden.indexOf(p) + 1 }));
}

export const estaLleno = (pegados: readonly StickerEnEscenario[]) => pegados.length >= maxStickers;

// Los lugares que se prueban para uno nuevo: una grilla fina de todo el escenario, sin el corazón de la carta ni los
// bordes (ahí quedaría medio afuera).
const CANDIDATOS: readonly { x: number; y: number }[] = (() => {
  const lista: { x: number; y: number }[] = [];
  const borde = LADO_DE_STICKER * 0.45;
  for (let y = borde; y <= 100 - borde; y += 3) {
    for (let x = borde; x <= 100 - borde; x += 3) if (!enElCorazon(x, y, 1)) lista.push({ x, y });
  }
  return lista;
})();

/**
 * Dónde pegar uno nuevo que se tocó en el cajón: el lugar libre más lejos de los que ya están (con un poco de azar
 * para que dos iguales no caigan siempre en el mismo).
 */
export function lugarLibre(pegados: readonly StickerEnEscenario[], azar: () => number): { xPct: number; yPct: number } {
  let mejor = CANDIDATOS[0];
  let puntaje = -Infinity;
  for (const c of CANDIDATOS) {
    const cerca = pegados.reduce((min, p) => Math.min(min, Math.hypot(p.xPct - c.x, p.yPct - c.y)), 200);
    const valor = cerca + azar() * 4;
    if (valor > puntaje) {
      puntaje = valor;
      mejor = c;
    }
  }
  return { xPct: redondear(mejor.x), yPct: redondear(mejor.y) };
}

type Opciones = { azar?: () => number; nuevoId?: () => string; en?: { x: number; y: number }; holo?: boolean };

const idAlAzar = () => `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/**
 * Pega un sticker del cajón: encima de los otros stickers (siempre detrás de la carta), con un giro chico al azar y
 * en `en` (si se soltó en un lugar) o en el lugar libre más lejos. Con `holo`, la versión holo (la base exige que la
 * tenga). Lleno, devuelve los mismos.
 */
export function agregarSticker(pegados: readonly StickerEnEscenario[], stickerId: string, opciones: Opciones = {}): StickerEnEscenario[] {
  if (estaLleno(pegados)) return [...pegados];
  const { azar = Math.random, nuevoId = idAlAzar, en, holo = false } = opciones;
  const lugar = en ? lugarAlSoltar(en.x, en.y, 1) : lugarLibre(pegados, azar);
  const nuevo: StickerEnEscenario = {
    instanceId: nuevoId(),
    stickerId,
    ...lugar,
    rotation: redondear((azar() * 2 - 1) * GIRO_INICIAL),
    scale: 1,
    zIndex: pegados.length + 1,
    ...(holo ? { variante: 'holo' as const } : {}),
  };
  return normalizarCapas([...pegados, nuevo]);
}

const cambiar = (pegados: readonly StickerEnEscenario[], id: string, f: (p: StickerEnEscenario) => StickerEnEscenario) =>
  pegados.map((p) => (p.instanceId === id ? f(p) : p));

/** Lo suelta en (x, y): ver `lugarAlSoltar`. */
export function moverSticker(pegados: readonly StickerEnEscenario[], id: string, x: number, y: number): StickerEnEscenario[] {
  return cambiar(pegados, id, (p) => ({ ...p, ...lugarAlSoltar(x, y, p.scale) }));
}

/** Lo pasa adelante de los demás stickers (la carta sigue adelante de todos). */
export function alFrente(pegados: readonly StickerEnEscenario[], id: string): StickerEnEscenario[] {
  return normalizarCapas(cambiar(pegados, id, (p) => ({ ...p, zIndex: Number.MAX_SAFE_INTEGER })));
}

export function girarSticker(pegados: readonly StickerEnEscenario[], id: string, grados: number): StickerEnEscenario[] {
  return cambiar(pegados, id, (p) => ({ ...p, rotation: redondear(entre(p.rotation + grados, -giroMaximo, giroMaximo)) }));
}

/** Más grande o más chico; al cambiar de tamaño puede quedar sepultado, así que se vuelve a ubicar. */
export function escalarSticker(pegados: readonly StickerEnEscenario[], id: string, delta: number): StickerEnEscenario[] {
  return cambiar(pegados, id, (p) => {
    const scale = redondear(entre(p.scale + delta, escalaMinima, escalaMaxima));
    return { ...p, scale, ...lugarAlSoltar(p.xPct, p.yPct, scale) };
  });
}

export function quitarSticker(pegados: readonly StickerEnEscenario[], id: string): StickerEnEscenario[] {
  return normalizarCapas(pegados.filter((p) => p.instanceId !== id));
}

/** Si un punto soltado (en % del escenario) cayó afuera: arrastrar un sticker fuera del escenario lo devuelve al cajón. */
export const afueraDelEscenario = (x: number, y: number) => x < -4 || x > 104 || y < -4 || y > 104;
