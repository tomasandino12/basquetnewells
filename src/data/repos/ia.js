// La nota rápida del profe, convertida en propuestas de reconocimiento por la Edge Function
// `nota-rapida` (supabase/functions/nota-rapida). Se importa a través de src/data/repositorio.js.
//
// A la función sólo sale texto ya anonimizado (src/data/anonimizar.js) y las etiquetas «Jugador N»:
// nunca nombres. La función rechaza el pedido si igual encuentra uno (422 NOMBRE_EN_TEXTO).
import { obtenerCliente } from '../cliente.js';

/**
 * Lo que la función contesta cuando algo no sale, en el `message` del error que se lanza: SIN_SESION,
 * SIN_PERMISO, NOMBRE_EN_TEXTO (422: quedó un nombre en la nota), TEXTO_LARGO, TOPE_DIARIO (429: ya
 * usó las 20 del día), IA_NO_DISPONIBLE (502) y los de forma del pedido (TEXTO_VACIO, JUGADORES_INVALIDOS…).
 * Un corte de red llega como un error de red, que las pantallas ya cuentan como «sin conexión».
 */
async function errorDeLaFuncion(error) {
  // El cliente lo llama FunctionsFetchError; errores.js reconoce los cortes de red por TypeError.
  if (error?.name === 'FunctionsFetchError') return new TypeError('Failed to fetch', { cause: error });
  let codigo = null;
  if (error?.name === 'FunctionsHttpError') {
    try {
      codigo = (await error.context.json())?.codigo;
    } catch {
      // Sin cuerpo legible: se trata como una caída de la IA.
    }
  }
  return new Error(typeof codigo === 'string' && /^[A-Z_0-9]+$/.test(codigo) ? codigo : 'IA_NO_DISPONIBLE');
}

function propuestaDesdeRespuesta(p) {
  return { jugador: String(p?.jugador ?? ''), tipo: String(p?.tipo ?? ''), mensaje: typeof p?.mensaje === 'string' ? p.mensaje : '' };
}

/**
 * Las propuestas de la IA para una nota ya anonimizada: [{ jugador: 'Jugador 2', tipo, mensaje }].
 * `jugadores` son las etiquetas de los presentes que aparecen en el texto. La función ya filtró tipos,
 * etiquetas y largos; quien llama traduce las etiquetas a chicos (traducir en anonimizar.js).
 */
export async function proponerReconocimientos({ plantelId, texto, jugadores }) {
  const { data, error } = await obtenerCliente().functions.invoke('nota-rapida', {
    body: { plantelId, texto, jugadores },
  });
  if (error) throw await errorDeLaFuncion(error);
  return (Array.isArray(data?.propuestas) ? data.propuestas : []).map(propuestaDesdeRespuesta);
}
