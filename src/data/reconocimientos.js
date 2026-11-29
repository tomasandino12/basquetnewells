// Reconocimientos del profe a un chico en un entrenamiento (0071): «gran defensa hoy». Lógica pura,
// sin red ni DOM.
//
// Las listas son las mismas que los checks de `reconocimiento_entrenamiento` en
// supabase/migrations/0071_reconocimientos.sql: la base las hace cumplir y la pantalla las ofrece.
// tests/contratoReconocimientos.test.js compara. Los puntos de cada tipo (fase 2) se fijan acá, en
// el código, nunca los decide el modelo de IA que procese la nota rápida.

import { LIMITE } from './limites.js';

export const TIPOS_DE_RECONOCIMIENTO = ['defensa', 'esfuerzo', 'companerismo', 'concentracion', 'liderazgo', 'mejora'];

/** 'ia' = vino de la nota rápida procesada con IA; el que guarda sigue siendo el profe. */
export const ORIGENES_DE_RECONOCIMIENTO = ['profe', 'ia'];

export const NOMBRES_DE_RECONOCIMIENTO = {
  defensa: 'Defensa',
  esfuerzo: 'Esfuerzo',
  companerismo: 'Compañerismo',
  concentracion: 'Concentración',
  liderazgo: 'Liderazgo',
  mejora: 'Mejora',
};

/** El nombre para mostrar; null si el tipo no es de la lista (no se inventa uno). */
export function nombreDeReconocimiento(tipo) {
  return Object.hasOwn(NOMBRES_DE_RECONOCIMIENTO, tipo) ? NOMBRES_DE_RECONOCIMIENTO[tipo] : null;
}

// Como la base: char_length cuenta caracteres, no unidades UTF-16 (un emoji es uno).
const largo = (t) => [...String(t)].length;

/**
 * Las filas que se le mandan a guardar_reconocimientos: [{ jugadorId, tipo, mensaje?, origen? }].
 * Devuelve { ok, errores } en el formato de validarPrevia. Frena lo mismo que la base (tipo,
 * origen, largo del mensaje) y además lo repetido: dos veces el mismo tipo al mismo chico en un
 * día es un error de carga, no dos reconocimientos.
 */
export function validarFilasDeReconocimiento(filas) {
  if (!Array.isArray(filas)) return { ok: false, errores: ['No llegó la lista de reconocimientos.'] };
  const errores = [];
  const vistos = new Set();
  for (const f of filas) {
    if (typeof f?.jugadorId !== 'string' || f.jugadorId.trim() === '') {
      errores.push('Falta elegir el jugador de un reconocimiento.');
      continue;
    }
    if (!TIPOS_DE_RECONOCIMIENTO.includes(f.tipo)) errores.push('Ese tipo de reconocimiento no existe.');
    if (f.origen != null && !ORIGENES_DE_RECONOCIMIENTO.includes(f.origen)) errores.push('El origen del reconocimiento no es válido.');
    if (f.mensaje != null && typeof f.mensaje !== 'string') errores.push('El mensaje tiene que ser texto.');
    else if (f.mensaje != null && largo(f.mensaje.trim()) > LIMITE.mensajeReconocimiento) {
      errores.push(`El mensaje no puede pasar de ${LIMITE.mensajeReconocimiento} caracteres.`);
    }
    const clave = `${f.jugadorId}|${f.tipo}`;
    if (vistos.has(clave)) errores.push('Hay un reconocimiento repetido para el mismo jugador.');
    vistos.add(clave);
  }
  return { ok: errores.length === 0, errores: [...new Set(errores)] };
}
