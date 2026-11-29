import { vistaDeAsistencia } from '@datos/constancia.js';
import { fechaLocal } from '@datos/escalones.js';
import { nombreDeReconocimiento } from '@datos/reconocimientos.js';
import { Aviso } from '../../components/ui/aviso';
import { Consulta } from '../../components/ui/consulta';
import { Cargando } from '../../components/ui/estados';
import { useMiAsistencia, useMiCarta, useMiFicha, useMisReconocimientos, type StatsDeCarta } from '../../datos/consultasJugador';
import type { DiaDeAsistenciaPropia, ReconocimientoPropio } from '../../datos/repositorio';
import { BannerDeRacha } from '../../vitrina/BannerDeRacha';
import { CartaDeJugador } from '../../vitrina/CartaDeJugador';
import { ATRIBUTOS, NOMBRE_DE_ATRIBUTO, type Atributo } from '../../vitrina/ovr';

const TITULO_DE_BLOQUE = 'font-titulo text-2xl leading-none font-semibold';

/**
 * Cómo sube cada stat, en palabras de un chico. Es el resumen de las reglas de `src/data/carta.js`: si cambia
 * una regla, cambia este texto (el número de semanas y de días tomados es el mismo).
 */
const COMO_SUBE: Record<Atributo, string> = {
  CON: 'Sube cuando venís a los entrenamientos. Cuenta tus últimos 10 con asistencia tomada; con menos de 4 todavía no se sabe.',
  TEC: 'Sube cuando practicás tu rutina. Cuentan las últimas 4 semanas, según las veces por semana que te pidió tu profe.',
  TIR: 'Sale de tus últimas sesiones de tiro, las que mide tu profe.',
  TAC: 'Sube cuando repasás tus jugadas y cumplís las misiones del partido. Cuentan las últimas 8 semanas.',
  FIS: 'Te comparás con vos mismo: sube cuando mejorás en salto, sprint y Yo-Yo respecto de tu primera medición.',
  ACT: 'Sube con los reconocimientos de tu profe, tus misiones logradas y las semanas que practicaste tu rutina. Cuentan las últimas 8 semanas.',
};

/**
 * La Vitrina del jugador: su carta con las stats reales, la racha y lo que su profe le reconoció. Es personal:
 * no hay rankings ni cartas de compañeros ni forma de compartir. Cada fuente falla sola: si una no carga, su
 * stat queda en «—» y se avisa, pero el resto de la pantalla se ve. Lo que ve lo decide la base (mi_asistencia,
 * mis_reconocimientos…); acá sólo se muestra. Las stats las calcula `src/data/carta.js`.
 */
export function JugadorVitrina() {
  const { stats, cargando, fallaron } = useMiCarta();
  const ficha = useMiFicha().data;

  return (
    <>
      <header>
        <h1 className="font-titulo text-4xl leading-none font-semibold">Tu carta</h1>
        <p className="mt-2 max-w-prose text-sm text-gris">Es sólo tuya. Cada stat sale de lo que hacés en los entrenamientos.</p>
      </header>

      <div className="mt-5 flex flex-col gap-6">
        <section aria-label="Tu carta">
          {cargando ? (
            <Cargando filas={4} />
          ) : (
            <div className="flex flex-col gap-3">
              <div className="mx-auto w-full max-w-[19rem]">
                <CartaDeJugador
                  jugador={{
                    nombre: ficha?.nombre ?? 'Jugador',
                    // La base no guarda posición ni arquetipo: no se inventan. Va la categoría y el club.
                    posicion: ficha?.planteles[0]?.categoria ?? 'Jugador',
                    arquetipo: ficha?.clubNombre ?? '',
                    atributos: stats,
                  }}
                />
              </div>
              {fallaron.length > 0 && (
                <Aviso tono="info" titulo="No se pudieron leer todos tus datos">
                  Alguna stat puede figurar «—» hasta que vuelva la conexión. Volvé a abrir la pantalla en un rato.
                </Aviso>
              )}
            </div>
          )}
        </section>

        <Racha />
        <DelProfe />
        <ComoSube stats={stats} />
      </div>
    </>
  );
}

/** La racha sale de la asistencia entera, con la regla de siempre (un día sin tomar no corta, una falta sí). */
function Racha() {
  const asistencia = useMiAsistencia();
  const hoy = fechaLocal() as string;
  return (
    <Consulta consulta={asistencia} errorGenerico="No se pudo cargar tu racha" filas={1}>
      {(dias: DiaDeAsistenciaPropia[] | null) =>
        !dias || dias.length === 0 ? (
          <p className="text-sm text-gris">Cuando tu profe tome asistencia, empieza a contar tu racha.</p>
        ) : (
          // Sin escudo en esta fase: el escudo llega con la tienda.
          <BannerDeRacha seguidos={vistaDeAsistencia(dias, 'ultimos', hoy).racha as number} escudo={false} />
        )
      }
    </Consulta>
  );
}

const fechaCorta = (fecha: string) => new Date(`${fecha}T12:00:00Z`).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Lo que el profe le reconoció: fecha, tipo y mensaje. Nunca quién lo escribió (la base ni siquiera lo devuelve). */
function DelProfe() {
  const reconocimientos = useMisReconocimientos();
  return (
    <section aria-labelledby="vitrina-del-profe" className="flex flex-col gap-3">
      <h2 id="vitrina-del-profe" className={TITULO_DE_BLOQUE}>Del profe</h2>
      <Consulta consulta={reconocimientos} errorGenerico="No se pudieron cargar tus reconocimientos" filas={2}>
        {(lista: ReconocimientoPropio[] | null) => {
          const ordenados = [...(lista ?? [])].sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0));
          if (ordenados.length === 0) {
            return <p className="text-sm text-gris">Cuando tu profe te reconozca algo en un entrenamiento, lo ves acá.</p>;
          }
          return (
            <ul className="flex flex-col gap-2">
              {ordenados.map((r, i) => (
                <li key={`${r.fecha}-${r.tipo}-${i}`} className="rounded-tarjeta border border-linea bg-sup px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-semibold">{nombreDeReconocimiento(r.tipo) ?? 'Reconocimiento'}</span>
                    <time dateTime={r.fecha} className="font-mono text-xs tracking-wide text-gris uppercase">{fechaCorta(r.fecha)}</time>
                  </div>
                  {r.mensaje && <p className="mt-1 text-sm break-words">{r.mensaje}</p>}
                </li>
              ))}
            </ul>
          );
        }}
      </Consulta>
    </section>
  );
}

function ComoSube({ stats }: { stats: StatsDeCarta }) {
  return (
    <section aria-labelledby="vitrina-como-sube" className="flex flex-col gap-3">
      <h2 id="vitrina-como-sube" className={TITULO_DE_BLOQUE}>Cómo sube cada stat</h2>
      <ul className="flex flex-col gap-2">
        {ATRIBUTOS.map((a) => (
          <li key={a} className="rounded-tarjeta border border-linea bg-sup px-4 py-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-semibold">{NOMBRE_DE_ATRIBUTO[a]}</span>
              <span className="font-mono text-sm font-semibold tabular-nums">
                {stats[a] ?? (
                  <>
                    <span aria-hidden>—</span>
                    <span className="sr-only">sin medir</span>
                  </>
                )}
              </span>
            </div>
            <p className="mt-1 text-sm text-gris">{COMO_SUBE[a]}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
