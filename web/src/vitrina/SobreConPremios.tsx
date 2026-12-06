import { useEffect, useRef, useState } from 'react';
import { animate, motion, useMotionValue, useTransform } from 'motion/react';
import { Award, ChevronsRight, Sparkles } from 'lucide-react';
import { Boton } from '../components/ui/button';
import { mensajeDeError } from '../datos/errores';
import type { CalidadDeSobre, PremioDeSobre } from '../datos/repositorio';
import { cn } from '../lib/cn';
import { assetUrl } from './assets';
import { frenarConfeti, lanzarConfeti } from './confeti';
import { ImagenConFallback } from './ImagenConFallback';
import { NOMBRE_DE_RAREZA } from './rareza';
import {
  ASPECTO_DEL_SOBRE,
  COLOR_DE_DESTELLO,
  FRACCION_DE_TIRA,
  NOMBRE_DE_RAREZA_DE_ITEM,
  esPremioEspecial,
  premioParaMostrar,
} from './premiosDeSobre';
import { useMovimientoReducido } from './useMovimientoReducido';

export type ResultadoDeSobre = { premios: PremioDeSobre[]; conSuerte: boolean };

// Pasado este tanto del ancho, soltar la tira la despega; antes, vuelve con resorte.
const UMBRAL_DE_DESPEGUE = 0.45;
// Lo que dura el vuelo de la tira + el destello + la bajada del cuerpo, antes de que aparezcan las cartas.
const MS_DE_APERTURA = 700;
// Entre carta y carta con «Revelar todas»: se dan vuelta en cascada, no las tres juntas.
const MS_ENTRE_CARTAS = 180;

const RECORTE_DE_TIRA = `inset(0 0 ${(1 - FRACCION_DE_TIRA) * 100}% 0)`;
const RECORTE_DE_CUERPO = `inset(${FRACCION_DE_TIRA * 100}% 0 0 0)`;

const COLOR_DE_RAREZA: Record<PremioDeSobre['rareza'], string> = {
  comun: 'text-gris',
  raro: 'text-[#4AA3FF]',
  epico: 'text-[#B57BFF]',
  legendario: 'text-[#F2C14E]',
};
const BORDE_DE_RAREZA: Record<PremioDeSobre['rareza'], string> = {
  comun: 'border-linea',
  raro: 'border-[#4AA3FF]/70',
  epico: 'border-[#B57BFF] shadow-[0_0_18px_rgba(181,123,255,.45)]',
  legendario: 'border-[#F2C14E] shadow-[0_0_22px_rgba(242,193,78,.55)]',
};

const colorDeClub = () => getComputedStyle(document.documentElement).getPropertyValue('--club').trim() || '#E30613';
const colorDeDestello = (calidad: CalidadDeSobre) => (COLOR_DE_DESTELLO[calidad] === 'club' ? colorDeClub() : COLOR_DE_DESTELLO[calidad]);

type Fase = 'cerrado' | 'abriendo' | 'abierto' | 'error';

const espera = (ms: number) => new Promise<void>((listo) => setTimeout(listo, ms));

/**
 * La apertura de un sobre con premios: la imagen real del sobre partida en dos capas por `clip-path` (la tira de
 * arriba y el cuerpo). Arrastrar la tira hacia la derecha o tocar ABRIR la despega volando, destella el color de la
 * calidad, baja el cuerpo y quedan 3 cartas boca abajo que se dan vuelta de a una (o todas). El sorteo es de la base:
 * este componente sólo llama a `abrir` y cuenta lo que salió, así sirve igual para el sobre de verdad y el de prueba.
 * Con movimiento reducido no hay vuelo, destello ni giro: todo entra con un fundido.
 */
export function SobreConPremios({
  calidad,
  abrir,
  alCerrar,
}: {
  calidad: CalidadDeSobre;
  abrir: () => Promise<ResultadoDeSobre>;
  alCerrar: () => void;
}) {
  const reducido = useMovimientoReducido();
  const [fase, setFase] = useState<Fase>('cerrado');
  const [resultado, setResultado] = useState<ResultadoDeSobre | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [vueltas, setVueltas] = useState<boolean[]>([]);
  const [retrasos, setRetrasos] = useState<number[]>([]);
  const [anuncio, setAnuncio] = useState('');
  const sobre = useRef<HTMLDivElement>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const x = useMotionValue(0);
  // La tira se tuerce a medida que se arrastra, como un papel que se despega de un lado.
  const giro = useTransform(x, [0, 240], [0, 10]);
  // «Sobre Rojinegro» se lee solo; los metales llevan «de» («Sobre de Oro»), como en el arte.
  const titulo = calidad === 'club' ? `Sobre ${NOMBRE_DE_RAREZA[calidad]}` : `Sobre de ${NOMBRE_DE_RAREZA[calidad]}`;

  useEffect(() => () => frenarConfeti(lienzo.current), []);

  const despegar = async () => {
    if (fase !== 'cerrado') return;
    setFase('abriendo');
    setError(null);
    if (!reducido) {
      const ancho = sobre.current?.offsetWidth ?? 240;
      void animate(x, ancho * 1.4, { duration: 0.45, ease: 'easeIn' });
    }
    try {
      const [r] = await Promise.all([abrir(), espera(reducido ? 0 : MS_DE_APERTURA)]);
      setResultado(r);
      setVueltas(r.premios.map(() => false));
      setRetrasos(r.premios.map(() => 0));
      setFase('abierto');
    } catch (e) {
      x.set(0);
      setError(mensajeDeError(e, 'No se pudo abrir el sobre.'));
      setFase('error');
    }
  };

  const alSoltar = () => {
    const ancho = sobre.current?.offsetWidth ?? 0;
    if (ancho > 0 && x.get() >= ancho * UMBRAL_DE_DESPEGUE) void despegar();
    else void animate(x, 0, { type: 'spring', stiffness: 520, damping: 32 });
  };

  const festejar = (p: PremioDeSobre) => {
    if (reducido || !esPremioEspecial(p) || !lienzo.current) return;
    const colores = p.rareza === 'legendario' ? ['#F2C14E', '#FFF6DA', colorDeClub()] : ['#B57BFF', '#4AA3FF', '#FFF6DA'];
    void lanzarConfeti(lienzo.current, colores);
  };

  const darVuelta = (indices: number[]) => {
    if (!resultado) return;
    const nuevas = indices.filter((i) => !vueltas[i]);
    if (nuevas.length === 0) return;
    setVueltas((v) => v.map((dada, i) => dada || nuevas.includes(i)));
    setRetrasos((r) => r.map((s, i) => (nuevas.includes(i) && !reducido ? (nuevas.indexOf(i) * MS_ENTRE_CARTAS) / 1000 : s)));
    setAnuncio(
      nuevas
        .map((i) => {
          const p = resultado.premios[i]!;
          const { nombre: n, clase } = premioParaMostrar(p);
          const extras = [p.variante === 'holo' ? 'holo' : '', p.repetido ? `repetido, más ${p.puntos} puntos` : ''].filter(Boolean);
          return `${clase} ${n}, ${NOMBRE_DE_RAREZA_DE_ITEM[p.rareza]}${extras.length ? `, ${extras.join(', ')}` : ''}.`;
        })
        .join(' '),
    );
    const especial = nuevas.map((i) => resultado.premios[i]!).find(esPremioEspecial);
    // El festejo sale cuando la carta ya mostró la cara, no en el medio del giro.
    if (especial) setTimeout(() => festejar(especial), reducido ? 0 : 450 + MS_ENTRE_CARTAS * (nuevas.length - 1));
  };

  const todasDadas = vueltas.length > 0 && vueltas.every(Boolean);

  return (
    // `overflow-clip` (no `hidden`): recorta el vuelo de la tira y el destello sin volverse un contenedor con scroll.
    <div data-movimiento={reducido ? 'reducido' : 'completo'} className="relative flex w-full flex-col items-center gap-4 overflow-clip">
      <canvas ref={lienzo} aria-hidden className="pointer-events-none absolute inset-0 z-20 size-full" />

      {fase !== 'abierto' ? (
        <>
          <p className="font-titulo text-2xl leading-none font-semibold">{titulo}</p>
          <div ref={sobre} className="relative w-56 select-none" style={{ aspectRatio: ASPECTO_DEL_SOBRE }}>
            {/* El cuerpo: en la apertura baja y se apaga, como si se hundiera para dejar salir las cartas. */}
            <motion.div
              className="absolute inset-0"
              style={{ clipPath: RECORTE_DE_CUERPO }}
              animate={fase === 'abriendo' ? (reducido ? { opacity: 0 } : { y: '18%', opacity: 0 }) : { y: 0, opacity: 1 }}
              transition={{ duration: reducido ? 0.25 : 0.4, delay: reducido ? 0 : 0.3, ease: 'easeIn' }}
            >
              <ImagenConFallback src={assetUrl('sobre', calidad)} nombre={titulo} className="pointer-events-none size-full" />
            </motion.div>
            {/* La tira: la misma imagen, recortada arriba. Es lo único que se arrastra. */}
            <motion.div
              data-tira
              aria-hidden
              className={cn('absolute inset-0', !reducido && fase === 'cerrado' && 'cursor-grab active:cursor-grabbing')}
              style={{ clipPath: RECORTE_DE_TIRA, x, rotate: giro, transformOrigin: `0% ${FRACCION_DE_TIRA * 100}%` }}
              drag={fase === 'cerrado' && !reducido ? 'x' : false}
              dragConstraints={{ left: 0 }}
              dragElastic={0}
              dragMomentum={false}
              onDragEnd={alSoltar}
              animate={fase === 'abriendo' ? (reducido ? { opacity: 0 } : { y: -70, opacity: 0 }) : { y: 0, opacity: 1 }}
              transition={{ duration: reducido ? 0.25 : 0.45, ease: 'easeIn' }}
            >
              {/* Sin eventos en la imagen: el arrastre nativo de un <img> le ganaría al de motion. */}
              <ImagenConFallback src={assetUrl('sobre', calidad)} nombre="" className="pointer-events-none size-full" />
            </motion.div>
            {!reducido && fase === 'cerrado' && (
              <span
                aria-hidden
                className="pointer-events-none absolute right-2 flex items-center gap-1 font-mono text-[0.6875rem] tracking-wide text-white uppercase drop-shadow"
                style={{ top: `${FRACCION_DE_TIRA * 100 + 1}%` }}
              >
                Deslizá
                <ChevronsRight className="size-4" />
              </span>
            )}
            {!reducido && fase === 'abriendo' && (
              <motion.span
                data-destello
                aria-hidden
                className="pointer-events-none absolute -inset-8 rounded-full"
                style={{ background: `radial-gradient(circle at 50% ${FRACCION_DE_TIRA * 100}%, ${colorDeDestello(calidad)} 0%, transparent 65%)` }}
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: [0, 1, 0], scale: [0.6, 1.3, 1.5] }}
                transition={{ duration: 0.6, ease: 'easeOut' }}
              />
            )}
          </div>
          {fase === 'error' && error ? (
            <p role="alert" className="text-center text-sm text-club">
              {error}
            </p>
          ) : null}
          <Boton
            onClick={() => {
              if (fase === 'error') setFase('cerrado');
              else void despegar();
            }}
            disabled={fase === 'abriendo'}
          >
            {fase === 'error' ? 'Reintentar' : 'Abrir'}
          </Boton>
        </>
      ) : (
        resultado && (
          <>
            <p className="font-titulo text-2xl leading-none font-semibold">Tus premios</p>
            {resultado.conSuerte && (
              <p className="rounded-full border border-[#B57BFF]/60 px-3 py-1 text-xs font-semibold text-[#B57BFF]">Con Suerte Épica x2</p>
            )}
            <ul className="grid w-full max-w-sm grid-cols-3 gap-3">
              {resultado.premios.map((p, i) => (
                <li key={i}>
                  <CartaDePremio premio={p} indice={i} dada={vueltas[i] ?? false} retraso={retrasos[i] ?? 0} reducido={reducido} alDarVuelta={() => darVuelta([i])} />
                </li>
              ))}
            </ul>
            <p aria-live="polite" className="sr-only">
              {anuncio}
            </p>
            {todasDadas ? (
              <Boton variante="secundario" onClick={alCerrar}>
                Listo
              </Boton>
            ) : (
              <Boton variante="secundario" onClick={() => darVuelta(resultado.premios.map((_, i) => i))}>
                Revelar todas
              </Boton>
            )}
          </>
        )
      )}
    </div>
  );
}

function CartaDePremio({
  premio,
  indice,
  dada,
  retraso,
  reducido,
  alDarVuelta,
}: {
  premio: PremioDeSobre;
  indice: number;
  dada: boolean;
  /** Segundos de espera antes de girar: con «Revelar todas» van en cascada. */
  retraso: number;
  reducido: boolean;
  alDarVuelta: () => void;
}) {
  const { nombre, clase, imagen } = premioParaMostrar(premio);
  const especial = esPremioEspecial(premio);
  const holo = premio.variante === 'holo';

  const dorso = (
    <button
      type="button"
      onClick={alDarVuelta}
      aria-label={`Dar vuelta la carta ${indice + 1}`}
      className="grid size-full place-items-center rounded-tarjeta border border-linea bg-sup-2 font-titulo text-3xl text-gris outline-offset-2 focus-visible:outline-2 focus-visible:outline-tinta"
    >
      <span aria-hidden>?</span>
    </button>
  );

  const cara = (
    <div
      data-premio={premio.id}
      className={cn(
        'flex size-full flex-col items-center gap-1 overflow-hidden rounded-tarjeta border-2 bg-sup p-1.5 text-center',
        BORDE_DE_RAREZA[premio.rareza],
        holo && 'ring-1 ring-white/60',
      )}
    >
      <div className="grid aspect-square w-3/4 shrink-0 place-items-center">
        {imagen ? (
          <ImagenConFallback
            src={imagen}
            nombre={nombre}
            className={cn('size-full rounded-[0.375rem]', premio.tipo === 'sticker' ? 'object-contain' : 'object-cover')}
          />
        ) : (
          <Award aria-hidden className={cn('size-2/3', COLOR_DE_RAREZA[premio.rareza])} strokeWidth={1.5} />
        )}
      </div>
      <p className="text-[0.625rem] tracking-wide text-gris uppercase">{clase}</p>
      <p className="line-clamp-2 text-xs leading-tight font-semibold">{nombre}</p>
      <p className={cn('text-[0.625rem] font-semibold tracking-wide uppercase', COLOR_DE_RAREZA[premio.rareza])}>
        {NOMBRE_DE_RAREZA_DE_ITEM[premio.rareza]}
        {holo && (
          <>
            {/* Holo con el ícono de destellos de lucide: el portal del jugador no lleva emojis (sinEmojis.test.ts). */}
            <Sparkles aria-hidden data-holo className="ml-0.5 inline size-3 align-[-2px]" />
            <span className="sr-only"> holo</span>
          </>
        )}
      </p>
      {premio.repetido && <p className="mt-auto text-[0.625rem] leading-tight text-gris">Repetido +{premio.puntos} pts</p>}
    </div>
  );

  // Movimiento reducido: el dorso se va y la cara entra con un fundido, sin giro.
  if (reducido) {
    return (
      <div className="aspect-[3/4.6] w-full">
        {dada ? (
          <motion.div className="size-full" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}>
            {cara}
          </motion.div>
        ) : (
          dorso
        )}
      </div>
    );
  }

  return (
    <div className="aspect-[3/4.6] w-full" style={{ perspective: 800 }}>
      <motion.div
        className="relative size-full"
        style={{ transformStyle: 'preserve-3d' }}
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0, rotateY: dada ? 180 : 0, scale: dada && especial ? [1, 1.08, 1] : 1 }}
        transition={{ duration: 0.45, ease: 'easeOut', delay: dada ? retraso : indice * 0.08 }}
      >
        <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden' }}>
          {!dada && dorso}
        </div>
        <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}>
          {/* La cara no está en el DOM hasta darse vuelta: sin spoilers para quien inspecciona o usa lector. */}
          {dada && cara}
        </div>
      </motion.div>
    </div>
  );
}
