/**
 * Lo recién comprado en la Tienda, para marcarlo con un punto «NUEVO» en Tu Carrera hasta que se usa. Vive en el
 * aparato (localStorage), no en la base: es una ayuda para encontrar lo que se compró, no un dato del jugador. Sin
 * almacenamiento (modo privado), no se marca nada y todo sigue andando.
 */
export type TipoDeNuevo = 'sticker' | 'fondo' | 'fondo_carta' | 'titulo';
export type PestanaDePersonalizar = 'stickers' | 'escenario' | 'fondo-carta' | 'subtitulo';

const CLAVE = 'vitrina:nuevos';
const TOPE = 40;

/** La pestaña del workspace de Personalizar donde se equipa cada tipo. */
export const PESTANA_DE_TIPO: Readonly<Record<TipoDeNuevo, PestanaDePersonalizar>> = Object.freeze({
  sticker: 'stickers',
  fondo: 'escenario',
  fondo_carta: 'fondo-carta',
  titulo: 'subtitulo',
});

export const esPestanaDePersonalizar = (v: string | null): v is PestanaDePersonalizar =>
  v === 'stickers' || v === 'escenario' || v === 'fondo-carta' || v === 'subtitulo';

const clave = (tipo: TipoDeNuevo, id: string, holo = false) => `${tipo}:${id}${holo ? ':holo' : ''}`;

function leer(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(CLAVE) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function escribir(lista: string[]) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(lista.slice(-TOPE)));
  } catch {
    /* sin almacenamiento: no se marca, nada más */
  }
}

export function marcarNuevo(tipo: TipoDeNuevo, id: string, holo = false) {
  const k = clave(tipo, id, holo);
  escribir([...leer().filter((x) => x !== k), k]);
}

export const esNuevo = (tipo: TipoDeNuevo, id: string, holo = false): boolean => leer().includes(clave(tipo, id, holo));

export function olvidarNuevo(tipo: TipoDeNuevo, id: string, holo = false) {
  const k = clave(tipo, id, holo);
  const lista = leer();
  if (lista.includes(k)) escribir(lista.filter((x) => x !== k));
}
