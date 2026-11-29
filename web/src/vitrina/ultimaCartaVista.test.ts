import { afterEach, describe, expect, it } from 'vitest';
import {
  cambiosDeCarta,
  claveDeUltimaCarta,
  guardarUltimaCartaVista,
  leerUltimaCartaVista,
  resumenDeCambios,
  type StatsVistas,
} from './ultimaCartaVista';

afterEach(() => localStorage.clear());

const todas = (v: number): StatsVistas => ({ CON: v, TEC: v, TIR: v, TAC: v, FIS: v, ACT: v });

describe('última carta vista', () => {
  it('lo que se guarda se lee igual, y cada jugador tiene la suya', () => {
    guardarUltimaCartaVista('j-1', { lunes: '2026-11-23', stats: todas(50) });
    expect(leerUltimaCartaVista('j-1')).toEqual({ lunes: '2026-11-23', stats: todas(50) });
    expect(leerUltimaCartaVista('j-2')).toBeNull();
  });

  it('algo roto o con otra forma se ignora, no rompe la pantalla', () => {
    localStorage.setItem(claveDeUltimaCarta('j-1'), '{no es json');
    expect(leerUltimaCartaVista('j-1')).toBeNull();
    localStorage.setItem(claveDeUltimaCarta('j-1'), JSON.stringify({ lunes: null, stats: { CON: 50 } }));
    expect(leerUltimaCartaVista('j-1')).toBeNull();
    localStorage.setItem(claveDeUltimaCarta('j-1'), JSON.stringify({ lunes: null, stats: { ...todas(50), TIR: 'mucho' } }));
    expect(leerUltimaCartaVista('j-1')).toBeNull();
  });
});

describe('cambiosDeCarta', () => {
  it('sin carta vista no hay con qué comparar: nada para animar', () => {
    expect(cambiosDeCarta(null, { stats: todas(60) })).toBeNull();
  });

  it('sin diferencias, null', () => {
    expect(cambiosDeCarta({ lunes: null, stats: todas(50) }, { stats: todas(50) })).toBeNull();
  });

  it('lista las que subieron en el orden de la carta, con cuánto subió cada una', () => {
    const cambios = cambiosDeCarta({ lunes: null, stats: todas(50) }, { stats: { ...todas(50), ACT: 51, CON: 52 } });
    expect(cambios?.subieron).toEqual([
      { stat: 'CON', cuanto: 2 },
      { stat: 'ACT', cuanto: 1 },
    ]);
    expect(cambios?.desde).toEqual(todas(50));
    expect(resumenDeCambios(cambios!)).toBe('Constancia +2, Actitud +1');
  });

  it('nunca baja: una stat más baja que la vista no cuenta', () => {
    expect(cambiosDeCarta({ lunes: null, stats: todas(50) }, { stats: { ...todas(50), TIR: 49 } })).toBeNull();
  });

  it('dice el escalón nuevo sólo si cruzó a otra calidad o división', () => {
    expect(cambiosDeCarta({ lunes: null, stats: todas(58) }, { stats: todas(59) })?.nuevoEscalon).toBe('Plata II');
    expect(cambiosDeCarta({ lunes: null, stats: todas(56) }, { stats: todas(57) })?.nuevoEscalon).toBeNull();
    expect(cambiosDeCarta({ lunes: null, stats: todas(54) }, { stats: todas(55) })?.nuevoEscalon).toBe('Plata I');
  });
});
