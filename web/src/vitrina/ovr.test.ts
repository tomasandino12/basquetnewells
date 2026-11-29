// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { ATRIBUTOS, calcularOvr, NOMBRE_DE_ATRIBUTO, VALIDADOS_POR_EL_PROFE, type Atributos } from './ovr';

const todos = (v: number): Atributos => ({ CON: v, TEC: v, TIR: v, TAC: v, FIS: v, ACT: v });

describe('calcularOvr', () => {
  it('promedia y redondea', () => {
    expect(calcularOvr({ CON: 80, TEC: 70, TIR: 75, TAC: 72, FIS: 78, ACT: 81 })).toBe(76); // 456 / 6
    expect(calcularOvr({ CON: 80, TEC: 71, TIR: 75, TAC: 72, FIS: 78, ACT: 81 })).toBe(76); // 457 / 6 = 76,17
    expect(calcularOvr({ CON: 80, TEC: 74, TIR: 75, TAC: 72, FIS: 78, ACT: 81 })).toBe(77); // 460 / 6 = 76,67
  });

  it('nunca baja de 40 (donde arranca la carta) ni pasa de 99', () => {
    expect(calcularOvr(todos(20))).toBe(40);
    expect(calcularOvr(todos(40))).toBe(40);
    expect(calcularOvr(todos(100))).toBe(99);
  });

  it('un null no cuenta como 0', () => {
    // Con el null contado como 0 daría 67 (80 · 5 / 6 redondeado); sin contarlo, el promedio de los cinco es 80.
    expect(calcularOvr({ CON: 80, TEC: 80, TIR: 80, TAC: 80, FIS: 80, ACT: null })).toBe(80);
  });

  it('con 3 conocidos da null', () => {
    expect(calcularOvr({ CON: 80, TEC: 80, TIR: 80, TAC: null, FIS: null, ACT: null })).toBeNull();
  });

  it('con 4 conocidos ya calcula', () => {
    expect(calcularOvr({ CON: 80, TEC: 80, TIR: 80, TAC: 80, FIS: null, ACT: null })).toBe(80);
  });
});

describe('atributos', () => {
  it('van en el orden de la carta, con nombre', () => {
    expect(ATRIBUTOS).toEqual(['CON', 'TEC', 'TIR', 'TAC', 'FIS', 'ACT']);
    expect(NOMBRE_DE_ATRIBUTO).toEqual({
      CON: 'Constancia',
      TEC: 'Técnica',
      TIR: 'Tiro',
      TAC: 'Táctica',
      FIS: 'Físico',
      ACT: 'Actitud',
    });
  });

  it('el profe valida constancia, tiro y físico', () => {
    expect(VALIDADOS_POR_EL_PROFE).toEqual(['CON', 'TIR', 'FIS']);
  });
});
