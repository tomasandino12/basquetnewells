import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { CartaDeJugador } from './CartaDeJugador';
import { ImagenDeSticker } from './ImagenDeSticker';
import { STICKERS } from './catalogo';
import { JUGADOR_DE_PRUEBA, type JugadorDeCarta } from './datosDePrueba';
import { ATRIBUTOS, calcularOvr, type Atributos } from './ovr';

afterEach(cleanup);

// Un jugador con todos los atributos iguales: su OVR es ese número, así se elige la rareza a mano.
const conOvr = (v: number): JugadorDeCarta => ({
  ...JUGADOR_DE_PRUEBA,
  atributos: { CON: v, TEC: v, TIR: v, TAC: v, FIS: v, ACT: v },
});

const filaDe = (abreviatura: string) => screen.getByText(abreviatura).closest('div') as HTMLElement;

describe('CartaDeJugador', () => {
  it('muestra OVR, nombre y los 6 stats', () => {
    render(<CartaDeJugador jugador={JUGADOR_DE_PRUEBA} />);
    const ovr = calcularOvr(JUGADOR_DE_PRUEBA.atributos);
    expect(ovr).not.toBeNull();
    expect(within(screen.getByRole('group', { name: `OVR ${ovr}` })).getByText(String(ovr))).toBeTruthy();
    expect(screen.getByText(JUGADOR_DE_PRUEBA.nombre)).toBeTruthy();
    expect(screen.getByText(JUGADOR_DE_PRUEBA.arquetipo)).toBeTruthy();
    for (const a of ATRIBUTOS) {
      expect(within(filaDe(a)).getByText(String(JUGADOR_DE_PRUEBA.atributos[a]))).toBeTruthy();
    }
  });

  it('marca como validados por el profe sólo CON, TIR y FIS', () => {
    render(<CartaDeJugador jugador={JUGADOR_DE_PRUEBA} />);
    expect(screen.getAllByLabelText('Validado por el profe')).toHaveLength(3);
    for (const a of ['CON', 'TIR', 'FIS']) expect(within(filaDe(a)).getByLabelText('Validado por el profe')).toBeTruthy();
    for (const a of ['TEC', 'TAC', 'ACT']) expect(within(filaDe(a)).queryByLabelText('Validado por el profe')).toBeNull();
  });

  it('un stat null se ve como — y no como 0', () => {
    const atributos: Atributos = { ...JUGADOR_DE_PRUEBA.atributos, TAC: null };
    render(<CartaDeJugador jugador={{ ...JUGADOR_DE_PRUEBA, atributos }} />);
    expect(within(filaDe('TAC')).getByText('—')).toBeTruthy();
    expect(within(filaDe('TAC')).queryByText('0')).toBeNull();
  });

  it('con menos de 4 stats conocidos el OVR es «sin medir»', () => {
    const atributos: Atributos = { CON: 80, TEC: null, TIR: 80, TAC: null, FIS: 80, ACT: null };
    render(<CartaDeJugador jugador={{ ...JUGADOR_DE_PRUEBA, atributos }} />);
    const ovr = screen.getByRole('group', { name: 'OVR sin medir' });
    expect(within(ovr).getByText('—')).toBeTruthy();
    expect(screen.getByLabelText(/^Carta de /).getAttribute('data-rareza')).toBe('sin-medir');
  });

  it('data-rareza sigue al OVR', () => {
    const rareza = (v: number) => {
      const { unmount } = render(<CartaDeJugador jugador={conOvr(v)} />);
      const valor = screen.getByLabelText(/^Carta de /).getAttribute('data-rareza');
      unmount();
      return valor;
    };
    // Los cortes son los de la fase 2a (bronce 40–54, plata 55–66, oro 67–79, club 80–89, leyenda 90+).
    expect(rareza(45)).toBe('bronce');
    expect(rareza(60)).toBe('plata');
    expect(rareza(72)).toBe('oro');
    expect(rareza(85)).toBe('club');
    expect(rareza(95)).toBe('leyenda');
  });
});

describe('ImagenDeSticker', () => {
  const sticker = STICKERS[0];

  it('con imageUrl es una imagen con el nombre del sticker', () => {
    render(<ImagenDeSticker sticker={{ ...sticker, imageUrl: '/sticker.png' }} />);
    const img = screen.getByRole('img', { name: sticker.nombre });
    expect(img.getAttribute('src')).toBe('/sticker.png');
  });

  it('sin imageUrl muestra el ícono en una insignia, también con nombre', () => {
    render(<ImagenDeSticker sticker={{ ...sticker, imageUrl: undefined }} />);
    expect(screen.getByRole('img', { name: sticker.nombre }).tagName.toLowerCase()).not.toBe('img');
  });
});
