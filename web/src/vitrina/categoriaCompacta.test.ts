import { describe, expect, it } from 'vitest';
import { categoriaCompacta } from './categoriaCompacta';

describe('categoriaCompacta', () => {
  it('abrevia Sub-N y el género', () => {
    expect(categoriaCompacta('Sub-21 Masculino')).toBe('U21 MASC');
    expect(categoriaCompacta('Sub-17 Femenino')).toBe('U17 FEM');
    expect(categoriaCompacta('Sub 13 Mixto')).toBe('U13 MIX');
    expect(categoriaCompacta('Sub-15')).toBe('U15');
  });

  it('tolera espacios y mayúsculas', () => {
    expect(categoriaCompacta('  SUB-21   masculino ')).toBe('U21 MASC');
    expect(categoriaCompacta('sub 17 femenino')).toBe('U17 FEM');
  });

  it('deja igual lo que no es categoría', () => {
    expect(categoriaCompacta('Escolta')).toBe('ESCOLTA');
    expect(categoriaCompacta('Primera')).toBe('PRIMERA');
    expect(categoriaCompacta('Jugador')).toBe('JUGADOR');
  });
});
