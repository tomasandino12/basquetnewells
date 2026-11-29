import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { sumarDias } from '@datos/constancia.js';
import { fechaLocal } from '@datos/escalones.js';
import { desmarcarSesionCerrada } from '../../datos/errores';
import { cartaInventada, renderConDatos, repositorioInventado } from '../../datos/renderDePrueba';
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
  it('la carta sale de la base: muestra sus stats, su OVR y no se arma en el celular', async () => {
    // Todo inventado: el OVR de la carta es el promedio de las seis, como lo calcula la base.
    const actual = cartaInventada({
      lunes: '2026-11-23',
      stats: { CON: 60, TEC: 50, TIR: 44, TAC: 41, FIS: 47, ACT: 54 },
      ovr: 49,
    });
    renderConDatos(rutas, { repo: repo({ actualizarMiCarta: async () => ({ actual, anterior: null }) }), ruta: '/jugador/vitrina' });
    const carta = await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' });
    expect(within(carta).getByRole('group', { name: 'OVR 49' })).toBeTruthy();
    for (const valor of ['60', '50', '44', '41', '47', '54']) expect(within(carta).getByText(valor)).toBeTruthy();
    expect(within(carta).queryByText('Sin medir')).toBeNull();
    // Iniciales y no foto.
    expect(within(carta).getByText('JD')).toBeTruthy();
    expect(carta.querySelector('img')).toBeNull();
  });

  it('quien recién arranca ve su carta en 40, nunca «sin medir» ni 0', async () => {
    renderConDatos(rutas, { repo: repo(), ruta: '/jugador/vitrina' });
    const carta = await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' });
    expect(within(carta).getByRole('group', { name: 'OVR 40' })).toBeTruthy();
    expect(within(carta).getAllByText('40')).toHaveLength(7);
    expect(within(carta).queryByText('0')).toBeNull();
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

  it('si la carta no carga, avisa ahí y el resto de la pantalla se ve igual', async () => {
    renderConDatos(rutas, { repo: repo({ actualizarMiCarta: sinConexion, miAsistencia: async () => asistencia([true, true, true]) }), ruta: '/jugador/vitrina' });
    expect(await screen.findByText('No se pudo cargar tu carta')).toBeTruthy();
    expect(screen.queryByRole('article', { name: 'Carta de Jugador de Ejemplo' })).toBeNull();
    expect(await screen.findByText('ON FIRE')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Del profe' })).toBeTruthy();
  });

  it('la barra de abajo no cambia: sigue con sus cinco destinos y ninguno es la Vitrina', async () => {
    renderConDatos(rutas, { repo: repo(), ruta: '/jugador/vitrina' });
    const menu = await screen.findByRole('navigation', { name: 'Menú del jugador' });
    expect(within(menu).getAllByRole('link').map((a) => a.textContent)).toEqual(['Inicio', 'Físico', 'Progreso', 'Jugadas', 'Recursos']);
  });
});

describe('Inicio → «Tu carta»', () => {
  it('muestra el OVR y la calidad que dio la base, y lleva a la Vitrina', async () => {
    const u = userEvent.setup();
    const actual = cartaInventada({
      lunes: '2026-11-23',
      stats: { CON: 58, TEC: 56, TIR: 55, TAC: 57, FIS: 55, ACT: 56 },
      ovr: 56,
      calidad: 'plata',
      division: 1,
    });
    const { router } = renderConDatos(rutas, { repo: repo({ actualizarMiCarta: async () => ({ actual, anterior: null }) }), ruta: '/jugador/inicio' });
    const tarjeta = await screen.findByRole('link', { name: /Tu carta/ });
    expect(await within(tarjeta).findByText('Plata')).toBeTruthy();
    expect(within(tarjeta).getByText('56')).toBeTruthy();
    await u.click(tarjeta);
    await waitFor(() => expect(router.state.location.pathname).toBe('/jugador/vitrina'));
    expect(await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' })).toBeTruthy();
  });

  it('si la carta no se puede leer, la tarjeta dice «Sin medir» y igual lleva a la Vitrina', async () => {
    const u = userEvent.setup();
    const { router } = renderConDatos(rutas, { repo: repo({ actualizarMiCarta: sinConexion }), ruta: '/jugador/inicio' });
    const tarjeta = await screen.findByRole('link', { name: /Tu carta/ });
    expect(await within(tarjeta).findByText('Sin medir')).toBeTruthy();
    await u.click(tarjeta);
    await waitFor(() => expect(router.state.location.pathname).toBe('/jugador/vitrina'));
  });
});
