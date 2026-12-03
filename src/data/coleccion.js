// La colección de la Vitrina: stickers, fondos de escenario, slots y gajos de la ruleta. Lógica pura, sin red y
// sin DOM. Spec: docs/gamificacion-visual/SPEC.md §3 («Catálogo») y §4 («Ruleta semanal» y el contrato).
//
// Acá viven sólo los ids (y la rareza): el arte (nombre, ícono, imagen, clase CSS) lo pone
// web/src/vitrina/catalogo.ts. Qué tiene cada jugador lo decide la base (migración 0077), nunca el cliente: esto
// es el espejo de sus listas cerradas, y tests/contratoColeccion.test.js compara las dos. Un coleccionable nuevo
// es una entrada acá, una en catalogo.ts y una migración que amplíe el dominio de SQL.

/** @typedef {'comun' | 'raro' | 'epico'} RarezaDeColeccionable */
/** @typedef {{ id: string, rareza: RarezaDeColeccionable }} Coleccionable */
/** @typedef {{ tipo: 'puntos', id: null } | { tipo: 'sticker' | 'fondo', id: string }} PremioDeRuleta */

/**
 * Los stickers, en el orden del dominio `id_de_sticker` de 0077.
 * @type {readonly Coleccionable[]}
 */
export const STICKERS = Object.freeze([
  { id: 'zapatillas', rareza: 'comun' },
  { id: 'escudo', rareza: 'comun' },
  { id: 'triple', rareza: 'comun' },
  { id: 'tapon', rareza: 'comun' },
  { id: 'ice-in-my-veins', rareza: 'raro' },
  { id: 'volcada', rareza: 'raro' },
  { id: 'figura', rareza: 'raro' },
  { id: 'aro-en-llamas', rareza: 'epico' },
  { id: 'copa', rareza: 'epico' },
  { id: 'corona', rareza: 'epico' },
]);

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

/** Lo que tiene cualquier jugador desde el arranque (coleccion_inicial de 0077): los stickers comunes y dos fondos. */
export const STICKERS_INICIALES = Object.freeze(STICKERS.filter((s) => s.rareza === 'comun').map((s) => s.id));
export const FONDOS_INICIALES = Object.freeze(['parquet', 'cancha-nocturna']);

/** Stickers que todavía no salen de ningún lado: quedan para logros futuros (fuera de alcance de esta spec). */
export const STICKERS_RESERVADOS = Object.freeze(['aro-en-llamas', 'copa']);

/**
 * Los 3 slots del escenario «Vitrina», en el orden de `p_slots` de guardar_mi_escenario (y de las columnas
 * `slot_alto_izq`, `slot_alto_der`, `slot_bajo_der`). El 4.º slot, el de la carta, va en el dorso y es aparte.
 */
export const SLOTS_DEL_ESCENARIO = Object.freeze(['alto-izq', 'alto-der', 'bajo-der']);

/**
 * Los 8 gajos de la ruleta, en orden (el índice es el `gajo` que devuelve la base; ruleta_gajos de 0077). Fijos:
 * 2 de puntos, los 3 stickers raros, los fondos `estadio` y `vestuario`, y el sticker `corona`. Alternados para
 * que los de puntos no queden pegados.
 * @type {readonly PremioDeRuleta[]}
 */
export const GAJOS_DE_LA_RULETA = Object.freeze([
  { tipo: 'puntos', id: null },
  { tipo: 'sticker', id: 'ice-in-my-veins' },
  { tipo: 'fondo', id: 'estadio' },
  { tipo: 'sticker', id: 'volcada' },
  { tipo: 'puntos', id: null },
  { tipo: 'sticker', id: 'figura' },
  { tipo: 'sticker', id: 'corona' },
  { tipo: 'fondo', id: 'vestuario' },
]);

/** Cuántos entrenamientos (días con presente en la semana, de lunes a domingo) hacen falta para girar. */
export const ENTRENAMIENTOS_PARA_GIRAR = 3;

/** Los errores con código (P0001) de girar_ruleta, para que la pantalla los traduzca. */
export const ERRORES_DE_RULETA = Object.freeze(['FALTAN_ENTRENAMIENTOS']);

/**
 * Los errores con código (P0001) de guardar_mi_escenario. SLOTS_INVALIDOS: no vinieron exactamente 3 slots.
 * NO_EXISTE: un id que no es del catálogo. NO_LO_TENES: uno del catálogo que el jugador todavía no ganó.
 */
export const ERRORES_DE_ESCENARIO = Object.freeze(['SLOTS_INVALIDOS', 'NO_EXISTE', 'NO_LO_TENES']);
