import { FONDOS_DE_ESCENARIO, GAJOS_DE_LA_RULETA, STICKERS as IDS_DE_STICKERS, STICKERS_NBA, STICKERS_RESERVADOS } from '@datos/coleccion.js';
import type { RarezaDePremio } from './sobre';

/** Las pestañas del cajón de stickers. */
export type CategoriaDeSticker = 'newells' | 'basquet' | 'nba' | 'logros';

export const CATEGORIAS_DE_STICKER: readonly { id: CategoriaDeSticker; nombre: string }[] = [
  { id: 'newells', nombre: "Newell's" },
  { id: 'basquet', nombre: 'Básquet' },
  { id: 'nba', nombre: 'NBA' },
  { id: 'logros', nombre: 'Logros' },
];

/** Cómo se consigue uno que todavía no se tiene: lo muestra el candado del cajón. */
export type OrigenDeSticker = 'inicial' | 'ruleta' | 'logro' | 'sobre';

// Cada sticker es un calco troquelado de verdad (webp con fondo transparente y su borde blanco), recortado de las
// planchas por scripts/stickers/recortar.py. La sombra la pone CSS.
export type Sticker = { id: string; nombre: string; rareza: RarezaDePremio; categoria: CategoriaDeSticker; origen: OrigenDeSticker; imageUrl: string };

// `clase` vive en vitrina.css: los degradados son CSS, sin imágenes que bajar.
export type Fondo = { id: string; nombre: string; rareza: RarezaDePremio; clase: string };

export type Premio = { tipo: 'sticker'; item: Sticker } | { tipo: 'fondo'; item: Fondo };

// Vite les pone hash y los sirve desde /nueva; en las pruebas son rutas. Un id sin imagen rompe al cargar (abajo).
const IMAGENES = import.meta.glob<string>('../../../public/stickers/*.webp', { eager: true, query: '?url', import: 'default' });
const imagenDe = (id: string): string | undefined => IMAGENES[`../../../public/stickers/${id}.webp`];

// Los ids y la rareza son de src/data/coleccion.js (el espejo de la base, 0077 y 0078); acá sólo va el arte. Un id
// sin arte rompe al cargar, a propósito: es un coleccionable que se sumó en un solo lado. `tapon` y `zapatillas` son
// ids de 0077 que quedaron con otro dibujo (ver coleccion.js): el nombre es el del dibujo.
type ArteDeSticker = Pick<Sticker, 'nombre' | 'categoria'>;
const ARTE_DE_STICKER: Record<string, ArteDeSticker> = {
  zapatillas: { nombre: 'Zapatillas', categoria: 'basquet' },
  triple: { nombre: 'Triple', categoria: 'logros' },
  tapon: { nombre: 'Pelota en el dedo', categoria: 'basquet' },
  'ice-in-my-veins': { nombre: 'Ice in my veins', categoria: 'logros' },
  volcada: { nombre: 'Volcada', categoria: 'basquet' },
  'aro-en-llamas': { nombre: 'En llamas', categoria: 'logros' },
  copa: { nombre: 'Copa', categoria: 'logros' },
  corona: { nombre: 'Corona MVP', categoria: 'logros' },
  bandera: { nombre: 'Bandera rojinegra', categoria: 'newells' },
  'latido-leproso': { nombre: 'Latido leproso', categoria: 'newells' },
  glorioso: { nombre: 'Glorioso', categoria: 'newells' },
  megafono: { nombre: 'Megáfono', categoria: 'newells' },
  'escudo-historico': { nombre: 'Escudo histórico', categoria: 'newells' },
  'escudo-estrellas': { nombre: 'Escudo con estrellas', categoria: 'newells' },
  'escudo-clasico': { nombre: 'Escudo clásico', categoria: 'newells' },
  'amar-estos-colores': { nombre: 'Amar estos colores', categoria: 'newells' },
  'nob-letras': { nombre: 'NOB', categoria: 'newells' },
  'nob-ovalo': { nombre: 'NOB óvalo', categoria: 'newells' },
  'nob-1903': { nombre: 'NOB 1903', categoria: 'newells' },
  'newells-letras': { nombre: "Newell's", categoria: 'newells' },
  'silencio-no-es-mi-idioma': { nombre: 'El silencio no es mi idioma', categoria: 'newells' },
  'prohibido-el-silencio': { nombre: 'Prohibido el silencio', categoria: 'newells' },
  'dejarlo-todo': { nombre: "Dejarlo todo por Newell's", categoria: 'newells' },
  'dos-colores-una-pasion': { nombre: 'Dos colores, una pasión', categoria: 'newells' },
  'banner-rojinegro': { nombre: 'Banner rojinegro', categoria: 'newells' },
  tablero: { nombre: 'Tablero', categoria: 'basquet' },
  'red-limpia': { nombre: 'Red limpia', categoria: 'basquet' },
  adentro: { nombre: '¡Adentro!', categoria: 'basquet' },
  pizarra: { nombre: 'Pizarra táctica', categoria: 'basquet' },
  'estadio-cubierto': { nombre: 'Estadio cubierto', categoria: 'newells' },
  'fundado-1903': { nombre: 'Desde 1903', categoria: 'newells' },
  'estrella-74': { nombre: 'Estrella 74', categoria: 'newells' },
  'si-muero-lepra': { nombre: 'Si muero, que sea de Lepra', categoria: 'newells' },
  'mas-grande-del-interior': { nombre: 'El más grande del interior', categoria: 'newells' },
  coloso: { nombre: 'El Coloso', categoria: 'newells' },
  'escudo-monograma': { nombre: 'Escudo monograma', categoria: 'newells' },
  'tablero-roto': { nombre: 'Tablero roto', categoria: 'logros' },
  'cero-uno': { nombre: 'Sobre la chicharra', categoria: 'logros' },
  // 0082: la plancha de NBA (logos, el Jumpman, jugadores). Los jugadores van por equipo y número, sin nombre.
  'pelota-corona': { nombre: 'Pelota coronada', categoria: 'nba' },
  nuggets: { nombre: 'Denver Nuggets', categoria: 'nba' },
  'mano-pelota': { nombre: 'Pelota en la mano', categoria: 'nba' },
  'aro-y-red': { nombre: 'Aro y red', categoria: 'nba' },
  knicks: { nombre: 'New York Knicks', categoria: 'nba' },
  raptors: { nombre: 'Toronto Raptors', categoria: 'nba' },
  basketball: { nombre: 'Basketball', categoria: 'nba' },
  'gorra-nba': { nombre: 'Gorra NBA', categoria: 'nba' },
  heat: { nombre: 'Miami Heat', categoria: 'nba' },
  'warriors-festejo': { nombre: 'Festejo Warriors', categoria: 'nba' },
  'orlando-magic': { nombre: 'Orlando Magic', categoria: 'nba' },
  'pelota-nba': { nombre: 'Pelota NBA', categoria: 'nba' },
  'spurs-espuela': { nombre: 'Espuela de los Spurs', categoria: 'nba' },
  'bulls-letras': { nombre: 'Bulls', categoria: 'nba' },
  'jugador-pelota': { nombre: 'Con la pelota', categoria: 'nba' },
  'entradas-nba': { nombre: 'Entradas NBA', categoria: 'nba' },
  spurs: { nombre: 'San Antonio Spurs', categoria: 'nba' },
  'mano-lakers': { nombre: 'Mano de espuma Lakers', categoria: 'nba' },
  'magic-1': { nombre: 'Magic #1', categoria: 'nba' },
  'zapatilla-retro': { nombre: 'Zapatilla retro', categoria: 'nba' },
  'logo-nba': { nombre: 'Logo NBA', categoria: 'nba' },
  'lakers-24': { nombre: 'Lakers #24', categoria: 'nba' },
  'warriors-30': { nombre: 'Warriors #30', categoria: 'nba' },
  'lakers-23': { nombre: 'Lakers #23', categoria: 'nba' },
  'spurs-1': { nombre: 'Spurs #1', categoria: 'nba' },
  bulls: { nombre: 'Chicago Bulls', categoria: 'nba' },
  jumpman: { nombre: 'Jumpman', categoria: 'nba' },
  lakers: { nombre: 'Los Angeles Lakers', categoria: 'nba' },
  'trofeo-nba': { nombre: 'Trofeo de campeón', categoria: 'nba' },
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

const EN_LA_RULETA = new Set(GAJOS_DE_LA_RULETA.filter((g) => g.tipo === 'sticker').map((g) => g.id));
const DE_SOBRE = new Set(STICKERS_NBA.map((s) => s.id));
const origenDe = (id: string): OrigenDeSticker =>
  DE_SOBRE.has(id) ? 'sobre' : EN_LA_RULETA.has(id) ? 'ruleta' : (STICKERS_RESERVADOS as readonly string[]).includes(id) ? 'logro' : 'inicial';

export const STICKERS: Sticker[] = IDS_DE_STICKERS.map(({ id, rareza }) => {
  const imageUrl = imagenDe(id);
  if (!imageUrl) throw new Error(`Falta public/stickers/${id}.webp`);
  return { id, rareza, origen: origenDe(id), imageUrl, ...arte(ARTE_DE_STICKER, id) };
});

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
