import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { diaDelProximoCambioSiSubeAhora, diaYMes } from '@datos/fotoDeCarta.js';
import { Aviso } from '../components/ui/aviso';
import { Boton, claseBoton } from '../components/ui/button';
import { useSubirMiFoto } from '../datos/consultasJugador';
import { mensajeDeGuardado } from '../datos/errores';
import type { EdicionDeCarta } from '../datos/repositorio';
import { CartaDeJugador } from './CartaDeJugador';
import type { JugadorDeCarta } from './datosDePrueba';
import { ASPECTO_DE_LA_FOTO, ZOOM_MAX, ZOOM_MIN, arrastrar, conZoom, encuadreInicial, type Encuadre } from './encuadre';
import { FOTO_EN_CARTA } from './lienzo';
import { abrirFoto, codificarFoto, puedeCodificarWebp, vistaDelEncuadre } from './prepararFoto';
import { useUrlDeBlob } from './useUrlDeBlob';

/** Pasado este tiempo sin terminar de recortar, la foto sigue sin recortar (el chico no se queda esperando). */
export const TIEMPO_MAXIMO_DEL_RECORTE_MS = 60_000;
/** Las flechas del teclado mueven la foto este tanto de la ventana. */
const PASO_DEL_TECLADO = 0.05;

const ubicar: CSSProperties = { left: `${FOTO_EN_CARTA.x}%`, top: `${FOTO_EN_CARTA.y}%`, width: `${FOTO_EN_CARTA.ancho}%`, height: `${FOTO_EN_CARTA.alto}%` };

type Fase = 'elegir' | 'preparando' | 'encuadre' | 'subiendo' | 'listo';

interface Props {
  /** El id del jugador: con él la foto recién subida queda guardada en memoria y se ve sin volver a bajarla. */
  jugadorId: string | undefined;
  /** Para mostrar la carta con la foto mientras se encuadra: los mismos datos de su Vitrina. */
  jugador: JugadorDeCarta;
  edicion?: EdicionDeCarta | null;
  /** Para cerrar la hoja, haya o no subido la foto. */
  alTerminar: () => void;
  /** La hora de ahora, sólo para anunciar «la vas a poder cambiar de nuevo el…» antes de subir. Las pruebas la fijan. */
  ahora?: () => Date;
}

/** Lo que se le cuenta al chico cuando algo no sale. Los códigos de la base pasan a frases. */
export function mensajeDeSubida(e: unknown): string {
  const fecha = diaYMes((e as { proximoCambio?: string } | null)?.proximoCambio ?? null);
  return mensajeDeGuardado(e, 'No se pudo subir la foto. Probá de nuevo en un momento.', [
    [/FOTO_EN_PLAZO/, fecha ? `Todavía no podés cambiar tu foto: la podés cambiar desde el ${fecha}.` : 'Todavía no podés cambiar tu foto: pasaron menos de 180 días desde el último cambio.'],
    [/FUERA_DEL_CLUB/, 'Ya no estás en ninguna categoría del club, así que no podés subir una foto.'],
    [/SIN_CUENTA/, 'Tu cuenta no es de jugador: no podés subir una foto.'],
    [/SIN_WEBP/, 'Tu navegador no puede preparar la foto. Probá desde otro navegador o celular.'],
    [/PESADA/, 'La foto quedó demasiado pesada. Probá con otra.'],
    [/TIPO|VACIA|ILEGIBLE|SIN_CANVAS/, 'No pudimos preparar esa foto. Probá con otra.'],
  ]);
}

const esperar = (ms: number) => new Promise<null>((resolver) => setTimeout(() => resolver(null), ms));

/**
 * Los cinco pasos de subir la foto de la carta (spec carta-con-foto §2), todos en el celular: elegir, sacar el fondo,
 * encuadrar, re-codificar a webp (se van el EXIF y la ubicación) y confirmar. La foto original nunca sale de acá; lo
 * único que se sube es la copia reducida del final. Si el recorte falla o tarda, sigue sin recortar y se avisa.
 */
export default function SubirFoto({ jugadorId, jugador, edicion = null, alTerminar, ahora = () => new Date() }: Props) {
  const subir = useSubirMiFoto(jugadorId);
  const [fase, setFase] = useState<Fase>('elegir');
  const [webpOk, setWebpOk] = useState<boolean | null>(null);
  const [progreso, setProgreso] = useState<number | null>(null);
  const [foto, setFoto] = useState<HTMLCanvasElement | null>(null);
  const [sinRecorte, setSinRecorte] = useState(false);
  const [encuadre, setEncuadre] = useState<Encuadre | null>(null);
  const [vista, setVista] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [proximoCambio, setProximoCambio] = useState<string | null>(null);
  const urlDeVista = useUrlDeBlob(vista);

  const montado = useRef(true);
  const saltear = useRef<(() => void) | null>(null);
  const arrastre = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);
  useEffect(() => {
    void puedeCodificarWebp().then((ok) => montado.current && setWebpOk(ok));
  }, []);

  const medidas = foto ? { ancho: foto.width, alto: foto.height } : null;

  // La carta muestra el encuadre tal cual va a quedar: se dibuja una vista chica cada vez que cambia.
  useEffect(() => {
    if (!foto || !encuadre) return;
    let vigente = true;
    const espera = setTimeout(() => {
      vistaDelEncuadre(foto, encuadre)
        .then((blob) => vigente && setVista(blob))
        .catch(() => {});
    }, 16);
    return () => {
      vigente = false;
      clearTimeout(espera);
    };
  }, [foto, encuadre]);

  /** Intenta sacar el fondo; devuelve la foto recortada o null si falló, tardó de más o el chico no quiso esperar. */
  async function intentarRecortar(fuente: HTMLCanvasElement): Promise<HTMLCanvasElement | null> {
    const alSaltear = new Promise<null>((resolver) => {
      saltear.current = () => resolver(null);
    });
    const intento = (async () => {
      let recortador: { quitarFondo(f: HTMLCanvasElement): HTMLCanvasElement; cerrar(): void } | null = null;
      try {
        // El paquete y el modelo se bajan recién ahora, no al abrir la app.
        const { crearRecortador } = await import('./recorte');
        recortador = await crearRecortador((fraccion) => montado.current && setProgreso(fraccion));
        return recortador.quitarFondo(fuente);
      } catch {
        return null;
      } finally {
        recortador?.cerrar();
      }
    })();
    return Promise.race([intento, esperar(TIEMPO_MAXIMO_DEL_RECORTE_MS), alSaltear]);
  }

  async function alElegir(archivo: File | undefined) {
    if (!archivo) return;
    setError(null);
    setProgreso(0);
    setFase('preparando');
    let fuente: HTMLCanvasElement;
    try {
      fuente = await abrirFoto(archivo);
    } catch (e) {
      if (!montado.current) return;
      setError(mensajeDeSubida(e));
      setFase('elegir');
      return;
    }
    const recortada = await intentarRecortar(fuente);
    if (!montado.current) return;
    const lista = recortada ?? fuente;
    setSinRecorte(recortada === null);
    setFoto(lista);
    setVista(null);
    setEncuadre(encuadreInicial({ ancho: lista.width, alto: lista.height }, ASPECTO_DE_LA_FOTO));
    setFase('encuadre');
  }

  async function confirmar() {
    if (!foto || !encuadre) return;
    setError(null);
    setFase('subiendo');
    try {
      // Una imagen nueva, dibujada en un canvas: no lleva nada de la original (EXIF, ubicación, fecha).
      const archivo = await codificarFoto(foto, encuadre);
      const resultado = await subir.mutateAsync(archivo);
      if (!montado.current) return;
      setProximoCambio(resultado.proximoCambio);
      setFase('listo');
    } catch (e) {
      if (!montado.current) return;
      setError(mensajeDeSubida(e));
      setFase('encuadre');
    }
  }

  function mover(dx: number, dy: number) {
    if (medidas && encuadre) setEncuadre(arrastrar(medidas, ASPECTO_DE_LA_FOTO, encuadre, dx, dy));
  }
  function alApretar(e: PointerEvent<HTMLDivElement>) {
    arrastre.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  function alArrastrar(e: PointerEvent<HTMLDivElement>) {
    const ultimo = arrastre.current;
    if (!ultimo) return;
    const caja = e.currentTarget.getBoundingClientRect();
    if (caja.width === 0 || caja.height === 0) return;
    mover((e.clientX - ultimo.x) / caja.width, (e.clientY - ultimo.y) / caja.height);
    arrastre.current = { x: e.clientX, y: e.clientY };
  }
  function alTeclear(e: KeyboardEvent<HTMLDivElement>) {
    const paso = { ArrowLeft: [-PASO_DEL_TECLADO, 0], ArrowRight: [PASO_DEL_TECLADO, 0], ArrowUp: [0, -PASO_DEL_TECLADO], ArrowDown: [0, PASO_DEL_TECLADO] }[e.key];
    if (!paso) return;
    e.preventDefault();
    mover(paso[0], paso[1]);
  }

  const cambiariaElDia = diaYMes(diaDelProximoCambioSiSubeAhora(ahora()));

  return (
    <div className="flex flex-col gap-4 p-5 pt-12">
      <h2 className="font-titulo text-3xl leading-none font-semibold">Tu foto para la carta</h2>

      {fase === 'elegir' && (
        <>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-gris">
            <li>Una foto tuya, solo o sola, de la cara y los hombros. Nada de fotos de otra persona, de un grupo ni de un documento.</li>
            <li>Tu profe la ve y la puede sacar si no corresponde. Nadie más la ve.</li>
            <li>Se prepara en tu celular: la foto original no sale de ahí. Lo que se sube es una copia más chica, sin la fecha ni la ubicación de la cámara.</li>
            <li>Después de subirla, la podés cambiar una vez cada 180 días.</li>
          </ul>
          {webpOk === false ? (
            <Aviso tono="error" titulo="Este navegador no puede preparar la foto">
              Probá desde otro navegador u otro celular, y avisale a tu profe si te sigue pasando.
            </Aviso>
          ) : (
            <label className={`${claseBoton()} cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-tinta`}>
              Elegir una foto
              <input
                type="file"
                accept="image/*"
                aria-label="Elegir una foto"
                className="sr-only"
                disabled={webpOk === null}
                onChange={(e) => {
                  const archivo = e.target.files?.[0];
                  e.target.value = '';
                  void alElegir(archivo);
                }}
              />
            </label>
          )}
          {error && <Aviso tono="error" titulo="No pudimos usar esa foto">{error}</Aviso>}
          <Boton variante="contorno" onClick={alTerminar}>Ahora no</Boton>
        </>
      )}

      {fase === 'preparando' && (
        <div role="status" className="flex flex-col gap-3">
          <p className="text-sm">Preparando tu foto… Le estamos sacando el fondo, y todo pasa en tu celular.</p>
          <p className="text-sm text-gris">La primera vez baja un archivo de unos 16 MB, así que puede tardar un poco.</p>
          <div
            role="progressbar"
            aria-label="Preparando la foto"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progreso === null ? undefined : Math.round(progreso * 100)}
            className="h-2 overflow-hidden rounded-full bg-sup-2"
          >
            <span className="block h-full origin-left rounded-full bg-club transition-transform duration-[var(--dur-2)] motion-reduce:transition-none" style={{ transform: `scaleX(${progreso ?? 0})` }} />
          </div>
          <Boton variante="contorno" onClick={() => saltear.current?.()}>Seguir sin sacar el fondo</Boton>
        </div>
      )}

      {(fase === 'encuadre' || fase === 'subiendo') && foto && encuadre && medidas && (
        <>
          {sinRecorte && (
            <Aviso tono="info" titulo="No pudimos sacarle el fondo">
              La foto va a quedar como la sacaste. Podés encuadrarla igual o elegir otra.
            </Aviso>
          )}
          <p className="text-sm text-gris">Arrastrá la foto sobre la carta para encuadrarte (también con las flechas). Con el control de abajo la acercás.</p>
          <div className="relative mx-auto w-full max-w-[16rem]">
            <CartaDeJugador jugador={jugador} edicion={edicion} foto={urlDeVista} />
            <div
              role="group"
              tabIndex={0}
              aria-label="Encuadre de la foto: arrastrala o usá las flechas"
              data-encuadre
              className="absolute cursor-grab touch-none rounded-sm outline-offset-2 focus-visible:outline-2 focus-visible:outline-tinta active:cursor-grabbing"
              style={ubicar}
              onPointerDown={alApretar}
              onPointerMove={alArrastrar}
              onPointerUp={() => (arrastre.current = null)}
              onPointerCancel={() => (arrastre.current = null)}
              onKeyDown={alTeclear}
            />
          </div>
          <label className="flex items-center gap-3 text-sm font-semibold">
            Acercar
            <input
              type="range"
              min={ZOOM_MIN}
              max={ZOOM_MAX}
              step={0.01}
              value={encuadre.zoom}
              disabled={fase === 'subiendo'}
              onChange={(e) => setEncuadre(conZoom(medidas, ASPECTO_DE_LA_FOTO, encuadre, Number(e.target.value)))}
              className="min-w-0 flex-1 accent-[var(--club)]"
            />
          </label>
          <p className="text-sm">{cambiariaElDia ? `La vas a poder cambiar de nuevo el ${cambiariaElDia}.` : 'Después de subirla, la vas a poder cambiar a los 180 días.'}</p>
          {error && <Aviso tono="error" titulo="No se pudo subir la foto">{error}</Aviso>}
          <Boton disabled={fase === 'subiendo'} onClick={() => void confirmar()}>{fase === 'subiendo' ? 'Subiendo…' : 'Usar esta foto'}</Boton>
          <Boton variante="contorno" disabled={fase === 'subiendo'} onClick={() => setFase('elegir')}>Elegir otra</Boton>
          <Boton variante="contorno" disabled={fase === 'subiendo'} onClick={alTerminar}>Cancelar</Boton>
        </>
      )}

      {fase === 'listo' && (
        <>
          <Aviso tono="ok" titulo="Listo, tu foto ya está en la carta">
            {diaYMes(proximoCambio) ? `La vas a poder cambiar de nuevo el ${diaYMes(proximoCambio)}.` : 'Tu profe también la puede ver.'}
          </Aviso>
          <Boton onClick={alTerminar}>Cerrar</Boton>
        </>
      )}
    </div>
  );
}
