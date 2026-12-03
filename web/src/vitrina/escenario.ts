import { SLOTS_DEL_ESCENARIO as IDS_DE_SLOTS } from '@datos/coleccion.js';
import type { EscenarioDelJugador } from '../datos/repositorio';
import type { Rect } from './colision';
import { TAMANIO_DE_STICKER } from './lienzo';

// Los 3 slots del escenario «Vitrina», en % del lienzo (que es proporcional: valen igual a 375 px y a 1280 px). Van en
// los márgenes de la carta (que ocupa de 18.5 a 81.5 de ancho), así nunca la pisan. Los ids y su orden son los de
// @datos/coleccion.js, el mismo que el de `escenario.slots` en la base.

export type SlotDelEscenario = { id: string; nombre: string; rect: Rect };

const LADO = TAMANIO_DE_STICKER;

const LUGAR_DE_SLOT: Record<string, Omit<SlotDelEscenario, 'id'>> = {
  'alto-izq': { nombre: 'Arriba a la izquierda', rect: { x: 2.5, y: 8, ancho: LADO, alto: LADO } },
  'alto-der': { nombre: 'Arriba a la derecha', rect: { x: 83.5, y: 8, ancho: LADO, alto: LADO } },
  'bajo-der': { nombre: 'Abajo a la derecha', rect: { x: 83.5, y: 76, ancho: LADO, alto: LADO } },
};

// Un slot sin lugar rompe al cargar, a propósito: se sumó en coleccion.js (y en la base) y no acá.
export const SLOTS_DEL_ESCENARIO: readonly SlotDelEscenario[] = IDS_DE_SLOTS.map((id) => {
  const lugar = LUGAR_DE_SLOT[id];
  if (!lugar) throw new Error(`Falta el lugar del slot "${id}" en escenario.ts`);
  return { id, ...lugar };
});

/** La clave del 4.º slot, el del dorso de la carta (en la base es `escenario.carta`, no va en `slots`). */
export const SLOT_DE_CARTA = 'carta';
export const NOMBRE_DEL_SLOT_DE_CARTA = 'Dorso de la carta';

/**
 * Dónde se suelta el sticker del dorso mientras se edita: la esquina libre de abajo a la izquierda. Fuera de la
 * edición ese sticker se ve en el dorso, no acá; así se arrastra igual que los otros sin tener que dar vuelta la carta.
 */
export const DESTINO_DEL_DORSO: SlotDelEscenario = { id: SLOT_DE_CARTA, nombre: NOMBRE_DEL_SLOT_DE_CARTA, rect: { x: 2.5, y: 76, ancho: LADO, alto: LADO } };

/** Los 4 lugares donde se puede soltar un sticker al personalizar. */
export const DESTINOS: readonly SlotDelEscenario[] = [...SLOTS_DEL_ESCENARIO, DESTINO_DEL_DORSO];

/** El sticker que hay en un slot (los 3 del escenario o el del dorso). */
export function stickerEnSlot(escenario: EscenarioDelJugador, slot: string): string | null {
  if (slot === SLOT_DE_CARTA) return escenario.carta;
  const i = SLOTS_DEL_ESCENARIO.findIndex((s) => s.id === slot);
  return i === -1 ? null : (escenario.slots[i] ?? null);
}

/** El escenario con `id` (o vacío, con null) en ese slot. Sin mutar el que llega. */
export function conSticker(escenario: EscenarioDelJugador, slot: string, id: string | null): EscenarioDelJugador {
  if (slot === SLOT_DE_CARTA) return { ...escenario, carta: id };
  const i = SLOTS_DEL_ESCENARIO.findIndex((s) => s.id === slot);
  if (i === -1) return escenario;
  const slots = [...escenario.slots] as EscenarioDelJugador['slots'];
  slots[i] = id;
  return { ...escenario, slots };
}

/**
 * Lo que pasa al soltar un sticker arrastrado. `desde` es el slot de donde salió (null si salió de la bandeja) y
 * `destino` el slot donde cayó (null si cayó afuera). Soltar sobre un slot lleno intercambia los dos; soltar afuera
 * algo que ya estaba puesto lo saca; soltar afuera algo de la bandeja no hace nada.
 */
export function soltarSticker(escenario: EscenarioDelJugador, id: string, desde: string | null, destino: string | null): EscenarioDelJugador {
  if (destino === desde) return escenario;
  if (destino === null) return desde === null ? escenario : conSticker(escenario, desde, null);
  const habia = stickerEnSlot(escenario, destino);
  const puesto = conSticker(escenario, destino, id);
  return desde === null ? puesto : conSticker(puesto, desde, habia);
}

/** La caja en pantalla (px) de un lugar donde se puede soltar. */
export type CajaDeDestino = { slot: string; left: number; top: number; width: number; height: number };

/**
 * Cuánto se agranda cada caja para aceptar el soltado (en fracción de su lado): con el dedo encima del sticker no se ve
 * el lugar exacto, así que cerca alcanza.
 */
const TOLERANCIA = 0.35;

/** El slot donde cae un punto de la pantalla: el de centro más cercano entre los que lo contienen (agrandados). */
export function destinoEn(x: number, y: number, cajas: readonly CajaDeDestino[]): string | null {
  let mejor: { slot: string; distancia: number } | null = null;
  for (const c of cajas) {
    const mx = c.width * TOLERANCIA;
    const my = c.height * TOLERANCIA;
    if (x < c.left - mx || x > c.left + c.width + mx || y < c.top - my || y > c.top + c.height + my) continue;
    const distancia = Math.hypot(x - (c.left + c.width / 2), y - (c.top + c.height / 2));
    if (!mejor || distancia < mejor.distancia) mejor = { slot: c.slot, distancia };
  }
  return mejor?.slot ?? null;
}
