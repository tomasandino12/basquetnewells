/*
 * La economía de la Vitrina (0080 y 0081): sobres por abrir, abrirlos, la Tienda de la semana y comprar. Todo por RPC
 * que arrancan por mi_jugador(): el cliente nunca manda un jugador, un precio ni un premio; los sortea y cobra la
 * base. Null en cada una si quien llama no es un jugador con cuenta vigente. Los errores traen su código en `message`
 * (ERRORES_DE_ECONOMIA de src/data/economia.js) y se tiran tal cual, como en el resto de los repos.
 * La colección (guardar_mi_vitrina) y la ruleta están en repos/coleccion.js, que comparten sus mappers.
 */
import { obtenerCliente } from '../cliente.js';

const textoONull = (v) => (v == null ? null : String(v));
const lista = (v) => (Array.isArray(v) ? v : []);
// La cuenta de prueba (0079) lo trae; a las demás no se les agrega la clave.
const marcaDePrueba = (f) => (f.dePrueba === true ? { dePrueba: true } : {});

const sobreSinAbrirDesdeFila = (s) => ({
  id: String(s.id),
  calidad: s.calidad,
  origen: s.origen,
  creadoEn: s.creadoEn,
});

// `repetido`: ya lo tenía y se compensó con `puntos`; si no, `puntos` es 0.
const premioDesdeFila = (p) => ({
  tipo: p.tipo,
  id: String(p.id),
  variante: p.variante ?? 'normal',
  rareza: p.rareza,
  repetido: p.repetido === true,
  puntos: Number(p.puntos ?? 0),
});

const aperturaDesdeFila = (a) => ({
  id: textoONull(a.id),
  calidad: a.calidad,
  premios: lista(a.premios).map(premioDesdeFila),
  conSuerte: a.conSuerte === true,
  yaAbierto: a.yaAbierto === true,
  ...marcaDePrueba(a),
});

const buffDesdeFila = (b) => ({
  tipo: b.tipo,
  hasta: b.hasta ?? null,
  sobresRestantes: b.sobresRestantes == null ? null : Number(b.sobresRestantes),
});

const itemDeRotacionDesdeFila = (r) => ({
  tipo: r.tipo,
  id: String(r.id),
  variante: r.variante ?? 'normal',
  rareza: r.rareza,
  precio: Number(r.precio),
  loTenes: r.loTenes === true,
});

const tiendaDesdeFila = (t) => ({
  saldo: Number(t.saldo),
  protectores: Number(t.protectores),
  maxProtectores: Number(t.maxProtectores),
  faltasCubribles: lista(t.faltasCubribles).map(String),
  buffs: lista(t.buffs).map(buffDesdeFila),
  sobresSinAbrir: Number(t.sobresSinAbrir),
  rotacion: lista(t.rotacion).map(itemDeRotacionDesdeFila),
  sobres: lista(t.sobres).map((s) => ({ calidad: s.calidad, precio: Number(s.precio) })),
  protector: { precio: Number(t.protector?.precio), max: Number(t.protector?.max) },
  lunes: t.lunes,
  cierraEn: t.cierraEn,
  dePrueba: t.dePrueba === true,
});

// `sobre` es el id del sobre comprado (cerrado, para abrir después); null si no se compró un sobre.
const compraDesdeFila = (c) => ({
  tipo: c.tipo,
  id: textoONull(c.id),
  variante: c.variante ?? 'normal',
  precio: Number(c.precio),
  sobre: textoONull(c.sobre),
  saldo: Number(c.saldo),
  dePrueba: c.dePrueba === true,
});

/** Los sobres por abrir (antes la base acredita los de hitos de la carta) y cuántos sobres de Suerte Épica x2 le quedan. */
export async function misSobres() {
  const { data, error } = await obtenerCliente().rpc('mis_sobres');
  if (error) throw error;
  return data ? { sinAbrir: lista(data.sinAbrir).map(sobreSinAbrirDesdeFila), suerte: Number(data.suerte ?? 0) } : null;
}

/**
 * Abre un sobre suyo: los premios los sortea la base. Abrirlo de nuevo devuelve lo mismo con `yaAbierto: true`.
 * NO_EXISTE si el sobre no es suyo.
 * @param {string} sobreId
 */
export async function abrirSobre(sobreId) {
  const { data, error } = await obtenerCliente().rpc('abrir_sobre', { p_sobre: sobreId });
  if (error) throw error;
  return data ? aperturaDesdeFila(data) : null;
}

/**
 * Sólo la cuenta de prueba: sortea un sobre de cualquier calidad sin guardar nada, para probar drops y animaciones.
 * Null a cualquier otro.
 * @param {string} calidad
 * @param {boolean} [conSuerte]
 */
export async function abrirSobreDePrueba(calidad, conSuerte = false) {
  const { data, error } = await obtenerCliente().rpc('abrir_sobre_de_prueba', { p_calidad: calidad, p_suerte: conSuerte === true });
  if (error) throw error;
  return data ? aperturaDesdeFila(data) : null;
}

/** La Tienda de esta semana: saldo, protectores, buffs activos, la rotación con precios, los sobres y cuándo cierra. */
export async function estadoDeTienda() {
  const { data, error } = await obtenerCliente().rpc('tienda_estado');
  if (error) throw error;
  return data ? tiendaDesdeFila(data) : null;
}

/**
 * Compra con puntos: un sobre (`id` = calidad), un protector (`id` null) o un ítem de la rotación (con su variante).
 * Errores: NO_EXISTE, YA_LO_TENES, FUERA_DE_ROTACION, TOPE_DE_PROTECTORES, SALDO_INSUFICIENTE.
 * @param {{ tipo: string, id?: string | null, variante?: 'normal' | 'holo' }} articulo
 */
export async function comprar({ tipo, id = null, variante = 'normal' }) {
  const { data, error } = await obtenerCliente().rpc('comprar', { p_tipo: tipo, p_id: id ?? null, p_variante: variante ?? 'normal' });
  if (error) throw error;
  return data ? compraDesdeFila(data) : null;
}

/**
 * Cubre con un protector guardado la falta de `fecha` (AAAA-MM-DD, una de `faltasCubribles`): ese día no corta la
 * racha, pero tampoco suma presente. Devuelve la fecha, los protectores que le quedan y los puntos de racha que se
 * acreditaron al cubrirla. Errores: ERRORES_DE_PROTECTOR. La cuenta de prueba no gasta nada (`dePrueba`).
 * @param {string} fecha
 */
export async function usarProtector(fecha) {
  const { data, error } = await obtenerCliente().rpc('usar_protector', { p_fecha: fecha });
  if (error) throw error;
  return data
    ? { fecha: String(data.fecha), protectores: Number(data.protectores), puntos: Number(data.puntos ?? 0), dePrueba: data.dePrueba === true }
    : null;
}
