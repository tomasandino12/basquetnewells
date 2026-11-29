// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { seChocan } from './colision';
import { CARTA_EN_LIENZO, FOTO_EN_CARTA, OVR_EN_CARTA, STATS_EN_CARTA, ZONAS_PROTEGIDAS, enLienzo } from './lienzo';

describe('zonas protegidas del lienzo', () => {
  it('las zonas protegidas cubren OVR, foto y stats, tal como los ubica la carta', () => {
    expect(ZONAS_PROTEGIDAS).toEqual([OVR_EN_CARTA, FOTO_EN_CARTA, STATS_EN_CARTA].map(enLienzo));
  });

  it('todas caen dentro de la carta, así un sticker en el escenario nunca está «protegido» de más', () => {
    for (const zona of ZONAS_PROTEGIDAS) {
      expect(zona.x).toBeGreaterThanOrEqual(CARTA_EN_LIENZO.x);
      expect(zona.y).toBeGreaterThanOrEqual(CARTA_EN_LIENZO.y);
      expect(zona.x + zona.ancho).toBeLessThanOrEqual(CARTA_EN_LIENZO.x + CARTA_EN_LIENZO.ancho);
      expect(zona.y + zona.alto).toBeLessThanOrEqual(CARTA_EN_LIENZO.y + CARTA_EN_LIENZO.alto);
    }
  });

  it('el OVR y los stats no se pisan, ni la foto con los stats', () => {
    expect(seChocan(enLienzo(OVR_EN_CARTA), enLienzo(STATS_EN_CARTA))).toBe(false);
    expect(seChocan(enLienzo(FOTO_EN_CARTA), enLienzo(STATS_EN_CARTA))).toBe(false);
  });

  it('un sticker en el hombro del escudo (fuera de las zonas) se acepta', () => {
    // El nombre, el bisel y el fondo siguen aceptando stickers: la esquina de arriba a la izquierda, sobre el hombro.
    const hombro = { x: CARTA_EN_LIENZO.x, y: CARTA_EN_LIENZO.y, ancho: 4, alto: 4 };
    expect(ZONAS_PROTEGIDAS.some((z) => seChocan(hombro, z))).toBe(false);
  });
});
