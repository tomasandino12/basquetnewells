// La foto del chico no sale del celular, y la página tampoco pide nada fuera de nuestro dominio y de Supabase.
//
// El paquete de recorte (@mediapipe/tasks-vision 1.2.3) trae un registrador de uso que, cada 60 segundos y al
// cerrarse, manda un POST con métricas (tipo de tarea, versión, sistema operativo y tiempos; no la imagen) a
// https://odml.pa.googleapis.com/v1/log con `fetch`. No se puede apagar con una opción. Acá se le cierra la puerta:
// un `fetch` que rechaza ese pedido antes de que salga, y deja pasar todo lo demás. La política de contenido de la
// app (`connect-src` de vercel.json) tampoco lo deja pasar: son dos candados. tests/contratoRecorte.test.js lista
// los hosts que nombra el paquete, así que si una versión nueva suma otro, el test avisa.

/** Los hosts a los que el paquete intenta hablar y que acá no se permiten. */
export const HOSTS_BLOQUEADOS: readonly string[] = ['odml.pa.googleapis.com'];

/** Si una dirección va a uno de los hosts bloqueados (o a un subdominio). */
export function esPedidoBloqueado(direccion: string): boolean {
  let host: string;
  try {
    host = new URL(direccion, 'https://pagina.invalido').hostname.toLowerCase();
  } catch {
    return false;
  }
  return HOSTS_BLOQUEADOS.some((bloqueado) => host === bloqueado || host.endsWith(`.${bloqueado}`));
}

const direccionDe = (entrada: RequestInfo | URL): string => (typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url);

const MARCA = Symbol.for('semillero.sinTelemetria');
type FetchMarcado = typeof fetch & { [MARCA]?: true };

/**
 * Pone el filtro en `fetch` (una sola vez: si ya está, no hace nada). Un pedido bloqueado falla como un corte de red
 * y nunca llega a salir; el resto pasa tal cual. Es seguro dejarlo puesto: sólo niega esos hosts.
 */
export function cerrarLaPuertaATerceros(destino: { fetch?: typeof fetch } = globalThis): void {
  const original = destino.fetch as FetchMarcado | undefined;
  if (typeof original !== 'function' || original[MARCA]) return;
  const filtrado: FetchMarcado = (entrada, opciones) =>
    esPedidoBloqueado(direccionDe(entrada)) ? Promise.reject(new TypeError('Pedido bloqueado por la app')) : original.call(destino, entrada, opciones);
  filtrado[MARCA] = true;
  destino.fetch = filtrado;
}
