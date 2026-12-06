// La colección de la Vitrina: stickers, fondos de escenario, el escenario libre y los gajos de la ruleta. Lógica pura, sin red y
// sin DOM. Spec: docs/gamificacion-visual/SPEC.md §3 («Catálogo») y §4 («Ruleta semanal» y el contrato).
//
// Acá viven sólo los ids (y la rareza): el arte (nombre, ícono, imagen, clase CSS) lo pone
// web/src/vitrina/catalogo.ts. Qué tiene cada jugador lo decide la base (migraciones 0077 y 0078), nunca el cliente: esto
// es el espejo de sus listas cerradas, y tests/contratoColeccion.test.js compara las dos. Un coleccionable nuevo
// es una entrada acá, una en catalogo.ts y una migración que amplíe el dominio de SQL.

/** @typedef {'comun' | 'raro' | 'epico'} RarezaDeColeccionable */
/** @typedef {{ id: string, rareza: RarezaDeColeccionable }} Coleccionable */
/** @typedef {{ tipo: 'puntos', id: null } | { tipo: 'sticker' | 'fondo', id: string }} PremioDeRuleta */

/**
 * Los stickers de 0078, en el orden del dominio `id_de_sticker` (0077, cambiado en 0078). Los 8 primeros vienen de 0077 (0078
 * sacó `escudo` y `figura`); sus ids quedaron aunque el arte cambió (`tapon` es la pelota girando en el dedo,
 * `zapatillas` la botita roja y blanca): cambiarlos obligaba a reescribir colecciones y giros ya guardados.
 * @type {readonly Coleccionable[]}
 */
const STICKERS_DE_0078 = Object.freeze([
  { id: 'zapatillas', rareza: 'comun' },
  { id: 'triple', rareza: 'comun' },
  { id: 'tapon', rareza: 'comun' },
  { id: 'ice-in-my-veins', rareza: 'raro' },
  { id: 'volcada', rareza: 'raro' },
  { id: 'aro-en-llamas', rareza: 'epico' },
  { id: 'copa', rareza: 'epico' },
  { id: 'corona', rareza: 'epico' },
  // 0078: los de las planchas troqueladas (public/stickers, scripts/stickers).
  { id: 'bandera', rareza: 'comun' },
  { id: 'latido-leproso', rareza: 'comun' },
  { id: 'glorioso', rareza: 'comun' },
  { id: 'megafono', rareza: 'comun' },
  { id: 'escudo-historico', rareza: 'comun' },
  { id: 'escudo-estrellas', rareza: 'comun' },
  { id: 'escudo-clasico', rareza: 'comun' },
  { id: 'amar-estos-colores', rareza: 'comun' },
  { id: 'nob-letras', rareza: 'comun' },
  { id: 'nob-ovalo', rareza: 'comun' },
  { id: 'nob-1903', rareza: 'comun' },
  { id: 'newells-letras', rareza: 'comun' },
  { id: 'silencio-no-es-mi-idioma', rareza: 'comun' },
  { id: 'prohibido-el-silencio', rareza: 'comun' },
  { id: 'dejarlo-todo', rareza: 'comun' },
  { id: 'dos-colores-una-pasion', rareza: 'comun' },
  { id: 'banner-rojinegro', rareza: 'comun' },
  { id: 'tablero', rareza: 'comun' },
  { id: 'red-limpia', rareza: 'comun' },
  { id: 'adentro', rareza: 'comun' },
  { id: 'pizarra', rareza: 'comun' },
  { id: 'fundado-1903', rareza: 'raro' },
  { id: 'estrella-74', rareza: 'raro' },
  { id: 'si-muero-lepra', rareza: 'raro' },
  { id: 'mas-grande-del-interior', rareza: 'raro' },
  { id: 'coloso', rareza: 'raro' },
  { id: 'escudo-monograma', rareza: 'epico' },
]);

/**
 * Los de básquet NBA (0082, en el orden de su insert): salen sólo de sobres, Tienda y ruleta, nunca de inicio. Desde
 * 0080 el dominio ya no lleva la lista: un sticker nuevo es un insert en `coleccionable`.
 * @type {readonly Coleccionable[]}
 */
export const STICKERS_NBA = Object.freeze([
  ...['pelota-corona', 'nuggets', 'knicks', 'raptors', 'gorra-nba', 'heat',
    'warriors-festejo', 'orlando-magic', 'pelota-nba', 'spurs-espuela', 'bulls-letras', 'jugador-pelota', 'entradas-nba',
    'spurs', 'mano-lakers'].map((id) => Object.freeze({ id, rareza: /** @type {const} */ ('comun') })),
  ...['magic-1', 'zapatilla-retro', 'logo-nba', 'lakers-24', 'warriors-30', 'lakers-23', 'spurs-1']
    .map((id) => Object.freeze({ id, rareza: /** @type {const} */ ('raro') })),
  ...['bulls', 'jumpman', 'lakers', 'trofeo-nba'].map((id) => Object.freeze({ id, rareza: /** @type {const} */ ('epico') })),
]);

/**
 * Los de NBA de 0084, de las planchas nuevas (scripts/process-assets.py): los equipos que faltaban y más jugadores.
 * Los que repetían un id de 0082 (Bulls, Lakers, Spurs #1…) no están acá: conservan su id y cambian sólo el dibujo.
 * @type {readonly Coleccionable[]}
 */
export const STICKERS_NBA_0084 = Object.freeze([
  ...['celtics', 'warriors', 'mavericks', '76ers', 'nets', 'timberwolves', 'grizzlies', 'thunder', 'pacers', 'magic',
    'hawks', 'hornets', 'cavaliers', 'pistons', 'rockets', 'clippers', 'bucks', 'pelicans', 'suns', 'blazers', 'kings',
    'raptors', 'jazz', 'wizards', 'pelota-planeta'].map((id) => Object.freeze({ id: `nba-${id}`, rareza: /** @type {const} */ ('comun') })),
  ...['lakers-6', 'grizzlies-12', 'hawks-11', 'blazers-0', 'spurs-20', 'mavericks-77', 'timberwolves-5', 'nuggets-15']
    .map((id) => Object.freeze({ id: `nba-${id}`, rareza: /** @type {const} */ ('raro') })),
  ...['bulls-23', 'tres-leyendas'].map((id) => Object.freeze({ id: `nba-${id}`, rareza: /** @type {const} */ ('epico') })),
]);

/**
 * Los ídolos y momentos de Newell's de 0085 (plancha newells.jpg): salen de sobres. `estrella-74` ya existía (0078) y
 * sólo cambia el dibujo, así que no está acá.
 * @type {readonly Coleccionable[]}
 */
export const STICKERS_NEWELLS_0085 = Object.freeze([
  ...['rosario', 'idolo-gambeta', 'idolo-capitan', 'idolo-pibe', 'idolo-dt', 'idolo-saludo', 'idolo-melena',
    'idolo-dedo-arriba', 'idolo-orejas', 'idolo-sonrisa'].map((id) => Object.freeze({ id, rareza: /** @type {const} */ ('raro') })),
  ...['messi-10', 'maxi-11', 'idolo-beso-escudo'].map((id) => Object.freeze({ id, rareza: /** @type {const} */ ('epico') })),
]);

/** Todos los stickers: los de 0078 (el dominio viejo), después los de 0082, 0084 y 0085. */
export const STICKERS = Object.freeze([...STICKERS_DE_0078, ...STICKERS_NBA, ...STICKERS_NBA_0084, ...STICKERS_NEWELLS_0085]);

/** Los del dominio `id_de_sticker` de 0078, para el contrato con esa migración. */
export const IDS_DEL_DOMINIO_DE_STICKER = Object.freeze(STICKERS_DE_0078.map((s) => s.id));

/**
 * Los fondos del ESCENARIO (lo que hay detrás de la carta), en el orden del dominio `id_de_fondo` de 0077. No
 * confundir con los fondos de adentro de la carta (web/src/vitrina/fondos.ts).
 * @type {readonly Coleccionable[]}
 */
export const FONDOS_DE_ESCENARIO = Object.freeze([
  { id: 'parquet', rareza: 'comun' },
  { id: 'cancha-nocturna', rareza: 'comun' },
  { id: 'estadio', rareza: 'raro' },
  { id: 'vestuario', rareza: 'epico' },
]);

/** Lo que tiene cualquier jugador desde el arranque (coleccion_inicial de 0078): los stickers comunes y dos fondos. */
export const STICKERS_INICIALES = Object.freeze(STICKERS_DE_0078.filter((s) => s.rareza === 'comun').map((s) => s.id));
export const FONDOS_INICIALES = Object.freeze(['parquet', 'cancha-nocturna']);

/**
 * Stickers que todavía no salen de ningún lado (ni de inicio ni de la ruleta): quedan para logros futuros. La
 * Vitrina los muestra con candado, para que den ganas de coleccionarlos.
 */
export const STICKERS_RESERVADOS = Object.freeze([
  'aro-en-llamas', 'copa', 'fundado-1903', 'estrella-74', 'si-muero-lepra', 'coloso', 'escudo-monograma',
]);

/**
 * Los 8 gajos de la ruleta, en orden (el índice es el `gajo` que devuelve la base; ruleta_gajos de 0077, cambiado en
 * 0078). Fijos: 2 de puntos, 3 stickers raros, los fondos `estadio` y `vestuario`, y el sticker `corona`. Alternados
 * para que los de puntos no queden pegados. El gajo 5 era `figura` (la mano de espuma) hasta que 0078 la sacó.
 * @type {readonly PremioDeRuleta[]}
 */
export const GAJOS_DE_LA_RULETA = Object.freeze([
  { tipo: 'puntos', id: null },
  { tipo: 'sticker', id: 'ice-in-my-veins' },
  { tipo: 'fondo', id: 'estadio' },
  { tipo: 'sticker', id: 'volcada' },
  { tipo: 'puntos', id: null },
  { tipo: 'sticker', id: 'mas-grande-del-interior' },
  { tipo: 'sticker', id: 'corona' },
  { tipo: 'fondo', id: 'vestuario' },
]);

/** Cuántos entrenamientos (días con presente en la semana, de lunes a domingo) hacen falta para girar. */
export const ENTRENAMIENTOS_PARA_GIRAR = 3;

/** Los errores con código (P0001) de girar_ruleta, para que la pantalla los traduzca. */
export const ERRORES_DE_RULETA = Object.freeze(['FALTAN_ENTRENAMIENTOS']);

/**
 * Los errores con código (P0001) de guardar_mi_escenario (0078). STICKERS_INVALIDOS: la lista de stickers pegados no
 * cumple ESCENARIO_LIBRE. NO_EXISTE: un id que no es del catálogo. NO_LO_TENES: uno del catálogo que el jugador
 * todavía no ganó.
 */
export const ERRORES_DE_ESCENARIO = Object.freeze(['STICKERS_INVALIDOS', 'NO_EXISTE', 'NO_LO_TENES']);

/**
 * El escenario libre (0078): los stickers se pegan donde sea alrededor de la carta, sin lugares fijos. Cada uno es
 * `{ instanceId, stickerId, xPct, yPct, rotation, scale, zIndex }`: el centro en % del escenario (decimales, sin
 * redondear a lugares), el giro en grados, la escala y la capa entre los stickers (1 es la de más atrás; todos van
 * siempre detrás de la carta). Los topes son los de `stickers_de_escenario_validos` de 0078: el contrato compara.
 */
export const ESCENARIO_LIBRE = Object.freeze({
  maxStickers: 12,
  maxLargoDeInstancia: 40,
  giroMaximo: 45,
  escalaMinima: 0.8,
  escalaMaxima: 1.3,
});

const CLAVES_DE_PEGADO = Object.freeze(['instanceId', 'rotation', 'scale', 'stickerId', 'xPct', 'yPct', 'zIndex']);
const VARIANTES_DE_PEGADO = Object.freeze(['normal', 'holo']);

const enRango = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

/**
 * Si una lista de stickers pegados la aceptaría la base: la misma regla que `stickers_de_escenario_validos`. No mira
 * si los ids existen ni si son del jugador: eso lo decide la base (NO_EXISTE, NO_LO_TENES).
 * @param {unknown} lista
 */
export function stickersDeEscenarioValidos(lista) {
  const { maxStickers, maxLargoDeInstancia, giroMaximo, escalaMinima, escalaMaxima } = ESCENARIO_LIBRE;
  if (!Array.isArray(lista) || lista.length > maxStickers) return false;
  const vistos = new Set();
  for (const s of lista) {
    if (s === null || typeof s !== 'object' || Array.isArray(s)) return false;
    // Desde 0080, una octava clave opcional: `variante` (normal u holo).
    if (Object.keys(s).filter((k) => k !== 'variante').sort().join() !== CLAVES_DE_PEGADO.join()) return false;
    if ('variante' in s && !VARIANTES_DE_PEGADO.includes(s.variante)) return false;
    if (typeof s.instanceId !== 'string' || s.instanceId.length < 1 || s.instanceId.length > maxLargoDeInstancia) return false;
    if (vistos.has(s.instanceId)) return false;
    vistos.add(s.instanceId);
    if (typeof s.stickerId !== 'string' || s.stickerId.length === 0) return false;
    if (!enRango(s.xPct, 0, 100) || !enRango(s.yPct, 0, 100)) return false;
    if (!enRango(s.rotation, -giroMaximo, giroMaximo) || !enRango(s.scale, escalaMinima, escalaMaxima)) return false;
    if (!Number.isInteger(s.zIndex) || s.zIndex < 1 || s.zIndex > maxStickers) return false;
  }
  return true;
}
