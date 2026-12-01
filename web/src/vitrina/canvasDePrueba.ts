// Un canvas y una imagen de mentira para probar la preparación de la foto en jsdom (que no dibuja nada). Sólo para
// las pruebas: cuenta lo que se dibuja y devuelve un Blob NUEVO en cada toBlob, que es lo que hace un canvas de verdad
// (el archivo que sale no comparte ni un byte con la foto original).
import { vi } from 'vitest';

export interface CanvasFalso {
  /** Cada drawImage: [origen, ...argumentos]. */
  dibujos: unknown[][];
  /** Cada toBlob: tipo y calidad pedidos, y el tamaño del canvas en ese momento. */
  codificaciones: { tipo: string; calidad: number; ancho: number; alto: number }[];
  direcciones: Blob[];
  restaurar: () => void;
}

interface Opciones {
  /** Cuánto pesa el archivo que sale para ese canvas y esa calidad. Por defecto, 40 KB. */
  peso?: (ancho: number, alto: number, calidad: number) => number;
  /** El tipo que devuelve toBlob, sea cual sea el pedido. */
  tipo?: string;
  /** Como Safari: si se pide webp devuelve image/png en silencio; PNG y JPEG salen como se piden. */
  sinWebp?: boolean;
  /** El tamaño de la foto que «decodifica» el Image de mentira. */
  foto?: { ancho: number; alto: number };
  /** La opacidad de todos los puntos que devuelve getImageData (255: opaca). */
  alfa?: number;
}

export function instalarCanvasFalso({ peso = () => 40 * 1024, tipo, sinWebp = false, foto = { ancho: 1500, alto: 2000 }, alfa = 255 }: Opciones = {}): CanvasFalso {
  const falso: CanvasFalso = { dibujos: [], codificaciones: [], direcciones: [], restaurar: () => {} };
  const contexto = {
    drawImage: (...args: unknown[]) => falso.dibujos.push(args),
    clearRect: () => {},
    createImageData: (ancho: number, alto: number) => ({ data: new Uint8ClampedArray(ancho * alto * 4), width: ancho, height: alto }),
    putImageData: () => {},
    getImageData: (_x: number, _y: number, ancho: number, alto: number) => {
      const data = new Uint8ClampedArray(ancho * alto * 4).fill(200);
      for (let i = 3; i < data.length; i += 4) data[i] = alfa;
      return { data, width: ancho, height: alto };
    },
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'high',
    globalCompositeOperation: 'source-over',
  };
  const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => contexto) as never);
  const toBlob = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, cb: BlobCallback, tipoPedido?: string, calidad?: number) {
    falso.codificaciones.push({ tipo: tipoPedido ?? 'image/png', calidad: calidad ?? 1, ancho: this.width, alto: this.height });
    const bytes = new Uint8Array(peso(this.width, this.height, calidad ?? 1)).fill(7);
    const pedido = tipoPedido ?? 'image/png';
    cb(new Blob([bytes], { type: tipo ?? (sinWebp && pedido === 'image/webp' ? 'image/png' : pedido) }));
  } as never);

  const ImagenOriginal = globalThis.Image;
  class ImagenFalsa {
    src = '';
    naturalWidth = foto.ancho;
    naturalHeight = foto.alto;
    decode = async () => {};
  }
  globalThis.Image = ImagenFalsa as unknown as typeof Image;

  let n = 0;
  const crear = vi.fn((blob: Blob) => {
    falso.direcciones.push(blob);
    return `blob:falso-${++n}`;
  });
  const soltar = vi.fn();
  const originales = { crear: URL.createObjectURL, soltar: URL.revokeObjectURL };
  URL.createObjectURL = crear as never;
  URL.revokeObjectURL = soltar as never;

  falso.restaurar = () => {
    getContext.mockRestore();
    toBlob.mockRestore();
    globalThis.Image = ImagenOriginal;
    URL.createObjectURL = originales.crear;
    URL.revokeObjectURL = originales.soltar;
  };
  return falso;
}
