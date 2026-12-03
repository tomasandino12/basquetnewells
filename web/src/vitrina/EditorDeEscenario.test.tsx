import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { EditorDeEscenario } from './EditorDeEscenario';
import type { MiColeccion } from '../datos/repositorio';

afterEach(cleanup);

const coleccion = (escenario: MiColeccion['escenario'] = { fondo: null, carta: null, slots: [null, null, null] }): MiColeccion => ({
  stickers: ['zapatillas', 'triple'],
  fondos: ['parquet'],
  escenario,
});

const editor = (props: Partial<Parameters<typeof EditorDeEscenario>[0]> = {}) => {
  const alGuardar = vi.fn(async () => {});
  const alTerminar = vi.fn();
  render(<EditorDeEscenario coleccion={coleccion()} carta={<div />} alGuardar={alGuardar} alTerminar={alTerminar} {...props} />);
  return { alGuardar, alTerminar, ...props };
};

describe('EditorDeEscenario', () => {
  it('sólo lista lo que tiene', () => {
    editor();
    const bandeja = within(screen.getByRole('region', { name: 'Tus stickers' })).getAllByRole('button');
    expect(bandeja.map((b) => b.getAttribute('aria-label'))).toEqual(['Zapatillas', 'Triple']);
    const fondos = screen.getAllByRole('radio').map((r) => r.closest('label')?.textContent);
    expect(fondos).toEqual(['Sin fondo', 'Parquet clásico']);
  });

  it('guarda los ids elegidos (tocando el sticker y después el lugar)', async () => {
    const { alGuardar, alTerminar } = editor();
    fireEvent.click(screen.getByLabelText('Parquet clásico'));
    fireEvent.click(screen.getByRole('button', { name: 'Triple' }));
    expect(screen.getByRole('button', { name: 'Triple' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Poner Triple en Abajo a la derecha' }));
    fireEvent.click(screen.getByRole('button', { name: 'Zapatillas' }));
    fireEvent.click(screen.getByRole('button', { name: 'Poner Zapatillas en Dorso de la carta' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(alTerminar).toHaveBeenCalled());
    expect(alGuardar).toHaveBeenCalledWith({ fondo: 'parquet', carta: 'zapatillas', slots: [null, null, 'triple'] });
  });

  it('tocar un lugar lleno lo vacía', async () => {
    const { alGuardar } = editor({ coleccion: coleccion({ fondo: null, carta: null, slots: ['triple', null, null] }) });
    fireEvent.click(screen.getByRole('button', { name: 'Arriba a la izquierda: Triple. Sacar' }));
    expect(screen.getByRole('button', { name: 'Arriba a la izquierda: vacío' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(alGuardar).toHaveBeenCalledWith({ fondo: null, carta: null, slots: [null, null, null] }));
  });

  it('si falla el guardado, lo cuenta y no se cierra', async () => {
    const { alTerminar } = editor({
      alGuardar: vi.fn(async () => {
        throw new Error('NO_LO_TENES');
      }),
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/todavía no es tuyo/);
    expect(alTerminar).not.toHaveBeenCalled();
  });
});
