// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { estadoDeRacha, RACHA_EN_FUEGO } from './racha';

describe('estadoDeRacha', () => {
  it('2 no está en fuego, 3 sí', () => {
    expect(RACHA_EN_FUEGO).toBe(3);
    expect(estadoDeRacha(2, false)).toEqual({ seguidos: 2, enFuego: false, protegida: false });
    expect(estadoDeRacha(3, false)).toEqual({ seguidos: 3, enFuego: true, protegida: false });
  });

  it('el escudo protege sin prender el fuego', () => {
    expect(estadoDeRacha(1, true)).toEqual({ seguidos: 1, enFuego: false, protegida: true });
  });

  it('con escudo y 3 seguidos, además de protegida está en fuego', () => {
    expect(estadoDeRacha(5, true)).toEqual({ seguidos: 5, enFuego: true, protegida: true });
  });
});
