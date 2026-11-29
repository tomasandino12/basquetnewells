/*
 * «Cerrar la práctica»: la lógica pura de la pantalla del profe (sin red ni DOM, sin reloj: la fecha
 * de hoy llega de afuera). Spec: docs/superpowers/specs/2026-11-29-vitrina-fase-2a-design.md,
 * «Flujo del profe». Lo que sale a la IA lo decide anonimizar.js; acá se arma lo que rodea a eso:
 * qué día se puede cerrar, quiénes son los presentes, cómo se resaltan las palabras que no se
 * reconocieron y qué filas se mandan a guardar.
 */

import { anonimizar, clave } from './anonimizar.js';
import { sumarDias } from './constancia.js';
import { validarFilasDeReconocimiento } from './reconocimientos.js';

const PALABRA = /[\p{L}\p{M}]+/gu;

/** cerrar_practica sólo acepta hoy o ayer (hora de Argentina): la misma regla, para no ofrecer lo que la base rechaza. */
export function esFechaCerrable(fecha, hoy) {
  return typeof fecha === 'string' && (fecha === hoy || fecha === sumarDias(hoy, -1));
}

/** ¿Se tomó asistencia ese día? Un día «sin entrenamiento» o sin ninguna fila no se puede cerrar (SIN_ASISTENCIA). */
export function asistenciaTomada(entrenamiento) {
  return Boolean(entrenamiento?.hubo) && (entrenamiento?.filas?.length ?? 0) > 0;
}

/**
 * El día que Hoy ofrece cerrar: el más nuevo entre hoy y ayer con asistencia tomada y sin cerrar, o
 * null (la spec: «ya está tomada hoy (o ayer) y ese día no está cerrado»).
 * @param {{fecha:string, hubo:boolean, filas:unknown[]}[]} entrenamientos
 * @param {{fecha:string}[]} cierres
 * @returns {{fecha:string, esHoy:boolean} | null}
 */
export function diaParaCerrar(entrenamientos, cierres, hoy) {
  const cerrados = new Set((cierres ?? []).map((c) => c.fecha));
  for (const fecha of [hoy, sumarDias(hoy, -1)]) {
    const dia = (entrenamientos ?? []).find((e) => e.fecha === fecha);
    if (!asistenciaTomada(dia) || cerrados.has(fecha)) continue;
    return { fecha, esHoy: fecha === hoy };
  }
  return null;
}

/** Los chicos que vinieron: sólo «presente» (el que faltó, aunque haya avisado, no se reconoce). */
export function presentesDelDia(entrenamiento) {
  return (entrenamiento?.filas ?? []).filter((f) => f.estado === 'presente').map((f) => f.jugadorId);
}

/**
 * Anonimiza la nota con todo el plantel (presentes y ausentes: un nombre nunca sale). `nombreLimpio`
 * y `nombreClave` son las dos formas que guarda la base, y las dos que mira el servidor. Los apodos de
 * los chicos todavía no existen (anonimizar ya los acepta): por ahora los cubren las sospechosas.
 * @param {string} texto
 * @param {{id:string, nombreLimpio:string, nombreClave?:string}[]} jugadores el plantel entero
 * @param {string[]} presentes ids de los que vinieron
 * @param {string[]} [apodosDelClub]
 */
export function prepararNota(texto, jugadores, presentes, apodosDelClub = []) {
  const plantel = (jugadores ?? []).map((j) => ({
    id: j.id,
    nombre: `${j.nombreLimpio ?? ''} ${j.nombreClave ?? ''}`,
    apodos: [],
  }));
  const salida = anonimizar(texto, presentes, plantel, apodosDelClub);
  return {
    ...salida,
    // Lo único que se le cuenta a la función junto con el texto: a quiénes se puede reconocer.
    etiquetas: Object.keys(salida.mapa),
  };
}

/**
 * Parte el texto que sale en pedazos, marcando cada palabra sospechosa (todas sus apariciones, sin
 * importar tildes ni mayúsculas). Los pedazos, pegados, dan exactamente el mismo texto.
 * @returns {{texto:string, sospechosa:boolean}[]}
 */
export function partirConResaltado(texto, sospechosas) {
  const marcadas = new Set((sospechosas ?? []).map(clave));
  const pedazos = [];
  let cursor = 0;
  for (const m of String(texto ?? '').matchAll(PALABRA)) {
    if (!marcadas.has(clave(m[0]))) continue;
    if (m.index > cursor) pedazos.push({ texto: texto.slice(cursor, m.index), sospechosa: false });
    pedazos.push({ texto: m[0], sospechosa: true });
    cursor = m.index + m[0].length;
  }
  if (cursor < texto.length) pedazos.push({ texto: texto.slice(cursor), sospechosa: false });
  return pedazos;
}

/** ¿El mensaje que propuso la IA se quedó con una etiqueta («Jugador 3», «Jugador ?»)? Eso no puede llegar al chico. */
export function mensajeConEtiqueta(mensaje) {
  return /\bjugador\s*(\d+|\?)/i.test(String(mensaje ?? ''));
}

/**
 * Las filas para cerrar_practica: las de la IA que el profe dejó marcadas (origen 'ia') y las que
 * cargó a mano (origen 'profe'). Si la misma persona y el mismo tipo están en las dos, queda la
 * del profe. El mensaje vacío va como null.
 * @param {{jugadorId:string, tipo:string, mensaje?:string}[]} deLaIa
 * @param {{jugadorId:string, tipo:string, mensaje?:string}[]} aMano
 */
export function filasDeCierre(deLaIa, aMano) {
  const fila = (f, origen) => ({
    jugadorId: f.jugadorId,
    tipo: f.tipo,
    mensaje: (f.mensaje ?? '').trim() === '' ? null : f.mensaje.trim(),
    origen,
  });
  const manuales = (aMano ?? []).map((f) => fila(f, 'profe'));
  const tomadas = new Set(manuales.map((f) => `${f.jugadorId}|${f.tipo}`));
  const ia = (deLaIa ?? []).map((f) => fila(f, 'ia')).filter((f) => !tomadas.has(`${f.jugadorId}|${f.tipo}`));
  const filas = [...ia, ...manuales];
  return { filas, ...validarFilasDeReconocimiento(filas) };
}
