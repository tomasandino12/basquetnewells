import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { Proveedores, crearConsultas } from './contexto';
import { useMiCarta } from './consultasJugador';
import { cartaInventada, repositorioInventado } from './renderDePrueba';
import type { Repositorio } from './repositorio';

afterEach(cleanup);

function cargarCarta(piso: Partial<Repositorio>) {
  const repo = repositorioInventado(piso);
  const envoltorio = ({ children }: { children: ReactNode }) => (
    <Proveedores cargar={async () => repo} consultas={crearConsultas({ retardoMs: 0 })}>
      {children}
    </Proveedores>
  );
  return renderHook(() => useMiCarta(), { wrapper: envoltorio });
}

// La carta la calcula la base (actualizar_mi_carta): el hook no arma nada en el celular, sólo la pide.
describe('useMiCarta', () => {
  it('devuelve la carta actual y la anterior tal como las dio la base', async () => {
    const anterior = cartaInventada({ lunes: '2026-11-16' });
    const actual = cartaInventada({
      lunes: '2026-11-23',
      stats: { CON: 41, TEC: 40, TIR: 40, TAC: 40, FIS: 40, ACT: 40 },
      ovr: 40,
    });
    const { result } = cargarCarta({ actualizarMiCarta: async () => ({ actual, anterior }) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.actual).toEqual(actual);
    expect(result.current.data?.anterior).toEqual(anterior);
  });

  it('sin ninguna semana cerrada la base da la carta inicial (todo en 40) y la anterior es null', async () => {
    const { result } = cargarCarta({});
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(Object.values(result.current.data?.actual.stats ?? {})).toEqual([40, 40, 40, 40, 40, 40]);
    expect(result.current.data?.anterior).toBeNull();
  });

  it('quien no es jugador con cuenta recibe null, y eso no es un error', async () => {
    const { result } = cargarCarta({ actualizarMiCarta: async () => null });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
    expect(result.current.isError).toBe(false);
  });

  it('si la base falla, la consulta queda en error (la pantalla lo cuenta con Consulta) y no hay carta', async () => {
    const { result } = cargarCarta({
      actualizarMiCarta: async () => {
        throw new Error('falló la consulta');
      },
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
  });
});
