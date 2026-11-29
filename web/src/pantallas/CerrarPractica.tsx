import { ChevronDown, ClipboardCheck, Users } from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useBlocker, useNavigate, useParams } from 'react-router';
import { usePlantelId } from '../plantel/activo';
import { hoyLocal } from '@datos/antropometria.js';
import { traducir } from '@datos/anonimizar.js';
import {
  asistenciaTomada,
  esFechaCerrable,
  filasDeCierre,
  mensajeConEtiqueta,
  partirConResaltado,
  prepararNota,
  presentesDelDia,
} from '@datos/cierrePractica.js';
import { LIMITE } from '@datos/limites.js';
import { NOMBRES_DE_RECONOCIMIENTO, TIPOS_DE_RECONOCIMIENTO } from '@datos/reconocimientos.js';
import { ordenarPorNombre } from '../asistencia/toma';
import { Aviso } from '../components/ui/aviso';
import { Boton, claseBoton } from '../components/ui/button';
import { Campo } from '../components/ui/campo';
import { Chip, ChipBoton } from '../components/ui/chip';
import { Consulta } from '../components/ui/consulta';
import { Vacio } from '../components/ui/estados';
import {
  useCerrarPractica,
  useCierreDelDia,
  useEntrenamientoDelDia,
  useJugadoresDeAsistencia,
  useMisClubes,
  useProponerReconocimientos,
} from '../datos/consultas';
import { mensajeDeGuardado } from '../datos/errores';
import type { JugadorDelPlantel } from '../datos/repositorio';
import { cn } from '../lib/cn';
import { Confirmar } from './Asistencia';
import { ConPlantel } from './ConPlantel';

const IDEAS = ['¿Alguien defendió con esfuerzo?', '¿Quién corrió más de lo normal?', '¿Quién ayudó a un compañero?'];
const CAMPO_DE_TEXTO =
  'w-full rounded-campo border border-borde-control bg-sup p-3 text-base outline-offset-2 placeholder:text-gris focus-visible:outline-2 focus-visible:outline-tinta';

// Lo que cuenta la pantalla cuando la función falla: el código viene en el mensaje del error (repos/ia.js).
const ERRORES_DE_LA_IA: [RegExp, string][] = [
  [/NOMBRE_EN_TEXTO/, 'En la nota todavía hay un nombre de un chico del plantel, así que no se mandó. Sacalo o escribilo de otra forma y tocá «Ver qué sale» de nuevo.'],
  [/TOPE_DIARIO/, 'Ya usaste las 20 notas con IA de hoy. Cargá los reconocimientos a mano.'],
  [/IA_NO_DISPONIBLE/, 'La IA no está disponible ahora. Tu nota sigue acá: podés reintentar o cargar a mano.'],
  [/TEXTO_LARGO/, `La nota es muy larga: el máximo es de ${LIMITE.notaRapida} caracteres.`],
  [/SIN_SESION/, 'Tu sesión se cerró. Volvé a entrar: lo que escribiste sigue en esta pantalla.'],
  [/SIN_PERMISO/, 'No tenés permiso para usar la nota rápida en esta categoría.'],
];

const ERRORES_DEL_CIERRE: [RegExp, string][] = [
  [/SIN_ASISTENCIA/, 'Ese día no tiene la asistencia tomada. Tomala y volvé a cerrar.'],
  [/FECHA_FUERA_DE_PLAZO/, 'Sólo se puede cerrar la práctica de hoy o de ayer.'],
  [/FECHA_FUTURA|FECHA_INVALIDA/, 'Esa fecha no es válida para cerrar la práctica.'],
  [/JUGADOR_FUERA_DEL_PLANTEL/, 'Alguno de los chicos ya no está en esta categoría. Sacalo de la lista y probá de nuevo.'],
  [/SIN_PERMISO/, 'No tenés permiso para cerrar la práctica de esta categoría.'],
];

const nombreDelTipo = (tipo: string): string => (NOMBRES_DE_RECONOCIMIENTO as Record<string, string>)[tipo] ?? tipo;

/** Una propuesta de la IA ya traducida al chico: el profe la marca o la desmarca y le edita el mensaje. */
interface Propuesta {
  jugadorId: string;
  tipo: string;
  mensaje: string;
  marcada: boolean;
}

/** Un reconocimiento cargado a mano. */
interface Manual {
  jugadorId: string;
  tipo: string;
  mensaje: string;
}

type Vista = ReturnType<typeof prepararNota>;

/**
 * «Cerrar la práctica» (/plantel/cerrar/:fecha): después de la asistencia, el profe cuenta a quién vio
 * destacado. Una nota escrita o dictada se anonimiza acá, se ve exactamente lo que sale y recién ahí
 * se manda a la IA, que propone reconocimientos; el profe confirma cada uno. La carga a mano está
 * siempre: la IA nunca es el único camino. Spec: docs/superpowers/specs/2026-11-29-vitrina-fase-2a-design.md.
 */
export function CerrarPractica() {
  const plantelId = usePlantelId();
  const { fecha = '' } = useParams();
  return (
    <ConPlantel
      plantelId={plantelId}
      volver={{ a: '/hoy', texto: 'Hoy' }}
      soloCuerpoTecnico="La coordinación ve la asistencia en conjunto: cerrar la práctica es del cuerpo técnico."
    >
      {(p) => <DiaACerrar {...p} fecha={fecha} />}
    </ConPlantel>
  );
}

function DiaACerrar({ clubId, plantelId, categoria, fecha }: { clubId: string; plantelId: string; categoria: string; fecha: string }) {
  const hoy = hoyLocal() as string;
  if (!esFechaCerrable(fecha, hoy)) {
    return (
      <Vacio icono={ClipboardCheck} titulo="Esa práctica no se puede cerrar" accion={<Link to="/hoy" className={claseBoton({ variante: 'contorno', tamano: 'chico' })}>Volver a Hoy</Link>}>
        Sólo se cierra la práctica de hoy o la de ayer.
      </Vacio>
    );
  }
  return <ConDatos clubId={clubId} plantelId={plantelId} categoria={categoria} fecha={fecha} esHoy={fecha === hoy} />;
}

function ConDatos({ clubId, plantelId, categoria, fecha, esHoy }: { clubId: string; plantelId: string; categoria: string; fecha: string; esHoy: boolean }) {
  const jugadores = useJugadoresDeAsistencia(clubId, plantelId);
  const dia = useEntrenamientoDelDia(plantelId, fecha);
  const cierre = useCierreDelDia(plantelId, fecha);
  const club = useMisClubes().data?.[0];
  // Una vez que se guardó, la pantalla no se re-evalúa mientras vuelve la lista de cierres: se está yendo.
  const [guardada, setGuardada] = useState(false);

  return (
    <Consulta consulta={jugadores} errorGenerico="No pudimos cargar el plantel">
      {(lista) => (
        <Consulta consulta={dia} errorGenerico="No pudimos cargar la asistencia de ese día">
          {(delDia) => (
            <Consulta consulta={cierre} errorGenerico="No pudimos revisar si la práctica ya se cerró">
              {(yaCerrada) => {
                if (yaCerrada && !guardada) {
                  return (
                    <Vacio icono={ClipboardCheck} titulo="Esta práctica ya está cerrada" accion={<Link to="/hoy" className={claseBoton({ variante: 'contorno', tamano: 'chico' })}>Volver a Hoy</Link>}>
                      Los puntos ya se acreditaron. No hace falta cerrarla de nuevo.
                    </Vacio>
                  );
                }
                if (!asistenciaTomada(delDia)) {
                  return (
                    <Vacio
                      icono={Users}
                      titulo="Falta la asistencia"
                      accion={<Link to={`/plantel/asistencia?fecha=${fecha}`} className={claseBoton({ variante: 'contorno', tamano: 'chico' })}>Tomar asistencia</Link>}
                    >
                      Para cerrar la práctica primero se toma la asistencia de ese día.
                    </Vacio>
                  );
                }
                return (
                  <Formulario
                    plantelId={plantelId}
                    categoria={categoria}
                    fecha={fecha}
                    esHoy={esHoy}
                    jugadores={ordenarPorNombre(lista)}
                    presentes={presentesDelDia(delDia)}
                    apodosDelClub={club?.apodos ?? []}
                    alGuardar={() => setGuardada(true)}
                  />
                );
              }}
            </Consulta>
          )}
        </Consulta>
      )}
    </Consulta>
  );
}

interface FormularioProps {
  plantelId: string;
  categoria: string;
  fecha: string;
  esHoy: boolean;
  jugadores: JugadorDelPlantel[];
  presentes: string[];
  apodosDelClub: string[];
  alGuardar: () => void;
}

function Formulario({ plantelId, categoria, fecha, esHoy, jugadores, presentes, apodosDelClub, alGuardar }: FormularioProps) {
  const navigate = useNavigate();
  const proponer = useProponerReconocimientos(plantelId);
  const cerrar = useCerrarPractica(plantelId, fecha);
  const [texto, setTexto] = useState('');
  const [vista, setVista] = useState<Vista | null>(null);
  const [propuestas, setPropuestas] = useState<Propuesta[] | null>(null);
  const [errorIa, setErrorIa] = useState<string | null>(null);
  const [errorCierre, setErrorCierre] = useState<string | null>(null);
  const [manuales, setManuales] = useState<Manual[]>([]);
  const [manualAbierta, setManualAbierta] = useState(false);
  const [confirmarSin, setConfirmarSin] = useState(false);

  const porId = new Map(jugadores.map((j) => [j.id, j]));
  const nombre = (id: string) => porId.get(id)?.nombreLimpio ?? 'Un jugador';
  const elegidas = (propuestas ?? []).filter((p) => p.marcada);
  const conEtiqueta = elegidas.some((p) => mensajeConEtiqueta(p.mensaje));
  const total = elegidas.length + manuales.length;

  // Salir con algo escrito o cargado, sin guardar, pregunta antes: se perdería.
  const pendiente = texto.trim() !== '' || (propuestas?.length ?? 0) > 0 || manuales.length > 0;
  const hayPendiente = useRef(false);
  const yaGuardado = useRef(false);
  useEffect(() => {
    hayPendiente.current = pendiente;
  }, [pendiente]);
  const bloqueo = useBlocker(({ currentLocation, nextLocation }) =>
    hayPendiente.current && !yaGuardado.current && currentLocation.pathname !== nextLocation.pathname,
  );

  const verQueSale = () => {
    if (texto.trim() === '') return;
    setErrorIa(null);
    setPropuestas(null);
    setVista(prepararNota(texto, jugadores, presentes, apodosDelClub));
  };

  const volverALaNota = () => {
    setErrorIa(null);
    setPropuestas(null);
    setVista(null);
  };

  const mandar = async () => {
    if (!vista || proponer.isPending || vista.etiquetas.length === 0) return;
    setErrorIa(null);
    try {
      // Sale exactamente lo que se vio en la vista previa, y las etiquetas de los presentes nombrados.
      const crudas = await proponer.mutateAsync({ texto: vista.texto, jugadores: vista.etiquetas });
      const traducidas = traducir(crudas, vista.mapa) as { jugadorId: string; tipo: string; mensaje: string }[];
      setPropuestas(traducidas.map((t) => ({ jugadorId: t.jugadorId, tipo: t.tipo, mensaje: t.mensaje, marcada: true })));
    } catch (e) {
      setErrorIa(mensajeDeGuardado(e, 'No pudimos armar las propuestas con la IA.', ERRORES_DE_LA_IA));
      // La carga a mano se abre sola, con la nota y la vista previa como estaban.
      setManualAbierta(true);
    }
  };

  const cambiarPropuesta = (i: number, cambios: Partial<Propuesta>) =>
    setPropuestas((ps) => (ps ?? []).map((p, j) => (j === i ? { ...p, ...cambios } : p)));

  const cerrarLaPractica = async (reconocimientos: ReturnType<typeof filasDeCierre>['filas']) => {
    if (cerrar.isPending) return;
    setErrorCierre(null);
    try {
      await cerrar.mutateAsync(reconocimientos);
    } catch (e) {
      setErrorCierre(mensajeDeGuardado(e, 'No se pudo cerrar la práctica.', ERRORES_DEL_CIERRE));
      return;
    }
    yaGuardado.current = true;
    alGuardar();
    navigate('/hoy', {
      state: {
        aviso: reconocimientos.length
          ? `Práctica cerrada con ${reconocimientos.length} ${reconocimientos.length === 1 ? 'reconocimiento' : 'reconocimientos'}`
          : 'Práctica cerrada',
      },
    });
  };

  const guardarYCerrar = () => {
    const armadas = filasDeCierre(elegidas, manuales);
    if (!armadas.ok) {
      setErrorCierre(armadas.errores.join(' '));
      return;
    }
    void cerrarLaPractica(armadas.filas);
  };

  const cerrarSinDestacar = () => {
    // Con una nota escrita que no se va a usar, antes se pregunta: es lo único que se pierde.
    if (pendiente) setConfirmarSin(true);
    else void cerrarLaPractica([]);
  };

  return (
    <div className="lg:max-w-3xl">
      <header className="pt-2">
        <p className="font-mono text-xs tracking-wide text-gris uppercase">Cerrar la práctica · {categoria}</p>
        <h1 className="font-titulo text-4xl leading-none font-semibold">¿Viste a alguien destacado {esHoy ? 'hoy' : 'ayer'}?</h1>
        <ul aria-label="Ideas para responder" className="mt-3 flex flex-wrap gap-2">
          {IDEAS.map((idea) => (
            <li key={idea}>
              <Chip className="min-h-8 px-3 text-sm">{idea}</Chip>
            </li>
          ))}
        </ul>
      </header>

      <section aria-label="Tu nota" className="mt-4">
        <label htmlFor="nota-rapida" className="mb-1 block text-sm font-semibold">Contá lo que viste</label>
        <textarea
          id="nota-rapida"
          value={texto}
          maxLength={LIMITE.notaRapida}
          onChange={(e) => {
            setTexto(e.target.value);
            // Lo que se ve tiene que ser lo que sale: si se toca la nota, la vista previa se vuelve a pedir.
            if (vista) volverALaNota();
          }}
          rows={5}
          aria-describedby="nota-ayuda"
          className={cn(CAMPO_DE_TEXTO, 'min-h-36 resize-y')}
          placeholder="Escribila con los nombres como los usás: se cambian antes de salir."
        />
        <p id="nota-ayuda" className="mt-1 flex flex-wrap justify-between gap-x-3 text-sm text-gris">
          <span>Escribila o dictala con el micrófono del teclado. A la IA no le llegan nombres: antes de mandar ves lo que sale.</span>
          <span className="font-mono">{texto.length}/{LIMITE.notaRapida}</span>
        </p>
        {!vista && (
          <div className="mt-3">
            <Boton variante="secundario" disabled={texto.trim() === ''} onClick={verQueSale}>Ver qué sale</Boton>
          </div>
        )}
      </section>

      {vista && (
        <VistaPrevia
          vista={vista}
          nombreDe={nombre}
          mandando={proponer.isPending}
          alMandar={() => void mandar()}
          alEditar={volverALaNota}
          yaPropuso={propuestas !== null}
        />
      )}

      {errorIa && <Aviso tono="error" titulo={errorIa} className="mt-4" />}

      {propuestas && (
        <section aria-label="Propuestas de la IA" className="mt-4">
          <h2 className="font-titulo text-2xl leading-none font-semibold">Lo que propone la IA</h2>
          {propuestas.length === 0 ? (
            <Aviso titulo="La IA no encontró a nadie para destacar en tu nota" className="mt-3">
              Podés cargar a mano abajo, o cerrar sin destacar a nadie.
            </Aviso>
          ) : (
            <>
              <p className="mt-1 text-sm text-gris">Revisalas: sólo se guardan las que dejes con tilde. Podés cambiar el mensaje.</p>
              <ul className="mt-3 flex flex-col gap-2">
                {propuestas.map((p, i) => (
                  <li key={`${p.jugadorId}|${p.tipo}`} className={cn('rounded-tarjeta border border-linea bg-sup p-3', !p.marcada && 'opacity-70')}>
                    <label className="flex min-h-11 items-center gap-3 font-semibold">
                      <input
                        type="checkbox"
                        checked={p.marcada}
                        onChange={(e) => cambiarPropuesta(i, { marcada: e.target.checked })}
                        className="size-5 shrink-0 accent-club"
                      />
                      <span className="min-w-0 flex-1">{nombre(p.jugadorId)}</span>
                      <Chip>{nombreDelTipo(p.tipo)}</Chip>
                    </label>
                    <Campo
                      className="mt-2"
                      etiqueta={`Mensaje para ${nombre(p.jugadorId)} (${nombreDelTipo(p.tipo)})`}
                      value={p.mensaje}
                      maxLength={LIMITE.mensajeReconocimiento}
                      disabled={!p.marcada}
                      onChange={(e) => cambiarPropuesta(i, { mensaje: e.target.value })}
                      ayuda={`${[...p.mensaje].length}/${LIMITE.mensajeReconocimiento}`}
                      error={p.marcada && mensajeConEtiqueta(p.mensaje) ? 'Este mensaje nombra a «Jugador N»: escribilo de nuevo sin eso, porque lo va a leer el chico.' : undefined}
                    />
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      <CargaManual
        jugadores={jugadores.filter((j) => presentes.includes(j.id))}
        manuales={manuales}
        alCambiar={setManuales}
        abierta={manualAbierta}
        alAbrir={setManualAbierta}
        nombreDe={nombre}
      />

      <div className="sticky bottom-0 z-10 -mx-4 mt-4 border-t border-linea bg-fondo px-4 py-3 sm:-mx-6 sm:px-6">
        {errorCierre && <Aviso tono="error" titulo={errorCierre} className="mb-3" />}
        {total > 0 ? (
          <Boton className="w-full" disabled={cerrar.isPending || conEtiqueta} onClick={guardarYCerrar}>
            {cerrar.isPending ? 'Guardando…' : 'Guardar y cerrar'}
          </Boton>
        ) : (
          <Boton variante="contorno" className="w-full" disabled={cerrar.isPending} onClick={cerrarSinDestacar}>
            {cerrar.isPending ? 'Guardando…' : 'Cerrar sin destacar a nadie'}
          </Boton>
        )}
      </div>

      <Confirmar
        abierta={confirmarSin}
        titulo="Cerrar sin destacar a nadie"
        texto="Tenés una nota o reconocimientos cargados que no se van a guardar. Si cerrás así, se pierden."
        verbo="Cerrar sin destacar"
        alConfirmar={() => {
          setConfirmarSin(false);
          void cerrarLaPractica([]);
        }}
        alCancelar={() => setConfirmarSin(false)}
      />
      <Confirmar
        abierta={bloqueo.state === 'blocked'}
        titulo="Salir sin cerrar"
        texto="Escribiste una nota o cargaste reconocimientos que todavía no se guardaron. Si salís, se pierden."
        verbo="Salir"
        alConfirmar={() => bloqueo.proceed?.()}
        alCancelar={() => bloqueo.reset?.()}
      />
    </div>
  );
}

interface VistaPreviaProps {
  vista: Vista;
  nombreDe: (id: string) => string;
  mandando: boolean;
  alMandar: () => void;
  alEditar: () => void;
  /** Ya volvieron las propuestas: «Mandar» deja de ser el paso que sigue. */
  yaPropuso: boolean;
}

/** Lo que sale, tal cual, con lo que no se reconoció resaltado y lo que se cambió avisado. */
function VistaPrevia({ vista, nombreDe, mandando, alMandar, alEditar, yaPropuso }: VistaPreviaProps) {
  const sinNadie = vista.etiquetas.length === 0;
  const hayAvisos = vista.sospechosas.length > 0 || vista.ambiguas.length > 0 || vista.ausentesNombrados.length > 0;
  return (
    <section aria-label="Lo que se manda a la IA" className="mt-4 rounded-tarjeta border border-linea bg-sup p-4 shadow-tarjeta">
      <h2 className="font-titulo text-lg leading-none font-semibold tracking-[.12em] text-gris uppercase">Esto es lo que sale</h2>
      <p data-testid="texto-que-sale" className="mt-3 break-words whitespace-pre-wrap">
        {partirConResaltado(vista.texto, vista.sospechosas).map((pedazo, i) =>
          pedazo.sospechosa ? (
            <mark key={i} className="rounded-chip bg-baja-fondo px-0.5 font-semibold text-baja underline decoration-dotted underline-offset-4">
              {pedazo.texto}
            </mark>
          ) : (
            <Fragment key={i}>{pedazo.texto}</Fragment>
          ),
        )}
      </p>

      {hayAvisos && (
        <Aviso titulo="Revisá antes de mandar" className="mt-3">
          <ul className="flex flex-col gap-1">
            {vista.sospechosas.map((w) => (
              <li key={`s-${w}`}>Revisá: «{w}» no lo reconocí. Si es el nombre o el apodo de un chico, sacalo o cambialo en la nota.</li>
            ))}
            {vista.ambiguas.map((w) => (
              <li key={`a-${w}`}>«{w}» puede ser de más de un chico: salió como «Jugador ?» y no se le va a poder dar un reconocimiento.</li>
            ))}
            {vista.ausentesNombrados.map((a) => (
              <li key={`x-${a.id}`}>{nombreDe(a.id)} estaba ausente: no sale su nombre y no se le propone nada.</li>
            ))}
          </ul>
        </Aviso>
      )}
      {sinNadie && (
        <Aviso titulo="No nombraste a nadie que haya venido" className="mt-3">
          Sin un chico presente no hay nada para proponer. Editá la nota, o cargá a mano.
        </Aviso>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <Boton variante="secundario" disabled={mandando || sinNadie} onClick={alMandar}>
          {mandando ? 'Pensando…' : yaPropuso ? 'Volver a mandar' : 'Mandar a la IA'}
        </Boton>
        <Boton variante="contorno" disabled={mandando} onClick={alEditar}>Editar la nota</Boton>
      </div>
    </section>
  );
}

interface CargaManualProps {
  jugadores: JugadorDelPlantel[];
  manuales: Manual[];
  alCambiar: (m: Manual[]) => void;
  abierta: boolean;
  alAbrir: (abierta: boolean) => void;
  nombreDe: (id: string) => string;
}

/** Siempre a mano: los chicos que vinieron, un tipo y, si querés, una línea para el chico. */
function CargaManual({ jugadores, manuales, alCambiar, abierta, alAbrir, nombreDe }: CargaManualProps) {
  const [jugadorId, setJugadorId] = useState<string | null>(null);
  const [tipo, setTipo] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState<string | null>(null);

  const sumar = () => {
    if (!jugadorId || !tipo) return;
    if (manuales.some((m) => m.jugadorId === jugadorId && m.tipo === tipo)) {
      setError(`${nombreDe(jugadorId)} ya tiene «${nombreDelTipo(tipo)}» cargado.`);
      return;
    }
    setError(null);
    alCambiar([...manuales, { jugadorId, tipo, mensaje: mensaje.trim() }]);
    setTipo(null);
    setMensaje('');
  };

  return (
    <section aria-label="Cargar a mano" className="mt-4">
      <Boton variante="contorno" tamano="chico" aria-expanded={abierta} aria-controls="carga-manual" onClick={() => alAbrir(!abierta)}>
        Cargar a mano
        <ChevronDown aria-hidden className={cn('size-4 transition-transform duration-[var(--dur-2)]', abierta && 'rotate-180')} />
      </Boton>
      {manuales.length > 0 && !abierta && (
        <p className="mt-2 text-sm text-gris">{manuales.length} {manuales.length === 1 ? 'reconocimiento cargado' : 'reconocimientos cargados'} a mano.</p>
      )}
      {abierta && (
        <div id="carga-manual" className="mt-3 flex flex-col gap-3 rounded-tarjeta border border-linea bg-sup p-4 shadow-tarjeta">
          {jugadores.length === 0 ? (
            <p className="text-sm text-gris">Ese día no hay chicos marcados como presentes.</p>
          ) : (
            <>
              <fieldset>
                <legend className="mb-1 text-sm font-semibold">¿A quién?</legend>
                <div className="flex flex-wrap">
                  {jugadores.map((j) => (
                    <ChipBoton key={j.id} activo={jugadorId === j.id} onClick={() => setJugadorId(jugadorId === j.id ? null : j.id)}>
                      {j.nombreLimpio}
                    </ChipBoton>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className="mb-1 text-sm font-semibold">¿Qué viste?</legend>
                <div className="flex flex-wrap">
                  {(TIPOS_DE_RECONOCIMIENTO as string[]).map((t) => (
                    <ChipBoton key={t} activo={tipo === t} onClick={() => setTipo(tipo === t ? null : t)}>
                      {nombreDelTipo(t)}
                    </ChipBoton>
                  ))}
                </div>
              </fieldset>
              <Campo
                etiqueta="Mensaje (opcional)"
                value={mensaje}
                maxLength={LIMITE.mensajeReconocimiento}
                onChange={(e) => setMensaje(e.target.value)}
                ayuda={`Lo lee el chico en su Vitrina. ${[...mensaje].length}/${LIMITE.mensajeReconocimiento}`}
                error={error ?? undefined}
              />
              <div>
                <Boton variante="secundario" tamano="chico" disabled={!jugadorId || !tipo} onClick={sumar}>Sumar</Boton>
              </div>
            </>
          )}
          {manuales.length > 0 && (
            <ul aria-label="Reconocimientos cargados a mano" className="flex flex-col divide-y divide-linea">
              {manuales.map((m) => (
                <li key={`${m.jugadorId}|${m.tipo}`} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="font-semibold">{nombreDe(m.jugadorId)}</span> · {nombreDelTipo(m.tipo)}
                    {m.mensaje && <span className="block truncate text-sm text-gris">{m.mensaje}</span>}
                  </span>
                  <Boton
                    variante="contorno"
                    tamano="chico"
                    aria-label={`Quitar ${nombreDelTipo(m.tipo)} de ${nombreDe(m.jugadorId)}`}
                    onClick={() => alCambiar(manuales.filter((o) => o !== m))}
                  >
                    Quitar
                  </Boton>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
