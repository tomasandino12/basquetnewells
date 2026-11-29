import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GraficoComparado } from './grafico-comparado';

const lineas = (c: HTMLElement) => [...c.querySelectorAll('path')].filter((p) => p.getAttribute('fill') === 'none');
const textos = (c: HTMLElement) => [...c.querySelectorAll('text')].map((t) => t.textContent);

describe('GraficoComparado', () => {
  const fechas = ['2026-09-01', '2026-09-05', '2026-09-10'];
  const series = [{ id: 'p', nombre: 'Práctica', color: 'var(--tinta)', valores: [40, null, 45] }];

  it('por defecto corta la línea donde falta el dato', () => {
    const { container } = render(<GraficoComparado porcentaje fechas={fechas} series={series} descripcion="x" />);
    expect(lineas(container)).toHaveLength(0);
  });

  it('con unirHuecos une los puntos por encima de la fecha de otra fuente', () => {
    const { container } = render(<GraficoComparado porcentaje unirHuecos fechas={fechas} series={series} descripcion="x" />);
    expect(lineas(container)).toHaveLength(1);
  });

  it('con escalaCompleta el eje de porcentaje va de 0 a 100 aunque los datos estén juntos', () => {
    const { container } = render(<GraficoComparado porcentaje escalaCompleta fechas={fechas} series={series} descripcion="x" />);
    expect(textos(container)).toEqual(expect.arrayContaining(['0%', '50%', '100%']));
  });
});
