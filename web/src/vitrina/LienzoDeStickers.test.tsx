import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LienzoDeStickers, type StickerPegado } from './LienzoDeStickers';
import { FONDOS } from './catalogo';
import { JUGADOR_DE_PRUEBA } from './datosDePrueba';
import { TAMANIO_DE_STICKER } from './lienzo';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// Posiciones elegidas contra las medidas de lienzo.ts: (8, 15) está libre pero a dos pasos de flecha del
// OVR; (2, 40) está libre y a la izquierda del avatar.
const pegado = (x: number, y: number, giro = 0): StickerPegado => ({ uid: 'p1', stickerId: 'zapatillas', x, y, giro });

function montar(pegados: StickerPegado[]) {
  const alCambiar = vi.fn();
  const vista = render(<LienzoDeStickers fondo={FONDOS[0]} pegados={pegados} alCambiar={alCambiar} jugador={JUGADOR_DE_PRUEBA} />);
  return { alCambiar, ...vista };
}

// jsdom no tiene layout: el lienzo mide 1000 × 1000 px, así 1 px = 0,1 % y las cuentas del arrastre son directas.
const medirLienzo = () =>
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, left: 0, top: 0, right: 1000, bottom: 1000, width: 1000, height: 1000, toJSON: () => ({}) });

const sticker = () => screen.getByRole('button', { name: 'Zapatillas' });

async function elegir() {
  const usuario = userEvent.setup();
  await usuario.click(sticker());
  return usuario;
}

describe('LienzoDeStickers', () => {
  it('un pegado holo se ve con el foil y lo conserva al moverlo', async () => {
    const { alCambiar } = montar([{ ...pegado(2, 40), variante: 'holo' }]);
    const holo = screen.getByRole('button', { name: 'Zapatillas holo' });
    expect(holo.querySelector('.sticker-holo')).toBeTruthy();
    await userEvent.setup().click(holo);
    fireEvent.keyDown(holo, { key: 'ArrowRight' });
    expect(alCambiar).toHaveBeenLastCalledWith([{ ...pegado(4, 40), variante: 'holo' }]);
  });

  it('flecha mueve el sticker elegido', async () => {
    const { alCambiar } = montar([pegado(2, 40)]);
    const usuario = await elegir();
    await usuario.keyboard('{ArrowRight}');
    expect(alCambiar).toHaveBeenLastCalledWith([pegado(4, 40)]);
    await usuario.keyboard('{ArrowDown}');
    expect(alCambiar).toHaveBeenLastCalledWith([pegado(2, 42)]);
  });

  it('flecha hacia una zona protegida no lo mueve', async () => {
    const { alCambiar } = montar([pegado(8, 15)]);
    const usuario = await elegir();
    await usuario.keyboard('{ArrowRight}'); // 10–24 % pisa el OVR (desde 22,3 %)
    expect(alCambiar).not.toHaveBeenCalled();
  });

  it('girar y quitar llaman a alCambiar', async () => {
    const { alCambiar } = montar([pegado(2, 40)]);
    const usuario = await elegir();
    await usuario.click(screen.getByRole('button', { name: 'Girar a la derecha' }));
    expect(alCambiar).toHaveBeenLastCalledWith([pegado(2, 40, 15)]);
    await usuario.click(screen.getByRole('button', { name: 'Girar a la izquierda' }));
    expect(alCambiar).toHaveBeenLastCalledWith([pegado(2, 40, -15)]);
    await usuario.click(screen.getByRole('button', { name: 'Quitar' }));
    expect(alCambiar).toHaveBeenLastCalledWith([]);
  });

  it('el giro tiene tope de 30° para cada lado', async () => {
    montar([pegado(2, 40, 30)]);
    await elegir();
    expect((screen.getByRole('button', { name: 'Girar a la derecha' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Girar a la izquierda' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('no se sale del lienzo', async () => {
    const { alCambiar } = montar([pegado(1, 40)]);
    const usuario = await elegir();
    await usuario.keyboard('{ArrowLeft}');
    expect(alCambiar).toHaveBeenLastCalledWith([pegado(0, 40)]);

    // Ya pegado al borde: otra flecha no cambia nada.
    alCambiar.mockClear();
    cleanup();
    const otro = montar([pegado(100 - TAMANIO_DE_STICKER, 40)]);
    const u2 = await elegir();
    await u2.keyboard('{ArrowRight}');
    expect(otro.alCambiar).not.toHaveBeenCalled();
  });

  it('arrastrar a un lugar libre lo mueve, en % del lienzo', () => {
    medirLienzo();
    const { alCambiar } = montar([pegado(2, 40)]);
    fireEvent.pointerDown(sticker(), { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 100, clientY: 400 });
    fireEvent.pointerMove(sticker(), { pointerId: 1, pointerType: 'mouse', clientX: 200, clientY: 400 });
    fireEvent.pointerUp(sticker(), { pointerId: 1, pointerType: 'mouse', clientX: 200, clientY: 400 });
    expect(alCambiar).toHaveBeenCalledTimes(1);
    expect(alCambiar).toHaveBeenCalledWith([pegado(12, 40)]);
  });

  it('soltarlo sobre una zona protegida no cambia nada', () => {
    medirLienzo();
    const { alCambiar } = montar([pegado(2, 40)]);
    fireEvent.pointerDown(sticker(), { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 100, clientY: 400 });
    fireEvent.pointerMove(sticker(), { pointerId: 1, pointerType: 'mouse', clientX: 500, clientY: 400 }); // x = 42 %: sobre el avatar
    fireEvent.pointerUp(sticker(), { pointerId: 1, pointerType: 'mouse', clientX: 500, clientY: 400 });
    expect(alCambiar).not.toHaveBeenCalled();
  });

  it('mientras se arrastra se marcan las zonas protegidas, y al soltar se apagan', () => {
    medirLienzo();
    const { container } = montar([pegado(2, 40)]);
    expect(container.querySelectorAll('[data-zona-protegida]')).toHaveLength(0);
    fireEvent.pointerDown(sticker(), { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 100, clientY: 400 });
    expect(container.querySelectorAll('[data-zona-protegida]')).toHaveLength(3);
    fireEvent.pointerUp(sticker(), { pointerId: 1, pointerType: 'mouse', clientX: 100, clientY: 400 });
    expect(container.querySelectorAll('[data-zona-protegida]')).toHaveLength(0);
  });

  it('muestra la carta del jugador sobre el fondo', () => {
    montar([]);
    expect(screen.getByLabelText(`Carta de ${JUGADOR_DE_PRUEBA.nombre}`)).toBeTruthy();
  });
});
