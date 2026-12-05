import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { animate, motion, useMotionValue } from 'motion/react';
import { Award, Coins, Package, ShieldCheck, Sparkles, Store, Zap, type LucideIcon } from 'lucide-react';
import escudoDelClub from '../../../public/escudo.png';
import { Boton } from '../components/ui/button';
import { mensajeDeGuardado } from '../datos/errores';
import type { CalidadDeSobre, EstadoDeRuleta, PremioDeLaRuleta, ResultadoDeRuleta } from '../datos/repositorio';
import { cn } from '../lib/cn';
import { frenarConfeti, lanzarConfeti } from './confeti';
import { ImagenConFallback } from './ImagenConFallback';
import { premioParaMostrar } from './premiosDeSobre';
import {
  GAJOS,
  TOTAL_DE_GAJOS,
  anguloFinal,
  centroDelGajo,
  etiquetaDeGajo,
  textoDeFaltan,
  textoDePremio,
  textoDeRenovacion,
  type GajoDeRuleta,
} from './ruleta';
import { useMovimientoReducido } from './useMovimientoReducido';
import './vitrina.css';

const TOTAL = TOTAL_DE_GAJOS;
const PASO = 360 / TOTAL;
// Lo que tarda en frenar, y cuántas vueltas enteras da antes: las suficientes para que se vea girar, sin estirar la espera.
const SEGUNDOS_DE_GIRO = 3.5;
const VUELTAS = 5;
// Ease-out largo y parejo: arranca rápido y frena de a poco, sin rebote ni «casi» al final.
const FRENADA = [0.12, 0.75, 0.2, 1] as const;

// La rueda es un objeto, como la carta: los mismos colores en tema claro y oscuro (el filete dorado la recorta del
// fondo oscuro). El rojo es el del club, leído de la página. Con 8 gajos y 3 pinturas, dos vecinos nunca repiten.
const NEGRO = '#161213';
const CREMA = '#F5F0E6';
const DORADO = '#D9A521';
const PINTURA = [
  { fondo: NEGRO, tinta: CREMA },
  { fondo: 'var(--club)', tinta: '#FFFFFF' },
  { fondo: CREMA, tinta: NEGRO },
] as const;
const COLORES_DE_CONFETI = ['club', DORADO, NEGRO, CREMA];

/** El ícono de cada gajo, en la rueda y en su chip. Los de puntos van con el número. */
function iconoDeGajo(g: GajoDeRuleta): LucideIcon {
  switch (g.tipo) {
    case 'buff':
      return g.id === 'suerte_epica_x2' ? Sparkles : Zap;
    case 'puntos':
      return Coins;
    case 'sobre':
      return Package;
    case 'protector':
      return ShieldCheck;
    case 'rotacion':
      return Store;
  }
}

/** El ícono del premio que salió (el de la rotación ya es un ítem concreto y va con su imagen). */
function iconoDePremio(p: PremioDeLaRuleta): LucideIcon {
  switch (p.tipo) {
    case 'puntos':
      return Coins;
    case 'buff':
      return p.id === 'suerte_epica_x2' ? Sparkles : Zap;
    case 'sobre':
      return Package;
    case 'protector':
      return ShieldCheck;
    default:
      return Award;
  }
}

const RADIO = 92;
const punto = (grados: number, radio: number) => {
  const rad = (grados * Math.PI) / 180;
  return `${(radio * Math.sin(rad)).toFixed(3)} ${(-radio * Math.cos(rad)).toFixed(3)}`;
};
// Un gajo como porción de torta: desde el centro, en sentido horario desde arriba (la misma convención que ruleta.ts).
const porcion = (gajo: number) => `M0 0L${punto(gajo * PASO, RADIO)}A${RADIO} ${RADIO} 0 0 1 ${punto((gajo + 1) * PASO, RADIO)}Z`;

/** Lo que va dibujado en cada gajo: el ícono, o el número en los de puntos. Mirando hacia afuera. */
function ContenidoDelGajo({ gajo }: { gajo: number }) {
  const g = GAJOS[gajo]!;
  const { tinta } = PINTURA[gajo % PINTURA.length]!;
  const Icono = iconoDeGajo(g);
  return (
    <g transform={`rotate(${centroDelGajo(gajo, TOTAL)}) translate(0 -62)`}>
      {g.tipo === 'puntos' ? (
        <text textAnchor="middle" dominantBaseline="central" fill={tinta} className="font-titulo" fontSize="20" fontWeight="700">
          +{g.id}
        </text>
      ) : (
        <Icono x={-12} y={-12} width={24} height={24} color={tinta} strokeWidth={2} />
      )}
      {g.tipo === 'buff' && (
        <text y="19" textAnchor="middle" dominantBaseline="central" fill={tinta} className="font-titulo" fontSize="10" fontWeight="700">
          x2
        </text>
      )}
    </g>
  );
}

/** La rueda: 8 gajos con filete dorado y el aro. `ganador` marca el gajo con un filete grueso. */
function Rueda({ ganador, reducido }: { ganador: number | null; reducido: boolean }) {
  return (
    <svg viewBox="-100 -100 200 200" className="size-full" aria-hidden>
      <circle r="98" fill={NEGRO} />
      <circle r="96" fill="none" stroke={DORADO} strokeWidth="1.5" />
      {GAJOS.map((_, gajo) => (
        <path key={gajo} d={porcion(gajo)} fill={PINTURA[gajo % PINTURA.length]!.fondo} stroke={DORADO} strokeWidth="1.2" strokeLinejoin="round" />
      ))}
      {GAJOS.map((_, gajo) => (
        <ContenidoDelGajo key={gajo} gajo={gajo} />
      ))}
      {ganador !== null && (
        // Aparece quieto (sólo opacidad): señala, no festeja.
        <path d={porcion(ganador)} fill="none" stroke={DORADO} strokeWidth="4" strokeLinejoin="round" className="vt-ruleta-ganador" data-reducido={reducido || undefined} />
      )}
    </svg>
  );
}

/** El escudo al centro va aparte y quieto: si girara con la rueda, frenaría torcido. */
function Centro() {
  return (
    <svg viewBox="-100 -100 200 200" aria-hidden className="pointer-events-none absolute inset-0 size-full">
      <circle r="24" fill={CREMA} stroke={DORADO} strokeWidth="2" />
      <image href={escudoDelClub} x="-17" y="-17" width="34" height="34" preserveAspectRatio="xMidYMid meet" />
    </svg>
  );
}

/** La aguja: un marcador quieto arriba, como el de un tablero, que apunta al gajo. */
function Aguja() {
  return (
    <svg viewBox="0 0 40 44" aria-hidden className="absolute top-0 left-1/2 z-10 w-[12%] -translate-x-1/2 -translate-y-[38%] drop-shadow-sm">
      <path d="M4 3h32a2 2 0 0 1 2 2v17L20 41 2 22V5a2 2 0 0 1 2-2z" fill={NEGRO} stroke={DORADO} strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="20" cy="15" r="4.5" fill="var(--club)" />
    </svg>
  );
}

type Fase = 'lista' | 'pidiendo' | 'girando' | 'resultado';
type Giro = ResultadoDeRuleta & { yaGirada?: boolean };

/**
 * La ruleta de la semana (ECONOMIA-SPEC «Ruleta v2»), como card de Inicio. Plegada muestra el avance `X / 3` y qué
 * falta; con la ruleta disponible (o en la cuenta de prueba) se despliega con la rueda y los premios como chips.
 * El premio lo decide la base: «Girar» pide `alGirar()` y recién con el gajo que devolvió anima 3,5 s hasta su
 * **centro**. Si ya giró esta semana, la card muestra lo que salió. Con movimiento reducido no gira ni hay confetti.
 * La cuenta de prueba gira sin límite y puede forzar el gajo (`alGirar(n)`, girar_ruleta_de_prueba).
 * `accionDelSobre`: lo que se ofrece cuando sale un sobre (abrirlo; la hoja vive en la pantalla).
 */
export function RuletaSemanal({
  estado,
  alGirar,
  accionDelSobre,
}: {
  estado: EstadoDeRuleta;
  alGirar: (forzar: number | null) => Promise<Giro | null>;
  accionDelSobre?: (calidad: CalidadDeSobre) => ReactNode;
}) {
  const reducido = useMovimientoReducido();
  const idForzar = useId();
  const [resultado, setResultado] = useState<ResultadoDeRuleta | null>(estado.resultado);
  const [fase, setFase] = useState<Fase>(estado.resultado ? 'resultado' : 'lista');
  // Girada acá, ahora: la rueda queda a la vista frenada en el gajo. Si el resultado vino de antes, sólo la card.
  const [giradaAca, setGiradaAca] = useState(false);
  const [forzar, setForzar] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const giro = useMotionValue(estado.resultado ? anguloFinal(estado.resultado.gajo % TOTAL, TOTAL, 0) : 0);
  const lienzo = useRef<HTMLCanvasElement>(null);

  // Un resultado que llega de afuera sin haber girado acá (otra pestaña, otro celular, una recarga): se muestra quieto.
  // Mientras gira, el que manda es el que se está animando.
  useEffect(() => {
    if (fase !== 'lista' || !estado.resultado) return;
    setResultado(estado.resultado);
    setFase('resultado');
  }, [estado.resultado, fase]);

  useEffect(() => () => frenarConfeti(lienzo.current), []);

  const girar = async () => {
    if (fase !== 'lista' || !estado.disponible) return;
    setError(null);
    setFase('pidiendo');
    let salio: Giro | null;
    try {
      salio = await alGirar(estado.dePrueba ? forzar : null);
    } catch (e) {
      setError(mensajeDeGuardado(e, 'No se pudo girar la ruleta.', [[/FALTAN_ENTRENAMIENTOS/, 'Todavía no llegaste a los entrenamientos de esta semana.']]));
      setFase('lista');
      return;
    }
    if (!salio) {
      setError('No se pudo girar la ruleta.');
      setFase('lista');
      return;
    }
    setResultado(salio);
    setGiradaAca(true);
    // Con movimiento reducido, o si ya había girado en otro lado, no hay giro ni festejo: el resultado, quieto.
    if (reducido || salio.yaGirada) {
      giro.set(anguloFinal(salio.gajo, TOTAL, 0));
      setFase('resultado');
      return;
    }
    setFase('girando');
    // Arranca desde donde está (0 si nunca giró) y suma vueltas enteras: siempre gira para el mismo lado.
    const desde = giro.get();
    const destino = Math.ceil(desde / 360) * 360 + anguloFinal(salio.gajo, TOTAL, VUELTAS);
    void animate(giro, destino, {
      duration: SEGUNDOS_DE_GIRO,
      ease: FRENADA,
      onComplete: () => {
        setFase('resultado');
        if (lienzo.current) {
          const club = getComputedStyle(document.documentElement).getPropertyValue('--club').trim() || '#E30613';
          void lanzarConfeti(lienzo.current, COLORES_DE_CONFETI.map((c) => (c === 'club' ? club : c)));
        }
      },
    });
  };

  // Cuenta de prueba (0079): vuelve a la rueda lista, desde donde quedó, para girar de nuevo.
  const otraVez = () => {
    setResultado(null);
    setFase('lista');
  };

  const mostrado = fase === 'resultado' ? resultado : null;
  const ocupada = fase === 'pidiendo' || fase === 'girando';
  // Desplegada: con la rueda. Plegada: el avance, o lo que salió si giró antes de entrar.
  const desplegada = estado.dePrueba || (estado.disponible && !mostrado) || ocupada || giradaAca;

  return (
    <div className="relative flex flex-col gap-4">
      {estado.dePrueba ? (
        <p className="self-start rounded-full border border-linea px-3 py-1 font-mono text-xs tracking-wide text-gris uppercase">
          Cuenta de prueba · giros libres
        </p>
      ) : (
        <Avance entrenamientos={estado.entrenamientos} meta={estado.meta} lunes={estado.lunes} girada={Boolean(mostrado)} />
      )}

      {desplegada && (
        <div className="flex flex-col items-center gap-4 vt-ruleta-despliegue" data-reducido={reducido || undefined}>
          <div className="relative aspect-square w-full max-w-[16rem]">
            <Aguja />
            <motion.div className="size-full" style={{ rotate: giro }} data-gajo={mostrado?.gajo}>
              <Rueda ganador={mostrado ? mostrado.gajo % TOTAL : null} reducido={reducido} />
            </motion.div>
            <Centro />
          </div>

          {!mostrado && (
            <Boton onClick={() => void girar()} disabled={!estado.disponible || ocupada} className="min-w-40">
              {ocupada ? 'Girando…' : 'Girar'}
            </Boton>
          )}

          {estado.dePrueba && !mostrado && (
            <label htmlFor={idForzar} className="flex items-center gap-2 text-xs text-gris">
              Forzar gajo
              <select
                id={idForzar}
                className="min-h-8 rounded-[0.375rem] border border-linea bg-sup px-1.5 text-xs text-tinta"
                value={forzar ?? ''}
                disabled={ocupada}
                onChange={(e) => setForzar(e.target.value === '' ? null : Number.parseInt(e.target.value, 10))}
              >
                <option value="">Al azar</option>
                {GAJOS.map((g, i) => (
                  <option key={i} value={i}>
                    {etiquetaDeGajo(g)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}

      {/* El anuncio: lo oye el lector de pantalla una vez, cuando la rueda ya frenó. */}
      <div role="status" className="empty:hidden">
        {mostrado && (
          <Premio premio={mostrado.premio} nota={estado.dePrueba ? 'Cuenta de prueba: no se guardó nada.' : dondeQueda(mostrado.premio)}>
            {mostrado.premio.tipo === 'sobre' && accionDelSobre?.(mostrado.premio.id)}
          </Premio>
        )}
      </div>

      {mostrado && estado.dePrueba && (
        <Boton variante="secundario" onClick={otraVez} className="self-center">
          Girar otra vez
        </Boton>
      )}

      {error && (
        <p role="alert" className="text-center text-sm font-semibold text-club-texto">
          {error}
        </p>
      )}

      {desplegada && !mostrado && (
        <section aria-label="Lo que puede salir">
          <h3 className="mb-2 font-mono text-xs tracking-wide text-gris uppercase">Lo que puede salir</h3>
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {GAJOS.map((g, i) => {
              const Icono = iconoDeGajo(g);
              return (
                <li key={i} className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-linea bg-sup-2 px-2.5 text-xs font-semibold">
                  <Icono aria-hidden className="size-3.5 shrink-0" strokeWidth={2} />
                  {etiquetaDeGajo(g)}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* El confetti cae sobre todo el bloque, sin tapar los toques. */}
      <canvas ref={lienzo} aria-hidden className="pointer-events-none absolute inset-0 size-full" />
    </div>
  );
}

// Dónde quedó lo que salió (la base ya lo dio). El sobre lo dice su acción.
function dondeQueda(p: PremioDeLaRuleta): string {
  switch (p.tipo) {
    case 'puntos':
      return 'Ya se sumaron a tus puntos.';
    case 'buff':
      return 'Ya está activo.';
    case 'protector':
      return 'Queda guardado para cuidar tu racha.';
    case 'sobre':
      return 'También lo tenés en la Tienda, en «Para abrir».';
    default:
      return 'Ya está en tu colección.';
  }
}

/** Lo que salió: su imagen o ícono, el texto claro y, si es un sobre, la acción de abrirlo. */
function Premio({ premio, nota, children }: { premio: PremioDeLaRuleta; nota: string; children?: ReactNode }) {
  const Icono = iconoDePremio(premio);
  const item =
    premio.tipo === 'sticker' || premio.tipo === 'fondo' || premio.tipo === 'fondo_carta' || premio.tipo === 'titulo' ? premioParaMostrar(premio) : null;
  return (
    <div className="flex items-center gap-3 rounded-tarjeta bg-sup-2 p-3">
      {item?.imagen ? (
        <ImagenConFallback src={item.imagen} nombre={item.nombre} className="size-14 shrink-0 rounded-[0.375rem] object-contain" />
      ) : (
        <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-[0.375rem] bg-negro text-sobre-negro">
          <Icono className="size-7" strokeWidth={1.8} />
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="font-mono text-xs tracking-wide text-gris uppercase">Te salió</p>
        <p className="font-titulo text-xl leading-tight font-bold">{textoDePremio(premio)}</p>
        <p className="text-xs text-gris">{nota}</p>
        {children && <div className="mt-2">{children}</div>}
      </div>
    </div>
  );
}

/** «2 / 3 entrenamientos esta semana», con un tramo por entrenamiento, qué falta y cuándo se renueva. */
function Avance({ entrenamientos, meta, lunes, girada }: { entrenamientos: number; meta: number; lunes: string; girada: boolean }) {
  const hechos = Math.min(entrenamientos, meta);
  const falta = textoDeFaltan(entrenamientos, meta);
  return (
    <div className="flex flex-col gap-2">
      <p className="flex items-baseline gap-2">
        <span className="font-titulo text-3xl leading-none font-bold tabular-nums">
          {entrenamientos} / {meta}
        </span>{' '}
        <span className="text-sm text-gris">entrenamientos esta semana</span>
      </p>
      <span aria-hidden className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${meta}, minmax(0, 1fr))` }}>
        {Array.from({ length: meta }, (_, i) => (
          <span key={i} className={cn('h-2 rounded-full', i < hechos ? 'bg-club' : 'bg-sup-2 ring-1 ring-linea ring-inset')} />
        ))}
      </span>
      <p className="text-sm">
        {!girada && falta && <span className="font-semibold">{falta}. </span>}
        {!girada && !falta && <span className="font-semibold">Ya podés girar. </span>}
        <span className="text-gris">{textoDeRenovacion(lunes)}.</span>
      </p>
    </div>
  );
}
