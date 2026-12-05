import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { stickersDeEscenarioValidos } from '@datos/coleccion.js';
import { EditorDeEscenario } from './EditorDeEscenario';
import { STICKERS } from './catalogo';
import { enElCorazon } from './escenarioLibre';
import type { EscenarioDelJugador, MiColeccion, StickerEnEscenario } from '../datos/repositorio';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const PEGADO: StickerEnEscenario = { instanceId: 'p-1', stickerId: 'triple', xPct: 8, yPct: 50, rotation: 5, scale: 1, zIndex: 1 };

const coleccion = (escenario: EscenarioDelJugador = { fondo: null, carta: null, stickers: [] }): MiColeccion => ({
  stickers: ['zapatillas', 'triple'],
  fondos: ['parquet'],
  escenario,
});

const editor = (props: Partial<Parameters<typeof EditorDeEscenario>[0]> = {}) => {
  const alGuardar = vi.fn<(escenario: EscenarioDelJugador) => Promise<unknown>>(async () => {});
  const alTerminar = vi.fn();
  render(<EditorDeEscenario coleccion={coleccion()} carta={<div />} alGuardar={alGuardar} alTerminar={alTerminar} {...props} />);
  return { alGuardar, alTerminar };
};

const guardado = async (alGuardar: Mock<(escenario: EscenarioDelJugador) => Promise<unknown>>) => {
  fireEvent.click(screen.getByRole('button', { name: 'Guardar diseño' }));
  await waitFor(() => expect(alGuardar).toHaveBeenCalled());
  return alGuardar.mock.calls[0]![0];
};

// jsdom no tiene layout: el escenario mide 1000 × 1000 px, así 10 px = 1 % y las cuentas del arrastre son directas.
const medirEscenario = () =>
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, left: 0, top: 0, right: 1000, bottom: 1000, width: 1000, height: 1000, toJSON: () => ({}) });

const arrastrar = (el: HTMLElement, desde: [number, number], hasta: [number, number]) => {
  fireEvent.pointerDown(el, { pointerId: 1, pointerType: 'touch', button: 0, clientX: desde[0], clientY: desde[1] });
  fireEvent.pointerMove(el, { pointerId: 1, pointerType: 'touch', clientX: hasta[0], clientY: hasta[1] });
  fireEvent.pointerUp(el, { pointerId: 1, pointerType: 'touch', clientX: hasta[0], clientY: hasta[1] });
};

describe('EditorDeEscenario', () => {
  it('el cajón muestra todo el catálogo: lo suyo para pegar y el resto con candado', () => {
    editor();
    expect(screen.getByRole('button', { name: 'Pegar Zapatillas' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pegar Triple' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Corona MVP, bloqueado: sale en la Ruleta semanal/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Tablero roto, bloqueado: se gana con un logro/ })).toBeTruthy();
    // El panel de «Todos» trae el catálogo entero (67 desde 0082).
    expect(screen.getAllByRole('button', { name: /^(Pegar |.+, bloqueado)/ })).toHaveLength(STICKERS.length);
    expect(screen.getAllByRole('radio', { name: /fondo|Parquet/i }).map((r) => r.closest('label')?.textContent)).toEqual(['Sin fondo', 'Parquet clásico']);
  });

  it('tocar uno del cajón lo pega en un lugar libre, apenas girado, y se guarda en coordenadas libres', async () => {
    const { alGuardar, alTerminar } = editor();
    fireEvent.click(screen.getByLabelText('Parquet clásico'));
    fireEvent.click(screen.getByRole('button', { name: 'Pegar Triple' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pegar Zapatillas' }));
    expect(screen.getAllByRole('button', { name: /, pegado$/ })).toHaveLength(2);
    const escenario = await guardado(alGuardar);
    expect(alTerminar).toHaveBeenCalled();
    expect(escenario.fondo).toBe('parquet');
    expect(escenario.stickers.map((p) => p.stickerId)).toEqual(['triple', 'zapatillas']);
    expect(stickersDeEscenarioValidos(escenario.stickers)).toBe(true);
    for (const p of escenario.stickers) {
      expect(Math.abs(p.rotation)).toBeLessThanOrEqual(10);
      expect(enElCorazon(p.xPct, p.yPct, p.scale)).toBe(false);
    }
  });

  it('el cajón marca los holo', () => {
    editor({ coleccion: { ...coleccion(), stickers: ['zapatillas', 'triple', 'jumpman'], holo: ['jumpman'] } });
    const holo = screen.getByRole('button', { name: 'Pegar Jumpman, lo tenés en holo' });
    expect(holo.querySelector('[data-holo] svg')).toBeTruthy();
    expect(holo.querySelector('.sticker-holo img')?.getAttribute('alt')).toBe('Jumpman holo');
    expect(screen.getByRole('button', { name: 'Pegar Triple' }).querySelector('[data-holo]')).toBeNull();
    // Uno de la NBA que no tiene dice que sale en sobres.
    expect(screen.getByRole('button', { name: /^Chicago Bulls, bloqueado: sale en los sobres y en la Tienda/ })).toBeTruthy();
  });

  it('pega la versión holo y la guarda', async () => {
    const { alGuardar } = editor({ coleccion: { ...coleccion(), stickers: ['zapatillas', 'triple', 'jumpman'], holo: ['jumpman'] } });
    fireEvent.click(screen.getByRole('button', { name: 'Pegar Jumpman, lo tenés en holo' }));
    const eleccion = screen.getByRole('group', { name: 'Qué versión de Jumpman pegás' });
    expect(screen.queryAllByRole('button', { name: /, pegado$/ })).toHaveLength(0);
    fireEvent.click(within(eleccion).getByRole('button', { name: 'Holo' }));
    const pegado = screen.getByRole('button', { name: 'Jumpman holo, pegado' });
    expect(pegado.querySelector('.sticker-holo')).toBeTruthy();
    // La misma, en normal: tener la holo cuenta como tenerla.
    fireEvent.click(screen.getByRole('button', { name: 'Pegar Jumpman, lo tenés en holo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Normal' }));
    const escenario = await guardado(alGuardar);
    expect(escenario.stickers.map((p) => [p.stickerId, p.variante])).toEqual([['jumpman', 'holo'], ['jumpman', undefined]]);
    expect(stickersDeEscenarioValidos(escenario.stickers)).toBe(true);
  });

  it('sin holo no ofrece la variante', () => {
    editor({ coleccion: { ...coleccion(), holo: [] } });
    fireEvent.click(screen.getByRole('button', { name: 'Pegar Triple' }));
    expect(screen.queryByRole('group', { name: /Qué versión/ })).toBeNull();
    const pegado = screen.getByRole('button', { name: 'Triple, pegado' });
    expect(pegado.querySelector('.sticker-holo')).toBeNull();
  });

  it('uno bloqueado no se pega y dice cómo se consigue', () => {
    editor();
    fireEvent.click(screen.getByRole('button', { name: /^Corona MVP, bloqueado/ }));
    expect(screen.queryAllByRole('button', { name: /, pegado$/ })).toHaveLength(0);
    expect(screen.getByText(/Corona MVP: todavía no es tuyo, sale en la Ruleta semanal/)).toBeTruthy();
  });

  it('arrastrarlo lo deja exactamente donde se soltó, en %', async () => {
    medirEscenario();
    const { alGuardar } = editor({ coleccion: coleccion({ fondo: null, carta: null, stickers: [PEGADO] }) });
    // Se agarra 10 px a la derecha del centro (80, 500) y se suelta en (933, 127): el centro queda en (92.3, 12.7).
    arrastrar(screen.getByRole('button', { name: 'Triple, pegado' }), [90, 500], [933, 127]);
    const [p] = (await guardado(alGuardar)).stickers;
    expect(p).toMatchObject({ instanceId: 'p-1', xPct: 92.3, yPct: 12.7, rotation: 5 });
  });

  it('soltado sepultado detrás de la carta, vuelve al borde para asomar', async () => {
    medirEscenario();
    const { alGuardar } = editor({ coleccion: coleccion({ fondo: null, carta: null, stickers: [PEGADO] }) });
    arrastrar(screen.getByRole('button', { name: 'Triple, pegado' }), [80, 500], [500, 450]);
    const [p] = (await guardado(alGuardar)).stickers;
    expect(enElCorazon(p.xPct, p.yPct, p.scale)).toBe(false);
  });

  it('soltado fuera del escenario vuelve al cajón', async () => {
    medirEscenario();
    const { alGuardar } = editor({ coleccion: coleccion({ fondo: null, carta: null, stickers: [PEGADO] }) });
    arrastrar(screen.getByRole('button', { name: 'Triple, pegado' }), [80, 500], [80, 1150]);
    expect((await guardado(alGuardar)).stickers).toEqual([]);
  });

  it('elegido, muestra sus controles: gira de a 15°, cambia de tamaño y se saca', async () => {
    const { alGuardar } = editor({ coleccion: coleccion({ fondo: null, carta: null, stickers: [PEGADO, { ...PEGADO, instanceId: 'p-2', stickerId: 'zapatillas', xPct: 90 }] }) });
    fireEvent.focus(screen.getByRole('button', { name: 'Triple, pegado' }));
    fireEvent.click(screen.getByRole('button', { name: 'Girar a la derecha' }));
    fireEvent.click(screen.getByRole('button', { name: 'Más grande' }));
    fireEvent.focus(screen.getByRole('button', { name: 'Zapatillas, pegado' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sacar Zapatillas' }));
    const stickers = (await guardado(alGuardar)).stickers;
    expect(stickers).toHaveLength(1);
    expect(stickers[0]).toMatchObject({ stickerId: 'triple', rotation: 20, scale: 1.1, zIndex: 1 });
  });

  it('con teclado: flechas lo mueven, Q/E lo giran y Suprimir lo saca', async () => {
    const { alGuardar } = editor({ coleccion: coleccion({ fondo: null, carta: null, stickers: [PEGADO] }) });
    const boton = screen.getByRole('button', { name: 'Triple, pegado' });
    fireEvent.keyDown(boton, { key: 'ArrowDown', shiftKey: true });
    fireEvent.keyDown(boton, { key: 'ArrowLeft' });
    fireEvent.keyDown(boton, { key: 'q' });
    const [p] = (await guardado(alGuardar)).stickers;
    expect(p).toMatchObject({ xPct: 7, yPct: 55, rotation: -10 });
  });

  it('«Limpiar todo» saca los pegados y deja el fondo y el dorso', async () => {
    const { alGuardar } = editor({ coleccion: coleccion({ fondo: 'parquet', carta: 'triple', stickers: [PEGADO] }) });
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar todo' }));
    expect(await guardado(alGuardar)).toEqual({ fondo: 'parquet', carta: 'triple', stickers: [] });
  });

  it('en modo dorso, tocar uno lo pone en el dorso de la carta', async () => {
    const { alGuardar } = editor();
    fireEvent.click(screen.getByRole('radio', { name: 'Dorso de la carta' }));
    fireEvent.click(screen.getByRole('button', { name: 'Poner Zapatillas en el dorso' }));
    expect(await guardado(alGuardar)).toEqual({ fondo: null, carta: 'zapatillas', stickers: [] });
  });

  it('si falla el guardado, lo cuenta y no se cierra', async () => {
    const { alTerminar } = editor({
      alGuardar: vi.fn(async () => {
        throw new Error('NO_LO_TENES');
      }),
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar diseño' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/todavía no es tuyo/);
    expect(alTerminar).not.toHaveBeenCalled();
  });
});
