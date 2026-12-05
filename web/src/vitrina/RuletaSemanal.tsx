import { useEffect, useRef, useState } from 'react';
import { animate, motion, useMotionValue } from 'motion/react';
import { GAJOS_DE_LA_RULETA } from '@datos/coleccion.js';
import { PUNTOS_POR_MOTIVO } from '@datos/puntos.js';
import escudoDelClub from '../../../public/escudo.png';
import { Boton } from '../components/ui/button';
import { mensajeDeGuardado } from '../datos/errores';
import type { EstadoDeRuleta, PremioDeLaRuleta, ResultadoDeRuleta } from '../datos/repositorio';
import { fondoPorId, stickerPorId } from './catalogo';
import { frenarConfeti, lanzarConfeti } from './confeti';
import { anguloFinal, centroDelGajo } from './ruleta';
import { useMovimientoReducido } from './useMovimientoReducido';
import './vitrina.css';

const TOTAL = GAJOS_DE_LA_RULETA.length;
const PASO = 360 / TOTAL;
// Lo que tarda en frenar, y cuántas vueltas enteras da antes: las suficientes para que se vea girar, sin estirar la espera.
const SEGUNDOS_DE_GIRO = 3.5;
const VUELTAS = 5;
// Ease-out largo y parejo: arranca rápido y frena de a poco, sin rebote ni «casi» al final.
const FRENADA = [0.12, 0.75, 0.2, 1] as const;

// La rueda es un objeto, como la carta: los mismos colores en tema claro y oscuro (el filete dorado la recorta del
// fondo oscuro). El rojo es el del club, leído de la página.
const NEGRO = '#161213';
const CREMA = '#F5F0E6';
const DORADO = '#D9A521';
const PINTURA = [
  { fondo: NEGRO, tinta: CREMA },
  { fondo: 'var(--club)', tinta: '#FFFFFF' },
  { fondo: CREMA, tinta: NEGRO },
] as const;
const COLORES_DE_CONFETI = ['club', DORADO, NEGRO, CREMA];

const RADIO = 92;
const punto = (grados: number, radio: number) => {
  const rad = (grados * Math.PI) / 180;
  return `${(radio * Math.sin(rad)).toFixed(3)} ${(-radio * Math.cos(rad)).toFixed(3)}`;
};
// Un gajo como porción de torta: desde el centro, en sentido horario desde arriba (la misma convención que ruleta.ts).
const porcion = (gajo: number) => `M0 0L${punto(gajo * PASO, RADIO)}A${RADIO} ${RADIO} 0 0 1 ${punto((gajo + 1) * PASO, RADIO)}Z`;

/** El nombre de un premio, como se lee en la lista y en el anuncio. */
export function nombreDePremio(premio: PremioDeLaRuleta): string {
  if (premio.tipo === 'puntos') return `+${PUNTOS_POR_MOTIVO.ruleta} puntos`;
  if (premio.tipo === 'sticker') return `Sticker «${stickerPorId(premio.id)?.nombre ?? premio.id}»`;
  return `Fondo «${fondoPorId(premio.id)?.nombre ?? premio.id}»`;
}

const dondeQueda = (premio: PremioDeLaRuleta) =>
  premio.tipo === 'puntos' ? 'Ya se sumaron a tus puntos.' : premio.tipo === 'sticker' ? 'Ya está en tu cajón de stickers.' : 'Ya lo podés poner en tu escenario.';

// La lista de lo que puede salir: un renglón por premio distinto (los dos gajos de puntos son uno).
const PREMIOS_DISTINTOS = GAJOS_DE_LA_RULETA.filter(
  (g, i) => GAJOS_DE_LA_RULETA.findIndex((o) => o.tipo === g.tipo && o.id === g.id) === i,
) as PremioDeLaRuleta[];

/** Lo que va dibujado en cada gajo: el sticker, una muestra del fondo o los puntos. Siempre derecho mirando afuera. */
function ContenidoDelGajo({ gajo }: { gajo: number }) {
  const premio = GAJOS_DE_LA_RULETA[gajo] as PremioDeLaRuleta;
  const { tinta } = PINTURA[gajo % PINTURA.length]!;
  const sticker = premio.tipo === 'sticker' ? stickerPorId(premio.id) : undefined;
  const fondo = premio.tipo === 'fondo' ? fondoPorId(premio.id) : undefined;
  return (
    <g transform={`rotate(${centroDelGajo(gajo, TOTAL)}) translate(0 -60)`}>
      {premio.tipo === 'puntos' && (
        <text textAnchor="middle" dominantBaseline="central" fill={tinta} className="font-titulo" fontSize="22" fontWeight="700">
          +{PUNTOS_POR_MOTIVO.ruleta}
        </text>
      )}
      {sticker && <image href={sticker.imageUrl} x="-17" y="-17" width="34" height="34" preserveAspectRatio="xMidYMid meet" />}
      {fondo && (
        // Los fondos son degradados de CSS: un recuadro HTML los dibuja igual que en el escenario.
        <foreignObject x="-14" y="-14" width="28" height="28">
          <div className={`${fondo.clase} size-full rounded-[4px] border border-[#D9A521]`} />
        </foreignObject>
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
      {GAJOS_DE_LA_RULETA.map((_, gajo) => (
        <path key={gajo} d={porcion(gajo)} fill={PINTURA[gajo % PINTURA.length]!.fondo} stroke={DORADO} strokeWidth="1.2" strokeLinejoin="round" />
      ))}
      {GAJOS_DE_LA_RULETA.map((_, gajo) => (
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

/**
 * La ruleta de la semana (SPEC §4). El premio lo decide la base: «Girar» pide `alGirar()` (girar_ruleta) y recién con
 * el gajo que devolvió anima 3,5 s hasta su **centro**. Si ya giró esta semana, la rueda aparece quieta en el resultado.
 * Con menos entrenamientos que la meta, el botón aparece apagado y dice cuántos faltan. Con movimiento reducido no gira:
 * se muestra el resultado, sin confetti. Sin estética de casino: nada parpadea y la lista de premios está siempre a la vista.
 */
export function RuletaSemanal({
  estado,
  alGirar,
}: {
  estado: EstadoDeRuleta;
  alGirar: () => Promise<(ResultadoDeRuleta & { yaGirada?: boolean }) | null>;
}) {
  const reducido = useMovimientoReducido();
  const [resultado, setResultado] = useState<ResultadoDeRuleta | null>(estado.resultado);
  const [fase, setFase] = useState<Fase>(estado.resultado ? 'resultado' : 'lista');
  const [error, setError] = useState<string | null>(null);
  const giro = useMotionValue(estado.resultado ? anguloFinal(estado.resultado.gajo, TOTAL, 0) : 0);
  const lienzo = useRef<HTMLCanvasElement>(null);

  // Un resultado que llega de afuera sin haber girado acá (otra pestaña, otro celular, una recarga): se muestra quieto.
  // Mientras gira, el que manda es el que se está animando.
  useEffect(() => {
    if (fase !== 'lista' || !estado.resultado) return;
    giro.set(anguloFinal(estado.resultado.gajo, TOTAL, 0));
    setResultado(estado.resultado);
    setFase('resultado');
  }, [estado.resultado, fase, giro]);

  useEffect(() => () => frenarConfeti(lienzo.current), []);

  const girar = async () => {
    if (fase !== 'lista' || !estado.disponible) return;
    setError(null);
    setFase('pidiendo');
    let salio: (ResultadoDeRuleta & { yaGirada?: boolean }) | null;
    try {
      salio = await alGirar();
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

  const faltan = Math.max(0, estado.meta - estado.entrenamientos);
  const llego = faltan === 0;
  const mostrado = fase === 'resultado' ? resultado : null;

  return (
    <div className="relative flex flex-col items-center gap-4">
      {estado.dePrueba ? (
        <p className="rounded-full border border-linea px-3 py-1 font-mono text-xs tracking-wide text-gris uppercase">Cuenta de prueba · giros libres</p>
      ) : (
        <Avance entrenamientos={estado.entrenamientos} meta={estado.meta} />
      )}

      <div className="relative aspect-square w-full max-w-[17rem]">
        <Aguja />
        <motion.div className="size-full" style={{ rotate: giro }} data-gajo={mostrado?.gajo}>
          <Rueda ganador={mostrado ? mostrado.gajo : null} reducido={reducido} />
        </motion.div>
        <Centro />
      </div>

      {/* El anuncio: lo oye el lector de pantalla una vez, cuando la rueda ya frenó. */}
      <div role="status" className="min-h-6 text-center">
        {mostrado && (
          <>
            <p className="font-titulo text-2xl leading-none font-semibold">Te salió: {nombreDePremio(mostrado.premio)}</p>
            <p className="mt-1 text-sm text-gris">
              {estado.dePrueba ? 'Cuenta de prueba: no se guardó nada.' : `${dondeQueda(mostrado.premio)} La próxima ruleta, desde el lunes.`}
            </p>
          </>
        )}
      </div>

      {mostrado && estado.dePrueba && (
        <Boton variante="club" onClick={otraVez}>
          Girar otra vez
        </Boton>
      )}

      {!mostrado && (
        <Boton variante="club" onClick={() => void girar()} disabled={!estado.disponible || fase !== 'lista'}>
          {fase === 'pidiendo' || fase === 'girando'
            ? 'Girando…'
            : estado.disponible
              ? 'Girar la ruleta'
              : llego
                ? 'La ruleta no está disponible'
                : `Te ${faltan === 1 ? 'falta 1 entrenamiento' : `faltan ${faltan} entrenamientos`}`}
        </Boton>
      )}
      {error && (
        <p role="alert" className="text-center text-sm font-semibold text-club-texto">
          {error}
        </p>
      )}

      <section aria-label="Lo que puede salir" className="w-full max-w-sm">
        <h3 className="text-sm font-semibold">Lo que puede salir</h3>
        <ul className="m-0 mt-2 grid list-none grid-cols-1 gap-1 p-0 text-sm min-[420px]:grid-cols-2">
          {PREMIOS_DISTINTOS.map((p) => (
            <li key={`${p.tipo}-${p.id}`} className="flex min-h-8 items-center gap-2">
              <MiniaturaDePremio premio={p} />
              <span className="min-w-0">{nombreDePremio(p)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-gris">Siempre sale algo: si te toca algo que ya tenés, te llevás otro premio.</p>
      </section>

      {/* El confetti cae sobre todo el bloque, sin tapar los toques. */}
      <canvas ref={lienzo} aria-hidden className="pointer-events-none absolute inset-0 size-full" />
    </div>
  );
}

function MiniaturaDePremio({ premio }: { premio: PremioDeLaRuleta }) {
  const clase = 'inline-flex size-7 shrink-0 items-center justify-center rounded-[4px]';
  if (premio.tipo === 'puntos') {
    return (
      <span aria-hidden className={`${clase} bg-negro font-titulo text-sm font-bold text-sobre-negro`}>
        +{PUNTOS_POR_MOTIVO.ruleta}
      </span>
    );
  }
  if (premio.tipo === 'sticker') {
    const sticker = stickerPorId(premio.id);
    return sticker ? <img src={sticker.imageUrl} alt="" className={`${clase} object-contain`} draggable={false} /> : <span aria-hidden className={clase} />;
  }
  return <span aria-hidden className={`${clase} border border-linea ${fondoPorId(premio.id)?.clase ?? ''}`} />;
}

/** «2 de 3 entrenamientos», con una marca por entrenamiento: así se ve cuánto falta sin leer números. */
function Avance({ entrenamientos, meta }: { entrenamientos: number; meta: number }) {
  const hechos = Math.min(entrenamientos, meta);
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden className="flex gap-1.5">
        {Array.from({ length: meta }, (_, i) => (
          <span key={i} className={`size-3 rounded-full border-2 ${i < hechos ? 'border-club bg-club' : 'border-borde-control bg-transparent'}`} />
        ))}
      </span>
      <span className="text-sm font-semibold tabular-nums">
        {entrenamientos > meta ? `${entrenamientos} entrenamientos esta semana` : `${entrenamientos} de ${meta} entrenamientos`}
      </span>
    </div>
  );
}
