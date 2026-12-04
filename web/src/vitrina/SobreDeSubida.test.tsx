import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MotionConfig } from 'motion/react';
import { SobreDeSubida, varianteDeSobre } from './SobreDeSubida';

vi.mock('./confeti', () => ({ lanzarConfeti: vi.fn(), frenarConfeti: vi.fn() }));
const { lanzarConfeti } = await import('./confeti');

beforeEach(() => vi.mocked(lanzarConfeti).mockClear());
afterEach(cleanup);

const cartaNueva = <div data-testid="carta-nueva">carta</div>;

describe('SobreDeSubida', () => {
  it('el botón Abrir revela la carta', async () => {
    render(<SobreDeSubida abierto desde={58} hasta={60} carta={cartaNueva} alCerrar={() => {}} />);
    expect(screen.queryByTestId('carta-nueva')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    // Con movimiento, primero se rasga la tira y después sube la carta.
    expect(await screen.findByTestId('carta-nueva', {}, { timeout: 2000 })).toBeTruthy();
  });

  it('la variante sale del escalón nuevo', () => {
    expect(varianteDeSobre(54)).toBe('bronce');
    expect(varianteDeSobre(55)).toBe('plata');
    expect(varianteDeSobre(67)).toBe('oro');
    // Edición Club y Leyenda comparten la piel de élite.
    expect(varianteDeSobre(80)).toBe('elite');
    expect(varianteDeSobre(92)).toBe('elite');
    render(<SobreDeSubida abierto desde={53} hasta={56} carta={cartaNueva} alCerrar={() => {}} />);
    expect(document.querySelector('.vt-sobre')?.getAttribute('data-variante')).toBe('plata');
    expect(screen.getByText('Plata I')).toBeTruthy();
  });

  it('con movimiento reducido no llama al confetti', async () => {
    vi.useFakeTimers();
    try {
      render(
        <MotionConfig reducedMotion="always">
          <SobreDeSubida abierto desde={78} hasta={81} carta={cartaNueva} alCerrar={() => {}} />
        </MotionConfig>,
      );
      // Sin tira para arrastrar: sólo el botón, y el revelado es directo, ya con el OVR nuevo.
      expect(screen.queryByText(/Deslizá/)).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
      expect(screen.getByTestId('carta-nueva')).toBeTruthy();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });
      expect(screen.getByRole('status').textContent).toContain('Pasaste a Edición Club');
      expect(lanzarConfeti).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
