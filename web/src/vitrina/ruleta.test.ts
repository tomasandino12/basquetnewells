import { describe, expect, it } from 'vitest';
import { GAJOS_DE_LA_RULETA } from '@datos/coleccion.js';
import { anguloFinal, centroDelGajo } from './ruleta';

const TOTAL = GAJOS_DE_LA_RULETA.length;
const PASO = 360 / TOTAL;

// Qué gajo queda bajo la aguja (arriba, en 0°) con la rueda girada `angulo` grados en sentido horario.
const gajoBajoLaAguja = (angulo: number) => {
  const enLaRueda = (((-angulo) % 360) + 360) % 360;
  return { gajo: Math.floor(enLaRueda / PASO), dentro: (enLaRueda % PASO) / PASO };
};

describe('ruleta', () => {
  it('el ángulo cae en el centro de cada gajo', () => {
    for (let gajo = 0; gajo < TOTAL; gajo++) {
      const { gajo: bajo, dentro } = gajoBajoLaAguja(anguloFinal(gajo, TOTAL, 5));
      expect(bajo).toBe(gajo);
      // Justo en la mitad: nunca una frenada al borde.
      expect(dentro).toBeCloseTo(0.5, 9);
    }
    expect(centroDelGajo(0, TOTAL)).toBe(PASO / 2);
  });

  it('siempre da vueltas completas antes', () => {
    for (const vueltas of [1, 3, 5]) {
      for (let gajo = 0; gajo < TOTAL; gajo++) {
        const angulo = anguloFinal(gajo, TOTAL, vueltas);
        expect(angulo).toBeGreaterThanOrEqual(vueltas * 360);
        expect(angulo).toBeLessThan((vueltas + 1) * 360);
      }
    }
    // Sin vueltas es la posición quieta del resultado (movimiento reducido o ya girada).
    expect(anguloFinal(3, TOTAL, 0)).toBeLessThan(360);
  });

  it('rechaza un gajo que no existe', () => {
    expect(() => anguloFinal(TOTAL, TOTAL, 5)).toThrow(RangeError);
    expect(() => anguloFinal(-1, TOTAL, 5)).toThrow(RangeError);
    expect(() => anguloFinal(1.5, TOTAL, 5)).toThrow(RangeError);
  });
});
