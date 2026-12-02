import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { Consulta } from '../components/ui/consulta';
import { rutas } from '../rutas';
import { desmarcarSesionCerrada, esSesionVencida, marcarSesionCerrada } from './errores';
import { renderConDatos, repositorioInventado } from './renderDePrueba';
import type { FichaDeJugador, Repositorio } from './repositorio';

afterEach(() => {
  cleanup();
  desmarcarSesionCerrada();
  localStorage.clear();
});

// Lo que contesta PostgREST cuando el token ya no sirve.
const jwtVencido = { code: 'PGRST303', message: 'JWT expired', details: null, hint: null };

describe('esSesionVencida', () => {
  it('reconoce el token vencido de PostgREST y el refresco muerto de Auth', () => {
    expect(esSesionVencida(jwtVencido)).toBe(true);
    expect(esSesionVencida({ code: 'PGRST301', message: 'JWT could not be decoded' })).toBe(true);
    expect(esSesionVencida({ name: 'AuthApiError', code: 'refresh_token_not_found', message: 'Invalid Refresh Token: Refresh Token Not Found', status: 400 })).toBe(true);
    expect(esSesionVencida({ name: 'AuthSessionMissingError', message: 'Auth session missing!', status: 400 })).toBe(true);
    expect(esSesionVencida({ message: 'algo', status: 401 })).toBe(true);
  });

  it('no confunde una falta de permiso, un corte de red ni un error cualquiera', () => {
    expect(esSesionVencida({ code: '42501', message: 'permission denied for table jugadores' })).toBe(false);
    expect(esSesionVencida(new TypeError('Failed to fetch'))).toBe(false);
    expect(esSesionVencida(new Error('se rompió algo'))).toBe(false);
    expect(esSesionVencida(null)).toBe(false);
  });

  it('un 42501 sí cuenta si Supabase ya avisó que cerró la sesión sola', () => {
    marcarSesionCerrada();
    expect(esSesionVencida({ code: '42501', message: 'permission denied' })).toBe(true);
  });
});

// Todo inventado: un jugador de ejemplo, nunca datos de chicos reales.
const ficha: FichaDeJugador = {
  jugadorId: 'j-1',
  clubId: 'c-1',
  clubNombre: 'Club de Ejemplo',
  nombre: 'Jugador de Ejemplo',
  planteles: [{ plantelId: 'p-1', categoriaCodigo: 'U13', categoria: 'Sub 13' }],
};
const jugador = (piso: Partial<Repositorio> = {}) => repositorioInventado({ obtenerMiFicha: async () => ficha, ...piso });

describe('sesión vencida en medio de una pantalla', () => {
  it('si el refresco no alcanza, cierra la sesión y manda a Entrar, que explica qué pasó', async () => {
    const cerrarSesion = vi.fn(async () => {});
    const { router } = renderConDatos(rutas, {
      repo: jugador({
        obtenerMiPlan: async () => { throw jwtVencido; },
        refrescarSesion: async () => { throw { code: 'refresh_token_not_found', message: 'Invalid Refresh Token' }; },
        cerrarSesion,
      }),
      ruta: '/jugador/fisico',
    });
    await waitFor(() => expect(router.state.location.pathname).toBe('/entrar'));
    expect(await screen.findByText('Tu sesión venció')).toBeTruthy();
    // Directo al formulario, no a la portada: viene a volver a entrar.
    expect(screen.getByRole('heading', { name: 'Entrar' })).toBeTruthy();
    expect(cerrarSesion).toHaveBeenCalled();
  });

  it('si el refresco anda, vuelve a pedir lo que falló y la persona sigue donde estaba', async () => {
    let intentos = 0;
    const refrescarSesion = vi.fn(repositorioInventado().refrescarSesion);
    const { router } = renderConDatos(rutas, {
      repo: jugador({
        obtenerMiPlan: async () => {
          intentos += 1;
          if (intentos === 1) throw jwtVencido;
          return { planes: [], pesos: [] };
        },
        refrescarSesion,
      }),
      ruta: '/jugador/fisico',
    });
    expect(await screen.findByText('Todavía no hay plan')).toBeTruthy();
    expect(refrescarSesion).toHaveBeenCalledTimes(1);
    expect(router.state.location.pathname).toBe('/jugador/fisico');
  });
});

describe('Consulta con error', () => {
  const fallida = (error: unknown) => ({ isPending: false, isError: true, error, data: undefined, refetch: () => {} });

  it('una pantalla entera: título grande, explicación y Reintentar como acción principal', () => {
    render(<Consulta consulta={fallida(new Error('x'))} errorGenerico="No pudimos cargar tu acceso">{() => null}</Consulta>);
    const alerta = screen.getByRole('alert');
    expect(screen.getByRole('heading', { level: 2, name: 'No pudimos cargar tu acceso' })).toBeTruthy();
    expect(alerta.textContent).toContain('Probá de nuevo');
    expect(screen.getByRole('button', { name: /Reintentar/ }).className).toContain('bg-lima');
    // Sin el filete al costado de los avisos: el estado es la pantalla, no una caja.
    expect(alerta.className).not.toContain('border-l');
  });

  it('una sección (una o dos filas) usa el tamaño chico y el reintento en contorno', () => {
    render(<Consulta consulta={fallida(new Error('x'))} errorGenerico="No se pudo cargar tu racha" filas={1}>{() => null}</Consulta>);
    expect(screen.getByRole('heading', { level: 3, name: 'No se pudo cargar tu racha' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Reintentar/ }).className).not.toContain('bg-lima');
  });

  it('sin red lo dice con el texto de siempre, sin repetir «Sin conexión»', () => {
    render(<Consulta consulta={fallida(new TypeError('Failed to fetch'))} errorGenerico="No pudimos cargar tu acceso">{() => null}</Consulta>);
    expect(screen.getByRole('heading', { name: 'Sin conexión' })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Revisá tu wifi/datos');
  });

  it('con el token vencido no ofrece reintentar: ofrece volver a entrar', () => {
    render(<Consulta consulta={fallida(jwtVencido)} errorGenerico="No pudimos cargar tu acceso">{() => null}</Consulta>);
    expect(screen.getByRole('heading', { name: 'Tu sesión venció' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Volver a entrar' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Reintentar/ })).toBeNull();
  });
});
