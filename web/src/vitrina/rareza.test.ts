// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { calidadDeOvr, NOMBRE_DE_RAREZA, nombreDeEscalon, proximoEscalon, rarezaDeOvr } from './rareza';

describe('calidadDeOvr', () => {
  it('cada corte cae en su calidad y división, y uno antes en la de abajo', () => {
    expect(calidadDeOvr(40)).toEqual({ calidad: 'bronce', division: 1 });
    expect(calidadDeOvr(44)).toEqual({ calidad: 'bronce', division: 1 });
    expect(calidadDeOvr(45)).toEqual({ calidad: 'bronce', division: 2 });
    expect(calidadDeOvr(50)).toEqual({ calidad: 'bronce', division: 3 });
    expect(calidadDeOvr(54)).toEqual({ calidad: 'bronce', division: 3 });
    expect(calidadDeOvr(55)).toEqual({ calidad: 'plata', division: 1 });
    expect(calidadDeOvr(58)).toEqual({ calidad: 'plata', division: 1 });
    expect(calidadDeOvr(59)).toEqual({ calidad: 'plata', division: 2 });
    expect(calidadDeOvr(63)).toEqual({ calidad: 'plata', division: 3 });
    expect(calidadDeOvr(66)).toEqual({ calidad: 'plata', division: 3 });
    expect(calidadDeOvr(67)).toEqual({ calidad: 'oro', division: 1 });
    expect(calidadDeOvr(71)).toEqual({ calidad: 'oro', division: 2 });
    expect(calidadDeOvr(75)).toEqual({ calidad: 'oro', division: 3 });
    expect(calidadDeOvr(79)).toEqual({ calidad: 'oro', division: 3 });
    expect(calidadDeOvr(80)).toEqual({ calidad: 'club', division: null });
    expect(calidadDeOvr(89)).toEqual({ calidad: 'club', division: null });
    expect(calidadDeOvr(90)).toEqual({ calidad: 'leyenda', division: null });
    expect(calidadDeOvr(99)).toEqual({ calidad: 'leyenda', division: null });
  });

  it('rarezaDeOvr es sólo la calidad (el acabado de la carta)', () => {
    expect(rarezaDeOvr(54)).toBe('bronce');
    expect(rarezaDeOvr(55)).toBe('plata');
    expect(rarezaDeOvr(66)).toBe('plata');
    expect(rarezaDeOvr(67)).toBe('oro');
    expect(rarezaDeOvr(79)).toBe('oro');
    expect(rarezaDeOvr(80)).toBe('club');
    expect(rarezaDeOvr(89)).toBe('club');
    expect(rarezaDeOvr(90)).toBe('leyenda');
  });

  it('todas las calidades tienen nombre', () => {
    expect(NOMBRE_DE_RAREZA).toEqual({
      bronce: 'Bronce',
      plata: 'Plata',
      oro: 'Oro',
      club: 'Edición Club',
      leyenda: 'Leyenda',
    });
  });
});

describe('escalón', () => {
  it('el nombre lleva la división en romanos; club y leyenda van solos', () => {
    expect(nombreDeEscalon(calidadDeOvr(60))).toBe('Plata II');
    expect(nombreDeEscalon(calidadDeOvr(40))).toBe('Bronce I');
    expect(nombreDeEscalon(calidadDeOvr(85))).toBe('Edición Club');
  });

  it('el próximo escalón dice cuánto falta, y en el último no hay', () => {
    expect(proximoEscalon(61)).toEqual({ nombre: 'Plata III', faltan: 2 });
    expect(proximoEscalon(54)).toEqual({ nombre: 'Plata I', faltan: 1 });
    expect(proximoEscalon(90)).toBeNull();
  });
});
