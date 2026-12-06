import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { desmarcarSesionCerrada } from '../../datos/errores';
import { renderConDatos, repositorioInventado } from '../../datos/renderDePrueba';
import type { AperturaDeSobre, Compra, EstadoDeTienda, FichaDeJugador, MisSobres, ProtectorUsado, Repositorio } from '../../datos/repositorio';
import { rutas } from '../../rutas';

// Sin animaciones ni confeti: el sobre abre con un fundido y las pruebas no esperan vuelos.
vi.mock('../../vitrina/useMovimientoReducido', () => ({ useMovimientoReducido: () => true }));
vi.mock('../../vitrina/confeti', () => ({ lanzarConfeti: vi.fn(async () => {}), frenarConfeti: vi.fn() }));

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

const tienda = (cambios: Partial<EstadoDeTienda> = {}): EstadoDeTienda => ({
  saldo: 100,
  protectores: 1,
  maxProtectores: 2,
  faltasCubribles: [],
  buffs: [
    { tipo: 'suerte_epica_x2', hasta: null, sobresRestantes: 2 },
    { tipo: 'puntos_x2', hasta: '2026-12-15T02:00:00Z', sobresRestantes: null },
  ],
  sobresSinAbrir: 1,
  rotacion: [
    { tipo: 'fondo', id: 'estadio', variante: 'normal', rareza: 'raro', precio: 50, loTenes: false },
    { tipo: 'titulo', id: 'clutch', variante: 'normal', rareza: 'epico', precio: 80, loTenes: true },
    { tipo: 'sticker', id: 'volcada', variante: 'normal', rareza: 'raro', precio: 50, loTenes: false },
    { tipo: 'sticker', id: 'corona', variante: 'holo', rareza: 'legendario', precio: 120, loTenes: false },
  ],
  sobres: [
    { calidad: 'bronce', precio: 40 },
    { calidad: 'plata', precio: 80 },
    { calidad: 'oro', precio: 150 },
    { calidad: 'club', precio: 260 },
    { calidad: 'leyenda', precio: 450 },
  ],
  protector: { precio: 60, max: 2 },
  lunes: '2026-11-30',
  cierraEn: '2099-12-07T03:00:00Z',
  dePrueba: false,
  ...cambios,
});

const sobres: MisSobres = { sinAbrir: [{ id: 's-1', calidad: 'plata', origen: 'ruleta', creadoEn: '2026-12-01T12:00:00Z' }], suerte: 2 };

const apertura = (cambios: Partial<AperturaDeSobre> = {}): AperturaDeSobre => ({
  id: 's-1',
  calidad: 'plata',
  premios: [
    { tipo: 'sticker', id: 'volcada', variante: 'normal', rareza: 'raro', repetido: false, puntos: 0 },
    { tipo: 'titulo', id: 'clutch', variante: 'normal', rareza: 'epico', repetido: false, puntos: 0 },
    { tipo: 'sticker', id: 'tablero', variante: 'normal', rareza: 'comun', repetido: true, puntos: 5 },
  ],
  conSuerte: false,
  yaAbierto: false,
  ...cambios,
});

const compra = (cambios: Partial<Compra> = {}): Compra => ({ tipo: 'sobre', id: 'bronce', variante: 'normal', precio: 40, sobre: 's-9', saldo: 60, dePrueba: false, ...cambios });

const repo = (piso: Partial<Repositorio> = {}) =>
  repositorioInventado({ obtenerMiFicha: async () => ficha, estadoDeTienda: async () => tienda(), misSobres: async () => sobres, ...piso });

const entrar = async (piso: Partial<Repositorio> = {}) => {
  renderConDatos(rutas, { repo: repo(piso), ruta: '/jugador/tienda' });
  return screen.findByRole('region', { name: 'Tu billetera' });
};

describe('Tienda del jugador', () => {
  it('la billetera muestra puntos, protectores, cada buff y los sobres por abrir', async () => {
    const billetera = await entrar();
    expect(within(billetera).getByText('100')).toBeTruthy();
    expect(within(billetera).getByText('1/2')).toBeTruthy();
    const buffs = within(billetera).getByRole('list', { name: 'Buffs activos' });
    expect(within(buffs).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Suerte Épica x2 · quedan 2 sobres',
      'Puntos x2 hasta el lun 14/12',
    ]);
    expect(await within(billetera).findByRole('button', { name: 'Abrir Sobre Plata' })).toBeTruthy();
  });

  it('está en la barra del jugador y queda marcada', async () => {
    await entrar();
    const menu = screen.getByRole('navigation', { name: 'Menú del jugador' });
    expect(within(menu).getByRole('link', { name: 'Tienda' }).getAttribute('aria-current')).toBe('page');
  });

  it('la rotación trae sus 4 ítems con el contador hasta el lunes; lo que ya tiene no se compra', async () => {
    await entrar();
    const rotacion = screen.getByRole('region', { name: 'Esta semana' });
    expect(within(rotacion).getAllByRole('listitem')).toHaveLength(4);
    expect(within(rotacion).getByText(/Cambia en/)).toBeTruthy();
    expect(within(rotacion).getByText('Ya lo tenés')).toBeTruthy();
    expect(within(rotacion).queryByRole('button', { name: 'Comprar Clutch' })).toBeNull();
    expect(within(rotacion).getByRole('button', { name: 'Comprar Corona MVP holo' })).toBeTruthy();
  });

  it('sin saldo el botón queda apagado y dice cuánto falta', async () => {
    await entrar();
    const leyenda = screen.getByRole('button', { name: 'Comprar Sobre Leyenda' }) as HTMLButtonElement;
    expect(leyenda.disabled).toBe(true);
    expect(screen.getByText(/Te faltan/, { selector: `[id="${leyenda.getAttribute('aria-describedby')}"]` }).textContent).toBe('Te faltan 350 puntos');
    expect((screen.getByRole('button', { name: 'Comprar Sobre Bronce' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('comprar un sobre lo deja para abrir y ofrece abrirlo ahí mismo', async () => {
    const comprar = vi.fn(async () => compra());
    const abrirSobre = vi.fn(async () => apertura({ id: 's-9', calidad: 'bronce' }));
    await entrar({ comprar, abrirSobre });
    fireEvent.click(screen.getByRole('button', { name: 'Comprar Sobre Bronce' }));
    expect(await screen.findByText('¡Sobre Bronce comprado!')).toBeTruthy();
    expect(comprar).toHaveBeenCalledWith({ tipo: 'sobre', id: 'bronce' });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir ahora' }));
    const hoja = await screen.findByRole('dialog');
    fireEvent.click(within(hoja).getByRole('button', { name: 'Abrir' }));
    await waitFor(() => expect(abrirSobre).toHaveBeenCalledWith('s-9'));
    expect(await within(hoja).findByRole('button', { name: 'Dar vuelta la carta 3' })).toBeTruthy();
  });

  it('un sobre comprado se puede guardar para después: el aviso se va y queda en «Para abrir»', async () => {
    await entrar({ comprar: vi.fn(async () => compra()) });
    fireEvent.click(screen.getByRole('button', { name: 'Comprar Sobre Bronce' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar para después' }));
    expect(screen.queryByText('¡Sobre Bronce comprado!')).toBeNull();
  });

  it('comprar un escenario avisa con su imagen y lleva a equiparlo en Tu Carrera, marcado como nuevo', async () => {
    localStorage.removeItem('vitrina:nuevos');
    await entrar({ comprar: vi.fn(async () => compra({ tipo: 'fondo', id: 'estadio', sobre: null })) });
    const rotacion = screen.getByRole('region', { name: 'Esta semana' });
    // El escenario cubre su tarjeta con la imagen real; el subtítulo es una placa.
    expect(rotacion.querySelector('[data-oferta="fondo"] img')?.getAttribute('src')).toBe('/public/escenarios/noche-de-final.webp');
    expect(rotacion.querySelector('[data-oferta="titulo"] [data-placa-de-titulo]')?.textContent).toMatch(/Clutch/);
    fireEvent.click(within(rotacion).getByRole('button', { name: 'Comprar Noche de final' }));
    expect(await screen.findByText('¡Noche de final es tuyo!')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Equipar ahora' }).getAttribute('href')).toBe('/jugador/carrera?personalizar=escenario');
    expect(localStorage.getItem('vitrina:nuevos')).toContain('fondo:estadio');
    localStorage.removeItem('vitrina:nuevos');
  });

  it('un error con código se cuenta en palabras', async () => {
    await entrar({ comprar: async () => Promise.reject(new Error('SALDO_INSUFICIENTE')) });
    fireEvent.click(screen.getByRole('button', { name: 'Comprar Sobre Bronce' }));
    expect((await screen.findByRole('alert')).textContent).toBe('No te alcanzan los puntos para esto.');
  });

  it('el ? de un sobre muestra sus probabilidades por rareza', async () => {
    await entrar();
    fireEvent.click(screen.getByRole('button', { name: 'Probabilidades del Sobre Bronce' }));
    const hoja = await screen.findByRole('dialog');
    const filas = within(hoja).getAllByRole('row').slice(1).map((f) => [...f.children].map((c) => c.textContent));
    expect(filas[0]).toEqual(['Común', '75 %', expect.stringMatching(/ %$/)]);
    expect(filas[3]![1]).toBe('1 %');
  });

  it('el protector con el tope lleno no se compra', async () => {
    await entrar({ estadoDeTienda: async () => tienda({ protectores: 2 }) });
    expect(screen.getByText('Tenés el máximo')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Comprar Protector de racha' })).toBeNull();
  });

  describe('protector en una falta', () => {
    const usado = (cambios: Partial<ProtectorUsado> = {}): ProtectorUsado => ({ fecha: '2026-12-01', protectores: 0, puntos: 0, dePrueba: false, ...cambios });

    it('usa un protector en una falta, con confirmación, y cuenta el resultado', async () => {
      const usarProtector = vi.fn(async () => usado({ puntos: 15 }));
      await entrar({ estadoDeTienda: async () => tienda({ faltasCubribles: ['2026-12-01'] }), usarProtector });
      fireEvent.click(screen.getByRole('button', { name: 'Usar protector en la falta del mar 01/12' }));
      expect(screen.getByText(/Gastás un protector/)).toBeTruthy();
      expect(usarProtector).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Sí, cubrir' }));
      await waitFor(() => expect(usarProtector).toHaveBeenCalledWith('2026-12-01'));
      expect((await screen.findByRole('status')).textContent).toBe(
        'Listo: la falta del mar 01/12 quedó cubierta y tu racha sigue. Sumaste 15 puntos de racha.',
      );
    });

    it('cancelar no gasta nada', async () => {
      const usarProtector = vi.fn(async () => usado());
      await entrar({ estadoDeTienda: async () => tienda({ faltasCubribles: ['2026-12-01'] }), usarProtector });
      fireEvent.click(screen.getByRole('button', { name: 'Usar protector en la falta del mar 01/12' }));
      fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
      expect(screen.getByRole('button', { name: 'Usar protector en la falta del mar 01/12' })).toBeTruthy();
      expect(usarProtector).not.toHaveBeenCalled();
    });

    it('sin protector guardado el botón queda apagado y dice por qué', async () => {
      await entrar({ estadoDeTienda: async () => tienda({ protectores: 0, faltasCubribles: ['2026-12-01'] }) });
      const boton = screen.getByRole('button', { name: 'Usar protector en la falta del mar 01/12' }) as HTMLButtonElement;
      expect(boton.disabled).toBe(true);
      expect(screen.getByText(/Necesitás un protector guardado/, { selector: `[id="${boton.getAttribute('aria-describedby')}"]` })).toBeTruthy();
    });

    it('un error de la base se cuenta en palabras', async () => {
      await entrar({
        estadoDeTienda: async () => tienda({ faltasCubribles: ['2026-12-01'] }),
        usarProtector: async () => Promise.reject(new Error('YA_CUBIERTO')),
      });
      fireEvent.click(screen.getByRole('button', { name: 'Usar protector en la falta del mar 01/12' }));
      fireEvent.click(screen.getByRole('button', { name: 'Sí, cubrir' }));
      expect((await screen.findByRole('alert')).textContent).toBe('Esa falta ya está cubierta.');
    });

    it('sin faltas para cubrir no aparece la lista', async () => {
      await entrar();
      expect(screen.queryByText('Faltas de esta semana que podés cubrir')).toBeNull();
    });
  });

  describe('cuenta de prueba', () => {
    it('una cuenta normal no ve el modo prueba', async () => {
      await entrar();
      expect(screen.queryByText('Modo prueba')).toBeNull();
    });

    it('abre al instante cualquier calidad, con suerte, y comprar no pide saldo', async () => {
      const abrirSobreDePrueba = vi.fn(async () => apertura({ id: null, calidad: 'leyenda', conSuerte: true, dePrueba: true }));
      await entrar({ estadoDeTienda: async () => tienda({ dePrueba: true, saldo: 0 }), abrirSobreDePrueba });
      expect((screen.getByRole('button', { name: 'Comprar Sobre Leyenda' }) as HTMLButtonElement).disabled).toBe(false);
      fireEvent.click(screen.getByText('Modo prueba'));
      fireEvent.change(screen.getByRole('combobox', { name: 'Calidad' }), { target: { value: 'leyenda' } });
      fireEvent.click(screen.getByRole('checkbox', { name: 'Con Suerte Épica x2' }));
      fireEvent.click(screen.getByRole('button', { name: 'Abrir de prueba' }));
      const hoja = await screen.findByRole('dialog');
      fireEvent.click(within(hoja).getByRole('button', { name: 'Abrir' }));
      await waitFor(() => expect(abrirSobreDePrueba).toHaveBeenCalledWith('leyenda', true));
    });
  });
});
