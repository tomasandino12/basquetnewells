// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { NOMBRE_DE_RAREZA, rarezaDeOvr } from './rareza';

describe('rarezaDeOvr', () => {
  it('cada borde cae en su rareza (69/70, 77/78, 84/85, 90/91)', () => {
    expect(rarezaDeOvr(60)).toBe('bronce');
    expect(rarezaDeOvr(69)).toBe('bronce');
    expect(rarezaDeOvr(70)).toBe('plata');
    expect(rarezaDeOvr(77)).toBe('plata');
    expect(rarezaDeOvr(78)).toBe('oro');
    expect(rarezaDeOvr(84)).toBe('oro');
    expect(rarezaDeOvr(85)).toBe('club');
    expect(rarezaDeOvr(90)).toBe('club');
    expect(rarezaDeOvr(91)).toBe('leyenda');
    expect(rarezaDeOvr(99)).toBe('leyenda');
  });

  it('todas las rarezas tienen nombre', () => {
    expect(NOMBRE_DE_RAREZA).toEqual({
      bronce: 'Bronce',
      plata: 'Plata',
      oro: 'Oro',
      club: 'Edición Club',
      leyenda: 'Leyenda',
    });
  });
});
