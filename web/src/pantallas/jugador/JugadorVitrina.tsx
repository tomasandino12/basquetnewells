import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Award, Flame, Gift, HelpCircle, Palette, RefreshCcw } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useReducedMotion } from 'motion/react';
import { CORTES_DE_CALIDAD, NOMBRE_DE_CALIDAD } from '@datos/calidad.js';
import { ESCALA_MAX, costoDePunto } from '@datos/carta.js';
import { vistaDeAsistencia } from '@datos/constancia.js';
import { fechaLocal } from '@datos/escalones.js';
import { NOMBRE_DE_TITULO } from '@datos/economia.js';
import { manoCaliente } from '@datos/merito.js';
import { textoDeMovimiento } from '@datos/puntos.js';
import { nombreDeReconocimiento } from '@datos/reconocimientos.js';
import { Boton } from '../../components/ui/button';
import { Consulta } from '../../components/ui/consulta';
import { ListaPestanas, PanelPestana, Pestana, Pestanas } from '../../components/ui/pestanas';
import { claveDeMiFoto, useAbrirSobre, useGuardarMiVitrina, useImagenDeFoto, useMiAsistencia, useMiCarta, useMiColeccion, useMiFicha, useMiFotoDeCarta, useMiProgreso, useEstadoDeRuleta, useMisHitos, useMisPuntos, useMisReconocimientos, useMisSobres } from '../../datos/consultasJugador';
import type { CartaDelJugador, DiaDeAsistenciaPropia, MiCarta, MisPuntos, ReconocimientoPropio, SobreSinAbrir, VitrinaDelJugador } from '../../datos/repositorio';
import { BannerDeRacha } from '../../vitrina/BannerDeRacha';
import { stickerPorId } from '../../vitrina/catalogo';
import { CartaDeJugador } from '../../vitrina/CartaDeJugador';
import { categoriaCompacta } from '../../vitrina/categoriaCompacta';
import { EvolucionDeCarta } from '../../vitrina/EvolucionDeCarta';
import { atributosDeOvr } from '../../vitrina/atributosDeOvr';
import { DorsoDeCarta } from '../../vitrina/DorsoDeCarta';
import { EscenarioDeCarta } from '../../vitrina/EscenarioDeCarta';
import { EditorDeEscenario } from '../../vitrina/EditorDeEscenario';
import { FONDOS_DE_CARTA, type IdDeFondo } from '../../vitrina/fondos';
import { ATRIBUTOS, NOMBRE_DE_ATRIBUTO, calcularOvr, type Atributo, type Atributos } from '../../vitrina/ovr';
import { NOMBRE_DE_RAREZA, calidadDeOvr, nombreDeEscalon, proximoEscalon } from '../../vitrina/rareza';
import { reflectoresDeEscalon } from '../../vitrina/reflectores';
import { SobreConPremios } from '../../vitrina/SobreConPremios';
import { PantallaDeSobre } from '../../vitrina/PantallaDeSobre';
import { useSubidasDeLaCarta } from '../../vitrina/SubidaDeStat';
import { useUrlDeBlob } from '../../vitrina/useUrlDeBlob';
import { FotoDeTuCarta } from './FotoDeTuCarta';
import { esPestanaDePersonalizar } from '../../vitrina/nuevos';
import { JugadorProgreso } from './JugadorProgreso';
import { resumenDeCambios, type CambiosDeCarta } from '../../vitrina/ultimaCartaVista';

const TITULO_DE_BLOQUE = 'font-titulo text-2xl leading-none font-semibold';

/** El subtítulo elegido, en palabras; un id que el catálogo no conoce no se muestra. */
const nombreDeTitulo = (id: string | null | undefined): string | null => (id ? ((NOMBRE_DE_TITULO as Record<string, string>)[id] ?? null) : null);
/** El fondo de carta elegido, si `fondos.ts` lo conoce (sin elegir, la carta usa el de su calidad). */
const fondoDeCarta = (id: string | null | undefined): IdDeFondo | undefined =>
  id && FONDOS_DE_CARTA.some((f) => f.id === id) ? (id as IdDeFondo) : undefined;
const CLAVE_DE_GIRO = 'vitrina:giro-visto';
// localStorage puede no estar (modo privado, pruebas): sin él, la pista se ve y no pasa nada más.
function giroVisto(): boolean {
  try {
    return localStorage.getItem(CLAVE_DE_GIRO) === '1';
  } catch {
    return false;
  }
}
function marcarGiroVisto() {
  try {
    localStorage.setItem(CLAVE_DE_GIRO, '1');
  } catch {
    /* sin almacenamiento: la pista vuelve la próxima vez, nada más */
  }
}
const BOTON_DE_CARTA =
  'inline-flex min-h-11 items-center gap-2 rounded-full border border-linea bg-sup px-4 text-sm font-semibold outline-offset-2 focus-visible:outline-2 focus-visible:outline-tinta';

/**
 * Cómo suma cada stat, en una línea (≤ 10 palabras) detrás del «?». Resume las reglas de `src/data/carta.js`:
 * si cambia una regla, cambia este texto.
 */
const COMO_SUBE: Record<Atributo, string> = {
  CON: 'Suma por cada entrenamiento al que venís.',
  TEC: 'Suma practicando tu rutina cada semana.',
  TIR: 'Sube con tu porcentaje en las sesiones de tiro.',
  TAC: 'Suma repasando jugadas y cumpliendo misiones.',
  FIS: 'Compara tus pruebas con tu primera medición.',
  ACT: 'Suma con reconocimientos, misiones y tu rutina.',
};

/** Un «?» que abre una ayuda breve al tocarlo (y la cierra al volver a tocar o con Escape). El aviso se ancla a la tarjeta que lo contiene (`relative`). */
function Ayuda({ tema, children }: { tema: string; children: string }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <span className="inline-flex">
      <button
        type="button"
        aria-label={`Ayuda: ${tema}`}
        aria-expanded={abierta}
        onClick={() => setAbierta(!abierta)}
        onKeyDown={(e) => e.key === 'Escape' && setAbierta(false)}
        className="inline-flex size-8 items-center justify-center rounded-full text-gris outline-offset-2 focus-visible:outline-2 focus-visible:outline-tinta"
      >
        <HelpCircle aria-hidden className="size-4" />
      </button>
      {abierta && (
        <span role="note" className="absolute inset-x-2 top-11 z-10 rounded-tarjeta border border-linea bg-sup px-3 py-2 text-sm shadow-sm">
          {children}
        </span>
      )}
    </span>
  );
}

/**
 * La Vitrina del jugador («Tu Carrera»): dos pestañas, su carta (con la racha y lo que su profe le reconoció) y sus gráficos. Es personal: no hay rankings ni
 * cartas de compañeros ni forma de compartir. Cada bloque falla solo: si la carta no carga se avisa ahí, pero el
 * resto de la pantalla se ve. La carta la calcula la base (`actualizar_mi_carta`, 0072); acá sólo se muestra.
 */
export function JugadorVitrina({ inicial = 'carta' }: { inicial?: 'carta' | 'graficos' }) {
  const carta = useMiCarta();
  const fichaConsulta = useMiFicha();
  const ficha = fichaConsulta.data;
  const reducido = useReducedMotion() ?? false;
  const actual = carta.data?.actual ?? null;
  // La ficha trae el id con el que se recuerda la última carta vista: hasta que no llega, la carta espera
  // (si no, se vería un cuadro con los números nuevos antes de empezar a subir desde los viejos).
  const fichaLista = !fichaConsulta.isPending;
  const { mostradas, subiendo, cambios } = useSubidasDeLaCarta({ jugadorId: ficha?.jugadorId ?? null, listo: fichaLista, actual, reducido });
  const consultaCarta = fichaLista ? carta : { ...carta, isPending: true };
  // La foto de la carta: se baja sólo si la base dice que tiene, y se muestra desde la memoria (blob:).
  const miFoto = useMiFotoDeCarta();
  const imagenDeFoto = useImagenDeFoto(claveDeMiFoto(ficha?.jugadorId, miFoto.data?.subidaEn), ficha?.clubId, ficha?.jugadorId, miFoto.data?.tieneFoto === true);
  const fotoUrl = useUrlDeBlob(imagenDeFoto.data);
  // El mérito sale de las mismas sesiones de tiro que ya trae «Mis gráficos». Es decorado: si el progreso no carga,
  // la carta se ve igual, sin mérito, y no se avisa nada.
  const progreso = useMiProgreso();
  const merito = manoCaliente(progreso.data?.progreso.tiro).activa ? 'mano-caliente' : null;
  // El dorso: los hitos se piden la primera vez que la da vuelta. Puntos, racha y medallas son las mismas consultas
  // que los bloques de abajo (React Query las comparte). Lo que no cargó no se muestra: no se inventa un 0.
  const [girada, setGirada] = useState(false);
  // La carta se da vuelta tocándola: el aviso «Tocá la carta» sólo se ve hasta la primera vez (queda en el aparato).
  const [yaLaGiro, setYaLaGiro] = useState(giroVisto);
  const girar = () => {
    setGirada(!girada);
    if (!yaLaGiro) {
      setYaLaGiro(true);
      marcarGiroVisto();
    }
  };
  const hitos = useMisHitos(girada);
  const saldo = useMisPuntos().data?.saldo ?? null;
  const asistencia = useMiAsistencia().data;
  const racha = asistencia && asistencia.length > 0 ? (vistaDeAsistencia(asistencia, 'ultimos', fechaLocal() as string).racha as number) : null;
  const reconocimientos = useMisReconocimientos().data ?? [];
  // El escenario es decorado, como el mérito: si la colección no carga, la carta se ve como siempre (sólo reflectores)
  // y no se ofrece personalizar. Un id que el catálogo no conoce no se dibuja.
  const coleccion = useMiColeccion().data ?? null;
  const guardarVitrina = useGuardarMiVitrina();
  // «Equipar ahora» de la Tienda llega con ?personalizar=<pestaña>: abre el workspace ahí mismo, con lo nuevo marcado.
  const [parametros, setParametros] = useSearchParams();
  const pedida = parametros.get('personalizar');
  const pestanaPedida = esPestanaDePersonalizar(pedida) ? pedida : undefined;
  const [personalizando, setPersonalizandoBase] = useState(pestanaPedida !== undefined);
  const setPersonalizando = (v: boolean) => {
    setPersonalizandoBase(v);
    if (!v && pedida) setParametros((p) => (p.delete('personalizar'), p), { replace: true });
  };
  // El festejo sale cuando la carta cruzó un corte de calidad desde la última vez que se vio en este celular. `cambios` se
  // mira una sola vez y la carta de hoy queda guardada: al volver a entrar ya no hay cruce, así no sale dos veces. Ya no
  // abre un sobre: el sobre de hito (si la base lo dio) se ofrece aparte, con sus premios (AvisoDeSobreDeHito).
  const [celebracionCerrada, setCelebracionCerrada] = useState(false);
  // Cuenta de prueba (0079): lo dice la base en el estado de la ruleta (la misma consulta que usa Inicio). Abre un sobre
  // de la calidad que elija, sin que la carta haya subido. Es sólo la animación: no da ni guarda nada.
  const dePrueba = useEstadoDeRuleta().data?.dePrueba === true;
  const [celebracionDePrueba, setCelebracionDePrueba] = useState<number | null>(null);
  const escenario = coleccion?.escenario;
  const porId = (id: string | null | undefined) => (id ? (stickerPorId(id) ?? null) : null);
  const titulo = nombreDeTitulo(escenario?.titulo);
  // La misma carta va en el escenario y en el editor: así personalizar no cambia cómo se ve. En el editor, el título y
  // el fondo de carta son los del borrador, para ver lo elegido antes de guardar.
  const cartaDeJugador = (datos: MiCarta, atributos: Atributos, vitrina: Pick<VitrinaDelJugador, 'titulo' | 'fondoCarta'> | undefined = escenario) => (
    <CartaDeJugador
      jugador={{ ...jugadorDeCarta, atributos }}
      titulo={nombreDeTitulo(vitrina?.titulo)}
      fondo={fondoDeCarta(vitrina?.fondoCarta)}
      foto={fotoUrl}
      edicion={datos.actual.edicion}
      subiendo={subiendo}
      vivo
      merito={merito}
      dorso={
        <DorsoDeCarta
          ovr={calcularOvr(atributos)}
          racha={racha}
          puntos={saldo}
          reconocimientos={reconocimientos}
          hitos={hitos.data ?? null}
          sticker={porId(escenario?.carta)}
        />
      }
      girada={girada}
      alGirar={girar}
      className="h-full"
    />
  );
  const jugadorDeCarta = {
    nombre: ficha?.nombre ?? 'Jugador',
    // La base no guarda posición ni arquetipo: no se inventan. Va la categoría y el club.
    posicion: categoriaCompacta(ficha?.planteles[0]?.categoria ?? 'Jugador'),
    arquetipo: ficha?.clubNombre ?? '',
    atributos: mostradas ?? ({ CON: null, TEC: null, TIR: null, TAC: null, FIS: null, ACT: null } as Atributos),
  };

  // La escena de evolución usa la misma carta que Tu Carrera: foto, fondo, escudo, edición y título.
  const datosDeEvolucion = {
    jugador: { nombre: jugadorDeCarta.nombre, posicion: jugadorDeCarta.posicion, arquetipo: jugadorDeCarta.arquetipo },
    foto: fotoUrl,
    fondo: fondoDeCarta(escenario?.fondoCarta),
    titulo,
    edicion: actual?.edicion ?? null,
  };

  return (
    <>
      <header className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-titulo text-4xl leading-none font-semibold">Tu Carrera</h1>
          {titulo && (
            <p data-titulo-del-encabezado className="mt-1 truncate font-titulo text-lg leading-none font-semibold tracking-[.12em] text-club-texto uppercase">
              {titulo}
            </p>
          )}
        </div>
        <InsigniasDelHeader />
      </header>

      {cambios?.nuevoEscalon && actual && (
        <EvolucionDeCarta abierta={!celebracionCerrada} {...datosDeEvolucion} desde={cambios.desde} hasta={actual.stats} alCerrar={() => setCelebracionCerrada(true)} />
      )}
      {celebracionDePrueba !== null && (
        <EvolucionDeCarta
          key={celebracionDePrueba}
          abierta
          {...datosDeEvolucion}
          desde={atributosDeOvr(celebracionDePrueba - 1)}
          hasta={atributosDeOvr(celebracionDePrueba)}
          alCerrar={() => setCelebracionDePrueba(null)}
        />
      )}
      <AvisoDeSobreDeHito />

      {/* «Mis gráficos» es una pestaña de acá, no un enlace al final: es lo primero que un jugador busca para ver cómo viene. */}
      <Pestanas defaultValue={inicial} className="mt-4">
        <ListaPestanas aria-label="Secciones de Tu Carrera">
          <Pestana value="carta">Mi carta</Pestana>
          <Pestana value="graficos">Mis gráficos</Pestana>
        </ListaPestanas>

        <PanelPestana value="carta" className="flex min-w-0 flex-col gap-6">
          {/* Mobile: la carta y debajo las stats. Desde `lg`, la grilla de stats va al costado de la carta. Personalizando,
              el editor es un workspace a todo el ancho (sus dos columnas las arma él) y las stats se esconden. */}
          <div className={cn('grid gap-6', !personalizando && 'lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start')}>
            <section aria-label="Tu carta" className="flex min-w-0 flex-col gap-3">
              <Consulta consulta={consultaCarta} errorGenerico="No se pudo cargar tu carta" filas={4}>
                {(datos: MiCarta | null) =>
                  datos === null || mostradas === null ? null : (
                    <>
                      {cambios && <AvisoDeCartaNueva cambios={cambios} />}
                      <div className={cn('mx-auto w-full', !(coleccion && personalizando) && 'max-w-md')}>
                        {coleccion && personalizando ? (
                          <EditorDeEscenario
                            coleccion={coleccion}
                            reflectores={reflectoresDeOvr(calcularOvr(mostradas))}
                            carta={(borrador) => cartaDeJugador(datos, mostradas, borrador)}
                            alGuardar={(elegido) => guardarVitrina.mutateAsync(elegido)}
                            alTerminar={() => setPersonalizando(false)}
                            pestanaInicial={pestanaPedida}
                          />
                        ) : (
                          <EscenarioDeCarta
                            reflectores={reflectoresDeOvr(calcularOvr(mostradas))}
                            idDeEscenario={escenario?.fondo ?? null}
                            stickers={escenario?.stickers ?? []}
                            carta={cartaDeJugador(datos, mostradas)}
                          />
                        )}
                      </div>
                      {!personalizando && (
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          {/* Sin botón visible: se toca la carta. Para el teclado queda uno que aparece sólo con el foco. */}
                          <button type="button" aria-pressed={girada} onClick={girar} className={cn(BOTON_DE_CARTA, 'sr-only focus:not-sr-only')}>
                            Dar vuelta la carta
                          </button>
                          {!yaLaGiro && (
                            <p data-pista-de-giro className="m-0 inline-flex w-full items-center justify-center gap-1.5 text-xs text-gris">
                              <RefreshCcw aria-hidden className="size-3.5" />
                              Tocá la carta para darla vuelta
                            </p>
                          )}
                          {coleccion && (
                            <button
                              type="button"
                              // Se edita de frente: los stickers se pegan alrededor de la cara; el del dorso se elige en el cajón.
                              onClick={() => {
                                setGirada(false);
                                setPersonalizando(true);
                              }}
                              className={BOTON_DE_CARTA}
                            >
                              <Palette aria-hidden className="size-4" />
                              Personalizar escenario
                            </button>
                          )}
                        </div>
                      )}
                      {!personalizando && <AvanceDeCalidad ovr={calcularOvr(mostradas)} />}
                      {dePrueba && !personalizando && <CelebracionesDePrueba alAbrir={setCelebracionDePrueba} />}
                    </>
                  )
                }
              </Consulta>
            </section>
            {!personalizando && <ComoSube carta={actual} mostradas={mostradas} />}
          </div>

          <FotoDeTuCarta jugadorId={ficha?.jugadorId} jugador={jugadorDeCarta} edicion={actual?.edicion ?? null} />
          <DelProfe />
          <Puntos />
          <Racha />
        </PanelPestana>

        <PanelPestana value="graficos">
          <JugadorProgreso />
        </PanelPestana>
      </Pestanas>
    </>
  );
}

/**
 * Puntos y racha arriba a la derecha, como insignias. Leen las mismas consultas que los bloques de abajo
 * (React Query las comparte): si alguna no carga o no hay dato, la insignia no se muestra.
 */
function InsigniasDelHeader() {
  const puntos = useMisPuntos().data;
  const asistencia = useMiAsistencia().data;
  const hoy = fechaLocal() as string;
  const racha = asistencia && asistencia.length > 0 ? (vistaDeAsistencia(asistencia, 'ultimos', hoy).racha as number) : null;
  const saldo = puntos && (puntos.saldo > 0 || puntos.movimientos.length > 0) ? puntos.saldo : null;
  if (saldo === null && racha === null) return null;
  const clase = 'rounded-full border border-linea bg-sup px-3 py-1 font-mono text-sm font-semibold tabular-nums';
  return (
    <div className="flex shrink-0 items-center gap-2">
      {saldo !== null && <span aria-label={`Puntos: ${saldo}`} className={clase}>{`${saldo} ${saldo === 1 ? 'pt' : 'pts'}`}</span>}
      {racha !== null && (
        <span aria-label={`Racha: ${racha}`} className={cn(clase, 'inline-flex items-center gap-1.5')}>
          <Flame aria-hidden className="size-4 text-quemado" strokeWidth={2.4} />
          {racha}
        </span>
      )}
    </div>
  );
}

/** «Se actualizó tu carta»: lo único que se ve con movimiento reducido; con movimiento, acompaña a los +1. */
function AvisoDeCartaNueva({ cambios }: { cambios: CambiosDeCarta }) {
  return (
    <div role="status" className="rounded-tarjeta border border-sube bg-sube-fondo px-4 py-3 text-sube">
      <p className="font-titulo text-xl leading-none font-semibold">Se actualizó tu carta</p>
      <p className="mt-1 text-sm">{resumenDeCambios(cambios)}</p>
      {cambios.nuevoEscalon && <p className="mt-1 text-sm font-semibold">Pasaste a {cambios.nuevoEscalon}</p>}
    </div>
  );
}

/** Los reflectores salen del escalón que le toca al OVR; sin OVR todavía (stats sin medir) se alumbra como Bronce I. */
const reflectoresDeOvr = (ovr: number | null) => {
  const { calidad, division } = calidadDeOvr(ovr ?? 0);
  return reflectoresDeEscalon(calidad, division);
};

/** Barra compacta bajo la carta: el escalón de ahora y cuánto falta para el próximo («Plata II · Faltan 2 OVR para Plata III»). */
function AvanceDeCalidad({ ovr }: { ovr: number | null }) {
  if (ovr === null) return null;
  const actual = nombreDeEscalon(calidadDeOvr(ovr));
  const proximo = proximoEscalon(ovr);
  return (
    <p className="mx-auto w-full max-w-md rounded-full border border-linea bg-sup px-4 py-2 text-center text-sm shadow-sm">
      <span className="font-semibold">{actual}</span>
      <span className="text-gris">{proximo ? ` · Faltan ${proximo.faltan} OVR para ${proximo.nombre}` : ' · Llegaste al escalón más alto'}</span>
    </p>
  );
}

/** El primer OVR de cada calidad menos Bronce (nadie «sube» a Bronce): la prueba arranca un OVR antes y cruza justo el corte. */
const PRIMER_OVR_DE_CALIDAD = (CORTES_DE_CALIDAD as readonly { calidad: keyof typeof NOMBRE_DE_CALIDAD; desde: number }[]).filter(
  (c, i, todos) => c.calidad !== 'bronce' && todos.findIndex((o) => o.calidad === c.calidad) === i,
);

/** «Oro III 79 → Rojinegro 80»: el escalón y el OVR de origen y de destino de la prueba. */
function rotuloDeSubida(corte: number): string {
  return `${nombreDeEscalon(calidadDeOvr(corte - 1))} ${corte - 1} → ${nombreDeEscalon(calidadDeOvr(corte))} ${corte}`;
}

/** Sólo en la cuenta de prueba: un botón por calidad para ver la celebración de cada una sin tener que subir la carta. */
function CelebracionesDePrueba({ alAbrir }: { alAbrir: (ovr: number) => void }) {
  return (
    <section aria-label="Celebraciones de prueba" className="mx-auto flex w-full max-w-md flex-col gap-2 rounded-tarjeta border border-dashed border-borde-control/60 p-3">
      <p className="font-mono text-xs tracking-wide text-gris uppercase">Cuenta de prueba · ver la subida</p>
      <div className="flex flex-wrap gap-2">
        {PRIMER_OVR_DE_CALIDAD.map((c) => (
          <button key={c.calidad} type="button" onClick={() => alAbrir(c.desde)} className={BOTON_DE_CARTA}>
            {rotuloDeSubida(c.desde)}
          </button>
        ))}
      </div>
    </section>
  );
}

/**
 * El sobre que la base le dio por subir de escalón (`origen` 'hito'), si todavía no lo abrió: un aviso con «Abrir» que
 * monta el mismo sobre con premios de la Tienda. Los premios los sortea la base al abrir. Si los sobres no cargan, no
 * se avisa nada: el sobre sigue esperando en la Tienda («Para abrir»).
 */
function AvisoDeSobreDeHito() {
  const sobres = useMisSobres().data;
  const abrirSobre = useAbrirSobre();
  const [abierto, setAbierto] = useState<SobreSinAbrir | null>(null);
  const hito = sobres?.sinAbrir.find((s) => s.origen === 'hito') ?? null;
  const nombre = (s: SobreSinAbrir) => `Sobre ${NOMBRE_DE_RAREZA[s.calidad]}`;
  return (
    <>
      {hito && (
        <div role="status" data-sobre-de-hito className="mt-4 flex flex-wrap items-center gap-3 rounded-tarjeta border border-linea bg-sup px-4 py-3 shadow-sm">
          <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-negro text-sobre-negro">
            <Gift className="size-5" />
          </span>
          <p className="m-0 min-w-0 flex-1 font-semibold">{`Ganaste un ${nombre(hito)}: abrilo`}</p>
          {/* Negro y no lima: la lima es de la acción principal de la pantalla (DESIGN.md). */}
          <Boton variante="secundario" tamano="chico" onClick={() => setAbierto(hito)}>
            Abrir
          </Boton>
        </div>
      )}
      <PantallaDeSobre abierta={abierto !== null} alCerrar={() => setAbierto(null)}>
        {abierto && (
          <SobreConPremios
            calidad={abierto.calidad}
            abrir={async () => {
              const a = await abrirSobre.mutateAsync({ sobreId: abierto.id });
              if (!a) throw new Error('No se pudo abrir el sobre.');
              return { premios: a.premios, conSuerte: a.conSuerte };
            }}
            alCerrar={() => setAbierto(null)}
          />
        )}
      </PantallaDeSobre>
    </>
  );
}

/**
 * Sus puntos: «Cómo los ganaste», con los últimos movimientos (el saldo va en la insignia del encabezado). Los suma la base cuando el profe
 * cierra la práctica; acá sólo se leen. Sin autor y, en la vuelta de lesión, sin decir qué lesión fue. Falla sola:
 * si no cargan se avisa en este bloque y el resto de la pantalla se ve.
 */
function Puntos() {
  const puntos = useMisPuntos();
  return (
    <section aria-labelledby="vitrina-puntos" className="flex flex-col gap-3">
      <h2 id="vitrina-puntos" className={TITULO_DE_BLOQUE}>Cómo ganaste puntos</h2>
      <Consulta consulta={puntos} errorGenerico="No se pudieron cargar tus puntos" filas={2}>
        {(datos: MisPuntos | null) => {
          if (datos === null) return null;
          if (datos.saldo === 0 && datos.movimientos.length === 0) {
            return <p className="text-sm text-gris">Todavía no ganaste puntos: venir a entrenar ya suma.</p>;
          }
          return (
            <>
              {/* Feed compacto: una sola tarjeta con una línea por movimiento. */}
              <ul aria-label="Cómo los ganaste" className="m-0 flex list-none flex-col divide-y divide-linea overflow-hidden rounded-tarjeta border border-linea bg-sup p-0">
                {datos.movimientos.map((m, i) => (
                  <li key={`${m.fecha}-${m.motivo}-${i}`} className="px-4 py-2 font-mono text-sm tabular-nums">
                    {textoDeMovimiento(m)}
                  </li>
                ))}
              </ul>
            </>
          );
        }}
      </Consulta>
    </section>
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
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {ordenados.map((r, i) => (
                <li key={`${r.fecha}-${r.tipo}-${i}`} data-medalla className="flex items-start gap-3 rounded-tarjeta border border-club/40 bg-sup px-4 py-3 shadow-sm">
                  {/* La medalla: un disco rojo con su ícono, como un logro que se cuelga. */}
                  <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-full bg-club text-sobre-club">
                    <Award className="size-6" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-semibold">{nombreDeReconocimiento(r.tipo) ?? 'Reconocimiento'}</span>
                      <time dateTime={r.fecha} className="font-mono text-xs tracking-wide text-gris uppercase">{fechaCorta(r.fecha)}</time>
                    </div>
                    {r.mensaje && <p className="mt-1 text-sm break-words">{r.mensaje}</p>}
                  </div>
                </li>
              ))}
            </ul>
          );
        }}
      </Consulta>
    </section>
  );
}

/**
 * Cuánto lleva una stat hacia su próximo +1 (0 a 1): lo que sobra de experiencia sobre lo que cuesta ese punto.
 * Null si la base no la manda (al profe no le llega) o si la stat ya está en el tope.
 */
const avanceHaciaElMasUno = (carta: CartaDelJugador | null, stat: Atributo): number | null => {
  if (!carta?.xp || carta.stats[stat] >= ESCALA_MAX) return null;
  return Math.min(Math.max(carta.xp[stat] / costoDePunto(carta.stats[stat]), 0), 1);
};

/** Con más de este avance hacia el +1 (60 %) la stat está «cerca» de subir. */
const UMBRAL_CERCA = 0.6;

function ComoSube({ carta, mostradas }: { carta: CartaDelJugador | null; mostradas: Atributos | null }) {
  return (
    <section aria-labelledby="vitrina-como-sube" className="flex min-w-0 flex-col gap-3">
      <h2 id="vitrina-como-sube" className={TITULO_DE_BLOQUE}>Cómo sube cada stat</h2>
      <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0">
        {ATRIBUTOS.map((a) => {
          const avance = avanceHaciaElMasUno(carta, a);
          const cerca = avance !== null && avance > UMBRAL_CERCA;
          return (
            <li key={a} className="relative flex min-w-0 flex-col gap-2 rounded-tarjeta border border-linea bg-sup px-3 py-3 shadow-sm">
              <div className="flex items-center justify-between gap-1">
                <span className="min-w-0 truncate text-sm font-semibold">{NOMBRE_DE_ATRIBUTO[a]}</span>
                <Ayuda tema={NOMBRE_DE_ATRIBUTO[a]}>{COMO_SUBE[a]}</Ayuda>
              </div>
              <div className="flex items-end justify-between gap-2">
                <span className="font-titulo text-4xl leading-none font-bold tabular-nums">
                  {mostradas?.[a] ?? (
                    <>
                      <span aria-hidden>—</span>
                      <span className="sr-only">sin medir</span>
                    </>
                  )}
                </span>
                {cerca && <span className="rounded-full bg-club px-2 py-0.5 text-xs font-bold text-sobre-club">¡Cerca!</span>}
              </div>
              {avance !== null && <BarraHaciaElMasUno nombre={NOMBRE_DE_ATRIBUTO[a]} avance={avance} />}
              {carta && carta.stats[a] >= ESCALA_MAX && <p className="text-sm font-semibold text-sube">Al máximo</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** La barrita de una stat hacia su próximo +1: así una semana sin +1 igual muestra avance. Se llena con `transform`. */
function BarraHaciaElMasUno({ nombre, avance }: { nombre: string; avance: number }) {
  const porcentaje = Math.round(avance * 100);
  return (
    <div className="flex flex-col gap-1">
      <div
        role="progressbar"
        aria-label={`${nombre}: avance hacia el próximo +1`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={porcentaje}
        className="h-3 min-w-0 overflow-hidden rounded-full bg-sup-2"
      >
        <span
          className="block h-full origin-left rounded-full bg-club transition-transform duration-[var(--dur-3)] ease-[var(--ease-salida)] motion-reduce:transition-none"
          style={{ transform: `scaleX(${avance})` }}
        />
      </div>
      <span aria-hidden className="font-mono text-xs text-gris tabular-nums">{porcentaje} % al +1</span>
    </div>
  );
}
