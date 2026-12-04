import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, renderHook } from '@testing-library/react';
import { MotionConfig } from 'motion/react';
import type { ReactNode } from 'react';
import { CartaDeJugador } from './CartaDeJugador';
import { JUGADOR_DE_PRUEBA } from './datosDePrueba';
import { useMovimientoReducido } from './useMovimientoReducido';

// El «reducir movimiento» del sistema, a mano: jsdom no tiene media queries.
const sistema = vi.hoisted(() => ({ reducido: false }));
vi.mock('motion/react', async (original) => ({ ...(await original<typeof import('motion/react')>()), useReducedMotion: () => sistema.reducido }));

afterEach(() => {
  cleanup();
  sistema.reducido = false;
});

const forzado = ({ children }: { children: ReactNode }) => <MotionConfig reducedMotion="always">{children}</MotionConfig>;

describe('useMovimientoReducido', () => {
  it('sin pedido de nadie, hay movimiento', () => {
    expect(renderHook(() => useMovimientoReducido()).result.current).toBe(false);
  });

  it('lo ve aunque no haya MotionConfig, si lo pide el sistema', () => {
    sistema.reducido = true;
    expect(renderHook(() => useMovimientoReducido()).result.current).toBe(true);
  });

  it('lo ve si lo fuerza un MotionConfig (el sandbox)', () => {
    expect(renderHook(() => useMovimientoReducido(), { wrapper: forzado }).result.current).toBe(true);
  });

  it('la carta viva no inclina con el reducido del sistema', () => {
    sistema.reducido = true;
    const { container } = render(<CartaDeJugador jugador={JUGADOR_DE_PRUEBA} vivo />);
    const carta = container.querySelector('article')!;
    expect(carta.hasAttribute('data-reducido')).toBe(true);
    expect(container.querySelector('.vt-tilt')).toBeNull();
  });
});
