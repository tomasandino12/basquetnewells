import type { Rect } from './colision';

// Única fuente de verdad del layout: la carta se dibuja en estos % y el lienzo valida contra
// las mismas zonas, así lo que se ve protegido y lo que se rechaza no pueden desfasarse.

// ancho / alto del lienzo. Cuadrado: en el celular entran la carta y un margen para stickers a cada lado.
export const PROPORCION_DEL_LIENZO = 1;

export const CARTA_EN_LIENZO: Rect = { x: 18.5, y: 5, ancho: 63, alto: 90 };

// Pasa un rectángulo expresado en % de la carta a % del lienzo.
function enLienzo(r: Rect): Rect {
  return {
    x: CARTA_EN_LIENZO.x + (r.x * CARTA_EN_LIENZO.ancho) / 100,
    y: CARTA_EN_LIENZO.y + (r.y * CARTA_EN_LIENZO.alto) / 100,
    ancho: (r.ancho * CARTA_EN_LIENZO.ancho) / 100,
    alto: (r.alto * CARTA_EN_LIENZO.alto) / 100,
  };
}

// Medidas relativas a la carta; `CartaDeJugador` las usa para ubicar cada bloque.
export const AVATAR_EN_CARTA: Rect = { x: 30, y: 6, ancho: 64, alto: 40 };
export const OVR_EN_CARTA: Rect = { x: 6, y: 6, ancho: 22, alto: 24 };
export const STATS_EN_CARTA: Rect = { x: 8, y: 66, ancho: 84, alto: 28 };

// El avatar, el OVR y los 6 stats son lo que identifica a la carta: ahí no se pega nada.
// El nombre, el borde y todo el fondo sí aceptan stickers.
export const ZONAS_PROTEGIDAS: Rect[] = [AVATAR_EN_CARTA, OVR_EN_CARTA, STATS_EN_CARTA].map(enLienzo);

// Ancho de un sticker en % del ancho del lienzo. Su alto en % es esto dividido por
// PROPORCION_DEL_LIENZO (el sticker es cuadrado en píxeles).
export const TAMANIO_DE_STICKER = 14;
