// La foto de la carta de la Vitrina (fase 2a). Lógica pura, sin red, sin DOM y sin reloj: la hora la
// recibe quien llama. Spec: docs/superpowers/specs/2026-11-29-carta-con-foto-design.md, §2.
//
// Las reglas las hace cumplir la base (migración 0074: subir_mi_foto, sacar_foto_de_carta, el bucket
// privado y las policies de storage.objects): nadie se saltea el plazo ni el tope desde el navegador.
// Esto es el espejo, para que la pantalla avise antes de que la base diga que no.
// tests/contratoFoto.test.js compara cada constante con la migración.

/** Días entre un cambio de foto y el siguiente. Si el profe la saca, el chico puede subir otra en el momento. */
export const DIAS_ENTRE_CAMBIOS = 180;

/** Tope del archivo, en KB de 1024 bytes (el `file_size_limit` del bucket). */
export const TOPE_KB = 300;
export const TOPE_BYTES = TOPE_KB * 1024;

/** El tipo preferido: la foto se re-codifica en el celular (así se van los metadatos) y webp es el que menos pesa. */
export const TIPO_DE_FOTO = 'image/webp';

/**
 * Los tipos que acepta el bucket (0076). Safari no codifica webp desde un canvas: ahí se usa PNG si la foto tiene
 * el fondo quitado (JPEG no tiene transparencia) y JPEG si no. Los tres salen de un canvas, sin metadatos.
 */
export const TIPOS_DE_FOTO = Object.freeze([TIPO_DE_FOTO, 'image/png', 'image/jpeg']);

/** El bucket privado de Supabase Storage. */
export const BUCKET_DE_FOTOS = 'fotos-de-carta';

/**
 * Minutos que tiene el chico para subir el archivo después de que subir_mi_foto() le abre el lugar. Pasado
 * ese rato, sin archivo nuevo, el cambio no cuenta y puede volver a intentar.
 */
export const MINUTOS_PARA_SUBIR = 15;

/**
 * Los errores con código de subir_mi_foto (P0001), para que la pantalla los traduzca. SIN_CUENTA: quien
 * llama no tiene cuenta de jugador vigente. FUERA_DEL_CLUB: tiene cuenta pero ninguna pertenencia vigente.
 * FOTO_EN_PLAZO: todavía no pasaron DIAS_ENTRE_CAMBIOS desde la última; el `detail` trae la fecha del
 * próximo cambio (AAAA-MM-DD, hora de Argentina).
 */
export const ERRORES_DE_SUBIDA = Object.freeze(['SIN_CUENTA', 'FUERA_DEL_CLUB', 'FOTO_EN_PLAZO']);

/** El de sacar_foto_de_carta: quien llama no entrena hoy a ese chico (otro profe, coordinador puro, jugador). */
export const ERRORES_DE_SACAR = Object.freeze(['SIN_PERMISO']);

const MS_POR_DIA = 24 * 60 * 60 * 1000;

function comoFecha(valor) {
  if (valor === null || valor === undefined || valor === '') return null;
  const fecha = valor instanceof Date ? new Date(valor.getTime()) : new Date(valor);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

/**
 * La ruta del archivo en el bucket: la misma que la columna generada `foto_de_carta.ruta`. Sin extensión (0076): el
 * formato lo dice el content-type del archivo, así cambiar de celular no deja otro archivo con otro nombre.
 */
export function rutaDeFoto(clubId, jugadorId) {
  return `${clubId}/${jugadorId}`;
}

/**
 * Desde cuándo se puede volver a cambiar una foto subida en `subidaEn` (Date o texto ISO): `subidaEn` más
 * DIAS_ENTRE_CAMBIOS días justos, como `subida_en + make_interval(days => 180)` en una base en UTC. Null si
 * no hay subida (o la fecha no se entiende): la primera se sube cuando quiera.
 */
export function proximoCambio(subidaEn) {
  const desde = comoFecha(subidaEn);
  if (!desde) return null;
  return new Date(desde.getTime() + DIAS_ENTRE_CAMBIOS * MS_POR_DIA);
}

/**
 * Si el chico puede subir una foto ahora. `foto` es `{ subidaEn, sacada }` o null (nunca subió). Sin foto o
 * con la foto sacada por el profe, sí; si no, cuando `ahora` llega a proximoCambio(subidaEn).
 */
export function puedeCambiar(foto, ahora) {
  if (!foto || foto.sacada) return true;
  const proximo = proximoCambio(foto.subidaEn);
  if (!proximo) return true;
  const momento = comoFecha(ahora);
  if (!momento) throw new TypeError('puedeCambiar necesita la hora actual');
  return momento.getTime() >= proximo.getTime();
}

const FECHA_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * El día (AAAA-MM-DD) de un instante, en hora de Argentina: la misma forma y la misma zona con que la base cuenta
 * el próximo cambio (`proximoCambio` de mi_foto_de_carta y el detail de FOTO_EN_PLAZO). Null si no es una fecha.
 */
export function diaEnArgentina(valor) {
  const fecha = comoFecha(valor);
  if (!fecha) return null;
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(fecha);
}

/**
 * «28/05» a partir de un día AAAA-MM-DD, para avisar «La vas a poder cambiar de nuevo el 28/05». Null si no
 * viene un día válido (la pantalla no inventa una fecha).
 */
export function diaYMes(dia) {
  const m = typeof dia === 'string' ? FECHA_ISO.exec(dia) : null;
  return m ? `${m[3]}/${m[2]}` : null;
}

/**
 * El día desde el que se podrá volver a cambiar una foto que se sube en `ahora`, antes de subirla (la pantalla de
 * confirmación lo anuncia). El de verdad lo da la base al subir; esto cuenta igual: `ahora` más DIAS_ENTRE_CAMBIOS.
 */
export function diaDelProximoCambioSiSubeAhora(ahora) {
  return diaEnArgentina(proximoCambio(ahora));
}

/**
 * Si un archivo (ya re-codificado en el celular) puede subirse: uno de TIPOS_DE_FOTO, no vacío y hasta TOPE_BYTES.
 * Devuelve null si está bien o el motivo (`TIPO`, `VACIA`, `PESADA`). Es el mismo control que hace el bucket, para
 * avisar antes de gastar una subida.
 */
export function motivoDeRechazoDelArchivo(archivo) {
  if (!archivo || !TIPOS_DE_FOTO.includes(archivo.type)) return 'TIPO';
  if (!(archivo.size > 0)) return 'VACIA';
  if (archivo.size > TOPE_BYTES) return 'PESADA';
  return null;
}
