// La economía de la Vitrina: sobres con premios, Tienda semanal, ruleta v2 y buffs. Lógica pura, sin red y sin DOM.
// Spec: docs/gamificacion-visual/ECONOMIA-SPEC.md.
//
// La base sortea, cobra y guarda (migraciones 0080 y 0081); esto es el espejo de sus tablas fijas, para que la
// pantalla muestre probabilidades y precios sin inventarlos. tests/contratoEconomia.test.js compara las dos.

import { STICKERS_NBA, STICKERS_NBA_0084, STICKERS_NEWELLS_0085 } from './coleccion.js';

/** @typedef {'bronce' | 'plata' | 'oro' | 'club' | 'leyenda'} CalidadDeSobre */
/** @typedef {'comun' | 'raro' | 'epico' | 'legendario'} RarezaDeItem */
/** @typedef {Record<RarezaDeItem, number>} Probabilidades */

/** Los slugs son los de las calidades de la carta (`club` se muestra «Rojinegro»), de la más baja a la más alta. */
export const CALIDADES_DE_SOBRE = Object.freeze(/** @type {const} */ (['bronce', 'plata', 'oro', 'club', 'leyenda']));

export const RAREZAS_DE_ITEM = Object.freeze(/** @type {const} */ (['comun', 'raro', 'epico', 'legendario']));

/** Cuántos premios trae cada sobre. */
export const PREMIOS_POR_SOBRE = 3;

/**
 * En porcentajes enteros (cada fila suma 100), así SQL y JS cortan igual sin errores de coma flotante.
 * @type {Readonly<Record<CalidadDeSobre, Readonly<Probabilidades>>>}
 */
export const PROBABILIDADES = Object.freeze({
  bronce: Object.freeze({ comun: 75, raro: 20, epico: 4, legendario: 1 }),
  plata: Object.freeze({ comun: 60, raro: 28, epico: 10, legendario: 2 }),
  oro: Object.freeze({ comun: 45, raro: 35, epico: 16, legendario: 4 }),
  club: Object.freeze({ comun: 30, raro: 38, epico: 24, legendario: 8 }),
  leyenda: Object.freeze({ comun: 10, raro: 35, epico: 35, legendario: 20 }),
});

/**
 * Con el buff «Suerte Épica x2»: épico y legendario se duplican y lo que suman de más sale de común (si no alcanza,
 * de raro). Si ni así alcanza (Leyenda), se duplica primero legendario y épico se queda con lo que sobra: la fila
 * sigue sumando 100 y nada queda negativo.
 * @param {Probabilidades} p
 * @returns {Probabilidades}
 */
export function probabilidadesConSuerte(p) {
  let libre = p.comun + p.raro;
  const masLegendario = Math.min(p.legendario, libre);
  libre -= masLegendario;
  const masEpico = Math.min(p.epico, libre);
  const extra = masLegendario + masEpico;
  const deComun = Math.min(extra, p.comun);
  return {
    comun: p.comun - deComun,
    raro: p.raro - (extra - deComun),
    epico: p.epico + masEpico,
    legendario: p.legendario + masLegendario,
  };
}

/**
 * La rareza que toca, con `rng` en [0, 1) inyectado para poder probar cada corte. Recorre de común a legendario.
 * @param {Probabilidades} p
 * @param {() => number} rng
 * @returns {RarezaDeItem}
 */
export function sortearRareza(p, rng) {
  const n = rng() * 100;
  let acumulado = 0;
  for (const rareza of RAREZAS_DE_ITEM) {
    acumulado += p[rareza];
    if (n < acumulado) return rareza;
  }
  return 'legendario';
}

/** Puntos que devuelve un premio repetido cuando ya no queda nada nuevo de esa rareza (motivo `duplicado`). */
export const COMPENSACION_POR_RAREZA = Object.freeze({ comun: 5, raro: 10, epico: 20, legendario: 40 });

/** Precios de la Tienda, en puntos (economia_precio de 0081). Leyenda es de ahorro largo, a propósito. */
export const PRECIO_DE_SOBRE = Object.freeze({ bronce: 40, plata: 80, oro: 150, club: 260, leyenda: 450 });
export const PRECIO_DE_ITEM = Object.freeze({ comun: 30, raro: 50, epico: 80, legendario: 120 });
export const PRECIO_DE_PROTECTOR = 60;

/** Cuántos protectores de racha se pueden tener guardados. */
export const MAX_PROTECTORES = 2;

/** Cuántos sobres dura la Suerte Épica x2 y cuántos días los Puntos x2. */
export const SOBRES_CON_SUERTE = 2;
export const DIAS_DE_PUNTOS_X2 = 7;

/**
 * Los 8 gajos de la ruleta v2 (ruleta_gajos de 0081), en orden: el índice es el `gajo` que devuelve la base.
 * Alternados para que los de puntos no queden pegados.
 */
export const GAJOS_V2 = Object.freeze([
  Object.freeze({ tipo: 'buff', id: 'suerte_epica_x2' }),
  Object.freeze({ tipo: 'puntos', id: '10' }),
  Object.freeze({ tipo: 'sobre', id: 'bronce' }),
  Object.freeze({ tipo: 'protector', id: null }),
  Object.freeze({ tipo: 'buff', id: 'puntos_x2' }),
  Object.freeze({ tipo: 'puntos', id: '15' }),
  Object.freeze({ tipo: 'sobre', id: 'plata' }),
  Object.freeze({ tipo: 'rotacion', id: null }),
]);

/**
 * Los errores con código (P0001) de usar_protector (0083). FECHA_INVALIDA: sin fecha, futura o fuera de los últimos
 * DIAS_PARA_CUBRIR días. YA_CUBIERTO: ese día ya lo cubrió otro. NO_HAY_FALTA: ese día no tuvo ausente ni
 * justificada. SIN_PROTECTOR: no tiene ninguno guardado.
 */
export const ERRORES_DE_PROTECTOR = Object.freeze(['FECHA_INVALIDA', 'YA_CUBIERTO', 'NO_HAY_FALTA', 'SIN_PROTECTOR']);

/** Un protector cubre una falta de los últimos 7 días, hoy incluido (hora de Argentina). */
export const DIAS_PARA_CUBRIR = 7;

/** Los errores con código (P0001) de comprar, abrir_sobre, girar_ruleta v2 y usar_protector, para que la pantalla los traduzca. */
export const ERRORES_DE_ECONOMIA = Object.freeze([
  'SALDO_INSUFICIENTE', 'TOPE_DE_PROTECTORES', 'FUERA_DE_ROTACION', 'YA_LO_TENES', 'NO_EXISTE', 'SOBRE_AJENO', 'SOBRE_YA_ABIERTO',
  ...ERRORES_DE_PROTECTOR,
]);

/**
 * El próximo lunes (fecha AAAA-MM-DD) desde `hoy` en hora de Argentina: ahí cierra la rotación de la Tienda y se
 * habilita la ruleta nueva. Si hoy es lunes, es el de la semana que viene.
 * @param {string} hoy AAAA-MM-DD
 */
export function cierreDeSemana(hoy) {
  const d = new Date(`${hoy}T00:00:00Z`);
  const isoDow = ((d.getUTCDay() + 6) % 7) + 1;
  d.setUTCDate(d.getUTCDate() + (8 - isoDow));
  return d.toISOString().slice(0, 10);
}

/**
 * La calidad del sobre que se gana en un hito de la carta: cambiar de calidad da la calidad nueva; cambiar sólo de
 * división, uno de Bronce. Null si no cambió de escalón (o es la primera carta, que no es un hito).
 * @param {{ calidad: CalidadDeSobre, division: number | null } | null} antes
 * @param {{ calidad: CalidadDeSobre, division: number | null }} ahora
 * @returns {CalidadDeSobre | null}
 */
export function sobreDeHito(antes, ahora) {
  if (!antes) return null;
  if (antes.calidad !== ahora.calidad) return ahora.calidad;
  if (antes.division !== ahora.division) return 'bronce';
  return null;
}

/** @typedef {'sticker' | 'fondo' | 'fondo_carta' | 'titulo'} TipoDeColeccionable */
/** @typedef {'inicial' | 'sobre' | 'merito'} OrigenDeColeccionable */
/** @typedef {{ tipo: TipoDeColeccionable, id: string, rareza: RarezaDeItem, origen: OrigenDeColeccionable }} ItemDelCatalogo */

const item = (tipo, origen) => (id, rareza) => Object.freeze({ tipo, id, rareza, origen });

const stickerInicial = item('sticker', 'inicial');
const stickerDeSobre = item('sticker', 'sobre');
const stickerDeMerito = item('sticker', 'merito');

/**
 * El catálogo único (la tabla `coleccionable` de 0080 y después lo que suma 0082, en el mismo orden). `fondo` es un escenario de la Vitrina;
 * `fondo_carta`, el de adentro de la carta. `merito` nunca sale de sobres, Tienda ni ruleta. El arte (nombre,
 * imagen) lo pone web/src/vitrina; el de los títulos, NOMBRE_DE_TITULO.
 * @type {readonly ItemDelCatalogo[]}
 */
export const CATALOGO = Object.freeze([
  ...['zapatillas', 'triple', 'tapon', 'bandera', 'latido-leproso', 'glorioso', 'megafono', 'escudo-historico',
    'escudo-estrellas', 'escudo-clasico', 'amar-estos-colores', 'nob-letras', 'nob-ovalo', 'nob-1903', 'newells-letras',
    'silencio-no-es-mi-idioma', 'prohibido-el-silencio', 'dejarlo-todo', 'dos-colores-una-pasion', 'banner-rojinegro',
    'tablero', 'red-limpia', 'adentro', 'pizarra'].map((id) => stickerInicial(id, 'comun')),
  ...['ice-in-my-veins', 'volcada', 'fundado-1903', 'estrella-74', 'si-muero-lepra',
    'mas-grande-del-interior'].map((id) => stickerDeSobre(id, 'raro')),
  ...['corona', 'escudo-monograma'].map((id) => stickerDeSobre(id, 'epico')),
  stickerDeMerito('coloso', 'raro'),
  ...['aro-en-llamas', 'copa'].map((id) => stickerDeMerito(id, 'epico')),
  item('fondo', 'inicial')('parquet', 'comun'),
  item('fondo', 'inicial')('cancha-nocturna', 'comun'),
  item('fondo', 'sobre')('tunel', 'comun'),
  item('fondo', 'sobre')('estadio', 'raro'),
  item('fondo', 'sobre')('tribuna-rojinegra', 'raro'),
  item('fondo', 'sobre')('vestuario', 'epico'),
  item('fondo', 'sobre')('coloso-de-noche', 'legendario'),
  item('fondo', 'merito')('noche-de-campeon', 'epico'),
  item('fondo_carta', 'inicial')('tactica', 'comun'),
  item('fondo_carta', 'inicial')('marmol', 'comun'),
  item('fondo_carta', 'sobre')('fuego', 'raro'),
  item('fondo_carta', 'sobre')('rayos', 'raro'),
  item('fondo_carta', 'sobre')('holograma', 'epico'),
  ...['destacado', 'en-llamas', 'volvio', 'record'].map((id) => item('fondo_carta', 'merito')(id, 'epico')),
  ...['sexto-hombre', 'incansable', 'buen-companero', 'motor'].map((id) => item('titulo', 'sobre')(id, 'comun')),
  ...['francotirador', 'muralla', 'ladron-de-pelotas', 'rey-del-rebote'].map((id) => item('titulo', 'sobre')(id, 'raro')),
  ...['clutch', 'todo-terreno'].map((id) => item('titulo', 'sobre')(id, 'epico')),
  ...['corazon-rojinegro', 'leyenda-del-coloso'].map((id) => item('titulo', 'sobre')(id, 'legendario')),
  ...['capitan', 'mano-caliente', 'hombre-de-hierro'].map((id) => item('titulo', 'merito')(id, 'epico')),
  item('titulo', 'merito')('record-personal', 'raro'),
  // 0082: los de básquet NBA, todos de sobre (STICKERS_NBA de coleccion.js, en el mismo orden).
  ...STICKERS_NBA.map(({ id, rareza }) => stickerDeSobre(id, rareza)),
  // 0084: más NBA (STICKERS_NBA_0084) y los fondos de carta con arte de verdad (public/fondos-carta, de las grillas
  // de scripts/process-assets.py). Los de mérito nunca salen de sobres ni de la Tienda; `en-llamas` ya estaba (0080).
  ...STICKERS_NBA_0084.map(({ id, rareza }) => stickerDeSobre(id, rareza)),
  item('fondo_carta', 'sobre')('neon-shatter', 'raro'),
  item('fondo_carta', 'sobre')('fiesta-holo', 'raro'),
  item('fondo_carta', 'sobre')('destello-solar', 'epico'),
  item('fondo_carta', 'sobre')('alas-rojinegras', 'legendario'),
  item('fondo_carta', 'merito')('quinteto-del-anio', 'epico'),
  item('fondo_carta', 'merito')('gran-salto', 'epico'),
  item('fondo_carta', 'merito')('sangre-fria', 'epico'),
  // 0085: los ídolos de Newell's (STICKERS_NEWELLS_0085), de sobre. Van al final, en el orden de su insert.
  ...STICKERS_NEWELLS_0085.map(({ id, rareza }) => stickerDeSobre(id, rareza)),
]);

/** Lo que dice cada título debajo del nombre en la carta y en Tu Carrera. */
export const NOMBRE_DE_TITULO = Object.freeze({
  'sexto-hombre': 'Sexto Hombre',
  incansable: 'Incansable',
  'buen-companero': 'Buen Compañero',
  motor: 'Motor',
  francotirador: 'Francotirador',
  muralla: 'Muralla',
  'ladron-de-pelotas': 'Ladrón de Pelotas',
  'rey-del-rebote': 'Rey del Rebote',
  clutch: 'Clutch',
  'todo-terreno': 'Todo Terreno',
  'corazon-rojinegro': 'Corazón Rojinegro',
  'leyenda-del-coloso': 'Leyenda del Coloso',
  capitan: 'Capitán',
  'mano-caliente': 'Mano Caliente',
  'hombre-de-hierro': 'Hombre de Hierro',
  'record-personal': 'Récord Personal',
});
