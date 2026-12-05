import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MotionConfig } from 'motion/react';
import type { EstadoDeRuleta } from '../datos/repositorio';
import { RuletaSemanal } from './RuletaSemanal';

vi.mock('./confeti', () => ({ lanzarConfeti: vi.fn(), frenarConfeti: vi.fn() }));
const { lanzarConfeti } = await import('./confeti');

beforeEach(() => vi.mocked(lanzarConfeti).mockClear());
afterEach(cleanup);

const estado = (cambios: Partial<EstadoDeRuleta> = {}): EstadoDeRuleta => ({
  disponible: true,
  entrenamientos: 3,
  meta: 3,
  lunes: '2026-11-30',
  resultado: null,
  ...cambios,
});

const reducido = (ui: React.ReactNode) => render(<MotionConfig reducedMotion="always">{ui}</MotionConfig>);

describe('RuletaSemanal', () => {
  it('muestra X / 3 y no deja girar', () => {
    const alGirar = vi.fn();
    render(<RuletaSemanal estado={estado({ disponible: false, entrenamientos: 1 })} alGirar={alGirar} />);
    expect(screen.getByText('1 / 3').parentElement?.textContent).toBe('1 / 3 entrenamientos esta semana');
    expect(screen.getByText(/Te faltan 2 entrenamientos/)).toBeTruthy();
    expect(screen.getByText('Se renueva el lunes 07/12.')).toBeTruthy();
    // Plegada: ni rueda, ni botón, ni chips.
    expect(screen.queryByRole('button', { name: /Girar/ })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Lo que puede salir' })).toBeNull();
    expect(alGirar).not.toHaveBeenCalled();
  });

  it('gira y muestra el premio', async () => {
    // El gajo 5 es +15: lo decide «la base» (el alGirar inventado), nunca la pantalla.
    const alGirar = vi.fn(async () => ({ gajo: 5, premio: { tipo: 'puntos' as const, id: '15' }, yaGirada: false }));
    reducido(<RuletaSemanal estado={estado()} alGirar={alGirar} />);
    // Desplegada: los 8 gajos como chips cortos antes de girar.
    const chips = within(screen.getByRole('region', { name: 'Lo que puede salir' })).getAllByRole('listitem');
    expect(chips.map((c) => c.textContent)).toEqual([
      'Suerte Épica x2', '+10 pts', 'Sobre Bronce', 'Protector de racha', 'Puntos x2', '+15 pts', 'Sobre Plata', 'Ítem de la Tienda',
    ]);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Girar' }));
    });
    expect(alGirar).toHaveBeenCalledWith(null);
    expect(screen.getByRole('status').textContent).toContain('+15 pts');
    expect(screen.getByRole('status').textContent).toContain('Ya se sumaron a tus puntos.');
    // Con movimiento reducido no hay confetti, y ya no se puede volver a girar.
    expect(lanzarConfeti).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /Girar/ })).toBeNull();
  });

  it('con movimiento gira y recién al frenar anuncia y tira el confetti', async () => {
    vi.useFakeTimers();
    try {
      const alGirar = vi.fn(async () => ({ gajo: 0, premio: { tipo: 'buff' as const, id: 'suerte_epica_x2' as const }, yaGirada: false }));
      render(<RuletaSemanal estado={estado()} alGirar={alGirar} />);
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Girar' }));
      });
      expect(screen.getByRole('button', { name: 'Girando…' })).toBeTruthy();
      expect(screen.getByRole('status').textContent).toBe('');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4000);
      });
      expect(screen.getByRole('status').textContent).toContain('Suerte Épica x2 en tus próximos 2 sobres');
      expect(lanzarConfeti).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('ya girada muestra lo que salió, plegada', () => {
    const alGirar = vi.fn();
    render(<RuletaSemanal estado={estado({ disponible: false, resultado: { gajo: 3, premio: { tipo: 'protector', id: null } } })} alGirar={alGirar} />);
    expect(screen.getByRole('status').textContent).toContain('Protector de racha guardado');
    expect(screen.queryByRole('button', { name: /Girar/ })).toBeNull();
    expect(screen.queryByText(/Ya podés girar/)).toBeNull();
    expect(alGirar).not.toHaveBeenCalled();
  });

  it('prueba puede forzar un gajo', async () => {
    const alGirar = vi.fn(async (forzar: number | null) => ({ gajo: forzar ?? 0, premio: { tipo: 'sobre' as const, id: 'plata' as const }, yaGirada: false }));
    reducido(<RuletaSemanal estado={estado({ entrenamientos: 0, dePrueba: true })} alGirar={alGirar} />);
    expect(screen.getByText('Cuenta de prueba · giros libres')).toBeTruthy();
    expect(screen.queryByText(/entrenamientos esta semana/)).toBeNull();
    fireEvent.change(screen.getByLabelText('Forzar gajo'), { target: { value: '6' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Girar' }));
    });
    expect(alGirar).toHaveBeenLastCalledWith(6);
    expect(screen.getByRole('status').textContent).toContain('Cuenta de prueba: no se guardó nada.');
    // Sin límite: vuelve a la rueda y gira de nuevo.
    fireEvent.click(screen.getByRole('button', { name: 'Girar otra vez' }));
    fireEvent.change(screen.getByLabelText('Forzar gajo'), { target: { value: '' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Girar' }));
    });
    expect(alGirar).toHaveBeenCalledTimes(2);
    expect(alGirar).toHaveBeenLastCalledWith(null);
  });

  it('premio sobre ofrece abrirlo', async () => {
    const accionDelSobre = vi.fn((calidad: string) => <button type="button">{`Abrir ${calidad}`}</button>);
    const alGirar = vi.fn(async () => ({ gajo: 6, premio: { tipo: 'sobre' as const, id: 'plata' as const }, yaGirada: false }));
    reducido(<RuletaSemanal estado={estado()} alGirar={alGirar} accionDelSobre={accionDelSobre} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Girar' }));
    });
    expect(screen.getByRole('status').textContent).toContain('Sobre Plata: abrilo');
    expect(accionDelSobre).toHaveBeenCalledWith('plata');
    expect(screen.getByRole('button', { name: 'Abrir plata' })).toBeTruthy();
  });

  it('un ítem de la rotación se muestra con su imagen', () => {
    render(<RuletaSemanal estado={estado({ disponible: false, resultado: { gajo: 7, premio: { tipo: 'sticker', id: 'corona' } } })} alGirar={vi.fn()} />);
    expect(screen.getByRole('status').textContent).toContain('Sticker «Corona MVP»');
    expect(screen.getByRole('img', { name: 'Corona MVP' })).toBeTruthy();
  });
});
