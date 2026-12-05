import { useEffect, useId, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { ENTRENAMIENTOS_PARA_GIRAR, FONDOS_INICIALES, STICKERS_INICIALES } from '@datos/coleccion.js';
import type { CalidadDeSobre, PremioDeSobre, EscenarioDelJugador, EstadoDeRuleta, HitoDeCarta, MiColeccion, ReconocimientoPropio } from '../../datos/repositorio';
import { CartaDeJugador } from '../../vitrina/CartaDeJugador';
import { FONDOS, STICKERS, fondoPorId, stickerPorId } from '../../vitrina/catalogo';
import { DorsoDeCarta } from '../../vitrina/DorsoDeCarta';
import { EscenarioDeCarta } from '../../vitrina/EscenarioDeCarta';
import { EditorDeEscenario } from '../../vitrina/EditorDeEscenario';
import { RuletaSemanal } from '../../vitrina/RuletaSemanal';
import { GAJOS, etiquetaDeGajo, premioDelGajo as premioDeEjemplo } from '../../vitrina/ruleta';
import { SobreDeSubida } from '../../vitrina/SobreDeSubida';
import { SobreConPremios } from '../../vitrina/SobreConPremios';
import { Hoja } from '../../components/ui/sheet';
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

// «Desbloquear todos»: se tiene todo, así se prueba cualquier fondo y sticker, también los que sólo da la ruleta o un
// logro. Sin eso, lo de cualquier jugador que arranca: los comunes, y el resto con candado en el cajón.
// Con algunos en holo (de la NBA y del club), para ver el foil en el cajón y elegir la versión al pegar.
const TODA_LA_COLECCION = { stickers: STICKERS.map((s) => s.id), fondos: FONDOS.map((f) => f.id), holo: ['jumpman', 'lakers', 'bulls', 'trofeo-nba', 'corona', 'bandera'] };
const COLECCION_INICIAL = { stickers: [...STICKERS_INICIALES], fondos: [...FONDOS_INICIALES] };

// Un escenario armado a mano para arrancar: asoman detrás del escudo, en las esquinas y arriba.
const ESCENARIO_DE_PRUEBA: EscenarioDelJugador = {
  fondo: null,
  carta: 'escudo-clasico',
  stickers: [
    { instanceId: 'd-1', stickerId: 'bandera', xPct: 13.5, yPct: 17, rotation: -12, scale: 1.1, zIndex: 1 },
    { instanceId: 'd-2', stickerId: 'glorioso', xPct: 86, yPct: 79, rotation: 8, scale: 1.15, zIndex: 2 },
    { instanceId: 'd-3', stickerId: 'adentro', xPct: 88.5, yPct: 22, rotation: 10, scale: 1, zIndex: 3 },
    { instanceId: 'd-4', stickerId: 'nob-1903', xPct: 12, yPct: 84, rotation: -6, scale: 1, zIndex: 4 },
    { instanceId: 'd-5', stickerId: 'jumpman', xPct: 87, yPct: 50, rotation: 6, scale: 1.1, zIndex: 5, variante: 'holo' },
    { instanceId: 'd-6', stickerId: 'lakers', xPct: 13, yPct: 50, rotation: -8, scale: 1.1, zIndex: 6 },
  ],
};
// Lo que «devuelve la base» al abrir un sobre del sandbox: uno de cada tipo, con un holo y un repetido para ver todo.
const PREMIOS_DE_PRUEBA: PremioDeSobre[] = [
  { tipo: 'sticker', id: 'volcada', variante: 'normal', rareza: 'raro', repetido: false, puntos: 0 },
  { tipo: 'titulo', id: 'clutch', variante: 'normal', rareza: 'epico', repetido: false, puntos: 0 },
  { tipo: 'sticker', id: 'corona', variante: 'holo', rareza: 'legendario', repetido: true, puntos: 40 },
];
const PREMIOS_COMUNES: PremioDeSobre[] = [
  { tipo: 'sticker', id: 'triple', variante: 'normal', rareza: 'comun', repetido: false, puntos: 0 },
  { tipo: 'fondo_carta', id: 'fuego', variante: 'normal', rareza: 'raro', repetido: false, puntos: 0 },
  { tipo: 'fondo', id: 'estadio', variante: 'normal', rareza: 'raro', repetido: true, puntos: 10 },
];
const CALIDADES_DE_SOBRE: CalidadDeSobre[] = ['bronce', 'plata', 'oro', 'club', 'leyenda'];

const porId = (id: string | null) => (id ? (stickerPorId(id) ?? null) : null);

function SelectorDeSticker({ id, etiqueta, valor, alCambiar }: { id: string; etiqueta: string; valor: string | null; alCambiar: (v: string | null) => void }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-semibold">{etiqueta}</label>
      <select id={id} className={CAMPO} value={valor ?? ''} onChange={(e) => alCambiar(e.target.value || null)}>
        <option value="">Vacío</option>
        {STICKERS.map((s) => (
          <option key={s.id} value={s.id}>{s.nombre}</option>
        ))}
      </select>
    </div>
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
 * El sandbox de la carta: un panel flotante cambia escalón, tema, foto, vivo/estático, movimiento reducido, mérito, giro y escenario para ver
 * cada combinación sin datos reales, más el sobre de subida y la ruleta (con el gajo que «devuelve la base» elegido a mano).
 */
export function SandboxDeVitrina() {
  const id = useId();
  const [indice, setIndice] = useState(0);
  const [tema, setTema] = useState<Tema>(leerTema);
  const [conFoto, setConFoto] = useState(true);
  const [vivo, setVivo] = useState(true);
  // MotionConfig sólo alcanza a quien lee `useMovimientoReducido` (vitrina/useMovimientoReducido.ts), que junta el forzado y el del sistema.
  const [reducido, setReducido] = useState(false);
  const [conMerito, setConMerito] = useState(false);
  const [girada, setGirada] = useState(false);
  const [dorsoVacio, setDorsoVacio] = useState(false);
  const [escenario, setEscenario] = useState<EscenarioDelJugador>(ESCENARIO_DE_PRUEBA);
  const [personalizando, setPersonalizando] = useState(false);
  const [todoDesbloqueado, setTodoDesbloqueado] = useState(true);
  const [conSobre, setConSobre] = useState(false);
  const [sobreDePremios, setSobreDePremios] = useState<CalidadDeSobre | null>(null);
  const [calidadDeSobre, setCalidadDeSobre] = useState<CalidadDeSobre>('oro');
  const [premiosEspeciales, setPremiosEspeciales] = useState(true);
  const [conSuerte, setConSuerte] = useState(false);
  // La ruleta: el gajo que «decide la base», cuántos entrenamientos lleva y si ya giró. Cambiar algo la arranca de cero.
  const [gajo, setGajo] = useState(5);
  const [entrenamientos, setEntrenamientos] = useState(ENTRENAMIENTOS_PARA_GIRAR);
  const [yaGirada, setYaGirada] = useState(false);
  const [vueltaDeRuleta, setVueltaDeRuleta] = useState(0);
  const premioDelGajo = premioDeEjemplo(GAJOS[gajo]!);
  const estadoDeRuleta: EstadoDeRuleta = {
    disponible: !yaGirada && entrenamientos >= ENTRENAMIENTOS_PARA_GIRAR,
    entrenamientos,
    meta: ENTRENAMIENTOS_PARA_GIRAR,
    lunes: '2026-11-30',
    resultado: yaGirada ? { gajo, premio: premioDelGajo } : null,
  };
  const coleccion: MiColeccion = { ...(todoDesbloqueado ? TODA_LA_COLECCION : COLECCION_INICIAL), escenario };

  // El tema va en <html>, como en la app: las hojas se dibujan en <body> y lo heredan. Al salir, vuelve el guardado.
  useEffect(() => {
    aplicarTema(tema);
  }, [tema]);
  useEffect(() => () => aplicarTema(leerTema()), []);

  const { escalon, ovr } = ESCALONES[indice]!;
  const jugador = { ...JUGADOR_DE_PRUEBA, atributos: atributosDeOvr(ovr) };
  const reflectores = reflectoresDeEscalon(escalon.calidad, escalon.division);
  // El sobre va del escalón anterior al elegido (A → B): el cruce más chico posible, el que más se va a ver.
  const anterior = indice > 0 ? ESCALONES[indice - 1]! : null;
  const carta = (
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
          sticker={dorsoVacio ? null : porId(escenario.carta)}
        />
      }
      girada={girada}
      alGirar={() => setGirada(!girada)}
      className="h-full"
    />
  );

  return (
    <MotionConfig reducedMotion={reducido ? 'always' : 'user'}>
      <div className="portal-jugador min-h-svh overflow-x-hidden px-4 pt-6 pb-[60svh] md:pr-[22rem] md:pb-10">
        <header className="mx-auto mb-4 w-full max-w-md">
          <p className="font-mono text-xs tracking-wide text-gris uppercase">Sandbox · sólo en desarrollo</p>
          <h1 className="text-xl font-bold">{nombreDeEscalon(escalon)} · OVR {ovr}</h1>
        </header>
        <div className="mx-auto w-full max-w-md">
          {personalizando ? (
            <EditorDeEscenario
              coleccion={coleccion}
              reflectores={reflectores}
              carta={carta}
              // Guarda al toque, sin red: el editor es el mismo que en Tu Carrera.
              alGuardar={async (elegido) => setEscenario(elegido)}
              alTerminar={() => setPersonalizando(false)}
            />
          ) : (
            <EscenarioDeCarta reflectores={reflectores} fondo={escenario.fondo ? fondoPorId(escenario.fondo) : null} stickers={escenario.stickers} carta={carta} />
          )}
        </div>

        <section aria-labelledby={`${id}-ruleta`} className="mx-auto mt-8 flex w-full max-w-md flex-col gap-3">
          <h2 id={`${id}-ruleta`} className="font-titulo text-2xl leading-none font-semibold">Ruleta de la semana</h2>
          <RuletaSemanal
            key={`${vueltaDeRuleta}-${gajo}-${entrenamientos}-${yaGirada}`}
            estado={estadoDeRuleta}
            // Una espera corta, como la de la red: el giro arranca recién con el gajo en la mano.
            alGirar={() => new Promise((listo) => setTimeout(() => listo({ gajo, premio: premioDelGajo, yaGirada: false }), 400))}
          />
        </section>

        {anterior && (
          <SobreDeSubida
            abierto={conSobre}
            desde={anterior.ovr}
            hasta={ovr}
            carta={<CartaDeJugador jugador={jugador} foto={conFoto ? FOTO_DE_PRUEBA : null} />}
            alCerrar={() => setConSobre(false)}
          />
        )}

        <Hoja abierta={sobreDePremios !== null} alCambiar={(a) => !a && setSobreDePremios(null)} titulo="Abrir sobre" descripcion="Un sobre con 3 premios." etiquetaCerrar="Cerrar el sobre">
          {sobreDePremios && (
            <div className="px-4 pt-12 pb-6">
              <SobreConPremios
                calidad={sobreDePremios}
                // Una espera corta, como la de la red.
                abrir={() =>
                  new Promise((listo) => setTimeout(() => listo({ premios: premiosEspeciales ? PREMIOS_DE_PRUEBA : PREMIOS_COMUNES, conSuerte }), 300))
                }
                alCerrar={() => setSobreDePremios(null)}
              />
            </div>
          )}
        </Hoja>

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
            <hr className="border-linea" />
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-fondo`} className="text-sm font-semibold">Fondo del escenario</label>
              <select id={`${id}-fondo`} className={CAMPO} value={escenario.fondo ?? ''} onChange={(e) => setEscenario({ ...escenario, fondo: e.target.value || null })}>
                <option value="">Sin fondo (sólo reflectores)</option>
                {FONDOS.map((f) => (
                  <option key={f.id} value={f.id}>{f.nombre}</option>
                ))}
              </select>
            </div>
            <SelectorDeSticker id={`${id}-carta`} etiqueta="Sticker del dorso" valor={escenario.carta} alCambiar={(v) => setEscenario({ ...escenario, carta: v })} />
            <Casilla etiqueta="Desbloquear todos los stickers" activo={todoDesbloqueado} alCambiar={setTodoDesbloqueado} />
            <button type="button" className={CAMPO} disabled={escenario.stickers.length === 0} onClick={() => setEscenario({ ...escenario, stickers: [] })}>
              Vaciar el escenario ({escenario.stickers.length} pegados)
            </button>
            <button
              type="button"
              className={CAMPO}
              onClick={() => {
                setGirada(false);
                setPersonalizando(true);
              }}
            >
              Personalizar escenario (lienzo libre)
            </button>
            <hr className="border-linea" />
            <button type="button" className={CAMPO} disabled={!anterior} onClick={() => setConSobre(true)}>
              {anterior ? `Abrir sobre: ${nombreDeEscalon(anterior.escalon)} → ${nombreDeEscalon(escalon)}` : 'Abrir sobre (elegí un escalón más alto)'}
            </button>
            <hr className="border-linea" />
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-calidad-sobre`} className="text-sm font-semibold">Sobre con premios</label>
              <select id={`${id}-calidad-sobre`} className={CAMPO} value={calidadDeSobre} onChange={(e) => setCalidadDeSobre(e.target.value as CalidadDeSobre)}>
                {CALIDADES_DE_SOBRE.map((c) => (
                  <option key={c} value={c}>{c === 'club' ? 'Rojinegro' : c}</option>
                ))}
              </select>
            </div>
            <Casilla etiqueta="Premios épico/legendario/holo" activo={premiosEspeciales} alCambiar={setPremiosEspeciales} />
            <Casilla etiqueta="Con Suerte Épica x2" activo={conSuerte} alCambiar={setConSuerte} />
            <button type="button" className={CAMPO} onClick={() => setSobreDePremios(calidadDeSobre)}>
              Abrir sobre con premios
            </button>
            <hr className="border-linea" />
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-gajo`} className="text-sm font-semibold">Girar → gajo que devuelve la base</label>
              <select id={`${id}-gajo`} className={CAMPO} value={gajo} onChange={(e) => setGajo(Number.parseInt(e.target.value, 10))}>
                {GAJOS.map((g, i) => (
                  <option key={i} value={i}>{`${i} · ${etiquetaDeGajo(g)}`}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-entrenamientos`} className="text-sm font-semibold">Entrenamientos de la semana</label>
              <select id={`${id}-entrenamientos`} className={CAMPO} value={entrenamientos} onChange={(e) => setEntrenamientos(Number.parseInt(e.target.value, 10))}>
                {[0, 1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
            <Casilla etiqueta="Ya girada esta semana" activo={yaGirada} alCambiar={setYaGirada} />
            <button type="button" className={CAMPO} onClick={() => setVueltaDeRuleta(vueltaDeRuleta + 1)}>
              Volver a girar (ruleta nueva)
            </button>
          </div>
        </details>
      </div>
    </MotionConfig>
  );
}
