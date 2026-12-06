import type { EdicionDeCarta } from '../datos/repositorio';
import { contraste } from '../contraste';
import type { Rareza } from './rareza';

// Los fondos de la CARTA (lo que se ve dentro del escudo, detrás de la foto), no el escenario de `catalogo.ts`.
// Son catálogo: la carta recibe un `IdDeFondo` y no sabe cuál es, así en la 2b la tienda vende fondos nuevos
// sumando una entrada acá, sin tocar la carta. Cada uno es un degradado plano de tonos oscuros y una trama
// de formas vectoriales de bordes nítidos (nada de halos ni desenfoques: el desenfoque cuesta en gama baja).
// Lo único que tiene que cumplir cualquier fondo es no comprometer la lectura de los stats: la placa de stats
// es semi-opaca y oscura (vitrina.css) y `fondos.test.ts` mide el contraste contra el tono más claro de cada uno.

export type IdDeFondo =
  | 'tactica'
  | 'fuego'
  | 'holograma'
  | 'marmol'
  | 'rayos'
  | 'destacado'
  | 'en-llamas'
  | 'volvio'
  | 'record'
  | 'neon-shatter'
  | 'fiesta-holo'
  | 'destello-solar'
  | 'alas-rojinegras'
  | 'quinteto-del-anio'
  | 'gran-salto'
  | 'sangre-fria';

type Atributos = Record<string, string | number>;
export type Forma = { tipo: 'polygon' | 'polyline' | 'line' | 'path' | 'rect' | 'circle'; atributos: Atributos };

export type FondoDeCarta = {
  id: IdDeFondo;
  nombre: string;
  /** Los tonos del degradado de base, de arriba a abajo (#RRGGBB). El más claro es el peor caso para el contraste. */
  colores: readonly string[];
  /** La trama, en el espacio de la carta (360 × 514). Los colores pueden usar `--club`, `--metal-hi` y `--metal-mid`. */
  formas: readonly Forma[];
  /**
   * Tiene arte de verdad en public/fondos-carta/<id>.webp (scripts/process-assets.py): la carta lo dibuja encima del
   * degradado (object-cover) también cuando es el de su edición, sin que nadie lo elija. El fundido de abajo
   * (vitrina.css) tapa la mitad inferior con el color de la placa, así el nombre y los stats se leen igual.
   */
  imagen?: true;
};

const f = (tipo: Forma['tipo'], atributos: Atributos): Forma => ({ tipo, atributos });
const poligono = (points: string, resto: Atributos = {}) => f('polygon', { points, ...resto });
const linea = (points: string, resto: Atributos = {}) => f('polyline', { points, fill: 'none', ...resto });
const ruta = (d: string, resto: Atributos = {}) => f('path', { d, ...resto });

export const FONDOS_DE_CARTA: readonly FondoDeCarta[] = [
  {
    id: 'tactica',
    nombre: 'Cancha táctica',
    colores: ['#1E1A1D', '#110F12', '#09080A'],
    formas: [
      f('rect', { x: 26, y: 34, width: 308, height: 270, fill: 'none', stroke: '#fff', strokeOpacity: 0.22, strokeWidth: 1.4 }),
      ruta('M 48 34 L 48 132 A 132 132 0 0 0 312 132 L 312 34', { fill: 'none', stroke: '#fff', strokeOpacity: 0.34, strokeWidth: 1.8 }),
      f('rect', { x: 116, y: 34, width: 128, height: 160, fill: 'var(--club)', fillOpacity: 0.09, stroke: 'var(--metal-hi)', strokeOpacity: 0.42, strokeWidth: 1.6 }),
      f('circle', { cx: 180, cy: 194, r: 46, fill: 'none', stroke: '#fff', strokeOpacity: 0.32, strokeWidth: 1.5 }),
      f('circle', { cx: 180, cy: 194, r: 46, fill: 'none', stroke: 'var(--metal-hi)', strokeOpacity: 0.35, strokeWidth: 1.5, strokeDasharray: '6 6' }),
      f('line', { x1: 152, y1: 62, x2: 208, y2: 62, stroke: '#fff', strokeOpacity: 0.4, strokeWidth: 2.2 }),
      poligono('0,190 54,136 54,162 0,216', { fill: 'var(--club)', fillOpacity: 0.26 }),
      poligono('360,190 306,136 306,162 360,216', { fill: 'var(--club)', fillOpacity: 0.26 }),
    ],
  },
  {
    id: 'fuego',
    nombre: 'Fuego',
    colores: ['#2A070B', '#140507', '#090708'],
    formas: [
      poligono('-10,300 135,105 162,105 18,300', { fill: 'var(--club)', fillOpacity: 0.52 }),
      poligono('22,300 175,86 190,86 38,300', { fill: '#FB923C', fillOpacity: 0.4 }),
      poligono('210,300 355,95 375,95 232,300', { fill: 'var(--club)', fillOpacity: 0.5 }),
      poligono('186,300 326,112 336,112 198,300', { fill: '#FDE047', fillOpacity: 0.24 }),
      ruta('M0 300 L42 200 L64 236 L112 128 L138 192 L180 78 L218 184 L254 120 L292 222 L322 178 L360 300 Z', {
        fill: 'var(--club)',
        fillOpacity: 0.28,
        stroke: 'var(--metal-hi)',
        strokeOpacity: 0.42,
        strokeWidth: 1.3,
      }),
      poligono('88,92 96,102 88,112 80,102', { fill: '#FDBA74', fillOpacity: 0.75 }),
      poligono('274,74 280,82 274,90 268,82', { fill: '#FDE047', fillOpacity: 0.8 }),
    ],
  },
  {
    id: 'holograma',
    nombre: 'Holograma',
    colores: ['#171036', '#2B1352', '#0E2240', '#0C0A1A'],
    formas: [
      poligono('0,40 120,24 90,145 0,180', { fill: '#38BDF8', fillOpacity: 0.2, stroke: '#fff', strokeOpacity: 0.2, strokeWidth: 1 }),
      poligono('120,24 240,24 180,130 90,145', { fill: '#A855F7', fillOpacity: 0.26, stroke: '#fff', strokeOpacity: 0.24, strokeWidth: 1 }),
      poligono('240,24 360,40 360,180 270,145', { fill: '#F472B6', fillOpacity: 0.22, stroke: '#fff', strokeOpacity: 0.2, strokeWidth: 1 }),
      poligono('0,180 90,145 140,260 0,295', { fill: '#6366F1', fillOpacity: 0.28, stroke: '#fff', strokeOpacity: 0.2, strokeWidth: 1 }),
      poligono('360,180 270,145 220,260 360,295', { fill: '#EC4899', fillOpacity: 0.24, stroke: '#fff', strokeOpacity: 0.2, strokeWidth: 1 }),
      poligono('90,145 180,130 270,145 220,260 140,260', { fill: '#22D3EE', fillOpacity: 0.14, stroke: '#E879F9', strokeOpacity: 0.35, strokeWidth: 1.2 }),
      poligono('30,300 220,18 242,18 52,300', { fill: '#fff', fillOpacity: 0.14 }),
      poligono('118,300 308,18 320,18 130,300', { fill: '#A5F3FC', fillOpacity: 0.16 }),
      ruta('M72 78 L75 88 L85 91 L75 94 L72 104 L69 94 L59 91 L69 88 Z', { fill: '#FDE68A' }),
      ruta('M294 114 L296 121 L303 123 L296 125 L294 132 L292 125 L285 123 L292 121 Z', { fill: '#A5F3FC' }),
    ],
  },
  {
    id: 'marmol',
    nombre: 'Mármol oscuro',
    colores: ['#262529', '#151418', '#0B0A0D'],
    formas: [
      poligono('0,0 160,0 95,300 0,300', { fill: '#fff', fillOpacity: 0.03 }),
      poligono('210,0 360,0 360,300 270,300', { fill: '#000', fillOpacity: 0.24 }),
      linea('-5,84 62,118 112,96 168,158 234,142 292,204 365,186', { stroke: 'var(--metal-hi)', strokeOpacity: 0.58, strokeWidth: 1.6 }),
      linea('62,118 92,178 140,218 122,288', { stroke: 'var(--metal-mid)', strokeOpacity: 0.45, strokeWidth: 1.2 }),
      linea('234,142 266,84 318,46', { stroke: 'var(--metal-hi)', strokeOpacity: 0.48, strokeWidth: 1.3 }),
      linea('10,238 88,212 156,248 244,226 352,268', { stroke: '#fff', strokeOpacity: 0.22, strokeWidth: 1 }),
    ],
  },
  {
    id: 'rayos',
    nombre: 'Rayos',
    colores: ['#0D1629', '#160D21', '#08090F'],
    formas: [
      poligono('0,250 110,100 124,100 14,250', { fill: '#38BDF8', fillOpacity: 0.16 }),
      poligono('240,260 350,110 362,110 252,260', { fill: 'var(--club)', fillOpacity: 0.2 }),
      linea('96,26 68,108 102,114 58,208 92,212 42,296', { stroke: '#38BDF8', strokeWidth: 3.2, strokeLinejoin: 'miter' }),
      linea('96,26 68,108 102,114 58,208 92,212 42,296', { stroke: '#fff', strokeWidth: 1.2, strokeLinejoin: 'miter' }),
      linea('266,24 294,104 260,112 308,198 274,206 322,292', { stroke: 'var(--metal-hi)', strokeWidth: 3.2, strokeLinejoin: 'miter' }),
      linea('266,24 294,104 260,112 308,198 274,206 322,292', { stroke: '#fff', strokeWidth: 1.2, strokeLinejoin: 'miter' }),
      linea('102,114 134,148 122,162', { stroke: '#7DD3FC', strokeWidth: 1.3 }),
    ],
  },
  // Los de las ediciones especiales de la semana (Destacado, En llamas, Volvió, Récord): cada una trae el suyo.
  {
    id: 'destacado',
    nombre: 'Destacado',
    colores: ['#2A1F05', '#141007', '#0A0805'],
    formas: [
      poligono('180,-20 -60,300 20,300', { fill: '#F2B33D', fillOpacity: 0.16 }),
      poligono('180,-20 70,300 140,300', { fill: '#F2B33D', fillOpacity: 0.1 }),
      poligono('180,-20 220,300 290,300', { fill: '#F2B33D', fillOpacity: 0.1 }),
      poligono('180,-20 340,300 420,300', { fill: '#F2B33D', fillOpacity: 0.16 }),
      poligono('180,60 236,150 180,240 124,150', { fill: 'none', stroke: '#F2B33D', strokeOpacity: 0.55, strokeWidth: 1.6 }),
      ruta('M296 70 L299 80 L309 83 L299 86 L296 96 L293 86 L283 83 L293 80 Z', { fill: '#FDE68A' }),
      ruta('M62 120 L64 127 L71 129 L64 131 L62 138 L60 131 L53 129 L60 127 Z', { fill: '#FDE68A' }),
    ],
  },
  {
    id: 'en-llamas',
    nombre: 'En llamas',
    imagen: true,
    colores: ['#2B0F05', '#140805', '#090605'],
    formas: [
      ruta('M0 300 L30 210 L56 250 L96 150 L126 220 L168 96 L206 210 L246 140 L282 236 L316 170 L360 300 Z', { fill: '#C2410C', fillOpacity: 0.4, stroke: '#FB923C', strokeOpacity: 0.6, strokeWidth: 1.4 }),
      ruta('M40 300 L80 226 L110 262 L150 190 L180 250 L214 176 L250 262 L292 214 L330 300 Z', { fill: '#FB923C', fillOpacity: 0.34 }),
      ruta('M110 300 L150 248 L180 280 L214 236 L250 300 Z', { fill: '#FDE047', fillOpacity: 0.34 }),
      poligono('88,92 96,102 88,112 80,102', { fill: '#FDBA74', fillOpacity: 0.8 }),
      poligono('268,70 274,78 268,86 262,78', { fill: '#FDE047', fillOpacity: 0.85 }),
    ],
  },
  {
    id: 'volvio',
    nombre: 'Volvió',
    colores: ['#0B1E36', '#0A1426', '#070B14'],
    formas: [
      linea('60,260 180,140 300,260', { stroke: '#60A5FA', strokeOpacity: 0.7, strokeWidth: 3, strokeLinejoin: 'miter' }),
      linea('84,262 180,166 276,262', { stroke: '#93C5FD', strokeOpacity: 0.5, strokeWidth: 2, strokeLinejoin: 'miter' }),
      linea('108,264 180,192 252,264', { stroke: '#BFDBFE', strokeOpacity: 0.4, strokeWidth: 1.4, strokeLinejoin: 'miter' }),
      poligono('0,60 120,24 100,120 0,150', { fill: '#1D5FA8', fillOpacity: 0.3 }),
      poligono('360,60 240,24 260,120 360,150', { fill: '#1D5FA8', fillOpacity: 0.3 }),
      f('line', { x1: 180, y1: 20, x2: 180, y2: 120, stroke: '#fff', strokeOpacity: 0.3, strokeWidth: 1.4 }),
    ],
  },
  {
    id: 'record',
    nombre: 'Récord',
    colores: ['#1F1038', '#150B2B', '#0A0714'],
    formas: [
      poligono('180,30 300,160 180,290 60,160', { fill: 'none', stroke: '#A78BFA', strokeOpacity: 0.6, strokeWidth: 1.6 }),
      poligono('180,62 270,160 180,258 90,160', { fill: '#6D28D9', fillOpacity: 0.22, stroke: '#C4B5FD', strokeOpacity: 0.5, strokeWidth: 1.2 }),
      poligono('180,96 240,160 180,226 120,160', { fill: 'none', stroke: '#DDD6FE', strokeOpacity: 0.45, strokeWidth: 1 }),
      poligono('0,190 54,136 54,162 0,216', { fill: '#7C3AED', fillOpacity: 0.3 }),
      poligono('360,190 306,136 306,162 360,216', { fill: '#7C3AED', fillOpacity: 0.3 }),
      ruta('M296 60 L299 70 L309 73 L299 76 L296 86 L293 76 L283 73 L293 70 Z', { fill: '#DDD6FE' }),
    ],
  },
  // Diciembre: los fondos de las grillas de mérito y cosméticos. Sólo imagen; el degradado es el tono de la foto, por
  // si el webp tarda.
  {
    id: 'neon-shatter',
    nombre: 'Neón astillado',
    colores: ['#3A0A1E', '#1E0612', '#0E0309'],
    formas: [],
    imagen: true,
  },
  {
    id: 'fiesta-holo',
    nombre: 'Fiesta holo',
    colores: ['#3B1670', '#25104A', '#120826'],
    formas: [],
    imagen: true,
  },
  {
    id: 'destello-solar',
    nombre: 'Destello solar',
    colores: ['#4A1E0C', '#2A0E0A', '#120606'],
    formas: [],
    imagen: true,
  },
  {
    id: 'alas-rojinegras',
    nombre: 'Alas rojinegras',
    colores: ['#2A0608', '#140405', '#070303'],
    formas: [],
    imagen: true,
  },
  {
    id: 'quinteto-del-anio',
    nombre: 'Quinteto del año',
    colores: ['#14123A', '#0C0B26', '#06061A'],
    formas: [],
    imagen: true,
  },
  {
    id: 'gran-salto',
    nombre: 'Gran salto',
    colores: ['#0C3420', '#082416', '#04140C'],
    formas: [],
    imagen: true,
  },
  {
    id: 'sangre-fria',
    nombre: 'Sangre fría',
    colores: ['#14304A', '#0E2236', '#081420'],
    formas: [],
    imagen: true,
  },
];

const POR_ID = new Map(FONDOS_DE_CARTA.map((fondo) => [fondo.id, fondo]));

export const fondoDeCartaPorId = (id: IdDeFondo): FondoDeCarta => POR_ID.get(id) ?? FONDOS_DE_CARTA[0];

const FONDO_DE_CALIDAD: Record<Rareza | 'sin-medir', IdDeFondo> = {
  'sin-medir': 'marmol',
  bronce: 'tactica',
  plata: 'marmol',
  oro: 'rayos',
  club: 'fuego',
  leyenda: 'holograma',
};

const FONDO_DE_EDICION: Record<EdicionDeCarta, IdDeFondo> = {
  destacado: 'destacado',
  en_llamas: 'en-llamas',
  volvio: 'volvio',
  record: 'record',
};

/** El fondo que lleva la carta si nadie eligió otro: el de su edición especial si tiene, y si no, el de su calidad. */
export function fondoPorDefecto(calidad: Rareza | null, edicion: EdicionDeCarta | null = null): IdDeFondo {
  if (edicion) return FONDO_DE_EDICION[edicion];
  return FONDO_DE_CALIDAD[calidad ?? 'sin-medir'];
}

/** El degradado de base de un fondo, de arriba a abajo. */
export const degradadoDeFondo = (fondo: FondoDeCarta): string => `linear-gradient(165deg, ${fondo.colores.join(', ')})`;

/** El tono más claro de la base de un fondo: el peor caso para leer texto claro encima. */
export function tonoMasClaro(fondo: FondoDeCarta): string {
  return [...fondo.colores].sort((a, b) => contraste(b, '#000000') - contraste(a, '#000000'))[0];
}
