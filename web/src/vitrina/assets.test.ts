import { describe, expect, it } from 'vitest';
import { assetUrl } from './assets';

describe('assetUrl', () => {
  it('assetUrl arma cada ruta', () => {
    expect(assetUrl('sobre', 'club')).toBe('/public/packs/sobre-club.webp');
    expect(assetUrl('escenario', 'coloso-de-noche')).toBe('/public/escenarios/coloso-de-noche.webp');
    expect(assetUrl('fondo_carta', 'en-llamas')).toBe('/public/fondos-carta/en-llamas.webp');
    expect(assetUrl('sticker', 'nob-1903')).toBe('/public/stickers/nob-1903.webp');
  });

  it('rechaza un id que sacaría la ruta de su carpeta', () => {
    expect(() => assetUrl('sticker', '../index')).toThrow();
    expect(() => assetUrl('sobre', 'Oro')).toThrow();
  });
});
