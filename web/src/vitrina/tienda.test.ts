import { describe, expect, it } from 'vitest';
import { ERRORES_DE_ECONOMIA } from '@datos/economia.js';
import { TEXTO_DE_ERROR_DE_ECONOMIA, textoDeBuff, textoDeCuentaRegresiva, textoDeDia, textoDeErrorDeEconomia } from './tienda';

describe('errores de la economía', () => {
  it('cada código de la base tiene su texto', () => {
    for (const codigo of ERRORES_DE_ECONOMIA as readonly string[]) expect(TEXTO_DE_ERROR_DE_ECONOMIA[codigo], codigo).toBeTruthy();
  });

  it('traduce el código que trae el mensaje y, si no hay, usa el genérico', () => {
    expect(textoDeErrorDeEconomia(new Error('SALDO_INSUFICIENTE'), 'No se pudo comprar.')).toBe('No te alcanzan los puntos para esto.');
    expect(textoDeErrorDeEconomia(new Error('otra cosa'), 'No se pudo comprar.')).toContain('No se pudo comprar.');
  });
});

describe('textoDeCuentaRegresiva', () => {
  const ahora = Date.parse('2026-12-05T12:00:00Z');
  it('días y horas, horas y minutos, o minutos', () => {
    expect(textoDeCuentaRegresiva('2026-12-07T03:00:00Z', ahora)).toBe('1 d 15 h');
    expect(textoDeCuentaRegresiva('2026-12-05T17:12:00Z', ahora)).toBe('5 h 12 min');
    expect(textoDeCuentaRegresiva('2026-12-05T12:12:00Z', ahora)).toBe('12 min');
    expect(textoDeCuentaRegresiva('2026-12-07T12:00:00Z', ahora)).toBe('2 d');
  });
  it('redondea para arriba: con 30 segundos dice 1 min, y ya pasado no da negativo', () => {
    expect(textoDeCuentaRegresiva('2026-12-05T12:00:30Z', ahora)).toBe('1 min');
    expect(textoDeCuentaRegresiva('2026-12-05T11:00:00Z', ahora)).toBe('menos de un minuto');
  });
});

describe('textoDeBuff', () => {
  it('Suerte cuenta los sobres que quedan', () => {
    expect(textoDeBuff({ tipo: 'suerte_epica_x2', hasta: null, sobresRestantes: 2 })).toBe('Suerte Épica x2 · quedan 2 sobres');
    expect(textoDeBuff({ tipo: 'suerte_epica_x2', hasta: null, sobresRestantes: 1 })).toBe('Suerte Épica x2 · queda 1 sobre');
  });
  it('Puntos x2 dice hasta qué día, en hora de Argentina', () => {
    // 02:00 UTC del 15 es todavía el 14 en Argentina.
    expect(textoDeBuff({ tipo: 'puntos_x2', hasta: '2026-12-15T02:00:00Z', sobresRestantes: null })).toBe('Puntos x2 hasta el lun 14/12');
  });
});

describe('textoDeDia', () => {
  it('dice el día de la semana y la fecha sin correrse por la zona horaria', () => {
    expect(textoDeDia('2026-11-30')).toBe('lun 30/11');
    expect(textoDeDia('2026-12-06')).toBe('dom 06/12');
  });
});
