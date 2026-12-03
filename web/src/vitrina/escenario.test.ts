// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { SLOTS_DEL_ESCENARIO as IDS_DE_SLOTS } from '@datos/coleccion.js';
import type { EscenarioDelJugador } from '../datos/repositorio';
import { seChocan } from './colision';
import { DESTINOS, SLOTS_DEL_ESCENARIO, destinoEn, soltarSticker } from './escenario';
import { CARTA_EN_LIENZO, ZONAS_PROTEGIDAS } from './lienzo';

const vacio = (): EscenarioDelJugador => ({ fondo: null, carta: null, slots: [null, null, null] });

describe('SLOTS_DEL_ESCENARIO', () => {
  it('los slots no tocan CARTA_EN_LIENZO ni ZONAS_PROTEGIDAS', () => {
    // DESTINOS suma el lugar del dorso, que sólo se ve al editar: tampoco puede pisar la carta.
    for (const { id, rect } of DESTINOS) {
      expect(seChocan(rect, CARTA_EN_LIENZO), id).toBe(false);
      for (const zona of ZONAS_PROTEGIDAS) expect(seChocan(rect, zona), id).toBe(false);
    }
  });

  it('quedan dentro del lienzo y no se pisan entre ellos', () => {
    for (const { id, rect } of DESTINOS) {
      expect(rect.x >= 0 && rect.y >= 0 && rect.x + rect.ancho <= 100 && rect.y + rect.alto <= 100, id).toBe(true);
    }
    for (const [i, a] of DESTINOS.entries()) {
      for (const b of DESTINOS.slice(i + 1)) expect(seChocan(a.rect, b.rect), `${a.id} y ${b.id}`).toBe(false);
    }
  });

  it('van en el orden de coleccion.js (el de la base)', () => {
    expect(SLOTS_DEL_ESCENARIO.map((s) => s.id)).toEqual([...IDS_DE_SLOTS]);
  });
});

describe('soltarSticker', () => {
  it('de la bandeja a un slot lo pone, y en el dorso va a carta', () => {
    expect(soltarSticker(vacio(), 'copa', null, 'bajo-der').slots).toEqual([null, null, 'copa']);
    expect(soltarSticker(vacio(), 'copa', null, 'carta').carta).toBe('copa');
  });

  it('sobre un slot lleno intercambia los dos', () => {
    const antes = { ...vacio(), carta: 'triple', slots: ['copa', null, null] as EscenarioDelJugador['slots'] };
    const despues = soltarSticker(antes, 'copa', 'alto-izq', 'carta');
    expect(despues.carta).toBe('copa');
    expect(despues.slots).toEqual(['triple', null, null]);
  });

  it('afuera saca lo que estaba puesto; lo de la bandeja no cambia nada', () => {
    const antes = { ...vacio(), slots: [null, 'copa', null] as EscenarioDelJugador['slots'] };
    expect(soltarSticker(antes, 'copa', 'alto-der', null).slots).toEqual([null, null, null]);
    expect(soltarSticker(antes, 'triple', null, null)).toBe(antes);
  });
});

describe('destinoEn', () => {
  const cajas = [
    { slot: 'a', left: 0, top: 0, width: 40, height: 40 },
    { slot: 'b', left: 100, top: 0, width: 40, height: 40 },
  ];

  it('acepta caer cerca, no sólo justo encima', () => {
    expect(destinoEn(20, 20, cajas)).toBe('a');
    expect(destinoEn(50, 20, cajas)).toBe('a');
    expect(destinoEn(95, 20, cajas)).toBe('b');
  });

  it('lejos de todo es null', () => {
    expect(destinoEn(70, 20, cajas)).toBeNull();
    expect(destinoEn(20, 200, cajas)).toBeNull();
  });
});
