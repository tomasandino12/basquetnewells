import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { EvolucionDeCarta } from './EvolucionDeCarta';
import { atributosDeOvr } from './atributosDeOvr';
import { frenarConfeti, lanzarConfeti } from './confeti';
import { JUGADOR_DE_PRUEBA } from './datosDePrueba';

const ajustes = vi.hoisted(() => ({ reducido: true }));
vi.mock('./useMovimientoReducido', () => ({ useMovimientoReducido: () => ajustes.reducido }));
vi.mock('./confeti', () => ({ lanzarConfeti: vi.fn(async () => {}), frenarConfeti: vi.fn() }));

afterEach(() => {
  cleanup();
  ajustes.reducido = true;
  document.body.style.overflow = '';
  vi.clearAllMocks();
});

const { atributos: _ignorados, ...jugador } = JUGADOR_DE_PRUEBA;

// 53 (Bronce III) → 56 (Plata I): cruza un corte de calidad.
const escena = (props: Partial<Parameters<typeof EvolucionDeCarta>[0]> = {}) => (
  <EvolucionDeCarta abierta jugador={jugador} desde={atributosDeOvr(53)} hasta={atributosDeOvr(56)} alCerrar={() => {}} {...props} />
);

describe('EvolucionDeCarta', () => {
  it('con movimiento reducido muestra de entrada la calidad y el OVR nuevos', () => {
    render(escena());
    const dialogo = screen.getByRole('dialog');
    expect(dialogo.getAttribute('data-evolucion')).toBe('plata');
    const carta = within(dialogo).getByRole('article');
    expect(carta.getAttribute('data-rareza')).toBe('plata');
    expect(carta.getAttribute('data-division')).toBe('1');
    expect(within(dialogo).getByText('+3')).toBeTruthy();
    expect(within(dialogo).getByRole('status').textContent).toContain('OVR 56');
    expect(lanzarConfeti).not.toHaveBeenCalled();
  });

  it('muestra ¡NUEVO ESCALÓN ALCANZADO! y el nombre del escalón', () => {
    render(escena());
    expect(screen.getByText('¡Nuevo escalón alcanzado!')).toBeTruthy();
    expect(document.querySelector('[data-escalon]')?.textContent).toBe('Plata I');
  });

  it('el mensaje nombra el próximo objetivo', () => {
    render(escena());
    expect(screen.getByRole('status').textContent).toMatch(/Te faltan \d+ de OVR para Plata II/);
  });

  it('Seguir entrenando y Escape llaman a alCerrar', () => {
    const alCerrar = vi.fn();
    render(escena({ alCerrar }));
    fireEvent.click(screen.getByRole('button', { name: 'SEGUIR ENTRENANDO' }));
    expect(alCerrar).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(alCerrar).toHaveBeenCalledTimes(2);
    expect(frenarConfeti).toHaveBeenCalledTimes(2);
  });

  it('bloquea y restaura el scroll del body', () => {
    document.body.style.overflow = 'auto';
    const { rerender } = render(escena());
    expect(document.body.style.overflow).toBe('hidden');
    rerender(escena({ abierta: false }));
    expect(document.body.style.overflow).toBe('auto');
  });

  it('cerrada no dibuja nada', () => {
    render(escena({ abierta: false }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('con movimiento arranca con la carta vieja y sin textos de final', () => {
    ajustes.reducido = false;
    render(escena());
    const dialogo = screen.getByRole('dialog');
    expect(within(dialogo).getByRole('article').getAttribute('data-rareza')).toBe('bronce');
    expect(within(dialogo).getByRole('article').getAttribute('data-division')).toBe('3');
    expect(screen.queryByText('¡Nuevo escalón alcanzado!')).toBeNull();
  });

  it('con movimiento reducido no hay jitter ni glow que crece', () => {
    render(escena());
    const dialogo = screen.getByRole('dialog');
    const marco = dialogo.querySelector('[data-cara="frente"]')!.parentElement!.parentElement as HTMLElement;
    expect(marco.style.transform).not.toMatch(/translateX|rotate\(/);
    expect(dialogo.querySelectorAll('[data-halo]')).toHaveLength(1);
    expect(dialogo.querySelector('[data-halo]')?.getAttribute('data-halo')).toBe('plata');
  });

  it('con movimiento el glow arranca con el color de la calidad anterior', () => {
    ajustes.reducido = false;
    render(escena());
    expect(screen.getByRole('dialog').querySelector('[data-halo]')?.getAttribute('data-halo')).toBe('bronce');
  });
});
