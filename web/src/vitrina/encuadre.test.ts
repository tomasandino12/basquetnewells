import { describe, expect, it } from 'vitest';
import { ASPECTO_DE_LA_FOTO, ZOOM_MAX, ZOOM_MIN, arrastrar, conZoom, encuadreInicial, normalizar, ventanaDe } from './encuadre';

const retrato = { ancho: 768, alto: 1024 };
const paisaje = { ancho: 1024, alto: 600 };

describe('encuadre de la foto', () => {
  it('la ventana tiene el aspecto de la zona de la foto en la carta (72 % × 47 % de una carta 63:90)', () => {
    expect(ASPECTO_DE_LA_FOTO).toBeCloseTo((72 * 63) / (47 * 90), 6);
  });

  it('sin zoom la ventana llena la foto a lo ancho (retrato) o a lo alto (paisaje) y nunca se sale', () => {
    const a = ventanaDe(retrato, ASPECTO_DE_LA_FOTO, { zoom: 1, cx: 0, cy: 0 });
    expect(a.ancho).toBeCloseTo(768);
    expect(a.ancho / a.alto).toBeCloseTo(ASPECTO_DE_LA_FOTO, 6);
    expect(a.x).toBe(0);
    expect(a.y).toBe(0);
    const b = ventanaDe(paisaje, ASPECTO_DE_LA_FOTO, { zoom: 1, cx: 5000, cy: 5000 });
    expect(b.alto).toBeCloseTo(600);
    expect(b.x + b.ancho).toBeCloseTo(1024);
    expect(b.y).toBe(0);
  });

  it('con zoom la ventana se achica y sigue adentro de la foto, aunque el centro pedido esté afuera', () => {
    const v = ventanaDe(retrato, ASPECTO_DE_LA_FOTO, { zoom: 2, cx: -50, cy: 99999 });
    expect(v.ancho).toBeCloseTo(384);
    expect(v.x).toBe(0);
    expect(v.y + v.alto).toBeCloseTo(1024);
    // El zoom se acota a [1, 3].
    expect(ventanaDe(retrato, ASPECTO_DE_LA_FOTO, { zoom: 10, cx: 0, cy: 0 }).ancho).toBeCloseTo(768 / ZOOM_MAX);
    expect(ventanaDe(retrato, ASPECTO_DE_LA_FOTO, { zoom: 0.2, cx: 0, cy: 0 }).ancho).toBeCloseTo(768 / ZOOM_MIN);
  });

  it('arranca centrada de lado a lado y con la cabeza cerca del borde de arriba', () => {
    const e = encuadreInicial(retrato, ASPECTO_DE_LA_FOTO);
    const v = ventanaDe(retrato, ASPECTO_DE_LA_FOTO, e);
    expect(e.zoom).toBe(1);
    expect(v.x + v.ancho / 2).toBeCloseTo(384);
    const sobra = 1024 - v.alto;
    expect(v.y).toBeCloseTo(sobra * 0.12, 4);
  });

  it('arrastrar mueve la foto como el dedo: el dedo baja y se ve lo de más arriba', () => {
    const inicio = normalizar(retrato, ASPECTO_DE_LA_FOTO, { zoom: 1, cx: 384, cy: 700 });
    const v0 = ventanaDe(retrato, ASPECTO_DE_LA_FOTO, inicio);
    const despues = arrastrar(retrato, ASPECTO_DE_LA_FOTO, inicio, 0, 0.1);
    const v1 = ventanaDe(retrato, ASPECTO_DE_LA_FOTO, despues);
    expect(v1.y).toBeCloseTo(v0.y - 0.1 * v0.alto, 4);
    expect(v1.x).toBeCloseTo(v0.x, 4);
  });

  it('arrastrar más allá del borde se frena en el borde', () => {
    const inicio = encuadreInicial(retrato, ASPECTO_DE_LA_FOTO);
    const e = arrastrar(retrato, ASPECTO_DE_LA_FOTO, inicio, 5, 5);
    const v = ventanaDe(retrato, ASPECTO_DE_LA_FOTO, e);
    expect(v.y).toBe(0);
    expect(v.x).toBe(0);
  });

  it('cambiar el zoom deja el centro donde estaba y lo mete en la foto', () => {
    const inicio = normalizar(retrato, ASPECTO_DE_LA_FOTO, { zoom: 1, cx: 384, cy: 700 });
    const c = ventanaDe(retrato, ASPECTO_DE_LA_FOTO, inicio);
    const e = conZoom(retrato, ASPECTO_DE_LA_FOTO, inicio, 2);
    const v = ventanaDe(retrato, ASPECTO_DE_LA_FOTO, e);
    expect(e.zoom).toBe(2);
    expect(v.x + v.ancho / 2).toBeCloseTo(c.x + c.ancho / 2, 4);
    expect(v.y + v.alto / 2).toBeCloseTo(c.y + c.alto / 2, 4);
  });
});
