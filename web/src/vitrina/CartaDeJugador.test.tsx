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

  it('muestra la calidad con su división y data-division sigue al OVR', () => {
    render(<CartaDeJugador jugador={conOvr(60)} />);
    const carta = screen.getByLabelText(/^Carta de /);
    expect(within(carta).getByText('Plata II')).toBeTruthy();
    expect(carta.getAttribute('data-division')).toBe('2');
  });

  it('Edición Club y Leyenda no llevan división', () => {
    render(<CartaDeJugador jugador={conOvr(85)} />);
    const carta = screen.getByLabelText(/^Carta de /);
    expect(within(carta).getByText('Edición Club')).toBeTruthy();
    expect(carta.getAttribute('data-division')).toBeNull();
  });

  it('edición especial muestra su etiqueta y su marco', () => {
    render(<CartaDeJugador jugador={conOvr(60)} edicion="record" />);
    const carta = screen.getByLabelText(/^Carta de /);
    expect(within(carta).getByText('Récord')).toBeTruthy();
    expect(carta.getAttribute('data-edicion')).toBe('record');
  });

  it('sin edición no hay etiqueta', () => {
    render(<CartaDeJugador jugador={conOvr(60)} />);
    const carta = screen.getByLabelText(/^Carta de /);
    expect(carta.querySelector('[data-etiqueta-de-edicion]')).toBeNull();
    expect(carta.getAttribute('data-edicion')).toBeNull();
  });

  it('el +1 sale sólo en la stat que está subiendo', () => {
    render(<CartaDeJugador jugador={conOvr(60)} subiendo={{ stat: 'TIR', cuanto: 2 }} />);
    expect(within(filaDe('TIR')).getByText('+2')).toBeTruthy();
    expect(screen.getAllByText(/^\+\d/)).toHaveLength(1);
  });

  it('cuando el OVR cruza a otra división, el marco destella una vez; con la misma, no', () => {
    const { rerender } = render(<CartaDeJugador jugador={conOvr(58)} />);
    const carta = screen.getByLabelText(/^Carta de /);
    expect(carta.querySelector('[data-destello]')).toBeNull();
    rerender(<CartaDeJugador jugador={conOvr(58)} />);
    expect(carta.querySelector('[data-destello]')).toBeNull();
    rerender(<CartaDeJugador jugador={conOvr(59)} />);
    expect(carta.querySelector('[data-destello]')).not.toBeNull();
    expect(carta.getAttribute('data-division')).toBe('2');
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
