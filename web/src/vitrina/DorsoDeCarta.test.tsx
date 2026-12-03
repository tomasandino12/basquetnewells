import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { DorsoDeCarta } from './DorsoDeCarta';
import type { HitoDeCarta, ReconocimientoPropio } from '../datos/repositorio';

afterEach(cleanup);

const medalla = (tipo: string, fecha = '2026-11-20'): ReconocimientoPropio => ({ fecha, tipo, mensaje: null });

describe('DorsoDeCarta', () => {
  it('muestra medallas por tipo', () => {
    render(
      <DorsoDeCarta
        ovr={61}
        racha={4}
        puntos={120}
        reconocimientos={[medalla('esfuerzo'), medalla('defensa'), medalla('esfuerzo', '2026-11-13')]}
        hitos={[]}
      />,
    );
    const lista = within(screen.getByRole('region', { name: 'Medallas del profe' })).getAllByRole('listitem');
    expect(lista.map((li) => li.textContent)).toEqual(['Esfuerzo ×2', 'Defensa ×1']);
  });

  it('sin hitos muestra el vacío', () => {
    render(<DorsoDeCarta ovr={null} racha={null} puntos={null} reconocimientos={[]} hitos={[]} />);
    expect(within(screen.getByRole('region', { name: 'Hitos de tu carta' })).getByText(/Todavía no hay/)).toBeTruthy();
    expect(screen.getByText('Todavía ninguna.')).toBeTruthy();
    expect(screen.getByText('Sin medir')).toBeTruthy();
    // Sin racha ni puntos no se muestra un 0 inventado.
    expect(screen.queryByText(/Racha/)).toBeNull();
    expect(screen.queryByText(/pts?$/)).toBeNull();
  });

  it('si no se sabe (null), no dice que no hay hitos', () => {
    render(<DorsoDeCarta ovr={61} racha={null} puntos={null} reconocimientos={[]} hitos={null} />);
    expect(screen.queryByRole('region', { name: 'Hitos de tu carta' })).toBeNull();
  });

  it('muestra los hitos más nuevos primero y cuenta los que no entran', () => {
    const hitos: HitoDeCarta[] = [
      { lunes: '2026-03-02', ovr: 42, calidad: 'bronce', division: 1 },
      { lunes: '2026-04-06', ovr: 46, calidad: 'bronce', division: 2 },
      { lunes: '2026-05-04', ovr: 51, calidad: 'bronce', division: 3 },
      { lunes: '2026-06-01', ovr: 56, calidad: 'plata', division: 1 },
      { lunes: '2026-07-06', ovr: 60, calidad: 'plata', division: 2 },
    ];
    render(<DorsoDeCarta ovr={60} racha={null} puntos={null} reconocimientos={[]} hitos={hitos} />);
    const items = within(screen.getByRole('region', { name: 'Hitos de tu carta' })).getAllByRole('listitem');
    expect(items[0]!.textContent).toMatch(/Pasaste a Plata II/);
    expect(items).toHaveLength(4);
    expect(items[3]!.textContent).toBe('y 2 anteriores');
  });
});
