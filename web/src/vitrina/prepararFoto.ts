// Preparar la foto en el celular, antes de subirla: abrirla, dibujar el encuadre y re-codificarla (webp; PNG o JPEG
// donde el navegador no sabe webp, como Safari). Pasar la
// foto por un canvas y volver a codificarla es lo que borra los metadatos de la original (EXIF, ubicación GPS,
// fecha, modelo del celular): el archivo que sale es una imagen nueva que sólo tiene los puntos del encuadre.
import { TOPE_BYTES, TIPO_DE_FOTO } from '@datos/fotoDeCarta.js';
import { ASPECTO_DE_LA_FOTO, ventanaDe, type Encuadre, type Medidas } from './encuadre';

/** El lado mayor con que se trabaja la foto en el celular (más grande no mejora una carta, y cuesta memoria y tiempo). */
export const LADO_MAXIMO = 1024;
/** Los altos con que se prueba el archivo final, de mejor a peor, hasta que entre en el tope del bucket. */
export const ALTOS_DE_FOTO = [600, 480, 360] as const;
export const CALIDADES = [0.9, 0.8, 0.7, 0.6, 0.5, 0.4] as const;
/**
 * PNG no tiene calidad que bajar: sigue achicando. La foto es más ancha que alta (ASPECTO_DE_LA_FOTO ≈ 1,07), así que a
 * 360 de alto un PNG con el fondo quitado puede pasar el tope; a 240 ni sin comprimir lo pasa (257 × 240 × 4 bytes).
 */
export const ALTOS_DE_FOTO_PNG = [...ALTOS_DE_FOTO, 300, 240] as const;

/** Los formatos con que puede salir la foto (TIPOS_DE_FOTO de @datos/fotoDeCarta.js, los que acepta el bucket). */
export type TipoDeFoto = 'image/webp' | 'image/png' | 'image/jpeg';

/** La foto no se pudo abrir, o el celular no codificó el formato pedido. El código va en `message`. */
export class FotoNoPreparada extends Error {
  constructor(readonly motivo: 'ILEGIBLE' | 'SIN_FORMATO' | 'PESADA' | 'SIN_CANVAS') {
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
 * Si este navegador codifica webp en un canvas. Safari no: `toBlob` devuelve PNG en silencio. Se pregunta una vez y
 * `tipoParaSubir` elige otro formato.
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

/**
 * El formato con que se codifica la foto: webp si el navegador sabe; si no, PNG cuando la foto tiene algo transparente
 * (JPEG no tiene transparencia y eso saldría negro) y JPEG cuando no (pesa mucho menos que PNG con una foto).
 * `conTransparencia` se pregunta sólo si no hay webp: mirar los puntos de la foto cuesta.
 */
export async function tipoParaSubir(conTransparencia: () => boolean): Promise<TipoDeFoto> {
  if (await puedeCodificarWebp()) return 'image/webp';
  return conTransparencia() ? 'image/png' : 'image/jpeg';
}

/**
 * Si algún punto de la foto no es del todo opaco: un PNG con fondo transparente que el recorte no tocó también lo es.
 * Si el navegador no deja leer los puntos, se asume que sí (PNG pesa más, pero no pinta nada de negro).
 */
export function tieneTransparencia(foto: HTMLCanvasElement): boolean {
  try {
    const { data } = contexto(foto).getImageData(0, 0, foto.width, foto.height);
    for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true;
    return false;
  } catch {
    return true;
  }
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
export async function vistaDelEncuadre(foto: HTMLCanvasElement, encuadre: Encuadre, alto = 360, tipo: TipoDeFoto = 'image/png'): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.height = alto;
  canvas.width = Math.round(alto * ASPECTO_DE_LA_FOTO);
  dibujarEncuadre(canvas, foto, encuadre);
  // PNG por defecto: lo sabe todo navegador, guarda la transparencia, y esta vista no se sube.
  const blob = await aBlob(canvas, tipo, 0.8);
  if (!blob) throw new FotoNoPreparada('SIN_FORMATO');
  return blob;
}

/**
 * La foto final: el encuadre dibujado en un canvas de 600 puntos de alto y codificado en `tipo` (webp por defecto),
 * probando calidades más bajas (y después alturas menores) hasta que entre en TOPE_BYTES. PNG no tiene calidad: sólo
 * baja la altura, hasta ALTOS_DE_FOTO_PNG. Lo que sale no lleva ningún dato de la original. Lanza `FotoNoPreparada`
 * si el celular no codifica ese formato o no hay forma de que entre en el tope.
 */
export async function codificarFoto(foto: HTMLCanvasElement, encuadre: Encuadre, tipo: TipoDeFoto = TIPO_DE_FOTO): Promise<Blob> {
  const calidades = tipo === 'image/png' ? [1] : CALIDADES;
  for (const alto of tipo === 'image/png' ? ALTOS_DE_FOTO_PNG : ALTOS_DE_FOTO) {
    const canvas = document.createElement('canvas');
    canvas.height = alto;
    canvas.width = Math.round(alto * ASPECTO_DE_LA_FOTO);
    dibujarEncuadre(canvas, foto, encuadre);
    for (const calidad of calidades) {
      const blob = await aBlob(canvas, tipo, calidad);
      if (!blob || blob.type !== tipo) throw new FotoNoPreparada('SIN_FORMATO');
      if (blob.size <= TOPE_BYTES) return blob;
    }
  }
  throw new FotoNoPreparada('PESADA');
}
