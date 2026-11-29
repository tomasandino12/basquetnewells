import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { sumarDias } from '@datos/constancia.js';
import { fechaLocal } from '@datos/escalones.js';
import { desmarcarSesionCerrada } from '../../datos/errores';
import { renderConDatos, repositorioInventado } from '../../datos/renderDePrueba';
import type { DiaDeAsistenciaPropia, FichaDeJugador, ReconocimientoPropio, Repositorio } from '../../datos/repositorio';
import { rutas } from '../../rutas';

afterEach(() => {
  cleanup();
  desmarcarSesionCerrada();
  localStorage.clear();
});

// Todo inventado: un jugador de ejemplo, nunca datos de chicos reales.
const ficha: FichaDeJugador = {
  jugadorId: 'j-1',
  clubId: 'c-1',
  clubNombre: 'Club de Ejemplo',
  nombre: 'Jugador de Ejemplo',
  planteles: [{ plantelId: 'p-1', categoriaCodigo: 'U13', categoria: 'Sub 13' }],
};
const hoy = fechaLocal() as string;

/** Un día tomado por entrenamiento, del más viejo al de ayer: `vinos` va en ese orden. */
const asistencia = (vinos: (boolean | null)[]): DiaDeAsistenciaPropia[] =>
  vinos.map((vino, i) => ({ fecha: sumarDias(hoy, -(vinos.length - i)) as string, vino }));

const repo = (piso: Partial<Repositorio> = {}) => repositorioInventado({ obtenerMiFicha: async () => ficha, ...piso });
const sinConexion = async () => {
  throw new Error('falló la consulta');
};

describe('Vitrina real del jugador', () => {
  it('con datos parciales: la carta muestra lo que se sabe, «—» en lo que no, y el OVR queda «sin medir»', async () => {
    // Sólo hay asistencia: CON sale; TEC, TIR, TAC, FIS y ACT no se saben, y con menos de 4 conocidas no hay OVR.
    renderConDatos(rutas, { repo: repo({ miAsistencia: async () => asistencia([true, true, true, true]) }), ruta: '/jugador/vitrina' });
    const carta = await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' });
    expect(within(carta).getByRole('group', { name: 'OVR sin medir' })).toBeTruthy();
    expect(within(carta).getByText('Sin medir')).toBeTruthy();
    // 4 de 4 presentes → 99. Las otras cinco figuran sin medir, nunca como 0.
    expect(within(carta).getByText('99')).toBeTruthy();
    expect(within(carta).queryByText('0')).toBeNull();
    expect(within(carta).getAllByText('sin medir')).toHaveLength(5);
    // Iniciales y no foto.
    expect(within(carta).getByText('JD')).toBeTruthy();
    expect(carta.querySelector('img')).toBeNull();
  });

  it('con cuatro stats conocidas la carta ya tiene OVR y rareza', async () => {
    const r = repo({
      miAsistencia: async () => asistencia([true, true, true, true]),
      // TAC por un repaso sin pregunta y ACT por un reconocimiento: con CON son tres; TEC con un recurso practicable hace cuatro.
      misJugadas: async () => [{ id: 'ju-1', nombre: 'Jugada de ejemplo', tipo: 'ataque', datos: { pasos: [] } as never }],
      misRepasos: async () => [{ fecha: hoy, jugadaId: 'ju-1', acerto: null }],
      misReconocimientos: async () => [{ fecha: hoy, tipo: 'esfuerzo', mensaje: null }],
      obtenerMisRecursos: async () => [{ id: 're-1', titulo: 'Manejo de balón', tipo: 'ejercicio', frecuenciaSemanal: 2 } as never],
      misPracticas: async () => [{ fecha: hoy, recursoId: 're-1' }],
    });
    renderConDatos(rutas, { repo: r, ruta: '/jugador/vitrina' });
    const carta = await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' });
    await waitFor(() => expect(within(carta).queryByRole('group', { name: 'OVR sin medir' })).toBeNull());
    expect(within(carta).getByRole('group', { name: /^OVR \d+$/ })).toBeTruthy();
    expect(within(carta).queryByText('Sin medir')).toBeNull();
  });

  describe('racha', () => {
    it('con 3 entrenamientos seguidos entra en ON FIRE', async () => {
      renderConDatos(rutas, { repo: repo({ miAsistencia: async () => asistencia([false, true, true, true]) }), ruta: '/jugador/vitrina' });
      const racha = await screen.findByRole('region', { name: 'Tu racha' });
      expect(within(racha).getByText('ON FIRE')).toBeTruthy();
      expect(within(racha).getByText('3')).toBeTruthy();
      // Sin escudo en esta fase.
      expect(screen.queryByText('Escudo equipado')).toBeNull();
    });

    it('con 2 seguidos todavía no: es «Tu racha», sin fuego', async () => {
      renderConDatos(rutas, { repo: repo({ miAsistencia: async () => asistencia([true, true]) }), ruta: '/jugador/vitrina' });
      const racha = await screen.findByRole('region', { name: 'Tu racha' });
      expect(within(racha).queryByText('ON FIRE')).toBeNull();
      expect(within(racha).getByText('2')).toBeTruthy();
    });

    it('una falta corta la racha, y un día sin tomar no la corta ni suma', async () => {
      renderConDatos(rutas, { repo: repo({ miAsistencia: async () => asistencia([true, true, true, false, true, null, true]) }), ruta: '/jugador/vitrina' });
      const racha = await screen.findByRole('region', { name: 'Tu racha' });
      // Desde el último hacia atrás: true, (sin tomar), true y la falta corta → 2.
      expect(within(racha).getByText('2')).toBeTruthy();
      expect(within(racha).queryByText('ON FIRE')).toBeNull();
    });
  });

  describe('«Del profe»', () => {
    it('sin reconocimientos, un texto amable y nada de listas', async () => {
      renderConDatos(rutas, { repo: repo(), ruta: '/jugador/vitrina' });
      const bloque = await screen.findByRole('region', { name: 'Del profe' });
      expect(await within(bloque).findByText(/Cuando tu profe te reconozca algo en un entrenamiento, lo ves acá/)).toBeTruthy();
      expect(within(bloque).queryByRole('list')).toBeNull();
    });

    it('con reconocimientos: fecha, tipo y mensaje, lo más nuevo primero y sin autor', async () => {
      const lista: ReconocimientoPropio[] = [
        { fecha: sumarDias(hoy, -9) as string, tipo: 'defensa', mensaje: null },
        { fecha: sumarDias(hoy, -2) as string, tipo: 'companerismo', mensaje: 'Ayudaste a un compañero nuevo' },
      ];
      renderConDatos(rutas, { repo: repo({ misReconocimientos: async () => lista }), ruta: '/jugador/vitrina' });
      const bloque = await screen.findByRole('region', { name: 'Del profe' });
      const items = await within(bloque).findAllByRole('listitem');
      expect(items).toHaveLength(2);
      expect(within(items[0]).getByText('Compañerismo')).toBeTruthy();
      expect(within(items[0]).getByText('Ayudaste a un compañero nuevo')).toBeTruthy();
      expect(within(items[1]).getByText('Defensa')).toBeTruthy();
      // Cada uno trae su fecha.
      expect(items[0].querySelector('time')).not.toBeNull();
      expect(items[1].querySelector('time')).not.toBeNull();
    });

    it('si los reconocimientos no cargan, avisa ahí y el resto de la pantalla se ve igual', async () => {
      renderConDatos(rutas, { repo: repo({ misReconocimientos: sinConexion, miAsistencia: async () => asistencia([true, true, true]) }), ruta: '/jugador/vitrina' });
      const bloque = await screen.findByRole('region', { name: 'Del profe' });
      expect(await within(bloque).findByText('No se pudieron cargar tus reconocimientos')).toBeTruthy();
      expect(await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' })).toBeTruthy();
      expect(await screen.findByText('ON FIRE')).toBeTruthy();
    });
  });

  it('«Cómo sube cada stat» explica las seis', async () => {
    renderConDatos(rutas, { repo: repo(), ruta: '/jugador/vitrina' });
    const bloque = await screen.findByRole('region', { name: 'Cómo sube cada stat' });
    for (const nombre of ['Constancia', 'Técnica', 'Tiro', 'Táctica', 'Físico', 'Actitud']) {
      expect(within(bloque).getByText(nombre)).toBeTruthy();
    }
    expect(within(bloque).getAllByRole('listitem')).toHaveLength(6);
  });

  it('es personal: sin tienda, sobres, stickers ni compartir', async () => {
    renderConDatos(rutas, { repo: repo(), ruta: '/jugador/vitrina' });
    await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' });
    expect(screen.queryByText(/tienda|sobre|sticker|compartir|ranking/i)).toBeNull();
  });

  it('si una fuente de la carta falla, avisa y las otras stats salen igual', async () => {
    renderConDatos(rutas, { repo: repo({ miAsistencia: async () => asistencia([true, true, true, true]), misRepasos: sinConexion }), ruta: '/jugador/vitrina' });
    const carta = await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' });
    expect(within(carta).getByText('99')).toBeTruthy();
    expect(await screen.findByText(/no se pudieron leer todos tus datos/i)).toBeTruthy();
  });

  it('la barra de abajo no cambia: sigue con sus cinco destinos y ninguno es la Vitrina', async () => {
    renderConDatos(rutas, { repo: repo(), ruta: '/jugador/vitrina' });
    const menu = await screen.findByRole('navigation', { name: 'Menú del jugador' });
    expect(within(menu).getAllByRole('link').map((a) => a.textContent)).toEqual(['Inicio', 'Físico', 'Progreso', 'Jugadas', 'Recursos']);
  });
});

describe('Inicio → «Tu carta»', () => {
  it('muestra el OVR y la rareza, y lleva a la Vitrina', async () => {
    const u = userEvent.setup();
    const r = repo({
      miAsistencia: async () => asistencia([true, true, true, true]),
      misJugadas: async () => [{ id: 'ju-1', nombre: 'Jugada de ejemplo', tipo: 'ataque', datos: { pasos: [] } as never }],
      misRepasos: async () => [{ fecha: hoy, jugadaId: 'ju-1', acerto: null }],
      misReconocimientos: async () => [{ fecha: hoy, tipo: 'esfuerzo', mensaje: null }],
      obtenerMisRecursos: async () => [{ id: 're-1', titulo: 'Manejo de balón', tipo: 'ejercicio', frecuenciaSemanal: 2 } as never],
      misPracticas: async () => [{ fecha: hoy, recursoId: 're-1' }],
    });
    const { router } = renderConDatos(rutas, { repo: r, ruta: '/jugador/inicio' });
    const tarjeta = await screen.findByRole('link', { name: /Tu carta/ });
    await waitFor(() => expect(within(tarjeta).queryByText('Sin medir')).toBeNull());
    expect(within(tarjeta).getByText(/^(Bronce|Plata|Oro|Edición Club|Leyenda)$/)).toBeTruthy();
    expect(within(tarjeta).getByText(/^\d{2}$/)).toBeTruthy();
    await u.click(tarjeta);
    await waitFor(() => expect(router.state.location.pathname).toBe('/jugador/vitrina'));
    expect(await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' })).toBeTruthy();
  });

  it('sin datos suficientes, la tarjeta dice «Sin medir» y igual lleva a la Vitrina', async () => {
    const u = userEvent.setup();
    const { router } = renderConDatos(rutas, { repo: repo(), ruta: '/jugador/inicio' });
    const tarjeta = await screen.findByRole('link', { name: /Tu carta/ });
    expect(await within(tarjeta).findByText('Sin medir')).toBeTruthy();
    await u.click(tarjeta);
    await waitFor(() => expect(router.state.location.pathname).toBe('/jugador/vitrina'));
  });
});
