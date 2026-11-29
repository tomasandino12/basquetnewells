import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { sumarDias } from '@datos/constancia.js';
import { fechaLocal } from '@datos/escalones.js';
import { Proveedores, crearConsultas } from './contexto';
import { useMiCarta } from './consultasJugador';
import { repositorioInventado } from './renderDePrueba';
import type { Repositorio } from './repositorio';

afterEach(cleanup);

const hoy = fechaLocal() as string;
const sinConexion = async () => {
  throw new Error('falló la consulta');
};

// Datos inventados: cuatro días tomados y presente en todos (CON al máximo), una jugada con un repaso
// sin pregunta (TAC), y un reconocimiento del profe sin recursos ni misiones (ACT).
const completo = (piso: Partial<Repositorio> = {}) =>
  repositorioInventado({
    miAsistencia: async () => [1, 2, 3, 4].map((n) => ({ fecha: sumarDias(hoy, -n) as string, vino: true })),
    misJugadas: async () => [{ id: 'j-1', nombre: 'Jugada de ejemplo', tipo: 'ataque', datos: { pasos: [] } as never }],
    misRepasos: async () => [{ fecha: hoy, jugadaId: 'j-1', acerto: null }],
    misMisiones: async () => [],
    misReconocimientos: async () => [{ fecha: hoy, tipo: 'esfuerzo', mensaje: null }],
    ...piso,
  });

function cargarCarta(repo: Repositorio) {
  const envoltorio = ({ children }: { children: ReactNode }) => (
    <Proveedores cargar={async () => repo} consultas={crearConsultas({ retardoMs: 0 })}>
      {children}
    </Proveedores>
  );
  return renderHook(() => useMiCarta(), { wrapper: envoltorio });
}

describe('useMiCarta', () => {
  it('con todas las fuentes, calcula las stats que tienen datos y deja en null las que no se saben', async () => {
    const { result } = cargarCarta(completo());
    await waitFor(() => expect(result.current.cargando).toBe(false));
    expect(result.current.fallaron).toEqual([]);
    expect(result.current.stats.CON).toBe(99);
    expect(typeof result.current.stats.TAC).toBe('number');
    expect(typeof result.current.stats.ACT).toBe('number');
    // Sin recursos practicables, sin tiro y sin pruebas físicas: no se sabe, nunca 0.
    expect(result.current.stats.TEC).toBeNull();
    expect(result.current.stats.TIR).toBeNull();
    expect(result.current.stats.FIS).toBeNull();
  });

  it('si una fuente falla, sólo queda en null la stat que la necesita; las otras salen bien', async () => {
    const { result } = cargarCarta(completo({ misRepasos: sinConexion }));
    await waitFor(() => expect(result.current.cargando).toBe(false));
    expect(result.current.fallaron).toEqual(['repasos']);
    expect(result.current.stats.TAC).toBeNull();
    expect(result.current.stats.CON).toBe(99);
    expect(typeof result.current.stats.ACT).toBe('number');
  });

  it('si falla la asistencia, CON queda en null y TAC sigue andando', async () => {
    const { result } = cargarCarta(completo({ miAsistencia: sinConexion }));
    await waitFor(() => expect(result.current.cargando).toBe(false));
    expect(result.current.fallaron).toEqual(['asistencia']);
    expect(result.current.stats.CON).toBeNull();
    expect(typeof result.current.stats.TAC).toBe('number');
  });

  it('si fallan los reconocimientos, ACT queda en null y las demás siguen', async () => {
    const { result } = cargarCarta(completo({ misReconocimientos: sinConexion }));
    await waitFor(() => expect(result.current.cargando).toBe(false));
    expect(result.current.fallaron).toEqual(['reconocimientos']);
    expect(result.current.stats.ACT).toBeNull();
    expect(result.current.stats.CON).toBe(99);
    expect(typeof result.current.stats.TAC).toBe('number');
  });

  it('quien no es jugador (todas las fuentes en null) no tiene ninguna stat, y eso no es un fallo', async () => {
    const { result } = cargarCarta(
      completo({
        miAsistencia: async () => null,
        misJugadas: async () => [],
        misPracticas: async () => null,
        misRepasos: async () => null,
        misMisiones: async () => null,
        misReconocimientos: async () => null,
      }),
    );
    await waitFor(() => expect(result.current.cargando).toBe(false));
    expect(result.current.fallaron).toEqual([]);
    expect(Object.values(result.current.stats).every((v) => v === null)).toBe(true);
  });

  it('mientras las fuentes cargan avisa cargando y todas las stats van null', () => {
    const { result } = cargarCarta(completo({ misRepasos: () => new Promise(() => {}) }));
    expect(result.current.cargando).toBe(true);
    expect(Object.values(result.current.stats).every((v) => v === null)).toBe(true);
  });
});
