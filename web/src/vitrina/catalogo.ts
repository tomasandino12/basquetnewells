import { Crown, Flame, Footprints, Hand, Rocket, Shield, Snowflake, Star, Target, Trophy, type LucideIcon } from 'lucide-react';
import { FONDOS_DE_ESCENARIO, STICKERS as IDS_DE_STICKERS } from '@datos/coleccion.js';
import type { RarezaDePremio } from './sobre';

// Cada sticker es una imagen o, si todavía no hay arte, un ícono en una insignia: así se enchufan
// PNG/WebP reales cambiando sólo `imageUrl` en esta lista, sin tocar ninguna pantalla.
export type Sticker = { id: string; nombre: string; rareza: RarezaDePremio; imageUrl?: string; icono: LucideIcon };

// `clase` vive en vitrina.css: los degradados son CSS, sin imágenes que bajar.
export type Fondo = { id: string; nombre: string; rareza: RarezaDePremio; clase: string };

export type Premio = { tipo: 'sticker'; item: Sticker } | { tipo: 'fondo'; item: Fondo };

// Los ids y la rareza son de src/data/coleccion.js (el espejo de la base, 0077); acá sólo va el arte. Un id sin arte
// rompe al cargar, a propósito: es un coleccionable que se sumó en un solo lado.
type ArteDeSticker = Pick<Sticker, 'nombre' | 'icono' | 'imageUrl'>;
const ARTE_DE_STICKER: Record<string, ArteDeSticker> = {
  zapatillas: { nombre: 'Zapatillas', icono: Footprints },
  escudo: { nombre: 'Escudo', icono: Shield },
  triple: { nombre: 'Triple', icono: Target },
  tapon: { nombre: 'Tapón', icono: Hand },
  'ice-in-my-veins': { nombre: 'Ice in my veins', icono: Snowflake },
  volcada: { nombre: 'Volcada', icono: Rocket },
  figura: { nombre: 'Figura del partido', icono: Star },
  'aro-en-llamas': { nombre: 'Aro en llamas', icono: Flame },
  copa: { nombre: 'Copa', icono: Trophy },
  corona: { nombre: 'Corona', icono: Crown },
};

const ARTE_DE_FONDO: Record<string, Pick<Fondo, 'nombre' | 'clase'>> = {
  parquet: { nombre: 'Parquet clásico', clase: 'vt-fondo-parquet' },
  'cancha-nocturna': { nombre: 'Cancha callejera nocturna', clase: 'vt-fondo-nocturna' },
  estadio: { nombre: 'Estadio rojo y negro', clase: 'vt-fondo-estadio' },
  vestuario: { nombre: 'Vestuario pro', clase: 'vt-fondo-vestuario' },
};

function arte<T>(tabla: Record<string, T>, id: string): T {
  const a = tabla[id];
  if (!a) throw new Error(`Falta el arte de "${id}" en catalogo.ts`);
  return a;
}

export const STICKERS: Sticker[] = IDS_DE_STICKERS.map(({ id, rareza }) => ({ id, rareza, ...arte(ARTE_DE_STICKER, id) }));

export const FONDOS: Fondo[] = FONDOS_DE_ESCENARIO.map(({ id, rareza }) => ({ id, rareza, ...arte(ARTE_DE_FONDO, id) }));

// El escenario con el que arranca cualquier carta (la cancha de parquet): elegir otro es de la fase 2b.
export const FONDO_POR_DEFECTO: Fondo = FONDOS[0];

// Todo lo que puede salir de un sobre.
export const PREMIOS: (Premio & { rareza: RarezaDePremio })[] = [
  ...STICKERS.map((item) => ({ tipo: 'sticker' as const, item, rareza: item.rareza })),
  ...FONDOS.map((item) => ({ tipo: 'fondo' as const, item, rareza: item.rareza })),
];

export const stickerPorId = (id: string): Sticker | undefined => STICKERS.find((s) => s.id === id);
export const fondoPorId = (id: string): Fondo | undefined => FONDOS.find((f) => f.id === id);
