import { describe, expect, it } from 'vitest';
import { reflectoresDeEscalon } from './reflectores';

describe('reflectoresDeEscalon', () => {
  it('el escenario elige color y cantidad de haces según tier y nivel', () => {
    expect(reflectoresDeEscalon('bronce', 1)).toMatchObject({ color: '#CD7F32', haces: 1, halo: false, pulso: false });
    expect(reflectoresDeEscalon('plata', 2)).toMatchObject({ haces: 2, halo: false });
    expect(reflectoresDeEscalon('oro', 3)).toMatchObject({ color: '#FFD700', haces: 2, halo: true, pulso: true });
    expect(reflectoresDeEscalon('plata', 1).color).not.toBe(reflectoresDeEscalon('oro', 1).color);
  });

  it('la intensidad sube con la división', () => {
    const [i1, i2, i3] = ([1, 2, 3] as const).map((d) => reflectoresDeEscalon('oro', d).intensidad);
    expect(i1).toBeLessThan(i2);
    expect(i2).toBeLessThan(i3);
  });

  it('la Élite (Club y Leyenda) es roja con dorado y va siempre al máximo', () => {
    for (const calidad of ['club', 'leyenda'] as const) {
      expect(reflectoresDeEscalon(calidad, null)).toMatchObject({ color: '#E30613', colorSecundario: '#FFD700', haces: 2, halo: true });
    }
  });
});
