// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { acotar, primerLugarLibre, seChocan, soltar, type Rect } from './colision';

const r = (x: number, y: number, ancho: number, alto: number): Rect => ({ x, y, ancho, alto });

describe('seChocan', () => {
  it('superponerse es choque', () => {
    expect(seChocan(r(0, 0, 10, 10), r(5, 5, 10, 10))).toBe(true);
    expect(seChocan(r(0, 0, 10, 10), r(2, 2, 3, 3))).toBe(true);
  });

  it('tocarse en el borde no es choque', () => {
    expect(seChocan(r(0, 0, 10, 10), r(10, 0, 10, 10))).toBe(false);
    expect(seChocan(r(0, 0, 10, 10), r(0, 10, 10, 10))).toBe(false);
  });

  it('separados no chocan', () => {
    expect(seChocan(r(0, 0, 10, 10), r(30, 30, 10, 10))).toBe(false);
  });
});

describe('acotar', () => {
  it('deja como está lo que ya entra', () => {
    expect(acotar(r(10, 20, 14, 14))).toEqual(r(10, 20, 14, 14));
  });

  it('mete en 0–100 lo que se sale por cualquier lado', () => {
    expect(acotar(r(-5, -8, 14, 14))).toEqual(r(0, 0, 14, 14));
    expect(acotar(r(95, 99, 14, 14))).toEqual(r(86, 86, 14, 14));
  });
});

describe('soltar', () => {
  const anterior = r(5, 5, 14, 14);
  const zona = r(40, 40, 30, 30);

  it('en un lugar libre se queda donde se soltó', () => {
    expect(soltar(r(80, 10, 14, 14), anterior, [zona])).toEqual(r(80, 10, 14, 14));
  });

  it('encima de una zona vuelve a la anterior', () => {
    expect(soltar(r(45, 45, 14, 14), anterior, [zona])).toBe(anterior);
  });

  it('pegado al borde de una zona se acepta', () => {
    expect(soltar(r(26, 40, 14, 14), anterior, [zona])).toEqual(r(26, 40, 14, 14));
  });

  it('fuera del lienzo se acota', () => {
    expect(soltar(r(120, -10, 14, 14), anterior, [zona])).toEqual(r(86, 0, 14, 14));
  });

  it('acota antes de chequear: lo que se sale y cae sobre una zona vuelve', () => {
    const abajo = r(0, 80, 100, 20);
    expect(soltar(r(50, 95, 14, 14), anterior, [abajo])).toBe(anterior);
  });
});

describe('primerLugarLibre', () => {
  it('arranca arriba a la izquierda y salta lo ocupado', () => {
    expect(primerLugarLibre(14, 14, [])).toEqual(r(0, 0, 14, 14));
    // Tocarse en el borde no es choque: el siguiente lugar queda pegado al ocupado.
    expect(primerLugarLibre(14, 14, [r(0, 0, 14, 14)])).toEqual(r(14, 0, 14, 14));
  });

  it('da null si no queda ningún lugar', () => {
    expect(primerLugarLibre(14, 14, [r(0, 0, 100, 100)])).toBeNull();
  });
});
