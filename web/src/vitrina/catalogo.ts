import { Crown, Flame, Footprints, Hand, Rocket, Shield, Snowflake, Star, Target, Trophy, type LucideIcon } from 'lucide-react';
import type { RarezaDePremio } from './sobre';

// Cada sticker es una imagen o, si todavía no hay arte, un ícono en una insignia: así se enchufan
// PNG/WebP reales cambiando sólo `imageUrl` en esta lista, sin tocar ninguna pantalla.
export type Sticker = { id: string; nombre: string; rareza: RarezaDePremio; imageUrl?: string; icono: LucideIcon };

// `clase` vive en vitrina.css: los degradados son CSS, sin imágenes que bajar.
export type Fondo = { id: string; nombre: string; rareza: RarezaDePremio; clase: string };

export type Premio = { tipo: 'sticker'; item: Sticker } | { tipo: 'fondo'; item: Fondo };

export const STICKERS: Sticker[] = [
  { id: 'zapatillas', nombre: 'Zapatillas', rareza: 'comun', icono: Footprints },
  { id: 'escudo', nombre: 'Escudo', rareza: 'comun', icono: Shield },
  { id: 'triple', nombre: 'Triple', rareza: 'comun', icono: Target },
  { id: 'tapon', nombre: 'Tapón', rareza: 'comun', icono: Hand },
  { id: 'ice-in-my-veins', nombre: 'Ice in my veins', rareza: 'raro', icono: Snowflake },
  { id: 'volcada', nombre: 'Volcada', rareza: 'raro', icono: Rocket },
  { id: 'figura', nombre: 'Figura del partido', rareza: 'raro', icono: Star },
  { id: 'aro-en-llamas', nombre: 'Aro en llamas', rareza: 'epico', icono: Flame },
  { id: 'copa', nombre: 'Copa', rareza: 'epico', icono: Trophy },
  { id: 'corona', nombre: 'Corona', rareza: 'epico', icono: Crown },
];

export const FONDOS: Fondo[] = [
  { id: 'parquet', nombre: 'Parquet clásico', rareza: 'comun', clase: 'vt-fondo-parquet' },
  { id: 'cancha-nocturna', nombre: 'Cancha callejera nocturna', rareza: 'comun', clase: 'vt-fondo-nocturna' },
  { id: 'estadio', nombre: 'Estadio rojo y negro', rareza: 'raro', clase: 'vt-fondo-estadio' },
  { id: 'vestuario', nombre: 'Vestuario pro', rareza: 'epico', clase: 'vt-fondo-vestuario' },
];

// El escenario con el que arranca cualquier carta (la cancha de parquet): elegir otro es de la fase 2b.
export const FONDO_POR_DEFECTO: Fondo = FONDOS[0];

// Todo lo que puede salir de un sobre.
export const PREMIOS: (Premio & { rareza: RarezaDePremio })[] = [
  ...STICKERS.map((item) => ({ tipo: 'sticker' as const, item, rareza: item.rareza })),
  ...FONDOS.map((item) => ({ tipo: 'fondo' as const, item, rareza: item.rareza })),
];

export const stickerPorId = (id: string): Sticker | undefined => STICKERS.find((s) => s.id === id);
export const fondoPorId = (id: string): Fondo | undefined => FONDOS.find((f) => f.id === id);
