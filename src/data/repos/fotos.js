// La foto de la carta de la Vitrina (migraciones 0074 y 0075). Se importa a través de src/data/repositorio.js.
//
// El archivo vive en el bucket privado `fotos-de-carta` de Supabase Storage, en `<club>/<jugador>` (sin extensión: 0076). Las reglas
// (el plazo de 180 días, quién sube, quién ve, quién saca) las hace cumplir la base: acá sólo se llama y se traduce.
// La foto llega ya recortada, encuadrada y re-codificada a webp (o PNG/JPEG si el navegador no sabe webp) en el celular del chico (web/src/vitrina/SubirFoto):
// este módulo nunca ve la original ni la manda a ningún servicio de terceros.
import { obtenerCliente } from '../cliente.js';
import { BUCKET_DE_FOTOS, ERRORES_DE_SUBIDA, motivoDeRechazoDelArchivo, rutaDeFoto } from '../fotoDeCarta.js';

/** Segundos que dura el enlace firmado con el que se muestra una foto (1 hora, como dice la política de privacidad). */
export const SEGUNDOS_DEL_ENLACE = 60 * 60;

/**
 * Si tiene foto y desde cuándo puede cambiarla (0075), sin abrir una subida: `{ tieneFoto, subidaEn, proximoCambio }`.
 * `proximoCambio` es un día AAAA-MM-DD (hora de Argentina) o null si puede cambiarla ya. Null si quien llama no es
 * un jugador con cuenta vigente: se conserva, no se vuelve «sin foto».
 */
export async function miFotoDeCarta() {
  const { data, error } = await obtenerCliente().rpc('mi_foto_de_carta');
  if (error) throw error;
  if (!data) return null;
  return {
    tieneFoto: data.tieneFoto === true,
    subidaEn: data.subidaEn ?? null,
    proximoCambio: data.proximoCambio ?? null,
  };
}

/**
 * Qué chicos del plantel tienen foto (0075): `[{ jugadorId, tieneFoto }]`, sin la ruta ni las fechas. Null si quien
 * llama no es entrenador del plantel (el coordinador puro no ve nada individual de menores, 0018): se conserva, no
 * se vuelve [].
 */
export async function fotosDelPlantel(plantelId) {
  const { data, error } = await obtenerCliente().rpc('fotos_del_plantel', { p_plantel_id: plantelId });
  if (error) throw error;
  if (!data) return null;
  return data.map((f) => ({ jugadorId: f.jugadorId, tieneFoto: f.tieneFoto === true }));
}

// Los errores con código de subir_mi_foto llegan con el código en `message` y, en FOTO_EN_PLAZO, la fecha del
// próximo cambio en `details`. Se pasan a un Error normal con el código en `message` (lo que miran las pantallas).
function errorDeSubida(error) {
  if (!ERRORES_DE_SUBIDA.includes(error?.message)) return error;
  const aviso = new Error(error.message);
  if (error.message === 'FOTO_EN_PLAZO' && /^\d{4}-\d{2}-\d{2}$/.test(error.details ?? '')) aviso.proximoCambio = error.details;
  return aviso;
}

/**
 * Sube la foto del propio jugador. `archivo` es el Blob que salió del canvas del celular (webp, PNG o JPEG, hasta 300 KB): se
 * revisa antes de gastar nada. En dos pasos, como los pide la base: `subir_mi_foto()` chequea el plazo y abre un
 * lugar de 15 minutos; después el archivo va a su ruta (con upsert, por si hace falta reintentar).
 *
 * Errores con código en `message` (pasan a una frase en la pantalla): `TIPO`, `VACIA`, `PESADA` (el archivo no
 * cumple), `SIN_CUENTA`, `FUERA_DEL_CLUB` y `FOTO_EN_PLAZO` (esta con `proximoCambio`, AAAA-MM-DD) de la base. Un
 * corte de red llega como error de red.
 *
 * Devuelve `{ subidaEn, proximoCambio }` con lo que contestó la base.
 */
export async function subirMiFoto(archivo) {
  const rechazo = motivoDeRechazoDelArchivo(archivo);
  if (rechazo) throw new Error(rechazo);

  const cliente = obtenerCliente();
  const { data, error } = await cliente.rpc('subir_mi_foto');
  if (error) throw errorDeSubida(error);

  const { error: errorDeArchivo } = await cliente.storage
    .from(BUCKET_DE_FOTOS)
    .upload(data.ruta, archivo, { contentType: archivo.type, upsert: true });
  if (errorDeArchivo) throw errorDeArchivo;

  return { subidaEn: data.subidaEn, proximoCambio: data.proximoCambio };
}

// Storage contesta «no existe» tanto si el archivo no está como si la policy no deja verlo (no distingue).
const esNoEncontrado = (e) => Number(e?.statusCode ?? e?.status) === 404 || /not found/i.test(e?.message ?? '');

/**
 * El enlace firmado (1 hora) de la foto de un chico, o null si no hay nada que ver: sin foto, sacada, o sin permiso
 * (la policy de Storage deja pasar sólo al chico y al profe de su plantel). La ruta sale de club y jugador, que son
 * los ids de siempre.
 */
export async function urlDeFoto(clubId, jugadorId) {
  const { data, error } = await obtenerCliente().storage
    .from(BUCKET_DE_FOTOS)
    .createSignedUrl(rutaDeFoto(clubId, jugadorId), SEGUNDOS_DEL_ENLACE);
  if (error) {
    if (esNoEncontrado(error)) return null;
    throw error;
  }
  return data?.signedUrl ?? null;
}

/**
 * La foto de un chico como un Blob, lista para mostrar (null si no hay). Se baja con el enlace firmado y
 * `cache: 'no-store'`, así el navegador no guarda una copia de la cara de un menor en su caché; la pantalla la
 * muestra desde la memoria con un `blob:`. Se hace así y no con el enlace en un `<img>` para que la política de
 * contenido de la app no tenga que abrir `img-src` al servidor de Supabase.
 */
export async function bajarFoto(clubId, jugadorId) {
  const url = await urlDeFoto(clubId, jugadorId);
  if (!url) return null;
  const respuesta = await fetch(url, { cache: 'no-store', credentials: 'omit' });
  if (respuesta.status === 404) return null;
  if (!respuesta.ok) throw new Error(`No se pudo bajar la foto (${respuesta.status})`);
  return respuesta.blob();
}

/**
 * El profe saca la foto de un chico de su plantel porque no corresponde (0074). Desde ese momento nadie la ve y el
 * chico puede subir otra en el momento; el archivo se borra en la limpieza semanal (docs/guias/FOTOS-DE-CARTA.md).
 * Devuelve true si había una foto vigente que sacar, false si no (ya sacada o nunca subida). Si quien llama no es
 * entrenador de ese chico (otro profe, coordinación pura), lanza `SIN_PERMISO`.
 */
export async function sacarFotoDeJugador(jugadorId) {
  const { data, error } = await obtenerCliente().rpc('sacar_foto_de_carta', { p_jugador_id: jugadorId });
  if (error) throw error;
  return data === true;
}
