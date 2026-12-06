import { describe, expect, it } from 'vitest';
import { colorDeCalidad, mensajeDeSubida } from './mensajeDeSubida';
import type { Rareza } from './rareza';

describe('mensajeDeSubida', () => {
  it('nombra el próximo escalón y cuánto falta', () => {
    // OVR 71 = Oro II; el próximo es Oro III a los 75.
    const mensaje = mensajeDeSubida(71);
    expect(mensaje).toContain('Te faltan 4 de OVR para Oro III');
  });

  it('Leyenda no promete otro escalón', () => {
    const mensaje = mensajeDeSubida(90);
    expect(mensaje).not.toMatch(/Te faltan/);
    expect(mensaje.length).toBeGreaterThan(0);
  });

  it('cada calidad tiene su mensaje', () => {
    // Un OVR por calidad (con próximo escalón menos la última): los textos no se repiten.
    const mensajes = [41, 56, 68, 80, 95].map((ovr) => mensajeDeSubida(ovr).split(' Te faltan')[0]);
    expect(new Set(mensajes).size).toBe(5);
  });
});

describe('colorDeCalidad', () => {
  it('devuelve un color para cada calidad y Rojinegro toma el rojo del club', () => {
    document.documentElement.style.setProperty('--club', '#C00000');
    const calidades: Rareza[] = ['bronce', 'plata', 'oro', 'club', 'leyenda'];
    for (const c of calidades) expect(colorDeCalidad(c)).toMatch(/^#[0-9A-Fa-f]{6}$/);
    expect(colorDeCalidad('club')).toBe('#C00000');
    document.documentElement.style.removeProperty('--club');
  });
});
