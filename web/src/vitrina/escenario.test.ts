// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { SLOTS_DEL_ESCENARIO as IDS_DE_SLOTS } from '@datos/coleccion.js';
import { seChocan } from './colision';
import { SLOTS_DEL_ESCENARIO } from './escenario';
import { CARTA_EN_LIENZO, ZONAS_PROTEGIDAS } from './lienzo';

describe('SLOTS_DEL_ESCENARIO', () => {
  it('los slots no tocan CARTA_EN_LIENZO ni ZONAS_PROTEGIDAS', () => {
    for (const { id, rect } of SLOTS_DEL_ESCENARIO) {
      expect(seChocan(rect, CARTA_EN_LIENZO), id).toBe(false);
      for (const zona of ZONAS_PROTEGIDAS) expect(seChocan(rect, zona), id).toBe(false);
    }
  });

  it('quedan dentro del lienzo y no se pisan entre ellos', () => {
    for (const { id, rect } of SLOTS_DEL_ESCENARIO) {
      expect(rect.x >= 0 && rect.y >= 0 && rect.x + rect.ancho <= 100 && rect.y + rect.alto <= 100, id).toBe(true);
    }
    for (const [i, a] of SLOTS_DEL_ESCENARIO.entries()) {
      for (const b of SLOTS_DEL_ESCENARIO.slice(i + 1)) expect(seChocan(a.rect, b.rect), `${a.id} y ${b.id}`).toBe(false);
    }
  });

  it('van en el orden de coleccion.js (el de la base)', () => {
    expect(SLOTS_DEL_ESCENARIO.map((s) => s.id)).toEqual([...IDS_DE_SLOTS]);
  });
});
