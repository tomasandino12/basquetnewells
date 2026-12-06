import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { STICKERS } from '../../vitrina/catalogo';
import { AuditoriaDeStickers } from './PantallaDeAuditoria';
import { CLAVE_DE_ESTADOS } from './logicaDeAuditoria';

describe('pantalla de auditoría de stickers', () => {
  beforeEach(() => window.localStorage.clear());

  it('muestra todos los stickers y cambia el estado al tocar', () => {
    render(<AuditoriaDeStickers />);
    expect(screen.getAllByRole('listitem')).toHaveLength(STICKERS.length);
    const primero = screen.getAllByRole('listitem')[0];
    expect(primero.getAttribute('data-estado')).toBe('queda');
    fireEvent.click(within(primero).getByRole('button', { name: /Borrar/ }));
    expect(primero.getAttribute('data-estado')).toBe('borrar');
    expect(Object.values(JSON.parse(window.localStorage.getItem(CLAVE_DE_ESTADOS) ?? '{}'))).toEqual(['borrar']);
  });
});
