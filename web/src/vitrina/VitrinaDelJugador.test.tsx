import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BannerDeRacha } from './BannerDeRacha';
import { VitrinaDelJugador } from './VitrinaDelJugador';

// `motion` guarda en el módulo si el sistema pide menos movimiento: un stub de matchMedia no alcanza,
// así que se reemplaza el hook y los tests del sobre piden «sin secuencia».
const ajustes = vi.hoisted(() => ({ reducido: false }));
vi.mock('motion/react', async (original) => ({ ...(await original<typeof import('motion/react')>()), useReducedMotion: () => ajustes.reducido }));

afterEach(() => {
  cleanup();
  ajustes.reducido = false;
});

const puntos = () => screen.getByText(/^Puntos:/).textContent;

describe('VitrinaDelJugador', () => {
  it('arranca en Inicio con la racha en fuego', () => {
    render(<VitrinaDelJugador />);
    expect(screen.getByRole('tab', { name: 'Inicio / Racha' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('ON FIRE')).not.toBeNull();
    expect(screen.getByRole('progressbar', { name: /asistencia del plantel/i }).getAttribute('aria-valuenow')).toBe('78');
  });

  it('marcar una tarea suma puntos una sola vez', async () => {
    const usuario = userEvent.setup();
    render(<VitrinaDelJugador />);
    expect(puntos()).toBe('Puntos: 120');
    const rutina = screen.getByRole('checkbox', { name: /Rutina en casa/ });
    await usuario.click(rutina);
    expect(puntos()).toBe('Puntos: 140');
    expect((rutina as HTMLInputElement).checked).toBe(true);
    // Hecha no se desmarca: si no, marcar y desmarcar sumaría una y otra vez.
    await usuario.click(rutina);
    expect((rutina as HTMLInputElement).checked).toBe(true);
    expect(puntos()).toBe('Puntos: 140');
  });

  it('pasar a Mi espacio muestra la carta', async () => {
    const usuario = userEvent.setup();
    render(<VitrinaDelJugador />);
    expect(screen.queryByText('Mateo Ledesma')).toBeNull();
    await usuario.click(screen.getByRole('tab', { name: 'Mi espacio & tienda' }));
    expect(screen.getByText('Mateo Ledesma')).not.toBeNull();
  });

  it('tocar un sticker del inventario lo pega', async () => {
    const usuario = userEvent.setup();
    render(<VitrinaDelJugador />);
    await usuario.click(screen.getByRole('tab', { name: 'Mi espacio & tienda' }));
    expect(screen.queryByRole('button', { name: 'Zapatillas' })).toBeNull();
    await usuario.click(screen.getByRole('button', { name: 'Pegar Zapatillas en el lienzo' }));
    expect(screen.getByRole('button', { name: 'Zapatillas' })).not.toBeNull();
  });
});

const irAMiEspacio = async (usuario: ReturnType<typeof userEvent.setup>) =>
  usuario.click(screen.getByRole('tab', { name: 'Mi espacio & tienda' }));

describe('Vitrina: tienda', () => {
  it('comprar el escudo lo equipa y descuenta', async () => {
    const usuario = userEvent.setup();
    render(<VitrinaDelJugador />);
    await irAMiEspacio(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Comprar Escudo de racha' }));
    expect(puntos()).toBe('Puntos: 60');
    expect(screen.getByText('Equipado')).not.toBeNull();
    await usuario.click(screen.getByRole('tab', { name: 'Inicio / Racha' }));
    expect(screen.getByText('Escudo equipado')).not.toBeNull();
  });

  it('la ficha x2 se activa y descuenta', async () => {
    const usuario = userEvent.setup();
    render(<VitrinaDelJugador />);
    await irAMiEspacio(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Comprar Ficha x2 (48 h)' }));
    expect(puntos()).toBe('Puntos: 40');
    expect(screen.getByText('Activa')).not.toBeNull();
  });

  it('un comodín queda pedido al profe y no se manda nada', async () => {
    const usuario = userEvent.setup();
    render(<VitrinaDelJugador />);
    await irAMiEspacio(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Comprar Zafar de prenda' }));
    expect(screen.getByText('Pedido al profe')).not.toBeNull();
    expect(puntos()).toBe('Puntos: 30');
  });

  it('sin puntos suficientes avisa cuánto falta y no deja comprar', async () => {
    const usuario = userEvent.setup();
    render(<VitrinaDelJugador />);
    await irAMiEspacio(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Comprar Zafar de prenda' }));
    // Quedan 30: el sobre (40) ya no alcanza.
    expect((screen.getByRole('button', { name: 'Comprar Sobre' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Te faltan 10 puntos')).not.toBeNull();
  });

  it('el sobre con rng fijo revela ese premio y lo suma al inventario', async () => {
    ajustes.reducido = true;
    const usuario = userEvent.setup();
    // 0,75 sortea «raro» y 0 elige el primero de los raros: «Ice in my veins».
    const valores = [0.75, 0];
    render(<VitrinaDelJugador rng={() => valores.shift() ?? 0} />);
    await irAMiEspacio(usuario);
    expect(screen.queryByRole('button', { name: 'Pegar Ice in my veins en el lienzo' })).toBeNull();
    await usuario.click(screen.getByRole('button', { name: 'Comprar Sobre' }));
    expect(within(screen.getByRole('dialog')).getByText('Ice in my veins')).not.toBeNull();
    expect(puntos()).toBe('Puntos: 80');
    await usuario.click(screen.getByRole('button', { name: 'Listo' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Pegar Ice in my veins en el lienzo' })).not.toBeNull();
  });

  it('un fondo de sobre queda disponible para elegir', async () => {
    ajustes.reducido = true;
    const usuario = userEvent.setup();
    // 0,99 sortea «épico» y 0,99 elige el último de los épicos: el fondo «Vestuario pro».
    render(<VitrinaDelJugador rng={() => 0.99} />);
    await irAMiEspacio(usuario);
    expect(screen.queryByRole('button', { name: 'Vestuario pro' })).toBeNull();
    await usuario.click(screen.getByRole('button', { name: 'Comprar Sobre' }));
    await usuario.click(screen.getByRole('button', { name: 'Listo' }));
    expect(screen.getByRole('button', { name: 'Vestuario pro' })).not.toBeNull();
  });
});

describe('BannerDeRacha', () => {
  it('con menos de 3 no está en fuego', () => {
    render(<BannerDeRacha seguidos={2} escudo={false} />);
    expect(screen.queryByText('ON FIRE')).toBeNull();
    expect(screen.getByText('2')).not.toBeNull();
  });

  it('con escudo muestra el badge', () => {
    render(<BannerDeRacha seguidos={1} escudo />);
    expect(screen.getByText('Escudo equipado')).not.toBeNull();
  });
});
