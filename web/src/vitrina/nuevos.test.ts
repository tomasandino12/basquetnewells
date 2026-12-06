import { afterEach, describe, expect, it, vi } from 'vitest';
import { PESTANA_DE_TIPO, esNuevo, esPestanaDePersonalizar, marcarNuevo, olvidarNuevo } from './nuevos';

describe('nuevos', () => {
  afterEach(() => {
    localStorage.removeItem('vitrina:nuevos');
    vi.restoreAllMocks();
  });

  it('marca, reconoce y olvida lo recién comprado; la holo es aparte de la normal', () => {
    expect(esNuevo('fondo', 'parquet')).toBe(false);
    marcarNuevo('fondo', 'parquet');
    marcarNuevo('sticker', 'jumpman', true);
    expect(esNuevo('fondo', 'parquet')).toBe(true);
    expect(esNuevo('sticker', 'jumpman', true)).toBe(true);
    expect(esNuevo('sticker', 'jumpman')).toBe(false);
    olvidarNuevo('fondo', 'parquet');
    expect(esNuevo('fondo', 'parquet')).toBe(false);
  });

  it('sin almacenamiento no rompe', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('modo privado');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('modo privado');
    });
    expect(() => marcarNuevo('titulo', 'clutch')).not.toThrow();
    expect(esNuevo('titulo', 'clutch')).toBe(false);
  });

  it('cada tipo tiene su pestaña de Personalizar', () => {
    for (const p of Object.values(PESTANA_DE_TIPO)) expect(esPestanaDePersonalizar(p)).toBe(true);
    expect(esPestanaDePersonalizar('otra')).toBe(false);
  });
});
