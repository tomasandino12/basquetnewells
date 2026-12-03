import { SLOTS_DEL_ESCENARIO as IDS_DE_SLOTS } from '@datos/coleccion.js';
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

/** El slot del dorso de la carta: no tiene lugar en el lienzo (lo ubica `DorsoDeCarta`), sólo nombre. */
export const NOMBRE_DEL_SLOT_DE_CARTA = 'Dorso de la carta';
