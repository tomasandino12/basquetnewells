import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TiendaDelVestuario } from './TiendaDelVestuario';

afterEach(cleanup);

describe('TiendaDelVestuario', () => {
  it('sin saldo el botón está deshabilitado y avisa cuánto falta', () => {
    render(<TiendaDelVestuario saldo={10} alComprar={() => {}} />);
    const comprar = screen.getByRole('button', { name: 'Comprar Sobre' }) as HTMLButtonElement;
    expect(comprar.disabled).toBe(true);
    expect(screen.getByText('Te faltan 30 puntos')).not.toBeNull();
  });

  it('con saldo alcanza para comprar y avisa cuál', async () => {
    const usuario = userEvent.setup();
    const alComprar = vi.fn();
    render(<TiendaDelVestuario saldo={120} alComprar={alComprar} />);
    await usuario.click(screen.getByRole('button', { name: 'Comprar Escudo de racha' }));
    expect(alComprar).toHaveBeenCalledWith('escudo');
  });

  it('lo que ya está hecho no se vuelve a comprar: muestra su estado', () => {
    render(<TiendaDelVestuario saldo={500} alComprar={() => {}} hechos={new Set(['escudo', 'zafar'])} />);
    expect(screen.queryByRole('button', { name: 'Comprar Escudo de racha' })).toBeNull();
    expect(screen.getByText('Equipado')).not.toBeNull();
    expect(screen.getByText('Pedido al profe')).not.toBeNull();
  });

  it('muestra el costo de los seis artículos', () => {
    render(<TiendaDelVestuario saldo={0} alComprar={() => {}} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(6);
  });
});
