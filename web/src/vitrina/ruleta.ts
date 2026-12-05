// La cuenta de la ruleta semanal (v2, ECONOMIA-SPEC «Ruleta v2»): pura, sin DOM. El premio lo decide la base
// (`girar_ruleta`, 0081); acá sólo se calcula a qué ángulo tiene que llegar la rueda para que la aguja quede en el gajo
// que dijo, y cómo se nombra cada gajo y cada premio.
//
// Convención: la aguja está arriba (0°), los gajos van en sentido horario desde ahí (el gajo 0 ocupa de 0° a 45° con
// 8 gajos) y la rueda gira en sentido horario, como `rotate()` de CSS.

import { DIAS_DE_PUNTOS_X2, GAJOS_V2, SOBRES_CON_SUERTE, cierreDeSemana } from '@datos/economia.js';
import { PUNTOS_POR_MOTIVO } from '@datos/puntos.js';
import type { CalidadDeSobre, PremioDeLaRuleta } from '../datos/repositorio';
import { premioParaMostrar } from './premiosDeSobre';
import { NOMBRE_DE_RAREZA } from './rareza';

/** Un gajo de la rueda v2: qué tipo de premio da (el de `rotacion` se decide al girar). */
export type GajoDeRuleta =
  | { tipo: 'buff'; id: 'suerte_epica_x2' | 'puntos_x2' }
  | { tipo: 'puntos'; id: string }
  | { tipo: 'sobre'; id: CalidadDeSobre }
  | { tipo: 'protector'; id: null }
  | { tipo: 'rotacion'; id: null };

/** Los 8 gajos, en el orden de la base (`ruleta_gajos` de 0081): el índice es el `gajo` que devuelve el giro. */
export const GAJOS: readonly GajoDeRuleta[] = GAJOS_V2 as readonly GajoDeRuleta[];
export const TOTAL_DE_GAJOS = GAJOS.length;

/** El centro de un gajo, en grados desde arriba y en sentido horario, sobre la rueda quieta. */
export function centroDelGajo(gajo: number, total: number): number {
  return (gajo + 0.5) * (360 / total);
}

/**
 * Cuánto girar la rueda (en grados, sentido horario, desde 0) para que la aguja quede en el **centro** de `gajo`
 * después de `vueltas` vueltas enteras. Siempre cae en el centro: frenar al borde de un gajo es el «casi» de las
 * tragamonedas, y acá el resultado ya está decidido. Con 0 vueltas es la posición quieta del resultado (ya girada o
 * movimiento reducido).
 */
export function anguloFinal(gajo: number, total: number, vueltas: number): number {
  if (!Number.isInteger(total) || total < 1) throw new RangeError(`Total de gajos inválido: ${total}`);
  if (!Number.isInteger(gajo) || gajo < 0 || gajo >= total) throw new RangeError(`Gajo fuera de la ruleta: ${gajo}`);
  if (!Number.isInteger(vueltas) || vueltas < 0) throw new RangeError(`Vueltas inválidas: ${vueltas}`);
  // Llevar el centro del gajo hasta 0°: girar lo que le falta para completar la vuelta.
  const resto = (360 - centroDelGajo(gajo, total)) % 360;
  return vueltas * 360 + resto;
}

/** El nombre corto de un gajo, para el chip de «Lo que puede salir» y el selector de prueba. */
export function etiquetaDeGajo(g: GajoDeRuleta): string {
  switch (g.tipo) {
    case 'buff':
      return g.id === 'suerte_epica_x2' ? 'Suerte Épica x2' : 'Puntos x2';
    case 'puntos':
      return `+${g.id} pts`;
    case 'sobre':
      return `Sobre ${NOMBRE_DE_RAREZA[g.id]}`;
    case 'protector':
      return 'Protector de racha';
    case 'rotacion':
      return 'Ítem de la Tienda';
  }
}

/**
 * El premio que da un gajo como lo daría la base, con `itemDeRotacion` en el de la rotación (la base elige uno de la
 * Tienda de la semana). Para los datos inventados (laboratorio, sandbox, tests): el premio real siempre viene del giro.
 */
export function premioDelGajo(g: GajoDeRuleta, itemDeRotacion: PremioDeLaRuleta = { tipo: 'sticker', id: 'volcada' }): PremioDeLaRuleta {
  return g.tipo === 'rotacion' ? itemDeRotacion : (g as PremioDeLaRuleta);
}

/** Lo que salió, dicho entero y corto: «Suerte Épica x2 en tus próximos 2 sobres», «+15 pts», «Sobre Plata: abrilo». */
export function textoDePremio(p: PremioDeLaRuleta): string {
  switch (p.tipo) {
    case 'puntos':
      // Los giros de 0077 guardaron null: eran de +5.
      return `+${p.id ?? PUNTOS_POR_MOTIVO.ruleta} pts`;
    case 'buff':
      return p.id === 'suerte_epica_x2' ? `Suerte Épica x2 en tus próximos ${SOBRES_CON_SUERTE} sobres` : `Puntos x2 por ${DIAS_DE_PUNTOS_X2} días`;
    case 'sobre':
      return `Sobre ${NOMBRE_DE_RAREZA[p.id]}: abrilo`;
    case 'protector':
      return 'Protector de racha guardado';
    default: {
      const item = premioParaMostrar(p);
      return `${item.clase} «${item.nombre}»`;
    }
  }
}

/** Cuántos entrenamientos faltan para girar, en palabras. Vacío si ya llegó. */
export function textoDeFaltan(entrenamientos: number, meta: number): string {
  const faltan = Math.max(0, meta - entrenamientos);
  if (faltan === 0) return '';
  return faltan === 1 ? 'Te falta 1 entrenamiento' : `Te faltan ${faltan} entrenamientos`;
}

/** Cuándo arranca la ruleta nueva, desde el lunes de esta semana (AAAA-MM-DD): «Se renueva el lunes 07/12». */
export function textoDeRenovacion(lunes: string): string {
  const proximo = cierreDeSemana(lunes) as string;
  const [, mes, dia] = proximo.split('-');
  return `Se renueva el lunes ${dia}/${mes}`;
}
