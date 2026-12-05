import { CalendarCheck, ChevronRight } from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { asistenciaSeguida, presenciaDeRacha, rachaSemanal, recursosPracticables, semanaDePracticas, vecesEnLaSemana, vistaDeAsistencia } from '@datos/constancia.js';
import { fechaLocal } from '@datos/escalones.js';
import { proximaSesion } from '@datos/planDelJugador.js';
import { Consulta } from '../../components/ui/consulta';
import { mensajeDeGuardado } from '../../datos/errores';
import { useMarcarPractica, useMiAsistencia, useMiCarta, useMisPracticas, useMisRecursos, useMiPlan } from '../../datos/consultasJugador';
import type { MiPlan, PracticaMarcada, RecursoDelJugador } from '../../datos/repositorio';
import { AsistenciaContinuada, AsistenciaDelPeriodo, CheckDeRutina, Semana, type SemanasSeguidas } from '../../interacciones/Constancia';
import { cn } from '../../lib/cn';
import { NOMBRE_DE_RAREZA, proximoEscalon } from '../../vitrina/rareza';
import { reflectoresDeEscalon } from '../../vitrina/reflectores';
import { FilaDeSesion, sesionesDelJugador, type SesionDelJugador } from './JugadorFisico';
import { useRutaJugador } from './prefijo';

// La ruleta trae la rueda animada y el confetti: se baja aparte, para que la entrada de la app no crezca (pesoMudanzaReact).
const RuletaDeLaSemana = lazy(async () => ({ default: (await import('./RuletaDeLaSemana')).RuletaDeLaSemana }));

/**
 * Inicio del jugador: lo que sigue (la sesión de físico de hoy o la próxima), «Tu semana» (el check de la rutina
 * y la constancia), la ruleta de la semana y «Tu asistencia». Cada bloque pide lo suyo y falla solo: si uno no carga, los otros se ven.
 * Lo que el jugador marca o ve lo decide la base (marcar_practica, mi_asistencia); acá sólo se muestra.
 */
export function JugadorInicio() {
  return (
    <>
      <h1 className="font-titulo text-4xl leading-none font-bold tracking-wide uppercase">Inicio</h1>
      {/* Compu: dos columnas INDEPENDIENTES (lo que sigue y semana a la izquierda; carta y asistencia a la derecha) para que
          el ancho no quede vacío. No es una grilla de filas: ahí una tarjeta corta (el estado vacío de «lo que sigue») deja
          un hueco y corre a las de abajo. En el celular todo es una sola columna, en este orden. */}
      <div className="mt-4 grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-6">
          <LoQueSigue />
          <TuSemana />
          <Suspense fallback={null}>
            <RuletaDeLaSemana />
          </Suspense>
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <TuCarta />
          <TuAsistencia />
        </div>
      </div>
    </>
  );
}

function LoQueSigue() {
  const plan = useMiPlan();
  return (
    <section aria-label="Lo que sigue">
      <Consulta consulta={plan} errorGenerico="No se pudo cargar tu plan" filas={1}>
        {(p) => <Proxima plan={p} />}
      </Consulta>
    </section>
  );
}

function Proxima({ plan }: { plan: MiPlan }) {
  const sesiones = useMemo(() => sesionesDelJugador(plan), [plan]);
  const hoy = fechaLocal() as string;
  const proxima = proximaSesion(sesiones, hoy) as SesionDelJugador | null;
  if (!proxima) {
    // El mismo rótulo y la misma caja que cuando hay sesión: el bloque ocupa su lugar y no parece un texto suelto.
    return (
      <>
        <h2 className="mb-2 font-mono text-xs tracking-wide text-gris uppercase">Próxima sesión</h2>
        <div className="flex min-h-20 items-center gap-3 rounded-tarjeta border border-dashed border-borde-control/60 px-4 py-3">
          <CalendarCheck aria-hidden className="size-5 shrink-0 text-gris" strokeWidth={1.8} />
          <p className="text-sm text-gris">Cuando tu profe cargue la próxima sesión de físico, aparece acá.</p>
        </div>
      </>
    );
  }
  return (
    <>
      <h2 className="mb-2 font-mono text-xs tracking-wide text-gris uppercase">{proxima.fecha === hoy ? 'Hoy' : 'Próxima sesión'}</h2>
      <FilaDeSesion sesion={proxima} hoy={hoy} conCategoria={plan.planes.length > 1} destacada />
    </>
  );
}

/** El escudo chico de la tarjeta: el contorno y el OVR en el color del tier (el mismo que alumbra la carta). */
function MiniEscudo({ ovr, color, cargando }: { ovr: number | null; color: string; cargando: boolean }) {
  return (
    <span className="relative grid size-14 shrink-0 place-items-center lg:size-20">
      <svg aria-hidden viewBox="0 0 48 56" className="absolute inset-0 size-full">
        <path d="M24 2 44 9v19c0 13-8.5 22-20 26C12.5 50 4 41 4 28V9z" fill={color} fillOpacity=".16" stroke={color} strokeWidth="3" strokeLinejoin="round" />
      </svg>
      <span className="relative font-mono text-xl leading-none font-semibold tabular-nums lg:text-3xl">
        {cargando ? <span aria-hidden>…</span> : (ovr ?? <span aria-hidden>—</span>)}
      </span>
    </span>
  );
}

/**
 * La puerta a «Tu Carrera» (la Vitrina): el OVR en un escudo del color del tier, la calidad y cuánto falta para el próximo escalón.
 * La carta la calcula la base (useMiCarta); si no se puede leer, dice «Sin medir» y no un número inventado.
 */
function TuCarta() {
  const ruta = useRutaJugador();
  const { data, isPending: cargando } = useMiCarta();
  const ovr = data?.actual.ovr ?? null;
  const rareza = data ? NOMBRE_DE_RAREZA[data.actual.calidad] : null;
  const proximo = ovr === null ? null : (proximoEscalon(ovr) as { faltan: number; nombre: string } | null);
  const color = data ? reflectoresDeEscalon(data.actual.calidad, data.actual.division).color : 'var(--gris)';
  return (
    <Link
      to={ruta('/jugador/carrera')}
      className="flex min-h-20 items-center gap-4 rounded-tarjeta border border-linea bg-sup px-4 py-3 shadow-sm outline-offset-2 lg:min-h-28 lg:gap-5 lg:px-5 focus-visible:outline-2 focus-visible:outline-tinta [@media(hover:hover)]:hover:border-club"
    >
      <MiniEscudo ovr={ovr} color={color} cargando={cargando} />
      <span className="min-w-0 flex-1">
        <span className="block font-titulo text-2xl leading-none font-semibold lg:text-3xl">Tu Carrera</span>
        <span className="block text-sm font-semibold">{cargando ? 'Cargando…' : (rareza ?? 'Sin medir')}</span>
        {proximo && <span className="block text-sm text-gris">{`Faltan ${proximo.faltan} OVR para ${proximo.nombre}`}</span>}
      </span>
      <ChevronRight aria-hidden className="size-6 shrink-0 text-club-texto" />
    </Link>
  );
}

function TuSemana() {
  const recursos = useMisRecursos();
  const practicas = useMisPracticas();
  const hoy = fechaLocal() as string;
  // El día de la semana de hoy, en palabras. La fecha es 'AAAA-MM-DD' argentina: se lee en UTC para que no se corra.
  const dia = new Date(`${hoy}T12:00:00Z`).toLocaleDateString('es-AR', { weekday: 'long', timeZone: 'UTC' });
  return (
    <section aria-labelledby="inicio-semana" className="flex flex-col gap-5 rounded-tarjeta border border-linea bg-sup p-4 shadow-sm">
      <div className="flex min-w-0 items-baseline justify-between gap-2">
        <h2 id="inicio-semana" className="font-titulo text-2xl leading-none font-bold tracking-wide uppercase">Tu semana</h2>
        <p className="min-w-0 truncate font-mono text-xs tracking-wide text-gris uppercase">hoy · {dia}</p>
      </div>
      <Consulta consulta={recursos} errorGenerico="No se pudieron cargar tus recursos" filas={2}>
        {(lista) => (
          <Consulta consulta={practicas} errorGenerico="No se pudo cargar tu semana" filas={2}>
            {(marcas) => <Rutina recursos={lista} marcas={marcas ?? []} hoy={hoy} />}
          </Consulta>
        )}
      </Consulta>
    </section>
  );
}

function Rutina({ recursos, marcas, hoy }: { recursos: RecursoDelJugador[]; marcas: PracticaMarcada[]; hoy: string }) {
  const marcar = useMarcarPractica();
  const [abierta, setAbierta] = useState(false);
  const [nuevo, setNuevo] = useState<number | null>(null);

  const practicables = recursosPracticables(recursos) as RecursoDelJugador[];
  const dias = semanaDePracticas(marcas, hoy);
  const indiceDeHoy = dias.findIndex((d) => d.esHoy);
  const deHoy = new Set(marcas.filter((m) => m.fecha === hoy).map((m) => m.recursoId));
  const hechoHoy = deHoy.size > 0;

  // Una marca a la vez: dos toques seguidos no se pisan, y el segundo ya ve lo que devolvió la base.
  const practicar = (recursoId: string, hecho: boolean) => {
    if (marcar.isPending) return;
    marcar.mutate({ recursoId, hecho }, { onSuccess: () => setNuevo(hecho ? indiceDeHoy : null) });
  };
  const alCheck = () => {
    // Con un solo recurso no hay nada que elegir: marca directo. Con varios, abre la lista.
    if (practicables.length === 1) practicar(practicables[0].id, !deHoy.has(practicables[0].id));
    else setAbierta((a) => !a);
  };

  return (
    <>
      {practicables.length > 0 ? (
        <>
          <CheckDeRutina hecho={hechoHoy} alCambiar={alCheck} />
          {practicables.length > 1 && abierta && (
            <div role="group" aria-label="¿Qué practicaste?" className="flex flex-col gap-2">
              <p className="text-sm text-gris">Elegí cuál practicaste hoy. Podés marcar más de uno.</p>
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {practicables.map((r) => {
                  const hecho = deHoy.has(r.id);
                  return (
                    <li key={r.id}>
                      <button
                        type="button"
                        aria-pressed={hecho}
                        onClick={() => practicar(r.id, !hecho)}
                        className={cn(
                          'flex min-h-11 w-full flex-col items-start justify-center rounded-campo border px-3 py-2 text-left outline-offset-2 focus-visible:outline-2 focus-visible:outline-club',
                          hecho ? 'border-club bg-club text-white' : 'border-borde-control/50',
                        )}
                      >
                        <span className="font-semibold break-words">{r.titulo}</span>
                        {r.frecuenciaSemanal != null && (
                          <span className={cn('text-sm', hecho ? 'text-white/90' : 'text-gris')}>
                            {vecesEnLaSemana(marcas, r.id, hoy) as number} de {r.frecuenciaSemanal} esta semana
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-gris">El check de tu rutina llega cuando tu profe te mande uno.</p>
      )}
      {marcar.isError && (
        <p role="alert" className="text-sm font-semibold">
          {mensajeDeGuardado(marcar.error, 'No pudimos guardar tu práctica.')}
        </p>
      )}
      <Semana dias={dias} nuevo={nuevo} semanas={rachaSemanal(marcas, hoy) as SemanasSeguidas} />
    </>
  );
}

type Vista = 'ultimos' | 'mes' | 'anio';
const PERIODOS: { id: Vista; nombre: string }[] = [{ id: 'ultimos', nombre: 'Últimos 10' }, { id: 'mes', nombre: 'Mes' }, { id: 'anio', nombre: 'Año' }];

function TuAsistencia() {
  const asistencia = useMiAsistencia();
  const [vista, setVista] = useState<Vista>('ultimos');
  const hoy = fechaLocal() as string;
  return (
    <section aria-labelledby="inicio-asistencia" className="flex flex-col gap-1">
      {/* El rótulo visible lo trae la propia tarjeta; este título es para quien navega por encabezados. */}
      <h2 id="inicio-asistencia" className="sr-only">Tu asistencia</h2>
      <Consulta consulta={asistencia} errorGenerico="No se pudo cargar tu asistencia" filas={2}>
        {(dias) =>
          !dias || dias.length === 0 ? (
            <p className="text-sm text-gris">Todavía no hay entrenamientos con asistencia tomada. Cuando tu profe la tome, la ves acá.</p>
          ) : (
            <>
              <div role="group" aria-label="Período de la asistencia" className="mb-2 grid grid-cols-3 gap-1 rounded-full bg-sup-2 p-1">
                {PERIODOS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    aria-pressed={o.id === vista}
                    onClick={() => setVista(o.id)}
                    className={cn(
                      'min-h-10 rounded-full px-2 text-sm font-semibold outline-offset-2 focus-visible:outline-2 focus-visible:outline-tinta',
                      o.id === vista ? 'bg-club text-white' : 'text-gris [@media(hover:hover)]:hover:text-tinta',
                    )}
                  >
                    {o.nombre}
                  </button>
                ))}
              </div>
              <Periodo dias={dias} vista={vista} hoy={hoy} />
            </>
          )
        }
      </Consulta>
    </section>
  );
}

function Periodo({ dias, vista, hoy }: { dias: { fecha: string; vino: boolean | null; cubierto?: boolean }[]; vista: Vista; hoy: string }) {
  const v = vistaDeAsistencia(dias, vista, hoy);
  const presencias = v.dias.map((d: { vino: boolean | null }) => d.vino);
  // key: al cambiar de vista la tarjeta entra de nuevo, como al cambiar de dato en el laboratorio.
  return vista === 'ultimos' ? (
    // La racha de la tira, con las faltas cubiertas por un protector sin cortar (en los mismos 10 de siempre).
    <AsistenciaContinuada key={vista} presencias={presencias} racha={asistenciaSeguida(v.dias.map(presenciaDeRacha))} mejor={v.mejorRacha} />
  ) : (
    <AsistenciaDelPeriodo key={vista} presencias={presencias} vino={v.vino} tomadas={v.tomadas} mejor={v.mejorRacha} />
  );
}
