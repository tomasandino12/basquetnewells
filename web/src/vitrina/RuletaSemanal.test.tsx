import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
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

describe('RuletaSemanal', () => {
  it('anuncia el premio', async () => {
    // El gajo 6 es la corona: lo decide «la base» (el alGirar inventado), nunca la pantalla.
    const alGirar = vi.fn(async () => ({ gajo: 6, premio: { tipo: 'sticker' as const, id: 'corona' }, yaGirada: false }));
    render(
      <MotionConfig reducedMotion="always">
        <RuletaSemanal estado={estado()} alGirar={alGirar} />
      </MotionConfig>,
    );
    expect(screen.getByRole('status').textContent).toBe('');
    // La lista de premios está a la vista antes de girar.
    expect(screen.getByRole('region', { name: 'Lo que puede salir' }).textContent).toContain('Corona MVP');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Girar la ruleta' }));
    });
    expect(alGirar).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status').textContent).toContain('Te salió: Sticker «Corona MVP»');
    // Con movimiento reducido no gira ni tira confetti, y ya no se puede volver a girar.
    expect(lanzarConfeti).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /Girar/ })).toBeNull();
  });

  it('ya girada muestra el resultado sin girar', () => {
    const alGirar = vi.fn();
    render(<RuletaSemanal estado={estado({ disponible: false, resultado: { gajo: 0, premio: { tipo: 'puntos', id: null } } })} alGirar={alGirar} />);
    expect(screen.getByRole('status').textContent).toContain('Te salió: +5 puntos');
    expect(screen.queryByRole('button', { name: /Girar/ })).toBeNull();
    expect(alGirar).not.toHaveBeenCalled();
  });

  it('cuenta de prueba: gira sin entrenamientos, avisa que no se guarda y deja girar otra vez', async () => {
    const alGirar = vi.fn(async () => ({ gajo: 6, premio: { tipo: 'sticker' as const, id: 'corona' }, yaGirada: false }));
    render(
      <MotionConfig reducedMotion="always">
        <RuletaSemanal estado={estado({ entrenamientos: 0, dePrueba: true })} alGirar={alGirar} />
      </MotionConfig>,
    );
    expect(screen.getByText('Cuenta de prueba · giros libres')).toBeTruthy();
    expect(screen.queryByText(/de 3 entrenamientos/)).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Girar la ruleta' }));
    });
    expect(screen.getByRole('status').textContent).toContain('Cuenta de prueba: no se guardó nada.');
    fireEvent.click(screen.getByRole('button', { name: 'Girar otra vez' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Girar la ruleta' }));
    });
    expect(alGirar).toHaveBeenCalledTimes(2);
  });

  it('apagada con menos de 3', () => {
    const alGirar = vi.fn();
    render(<RuletaSemanal estado={estado({ disponible: false, entrenamientos: 2 })} alGirar={alGirar} />);
    const boton = screen.getByRole('button', { name: 'Te falta 1 entrenamiento' }) as HTMLButtonElement;
    expect(boton.disabled).toBe(true);
    expect(screen.getByText('2 de 3 entrenamientos')).toBeTruthy();
    fireEvent.click(boton);
    expect(alGirar).not.toHaveBeenCalled();
  });

  it('con movimiento gira y recién al frenar anuncia y tira el confetti', async () => {
    vi.useFakeTimers();
    try {
      const alGirar = vi.fn(async () => ({ gajo: 2, premio: { tipo: 'fondo' as const, id: 'estadio' }, yaGirada: false }));
      render(<RuletaSemanal estado={estado()} alGirar={alGirar} />);
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Girar la ruleta' }));
      });
      expect(screen.getByRole('button', { name: 'Girando…' })).toBeTruthy();
      expect(screen.getByRole('status').textContent).toBe('');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4000);
      });
      expect(screen.getByRole('status').textContent).toContain('Fondo «Estadio rojo y negro»');
      expect(lanzarConfeti).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
