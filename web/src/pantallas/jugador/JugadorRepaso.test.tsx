import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fechaLocal } from '@datos/escalones.js';
import { desmarcarSesionCerrada } from '../../datos/errores';
import { renderConDatos, repositorioInventado } from '../../datos/renderDePrueba';
import type { FichaDeJugador, JugadaDelJugador, RepasoMarcado, Repositorio } from '../../datos/repositorio';
import { rutas } from '../../rutas';

afterEach(() => {
  cleanup();
  desmarcarSesionCerrada();
  localStorage.clear();
});

// Todo inventado: un jugador y una jugada de ejemplo, nunca datos de chicos reales.
const ficha: FichaDeJugador = {
  jugadorId: 'j-1',
  clubId: 'c-1',
  clubNombre: 'Club de Ejemplo',
  nombre: 'Jugador de Ejemplo',
  planteles: [{ plantelId: 'p-1', categoriaCodigo: 'U13', categoria: 'Sub 13' }],
};
const jugada: JugadaDelJugador = {
  id: 'ju-1',
  nombre: 'Salida de lateral',
  tipo: 'ataque',
  datos: { cancha: 'media', fichas: [{ id: 'a1', tipo: 'ataque', numero: 1, x: 0.5, y: 0.7 }], pasos: [{ acciones: [] }] },
};
const pregunta = { jugadaId: 'ju-1', enunciado: '¿Quién saca el lateral?', opciones: ['El base', 'El pivot', 'El alero'] };
const hoy = fechaLocal() as string;

/** La base recuerda lo repasado: la consulta que sigue a la marca vuelve con ello. */
function repoConRepasos(piso: Partial<Repositorio> = {}, inicial: RepasoMarcado[] = []) {
  let guardados = inicial;
  const marcar = vi.fn(async (jugadaId: string, opcion: number | null) => {
    const acerto = opcion === null ? null : opcion === 1;
    guardados = [...guardados, { fecha: hoy, jugadaId, acerto }];
    return { acerto, yaHoy: false };
  });
  const repo = repositorioInventado({
    obtenerMiFicha: async () => ficha,
    misJugadas: async () => [jugada],
    misRepasos: async () => guardados,
    marcarRepaso: marcar,
    ...piso,
  });
  return { repo, marcar };
}

describe('Jugadas del jugador: «La repasé»', () => {
  it('sin pregunta: un toque marca el día y queda «Repasada hoy»', async () => {
    const u = userEvent.setup();
    const { repo, marcar } = repoConRepasos();
    renderConDatos(rutas, { repo, ruta: '/jugador/jugadas' });
    await u.click(await screen.findByRole('button', { name: /Salida de lateral/ }));
    await u.click(await screen.findByRole('button', { name: 'La repasé' }));
    expect(marcar).toHaveBeenCalledWith('ju-1', null);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'La repasé' })).toBeNull());
    expect(screen.getAllByText('Repasada hoy').length).toBeGreaterThan(0);
    // Sin pregunta no se abre ninguna hoja.
    expect(screen.queryByRole('dialog', { name: 'Pregunta de la jugada' })).toBeNull();
  });

  it('con pregunta, acierto: se contesta en la hoja, se ve «¡Acertaste!» y el día queda marcado', async () => {
    const u = userEvent.setup();
    const { repo, marcar } = repoConRepasos({ misPreguntasDeJugadas: async () => [pregunta] });
    renderConDatos(rutas, { repo, ruta: '/jugador/jugadas' });
    await u.click(await screen.findByRole('button', { name: /Salida de lateral/ }));
    await u.click(await screen.findByRole('button', { name: 'La repasé' }));
    expect(marcar).not.toHaveBeenCalled();

    const hoja = await screen.findByRole('dialog', { name: 'Pregunta de la jugada' });
    expect(within(hoja).getByText('¿Quién saca el lateral?')).toBeTruthy();
    // Hasta elegir una respuesta no se puede contestar.
    expect((within(hoja).getByRole('button', { name: 'Contestar' }) as HTMLButtonElement).disabled).toBe(true);
    await u.click(within(hoja).getByRole('radio', { name: 'El pivot' }));
    await u.click(within(hoja).getByRole('button', { name: 'Contestar' }));

    expect(marcar).toHaveBeenCalledWith('ju-1', 1);
    expect(await within(hoja).findByText('¡Acertaste!')).toBeTruthy();
    await u.click(within(hoja).getByRole('button', { name: 'Listo' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Pregunta de la jugada' })).toBeNull());
    expect(screen.queryByRole('button', { name: 'La repasé' })).toBeNull();
    expect(screen.getAllByText('Repasada hoy').length).toBeGreaterThan(0);
  });

  it('con pregunta, error: dice que no era esa, sin revelar la correcta, y el día queda marcado igual', async () => {
    const u = userEvent.setup();
    const { repo, marcar } = repoConRepasos({ misPreguntasDeJugadas: async () => [pregunta] });
    renderConDatos(rutas, { repo, ruta: '/jugador/jugadas' });
    await u.click(await screen.findByRole('button', { name: /Salida de lateral/ }));
    await u.click(await screen.findByRole('button', { name: 'La repasé' }));
    const hoja = await screen.findByRole('dialog', { name: 'Pregunta de la jugada' });
    await u.click(within(hoja).getByRole('radio', { name: 'El base' }));
    await u.click(within(hoja).getByRole('button', { name: 'Contestar' }));

    expect(marcar).toHaveBeenCalledWith('ju-1', 0);
    expect(await within(hoja).findByText('No era esa')).toBeTruthy();
    expect(within(hoja).queryByText('¡Acertaste!')).toBeNull();
    // Un intento por día: no se ofrece de nuevo.
    await u.click(within(hoja).getByRole('button', { name: 'Listo' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'La repasé' })).toBeNull());
    expect(screen.getAllByText('Repasada hoy').length).toBeGreaterThan(0);
  });

  it('con pregunta, si ya lo había repasado en otro celu: lo avisa y no pisa el primer intento', async () => {
    const u = userEvent.setup();
    const { repo } = repoConRepasos({
      misPreguntasDeJugadas: async () => [pregunta],
      marcarRepaso: async () => ({ acerto: false, yaHoy: true }),
    });
    renderConDatos(rutas, { repo, ruta: '/jugador/jugadas' });
    await u.click(await screen.findByRole('button', { name: /Salida de lateral/ }));
    await u.click(await screen.findByRole('button', { name: 'La repasé' }));
    const hoja = await screen.findByRole('dialog', { name: 'Pregunta de la jugada' });
    await u.click(within(hoja).getByRole('radio', { name: 'El pivot' }));
    await u.click(within(hoja).getByRole('button', { name: 'Contestar' }));
    expect(await within(hoja).findByText('Ya habías repasado esta jugada hoy')).toBeTruthy();
    expect(within(hoja).queryByText('¡Acertaste!')).toBeNull();
  });

  it('ya marcada hoy: la lista dice «Repasada hoy» y abierta no ofrece el botón ni llama a la base', async () => {
    const u = userEvent.setup();
    const { repo, marcar } = repoConRepasos({}, [{ fecha: hoy, jugadaId: 'ju-1', acerto: null }]);
    renderConDatos(rutas, { repo, ruta: '/jugador/jugadas' });
    const tarjeta = await screen.findByRole('button', { name: /Salida de lateral/ });
    await waitFor(() => expect(within(tarjeta).getByText('Repasada hoy')).toBeTruthy());
    await u.click(tarjeta);
    await screen.findByRole('button', { name: 'Cerrar la jugada' });
    expect(screen.queryByRole('button', { name: 'La repasé' })).toBeNull();
    expect(marcar).not.toHaveBeenCalled();
  });

  it('un repaso de otro día no cuenta: hoy se vuelve a ofrecer', async () => {
    const u = userEvent.setup();
    const { repo } = repoConRepasos({}, [{ fecha: '2020-01-01', jugadaId: 'ju-1', acerto: null }]);
    renderConDatos(rutas, { repo, ruta: '/jugador/jugadas' });
    await u.click(await screen.findByRole('button', { name: /Salida de lateral/ }));
    expect(await screen.findByRole('button', { name: 'La repasé' })).toBeTruthy();
  });

  it('si no se pudo guardar: lo cuenta con el texto de siempre y el botón sigue ahí para reintentar', async () => {
    const u = userEvent.setup();
    const { repo } = repoConRepasos({
      marcarRepaso: async () => {
        throw new TypeError('Failed to fetch');
      },
    });
    renderConDatos(rutas, { repo, ruta: '/jugador/jugadas' });
    await u.click(await screen.findByRole('button', { name: /Salida de lateral/ }));
    await u.click(await screen.findByRole('button', { name: 'La repasé' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/conexi/i);
    expect(screen.getByRole('button', { name: 'La repasé' })).toBeTruthy();
    expect(screen.queryByText('Repasada hoy')).toBeNull();
  });

  it('si no cargan las preguntas no se marca a ciegas: el botón queda apagado y avisa', async () => {
    const u = userEvent.setup();
    const { repo, marcar } = repoConRepasos({
      misPreguntasDeJugadas: async () => {
        throw new Error('boom');
      },
    });
    renderConDatos(rutas, { repo, ruta: '/jugador/jugadas' });
    await u.click(await screen.findByRole('button', { name: /Salida de lateral/ }));
    await screen.findByText(/No pudimos cargar la pregunta/);
    expect((screen.getByRole('button', { name: 'La repasé' }) as HTMLButtonElement).disabled).toBe(true);
    expect(marcar).not.toHaveBeenCalled();
  });
});
