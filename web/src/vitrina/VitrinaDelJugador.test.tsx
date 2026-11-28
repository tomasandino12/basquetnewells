import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BannerDeRacha } from './BannerDeRacha';
import { VitrinaDelJugador } from './VitrinaDelJugador';

afterEach(cleanup);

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
