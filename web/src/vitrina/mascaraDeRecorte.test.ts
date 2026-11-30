import { describe, expect, it } from 'vitest';
import { PROPORCION_MINIMA_DE_PERSONA, UMBRAL_ALTO, UMBRAL_BAJO, alfaDeLaMascara, proporcionDePersona, suavizar } from './mascaraDeRecorte';

describe('máscara del recorte', () => {
  it('la curva es 0 hasta 0,3, 1 desde 0,7 y 0,5 justo en el medio', () => {
    expect(UMBRAL_BAJO).toBe(0.3);
    expect(UMBRAL_ALTO).toBe(0.7);
    expect(suavizar(0)).toBe(0);
    expect(suavizar(0.3)).toBe(0);
    expect(suavizar(0.5)).toBeCloseTo(0.5, 6);
    expect(suavizar(0.7)).toBe(1);
    expect(suavizar(1)).toBe(1);
  });

  it('crece sin saltos hacia atrás', () => {
    let anterior = -1;
    for (let x = 0; x <= 1; x += 0.01) {
      const y = suavizar(x);
      expect(y).toBeGreaterThanOrEqual(anterior);
      anterior = y;
    }
  });

  it('la neblina de fondo de 0,1 a 0,2 sobre una persona queda opaca, y el fondo seguro queda transparente', () => {
    const alfa = alfaDeLaMascara([0.1, 0.2, 0.5, 0.9, 1]);
    expect(Array.from(alfa)).toEqual([255, 255, 128, 0, 0]);
  });

  it('proporción de persona: cuenta los puntos con más de la mitad de opacidad', () => {
    expect(proporcionDePersona([])).toBe(0);
    expect(proporcionDePersona([255, 255, 0, 0])).toBe(0.5);
    expect(proporcionDePersona([127, 128])).toBe(0.5);
    expect(PROPORCION_MINIMA_DE_PERSONA).toBeGreaterThan(0);
  });
});
