import { CalendarCheck, Check, Dumbbell, Trophy, TrendingUp } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Panel } from '../components/ui/card';
import { cn } from '../lib/cn';
import { asistenciaSeguida, mejorRacha } from '@datos/constancia.js';
import { RACHA_EN_FUEGO } from '../vitrina/racha';
import './interacciones.css';
import { ALZA_MINIMA, DIAS_DE_LA_SEMANA, sesionesEnAlza } from './logica';
import { Fueguito } from './ManoCaliente';
import { Opciones, useDuracion } from './piezas';

/** Un día de «Tu semana»: lo que devuelve `semanaDePracticas` de @datos/constancia.js. */
export interface DiaDeLaSemana {
  fecha: string;
  hecho: boolean;
  esHoy: boolean;
  futuro: boolean;
}

// Datos INVENTADOS: el laboratorio nunca lee datos de un jugador real.
const HOY = 4; // viernes: deja ver días pasados, hoy y días que todavía no llegaron
const SEMANA_INICIAL = [true, true, false, true, false, false, false];
const diasDelLaboratorio = (hechos: boolean[]): DiaDeLaSemana[] =>
  hechos.map((hecho, i) => ({ fecha: `dia-${i}`, hecho, esHoy: i === HOY, futuro: i > HOY }));
const TIROS = { alza: [33, 30, 34, 37, 41], cortada: [30, 34, 37, 35, 39] };
const PRESENCIAS: Record<'seguida' | 'cortada', (boolean | null)[]> = {
  seguida: [true, false, true, true, true, true, null, true, true, true],
  cortada: [true, true, true, true, true, true, null, true, false, true],
};
/** Las semanas seguidas con rutina (lo que devuelve `rachaSemanal` de @datos/constancia.js). */
export interface SemanasSeguidas {
  racha: number;
  estaSemana: boolean;
}

/**
 * El check de «Hice mi rutina de hoy». `hecho` y `alCambiar` los maneja quien lo usa: acá no hay estado propio de
 * la marca, así la pantalla real puede esperar a la base (o abrir una lista) antes de que cambie.
 */
export function CheckDeRutina({ hecho, alCambiar }: { hecho: boolean; alCambiar: (v: boolean) => void }) {
  const [pulso, setPulso] = useState(0);
  const dur = useDuracion();
  const reloj = useRef<ReturnType<typeof setTimeout>>(undefined);
  const anterior = useRef(hecho);
  useEffect(() => () => clearTimeout(reloj.current), []);
  // La recompensa es sólo al pasar a marcado: desmarcar (se equivocó) no castiga ni festeja, y si la base
  // tarda o falla, no festeja algo que no quedó guardado.
  useEffect(() => {
    if (hecho && !anterior.current) {
      setPulso((n) => n + 1);
      clearTimeout(reloj.current);
      reloj.current = setTimeout(() => setPulso(0), dur(480));
    }
    anterior.current = hecho;
  }, [hecho]);

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={hecho}
      aria-labelledby="ix-rutina-t"
      aria-describedby="ix-rutina-d"
      onClick={() => alCambiar(!hecho)}
      className={cn(
        'flex min-h-16 w-full items-center gap-4 rounded-tarjeta border-2 px-4 py-2 text-left outline-offset-4 transition-colors focus-visible:outline-2 focus-visible:outline-club',
        hecho ? 'border-club bg-club text-white' : 'border-club/60 bg-club-cl text-tinta',
      )}
    >
      <span data-pulso={pulso ? 'si' : undefined} data-hecho={hecho ? 'si' : undefined} className={cn('ix-check relative grid size-12 shrink-0 place-items-center rounded-full border-2', hecho ? 'border-white' : 'border-club')}>
        <span className="relleno-check absolute inset-0 rounded-full bg-white" />
        <Check aria-hidden className="tilde-check relative size-7 text-club" strokeWidth={3} />
        <span aria-hidden className="ix-rayas">
          {[-50, 0, 50].map((g) => <i key={g} style={{ '--giro': `${g}deg` } as CSSProperties} />)}
        </span>
      </span>
      <span className="min-w-0">
        <span id="ix-rutina-t" className="block text-lg font-semibold">Hice mi rutina de hoy</span>
        <span id="ix-rutina-d" className={cn('block text-sm', hecho ? 'text-white/85' : 'text-gris')}>Tu profe ve cuántos, nunca quién</span>
      </span>
    </button>
  );
}

/** Lo que se le dice debajo de la semana: alcanza con una rutina por semana, y no se cuenta lo que no hizo. */
function mensajeDeSemanas({ racha, estaSemana }: SemanasSeguidas): string {
  if (estaSemana) return 'Esta semana ya cuenta. Con una rutina por semana alcanza.';
  return racha > 0 ? 'Con una rutina esta semana seguís sumando.' : 'Con una rutina por semana alcanza para arrancar tu racha.';
}

/**
 * Lunes a domingo: una píldora por día que se enciende en rojo si hubo al menos una práctica. `nuevo` es el índice del que acaba de llenarse.
 * La racha de la rutina cuenta semanas (`semanas`), no días: nadie practica todos los días y no está mal.
 */
export function Semana({ dias, nuevo, semanas }: { dias: DiaDeLaSemana[]; nuevo: number | null; semanas: SemanasSeguidas }) {
  const total = dias.filter((d) => d.hecho).length;
  const n = semanas.racha;
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-sm text-gris">
          <span className="cifra font-mono text-lg font-semibold text-tinta">{total}</span> de 7 días
        </p>
        {n > 0 && (
          <span
            aria-label={`Racha de rutina: ${n} ${n === 1 ? 'semana seguida' : 'semanas seguidas'}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-linea bg-sup-2 px-3 py-0.5 font-mono text-sm font-semibold tabular-nums"
          >
            <Dumbbell aria-hidden className="size-4" strokeWidth={2.2} />
            {n} {n === 1 ? 'semana' : 'semanas'}
          </span>
        )}
      </div>
      <ol className="grid grid-cols-7 gap-1.5" aria-label="Días de esta semana con rutina">
        {dias.map((dia, i) => (
          <li key={dia.fecha} className="flex flex-col items-center gap-1">
            <span
              data-hecho={dia.hecho ? 'si' : undefined}
              data-nuevo={nuevo === i ? 'si' : undefined}
              className={cn(
                'ix-bloque relative h-9 w-full overflow-hidden rounded-full',
                dia.futuro ? 'border border-dashed border-borde-control/50' : 'bg-sup-2',
                dia.esHoy && 'outline-2 outline-offset-2 outline-tinta/40',
              )}
            >
              <span className="relleno absolute inset-0 bg-club" />
            </span>
            <span className={cn('font-mono text-xs', dia.esHoy ? 'font-semibold text-tinta' : 'text-gris')}>{DIAS_DE_LA_SEMANA[i]}</span>
            <span className="sr-only">{dia.futuro ? 'todavía no llegó' : dia.hecho ? 'con rutina' : 'sin rutina'}</span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-sm text-gris">{mensajeDeSemanas(semanas)}</p>
    </div>
  );
}

function Sparkline({ valores }: { valores: number[] }) {
  const min = Math.min(...valores) - 3;
  const max = Math.max(...valores) + 3;
  const x = (i: number) => 4 + (i * 112) / (valores.length - 1);
  const y = (v: number) => 32 - ((v - min) / (max - min)) * 28;
  const d = valores.map((v, i) => `${i ? 'L' : 'M'}${x(i)} ${y(v)}`).join('');
  return (
    <svg aria-hidden viewBox="0 0 120 36" className="h-9 w-30">
      <defs>
        <clipPath id="ix-destapa">
          <rect className="ix-destapa" x="0" y="0" width="120" height="36" />
        </clipPath>
      </defs>
      <g clipPath="url(#ix-destapa)">
        <path d={d} fill="none" stroke="var(--sobre-negro)" strokeOpacity=".55" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
        {valores.map((v, i) => (
          <circle key={i} cx={x(i)} cy={y(v)} r={i === valores.length - 1 ? 3.5 : 2} fill={i === valores.length - 1 ? 'var(--lima)' : 'var(--sobre-negro)'} />
        ))}
      </g>
    </svg>
  );
}

function RachaDeTiro({ valores }: { valores: number[] }) {
  const racha = sesionesEnAlza(valores);
  const ultimo = valores[valores.length - 1];
  const base = valores[valores.length - 1 - racha];
  return (
    <div className="flex min-h-40 flex-col justify-between gap-3 rounded-tarjeta border border-sobre-negro/15 bg-negro p-4 text-sobre-negro">
      {racha >= ALZA_MINIMA ? (
        <div key="si" className="ix-reconoce flex flex-col gap-3">
          <p className="flex items-center gap-2 font-titulo text-sm font-semibold tracking-[.16em] text-lima uppercase">
            <TrendingUp aria-hidden className="size-4" strokeWidth={2.4} /> Mano caliente
          </p>
          <div className="flex items-end justify-between gap-3">
            <p className="font-titulo text-3xl leading-none font-bold uppercase">{racha} sesiones en alza</p>
            <Fueguito racha={racha} />
          </div>
          <div className="flex items-end justify-between gap-3">
            <Sparkline valores={valores} />
            <p className="text-right text-sm text-sobre-negro/70">
              <span className="cifra block font-mono text-2xl font-semibold text-sobre-negro">{ultimo} %</span>
              <span className="text-lima">+{ultimo - base} pts</span> desde {base} %
            </p>
          </div>
        </div>
      ) : (
        <div key="no" className="ix-aparece flex flex-col gap-2">
          <p className="font-titulo text-sm font-semibold tracking-[.16em] text-sobre-negro/60 uppercase">Tu tiro</p>
          <p className="text-sm text-sobre-negro/70">
            <span className="cifra font-mono text-2xl font-semibold text-sobre-negro">{ultimo} %</span> en la última sesión. Con {ALZA_MINIMA} mejoras seguidas aparece la racha.
          </p>
        </div>
      )}
    </div>
  );
}

/** La barra gruesa de «viniste a X de Y» y, si hay, el badge de la mejor racha. Decorado: el dato también va en texto. */
function BarraYMejorRacha({ vino, tomadas, mejor }: { vino: number; tomadas: number; mejor: number }) {
  if (tomadas === 0) return null;
  return (
    <div className="flex items-center gap-3">
      <div aria-hidden className="h-3 min-w-0 flex-1 overflow-hidden rounded-full bg-sup-2">
        <div className="h-full rounded-full bg-club" style={{ width: `${Math.round((vino / tomadas) * 100)}%` }} />
      </div>
      {mejor > 0 && (
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-club-cl px-3 py-1 font-mono text-xs font-semibold text-club-texto">
          <Trophy aria-hidden className="size-3.5" strokeWidth={2.4} />
          Mejor racha: {mejor}
        </span>
      )}
    </div>
  );
}

/**
 * Asistencia en positivo: cada entrenamiento al que vino suma en lima (no sólo los de la racha) y una falta es un
 * hueco, no una marca gris. Con la racha cortada se le dice cuánto le falta para su mejor racha, no lo que perdió.
 * `racha` y `mejor` llegan de afuera cuando hay faltas cubiertas por un protector (vistaDeAsistencia): esas siguen
 * siendo un hueco en la tira, pero no cortan.
 */
export function AsistenciaContinuada({
  presencias,
  racha: rachaDada,
  mejor: mejorDada,
}: {
  presencias: (boolean | null)[];
  racha?: number;
  mejor?: number;
}) {
  const racha = rachaDada ?? asistenciaSeguida(presencias);
  const mejor = mejorDada ?? mejorRacha(presencias);
  const vino = presencias.filter((p) => p === true).length;
  const tomadas = presencias.filter((p) => p != null).length;
  // Para pintar la tira: los últimos `racha` presentes (saltando los días sin tomar) son la racha.
  let quedan = racha;
  const enRacha = [...presencias].reverse().map((p) => (p === true && quedan-- > 0)).reverse();
  const faltan = mejor - racha;
  return (
    <div className="flex min-h-40 flex-col justify-between gap-3 rounded-tarjeta border border-linea bg-sup p-4 text-tinta shadow-sm">
      {racha >= RACHA_EN_FUEGO ? (
        // El fuego es el protagonista: sólo se prende con entrenamientos seguidos sin faltar, que es lo que se le pide al plantel.
        <div key="si" className="ix-reconoce flex items-center gap-4">
          <Fueguito racha={racha} className="h-20 w-16" />
          <div className="flex min-w-0 flex-col gap-1.5">
            <p className="flex items-center gap-2 font-titulo text-sm font-semibold tracking-[.16em] text-club-texto uppercase">
              <CalendarCheck aria-hidden className="size-4" strokeWidth={2.4} /> Racha de entrenamientos
            </p>
            <p className="font-titulo text-3xl leading-none font-bold uppercase">{racha} entrenamientos seguidos</p>
            <p className="text-sm text-gris">{racha >= mejor ? 'Es tu mejor racha. Seguí así.' : `Tu mejor fue de ${mejor}: vas por buen camino.`}</p>
            <p className="text-sm text-gris">
              Viniste a {vino} de {tomadas}
            </p>
          </div>
        </div>
      ) : (
        <div key="no" className="ix-aparece flex flex-col gap-2">
          <p className="flex items-center gap-2 font-titulo text-sm font-semibold tracking-[.16em] text-club-texto uppercase">
            <CalendarCheck aria-hidden className="size-4" strokeWidth={2.4} /> Tu asistencia
          </p>
          {tomadas === 0 ? (
            <p className="text-sm text-gris">Todavía no hay asistencia tomada. Cuando tu profe la tome, la ves acá.</p>
          ) : (
            <>
              <p className="font-titulo text-3xl leading-none font-bold uppercase">
                Viniste a {vino} de {tomadas}
              </p>
              <p className="text-sm text-gris">
                {racha === 0
                  ? 'El próximo entrenamiento arranca una racha nueva.'
                  : faltan > 0
                    ? `Llevás ${racha} ${racha === 1 ? "seguido" : "seguidos"}: ${faltan === 1 ? 'uno más' : `${faltan} más`} y igualás tu mejor racha (${mejor}).`
                    : `Llevás ${racha} seguidos: es tu mejor racha.`}
              </p>
            </>
          )}
        </div>
      )}
      <BarraYMejorRacha vino={vino} tomadas={tomadas} mejor={mejor} />
      <ol aria-label="Últimos entrenamientos" className="flex items-center gap-1">
        {presencias.map((p, i) => (
          <li
            key={i}
            className={cn(
              'h-3 flex-1 rounded-[2px]',
              p == null ? 'border border-dashed border-borde-control/50' : p ? (enRacha[i] ? 'bg-club' : 'bg-club/55') : 'border border-club/40',
            )}
          >
            <span className="sr-only">{p == null ? 'sin tomar' : p ? 'vino' : 'faltó'}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * La vista de un mes o de un año: una grilla con un cuadrado por entrenamiento (lima si vino, hueco si faltó,
 * punteado si no se tomó) y el resumen del período. Misma tarjeta que la tira de los últimos entrenamientos.
 */
export function AsistenciaDelPeriodo({ presencias, vino, tomadas, mejor }: { presencias: (boolean | null)[]; vino: number; tomadas: number; mejor: number }) {
  return (
    <div className="ix-aparece flex min-h-40 flex-col justify-between gap-3 rounded-tarjeta border border-linea bg-sup p-4 text-tinta shadow-sm">
      <div className="flex flex-col gap-2">
        <p className="flex items-center gap-2 font-titulo text-sm font-semibold tracking-[.16em] text-club-texto uppercase">
          <CalendarCheck aria-hidden className="size-4" strokeWidth={2.4} /> Tu asistencia
        </p>
        {presencias.length === 0 || tomadas === 0 ? (
          <p className="text-sm text-gris">No hay asistencia tomada en este período.</p>
        ) : (
          <>
            <p className="font-titulo text-3xl leading-none font-bold uppercase">
              Viniste a {vino} de {tomadas}
            </p>
            {mejor > 0 && <p className="w-fit rounded-full bg-club-cl px-3 py-1 font-mono text-xs font-semibold text-club-texto">Mejor racha del período: {mejor}</p>}
            <BarraYMejorRacha vino={vino} tomadas={tomadas} mejor={0} />
          </>
        )}
      </div>
      {presencias.length > 0 && (
        <ol aria-label="Entrenamientos del período" className="flex flex-wrap items-center gap-1">
          {presencias.map((p, i) => (
            <li
              key={i}
              className={cn('size-4 rounded-[2px]', p == null ? 'border border-dashed border-borde-control/50' : p ? 'bg-club' : 'border border-club/40')}
            >
              <span className="sr-only">{p == null ? 'sin tomar' : p ? 'vino' : 'faltó'}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function SeccionConstancia() {
  const [hechos, setHechos] = useState(SEMANA_INICIAL);
  const [nuevo, setNuevo] = useState<number | null>(null);
  const [tiro, setTiro] = useState<'alza' | 'cortada'>('alza');
  const [asistencia, setAsistencia] = useState<'seguida' | 'cortada'>('seguida');

  return (
    <Panel titulo="4 · Vista del jugador: constancia y rachas">
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-5 self-start rounded-tarjeta border border-sobre-negro/15 bg-negro p-4 text-sobre-negro">
          <div className="flex items-baseline justify-between">
            <p className="font-titulo text-2xl leading-none font-bold tracking-wide uppercase">Tu semana</p>
            <p className="font-mono text-xs tracking-wide text-sobre-negro/60 uppercase">hoy · viernes</p>
          </div>
          <CheckDeRutina
            hecho={hechos[HOY]}
            alCambiar={(v) => {
              setNuevo(v ? HOY : null);
              setHechos((h) => h.map((x, i) => (i === HOY ? v : x)));
            }}
          />
          <Semana dias={diasDelLaboratorio(hechos)} nuevo={nuevo} semanas={{ racha: 3, estaSemana: hechos.some(Boolean) }} />
        </div>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <Opciones etiqueta="Datos del tiro" valor={tiro} alCambiar={setTiro} opciones={[{ id: 'alza', nombre: 'Tiro: en alza' }, { id: 'cortada', nombre: 'Tiro: se cortó' }]} />
            <RachaDeTiro valores={TIROS[tiro]} />
          </div>
          <div className="flex flex-col gap-1">
            <Opciones etiqueta="Datos de asistencia" valor={asistencia} alCambiar={setAsistencia} opciones={[{ id: 'seguida', nombre: 'Asistencia: seguida' }, { id: 'cortada', nombre: 'Asistencia: se cortó' }]} />
            <AsistenciaContinuada presencias={PRESENCIAS[asistencia]} />
          </div>
        </div>
      </div>
      <p className="mt-3 text-xs text-gris">Datos inventados. Un porcentaje sin medir corta la racha (no se inventa una mejora); un día sin asistencia tomada no la corta.</p>
    </Panel>
  );
}
