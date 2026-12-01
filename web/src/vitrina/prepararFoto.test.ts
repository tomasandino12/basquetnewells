import { afterEach, describe, expect, it, vi } from 'vitest';
import { TOPE_BYTES } from '@datos/fotoDeCarta.js';
import { ASPECTO_DE_LA_FOTO, encuadreInicial } from './encuadre';
import { instalarCanvasFalso, type CanvasFalso } from './canvasDePrueba';
import {
  ALTOS_DE_FOTO, ALTOS_DE_FOTO_PNG, CALIDADES, LADO_MAXIMO, abrirFoto, codificarFoto, olvidarSoporteDeWebp, puedeCodificarWebp,
  tieneTransparencia, tipoParaSubir,
} from './prepararFoto';

let falso: CanvasFalso;
afterEach(() => {
  falso?.restaurar();
  olvidarSoporteDeWebp();
});

const fotoDe = (ancho: number, alto: number) => Object.assign(document.createElement('canvas'), { width: ancho, height: alto });

describe('preparar la foto en el celular', () => {
  it('abre la foto y la achica a 1024 de lado mayor, sin agrandar las chicas', async () => {
    falso = instalarCanvasFalso({ foto: { ancho: 3000, alto: 4000 } });
    const grande = await abrirFoto(new Blob(['x']));
    expect([grande.width, grande.height]).toEqual([768, LADO_MAXIMO]);
    falso.restaurar();
    falso = instalarCanvasFalso({ foto: { ancho: 400, alto: 300 } });
    const chica = await abrirFoto(new Blob(['x']));
    expect([chica.width, chica.height]).toEqual([400, 300]);
  });

  it('una foto que no se puede abrir falla con ILEGIBLE', async () => {
    falso = instalarCanvasFalso({ foto: { ancho: 0, alto: 0 } });
    await expect(abrirFoto(new Blob(['x']))).rejects.toMatchObject({ message: 'ILEGIBLE' });
  });

  it('el archivo final es webp de 600 de alto, con el aspecto de la ventana de la carta', async () => {
    falso = instalarCanvasFalso();
    const foto = fotoDe(768, 1024);
    const blob = await codificarFoto(foto, encuadreInicial({ ancho: 768, alto: 1024 }, ASPECTO_DE_LA_FOTO));
    expect(blob.type).toBe('image/webp');
    expect(blob.size).toBeLessThanOrEqual(TOPE_BYTES);
    expect(falso.codificaciones[0]).toMatchObject({ tipo: 'image/webp', calidad: CALIDADES[0], alto: ALTOS_DE_FOTO[0], ancho: Math.round(600 * ASPECTO_DE_LA_FOTO) });
  });

  it('si no entra en 300 KB baja la calidad y, si hace falta, el alto', async () => {
    falso = instalarCanvasFalso({ peso: (_a, alto, calidad) => (alto === 600 ? 900_000 * calidad : 400_000 * calidad) });
    const blob = await codificarFoto(fotoDe(768, 1024), encuadreInicial({ ancho: 768, alto: 1024 }, ASPECTO_DE_LA_FOTO));
    expect(blob.size).toBeLessThanOrEqual(TOPE_BYTES);
    // A 600 de alto ninguna calidad entra; a 480 entra recién con una calidad más baja que la primera.
    const ultima = falso.codificaciones[falso.codificaciones.length - 1];
    expect(ultima.alto).toBe(480);
    expect(ultima.calidad).toBeLessThan(CALIDADES[0]);
  });

  it('si ninguna combinación entra, falla con PESADA y no devuelve un archivo que el bucket rechazaría', async () => {
    falso = instalarCanvasFalso({ peso: () => TOPE_BYTES + 1 });
    await expect(codificarFoto(fotoDe(768, 1024), encuadreInicial({ ancho: 768, alto: 1024 }, ASPECTO_DE_LA_FOTO))).rejects.toMatchObject({ message: 'PESADA' });
  });

  it('un navegador que no codifica webp devuelve otro formato en silencio: se detecta, antes y después', async () => {
    falso = instalarCanvasFalso({ sinWebp: true });
    expect(await puedeCodificarWebp()).toBe(false);
    await expect(codificarFoto(fotoDe(768, 1024), encuadreInicial({ ancho: 768, alto: 1024 }, ASPECTO_DE_LA_FOTO))).rejects.toMatchObject({ message: 'SIN_FORMATO' });
    falso.restaurar();
    olvidarSoporteDeWebp();
    falso = instalarCanvasFalso();
    expect(await puedeCodificarWebp()).toBe(true);
  });

  it('sin webp (Safari) usa PNG si la foto tiene algo transparente y JPEG si no; con webp, siempre webp', async () => {
    falso = instalarCanvasFalso({ sinWebp: true });
    expect(await tipoParaSubir(() => true)).toBe('image/png');
    expect(await tipoParaSubir(() => false)).toBe('image/jpeg');
    falso.restaurar();
    olvidarSoporteDeWebp();
    falso = instalarCanvasFalso();
    // Con webp no hace falta mirar los puntos de la foto.
    const mirar = vi.fn(() => true);
    expect(await tipoParaSubir(mirar)).toBe('image/webp');
    expect(mirar).not.toHaveBeenCalled();
  });

  it('tieneTransparencia: un solo punto no del todo opaco alcanza', () => {
    falso = instalarCanvasFalso({ alfa: 255 });
    expect(tieneTransparencia(fotoDe(4, 4))).toBe(false);
    falso.restaurar();
    falso = instalarCanvasFalso({ alfa: 254 });
    expect(tieneTransparencia(fotoDe(4, 4))).toBe(true);
  });

  it('PNG entra siempre en el tope: en el último alto, ni sin comprimir lo pasa', async () => {
    const ultimo = ALTOS_DE_FOTO_PNG[ALTOS_DE_FOTO_PNG.length - 1];
    // Un byte de filtro por fila más los encabezados, con margen.
    expect(Math.round(ultimo * ASPECTO_DE_LA_FOTO) * ultimo * 4 + ultimo + 1024).toBeLessThanOrEqual(TOPE_BYTES);
    // El peor PNG posible: lo que pesan los puntos sin comprimir.
    falso = instalarCanvasFalso({ sinWebp: true, peso: (ancho, alto) => ancho * alto * 4 + alto });
    const blob = await codificarFoto(fotoDe(768, 1024), encuadreInicial({ ancho: 768, alto: 1024 }, ASPECTO_DE_LA_FOTO), 'image/png');
    expect(blob.type).toBe('image/png');
    expect(blob.size).toBeLessThanOrEqual(TOPE_BYTES);
  });

  it('PNG no tiene calidad: sólo baja la altura hasta que entra en el tope', async () => {
    // Pesa de más a 600 y entra a 480.
    falso = instalarCanvasFalso({ sinWebp: true, peso: (_ancho, alto) => (alto > 480 ? TOPE_BYTES + 1 : TOPE_BYTES) });
    const blob = await codificarFoto(fotoDe(768, 1024), encuadreInicial({ ancho: 768, alto: 1024 }, ASPECTO_DE_LA_FOTO), 'image/png');
    expect(blob.type).toBe('image/png');
    expect(falso.codificaciones.map((c) => [c.tipo, c.alto])).toEqual([['image/png', 600], ['image/png', 480]]);
  });

  it('JPEG prueba calidades como webp y sale como JPEG', async () => {
    falso = instalarCanvasFalso({ sinWebp: true });
    const blob = await codificarFoto(fotoDe(768, 1024), encuadreInicial({ ancho: 768, alto: 1024 }, ASPECTO_DE_LA_FOTO), 'image/jpeg');
    expect(blob.type).toBe('image/jpeg');
    expect(falso.codificaciones[0]).toMatchObject({ tipo: 'image/jpeg', calidad: CALIDADES[0], alto: 600 });
  });
});
