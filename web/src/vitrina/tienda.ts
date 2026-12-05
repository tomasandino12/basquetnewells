import { ERRORES_DE_ECONOMIA } from '@datos/economia.js';
import { mensajeDeGuardado } from '../datos/errores';
import type { BuffActivo } from '../datos/repositorio';

/**
 * Lo que dice cada código de error de la economía (comprar y abrir sobres, 0081). Un código nuevo en
 * ERRORES_DE_ECONOMIA sin texto acá rompe `tienda.test.ts`: nadie tiene que leer «SALDO_INSUFICIENTE».
 */
export const TEXTO_DE_ERROR_DE_ECONOMIA: Readonly<Record<string, string>> = Object.freeze({
  SALDO_INSUFICIENTE: 'No te alcanzan los puntos para esto.',
  TOPE_DE_PROTECTORES: 'Ya tenés el máximo de protectores guardados.',
  FUERA_DE_ROTACION: 'Eso ya no está en la Tienda de esta semana.',
  YA_LO_TENES: 'Ya lo tenés en tu colección.',
  NO_EXISTE: 'Eso no existe más. Recargá la Tienda.',
  SOBRE_AJENO: 'Ese sobre no es tuyo.',
  SOBRE_YA_ABIERTO: 'Ese sobre ya está abierto.',
  SIN_PROTECTOR: 'No tenés protectores guardados.',
  FECHA_INVALIDA: 'Ese día ya no se puede cubrir: sólo los de la última semana.',
  NO_HAY_FALTA: 'Ese día no tenés una falta para cubrir.',
  YA_CUBIERTO: 'Esa falta ya está cubierta.',
});

const REGLAS: [RegExp, string][] = (ERRORES_DE_ECONOMIA as readonly string[]).map((codigo) => [
  new RegExp(`\\b${codigo}\\b`),
  TEXTO_DE_ERROR_DE_ECONOMIA[codigo] ?? 'No se pudo hacer.',
]);

/** El error de una compra o apertura, en palabras: los códigos de la base primero, y si no, sin conexión o el genérico. */
export const textoDeErrorDeEconomia = (e: unknown, generico: string): string => mensajeDeGuardado(e, generico, REGLAS);

const MINUTO = 60_000;
const HORA = 60 * MINUTO;
const DIA = 24 * HORA;

/**
 * Cuánto falta para que cambie la rotación, redondeado hacia arriba al minuto: «2 d 5 h», «5 h 12 min», «12 min».
 * Ya pasado, «menos de un minuto» (la próxima carga trae la semana nueva).
 */
export function textoDeCuentaRegresiva(cierraEn: string, ahora: number): string {
  const falta = Date.parse(cierraEn) - ahora;
  if (!Number.isFinite(falta) || falta <= 0) return 'menos de un minuto';
  const minutos = Math.ceil(falta / MINUTO);
  const d = Math.floor(minutos / (DIA / MINUTO));
  const h = Math.floor((minutos % (DIA / MINUTO)) / 60);
  const m = minutos % 60;
  if (d > 0) return h > 0 ? `${d} d ${h} h` : `${d} d`;
  if (h > 0) return m > 0 ? `${h} h ${m} min` : `${h} h`;
  return `${m} min`;
}

// La fecha en hora de Argentina, como la cuenta la base: «lun 14/12».
const DIA_Y_FECHA = new Intl.DateTimeFormat('es-AR', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' });

/**
 * El día de una falta (AAAA-MM-DD, el día argentino que da la base): «lun 30/11». Se arma a mano y no con
 * `Date`: la fecha sola se lee como UTC y en Argentina se correría al día anterior.
 */
export function textoDeDia(fecha: string): string {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const nombre = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][new Date(Date.UTC(anio!, mes! - 1, dia!)).getUTCDay()];
  return `${nombre} ${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}`;
}

/** El badge de un buff activo: «Suerte Épica x2 · quedan 2 sobres» o «Puntos x2 hasta el lun 14/12». */
export function textoDeBuff(b: BuffActivo): string {
  if (b.tipo === 'suerte_epica_x2') {
    const n = b.sobresRestantes ?? 0;
    return `Suerte Épica x2 · ${n === 1 ? 'queda 1 sobre' : `quedan ${n} sobres`}`;
  }
  if (!b.hasta) return 'Puntos x2';
  // Por partes y no `format`: cada motor separa distinto («lun, 14/12», «lun 14-12»).
  const partes = Object.fromEntries(DIA_Y_FECHA.formatToParts(new Date(b.hasta)).map((p) => [p.type, p.value]));
  return `Puntos x2 hasta el ${String(partes.weekday).replace('.', '')} ${partes.day}/${partes.month}`;
}
