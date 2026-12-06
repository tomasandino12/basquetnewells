import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MotionConfig } from 'motion/react';
import { CartaDeJugador, ORDEN_DE_STATS } from './CartaDeJugador';
import { fondoPorDefecto } from './fondos';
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

  it('el título aparece bajo el nombre', () => {
    const { rerender } = render(<CartaDeJugador jugador={JUGADOR_DE_PRUEBA} titulo="Clutch" />);
    const nombre = screen.getByText(JUGADOR_DE_PRUEBA.nombre);
    const cinta = screen.getByText('Clutch').closest('[data-cinta]') as HTMLElement;
    expect(cinta.getAttribute('data-cinta')).toBe('titulo');
    // La cinta va debajo del nombre (top 63 % contra 56 %) y reemplaza al club, que ya está en el escudo.
    expect(parseFloat(cinta.style.top)).toBeGreaterThan(parseFloat(nombre.style.top));
    expect(screen.queryByText(JUGADOR_DE_PRUEBA.arquetipo)).toBeNull();
    // Sin título, la cinta vuelve a ser la del club.
    rerender(<CartaDeJugador jugador={JUGADOR_DE_PRUEBA} titulo={null} />);
    expect(screen.getByText(JUGADOR_DE_PRUEBA.arquetipo).closest('[data-cinta]')?.getAttribute('data-cinta')).toBe('club');
  });

  it('un fondo de carta elegido se dibuja con su webp, sobre el degradado', () => {
    const { container } = render(<CartaDeJugador jugador={JUGADOR_DE_PRUEBA} fondo="fuego" />);
    expect(container.querySelector('[data-imagen-de-fondo]')?.getAttribute('src')).toBe('/public/fondos-carta/fuego.webp');
    fireEvent.error(container.querySelector('[data-imagen-de-fondo]')!);
    // Si todavía no se subió, queda el render de fondos.ts.
    expect(container.querySelector('[data-imagen-de-fondo]')).toBeNull();
    expect(container.querySelector('[data-fondo-de-carta="fuego"]')).toBeTruthy();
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

  it('Rojinegro y Leyenda no llevan división', () => {
    render(<CartaDeJugador jugador={conOvr(85)} />);
    const carta = screen.getByLabelText(/^Carta de /);
    expect(within(carta).getByText('Rojinegro')).toBeTruthy();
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

  it('cada calidad tiene su bisel y su placa, y la división se ve como marcas', () => {
    const casos: Array<[number, string, number]> = [[45, 'bronce', 2], [60, 'plata', 2], [72, 'oro', 2], [85, 'club', 0], [95, 'leyenda', 0]];
    for (const [ovr, calidad, division] of casos) {
      const { unmount } = render(<CartaDeJugador jugador={conOvr(ovr)} />);
      const carta = screen.getByLabelText(/^Carta de /);
      expect(carta.getAttribute('data-rareza')).toBe(calidad);
      expect(carta.querySelectorAll('[data-bisel]')).toHaveLength(1);
      expect(carta.querySelectorAll('[data-placa-de-stats]')).toHaveLength(1);
      expect(carta.querySelectorAll('[data-marca-de-division]')).toHaveLength(division);
      unmount();
    }
    // Un escalón más abajo y uno más arriba dentro de Bronce: una y tres marcas.
    for (const [ovr, marcas] of [[40, 1], [50, 3]] as const) {
      const { unmount } = render(<CartaDeJugador jugador={conOvr(ovr)} />);
      expect(screen.getByLabelText(/^Carta de /).querySelectorAll('[data-marca-de-division]')).toHaveLength(marcas);
      unmount();
    }
  });

  it('sin medir también lleva bisel y placa, sin marcas de división', () => {
    const atributos: Atributos = { CON: 80, TEC: null, TIR: 80, TAC: null, FIS: 80, ACT: null };
    render(<CartaDeJugador jugador={{ ...JUGADOR_DE_PRUEBA, atributos }} />);
    const carta = screen.getByLabelText(/^Carta de /);
    expect(carta.querySelectorAll('[data-bisel]')).toHaveLength(1);
    expect(carta.querySelectorAll('[data-placa-de-stats]')).toHaveLength(1);
    expect(carta.querySelectorAll('[data-marca-de-division]')).toHaveLength(0);
  });

  it('los 6 stats van en la placa, de a dos por fila, sin repetir ni faltar', () => {
    render(<CartaDeJugador jugador={JUGADOR_DE_PRUEBA} />);
    const placa = screen.getByLabelText(/^Carta de /).querySelector('[data-placa-de-stats]') as HTMLElement;
    const stats = [...placa.querySelectorAll('[data-stat]')].map((e) => e.getAttribute('data-stat'));
    expect(stats).toHaveLength(6);
    expect([...stats].sort()).toEqual([...ATRIBUTOS].sort());
    expect([...ORDEN_DE_STATS].sort()).toEqual([...ATRIBUTOS].sort());
    // Primera fila, como en FIFA: `88 CON │ 92 TIR`.
    expect(stats.slice(0, 2)).toEqual(['CON', 'TIR']);
  });

  it('el stat más alto se marca', () => {
    render(<CartaDeJugador jugador={JUGADOR_DE_PRUEBA} />);
    const marcados = [...screen.getByLabelText(/^Carta de /).querySelectorAll('[data-maximo]')].map((e) => e.getAttribute('data-stat'));
    expect(marcados).toEqual(['TIR']);
  });

  it('sin foto muestra las iniciales', () => {
    render(<CartaDeJugador jugador={JUGADOR_DE_PRUEBA} />);
    const carta = screen.getByLabelText(/^Carta de /);
    expect(within(carta.querySelector('[data-monograma]') as HTMLElement).getByText('ML')).toBeTruthy();
    expect(carta.querySelector('[data-foto]')).toBeNull();
  });

  it('con foto la muestra y no las iniciales', () => {
    render(<CartaDeJugador jugador={JUGADOR_DE_PRUEBA} foto="/foto-de-prueba.webp" />);
    const carta = screen.getByLabelText(/^Carta de /);
    expect(carta.querySelector('[data-foto]')?.getAttribute('src')).toBe('/foto-de-prueba.webp');
    expect(carta.querySelector('[data-monograma]')).toBeNull();
    // Decorativa: el nombre ya está en el rótulo de la carta.
    expect(carta.querySelector('[data-foto]')?.getAttribute('alt')).toBe('');
  });

  it('el fondo se puede cambiar: por defecto el de su calidad o edición, y el elegido gana', () => {
    const fondoDe = () => screen.getByLabelText(/^Carta de /).getAttribute('data-fondo');
    const { rerender } = render(<CartaDeJugador jugador={conOvr(60)} />);
    expect(fondoDe()).toBe(fondoPorDefecto('plata'));
    rerender(<CartaDeJugador jugador={conOvr(60)} edicion="record" />);
    expect(fondoDe()).toBe(fondoPorDefecto('plata', 'record'));
    rerender(<CartaDeJugador jugador={conOvr(60)} edicion="record" fondo="rayos" />);
    expect(fondoDe()).toBe('rayos');
    expect(screen.getByLabelText(/^Carta de /).querySelector('[data-fondo-de-carta]')?.getAttribute('data-fondo-de-carta')).toBe('rayos');
  });

  it('dos cartas a la vez no comparten los ids del recorte y el bisel', () => {
    render(
      <>
        <CartaDeJugador jugador={conOvr(60)} />
        <CartaDeJugador jugador={conOvr(60)} />
      </>,
    );
    const ids = [...document.querySelectorAll('clipPath, linearGradient')].map((e) => e.id);
    expect(ids).toHaveLength(6);
    expect(new Set(ids).size).toBe(6);
  });

  it('el bisel de una edición especial suma su filete', () => {
    const { rerender } = render(<CartaDeJugador jugador={conOvr(60)} />);
    expect(screen.getByLabelText(/^Carta de /).querySelector('[data-bisel-de-edicion]')).toBeNull();
    rerender(<CartaDeJugador jugador={conOvr(60)} edicion="en_llamas" />);
    expect(screen.getByLabelText(/^Carta de /).querySelector('[data-bisel-de-edicion]')).not.toBeNull();
  });

  it('sin vivo no inclina ni anima', () => {
    render(<CartaDeJugador jugador={conOvr(60)} />);
    const carta = screen.getByLabelText(/^Carta de /);
    fireEvent.mouseMove(carta, { clientX: 10, clientY: 10 });
    fireEvent.pointerMove(carta, { clientX: 10, clientY: 10 });
    // Ni Tilt alrededor, ni marca de viva (de la que cuelgan los bucles del CSS), ni variables de puntero escritas.
    expect(carta.closest('.vt-tilt')).toBeNull();
    expect(carta.hasAttribute('data-vivo')).toBe(false);
    expect(carta.style.getPropertyValue('--px')).toBe('');
    expect(carta.style.transform).toBe('');
  });

  it('con vivo marca data-vivo', () => {
    render(<CartaDeJugador jugador={conOvr(60)} vivo />);
    const carta = screen.getByLabelText(/^Carta de /);
    expect(carta.hasAttribute('data-vivo')).toBe(true);
    expect(carta.closest('.vt-tilt')).not.toBeNull();
  });

  it('con vivo y movimiento reducido no inclina', () => {
    render(
      <MotionConfig reducedMotion="always">
        <CartaDeJugador jugador={conOvr(60)} vivo />
      </MotionConfig>,
    );
    const carta = screen.getByLabelText(/^Carta de /);
    expect(carta.closest('.vt-tilt')).toBeNull();
    expect(carta.hasAttribute('data-reducido')).toBe(true);
  });

  it('el acabado y el mérito quedan debajo de la foto, y ésta debajo del HUD', () => {
    render(<CartaDeJugador jugador={conOvr(60)} vivo />);
    const carta = screen.getByLabelText(/^Carta de /);
    const acabado = carta.querySelector('[data-acabado]') as HTMLElement;
    expect(acabado).not.toBeNull();
    // Adentro del escudo (recortado con él), antes de la foto y ésta antes de cada pieza del HUD: en el DOM, lo que
    // viene después se pinta encima (y vitrina.css lo fija además con z-index).
    expect(acabado.parentElement?.classList.contains('vt-escudo')).toBe(true);
    const sigue = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(sigue(acabado, carta.querySelector('[data-zona="foto"]')!)).toBe(true);
    for (const zona of ['ovr', 'stats']) expect(sigue(carta.querySelector('[data-zona="foto"]')!, carta.querySelector(`[data-zona="${zona}"]`)!)).toBe(true);
    expect(acabado.getAttribute('aria-hidden')).toBe('true');
  });

  it('el mérito sella TIR junto a la sigla, sin tocar el número ni el material', () => {
    render(<CartaDeJugador jugador={conOvr(48)} merito="mano-caliente" />);
    const carta = screen.getByLabelText(/^Carta de /);
    // Sigue siendo Bronce: el mérito no cambia la calidad.
    expect(carta.getAttribute('data-rareza')).toBe('bronce');
    expect(carta.getAttribute('data-merito')).toBe('mano-caliente');
    const tir = carta.querySelector('[data-stat="TIR"]') as HTMLElement;
    const sello = tir.querySelector('[data-sello-de-merito]') as HTMLElement;
    expect(sello.closest('dt')).not.toBeNull();
    expect(within(tir).getByRole('img', { name: /Mano Caliente/ })).toBeTruthy();
    expect(tir.querySelector('dd')?.textContent).toBe('48');
    // Un solo sello, y la trama queda debajo del HUD como el acabado.
    expect(carta.querySelectorAll('[data-sello-de-merito]')).toHaveLength(1);
    const capa = carta.querySelector('[data-capa-de-merito]')!;
    expect(capa.parentElement?.classList.contains('vt-escudo')).toBe(true);
    expect(Boolean(capa.compareDocumentPosition(carta.querySelector('[data-zona="stats"]')!) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
  });

  it('sin mérito no hay trama, borde ni sello', () => {
    render(<CartaDeJugador jugador={conOvr(48)} />);
    const carta = screen.getByLabelText(/^Carta de /);
    expect(carta.hasAttribute('data-merito')).toBe(false);
    expect(carta.querySelector('[data-capa-de-merito], [data-borde-de-merito], [data-sello-de-merito]')).toBeNull();
  });

  it('la cara oculta queda inert', () => {
    const dorso = <p>Dorso de prueba</p>;
    const { rerender } = render(<CartaDeJugador jugador={conOvr(60)} dorso={dorso} />);
    const cara = (c: string) => document.querySelector(`[data-cara="${c}"]`) as HTMLElement;
    expect(cara('frente').hasAttribute('inert')).toBe(false);
    expect(cara('dorso').hasAttribute('inert')).toBe(true);
    rerender(<CartaDeJugador jugador={conOvr(60)} dorso={dorso} girada />);
    expect(cara('frente').hasAttribute('inert')).toBe(true);
    expect(cara('dorso').hasAttribute('inert')).toBe(false);
    expect(document.querySelector('[data-giro]')!.hasAttribute('data-girada')).toBe(true);
  });

  it('sin dorso es una sola cara, como siempre', () => {
    render(<CartaDeJugador jugador={conOvr(60)} vivo />);
    expect(document.querySelector('[data-giro]')).toBeNull();
    expect(document.querySelector('[data-cara]')).toBeNull();
  });

  it('la carta viva gira al tocarla; la estática no', () => {
    let vueltas = 0;
    const alGirar = () => vueltas++;
    const { rerender } = render(<CartaDeJugador jugador={conOvr(60)} dorso={<p>Dorso</p>} alGirar={alGirar} />);
    fireEvent.click(screen.getByLabelText(/^Carta de /));
    expect(vueltas).toBe(0);
    rerender(<CartaDeJugador jugador={conOvr(60)} dorso={<p>Dorso</p>} alGirar={alGirar} vivo />);
    fireEvent.click(screen.getByLabelText(/^Carta de /));
    expect(vueltas).toBe(1);
  });

  it('con movimiento reducido el giro se marca para fundirse', () => {
    render(
      <MotionConfig reducedMotion="always">
        <CartaDeJugador jugador={conOvr(60)} dorso={<p>Dorso</p>} girada vivo />
      </MotionConfig>,
    );
    expect(document.querySelector('[data-giro]')!.hasAttribute('data-reducido')).toBe(true);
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

  it('es la imagen troquelada, con el nombre del sticker y su sombra', () => {
    render(<ImagenDeSticker sticker={{ ...sticker, imageUrl: '/sticker.webp' }} />);
    const img = screen.getByRole('img', { name: sticker.nombre });
    expect(img.getAttribute('src')).toBe('/sticker.webp');
    expect(img.classList.contains('vt-troquel')).toBe(true);
  });

  it('todos los del catálogo traen su webp', () => {
    // El archivo es el id o, para los de 0082 que cambiaron de dibujo, `nba-…` (ARCHIVO_DE_STICKER de catalogo.ts).
    for (const s of STICKERS) expect(s.imageUrl).toMatch(new RegExp(`(${s.id}|nba-[a-z0-9-]+)\.webp`));
  });
});
