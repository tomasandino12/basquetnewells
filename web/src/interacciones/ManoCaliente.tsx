import type { CSSProperties } from 'react';
import { cn } from '../lib/cn';
import { ALZA_MINIMA, sesionesEnAlza } from './logica';
import './interacciones.css';

/** Las chispas que suben: dónde nace cada una (en el viewBox) y cuándo arranca, para que no suban juntas. */
const CHISPAS = [
  { cx: 10, cy: 10, retraso: '0ms' },
  { cx: 22, cy: 8, retraso: '700ms' },
  { cx: 16, cy: 4, retraso: '1300ms' },
];

/**
 * El fuego de las rachas: se prende desde la base y después queda vivo (tres capas que flamean a destiempo y unas
 * chispas que suben). Es SVG propio, sin librería ni archivo de animación. Crece con la racha: 3 es el chico, desde
 * 5 el mediano y desde 10 el grande; `className` lo pisa donde el fuego es el protagonista de la tarjeta.
 * Es la única animación en loop del portal: el movimiento reducido la apaga y deja el fuego pintado y quieto.
 */
export function Fueguito({ racha, className }: { racha: number; className?: string }) {
  const tamano = racha >= 10 ? 'h-[4.5rem] w-14' : racha >= 5 ? 'h-14 w-11' : 'h-11 w-9';
  return (
    <svg aria-hidden viewBox="0 0 32 40" className={cn('ix-fuego shrink-0 overflow-visible', tamano, className)}>
      <path className="llama" d="M16 1C18 9 27 13 27 25A11 11 0 0 1 5 25C5 18 9 14.5 10.5 8.5C12.5 12.5 13.5 14.5 15 15.5C15 10.5 14.5 5.5 16 1Z" fill="var(--fuego-afuera)" />
      <path className="medio" d="M16 8C17.8 14 24 17 24 27A8 8 0 0 1 8 27C8 21.5 11.5 19 12.5 14C14 17 14.8 17.8 15.8 18C15.6 14 15 11.5 16 8Z" fill="var(--fuego-medio)" />
      <path className="nucleo" d="M16 17C18.5 21 21.5 23.5 21.5 28.5A5.5 5.5 0 0 1 10.5 28.5C10.5 25.5 12.5 23.5 13.8 20.8C14.8 22.6 15.6 22.8 16 17Z" fill="var(--fuego-centro)" />
      {CHISPAS.map((c) => (
        <circle key={c.cx} className="chispa" cx={c.cx} cy={c.cy} r="1.2" fill="var(--fuego-medio)" style={{ '--retraso': c.retraso } as CSSProperties} />
      ))}
    </svg>
  );
}

/**
 * Los porcentajes de práctica que cuentan para la racha: uno con pocos intentos no se lee como señal
 * (igual que en el resto de la app), así que corta la racha en vez de inventar una mejora.
 */
export function rachaDeTiro(serie: { valor: { pct: number; muestraChica: boolean } }[]): number {
  return sesionesEnAlza(serie.map((p) => (p.valor.muestraChica ? null : p.valor.pct)));
}

/** El reconocimiento: aparece sólo con ALZA_MINIMA mejoras seguidas; si no, no hay nada (ni un «casi»). */
export function ManoCaliente({ racha, que }: { racha: number; que: string }) {
  if (racha < ALZA_MINIMA) return null;
  return (
    <div className="ix-reconoce flex items-center gap-3 rounded-tarjeta bg-negro px-4 py-3 text-sobre-negro">
      <Fueguito racha={racha} />
      <p className="min-w-0">
        <span className="block font-titulo text-sm font-semibold tracking-[.16em] text-lima uppercase">Mano caliente</span>
        <span className="block font-titulo text-2xl leading-none font-bold uppercase">{racha} prácticas en alza</span>
        <span className="block text-sm text-sobre-negro/70">Tu {que} mejoró {racha} prácticas seguidas.</span>
      </p>
    </div>
  );
}
