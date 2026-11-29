/*
 * Anonimiza la nota rápida del profe antes de que salga de la app. Pura: sin
 * red ni DOM. Es la garantía de que a la IA nunca llegan nombres de chicos
 * (docs/superpowers/specs/2026-11-29-vitrina-fase-2a-design.md), así que ante
 * la duda reemplaza de más: lo que sobra se ve en la vista previa y se edita,
 * lo que falta sale de la app.
 *
 * Qué reemplaza: cada palabra del nombre, del apellido y de los apodos de
 * cualquier chico del plantel (presente o no), sin importar tildes ni
 * mayúsculas y sólo si coincide la palabra entera ("Mariano" no es "Ian").
 * Qué no puede saber: un apodo que no está cargado. Para eso devuelve las
 * `sospechosas`: palabras con mayúscula, fuera de un comienzo de oración, que
 * no reconoció.
 */

const MARCAS = /\p{M}/gu;
const PALABRA = /[\p{L}\p{M}]+/gu;

/** Sin tildes ni mayúsculas: la forma en que se comparan las palabras. */
export const clave = (s) => String(s).normalize('NFD').replace(MARCAS, '').toLowerCase();

// Partículas de apellidos compuestos ("De la Fuente", "Van Dijk"): reemplazarlas
// rompería cualquier frase, y por sí solas no identifican a nadie.
const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'da', 'das', 'di', 'do', 'dos', 'van', 'von', 'der', 'san', 'le', 'mac', 'mc']);
const LARGO_MIN_NOMBRE = 3;
const LARGO_MIN_APODO = 2;
const SIN_IDENTIFICAR = 'Jugador ?';
const ETIQUETA = (n) => `Jugador ${n}`;

function palabrasDe(texto, largoMin) {
  if (typeof texto !== 'string') return [];
  return (texto.match(PALABRA) ?? []).map(clave).filter((p) => p.length >= largoMin && !PARTICULAS.has(p));
}

/** palabra → ids de los chicos que la llevan en el nombre, el apellido o un apodo. */
function indexarPalabras(jugadores) {
  const indice = new Map();
  const agregar = (palabra, id) => {
    if (!indice.has(palabra)) indice.set(palabra, new Set());
    indice.get(palabra).add(id);
  };
  for (const j of jugadores.values()) {
    for (const p of palabrasDe(j.nombre, LARGO_MIN_NOMBRE)) agregar(p, j.id);
    for (const apodo of Array.isArray(j.apodos) ? j.apodos : []) {
      for (const p of palabrasDe(apodo, LARGO_MIN_APODO)) agregar(p, j.id);
    }
  }
  return indice;
}

/** ¿La palabra que empieza en `ini` abre una oración (o el texto, o una línea)? */
function abreOracion(texto, ini) {
  for (let i = ini - 1; i >= 0; i--) {
    const c = texto[i];
    if (c === '\n') return true;
    if (/[\s¿¡"'«“(\[—-]/.test(c)) continue;
    return /[.!?…]/.test(c);
  }
  return true;
}

const empiezaConMayuscula = (p) => p[0] !== p[0].toLowerCase();

/**
 * @param {string} texto  la nota tal como la escribió el profe.
 * @param {Array<string|{id:string}>} presentes  ids (o chicos) que vinieron hoy.
 * @param {Array<{id:string, nombre:string, apodos?:string[]}>} plantel  todos los chicos del plantel.
 * @param {string[]} [apodosDelClub]  "Leproso", "NOB"…: no identifican a ningún chico, así que no son sospechosas.
 * @returns {{texto:string, mapa:Record<string,string>, sospechosas:string[],
 *   ausentesNombrados:Array<{id:string, etiqueta:string}>, ambiguas:string[]}}
 *   `mapa` es "Jugador N" → id y sólo trae a los presentes: lo que la IA diga de un ausente no se traduce.
 */
export function anonimizar(texto, presentes, plantel, apodosDelClub = []) {
  const original = typeof texto === 'string' ? texto : '';
  const jugadores = new Map();
  for (const j of Array.isArray(plantel) ? plantel : []) if (j?.id) jugadores.set(j.id, j);
  const idsPresentes = new Set();
  for (const p of Array.isArray(presentes) ? presentes : []) {
    const id = typeof p === 'string' ? p : p?.id;
    if (!id) continue;
    idsPresentes.add(id);
    // Un presente que no vino en el plantel igual se anonimiza: nunca se deja un nombre afuera.
    if (typeof p === 'object' && !jugadores.has(id)) jugadores.set(id, p);
  }

  const indice = indexarPalabras(jugadores);
  const delClub = new Set((Array.isArray(apodosDelClub) ? apodosDelClub : []).flatMap((a) => palabrasDe(a, 1)));

  const etiquetas = new Map();
  const etiquetaDe = (id) => {
    if (!etiquetas.has(id)) etiquetas.set(id, ETIQUETA(etiquetas.size + 1));
    return etiquetas.get(id);
  };
  const mapa = {};
  const ausentesNombrados = [];
  const ambiguas = [];
  const sospechosas = [];
  const vistas = new Set();

  const reemplazo = (ids, mostrado) => {
    if (ids.size !== 1) {
      if (!ambiguas.includes(mostrado)) ambiguas.push(mostrado);
      return SIN_IDENTIFICAR;
    }
    const [id] = ids;
    const nueva = !etiquetas.has(id);
    const etiqueta = etiquetaDe(id);
    if (idsPresentes.has(id)) mapa[etiqueta] = id;
    else if (nueva) ausentesNombrados.push({ id, etiqueta });
    return etiqueta;
  };

  const palabras = [...original.matchAll(PALABRA)].map((m) => ({
    texto: m[0], ini: m.index, fin: m.index + m[0].length, clave: clave(m[0]),
  }));
  let salida = '';
  let cursor = 0;
  let i = 0;
  while (i < palabras.length) {
    const w = palabras[i];
    if (!indice.has(w.clave)) {
      if (w.clave.length >= 2 && !PARTICULAS.has(w.clave) && !delClub.has(w.clave)
        && empiezaConMayuscula(w.texto) && !abreOracion(original, w.ini) && !vistas.has(w.clave)) {
        vistas.add(w.clave);
        sospechosas.push(w.texto);
      }
      i++;
      continue;
    }
    // Una corrida de palabras de nombre separadas por espacios ("Zondo Fonteza")
    // es una sola persona si hay un chico que las lleva todas.
    let j = i;
    while (j + 1 < palabras.length && indice.has(palabras[j + 1].clave)
      && /^[ \t]+$/.test(original.slice(palabras[j].fin, palabras[j + 1].ini))) j++;
    const corrida = palabras.slice(i, j + 1);
    const comunes = corrida.map((p) => indice.get(p.clave)).reduce((a, b) => new Set([...a].filter((x) => b.has(x))));
    salida += original.slice(cursor, w.ini);
    if (comunes.size > 0) {
      const ultima = corrida[corrida.length - 1];
      salida += reemplazo(comunes, original.slice(w.ini, ultima.fin));
      cursor = ultima.fin;
    } else {
      // Nadie lleva todas: se resuelve palabra por palabra.
      for (const p of corrida) {
        salida += original.slice(cursor, p.ini) + reemplazo(indice.get(p.clave), p.texto);
        cursor = p.fin;
      }
    }
    i = j + 1;
  }
  salida += original.slice(cursor);

  return { texto: salida, mapa, sospechosas, ausentesNombrados, ambiguas };
}

/**
 * Vuelve a los chicos reales las propuestas de la IA. Descarta lo que habla de
 * alguien que no está en el mapa: un ausente, un "Jugador ?" o un inventado.
 * @param {Array<{jugador:string, tipo:string, mensaje?:string}>} propuestas
 * @param {Record<string,string>} mapa
 */
export function traducir(propuestas, mapa) {
  const out = [];
  for (const p of Array.isArray(propuestas) ? propuestas : []) {
    const jugadorId = p && Object.hasOwn(mapa ?? {}, p.jugador) ? mapa[p.jugador] : undefined;
    if (!jugadorId) continue;
    out.push({ jugadorId, etiqueta: p.jugador, tipo: p.tipo, mensaje: p.mensaje ?? '' });
  }
  return out;
}
