import { useEffect, useId, useState, type ReactNode } from 'react';
import { MotionConfig } from 'motion/react';
import type { HitoDeCarta, ReconocimientoPropio } from '../../datos/repositorio';
import { CartaDeJugador } from '../../vitrina/CartaDeJugador';
import { STICKERS } from '../../vitrina/catalogo';
import { DorsoDeCarta } from '../../vitrina/DorsoDeCarta';
import { EscenarioDeCarta } from '../../vitrina/EscenarioDeCarta';
import { JUGADOR_DE_PRUEBA } from '../../vitrina/datosDePrueba';
import { ATRIBUTOS, type Atributos } from '../../vitrina/ovr';
import { CORTES_DE_CALIDAD, calidadDeOvr, nombreDeEscalon, type CalidadConDivision } from '../../vitrina/rareza';
import { reflectoresDeEscalon } from '../../vitrina/reflectores';
import { aplicarTema, leerTema, type Tema } from '../../tema';

// Sólo en desarrollo: rutas.tsx registra /dev/vitrina con `import.meta.env.DEV`, así el armado de producción ni lo
// trae. Todo es inventado (datosDePrueba.ts): no pasa por el repositorio ni toca la red.

const CAMPO = 'min-h-11 w-full rounded-[0.375rem] border border-linea bg-sup px-2 text-sm text-tinta';

// Un OVR apenas arriba de cada corte: muestra el escalón recién alcanzado, el caso que más se va a ver. El escalón
// sale de calidadDeOvr, la misma cuenta que la carta, así el título no puede contradecir al bisel.
const ESCALONES = CORTES_DE_CALIDAD.map(({ desde }) => ({ escalon: calidadDeOvr(desde + 2) as CalidadConDivision, ovr: desde + 2 }));

// Suman 0: el promedio (el OVR) queda justo en el elegido. Debajo de 45 van planos, para no caer bajo el piso de 40.
const DESVIOS = [3, -2, 2, -3, 1, -1];
function atributosDeOvr(ovr: number): Atributos {
  return Object.fromEntries(ATRIBUTOS.map((a, i) => [a, Math.min(99, ovr + (ovr >= 45 ? DESVIOS[i]! : 0))])) as Atributos;
}

// Los hitos del dorso: un escalón por semana, desde Bronce I hasta el elegido (como si hubiera subido de a uno).
const hitosHasta = (indice: number): HitoDeCarta[] =>
  ESCALONES.slice(0, indice + 1).map(({ escalon, ovr }, i) => ({
    lunes: new Date(Date.UTC(2026, 2, 2 + i * 14)).toISOString().slice(0, 10),
    ovr,
    calidad: escalon.calidad,
    division: escalon.division,
  }));

const MEDALLAS_DE_PRUEBA: ReconocimientoPropio[] = [
  { fecha: '2026-11-20', tipo: 'esfuerzo', mensaje: null },
  { fecha: '2026-11-13', tipo: 'esfuerzo', mensaje: null },
  { fecha: '2026-11-06', tipo: 'defensa', mensaje: null },
  { fecha: '2026-10-30', tipo: 'companerismo', mensaje: null },
];

// Una silueta propia (no es un menor real): alcanza para ver cómo queda la foto entre el fondo y el HUD.
const FOTO_DE_PRUEBA = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240"><circle cx="100" cy="78" r="44" fill="#d9c7b4"/><path d="M28 240c4-62 34-96 72-96s68 34 72 96z" fill="#1c1917"/><path d="M70 150h60l-8 90H78z" fill="#e30613"/></svg>',
)}`;

/** Un control que llega en una task siguiente: se ve, pero apagado y con el aviso. */
function Pendiente({ children }: { children: ReactNode }) {
  return (
    <button
      type="button"
      disabled
      className="flex min-h-11 w-full cursor-not-allowed items-center justify-between gap-2 rounded-[0.375rem] border border-dashed border-linea px-2 text-left text-sm text-gris"
    >
      <span>{children}</span>
      <span className="font-mono text-[0.6875rem] tracking-wide uppercase">próxima task</span>
    </button>
  );
}

function Casilla({ etiqueta, activo, alCambiar }: { etiqueta: string; activo: boolean; alCambiar: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm">
      <input type="checkbox" className="size-4 accent-[var(--club)]" checked={activo} onChange={(e) => alCambiar(e.target.checked)} />
      {etiqueta}
    </label>
  );
}

/**
 * El sandbox de la carta: un panel flotante cambia escalón, tema, foto, vivo/estático, movimiento reducido, mérito y giro para ver
 * cada combinación sin datos reales. Los controles de las tasks siguientes (escenario, sobre, ruleta)
 * ya están, apagados, para que el panel no cambie de forma task a task.
 */
export function SandboxDeVitrina() {
  const id = useId();
  const [indice, setIndice] = useState(0);
  const [tema, setTema] = useState<Tema>(leerTema);
  const [conFoto, setConFoto] = useState(true);
  const [vivo, setVivo] = useState(true);
  // MotionConfig sólo alcanza a quien lee `useReducedMotionConfig`: las piezas nuevas tienen que leer ese, no el del sistema.
  const [reducido, setReducido] = useState(false);
  const [conMerito, setConMerito] = useState(false);
  const [girada, setGirada] = useState(false);
  const [dorsoVacio, setDorsoVacio] = useState(false);

  // El tema va en <html>, como en la app: las hojas se dibujan en <body> y lo heredan. Al salir, vuelve el guardado.
  useEffect(() => {
    aplicarTema(tema);
  }, [tema]);
  useEffect(() => () => aplicarTema(leerTema()), []);

  const { escalon, ovr } = ESCALONES[indice]!;
  const jugador = { ...JUGADOR_DE_PRUEBA, atributos: atributosDeOvr(ovr) };

  return (
    <MotionConfig reducedMotion={reducido ? 'always' : 'user'}>
      <div className="portal-jugador min-h-svh overflow-x-hidden px-4 pt-6 pb-[60svh] md:pr-[22rem] md:pb-10">
        <header className="mx-auto mb-4 w-full max-w-md">
          <p className="font-mono text-xs tracking-wide text-gris uppercase">Sandbox · sólo en desarrollo</p>
          <h1 className="text-xl font-bold">{nombreDeEscalon(escalon)} · OVR {ovr}</h1>
        </header>
        <div className="mx-auto w-full max-w-md">
          <EscenarioDeCarta
            reflectores={reflectoresDeEscalon(escalon.calidad, escalon.division)}
            carta={
              <CartaDeJugador
                jugador={jugador}
                foto={conFoto ? FOTO_DE_PRUEBA : null}
                vivo={vivo}
                merito={conMerito ? 'mano-caliente' : null}
                dorso={
                  <DorsoDeCarta
                    ovr={ovr}
                    racha={dorsoVacio ? null : 4}
                    puntos={dorsoVacio ? null : 120}
                    reconocimientos={dorsoVacio ? [] : MEDALLAS_DE_PRUEBA}
                    hitos={dorsoVacio ? [] : hitosHasta(indice)}
                    sticker={dorsoVacio ? null : STICKERS[0]}
                  />
                }
                girada={girada}
                alGirar={() => setGirada(!girada)}
                className="h-full"
              />
            }
          />
        </div>

        <details
          open
          className="fixed inset-x-2 bottom-2 z-30 max-h-[55svh] overflow-auto rounded-[0.6875rem] border border-linea bg-sup p-3 shadow-sm md:inset-x-auto md:top-4 md:right-4 md:bottom-auto md:max-h-[calc(100svh-2rem)] md:w-80"
        >
          <summary className="min-h-11 cursor-pointer font-semibold">Panel de pruebas</summary>
          <div className="mt-2 flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-escalon`} className="text-sm font-semibold">Escalón</label>
              <select id={`${id}-escalon`} className={CAMPO} value={indice} onChange={(e) => setIndice(Number.parseInt(e.target.value, 10))}>
                {ESCALONES.map((e, i) => (
                  <option key={i} value={i}>{nombreDeEscalon(e.escalon)} ({e.ovr})</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-tema`} className="text-sm font-semibold">Tema</label>
              <select id={`${id}-tema`} className={CAMPO} value={tema} onChange={(e) => setTema(e.target.value as Tema)}>
                <option value="claro">Claro crema</option>
                <option value="oscuro">Oscuro #121212</option>
              </select>
            </div>
            <Casilla etiqueta="Con foto" activo={conFoto} alCambiar={setConFoto} />
            <Casilla etiqueta="Carta viva (tilt y brillos)" activo={vivo} alCambiar={setVivo} />
            <Casilla etiqueta="Forzar movimiento reducido" activo={reducido} alCambiar={setReducido} />
            <hr className="border-linea" />
            <Casilla etiqueta="Mérito «Mano Caliente»" activo={conMerito} alCambiar={setConMerito} />
            <Casilla etiqueta="Dar vuelta" activo={girada} alCambiar={setGirada} />
            <Casilla etiqueta="Dorso vacío (sin hitos ni medallas)" activo={dorsoVacio} alCambiar={setDorsoVacio} />
            <Pendiente>Fondo y slots del escenario</Pendiente>
            <Pendiente>Abrir sobre de A → B</Pendiente>
            <Pendiente>Girar → gajo N</Pendiente>
          </div>
        </details>
      </div>
    </MotionConfig>
  );
}
