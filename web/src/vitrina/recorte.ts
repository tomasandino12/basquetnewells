// Sacarle el fondo a la foto de la carta DENTRO del celular. Decisión y mediciones: docs/decisiones/recorte-de-foto.md.
//
// MediaPipe Tasks Vision 1.2.3 (Apache-2.0) con el modelo selfie_multiclass_256x256 (Apache-2.0), en CPU. Todo sale
// de nuestro dominio: el .wasm y su cargador los empaqueta Vite (`?url`) y el modelo está en web/public/recorte/.
// La foto no sale del teléfono. Este módulo se importa sólo cuando el chico elige una foto (import dinámico de
// SubirFoto), así que el paquete y el modelo no pesan al abrir la app.
import { ImageSegmenter } from '@mediapipe/tasks-vision';
import cargadorDelWasm from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import binarioDelWasm from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';
import { PROPORCION_MINIMA_DE_PERSONA, alfaDeLaMascara, proporcionDePersona } from './mascaraDeRecorte';
import { cerrarLaPuertaATerceros } from './sinTelemetria';

/** Dónde está el modelo: nuestro dominio, nunca Google ni Hugging Face. */
export const DIRECCION_DEL_MODELO = `${import.meta.env.BASE_URL}recorte/selfie_multiclass_256x256.tflite`;

/** Lo que pesa el archivo del modelo (bytes). Sirve para la barra de progreso y para saber si se bajó entero. */
export const BYTES_DEL_MODELO = 16_371_837;

/** El recorte falló y la foto sigue como estaba: el motivo, para que la pantalla lo cuente. */
export class RecorteFallido extends Error {
  constructor(readonly motivo: 'SIN_PERSONA' | 'MODELO_INCOMPLETO' | 'SIN_MASCARA') {
    super(motivo);
  }
}

export interface Recortador {
  /** Una copia de la foto con transparencia donde estaba el fondo. Lanza `RecorteFallido` si no encontró a nadie. */
  quitarFondo(foto: HTMLCanvasElement): HTMLCanvasElement;
  /** Libera el modelo y la memoria del wasm. */
  cerrar(): void;
}

/** Baja el modelo de nuestro dominio avisando cuánto lleva (0 a 1). Lanza si se corta o llega incompleto. */
async function bajarElModelo(alProgreso?: (fraccion: number) => void): Promise<Uint8Array> {
  const respuesta = await fetch(DIRECCION_DEL_MODELO, { credentials: 'same-origin' });
  if (!respuesta.ok) throw new Error(`No se pudo bajar el modelo (${respuesta.status})`);
  if (!respuesta.body) {
    const entero = new Uint8Array(await respuesta.arrayBuffer());
    alProgreso?.(1);
    return entero;
  }
  const lector = respuesta.body.getReader();
  const trozos: Uint8Array[] = [];
  let recibidos = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    trozos.push(value);
    recibidos += value.length;
    // La respuesta puede venir comprimida: se mide contra el peso conocido del archivo, sin pasarse de 1.
    alProgreso?.(Math.min(recibidos / BYTES_DEL_MODELO, 1));
  }
  const modelo = new Uint8Array(recibidos);
  let desde = 0;
  for (const trozo of trozos) {
    modelo.set(trozo, desde);
    desde += trozo.length;
  }
  if (recibidos !== BYTES_DEL_MODELO) throw new RecorteFallido('MODELO_INCOMPLETO');
  return modelo;
}

/** Pone en `salida` la foto con la transparencia `alfa` (de `ancho` × `alto` puntos, escalada al tamaño de la foto). */
function aplicarLaMascara(foto: HTMLCanvasElement, alfa: Uint8ClampedArray, ancho: number, alto: number): HTMLCanvasElement {
  const mascara = document.createElement('canvas');
  mascara.width = ancho;
  mascara.height = alto;
  const contextoDeMascara = mascara.getContext('2d');
  const salida = document.createElement('canvas');
  salida.width = foto.width;
  salida.height = foto.height;
  const contexto = salida.getContext('2d');
  if (!contextoDeMascara || !contexto) throw new Error('El navegador no puede dibujar la foto');

  const puntos = contextoDeMascara.createImageData(ancho, alto);
  for (let i = 0; i < alfa.length; i++) puntos.data[i * 4 + 3] = alfa[i];
  contextoDeMascara.putImageData(puntos, 0, 0);

  contexto.drawImage(foto, 0, 0);
  // «destination-in» deja sólo lo que cae donde la máscara es opaca; al agrandarla se suaviza el borde.
  contexto.globalCompositeOperation = 'destination-in';
  contexto.imageSmoothingEnabled = true;
  contexto.imageSmoothingQuality = 'high';
  contexto.drawImage(mascara, 0, 0, foto.width, foto.height);
  return salida;
}

/**
 * Baja el modelo (`alProgreso`, 0 a 1) y arma el segmentador. Es la parte lenta: unos 18 MB la primera vez en un
 * celular, unos 2 segundos por foto después. Lanza si algo falla; la pantalla sigue con la foto sin recortar.
 */
export async function crearRecortador(alProgreso?: (fraccion: number) => void): Promise<Recortador> {
  // Antes de que el paquete pueda hablar con nadie (ver sinTelemetria.ts).
  cerrarLaPuertaATerceros();
  const modelo = await bajarElModelo(alProgreso);
  const segmentador = await ImageSegmenter.createFromOptions(
    { wasmLoaderPath: cargadorDelWasm, wasmBinaryPath: binarioDelWasm },
    { baseOptions: { modelAssetBuffer: modelo, delegate: 'CPU' }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false },
  );
  return {
    quitarFondo(foto) {
      const resultado = segmentador.segment(foto);
      try {
        // La clase 0 del modelo multiclase es el fondo: lo que no es fondo es persona.
        const fondo = resultado.confidenceMasks?.[0];
        if (!fondo) throw new RecorteFallido('SIN_MASCARA');
        const alfa = alfaDeLaMascara(fondo.getAsFloat32Array());
        if (proporcionDePersona(alfa) < PROPORCION_MINIMA_DE_PERSONA) throw new RecorteFallido('SIN_PERSONA');
        return aplicarLaMascara(foto, alfa, fondo.width, fondo.height);
      } finally {
        resultado.close();
      }
    },
    cerrar() {
      segmentador.close();
    },
  };
}
