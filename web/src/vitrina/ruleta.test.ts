import { describe, expect, it } from 'vitest';
import { GAJOS_V2 } from '@datos/economia.js';
import { GAJOS, TOTAL_DE_GAJOS, anguloFinal, centroDelGajo, etiquetaDeGajo, textoDeFaltan, textoDePremio, textoDeRenovacion } from './ruleta';

const TOTAL = TOTAL_DE_GAJOS;
const PASO = 360 / TOTAL;

// Qué gajo queda bajo la aguja (arriba, en 0°) con la rueda girada `angulo` grados en sentido horario.
const gajoBajoLaAguja = (angulo: number) => {
  const enLaRueda = (((-angulo) % 360) + 360) % 360;
  return { gajo: Math.floor(enLaRueda / PASO), dentro: (enLaRueda % PASO) / PASO };
};

describe('ruleta', () => {
  it('los gajos son los de la base (GAJOS_V2), en orden', () => {
    // El contrato con la migración lo vigila tests/contratoEconomia.test.js; acá, que la rueda dibuje esos mismos.
    expect(GAJOS).toBe(GAJOS_V2);
    expect(TOTAL).toBe(8);
    expect(GAJOS.map(etiquetaDeGajo)).toEqual([
      'Suerte Épica x2', '+10 pts', 'Sobre Bronce', 'Protector de racha', 'Puntos x2', '+15 pts', 'Sobre Plata', 'Ítem de la Tienda',
    ]);
  });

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

  it('cada premio se dice claro', () => {
    expect(textoDePremio({ tipo: 'buff', id: 'suerte_epica_x2' })).toBe('Suerte Épica x2 en tus próximos 2 sobres');
    expect(textoDePremio({ tipo: 'buff', id: 'puntos_x2' })).toBe('Puntos x2 por 7 días');
    expect(textoDePremio({ tipo: 'puntos', id: '15' })).toBe('+15 pts');
    // Un giro viejo (0077) guardó null: era de +5.
    expect(textoDePremio({ tipo: 'puntos', id: null })).toBe('+5 pts');
    expect(textoDePremio({ tipo: 'protector', id: null })).toBe('Protector de racha guardado');
    expect(textoDePremio({ tipo: 'sobre', id: 'plata' })).toBe('Sobre Plata: abrilo');
    expect(textoDePremio({ tipo: 'sticker', id: 'corona' })).toBe('Sticker «Corona MVP»');
  });

  it('faltan y renovación', () => {
    expect(textoDeFaltan(1, 3)).toBe('Te faltan 2 entrenamientos');
    expect(textoDeFaltan(2, 3)).toBe('Te falta 1 entrenamiento');
    expect(textoDeFaltan(4, 3)).toBe('');
    expect(textoDeRenovacion('2026-11-30')).toBe('Se renueva el lunes 07/12');
  });
});
