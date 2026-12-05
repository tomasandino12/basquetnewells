import { FONDO_POR_DEFECTO, type Fondo } from './catalogo';
import type { Atributos } from './ovr';
import type { Billetera } from './puntos';

// Todo lo de este archivo es inventado: es un prototipo sin base de datos (ver la spec).

// El OVR no se guarda: sale de los atributos (`calcularOvr`), así no puede quedar desfasado.
export type JugadorDeCarta = { nombre: string; posicion: string; arquetipo: string; atributos: Atributos };

export const JUGADOR_DE_PRUEBA: JugadorDeCarta = {
  nombre: 'Mateo Ledesma',
  posicion: 'Escolta',
  arquetipo: 'Francotirador',
  atributos: { CON: 88, TEC: 80, TIR: 92, TAC: 76, FIS: 82, ACT: 90 },
};

export const RACHA_DE_PRUEBA = { seguidos: 4, escudo: false };

export const MISION_DEL_PLANTEL = {
  titulo: 'Asistencia del plantel este mes',
  meta: 85,
  actual: 78,
  premio: 'Torneo 3x3 el viernes',
};

export type Tarea = { id: string; titulo: string; puntos: number };

export const TAREAS_DEL_DIA: Tarea[] = [
  { id: 'rutina', titulo: 'Rutina en casa', puntos: 20 },
  { id: 'jugada', titulo: 'Repasar la jugada de la semana', puntos: 15 },
];

export const BILLETERA_INICIAL: Billetera = { saldo: 120, ganadosHoy: 0, x2: false };

// Ids de `STICKERS`: tocar uno en «Mi espacio» lo pega en el lienzo.
export const INVENTARIO_INICIAL: string[] = ['zapatillas', 'escudo-clasico', 'triple', 'jumpman'];
// Los que el prototipo tiene también en holo: el inventario los ofrece en las dos versiones.
export const HOLO_INICIAL: string[] = ['jumpman'];

export const FONDO_INICIAL: Fondo = FONDO_POR_DEFECTO;
