/*
 * Validación de la Edge Function `nota-rapida`. JS plano, sin imports: lo carga
 * Deno desde index.ts y lo prueba `node --test` (tests/notaRapida.test.js).
 * Spec: docs/superpowers/specs/2026-11-29-vitrina-fase-2a-design.md.
 *
 * Es el segundo control: la app ya anonimizó la nota (src/data/anonimizar.js)
 * y el profe vio lo que sale. Acá no se confía en eso: si en el texto aparece
 * una palabra de un nombre del plantel, no se llama al modelo. Y lo que vuelve
 * del modelo se filtra contra listas cerradas: el modelo no decide tipos ni
 * jugadores nuevos.
 *
 * Las listas y los largos se repiten a propósito (la función se despliega sola,
 * sin src/): tests/notaRapida.test.js los compara con TIPOS_DE_RECONOCIMIENTO
 * (src/data/reconocimientos.js) y con LIMITE (src/data/limites.js).
 */

export const TIPOS = ['defensa', 'esfuerzo', 'companerismo', 'concentracion', 'liderazgo', 'mejora'];
export const LARGO_MAX_TEXTO = 600;
export const LARGO_MAX_MENSAJE = 140;
// Más que cualquier plantel real: frena un pedido armado a mano, no a un profe.
export const MAX_JUGADORES = 80;
const ETIQUETA = /^Jugador [1-9]\d{0,2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// La misma forma de comparar y de partir palabras que anonimizar.js: si las
// dos no coinciden, el servidor rechazaría notas que la app ya limpió.
const MARCAS = /\p{M}/gu;
const PALABRA = /[\p{L}\p{M}]+/gu;
const clave = (s) => String(s).normalize('NFD').replace(MARCAS, '').toLowerCase();
const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'da', 'das', 'di', 'do', 'dos', 'van', 'von', 'der', 'san', 'le', 'mac', 'mc']);
const LARGO_MIN_NOMBRE = 3;
const LARGO_MIN_APODO = 2;

// Como char_length de la base: cuenta caracteres, no unidades UTF-16.
const largo = (t) => [...String(t)].length;

function palabrasDe(texto, largoMin) {
  if (typeof texto !== 'string') return [];
  return (texto.match(PALABRA) ?? []).map(clave).filter((p) => p.length >= largoMin && !PARTICULAS.has(p));
}

/**
 * Forma del pedido, antes de tocar la base. Devuelve { ok: true, entrada } o
 * { ok: false, codigo }. El código es lo único que se loguea y lo que ve la app.
 * @param {unknown} cuerpo  el JSON del pedido: { plantelId, texto, jugadores }.
 */
export function revisarEntrada(cuerpo) {
  if (!cuerpo || typeof cuerpo !== 'object') return { ok: false, codigo: 'PEDIDO_INVALIDO' };
  const { plantelId, texto, jugadores } = cuerpo;
  if (typeof plantelId !== 'string' || !UUID.test(plantelId)) return { ok: false, codigo: 'PLANTEL_INVALIDO' };
  if (typeof texto !== 'string' || texto.trim() === '') return { ok: false, codigo: 'TEXTO_VACIO' };
  if (largo(texto) > LARGO_MAX_TEXTO) return { ok: false, codigo: 'TEXTO_LARGO' };
  if (!Array.isArray(jugadores) || jugadores.length === 0 || jugadores.length > MAX_JUGADORES
    || !jugadores.every((j) => typeof j === 'string' && ETIQUETA.test(j))
    || new Set(jugadores).size !== jugadores.length) {
    return { ok: false, codigo: 'JUGADORES_INVALIDOS' };
  }
  return { ok: true, entrada: { plantelId, texto, jugadores } };
}

/**
 * ¿Aparece en el texto alguna palabra de un nombre, apellido o apodo del
 * plantel? Estricta a propósito: anonimizar.js no marca una palabra
 * desconocida al principio de una oración («Juancito corrió.»), así que acá no
 * se mira si va con mayúscula ni dónde está: palabra entera, sin tildes ni
 * mayúsculas, igual que la reemplaza anonimizar.
 * Devuelve sólo cuántas: los nombres no salen de esta función (ni a un log).
 * @param {string} texto
 * @param {Array<{nombres?: string[], apodos?: string[]}>} plantel
 *   cada chico con las formas de su nombre que guarda la base (nombre_limpio, nombre_clave).
 */
export function cuantosNombresEnTexto(texto, plantel) {
  const prohibidas = new Set();
  for (const j of Array.isArray(plantel) ? plantel : []) {
    for (const n of Array.isArray(j?.nombres) ? j.nombres : []) for (const p of palabrasDe(n, LARGO_MIN_NOMBRE)) prohibidas.add(p);
    for (const a of Array.isArray(j?.apodos) ? j.apodos : []) for (const p of palabrasDe(a, LARGO_MIN_APODO)) prohibidas.add(p);
  }
  const vistas = new Set();
  for (const m of String(texto ?? '').matchAll(PALABRA)) {
    const p = clave(m[0]);
    if (prohibidas.has(p)) vistas.add(p);
  }
  return vistas.size;
}

/**
 * Lo que devolvió el modelo, filtrado: sólo jugadores que se mandaron, tipos de
 * la lista y mensajes de hasta 140 (lo que no cumple se descarta entero, no se
 * corrige). Un mismo tipo para el mismo chico va una sola vez, como en la base.
 * @param {unknown} crudo  el JSON del modelo: { propuestas: [{ jugador, tipo, mensaje? }] }.
 * @param {string[]} jugadores  las etiquetas que se mandaron.
 * @returns {{ propuestas: Array<{jugador:string, tipo:string, mensaje:string}>, descartadas: number }}
 */
export function filtrarPropuestas(crudo, jugadores) {
  const enviados = new Set(Array.isArray(jugadores) ? jugadores : []);
  const lista = Array.isArray(crudo?.propuestas) ? crudo.propuestas : [];
  const propuestas = [];
  const vistas = new Set();
  let descartadas = 0;
  for (const p of lista) {
    const mensaje = typeof p?.mensaje === 'string' ? p.mensaje.trim() : (p?.mensaje == null ? '' : null);
    const claveFila = `${p?.jugador}|${p?.tipo}`;
    if (typeof p?.jugador !== 'string' || !enviados.has(p.jugador)
      || !TIPOS.includes(p?.tipo)
      || mensaje === null || largo(mensaje) > LARGO_MAX_MENSAJE
      || vistas.has(claveFila)) {
      descartadas++;
      continue;
    }
    vistas.add(claveFila);
    propuestas.push({ jugador: p.jugador, tipo: p.tipo, mensaje });
  }
  return { propuestas, descartadas };
}

/** El esquema JSON que se le pide al modelo: las mismas listas cerradas que filtra filtrarPropuestas. */
export function esquemaDeRespuesta(jugadores) {
  return {
    type: 'object',
    properties: {
      propuestas: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            jugador: { type: 'string', enum: [...jugadores] },
            tipo: { type: 'string', enum: [...TIPOS] },
            mensaje: { type: 'string', maxLength: LARGO_MAX_MENSAJE },
          },
          required: ['jugador', 'tipo', 'mensaje'],
        },
      },
    },
    required: ['propuestas'],
  };
}
