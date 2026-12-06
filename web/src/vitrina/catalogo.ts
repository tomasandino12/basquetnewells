import { FONDOS_DE_ESCENARIO, GAJOS_DE_LA_RULETA, STICKERS as IDS_DE_STICKERS, STICKERS_NBA, STICKERS_NBA_0084, STICKERS_NEWELLS_0085, STICKERS_RESERVADOS } from '@datos/coleccion.js';

/** La rareza de un sticker o un escenario del catálogo de la Vitrina (la de coleccion.js). */
export type RarezaDePremio = 'comun' | 'raro' | 'epico';

/** Las pestañas del cajón de stickers. */
export type CategoriaDeSticker = 'newells' | 'basquet' | 'nba' | 'logros';

export const CATEGORIAS_DE_STICKER: readonly { id: CategoriaDeSticker; nombre: string }[] = [
  { id: 'newells', nombre: "Newell's" },
  { id: 'basquet', nombre: 'Básquet' },
  { id: 'nba', nombre: 'NBA / Básquet' },
  { id: 'logros', nombre: 'Logros' },
];

/** Cómo se consigue uno que todavía no se tiene: lo muestra el candado del cajón. */
export type OrigenDeSticker = 'inicial' | 'ruleta' | 'logro' | 'sobre';

// Cada sticker es un calco troquelado de verdad (webp con fondo transparente y su borde blanco), recortado de las
// planchas por scripts/stickers/recortar.py. La sombra la pone CSS.
export type Sticker = { id: string; nombre: string; rareza: RarezaDePremio; categoria: CategoriaDeSticker; origen: OrigenDeSticker; imageUrl: string };

// El escenario se dibuja con su webp de public/escenarios (assetUrl('escenario', id)); ya no hay degradados de CSS.
export type Fondo = { id: string; nombre: string; rareza: RarezaDePremio };

// Vite les pone hash y los sirve desde /nueva; en las pruebas son rutas. Un id sin imagen rompe al cargar (abajo).
const IMAGENES = import.meta.glob<string>('../../../public/stickers/*.webp', { eager: true, query: '?url', import: 'default' });

// Ids de 0082 que cambiaron de dibujo (diciembre): el recorte viejo de la plancha chica salía borroso o deforme y
// scripts/process-assets.py lo borra. El id no cambia, así no se reescriben colecciones ni escenarios guardados.
const ARCHIVO_DE_STICKER: Record<string, string> = {
  bulls: 'nba-bulls',
  lakers: 'nba-lakers',
  spurs: 'nba-spurs',
  heat: 'nba-heat',
  knicks: 'nba-knicks',
  nuggets: 'nba-nuggets',
  'logo-nba': 'nba-logo',
  'spurs-1': 'nba-spurs-1',
  'warriors-30': 'nba-warriors-30',
  'lakers-24': 'nba-lakers-24',
  'warriors-festejo': 'nba-warriors-chef',
  'jugador-pelota': 'nba-volcada',
};
const imagenDe = (id: string): string | undefined => IMAGENES[`../../../public/stickers/${ARCHIVO_DE_STICKER[id] ?? id}.webp`];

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
  'fundado-1903': { nombre: 'Desde 1903', categoria: 'newells' },
  'estrella-74': { nombre: 'Estrella 74', categoria: 'newells' },
  'si-muero-lepra': { nombre: 'Si muero, que sea de Lepra', categoria: 'newells' },
  'mas-grande-del-interior': { nombre: 'El más grande del interior', categoria: 'newells' },
  coloso: { nombre: 'El Coloso', categoria: 'newells' },
  'escudo-monograma': { nombre: 'Escudo monograma', categoria: 'newells' },
  // 0082: la plancha de NBA (logos, el Jumpman, jugadores). Los jugadores van por equipo y número, sin nombre.
  'pelota-corona': { nombre: 'Pelota coronada', categoria: 'nba' },
  nuggets: { nombre: 'Denver Nuggets', categoria: 'nba' },
  knicks: { nombre: 'New York Knicks', categoria: 'nba' },
  raptors: { nombre: 'Toronto Raptors', categoria: 'nba' },
  'gorra-nba': { nombre: 'Gorra NBA', categoria: 'nba' },
  heat: { nombre: 'Miami Heat', categoria: 'nba' },
  'warriors-festejo': { nombre: 'Warriors #30 chef', categoria: 'nba' },
  'orlando-magic': { nombre: 'Orlando Magic', categoria: 'nba' },
  'pelota-nba': { nombre: 'Pelota NBA', categoria: 'nba' },
  'spurs-espuela': { nombre: 'Espuela de los Spurs', categoria: 'nba' },
  'bulls-letras': { nombre: 'Bulls', categoria: 'nba' },
  'jugador-pelota': { nombre: 'Volcada NBA', categoria: 'nba' },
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
  // 0084: los equipos que faltaban y más jugadores (scripts/process-assets.py), categoría NBA / Básquet.
  'nba-celtics': { nombre: 'Boston Celtics', categoria: 'nba' },
  'nba-warriors': { nombre: 'Golden State Warriors', categoria: 'nba' },
  'nba-mavericks': { nombre: 'Dallas Mavericks', categoria: 'nba' },
  'nba-76ers': { nombre: 'Philadelphia 76ers', categoria: 'nba' },
  'nba-nets': { nombre: 'Brooklyn Nets', categoria: 'nba' },
  'nba-timberwolves': { nombre: 'Minnesota Timberwolves', categoria: 'nba' },
  'nba-grizzlies': { nombre: 'Memphis Grizzlies', categoria: 'nba' },
  'nba-thunder': { nombre: 'Oklahoma City Thunder', categoria: 'nba' },
  'nba-pacers': { nombre: 'Indiana Pacers', categoria: 'nba' },
  'nba-magic': { nombre: 'Orlando Magic estrellas', categoria: 'nba' },
  'nba-hawks': { nombre: 'Atlanta Hawks', categoria: 'nba' },
  'nba-hornets': { nombre: 'Charlotte Hornets', categoria: 'nba' },
  'nba-cavaliers': { nombre: 'Cleveland Cavaliers', categoria: 'nba' },
  'nba-pistons': { nombre: 'Detroit Pistons', categoria: 'nba' },
  'nba-rockets': { nombre: 'Houston Rockets', categoria: 'nba' },
  'nba-clippers': { nombre: 'LA Clippers', categoria: 'nba' },
  'nba-bucks': { nombre: 'Milwaukee Bucks', categoria: 'nba' },
  'nba-pelicans': { nombre: 'New Orleans Pelicans', categoria: 'nba' },
  'nba-suns': { nombre: 'Phoenix Suns', categoria: 'nba' },
  'nba-blazers': { nombre: 'Portland Trail Blazers', categoria: 'nba' },
  'nba-kings': { nombre: 'Sacramento Kings', categoria: 'nba' },
  'nba-raptors': { nombre: 'Raptors garra', categoria: 'nba' },
  'nba-jazz': { nombre: 'Utah Jazz', categoria: 'nba' },
  'nba-wizards': { nombre: 'Washington Wizards', categoria: 'nba' },
  'nba-pelota-planeta': { nombre: 'Pelota en órbita', categoria: 'nba' },
  'nba-lakers-6': { nombre: 'Lakers #6', categoria: 'nba' },
  'nba-grizzlies-12': { nombre: 'Grizzlies #12', categoria: 'nba' },
  'nba-hawks-11': { nombre: 'Hawks #11', categoria: 'nba' },
  'nba-blazers-0': { nombre: 'Blazers #0', categoria: 'nba' },
  'nba-spurs-20': { nombre: 'Spurs #20', categoria: 'nba' },
  'nba-mavericks-77': { nombre: 'Mavericks #77', categoria: 'nba' },
  'nba-timberwolves-5': { nombre: 'Timberwolves #5', categoria: 'nba' },
  'nba-nuggets-15': { nombre: 'Nuggets #15', categoria: 'nba' },
  'nba-bulls-23': { nombre: 'Bulls #23', categoria: 'nba' },
  'nba-tres-leyendas': { nombre: 'Tres leyendas', categoria: 'nba' },
  // 0085: los ídolos de Newell's (plancha newells.jpg), sin nombres propios salvo «Messi 10» y «Maxi 11».
  rosario: { nombre: 'Rosario', categoria: 'newells' },
  'idolo-gambeta': { nombre: 'El 10 con la pelota', categoria: 'newells' },
  'idolo-capitan': { nombre: 'El capitán', categoria: 'newells' },
  'idolo-pibe': { nombre: 'El pibe del potrero', categoria: 'newells' },
  'messi-10': { nombre: 'Messi 10', categoria: 'newells' },
  'idolo-dt': { nombre: 'El DT', categoria: 'newells' },
  'idolo-saludo': { nombre: 'El saludo', categoria: 'newells' },
  'idolo-melena': { nombre: 'La melena', categoria: 'newells' },
  'idolo-dedo-arriba': { nombre: 'Dedo al cielo', categoria: 'newells' },
  'idolo-orejas': { nombre: 'Festejo de orejas', categoria: 'newells' },
  'maxi-11': { nombre: 'Maxi 11', categoria: 'newells' },
  'idolo-beso-escudo': { nombre: 'Beso al escudo', categoria: 'newells' },
  'idolo-sonrisa': { nombre: 'La sonrisa', categoria: 'newells' },
};

// Los nombres van con el dibujo (diciembre): el archivo de cada uno está en ARCHIVO_DE_ESCENARIO de assets.ts.
const ARTE_DE_FONDO: Record<string, Pick<Fondo, 'nombre'>> = {
  parquet: { nombre: 'Estadio Claudio Newell' },
  'cancha-nocturna': { nombre: 'Cancha de la Terminal' },
  estadio: { nombre: 'Noche de final' },
  vestuario: { nombre: 'Vestuario local' },
};

function arte<T>(tabla: Record<string, T>, id: string): T {
  const a = tabla[id];
  if (!a) throw new Error(`Falta el arte de "${id}" en catalogo.ts`);
  return a;
}

const EN_LA_RULETA = new Set(GAJOS_DE_LA_RULETA.filter((g) => g.tipo === 'sticker').map((g) => g.id));
const DE_SOBRE = new Set([...STICKERS_NBA, ...STICKERS_NBA_0084, ...STICKERS_NEWELLS_0085].map((s) => s.id));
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

export const stickerPorId = (id: string): Sticker | undefined => STICKERS.find((s) => s.id === id);
export const fondoPorId = (id: string): Fondo | undefined => FONDOS.find((f) => f.id === id);
