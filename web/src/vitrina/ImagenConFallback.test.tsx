import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ImagenConFallback } from './ImagenConFallback';

afterEach(cleanup);

describe('ImagenConFallback', () => {
  it('muestra la imagen con su alt mientras carga', () => {
    render(<ImagenConFallback src="/public/packs/sobre-oro.webp" nombre="Sobre Oro" className="aspect-[3/4.2]" />);
    const img = screen.getByRole('img', { name: 'Sobre Oro' });
    expect(img.tagName).toBe('IMG');
    expect(img.getAttribute('src')).toBe('/public/packs/sobre-oro.webp');
  });

  it('el fallback aparece cuando falla la imagen', () => {
    render(<ImagenConFallback src="/public/packs/sobre-oro.webp" nombre="Sobre Oro" className="aspect-[3/4.2]" />);
    fireEvent.error(screen.getByRole('img', { name: 'Sobre Oro' }));
    const fallback = screen.getByRole('img', { name: 'Sobre Oro' });
    expect(fallback.tagName).toBe('DIV');
    expect(fallback.classList.contains('bg-sup-2')).toBe(true);
    expect(fallback.classList.contains('aspect-[3/4.2]')).toBe(true);
    expect(fallback.textContent).toBe('Sobre Oro');
  });

  it('vuelve a probar si cambia la imagen', () => {
    const { rerender } = render(<ImagenConFallback src="/public/packs/sobre-oro.webp" nombre="Sobre" />);
    fireEvent.error(screen.getByRole('img', { name: 'Sobre' }));
    rerender(<ImagenConFallback src="/public/packs/sobre-plata.webp" nombre="Sobre" />);
    expect(screen.getByRole('img', { name: 'Sobre' }).tagName).toBe('IMG');
  });
});
