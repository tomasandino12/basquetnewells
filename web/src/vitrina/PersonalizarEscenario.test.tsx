import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PersonalizarEscenario } from './PersonalizarEscenario';
import type { MiColeccion } from '../datos/repositorio';

afterEach(cleanup);

const coleccion = (): MiColeccion => ({
  stickers: ['zapatillas', 'triple'],
  fondos: ['parquet'],
  escenario: { fondo: null, carta: null, slots: [null, null, null] },
});

describe('PersonalizarEscenario', () => {
  it('sólo lista lo que tiene', () => {
    render(<PersonalizarEscenario abierta alCambiar={() => {}} coleccion={coleccion()} alGuardar={async () => {}} />);
    const opciones = within(screen.getByLabelText('Arriba a la izquierda')).getAllByRole('option');
    expect(opciones.map((o) => o.textContent)).toEqual(['Vacío', 'Zapatillas', 'Triple']);
    const fondos = screen.getAllByRole('radio').map((r) => r.closest('label')?.textContent);
    expect(fondos).toEqual(['Sin fondo', 'Parquet clásico']);
  });

  it('guarda los ids elegidos', async () => {
    const alGuardar = vi.fn(async () => {});
    const alCambiar = vi.fn();
    render(<PersonalizarEscenario abierta alCambiar={alCambiar} coleccion={coleccion()} alGuardar={alGuardar} />);
    fireEvent.click(screen.getByLabelText('Parquet clásico'));
    fireEvent.change(screen.getByLabelText('Abajo a la derecha'), { target: { value: 'triple' } });
    fireEvent.change(screen.getByLabelText('Dorso de la carta'), { target: { value: 'zapatillas' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar escenario' }));
    await waitFor(() => expect(alCambiar).toHaveBeenCalledWith(false));
    expect(alGuardar).toHaveBeenCalledWith({ fondo: 'parquet', carta: 'zapatillas', slots: [null, null, 'triple'] });
  });

  it('si falla el guardado, lo cuenta y no se cierra', async () => {
    const alCambiar = vi.fn();
    const alGuardar = vi.fn(async () => {
      throw new Error('NO_LO_TENES');
    });
    render(<PersonalizarEscenario abierta alCambiar={alCambiar} coleccion={coleccion()} alGuardar={alGuardar} />);
    fireEvent.click(screen.getByRole('button', { name: 'Guardar escenario' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/todavía no es tuyo/);
    expect(alCambiar).not.toHaveBeenCalled();
  });
});
