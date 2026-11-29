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
