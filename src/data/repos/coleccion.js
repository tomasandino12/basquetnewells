/*
 * La colección de la Vitrina (0077, escenario libre de 0078): qué stickers y fondos tiene el jugador, su escenario, la ruleta de la semana y
 * los hitos de su carta. Todo por RPC que arrancan por mi_jugador(): el cliente nunca manda un jugador, un premio
 * ni una fecha. Null en cada una si quien llama no es un jugador con cuenta vigente (se conserva: no se vuelve una
 * colección vacía). Los ids y los gajos están en src/data/coleccion.js.
 */
import { obtenerCliente } from '../cliente.js';
import { stickersDeEscenarioValidos } from '../coleccion.js';

const textoONull = (v) => (v == null ? null : String(v));

// Las 7 claves del escenario libre (0078) y, sólo si es holo, la `variante` de 0080: sin nada de más.
const pegadoDesdeFila = (p) => ({
  instanceId: String(p?.instanceId ?? ''),
  stickerId: String(p?.stickerId ?? ''),
  xPct: Number(p?.xPct),
  yPct: Number(p?.yPct),
  rotation: Number(p?.rotation),
  scale: Number(p?.scale),
  zIndex: Number(p?.zIndex),
  ...(p?.variante === 'holo' ? { variante: 'holo' } : {}),
});

// { fondo, carta, stickers, titulo, fondoCarta }: sin escenario, null, null, [], null y null. Un sticker roto se deja
// afuera: mejor uno menos que una Vitrina que no carga.
const escenarioDesdeFila = (e) => ({
  fondo: textoONull(e?.fondo),
  carta: textoONull(e?.carta),
  stickers: (Array.isArray(e?.stickers) ? e.stickers : []).map(pegadoDesdeFila).filter((p) => stickersDeEscenarioValidos([p])),
  titulo: textoONull(e?.titulo),
  fondoCarta: textoONull(e?.fondoCarta),
});

const ids = (v) => (Array.isArray(v) ? v.map(String) : []);

// fondosCarta, titulos y holo llegan desde 0080; una base anterior no los manda y quedan [].
const coleccionDesdeFila = (c) => ({
  stickers: ids(c.stickers),
  fondos: ids(c.fondos),
  fondosCarta: ids(c.fondosCarta),
  titulos: ids(c.titulos),
  holo: ids(c.holo),
  escenario: escenarioDesdeFila(c.escenario),
});

// { gajo, premio: { tipo, id } }: el id es null en un gajo de puntos.
const resultadoDesdeFila = (r) => ({
  gajo: Number(r.gajo),
  premio: { tipo: r.premio.tipo, id: textoONull(r.premio.id) },
});

// Lo que devuelve un giro: el resultado, si ya estaba girada y, sólo en la cuenta de prueba (0079/0081), dePrueba.
const giroDesdeFila = (r) => ({
  ...resultadoDesdeFila(r),
  yaGirada: r.yaGirada === true,
  ...(r.dePrueba === true ? { dePrueba: true } : {}),
});

const estadoDeRuletaDesdeFila = (e) => ({
  disponible: e.disponible === true,
  entrenamientos: Number(e.entrenamientos),
  meta: Number(e.meta),
  lunes: e.lunes,
  resultado: e.resultado ? resultadoDesdeFila(e.resultado) : null,
  // Sólo la cuenta de prueba (0079) lo trae; a los demás no se les agrega la clave.
  ...(e.dePrueba === true ? { dePrueba: true } : {}),
});

const hitoDesdeFila = (h) => ({
  lunes: h.lunes,
  ovr: Number(h.ovr),
  calidad: h.calidad,
  division: h.division == null ? null : Number(h.division),
});

/** Los ids de stickers y fondos que tiene (lo inicial más lo que le dio la ruleta) y su escenario. */
export async function miColeccion() {
  const { data, error } = await obtenerCliente().rpc('mi_coleccion');
  if (error) throw error;
  return data ? coleccionDesdeFila(data) : null;
}

/**
 * Guarda su escenario y devuelve la colección actualizada. `stickers` son los pegados, con centro, giro, escala y
 * capa (ESCENARIO_LIBRE de coleccion.js). Los errores traen su código en `message`: STICKERS_INVALIDOS, NO_EXISTE o
 * NO_LO_TENES.
 * @param {{ fondo: string | null, carta: string | null, stickers: object[] }} escenario
 */
export async function guardarMiEscenario({ fondo, carta, stickers }) {
  const { data, error } = await obtenerCliente().rpc('guardar_mi_escenario', {
    p_fondo: fondo ?? null,
    p_carta: carta ?? null,
    p_stickers: stickers.map(pegadoDesdeFila),
  });
  if (error) throw error;
  return data ? coleccionDesdeFila(data) : null;
}

/**
 * Guarda toda su Vitrina (0080): el escenario más el título y el fondo de carta, y devuelve la colección. Los errores
 * traen su código en `message`: STICKERS_INVALIDOS, NO_EXISTE o NO_LO_TENES.
 * @param {{ fondo: string | null, carta: string | null, stickers: object[], titulo: string | null, fondoCarta: string | null }} vitrina
 */
export async function guardarMiVitrina({ fondo, carta, stickers, titulo, fondoCarta }) {
  const { data, error } = await obtenerCliente().rpc('guardar_mi_vitrina', {
    p_fondo: fondo ?? null,
    p_carta: carta ?? null,
    p_stickers: stickers.map(pegadoDesdeFila),
    p_titulo: titulo ?? null,
    p_fondo_carta: fondoCarta ?? null,
  });
  if (error) throw error;
  return data ? coleccionDesdeFila(data) : null;
}

/** Cuántos entrenamientos lleva esta semana, si ya puede girar y, si ya giró, qué le salió. */
export async function estadoDeRuleta() {
  const { data, error } = await obtenerCliente().rpc('ruleta_estado');
  if (error) throw error;
  return data ? estadoDeRuletaDesdeFila(data) : null;
}

/**
 * Gira la ruleta de esta semana: el gajo y el premio los decide la base. Girar otra vez la misma semana devuelve lo
 * mismo con `yaGirada: true`. Con menos de 3 entrenamientos, el error trae FALTAN_ENTRENAMIENTOS.
 */
export async function girarRuleta() {
  const { data, error } = await obtenerCliente().rpc('girar_ruleta');
  if (error) throw error;
  return data ? giroDesdeFila(data) : null;
}

/**
 * Sólo la cuenta de prueba (0081): gira con el gajo `forzar` (0 a 7; null, al azar) sin guardar nada. Null a
 * cualquier otro; NO_EXISTE fuera de rango.
 * @param {number | null} [forzar]
 */
export async function girarRuletaDePrueba(forzar = null) {
  const { data, error } = await obtenerCliente().rpc('girar_ruleta_de_prueba', { p_forzar: forzar ?? null });
  if (error) throw error;
  return data ? giroDesdeFila(data) : null;
}

/** La primera semana de su carta y cada una en que cambió de escalón, de la más vieja a la más nueva (hasta 20). */
export async function misHitosDeCarta() {
  const { data, error } = await obtenerCliente().rpc('mis_hitos_de_carta');
  if (error) throw error;
  return data ? data.map(hitoDesdeFila) : null;
}
