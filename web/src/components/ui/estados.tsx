import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { CargaLarga } from '../../interacciones/Cargadores';
import { cn } from '../../lib/cn';

type Icono = ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;

export type TamanoDeEstado = 'pantalla' | 'bloque' | 'seccion';

interface EstadoProps {
  icono: Icono;
  titulo: string;
  /** Qué pasó o qué falta, y qué hacer: un estado sin salida no ayuda. */
  children: ReactNode;
  /** El paso siguiente: un botón o un enlace. Va centrado debajo del texto. */
  accion?: ReactNode;
  /** `error` tiñe el ícono con el club y se anuncia (role="alert"); `neutro` es un vacío, que no es una falla. */
  tono?: 'neutro' | 'error';
  /**
   * `pantalla`: ocupa el lugar de la pantalla entera, centrado en alto y ancho (el estado no se ve más chico que lo lleno).
   * `bloque`: el contenido principal de una pestaña o una hoja. `seccion`: una parte de una pantalla que sigue en pie.
   */
  tamano?: TamanoDeEstado;
  className?: string;
}

const MEDIDAS: Record<TamanoDeEstado, { caja: string; circulo: string; icono: string; titulo: string; texto: string; accion: string }> = {
  pantalla: { caja: 'min-h-[min(60svh,34rem)] justify-center py-12', circulo: 'mb-6 size-20', icono: 'size-9', titulo: 'text-4xl', texto: 'mt-3 max-w-md text-base', accion: 'mt-8' },
  bloque: { caja: 'py-10', circulo: 'mb-4 size-14', icono: 'size-7', titulo: 'text-3xl', texto: 'mt-2 max-w-sm text-sm', accion: 'mt-6' },
  seccion: { caja: 'py-6', circulo: 'mb-3 size-11', icono: 'size-5', titulo: 'text-2xl', texto: 'mt-1.5 max-w-xs text-sm', accion: 'mt-4' },
};

/**
 * La forma única de los estados (vacío, error, sesión vencida): ícono en un círculo, título grande,
 * una explicación corta y la acción para seguir, todo centrado. Sin caja ni filete: el estado es la
 * pantalla (o la sección), no un aviso pegado encima.
 */
export function EstadoDePantalla({ icono: Icono, titulo, children, accion, tono = 'neutro', tamano = 'bloque', className }: EstadoProps) {
  const m = MEDIDAS[tamano];
  const Titulo = tamano === 'pantalla' ? 'h2' : 'h3';
  return (
    <div role={tono === 'error' ? 'alert' : undefined} className={cn('flex w-full flex-col items-center px-4 text-center', m.caja, className)}>
      <span className={cn('grid shrink-0 place-items-center rounded-full', m.circulo, tono === 'error' ? 'bg-club-cl text-club-texto' : 'bg-sup-2 text-gris')}>
        <Icono aria-hidden className={m.icono} />
      </span>
      <Titulo className={cn('font-titulo leading-none font-semibold tracking-wide text-balance uppercase', m.titulo)}>{titulo}</Titulo>
      <div className={cn('text-pretty text-gris', m.texto)}>{children}</div>
      {accion && <div className={cn('flex flex-col items-center gap-3', m.accion)}>{accion}</div>}
    </div>
  );
}

interface VacioProps {
  icono: Icono;
  titulo: string;
  /** Qué falta y qué hacer: un vacío sin salida no ayuda. */
  children: ReactNode;
  accion?: ReactNode;
  /** Ocupa todo el ancho y buena parte del alto, como la pantalla con datos: el vacío no se ve más chico que lo lleno. */
  llena?: boolean;
}

export function Vacio({ icono, titulo, children, accion, llena = false }: VacioProps) {
  return (
    <EstadoDePantalla icono={icono} titulo={titulo} accion={accion} tamano={llena ? 'pantalla' : 'bloque'}>
      {children}
    </EstadoDePantalla>
  );
}

/** Desde cuándo una carga se considera larga: antes, el esqueleto solo alcanza y nada parpadea. */
export const CARGA_LARGA_DESDE_MS = 1200;

/**
 * Esqueleto de carga: formas del alto de una tarjeta con un brillo corto y finito (clase `esqueleto`,
 * estilos.css: 4 pasadas y queda quieto; DESIGN.md: nada en loop). Si tarda más de
 * CARGA_LARGA_DESDE_MS, abajo aparece la pelota que pica con sus frases (CargaLarga).
 * El «Cargando…» es sólo para lectores de pantalla.
 */
export function Cargando({ filas = 3, className, titulo = false }: { filas?: number; className?: string; titulo?: boolean }) {
  const [larga, setLarga] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLarga(true), CARGA_LARGA_DESDE_MS);
    return () => clearTimeout(t);
  }, []);
  return (
    <div role="status" className={cn('flex flex-col gap-2', className)}>
      <span className="sr-only">Cargando…</span>
      {/* El lugar del título de la pantalla (text-4xl, leading-none): lo de abajo no se corre cuando llega. */}
      {titulo && <div aria-hidden className="mb-2 h-9 w-44 rounded-campo bg-sup-2" />}
      {Array.from({ length: filas }, (_, i) => (
        <div key={i} aria-hidden className="esqueleto h-14 rounded-tarjeta bg-sup-2" />
      ))}
      {larga && <CargaLarga />}
    </div>
  );
}

/** Una línea de texto que todavía no llegó, en el lugar y con el alto del texto: no mueve lo que tiene al lado. */
export function LineaCargando({ className }: { className?: string }) {
  return (
    <span role="status" className={cn('inline-block h-5 w-32 rounded-campo bg-sup-2 align-middle', className)}>
      <span className="sr-only">Cargando…</span>
    </span>
  );
}
