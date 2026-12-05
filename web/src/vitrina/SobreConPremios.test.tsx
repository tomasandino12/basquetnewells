import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { PremioDeSobre } from '../datos/repositorio';
import { SobreConPremios, type ResultadoDeSobre } from './SobreConPremios';
import { FRACCION_DE_TIRA, premioParaMostrar } from './premiosDeSobre';

// El hook junta el movimiento reducido del sistema y el forzado: se reemplaza para que cada test elija.
const ajustes = vi.hoisted(() => ({ reducido: false }));
vi.mock('./useMovimientoReducido', () => ({ useMovimientoReducido: () => ajustes.reducido }));
// El confetti baja una librería y dibuja en un worker: en jsdom no hay nada que ver.
vi.mock('./confeti', () => ({ lanzarConfeti: vi.fn(async () => {}), frenarConfeti: vi.fn() }));

beforeEach(() => {
  ajustes.reducido = false;
});
afterEach(cleanup);

const PREMIOS: PremioDeSobre[] = [
  { tipo: 'sticker', id: 'volcada', variante: 'normal', rareza: 'raro', repetido: false, puntos: 0 },
  { tipo: 'titulo', id: 'clutch', variante: 'normal', rareza: 'epico', repetido: false, puntos: 0 },
  { tipo: 'sticker', id: 'corona', variante: 'holo', rareza: 'legendario', repetido: true, puntos: 40 },
];
const abrir = vi.fn(async (): Promise<ResultadoDeSobre> => ({ premios: PREMIOS, conSuerte: false }));

const montar = () => render(<SobreConPremios calidad="oro" abrir={abrir} alCerrar={() => {}} />);
const cartasBocaAbajo = () => screen.queryAllByRole('button', { name: /Dar vuelta la carta/ });

describe('SobreConPremios', () => {
  it('abre con el botón', async () => {
    montar();
    // Antes de abrir no hay premios en el DOM.
    expect(screen.queryByText('Volcada')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    expect(await screen.findByRole('button', { name: 'Dar vuelta la carta 3' }, { timeout: 2000 })).not.toBeNull();
    expect(cartasBocaAbajo()).toHaveLength(3);
    expect(abrir).toHaveBeenCalled();
  });

  it('revela las 3', async () => {
    ajustes.reducido = true;
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Dar vuelta la carta 1' }));
    expect(screen.getByText('Volcada')).not.toBeNull();
    expect(cartasBocaAbajo()).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Revelar todas' }));
    expect(cartasBocaAbajo()).toHaveLength(0);
    expect(screen.getByText('Clutch')).not.toBeNull();
    expect(screen.getByText('Corona MVP')).not.toBeNull();
    // Holo: el ícono de destellos (no un emoji: sinEmojis.test.ts) y «holo» para el lector.
    expect(document.querySelector('[data-holo]')).not.toBeNull();
    expect(screen.getByText(/^holo$/)).not.toBeNull();
    // El lector de pantalla oye lo que salió en la última vuelta.
    expect(document.querySelector('[aria-live="polite"]')?.textContent).toMatch(/Título Clutch, Épico/);
    expect(screen.getByRole('button', { name: 'Listo' })).not.toBeNull();
  });

  it('movimiento reducido sin vuelo', async () => {
    ajustes.reducido = true;
    const { container } = montar();
    expect(container.querySelector('[data-movimiento="reducido"]')).not.toBeNull();
    // Sin pista de «Deslizá»: la tira no se arrastra, sólo el botón.
    expect(screen.queryByText('Deslizá')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    expect(container.querySelector('[data-destello]')).toBeNull();
    expect(await screen.findByRole('button', { name: 'Dar vuelta la carta 1' })).not.toBeNull();
  });

  it('muestra repetido con sus puntos', async () => {
    ajustes.reducido = true;
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Dar vuelta la carta 3' }));
    expect(screen.getByText('Repetido +40 pts')).not.toBeNull();
  });

  it('si la base falla, avisa y deja reintentar', async () => {
    ajustes.reducido = true;
    render(<SobreConPremios calidad="club" abrir={() => Promise.reject(new Error('x'))} alCerrar={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    expect(await screen.findByRole('alert')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Reintentar' })).not.toBeNull();
  });

  it('la tira es la medida real del arte y los premios usan el catálogo', () => {
    expect(FRACCION_DE_TIRA).toBeGreaterThan(0.05);
    expect(FRACCION_DE_TIRA).toBeLessThan(0.12);
    expect(premioParaMostrar({ tipo: 'titulo', id: 'leyenda-del-coloso' }).nombre).toBe('Leyenda del Coloso');
    expect(premioParaMostrar({ tipo: 'fondo', id: 'tunel' })).toMatchObject({ nombre: 'Tunel', imagen: '/public/escenarios/tunel.webp' });
    expect(premioParaMostrar({ tipo: 'fondo_carta', id: 'fuego' }).imagen).toBe('/public/fondos-carta/fuego.webp');
  });
});
