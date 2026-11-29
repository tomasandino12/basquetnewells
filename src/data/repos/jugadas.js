// Biblioteca de jugadas del club: la pizarra táctica animada.
// Se importa a través de src/data/repositorio.js (fachada).
import { obtenerCliente } from '../cliente.js';
import { obtenerUsuarioActual } from './auth.js';
import { validarJugada, diferenciaDeAsignacion } from '../jugadas.js';

const CAMPOS = 'id, nombre, tipo, datos, creado_por, actualizado_en';

function jugadaDesdeFila(f, miUserId) {
  return {
    id: f.id,
    nombre: f.nombre,
    tipo: f.tipo,
    datos: f.datos,
    creadoPor: f.creado_por,
    esMia: f.creado_por === miUserId,
    actualizadoEn: f.actualizado_en,
  };
}

function validarOLanzar(datos) {
  const { ok, errores } = validarJugada(datos);
  if (!ok) throw new Error(errores[0]);
}

export async function listarJugadas(clubId) {
  const supabase = obtenerCliente();
  const miUserId = await obtenerUsuarioActual();
  const { data, error } = await supabase
    .from('jugada')
    .select(CAMPOS)
    .eq('club_id', clubId)
    .order('actualizado_en', { ascending: false });
  if (error) throw error;
  return data.map((f) => jugadaDesdeFila(f, miUserId));
}

export async function obtenerJugada(clubId, jugadaId) {
  const supabase = obtenerCliente();
  const miUserId = await obtenerUsuarioActual();
  const { data, error } = await supabase
    .from('jugada')
    .select(CAMPOS)
    .eq('club_id', clubId)
    .eq('id', jugadaId)
    .maybeSingle();
  if (error) throw error;
  return data ? jugadaDesdeFila(data, miUserId) : null;
}

export async function crearJugada({ clubId, nombre, tipo, datos }) {
  validarOLanzar(datos);
  const supabase = obtenerCliente();
  const { data, error } = await supabase
    .from('jugada')
    .insert({ club_id: clubId, nombre, tipo, datos })
    .select('id')
    .single();
  if (error) throw error;
  return data.id;
}

/** Lanza 'NO_ES_TUYA' si la jugada es de otro: la policy de edición no devuelve la fila. */
export async function guardarJugada(clubId, jugadaId, { nombre, tipo, datos }) {
  validarOLanzar(datos);
  const supabase = obtenerCliente();
  const { data, error } = await supabase
    .from('jugada')
    .update({ nombre, tipo, datos })
    .eq('club_id', clubId)
    .eq('id', jugadaId)
    .select('id');
  if (error) throw error;
  if (!data.length) throw new Error('NO_ES_TUYA');
}

export async function borrarJugada(clubId, jugadaId) {
  const supabase = obtenerCliente();
  const { data, error } = await supabase
    .from('jugada')
    .delete()
    .eq('club_id', clubId)
    .eq('id', jugadaId)
    .select('id');
  if (error) throw error;
  if (!data.length) throw new Error('NO_ES_TUYA');
}

export async function plantelesDeJugada(clubId, jugadaId) {
  const supabase = obtenerCliente();
  const { data, error } = await supabase
    .from('jugada_plantel')
    .select('plantel_id')
    .eq('club_id', clubId)
    .eq('jugada_id', jugadaId);
  if (error) throw error;
  return data.map((f) => f.plantel_id);
}

/** Deja asignada la jugada exactamente a `plantelIds`: inserta y borra sólo lo que cambió. */
export async function asignarJugada(clubId, jugadaId, plantelIds) {
  const actuales = await plantelesDeJugada(clubId, jugadaId);
  const { altas, bajas } = diferenciaDeAsignacion(actuales, plantelIds);
  const supabase = obtenerCliente();
  if (altas.length) {
    const { error } = await supabase
      .from('jugada_plantel')
      .insert(altas.map((plantelId) => ({ club_id: clubId, jugada_id: jugadaId, plantel_id: plantelId })));
    if (error) throw error;
  }
  if (bajas.length) {
    const { error } = await supabase
      .from('jugada_plantel')
      .delete()
      .eq('club_id', clubId)
      .eq('jugada_id', jugadaId)
      .in('plantel_id', bajas);
    if (error) throw error;
  }
}

/** Las jugadas asignadas a los planteles del jugador, vía mis_jugadas() (0035). */
export async function misJugadas() {
  const supabase = obtenerCliente();
  const { data, error } = await supabase.rpc('mis_jugadas');
  if (error) throw error;
  return data.map((f) => ({ id: f.jugada_id, nombre: f.nombre, tipo: f.tipo, datos: f.datos }));
}

// --- Pregunta opcional de una jugada y repaso del jugador (0070) -------------------------------

/**
 * La pregunta de una jugada tal como la ve su autor, con la correcta (`correcta` cuenta desde 0). La
 * lee el cuerpo técnico por la tabla (RLS); el jugador nunca la recibe por acá. Null si la jugada no tiene.
 */
export async function obtenerPreguntaJugada(clubId, jugadaId) {
  const { data, error } = await obtenerCliente()
    .from('pregunta_jugada')
    .select('jugada_id, enunciado, opciones, correcta')
    .eq('club_id', clubId)
    .eq('jugada_id', jugadaId)
    .maybeSingle();
  if (error) throw error;
  return data
    ? { jugadaId: data.jugada_id, enunciado: data.enunciado, opciones: data.opciones, correcta: data.correcta }
    : null;
}

/**
 * Pone o cambia la pregunta de una jugada. Sólo el autor de la jugada puede (policies de 0070): para
 * otro, la base no devuelve la fila y esto lanza 'NO_ES_TUYA', como `guardarJugada`. Es actualizar y, si
 * no había, insertar: un `upsert` pisaría también `jugada_id` y `club_id`, que no tienen grant de update.
 */
export async function guardarPreguntaJugada(clubId, jugadaId, { enunciado, opciones, correcta }) {
  const supabase = obtenerCliente();
  const { data, error } = await supabase
    .from('pregunta_jugada')
    .update({ enunciado, opciones, correcta })
    .eq('club_id', clubId)
    .eq('jugada_id', jugadaId)
    .select('jugada_id');
  if (error) throw error;
  if (data.length) return;
  const alta = await supabase
    .from('pregunta_jugada')
    .insert({ club_id: clubId, jugada_id: jugadaId, enunciado, opciones, correcta });
  // 42501: la policy de insert (no es el autor de la jugada). 23505: ya existía y no es suya (update filtrado).
  if (alta.error) throw ['42501', '23505'].includes(alta.error.code) ? new Error('NO_ES_TUYA') : alta.error;
}

/** Saca la pregunta. Sin pregunta, o de una jugada ajena, no hace nada (la base no deja distinguirlo). */
export async function borrarPreguntaJugada(clubId, jugadaId) {
  const { error } = await obtenerCliente()
    .from('pregunta_jugada')
    .delete()
    .eq('club_id', clubId)
    .eq('jugada_id', jugadaId);
  if (error) throw error;
}

/**
 * Las preguntas de las jugadas que ve el jugador (mis_preguntas_de_jugadas): enunciado y opciones, sin
 * cuál es la correcta, que no sale nunca de la base. Una RPC `returns table` devuelve filas, no jsonb.
 */
export async function misPreguntasDeJugadas() {
  const { data, error } = await obtenerCliente().rpc('mis_preguntas_de_jugadas');
  if (error) throw error;
  return (data ?? []).map((f) => ({ jugadaId: f.jugada_id, enunciado: f.enunciado, opciones: f.opciones }));
}

/**
 * Marca que hoy repasó esa jugada. `opcion` es la posición elegida (desde 0) si la jugada tiene pregunta;
 * sin pregunta va null. Devuelve `{ acerto, yaHoy }`: `acerto` es null si no había pregunta, y con
 * `yaHoy` true es el de su primer intento (un intento por día, no se desmarca). Null si no es un
 * jugador con cuenta o la jugada no es de sus planteles. La fecha la pone el servidor.
 */
export async function marcarRepaso(jugadaId, opcion) {
  const { data, error } = await obtenerCliente().rpc('marcar_repaso', { p_jugada_id: jugadaId, p_opcion: opcion ?? null });
  if (error) throw error;
  return data ? { acerto: data.acerto ?? null, yaHoy: data.yaHoy === true } : null;
}

/**
 * Sus repasos de las últimas 12 semanas (0070). `jugadaId` es null si la jugada se borró (el día queda);
 * `acerto` es null si no tenía pregunta. Null si no es un jugador con cuenta: se conserva, no se vuelve [].
 */
export async function misRepasos() {
  const { data, error } = await obtenerCliente().rpc('mis_repasos');
  if (error) throw error;
  return data ? data.map((r) => ({ fecha: r.fecha, jugadaId: r.jugadaId ?? null, acerto: r.acerto ?? null })) : null;
}
