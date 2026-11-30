// Preparar la foto en el celular, antes de subirla: abrirla, dibujar el encuadre y re-codificarla a webp. Pasar la
// foto por un canvas y volver a codificarla es lo que borra los metadatos de la original (EXIF, ubicación GPS,
// fecha, modelo del celular): el archivo que sale es una imagen nueva que sólo tiene los puntos del encuadre.
import { TOPE_BYTES, TIPO_DE_FOTO } from '@datos/fotoDeCarta.js';
import { ASPECTO_DE_LA_FOTO, ventanaDe, type Encuadre, type Medidas } from './encuadre';

/** El lado mayor con que se trabaja la foto en el celular (más grande no mejora una carta, y cuesta memoria y tiempo). */
export const LADO_MAXIMO = 1024;
/** Los altos con que se prueba el archivo final, de mejor a peor, hasta que entre en el tope del bucket. */
export const ALTOS_DE_FOTO = [600, 480, 360] as const;
export const CALIDADES = [0.9, 0.8, 0.7, 0.6, 0.5, 0.4] as const;

/** La foto no se pudo abrir, o el celular no sabe codificar webp. El código va en `message`. */
export class FotoNoPreparada extends Error {
  constructor(readonly motivo: 'ILEGIBLE' | 'SIN_WEBP' | 'PESADA' | 'SIN_CANVAS') {
    super(motivo);
  }
}

function contexto(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const c = canvas.getContext('2d');
  if (!c) throw new FotoNoPreparada('SIN_CANVAS');
  return c;
}

function aBlob(canvas: HTMLCanvasElement, tipo: string, calidad: number): Promise<Blob | null> {
  return new Promise((resolver) => canvas.toBlob(resolver, tipo, calidad));
}

let sabeWebp: Promise<boolean> | null = null;

/**
 * Si este navegador codifica webp en un canvas. Si no, `toBlob` devuelve otro formato en silencio y el bucket (sólo
 * webp) rechazaría la foto: se avisa antes de gastar tiempo y datos.
 */
export function puedeCodificarWebp(): Promise<boolean> {
  sabeWebp ??= (async () => {
    const prueba = document.createElement('canvas');
    prueba.width = prueba.height = 2;
    contexto(prueba);
    return (await aBlob(prueba, TIPO_DE_FOTO, 0.8))?.type === TIPO_DE_FOTO;
  })().catch(() => false);
  return sabeWebp;
}

/** Sólo para las pruebas: olvida si el navegador sabía codificar webp. */
export function olvidarSoporteDeWebp(): void {
  sabeWebp = null;
}

/**
 * Abre la foto que eligió el chico y la deja en un canvas de hasta LADO_MAXIMO. Con `<img>` y no con
 * `createImageBitmap`: el navegador aplica solo la orientación de la cámara, y la foto no sale de costado.
 */
export async function abrirFoto(archivo: Blob): Promise<HTMLCanvasElement> {
  const direccion = URL.createObjectURL(archivo);
  try {
    const imagen = new Image();
    imagen.src = direccion;
    await imagen.decode();
    const ancho = imagen.naturalWidth;
    const alto = imagen.naturalHeight;
    if (!ancho || !alto) throw new FotoNoPreparada('ILEGIBLE');
    const escala = Math.min(1, LADO_MAXIMO / Math.max(ancho, alto));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(ancho * escala));
    canvas.height = Math.max(1, Math.round(alto * escala));
    contexto(canvas).drawImage(imagen, 0, 0, canvas.width, canvas.height);
    return canvas;
  } catch (e) {
    throw e instanceof FotoNoPreparada ? e : new FotoNoPreparada('ILEGIBLE');
  } finally {
    URL.revokeObjectURL(direccion);
  }
}

/** Dibuja en `destino` (del tamaño que ya tiene) la ventana del encuadre: lo que se ve en la carta. */
export function dibujarEncuadre(destino: HTMLCanvasElement, foto: HTMLCanvasElement, encuadre: Encuadre): void {
  const medidas: Medidas = { ancho: foto.width, alto: foto.height };
  const v = ventanaDe(medidas, ASPECTO_DE_LA_FOTO, encuadre);
  const c = contexto(destino);
  c.clearRect(0, 0, destino.width, destino.height);
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';
  c.drawImage(foto, v.x, v.y, v.ancho, v.alto, 0, 0, destino.width, destino.height);
}

/** Una vista chica del encuadre, para mostrarla en la carta mientras el chico lo mueve. Es descartable. */
export async function vistaDelEncuadre(foto: HTMLCanvasElement, encuadre: Encuadre, alto = 360): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.height = alto;
  canvas.width = Math.round(alto * ASPECTO_DE_LA_FOTO);
  dibujarEncuadre(canvas, foto, encuadre);
  const blob = await aBlob(canvas, TIPO_DE_FOTO, 0.8);
  if (!blob) throw new FotoNoPreparada('SIN_WEBP');
  return blob;
}

/**
 * La foto final: el encuadre dibujado en un canvas de 600 puntos de alto y codificado a webp, probando calidades
 * más bajas (y después alturas menores) hasta que entre en TOPE_BYTES. Lo que sale no lleva ningún dato de la
 * original. Lanza `FotoNoPreparada` si el celular no codifica webp o no hay forma de que entre en el tope.
 */
export async function codificarFoto(foto: HTMLCanvasElement, encuadre: Encuadre): Promise<Blob> {
  for (const alto of ALTOS_DE_FOTO) {
    const canvas = document.createElement('canvas');
    canvas.height = alto;
    canvas.width = Math.round(alto * ASPECTO_DE_LA_FOTO);
    dibujarEncuadre(canvas, foto, encuadre);
    for (const calidad of CALIDADES) {
      const blob = await aBlob(canvas, TIPO_DE_FOTO, calidad);
      if (!blob || blob.type !== TIPO_DE_FOTO) throw new FotoNoPreparada('SIN_WEBP');
      if (blob.size <= TOPE_BYTES) return blob;
    }
  }
  throw new FotoNoPreparada('PESADA');
}
