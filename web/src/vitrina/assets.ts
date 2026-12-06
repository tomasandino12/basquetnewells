/**
 * Dónde vive el arte de la economía de la Vitrina (ECONOMIA-SPEC.md, «Assets»). Tomás sube los webp a mano a las
 * carpetas de public/ de la raíz; el código sólo arma la ruta y, si el archivo todavía no está, <ImagenConFallback>
 * muestra una superficie neutra.
 *
 * Rutas públicas y no import.meta.glob (como hace catalogo.ts con los stickers): glob resuelve al compilar, así que
 * un sobre que se sube después no aparecería hasta tocar código. Van con /public/ adelante porque en Vercel la raíz
 * del repo es la salida (vercel.json, outputDirectory «.»), igual que /public/stickers de la app vieja; no dependen
 * de la base /nueva/ de Vite. En desarrollo las sirve el plugin `servirArteDeLaVitrina` de vite.config.ts.
 */
export type TipoDeAsset = 'sobre' | 'escenario' | 'fondo_carta' | 'sticker';

/** La carpeta de public/ y el prefijo del archivo de cada tipo. `vite.config.ts` sirve las mismas en desarrollo. */
export const CARPETA_DE_ASSET: Readonly<Record<TipoDeAsset, { carpeta: string; prefijo: string }>> = Object.freeze({
  sobre: { carpeta: 'packs', prefijo: 'sobre-' },
  escenario: { carpeta: 'escenarios', prefijo: '' },
  fondo_carta: { carpeta: 'fondos-carta', prefijo: '' },
  sticker: { carpeta: 'stickers', prefijo: '' },
});

// Los ids son slugs del catálogo (minúsculas, números y guiones). Uno raro no arma una ruta que salga de la carpeta.
const ID_VALIDO = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Escenarios cuyo id de la base (0077) no es el nombre del archivo: el arte definitivo llegó con otros nombres y el
 * id no se cambia (está guardado en colecciones y vitrinas). Los webp salen de scripts/process-assets.py.
 */
export const ARCHIVO_DE_ESCENARIO: Readonly<Record<string, string>> = Object.freeze({
  parquet: 'claudio-newell',
  'cancha-nocturna': 'cancha-terminal',
  estadio: 'noche-de-final',
  vestuario: 'vestuario-local',
});

/** La URL del webp de un ítem; para 'sobre', `id` es la calidad (bronce, plata, oro, club, leyenda). */
export function assetUrl(tipo: TipoDeAsset, id: string): string {
  if (!ID_VALIDO.test(id)) throw new Error(`id de asset inválido: ${id}`);
  const { carpeta, prefijo } = CARPETA_DE_ASSET[tipo];
  const archivo = tipo === 'escenario' ? (ARCHIVO_DE_ESCENARIO[id] ?? id) : id;
  return `/public/${carpeta}/${prefijo}${archivo}.webp`;
}
