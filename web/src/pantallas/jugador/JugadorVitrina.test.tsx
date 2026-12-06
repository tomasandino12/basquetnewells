import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { sumarDias } from '@datos/constancia.js';
import { fechaLocal } from '@datos/escalones.js';
import { desmarcarSesionCerrada } from '../../datos/errores';
import { cartaInventada, renderConDatos, repositorioInventado } from '../../datos/renderDePrueba';
import type { DiaDeAsistenciaPropia, FichaDeJugador, ReconocimientoPropio, Repositorio } from '../../datos/repositorio';
import { rutas } from '../../rutas';
import { instalarCanvasFalso } from '../../vitrina/canvasDePrueba';
import { atributosDeOvr } from '../../vitrina/atributosDeOvr';
import { calcularOvr } from '../../vitrina/ovr';
import { olvidarSoporteDeWebp } from '../../vitrina/prepararFoto';
import { MS_POR_SUBIDA } from '../../vitrina/SubidaDeStat';
import { claveDeUltimaCarta } from '../../vitrina/ultimaCartaVista';

// `motion` guarda en el módulo si el sistema pide menos movimiento: un stub de matchMedia no alcanza, así que se
// reemplaza el hook y cada prueba elige.
const ajustes = vi.hoisted(() => ({ reducido: false }));
vi.mock('motion/react', async (original) => ({ ...(await original<typeof import('motion/react')>()), useReducedMotion: () => ajustes.reducido }));

afterEach(() => {
  cleanup();
  desmarcarSesionCerrada();
  localStorage.clear();
  vi.useRealTimers();
  ajustes.reducido = false;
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
    renderConDatos(rutas, { repo: repo({ actualizarMiCarta: async () => ({ actual, anterior: null }) }), ruta: '/jugador/carrera' });
    const carta = await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' });
    expect(within(carta).getByRole('group', { name: 'OVR 49' })).toBeTruthy();
    for (const valor of ['60', '50', '44', '41', '47', '54']) expect(within(carta).getByText(valor)).toBeTruthy();
    expect(within(carta).queryByText('Sin medir')).toBeNull();
    // Iniciales y no foto.
    expect(within(carta).getByText('JD')).toBeTruthy();
    expect(carta.querySelector('[data-foto]')).toBeNull();
  });

  it('la carta se da vuelta tocándola: sin botón visible y la pista se va después del primer giro', async () => {
    localStorage.removeItem('vitrina:giro-visto');
    renderConDatos(rutas, { repo: repo(), ruta: '/jugador/carrera' });
    const carta = await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' });
    expect(screen.getByText('Tocá la carta para darla vuelta')).toBeTruthy();
    // Para el teclado sigue habiendo uno, escondido hasta que recibe el foco.
    expect(screen.getByRole('button', { name: 'Dar vuelta la carta' }).className).toMatch(/sr-only/);
    fireEvent.click(carta);
    expect(screen.queryByText('Tocá la carta para darla vuelta')).toBeNull();
    expect(localStorage.getItem('vitrina:giro-visto')).toBe('1');
    localStorage.removeItem('vitrina:giro-visto');
  });

  it('«Equipar ahora» de la Tienda abre Personalizar en la pestaña de lo comprado, con lo nuevo primero y marcado', async () => {
    localStorage.setItem('vitrina:nuevos', JSON.stringify(['fondo:parquet']));
    renderConDatos(rutas, { repo: repo(), ruta: '/jugador/carrera?personalizar=escenario' });
    const pestana = await screen.findByRole('tab', { name: 'Escenario' });
    expect(pestana.getAttribute('aria-selected')).toBe('true');
    const radios = screen.getAllByRole('radio');
    expect(radios[1]?.getAttribute('aria-label')).toBe('Estadio Claudio Newell');
    expect(document.querySelectorAll('[data-nuevo]')).toHaveLength(1);
    fireEvent.click(radios[1]!);
    expect(localStorage.getItem('vitrina:nuevos')).toBe('[]');
    localStorage.removeItem('vitrina:nuevos');
  });

  it('quien recién arranca ve su carta en 40, nunca «sin medir» ni 0', async () => {
    renderConDatos(rutas, { repo: repo(), ruta: '/jugador/carrera' });
    const carta = await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' });
    expect(within(carta).getByRole('group', { name: 'OVR 40' })).toBeTruthy();
    expect(within(carta).getAllByText('40')).toHaveLength(7);
    expect(within(carta).queryByText('0')).toBeNull();
  });

  describe('racha', () => {
    it('con 3 entrenamientos seguidos entra en ON FIRE', async () => {
      renderConDatos(rutas, { repo: repo({ miAsistencia: async () => asistencia([false, true, true, true]) }), ruta: '/jugador/carrera' });
      const racha = await screen.findByRole('region', { name: 'Tu racha' });
      expect(within(racha).getByText('ON FIRE')).toBeTruthy();
      expect(within(racha).getByText('3')).toBeTruthy();
      // Sin escudo en esta fase.
      expect(screen.queryByText('Escudo equipado')).toBeNull();
    });

    it('con 2 seguidos todavía no: es «Tu racha», sin fuego', async () => {
      renderConDatos(rutas, { repo: repo({ miAsistencia: async () => asistencia([true, true]) }), ruta: '/jugador/carrera' });
      const racha = await screen.findByRole('region', { name: 'Tu racha' });
      expect(within(racha).queryByText('ON FIRE')).toBeNull();
      expect(within(racha).getByText('2')).toBeTruthy();
    });

    it('una falta corta la racha, y un día sin tomar no la corta ni suma', async () => {
      renderConDatos(rutas, { repo: repo({ miAsistencia: async () => asistencia([true, true, true, false, true, null, true]) }), ruta: '/jugador/carrera' });
      const racha = await screen.findByRole('region', { name: 'Tu racha' });
      // Desde el último hacia atrás: true, (sin tomar), true y la falta corta → 2.
      expect(within(racha).getByText('2')).toBeTruthy();
      expect(within(racha).queryByText('ON FIRE')).toBeNull();
    });
  });

  describe('cuenta de prueba', () => {
    it('sólo la cuenta de prueba ve la subida de las cinco calidades, y elegir una la celebra', async () => {
      ajustes.reducido = true;
      renderConDatos(rutas, {
        repo: repo({ estadoDeRuleta: async () => ({ disponible: true, entrenamientos: 0, meta: 3, lunes: '2026-11-30', resultado: null, dePrueba: true }) }),
        ruta: '/jugador/carrera',
      });
      const panel = await screen.findByRole('region', { name: 'Celebraciones de prueba' });
      expect(within(panel).getAllByRole('button').map((b) => b.textContent)).toEqual(['Bronce III 54 → Plata I 55', 'Plata III 66 → Oro I 67', 'Oro III 79 → Rojinegro 80', 'Rojinegro 89 → Leyenda 90']);
      fireEvent.click(within(panel).getByRole('button', { name: 'Rojinegro 89 → Leyenda 90' }));
      expect(within(await screen.findByRole('dialog', { name: 'Tu carta subió de escalón' })).getByText('Leyenda', { selector: '[data-escalon]' })).toBeTruthy();
    });

    it('no hay botón de Bronce y el de Rojinegro abre la evolución de 79 a 80', async () => {
      ajustes.reducido = true;
      renderConDatos(rutas, {
        repo: repo({ estadoDeRuleta: async () => ({ disponible: true, entrenamientos: 0, meta: 3, lunes: '2026-11-30', resultado: null, dePrueba: true }) }),
        ruta: '/jugador/carrera',
      });
      const panel = await screen.findByRole('region', { name: 'Celebraciones de prueba' });
      expect(within(panel).queryByRole('button', { name: /→ Bronce/ })).toBeNull();
      fireEvent.click(within(panel).getByRole('button', { name: 'Oro III 79 → Rojinegro 80' }));
      const celebracion = await screen.findByRole('dialog', { name: 'Tu carta subió de escalón' });
      expect(celebracion.querySelector('[data-escalon]')?.textContent).toBe('Rojinegro');
      expect(within(celebracion).getByRole('status').textContent).toContain('OVR 80');
    });

    it('los atributos de prueba dan exacto el OVR pedido en cada corte', () => {
      for (const n of [54, 55, 66, 67, 79, 80, 89, 90]) expect(calcularOvr(atributosDeOvr(n))).toBe(n);
    });

    it('una cuenta normal no ve las celebraciones de prueba', async () => {
      renderConDatos(rutas, { repo: repo(), ruta: '/jugador/carrera' });
      await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' });
      expect(screen.queryByRole('region', { name: 'Celebraciones de prueba' })).toBeNull();
    });
  });

  describe('«Del profe»', () => {
    it('sin reconocimientos, un texto amable y nada de listas', async () => {
      renderConDatos(rutas, { repo: repo(), ruta: '/jugador/carrera' });
      const bloque = await screen.findByRole('region', { name: 'Del profe' });
      expect(await within(bloque).findByText(/Cuando tu profe te reconozca algo en un entrenamiento, lo ves acá/)).toBeTruthy();
      expect(within(bloque).queryByRole('list')).toBeNull();
    });

    it('el reconocimiento del profe se ve como medalla', async () => {
      const lista: ReconocimientoPropio[] = [{ fecha: sumarDias(hoy, -2) as string, tipo: 'companerismo', mensaje: 'Ayudaste a un compañero nuevo' }];
      renderConDatos(rutas, { repo: repo({ misReconocimientos: async () => lista }), ruta: '/jugador/carrera' });
      const bloque = await screen.findByRole('region', { name: 'Del profe' });
      const medalla = (await within(bloque).findAllByRole('listitem'))[0];
      expect(medalla.hasAttribute('data-medalla')).toBe(true);
      expect(within(medalla).getByText('Compañerismo')).toBeTruthy();
    });

    it('con reconocimientos: fecha, tipo y mensaje, lo más nuevo primero y sin autor', async () => {
      const lista: ReconocimientoPropio[] = [
        { fecha: sumarDias(hoy, -9) as string, tipo: 'defensa', mensaje: null },
        { fecha: sumarDias(hoy, -2) as string, tipo: 'companerismo', mensaje: 'Ayudaste a un compañero nuevo' },
      ];
      renderConDatos(rutas, { repo: repo({ misReconocimientos: async () => lista }), ruta: '/jugador/carrera' });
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
      renderConDatos(rutas, { repo: repo({ misReconocimientos: sinConexion, miAsistencia: async () => asistencia([true, true, true]) }), ruta: '/jugador/carrera' });
      const bloque = await screen.findByRole('region', { name: 'Del profe' });
      expect(await within(bloque).findByText('No se pudieron cargar tus reconocimientos')).toBeTruthy();
      expect(await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' })).toBeTruthy();
      expect(await screen.findByText('ON FIRE')).toBeTruthy();
    });
  });

  it('«Cómo sube cada stat» explica las seis', async () => {
    renderConDatos(rutas, { repo: repo(), ruta: '/jugador/carrera' });
    const bloque = await screen.findByRole('region', { name: 'Cómo sube cada stat' });
    for (const nombre of ['Constancia', 'Técnica', 'Tiro', 'Táctica', 'Físico', 'Actitud']) {
      expect(within(bloque).getByText(nombre)).toBeTruthy();
    }
    expect(within(bloque).getAllByRole('listitem')).toHaveLength(6);
  });

  it('muestra puntos y racha en el header, bajo el título «Tu Carrera»', async () => {
    renderConDatos(rutas, {
      repo: repo({
        miAsistencia: async () => asistencia([true, true, true, true]),
        misPuntos: async () => ({ saldo: 35, movimientos: [{ fecha: '2026-11-17', motivo: 'presente', puntos: 5, tipo: null, prueba: null, racha: null }] }),
      }),
      ruta: '/jugador/carrera',
    });
    expect(await screen.findByRole('heading', { name: 'Tu Carrera' })).toBeTruthy();
    expect((await screen.findByLabelText('Puntos: 35')).textContent).toBe('35 pts');
    expect((await screen.findByLabelText('Racha: 4')).textContent).toBe('4');
  });

  it('marca ¡Cerca! arriba de 60 % hacia el +1, y sólo ahí', async () => {
    // Desde 40 un punto cuesta 1: .75 es 75 %; .5 es 50 %.
    const stats = { CON: 40, TEC: 40, TIR: 40, TAC: 40, FIS: 40, ACT: 40 };
    const actual = cartaInventada({ stats, xp: { CON: 0.75, TEC: 0.5, TIR: 0, TAC: 0, FIS: 0, ACT: 0 }, ovr: 40 });
    renderConDatos(rutas, { repo: repo({ actualizarMiCarta: async () => ({ actual, anterior: null }) }), ruta: '/jugador/carrera' });
    await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' });
    const bloque = screen.getByRole('region', { name: 'Cómo sube cada stat' });
    const items = within(bloque).getAllByRole('listitem');
    expect(within(items[0]).getByText('¡Cerca!')).toBeTruthy();
    expect(within(items[1]).queryByText('¡Cerca!')).toBeNull();
    expect(within(bloque).getAllByText('¡Cerca!')).toHaveLength(1);
  });

  it('la ayuda de una stat se abre con el ?', async () => {
    renderConDatos(rutas, { repo: repo(), ruta: '/jugador/carrera' });
    const bloque = await screen.findByRole('region', { name: 'Cómo sube cada stat' });
    expect(within(bloque).queryByRole('note')).toBeNull();
    const ayuda = within(bloque).getByRole('button', { name: 'Ayuda: Tiro' });
    expect(ayuda.getAttribute('aria-expanded')).toBe('false');
    await userEvent.click(ayuda);
    expect(ayuda.getAttribute('aria-expanded')).toBe('true');
    expect(within(bloque).getByRole('note').textContent).toBe('Sube con tu porcentaje en las sesiones de tiro.');
    await userEvent.click(ayuda);
    expect(within(bloque).queryByRole('note')).toBeNull();
  });

  it('«Mis gráficos» es una pestaña de Tu Carrera, a la vista junto a la carta', async () => {
    renderConDatos(rutas, { repo: repo(), ruta: '/jugador/carrera' });
    const lista = await screen.findByRole('tablist', { name: 'Secciones de Tu Carrera' });
    expect(within(lista).getByRole('tab', { name: 'Mi carta' }).getAttribute('aria-selected')).toBe('true');
    await userEvent.click(within(lista).getByRole('tab', { name: 'Mis gráficos' }));
    expect(await screen.findByText('Tu progreso arranca acá')).toBeTruthy();
    expect(screen.queryByRole('article', { name: /Carta de/ })).toBeNull();
  });

  it('/jugador/progreso abre Tu Carrera con los gráficos y deja resaltada su pestaña de la barra', async () => {
    renderConDatos(rutas, { repo: repo(), ruta: '/jugador/progreso' });
    const lista = await screen.findByRole('tablist', { name: 'Secciones de Tu Carrera' });
    expect(within(lista).getByRole('tab', { name: 'Mis gráficos' }).getAttribute('aria-selected')).toBe('true');
    const barra = screen.getByRole('navigation', { name: 'Menú del jugador' });
    expect(within(barra).getByRole('link', { name: 'Tu Carrera' }).getAttribute('aria-current')).toBe('page');
  });

  // Stickers, sobre y ruleta son de la Vitrina desde la gamificación visual (SPEC §3 y §4): lo que sigue sin estar es
  // comprar (eso es la Tienda, con su pestaña propia en la barra), compartir y compararse con otros.
  it('es personal: sin tienda, compartir ni ranking', async () => {
    renderConDatos(rutas, { repo: repo(), ruta: '/jugador/carrera' });
    await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' });
    const menu = screen.getByRole('navigation', { name: 'Menú del jugador' });
    expect(screen.queryAllByText(/tienda|compartir|ranking/i).filter((n) => !menu.contains(n))).toEqual([]);
  });

  it('si la carta no carga, avisa ahí y el resto de la pantalla se ve igual', async () => {
    renderConDatos(rutas, { repo: repo({ actualizarMiCarta: sinConexion, miAsistencia: async () => asistencia([true, true, true]) }), ruta: '/jugador/carrera' });
    expect(await screen.findByText('No se pudo cargar tu carta')).toBeTruthy();
    expect(screen.queryByRole('article', { name: 'Carta de Jugador de Ejemplo' })).toBeNull();
    expect(await screen.findByText('ON FIRE')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Del profe' })).toBeTruthy();
  });

  it('la barra de abajo sigue con sus seis destinos y «Tu Carrera» (la Vitrina) queda marcada', async () => {
    renderConDatos(rutas, { repo: repo(), ruta: '/jugador/carrera' });
    const menu = await screen.findByRole('navigation', { name: 'Menú del jugador' });
    expect(within(menu).getAllByRole('link').map((a) => a.textContent)).toEqual(['Inicio', 'Físico', 'Tu Carrera', 'Tienda', 'Jugadas', 'Recursos']);
    expect(within(menu).getByRole('link', { name: 'Tu Carrera' }).getAttribute('aria-current')).toBe('page');
  });
});

describe('carta que progresa', () => {
  const todas = (v: number) => ({ CON: v, TEC: v, TIR: v, TAC: v, FIS: v, ACT: v });
  const recordarVista = (stats: Record<string, number>) =>
    localStorage.setItem(claveDeUltimaCarta('j-1'), JSON.stringify({ lunes: '2026-11-16', stats }));
  const abrirCon = (actual: ReturnType<typeof cartaInventada>) =>
    renderConDatos(rutas, { repo: repo({ actualizarMiCarta: async () => ({ actual, anterior: null }) }), ruta: '/jugador/carrera' });
  const cartaDeLaPantalla = () => screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' });
  const celda = (carta: HTMLElement, abreviatura: string) => within(carta).getByText(abreviatura).closest('div') as HTMLElement;

  it('muestra la división y lo que falta', async () => {
    abrirCon(cartaInventada({ lunes: '2026-11-23', stats: todas(61), ovr: 61, calidad: 'plata', division: 2 }));
    const carta = await cartaDeLaPantalla();
    expect(within(carta).getByText('Plata II')).toBeTruthy();
    expect(screen.getByText('· Faltan 2 OVR para Plata III')).toBeTruthy();
  });

  it('en el último escalón no promete nada más', async () => {
    abrirCon(cartaInventada({ stats: todas(92), ovr: 92, calidad: 'leyenda', division: null }));
    await cartaDeLaPantalla();
    expect(screen.getByText('· Llegaste al escalón más alto')).toBeTruthy();
  });

  it('cada stat tiene su barrita hacia el próximo +1, con lo que cuesta ese punto', async () => {
    // Desde 55 un punto cuesta 2 semanas: con 1 de experiencia va por la mitad. Desde 40 cuesta 1: con .25, un cuarto.
    abrirCon(cartaInventada({ stats: { ...todas(40), CON: 55 }, xp: { ...todas(0), CON: 1, TEC: 0.25 }, ovr: 43 }));
    await cartaDeLaPantalla();
    const bloque = screen.getByRole('region', { name: 'Cómo sube cada stat' });
    expect(within(bloque).getAllByRole('progressbar')).toHaveLength(6);
    expect(within(bloque).getByRole('progressbar', { name: 'Constancia: avance hacia el próximo +1' }).getAttribute('aria-valuenow')).toBe('50');
    expect(within(bloque).getByRole('progressbar', { name: 'Técnica: avance hacia el próximo +1' }).getAttribute('aria-valuenow')).toBe('25');
    expect(within(bloque).getByRole('progressbar', { name: 'Tiro: avance hacia el próximo +1' }).getAttribute('aria-valuenow')).toBe('0');
  });

  it('anima sólo las stats que subieron, de a una y cambiando el número al terminar', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    recordarVista(todas(50));
    abrirCon(cartaInventada({ lunes: '2026-11-23', stats: { ...todas(50), CON: 51, TIR: 51 }, ovr: 50 }));
    const carta = await cartaDeLaPantalla();
    expect(screen.getByText('Se actualizó tu carta')).toBeTruthy();
    expect(screen.getByText('Constancia +1, Tiro +1')).toBeTruthy();

    // Arranca Constancia: todavía con su número viejo y su +1. Tiro espera, y las demás no se mueven.
    expect(within(celda(carta, 'CON')).getByText('50')).toBeTruthy();
    expect(within(celda(carta, 'CON')).getByText('+1')).toBeTruthy();
    expect(within(celda(carta, 'TIR')).getByText('50')).toBeTruthy();
    expect(within(celda(carta, 'TIR')).queryByText('+1')).toBeNull();
    expect(within(celda(carta, 'TEC')).queryByText('+1')).toBeNull();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(MS_POR_SUBIDA);
    });
    expect(within(celda(carta, 'CON')).getByText('51')).toBeTruthy();
    expect(within(celda(carta, 'CON')).queryByText('+1')).toBeNull();
    expect(within(celda(carta, 'TIR')).getByText('50')).toBeTruthy();
    expect(within(celda(carta, 'TIR')).getByText('+1')).toBeTruthy();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(MS_POR_SUBIDA);
    });
    expect(within(celda(carta, 'TIR')).getByText('51')).toBeTruthy();
    expect(within(carta).queryByText('+1')).toBeNull();
    expect(within(celda(carta, 'TEC')).getByText('50')).toBeTruthy();
  });

  it('sin cambios no anima ni avisa', async () => {
    recordarVista(todas(50));
    abrirCon(cartaInventada({ lunes: '2026-11-23', stats: todas(50), ovr: 50 }));
    const carta = await cartaDeLaPantalla();
    expect(screen.queryByText('Se actualizó tu carta')).toBeNull();
    expect(within(carta).queryByText(/^\+\d/)).toBeNull();
  });

  it('la primera vez en este celular no hay con qué comparar: no anima, y recuerda la carta para la próxima', async () => {
    abrirCon(cartaInventada({ lunes: '2026-11-23', stats: { ...todas(50), CON: 52 }, ovr: 50 }));
    const carta = await cartaDeLaPantalla();
    expect(screen.queryByText('Se actualizó tu carta')).toBeNull();
    expect(within(carta).queryByText(/^\+\d/)).toBeNull();
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem(claveDeUltimaCarta('j-1')) ?? 'null')).toEqual({ lunes: '2026-11-23', stats: { ...todas(50), CON: 52 } }),
    );
  });

  it('después de verla, la próxima vez ya no anima', async () => {
    recordarVista(todas(50));
    const { unmount } = abrirCon(cartaInventada({ lunes: '2026-11-23', stats: { ...todas(50), CON: 51 }, ovr: 50 }));
    await cartaDeLaPantalla();
    expect(screen.getByText('Se actualizó tu carta')).toBeTruthy();
    await waitFor(() => expect(JSON.parse(localStorage.getItem(claveDeUltimaCarta('j-1')) ?? 'null').stats.CON).toBe(51));
    unmount();
    abrirCon(cartaInventada({ lunes: '2026-11-23', stats: { ...todas(50), CON: 51 }, ovr: 50 }));
    await cartaDeLaPantalla();
    expect(screen.queryByText('Se actualizó tu carta')).toBeNull();
  });

  it('reducir movimiento: sin animación, sólo el texto y los números nuevos', async () => {
    ajustes.reducido = true;
    recordarVista(todas(50));
    abrirCon(cartaInventada({ lunes: '2026-11-23', stats: { ...todas(50), CON: 51 }, ovr: 50 }));
    const carta = await cartaDeLaPantalla();
    expect(screen.getByText('Se actualizó tu carta')).toBeTruthy();
    expect(screen.getByText('Constancia +1')).toBeTruthy();
    expect(within(celda(carta, 'CON')).getByText('51')).toBeTruthy();
    expect(within(carta).queryByText('+1')).toBeNull();
    expect(carta.querySelector('[data-destello]')).toBeNull();
  });

  it('un cambio de división se cuenta con palabras (el marco cambia en la carta)', async () => {
    ajustes.reducido = true;
    recordarVista(todas(58));
    abrirCon(
      cartaInventada({ lunes: '2026-11-23', stats: { CON: 60, TEC: 60, TIR: 59, TAC: 58, FIS: 58, ACT: 58 }, ovr: 59, calidad: 'plata', division: 2 }),
    );
    // Cruzó un corte: primero sale la celebración. Con movimiento reducido, el OVR nuevo de entrada.
    const celebracion = await screen.findByRole('dialog', { name: 'Tu carta subió de escalón' });
    expect(within(celebracion).getByRole('status').textContent).toContain('Tu carta ya es Plata II, con OVR 59');
    fireEvent.click(within(celebracion).getByRole('button', { name: 'SEGUIR ENTRENANDO' }));
    const carta = await cartaDeLaPantalla();
    expect(screen.getByText('Pasaste a Plata II')).toBeTruthy();
    expect(screen.getByText('Constancia +2, Técnica +2, Tiro +1')).toBeTruthy();
    expect(carta.getAttribute('data-rareza')).toBe('plata');
    expect(carta.getAttribute('data-division')).toBe('2');
  });

  it('subir de calidad celebra sin sobre', async () => {
    // Con movimiento reducido el OVR nuevo sale de entrada y no hay confetti (jsdom no dibuja canvas).
    ajustes.reducido = true;
    recordarVista(todas(53));
    abrirCon(cartaInventada({ lunes: '2026-11-23', stats: todas(56), ovr: 56, calidad: 'plata', division: 1 }));
    const celebracion = await screen.findByRole('dialog', { name: 'Tu carta subió de escalón' });
    // El escalón nuevo y el OVR que cuenta hasta el nuevo; nada de sobre que rasgar ni imagen de sobre.
    expect(celebracion.querySelector('[data-escalon]')?.textContent).toBe('Plata I');
    expect(within(celebracion).getByText('+3')).toBeTruthy();
    expect(within(celebracion).getByRole('status').textContent).toContain('OVR 56');
    expect(within(celebracion).queryByRole('button', { name: 'Abrir' })).toBeNull();
    expect(celebracion.querySelector('.vt-sobre')).toBeNull();
    expect(within(celebracion).getByRole('button', { name: 'SEGUIR ENTRENANDO' })).toBeTruthy();
  });

  it('ofrece abrir el sobre de hito', async () => {
    const abrirSobre = vi.fn(async () => ({
      id: 's-hito',
      calidad: 'plata' as const,
      conSuerte: false,
      yaAbierto: false,
      premios: [{ tipo: 'sticker' as const, id: 'volcada', variante: 'normal' as const, rareza: 'raro' as const, repetido: false, puntos: 0 }],
    }));
    renderConDatos(rutas, {
      repo: repo({
        misSobres: async () => ({
          sinAbrir: [
            { id: 's-ruleta', calidad: 'bronce', origen: 'ruleta', creadoEn: '2026-12-01T12:00:00Z' },
            { id: 's-hito', calidad: 'plata', origen: 'hito', creadoEn: '2026-12-01T12:00:00Z' },
          ],
          suerte: 0,
        }),
        abrirSobre,
      }),
      ruta: '/jugador/carrera',
    });
    // Sólo el de hito se ofrece acá (el de la ruleta espera en la Tienda).
    const aviso = await screen.findByText('Ganaste un Sobre Plata: abrilo');
    fireEvent.click(within(aviso.closest('[data-sobre-de-hito]') as HTMLElement).getByRole('button', { name: 'Abrir' }));
    const hoja = await screen.findByRole('dialog', { name: 'Abrir sobre' });
    expect(hoja).toBeTruthy();
    expect(screen.queryByText(/Sobre Bronce: abrilo/)).toBeNull();
  });

  it('sin sobre de hito no hay aviso', async () => {
    renderConDatos(rutas, {
      repo: repo({ misSobres: async () => ({ sinAbrir: [{ id: 's-1', calidad: 'oro', origen: 'tienda', creadoEn: '2026-12-01T12:00:00Z' }], suerte: 0 }) }),
      ruta: '/jugador/carrera',
    });
    await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' });
    expect(document.querySelector('[data-sobre-de-hito]')).toBeNull();
  });

  it('el título elegido va bajo el nombre en la carta y en el encabezado', async () => {
    renderConDatos(rutas, {
      repo: repo({
        miColeccion: async () => ({
          stickers: [], fondos: [], fondosCarta: ['fuego'], titulos: ['clutch'], holo: [],
          escenario: { fondo: null, carta: null, stickers: [], titulo: 'clutch', fondoCarta: 'fuego' },
        }),
      }),
      ruta: '/jugador/carrera',
    });
    const carta = await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' });
    expect(carta.querySelector('[data-cinta="titulo"]')?.textContent).toBe('Clutch');
    expect(carta.querySelector('[data-imagen-de-fondo]')?.getAttribute('src')).toBe('/public/fondos-carta/fuego.webp');
    expect(document.querySelector('[data-titulo-del-encabezado]')?.textContent).toBe('Clutch');
  });

  it('el sobre sale una sola vez por cruce', async () => {
    ajustes.reducido = true;
    recordarVista(todas(58));
    const nueva = cartaInventada({ lunes: '2026-11-23', stats: { CON: 60, TEC: 60, TIR: 59, TAC: 58, FIS: 58, ACT: 58 }, ovr: 59, calidad: 'plata', division: 2 });
    abrirCon(nueva);
    expect(await screen.findByRole('dialog', { name: 'Tu carta subió de escalón' })).toBeTruthy();
    // Al volver a entrar, la última carta vista ya es la nueva: no hay cruce que festejar.
    cleanup();
    abrirCon(nueva);
    await cartaDeLaPantalla();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('edición especial muestra su etiqueta', async () => {
    abrirCon(cartaInventada({ lunes: '2026-11-23', edicion: 'en_llamas' }));
    const carta = await cartaDeLaPantalla();
    expect(within(carta).getByText('En llamas')).toBeTruthy();
    expect(carta.getAttribute('data-edicion')).toBe('en_llamas');
  });

  it('sin edición no hay etiqueta ni marco especial', async () => {
    abrirCon(cartaInventada({ lunes: '2026-11-23', edicion: null }));
    const carta = await cartaDeLaPantalla();
    expect(carta.getAttribute('data-edicion')).toBeNull();
    expect(carta.querySelector('[data-etiqueta-de-edicion]')).toBeNull();
  });
});

describe('puntos en la Vitrina', () => {
  const abrirConPuntos = (misPuntos: Repositorio['misPuntos']) => renderConDatos(rutas, { repo: repo({ misPuntos }), ruta: '/jugador/carrera' });
  const bloque = async () => within(await screen.findByRole('region', { name: 'Cómo ganaste puntos' }));

  it('saldo y movimientos: el saldo grande y «Cómo los ganaste» con las líneas de la spec, sin autor', async () => {
    abrirConPuntos(async () => ({
      saldo: 120,
      movimientos: [
        { fecha: '2026-11-28', motivo: 'reconocimiento', puntos: 10, tipo: 'defensa', prueba: null, racha: null },
        { fecha: '2026-11-27', motivo: 'racha', puntos: 15, tipo: null, prueba: null, racha: 5 },
        { fecha: '2026-11-20', motivo: 'marca_personal', puntos: 15, tipo: null, prueba: 'sprint', racha: null },
        { fecha: '2026-11-18', motivo: 'volvio_de_lesion', puntos: 20, tipo: null, prueba: null, racha: null },
        { fecha: '2026-11-17', motivo: 'presente', puntos: 5, tipo: null, prueba: null, racha: null },
      ],
    }));
    const puntos = await bloque();
    // El saldo va en la insignia del header, no en el bloque.
    expect(await screen.findByLabelText('Puntos: 120')).toBeTruthy();
    const lista = puntos.getByRole('list', { name: 'Cómo los ganaste' });
    expect(within(lista).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '+10 · Defensa · 28/11',
      '+15 · Racha de 5 · 27/11',
      '+15 · Marca personal en sprint · 20/11',
      '+20 · Volviste · 18/11',
      '+5 · Viniste a entrenar · 17/11',
    ]);
    // Ni autor ni qué lesión: sólo las líneas de arriba.
    expect(puntos.queryByText(/profe|lesi[oó]n|rodilla|tobillo/i)).toBeNull();
  });

  it('sin puntos muestra el vacío amable, y no un «0 pts» ni una lista', async () => {
    abrirConPuntos(async () => ({ saldo: 0, movimientos: [] }));
    const puntos = await bloque();
    expect(await puntos.findByText('Todavía no ganaste puntos: venir a entrenar ya suma.')).toBeTruthy();
    expect(puntos.queryByText(/pts?$/)).toBeNull();
    expect(puntos.queryByRole('list')).toBeNull();
  });

  it('si los puntos no cargan, avisa ahí y el resto de la pantalla se ve igual', async () => {
    abrirConPuntos(sinConexion);
    const puntos = await bloque();
    expect(await puntos.findByText('No se pudieron cargar tus puntos')).toBeTruthy();
    expect(await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Del profe' })).toBeTruthy();
  });

  it('quien no es jugador con cuenta (null) no ve el bloque con un saldo inventado', async () => {
    abrirConPuntos(async () => null);
    const puntos = await bloque();
    await waitFor(() => expect(puntos.queryByRole('list')).toBeNull());
    expect(puntos.queryByText(/pts?$/)).toBeNull();
    expect(puntos.queryByText(/Todavía no ganaste/)).toBeNull();
  });
});

describe('Inicio → «Tu Carrera»', () => {
  it('la tarjeta de Tu Carrera lleva al jugador a su carta: muestra OVR, calidad y cuánto falta', async () => {
    const u = userEvent.setup();
    const actual = cartaInventada({
      lunes: '2026-11-23',
      stats: { CON: 58, TEC: 56, TIR: 55, TAC: 57, FIS: 55, ACT: 56 },
      ovr: 56,
      calidad: 'plata',
      division: 1,
    });
    const { router } = renderConDatos(rutas, { repo: repo({ actualizarMiCarta: async () => ({ actual, anterior: null }) }), ruta: '/jugador/inicio' });
    const tarjeta = await screen.findByRole('link', { name: /Tu Carrera.+/ });
    expect(await within(tarjeta).findByText('Plata')).toBeTruthy();
    expect(within(tarjeta).getByText('56')).toBeTruthy();
    expect(within(tarjeta).getByText(/Faltan \d+ OVR para /)).toBeTruthy();
    await u.click(tarjeta);
    await waitFor(() => expect(router.state.location.pathname).toBe('/jugador/carrera'));
    expect(await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' })).toBeTruthy();
  });

  it('si la carta no se puede leer, la tarjeta dice «Sin medir» y igual lleva a la Vitrina', async () => {
    const u = userEvent.setup();
    const { router } = renderConDatos(rutas, { repo: repo({ actualizarMiCarta: sinConexion }), ruta: '/jugador/inicio' });
    const tarjeta = await screen.findByRole('link', { name: /Tu Carrera.+/ });
    expect(await within(tarjeta).findByText('Sin medir')).toBeTruthy();
    await u.click(tarjeta);
    await waitFor(() => expect(router.state.location.pathname).toBe('/jugador/carrera'));
  });
});

describe('foto de la carta', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    olvidarSoporteDeWebp();
  });

  const abrirConFoto = (piso: Partial<Repositorio>) => renderConDatos(rutas, { repo: repo(piso), ruta: '/jugador/carrera' });
  const bloque = async () => within(await screen.findByRole('region', { name: 'Tu foto' }));
  const conUrlsDeBlob = () => {
    const crear = vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:foto-de-ejemplo');
    return crear;
  };

  it('sin foto: ofrece subirla y la carta muestra las iniciales', async () => {
    abrirConFoto({});
    const foto = await bloque();
    expect(await foto.findByText('Todavía no subiste una foto: tu carta muestra tus iniciales.')).toBeTruthy();
    expect(foto.getByRole('button', { name: 'Subir mi foto' })).toBeTruthy();
    const carta = await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' });
    expect(carta.querySelector('[data-foto]')).toBeNull();
  });

  it('con foto: la baja de la base y la muestra en la carta, sin pedir nada si no tiene', async () => {
    conUrlsDeBlob();
    const bajarFoto = vi.fn<Repositorio['bajarFoto']>(async () => new Blob(['x'], { type: 'image/webp' }));
    abrirConFoto({ miFotoDeCarta: async () => ({ tieneFoto: true, subidaEn: '2026-11-29T15:00:00Z', proximoCambio: '2027-05-28' }), bajarFoto });
    const carta = await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' });
    await waitFor(() => expect(carta.querySelector('img[data-foto]')?.getAttribute('src')).toBe('blob:foto-de-ejemplo'));
    expect(bajarFoto).toHaveBeenCalledWith('c-1', 'j-1');
    cleanup();
    const sinFoto = vi.fn<Repositorio['bajarFoto']>(async () => null);
    abrirConFoto({ bajarFoto: sinFoto });
    await bloque();
    expect(sinFoto).not.toHaveBeenCalled();
  });

  it('con foto y sin poder cambiarla todavía, el bloque no aparece (ni aviso fijo ni botón)', async () => {
    conUrlsDeBlob();
    abrirConFoto({ miFotoDeCarta: async () => ({ tieneFoto: true, subidaEn: '2026-11-29T15:00:00Z', proximoCambio: '2027-05-28' }), bajarFoto: async () => new Blob(['x'], { type: 'image/webp' }) });
    const carta = await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' });
    await waitFor(() => expect(carta.querySelector('img[data-foto]')).not.toBeNull());
    expect(screen.queryByRole('region', { name: 'Tu foto' })).toBeNull();
    expect(screen.queryByText(/Podés cambiarla/)).toBeNull();
    expect(screen.queryByRole('button', { name: /Subir mi foto|Cambiar mi foto/ })).toBeNull();
  });

  it('pasado el plazo, o si el profe la sacó, la puede cambiar en el momento', async () => {
    conUrlsDeBlob();
    abrirConFoto({ miFotoDeCarta: async () => ({ tieneFoto: true, subidaEn: '2026-01-01T15:00:00Z', proximoCambio: null }), bajarFoto: async () => new Blob(['x'], { type: 'image/webp' }) });
    expect(await (await bloque()).findByRole('button', { name: 'Cambiar mi foto' })).toBeTruthy();
  });

  it('quién la ve se explica detrás del «?», no como texto fijo, y no hay forma de compartirla', async () => {
    abrirConFoto({});
    const foto = await bloque();
    const frase = 'Sólo la ven tu profe y vos. Si no corresponde, tu profe la puede sacar y subís otra.';
    await foto.findByRole('button', { name: 'Subir mi foto' });
    expect(screen.queryByText(frase)).toBeNull();
    await userEvent.click(foto.getByRole('button', { name: 'Ayuda: Tu foto' }));
    expect(await screen.findByText(frase)).toBeTruthy();
  });

  it('subir abre la hoja con el armado de la foto', async () => {
    const canvas = instalarCanvasFalso();
    abrirConFoto({});
    await userEvent.click(await (await bloque()).findByRole('button', { name: 'Subir mi foto' }));
    expect(await screen.findByRole('heading', { name: 'Tu foto para la carta' })).toBeTruthy();
    expect(screen.getByText(/Nada de fotos de otra persona, de un grupo ni de un documento/)).toBeTruthy();
    canvas.restaurar();
  });

  it('si el estado de la foto no carga, avisa ahí y el resto se ve igual', async () => {
    abrirConFoto({ miFotoDeCarta: sinConexion });
    expect(await screen.findByText('No se pudo cargar el estado de tu foto')).toBeTruthy();
    expect(await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Del profe' })).toBeTruthy();
  });
});
