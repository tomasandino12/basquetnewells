import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { AperturaDeSobre } from './AperturaDeSobre';
import { FONDOS, STICKERS, type Premio } from './catalogo';

// `motion` guarda en el módulo si el sistema pide menos movimiento, así que un stub de matchMedia no
// alcanza entre tests: se reemplaza el hook y cada test elige.
const ajustes = vi.hoisted(() => ({ reducido: false }));
vi.mock('motion/react', async (original) => ({ ...(await original<typeof import('motion/react')>()), useReducedMotion: () => ajustes.reducido }));

beforeEach(() => {
  ajustes.reducido = false;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const premioSticker: Premio = { tipo: 'sticker', item: STICKERS.find((s) => s.id === 'volcada')! };
const premioFondo: Premio = { tipo: 'fondo', item: FONDOS.find((f) => f.id === 'vestuario')! };

const movimientoReducido = () => {
  ajustes.reducido = true;
};

describe('AperturaDeSobre', () => {
  it('con movimiento reducido muestra el premio directo', () => {
    movimientoReducido();
    render(<AperturaDeSobre abierta premio={premioSticker} alCerrar={() => {}} />);
    expect(screen.getByText('Volcada')).not.toBeNull();
    expect(screen.getByText('Raro')).not.toBeNull();
  });

  it('con movimiento: primero el sobre, sin spoiler, y después el premio', () => {
    vi.useFakeTimers();
    render(<AperturaDeSobre abierta premio={premioFondo} alCerrar={() => {}} />);
    expect(screen.queryByText('Vestuario pro')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(screen.getByText('Vestuario pro')).not.toBeNull();
    expect(screen.getByText('Épico')).not.toBeNull();
  });

  it('un premio repetido avisa que no se suma otra vez', () => {
    movimientoReducido();
    render(<AperturaDeSobre abierta premio={premioSticker} repetido alCerrar={() => {}} />);
    expect(screen.getByText(/ya lo tenías/i)).not.toBeNull();
  });

  it('cerrada no muestra nada', () => {
    movimientoReducido();
    render(<AperturaDeSobre abierta={false} premio={premioSticker} alCerrar={() => {}} />);
    expect(screen.queryByText('Volcada')).toBeNull();
  });
});
