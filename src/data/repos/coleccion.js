/*
 * La colección de la Vitrina (0077): qué stickers y fondos tiene el jugador, su escenario, la ruleta de la semana y
 * los hitos de su carta. Todo por RPC que arrancan por mi_jugador(): el cliente nunca manda un jugador, un premio
 * ni una fecha. Null en cada una si quien llama no es un jugador con cuenta vigente (se conserva: no se vuelve una
 * colección vacía). Los ids y los gajos están en src/data/coleccion.js.
 */
import { obtenerCliente } from '../cliente.js';

const textoONull = (v) => (v == null ? null : String(v));

// { fondo, carta, slots: [alto-izq, alto-der, bajo-der] }: un slot vacío es null, nunca undefined.
const escenarioDesdeFila = (e) => {
  const slots = Array.isArray(e?.slots) ? e.slots : [];
  return {
    fondo: textoONull(e?.fondo),
    carta: textoONull(e?.carta),
    slots: [0, 1, 2].map((i) => textoONull(slots[i])),
  };
};

const coleccionDesdeFila = (c) => ({
  stickers: (c.stickers ?? []).map(String),
  fondos: (c.fondos ?? []).map(String),
  escenario: escenarioDesdeFila(c.escenario),
});

// { gajo, premio: { tipo, id } }: el id es null en un gajo de puntos.
const resultadoDesdeFila = (r) => ({
  gajo: Number(r.gajo),
  premio: { tipo: r.premio.tipo, id: textoONull(r.premio.id) },
});

const estadoDeRuletaDesdeFila = (e) => ({
  disponible: e.disponible === true,
  entrenamientos: Number(e.entrenamientos),
  meta: Number(e.meta),
  lunes: e.lunes,
  resultado: e.resultado ? resultadoDesdeFila(e.resultado) : null,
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
 * Guarda su escenario y devuelve la colección actualizada. `slots` son los 3 del escenario en orden (null deja el
 * slot vacío). Los errores traen su código en `message`: SLOTS_INVALIDOS, NO_EXISTE o NO_LO_TENES.
 * @param {{ fondo: string | null, carta: string | null, slots: (string | null)[] }} escenario
 */
export async function guardarMiEscenario({ fondo, carta, slots }) {
  const { data, error } = await obtenerCliente().rpc('guardar_mi_escenario', {
    p_fondo: fondo ?? null,
    p_carta: carta ?? null,
    p_slots: slots.map((s) => s ?? null),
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
  return data ? { ...resultadoDesdeFila(data), yaGirada: data.yaGirada === true } : null;
}

/** La primera semana de su carta y cada una en que cambió de escalón, de la más vieja a la más nueva (hasta 20). */
export async function misHitosDeCarta() {
  const { data, error } = await obtenerCliente().rpc('mis_hitos_de_carta');
  if (error) throw error;
  return data ? data.map(hitoDesdeFila) : null;
}
