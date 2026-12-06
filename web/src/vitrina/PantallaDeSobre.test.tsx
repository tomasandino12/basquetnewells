import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PantallaDeSobre } from './PantallaDeSobre';

describe('PantallaDeSobre', () => {
  it('ocupa toda la ventana sin scroll y bloquea el de la página mientras está abierta', () => {
    const { rerender } = render(
      <PantallaDeSobre abierta alCerrar={vi.fn()}>
        <p>el sobre</p>
      </PantallaDeSobre>,
    );
    const pantalla = document.querySelector('[data-apertura-de-sobre]')!;
    expect(pantalla.className).toMatch(/fixed inset-0 z-50 overflow-hidden/);
    expect(pantalla.getAttribute('data-tema')).toBe('oscuro');
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.documentElement.style.overflow).toBe('hidden');
    expect(screen.getByText('el sobre')).toBeTruthy();

    rerender(
      <PantallaDeSobre abierta={false} alCerrar={vi.fn()}>
        <p>el sobre</p>
      </PantallaDeSobre>,
    );
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('la cruz la cierra', () => {
    const alCerrar = vi.fn();
    render(
      <PantallaDeSobre abierta alCerrar={alCerrar}>
        <p>el sobre</p>
      </PantallaDeSobre>,
    );
    screen.getByRole('button', { name: 'Cerrar el sobre' }).click();
    expect(alCerrar).toHaveBeenCalled();
  });
});
