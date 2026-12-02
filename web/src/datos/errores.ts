// Los textos de error son los de la app actual (src/ui/errores.js): un solo lugar para redactarlos.
import { SESION_CERRADA, SIN_CONEXION, desmarcarSesionCerrada, marcarSesionCerrada, mensajeAlGuardar, textoDeError } from '@ui/errores.js';

export { SIN_CONEXION, desmarcarSesionCerrada, marcarSesionCerrada };

/** El texto de un guardado que falló: red, reglas de la base de esa pantalla, permiso y, si nada calza, el genérico. */
export function mensajeDeGuardado(e: unknown, generico: string, reglas: [RegExp, string][] = []): string {
  // El JS infiere `reglas` como lista vacía; la forma real es [regex, texto].
  return mensajeAlGuardar(e, { reglas: reglas as unknown as never[], generico }) as string;
}

export function mensajeDeError(e: unknown, generico: string): string {
  return textoDeError(e, generico) as string;
}

export function esSinConexion(e: unknown): boolean {
  return mensajeDeError(e, '') === SIN_CONEXION;
}

// PGRST301–303: PostgREST no aceptó el token (vencido, mal formado o sin firma válida).
// Los otros son los códigos de Supabase Auth cuando el refresco ya no tiene con qué.
const CODIGOS_DE_SESION = new Set([
  'PGRST301', 'PGRST302', 'PGRST303',
  'bad_jwt', 'no_authorization', 'session_expired', 'session_not_found',
  'refresh_token_not_found', 'refresh_token_already_used',
]);
const SESION_EN_TEXTO = /jwt expired|invalid jwt|jwt could not be decoded|invalid refresh token|refresh token not found|auth session missing/i;

/**
 * La sesión se venció o la revocaron: reintentar no sirve, hay que volver a entrar.
 * Un 42501 a secas es falta de permiso de verdad; sólo cuenta si Supabase ya avisó que cerró la sesión sola.
 */
export function esSesionVencida(e: unknown): boolean {
  if (!e || typeof e !== 'object') return false;
  const { code, message, status } = e as { code?: unknown; message?: unknown; status?: unknown };
  if (typeof code === 'string' && CODIGOS_DE_SESION.has(code)) return true;
  if (status === 401) return true;
  if (typeof message === 'string' && SESION_EN_TEXTO.test(message)) return true;
  return mensajeDeError(e, '') === SESION_CERRADA;
}

/** Un error de permiso no se arregla reintentando: se muestra una vez. Un corte de red sí merece un segundo intento. */
export function reintentar(cantidad: number, e: unknown): boolean {
  return cantidad < 1 && esSinConexion(e);
}
