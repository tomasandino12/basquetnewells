// Pregunta opcional de una jugada (0070): el profe la escribe y el jugador la contesta al marcar
// «La repasé». Lógica pura, sin red ni DOM.
//
// Los topes son los mismos que los checks de `pregunta_jugada` en
// supabase/migrations/0070_repaso_jugadas.sql: la base es la que los hace cumplir y la pantalla los
// usa para no dejar escribir de más (`maxlength`). tests/contratoPreguntaJugada.test.js compara.

import { LIMITE } from './limites.js';

export const TOPES_PREGUNTA = {
  enunciado: LIMITE.enunciadoPregunta,
  opcion: LIMITE.opcionPregunta,
  minOpciones: 2,
  maxOpciones: 4,
};

/**
 * Del borrador que arma el profe en el editor a lo que se guarda. Las opciones en blanco se descartan
 * (la pantalla deja una fila libre de más), y `correcta` —la posición en el borrador— se vuelve la posición
 * entre las que quedan, contando desde 0 como la columna. Devuelve `{ ok: true, pregunta }` o
 * `{ ok: false, error }` con el texto para mostrar. Los topes también se revisan acá aunque el campo tenga
 * `maxlength`, porque la base los rechaza con un error poco claro.
 */
export function armarPregunta({ enunciado, opciones, correcta }) {
  const texto = String(enunciado ?? '').trim();
  if (!texto) return { ok: false, error: 'Escribí la pregunta.' };
  if (texto.length > TOPES_PREGUNTA.enunciado) {
    return { ok: false, error: `La pregunta puede tener hasta ${TOPES_PREGUNTA.enunciado} letras.` };
  }
  const limpias = [];
  let posicionCorrecta = null;
  (opciones ?? []).forEach((o, i) => {
    const t = String(o ?? '').trim();
    if (!t) return;
    if (i === correcta) posicionCorrecta = limpias.length;
    limpias.push(t);
  });
  if (limpias.length < TOPES_PREGUNTA.minOpciones) {
    return { ok: false, error: `Poné al menos ${TOPES_PREGUNTA.minOpciones} respuestas posibles.` };
  }
  if (limpias.length > TOPES_PREGUNTA.maxOpciones) {
    return { ok: false, error: `Puede haber hasta ${TOPES_PREGUNTA.maxOpciones} respuestas posibles.` };
  }
  if (limpias.some((t) => t.length > TOPES_PREGUNTA.opcion)) {
    return { ok: false, error: `Cada respuesta puede tener hasta ${TOPES_PREGUNTA.opcion} letras.` };
  }
  if (posicionCorrecta === null) return { ok: false, error: 'Marcá cuál es la respuesta correcta.' };
  return { ok: true, pregunta: { enunciado: texto, opciones: limpias, correcta: posicionCorrecta } };
}
