import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RouteObject } from 'react-router';
import { desmarcarSesionCerrada } from './datos/errores';
import { renderConDatos, repositorioInventado } from './datos/renderDePrueba';
import { EJEMPLOS, ENLACES_DEL_MENU } from './laboratorio';
import { DESTINOS_DEL_JUGADOR } from './pantallas/jugador/MarcoJugador';
import { rutas } from './rutas';

afterEach(() => {
  cleanup();
  desmarcarSesionCerrada();
  localStorage.clear();
});

const caminos = (lista: RouteObject[]): string[] =>
  lista.flatMap((r) => [...(r.path ? [r.path] : []), ...caminos(r.children ?? [])]);

describe('menú de la app', () => {
  it('cada pantalla que se abre directo está en el menú o en los ejemplos', () => {
    // La asistencia se toma desde el plantel (no tiene ítem propio) y las direcciones viejas sólo redirigen.
    // La vista del jugador tiene su propio marco: sus destinos se controlan en la prueba de abajo.
    const directas = caminos(rutas).filter(
      (c) =>
        // Las metas cuelgan de Hoy y el inventario en lectura y cargar el plan, de Físico. Armar misiones cuelga de Plantel y de Hoy; Mi perfil se abre desde la cabecera (iniciales del nombre).
        !['*', '/', '/entrar', '/nueva-clave', '/asistencia', '/asistencia/historial', '/plantel/asistencia', '/plantel/asistencia/historial', '/datos/cargar-partido', '/misiones/armar', '/perfil', '/metas', '/fisico/inventario', '/fisico/cargar-plan', '/familia'].includes(c) &&
        !c.includes(':') &&
        !c.startsWith('/jugador') &&
        // El portal del jugador con datos inventados cuelga del laboratorio: se abre con su propia ruta.
        !c.startsWith('/laboratorio/jugador') &&
        // El sandbox de la carta existe sólo con `npm run dev` (import.meta.env.DEV, que Vitest también prende): no va al menú.
        !c.startsWith('/dev/') &&
        // Los cuatro tests se abren desde Medir.
        !c.startsWith('/medir/') &&
        // Temporada, rubros y formularios se abren desde Profes, Finanzas y Familias (la barra de /coordinacion).
        !c.startsWith('/coordinacion/'),
    );
    const alcanzables = [...ENLACES_DEL_MENU.map((e) => e.a), ...EJEMPLOS.map((e) => e.a)];
    expect([...alcanzables].sort()).toEqual([...directas].sort());
  });

  it('cada pantalla de la vista del jugador está en su barra de abajo (y la barra no lleva rutas que no existen)', () => {
    // `/jugador/sesion` (sin id) ya no tiene pestaña: Inicio enlaza a la sesión con su id. Sigue por los enlaces guardados.
    // `/jugador/progreso` tampoco: sus gráficos son una pestaña de «Tu Carrera» (`/jugador/carrera`). Y `/jugador/vitrina`
    // es el nombre viejo de Tu Carrera: sólo redirige, para los enlaces guardados. `/jugador/creditos` (créditos y
    // licencias) se abre desde el pie de Recursos: no merece un lugar en la barra.
    const sinPestana = ['/jugador', '/jugador/sesion', '/jugador/progreso', '/jugador/vitrina', '/jugador/creditos'];
    const delJugador = caminos(rutas).filter((c) => c.startsWith('/jugador') && !sinPestana.includes(c) && !c.includes(':'));
    expect(DESTINOS_DEL_JUGADOR.map((d) => d.a).sort()).toEqual([...delJugador].sort());
    // La de misiones es del profe: no va en la barra del jugador.
    expect(DESTINOS_DEL_JUGADOR.some((d) => d.a.includes('misiones'))).toBe(false);
  });

  it('lleva a Hoy, Plantel, Físico, Medir, Recursos, Datos y Coordinación sin ids en la dirección; la asistencia se toma desde Plantel y el partido se carga desde Datos', () => {
    expect(ENLACES_DEL_MENU.map((e) => e.a)).toEqual(['/hoy', '/plantel', '/fisico', '/medir', '/recursos', '/datos', '/coordinacion']);
  });

  it('Coordinación sólo aparece en el menú para quien coordina', async () => {
    const { unmount } = renderConDatos(rutas, { ruta: '/piezas' });
    const menu = screen.getAllByRole('navigation', { name: 'Menú de la app' })[0];
    expect(await within(menu).findByRole('link', { name: 'Coordinación' })).toBeTruthy();
    unmount();
    renderConDatos(rutas, { repo: repositorioInventado({ obtenerMisRoles: async () => ({ esEntrenador: true, esCoordinador: false }) }), ruta: '/piezas' });
    await screen.findAllByRole('link', { name: 'Hoy' });
    expect(screen.queryByRole('link', { name: 'Coordinación' })).toBeNull();
  });

  it('los ejemplos no van en el menú: van aparte y lo dicen', async () => {
    renderConDatos(rutas, { ruta: '/piezas' });
    const menu = screen.getAllByRole('navigation', { name: 'Menú de la app' })[0];
    expect(within(menu).queryByRole('link', { name: /Piezas/ })).toBeNull();
    const ejemplos = screen.getByRole('navigation', { name: 'Pantallas de ejemplo' });
    expect(within(ejemplos).getByRole('link', { name: /Piezas/ }).getAttribute('aria-current')).toBe('page');
  });

  it('en la portada de Entrar no hay menú de la app ni pantallas de ejemplo: la ve limpia quien llega sin cuenta', async () => {
    renderConDatos(rutas, { repo: repositorioInventado({ obtenerSesionActual: async () => null }) });
    expect(await screen.findByRole('heading', { level: 1, name: /Lo que se trabaja en inferiores/ })).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Menú de la app' })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Pantallas de ejemplo' })).toBeNull();
  });

  it('el botón de tema cambia toda la app y lo recuerda', async () => {
    const u = userEvent.setup();
    renderConDatos(rutas, { ruta: '/piezas' });
    await u.click(screen.getAllByRole('button', { name: 'Pasar al tema oscuro' })[0]);
    expect(document.documentElement.dataset.tema).toBe('oscuro');
    expect(localStorage.getItem('semillero.tema')).toBe('oscuro');
    await u.click(screen.getAllByRole('button', { name: 'Pasar al tema claro' })[0]);
    expect(document.documentElement.dataset.tema).toBe('claro');
  });

  describe('laboratorio del jugador', () => {
    // El repositorio de afuera no tiene sesión: si el laboratorio no armara el suyo, Inicio mandaría a /entrar.
    const sinSesion = repositorioInventado({ obtenerSesionActual: async () => null });

    it('el laboratorio del jugador monta Inicio sin sesión', async () => {
      renderConDatos(rutas, { repo: sinSesion, ruta: '/laboratorio/jugador/inicio' });
      expect(await screen.findByRole('heading', { level: 1, name: 'Inicio' })).toBeTruthy();
      expect(await screen.findByText('Tu semana')).toBeTruthy();
    });

    it('la barra se queda dentro del laboratorio y el selector cambia el escalón de la carta', async () => {
      const u = userEvent.setup();
      const { router } = renderConDatos(rutas, { repo: sinSesion, ruta: '/laboratorio/jugador/inicio?tier=oro&nivel=3' });
      const barra = await screen.findByRole('navigation', { name: 'Menú del jugador' });
      for (const enlace of within(barra).getAllByRole('link')) expect(enlace.getAttribute('href')).toMatch(/^\/laboratorio\/jugador\//);
      const tarjeta = (await screen.findByText(/OVR para/)).closest('a')!;
      expect(await within(tarjeta).findByText('Oro')).toBeTruthy();
      await u.selectOptions(screen.getByLabelText('Tier de la carta'), 'plata');
      expect(router.state.location.search).toContain('tier=plata');
      expect(await within((await screen.findByText(/OVR para Oro/)).closest('a')!).findByText('Plata')).toBeTruthy();
    });
  });
});
