import { Award, Clock, Coins, FlaskConical, Package, ShieldCheck, Sparkles, Store, Zap, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { motion } from 'motion/react';
import { CALIDADES_DE_SOBRE, PROBABILIDADES, RAREZAS_DE_ITEM, probabilidadesConSuerte } from '@datos/economia.js';
import { Boton, claseBoton } from '../../components/ui/button';
import { Consulta } from '../../components/ui/consulta';
import { Vacio } from '../../components/ui/estados';
import { Hoja } from '../../components/ui/sheet';
import { useAbrirSobre, useComprar, useEstadoDeTienda, useMisSobres, useUsarProtector } from '../../datos/consultasJugador';
import type {
  AperturaDeSobre,
  ArticuloAComprar,
  BuffActivo,
  CalidadDeSobre,
  EstadoDeTienda,
  ItemDeRotacion,
  MisSobres,
  RarezaDeItem,
  SobreSinAbrir,
} from '../../datos/repositorio';
import { cn } from '../../lib/cn';
import { assetUrl } from '../../vitrina/assets';
import { ImagenConFallback } from '../../vitrina/ImagenConFallback';
import { ASPECTO_DEL_SOBRE, NOMBRE_DE_RAREZA_DE_ITEM, premioParaMostrar } from '../../vitrina/premiosDeSobre';
import { NOMBRE_DE_RAREZA } from '../../vitrina/rareza';
import { SobreConPremios, type ResultadoDeSobre } from '../../vitrina/SobreConPremios';
import { PantallaDeSobre } from '../../vitrina/PantallaDeSobre';
import { PESTANA_DE_TIPO, marcarNuevo, type TipoDeNuevo } from '../../vitrina/nuevos';
import { textoDeBuff, textoDeCuentaRegresiva, textoDeDia, textoDeErrorDeEconomia } from '../../vitrina/tienda';

const SUBTITULO = 'mb-2 font-mono text-xs tracking-wide text-gris uppercase';
const TARJETA = 'rounded-tarjeta border border-linea bg-sup';

// El color de cada rareza va en un punto al lado del nombre: el texto sigue en tinta y se lee en claro y oscuro.
const PUNTO_DE_RAREZA: Record<RarezaDeItem, string> = {
  comun: 'bg-gris',
  raro: 'bg-[#4AA3FF]',
  epico: 'bg-[#B57BFF]',
  legendario: 'bg-[#F2C14E]',
};

const ORIGEN_DEL_SOBRE: Record<string, string> = {
  tienda: 'Comprado en la Tienda',
  ruleta: 'De la ruleta',
  hito: 'Por subir de escalón',
};

const nombreDeSobre = (c: CalidadDeSobre) => `Sobre ${NOMBRE_DE_RAREZA[c]}`;

type SobreAbierto = { calidad: CalidadDeSobre; abrir: () => Promise<ResultadoDeSobre> };

/** Lo que se acaba de comprar (que no es un sobre): con qué se muestra y a qué pestaña de Personalizar lleva. */
type Comprado = { nombre: string; tipo: TipoDeNuevo; imagen: string | null; holo: boolean };

/** La hora, al minuto: el contador de la rotación se mueve solo sin recargar la Tienda. */
function useAhora(cadaMs = 30_000) {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), cadaMs);
    return () => clearInterval(t);
  }, [cadaMs]);
  return ahora;
}

/**
 * La Tienda semanal del jugador (ECONOMIA-SPEC.md, «Tienda semanal»): billetera y buffs arriba con los sobres por
 * abrir, la rotación de la semana, el protector de racha y los sobres de las cinco calidades. Precios, saldo y
 * sorteo los decide la base (`tienda_estado`, `comprar`, `abrir_sobre`): acá no se calcula nada que valga puntos.
 */
export function JugadorTienda() {
  const tienda = useEstadoDeTienda();
  const sobres = useMisSobres();
  return (
    <>
      <h1 className="font-titulo text-4xl leading-none font-bold tracking-wide uppercase">Tienda</h1>
      <div className="mt-4">
        <Consulta consulta={tienda} errorGenerico="No se pudo cargar la Tienda" filas={5}>
          {(t) =>
            t ? (
              <Tienda tienda={t} sobres={sobres.data ?? null} />
            ) : (
              <Vacio llena icono={Store} titulo="La Tienda es para jugadores">
                Cuando tu profe te habilite la cuenta de jugador, acá vas a poder canjear tus puntos.
              </Vacio>
            )
          }
        </Consulta>
      </div>
    </>
  );
}

function Tienda({ tienda, sobres }: { tienda: EstadoDeTienda; sobres: MisSobres | null }) {
  const comprar = useComprar();
  const usarProtector = useUsarProtector();
  const abrirSobre = useAbrirSobre();
  const [abierto, setAbierto] = useState<SobreAbierto | null>(null);
  const [error, setError] = useState('');
  const [recien, setRecien] = useState<{ calidad: CalidadDeSobre; sobreId: string | null } | null>(null);
  const [comprado, setComprado] = useState('');
  const [equipable, setEquipable] = useState<Comprado | null>(null);
  // Cambia al tocar «Guardar para después»: el contador de «Para abrir» salta para mostrar dónde quedó.
  const [guardadoEn, setGuardadoEn] = useState(0);
  const [probabilidades, setProbabilidades] = useState<CalidadDeSobre | null>(null);
  const suerte = tienda.buffs.some((b) => b.tipo === 'suerte_epica_x2');
  const resultado = useRef<HTMLDivElement>(null);
  // Se compra abajo y el resultado (con «Abrir ahora») sale arriba: se lo trae a la vista para que no pase de largo.
  useEffect(() => {
    if (error || comprado || recien || equipable) resultado.current?.scrollIntoView?.({ block: 'center' });
  }, [error, comprado, recien, equipable]);
  const billetera = useRef<HTMLDivElement>(null);
  const guardarParaDespues = () => {
    setRecien(null);
    setGuardadoEn(Date.now());
    billetera.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  };

  const aResultado = (a: AperturaDeSobre | null): ResultadoDeSobre => {
    if (!a) throw new Error('No se pudo abrir el sobre.');
    return { premios: a.premios, conSuerte: a.conSuerte };
  };
  const abrirGuardado = (s: { id: string; calidad: CalidadDeSobre }) => {
    setRecien(null);
    setAbierto({ calidad: s.calidad, abrir: async () => aResultado(await abrirSobre.mutateAsync({ sobreId: s.id })) });
  };
  const abrirDePrueba = (calidad: CalidadDeSobre, conSuerte: boolean) => {
    setRecien(null);
    setAbierto({ calidad, abrir: async () => aResultado(await abrirSobre.mutateAsync({ calidad, conSuerte })) });
  };

  async function alComprar(articulo: ArticuloAComprar, nombre: string) {
    setError('');
    setRecien(null);
    setComprado('');
    setEquipable(null);
    try {
      const compra = await comprar.mutateAsync(articulo);
      if (!compra) throw new Error('No se pudo comprar.');
      if (articulo.tipo === 'sobre') setRecien({ calidad: articulo.id, sobreId: compra.sobre });
      else if (articulo.tipo === 'protector') setComprado(`Listo: ${nombre} ya es tuyo.`);
      else {
        const holo = articulo.variante === 'holo';
        marcarNuevo(articulo.tipo, articulo.id, holo);
        setEquipable({ nombre, tipo: articulo.tipo, imagen: premioParaMostrar({ tipo: articulo.tipo, id: articulo.id }).imagen, holo });
      }
    } catch (e) {
      setError(textoDeErrorDeEconomia(e, 'No se pudo comprar. Probá de nuevo.'));
    }
  }

  async function alCubrir(fecha: string) {
    setError('');
    setRecien(null);
    setComprado('');
    setEquipable(null);
    try {
      const usado = await usarProtector.mutateAsync(fecha);
      if (!usado) throw new Error('No se pudo usar el protector.');
      const extra = usado.puntos > 0 ? ` Sumaste ${usado.puntos} puntos de racha.` : '';
      setComprado(
        usado.dePrueba
          ? `Protector de prueba: la falta del ${textoDeDia(fecha)} no se cubrió de verdad.`
          : `Listo: la falta del ${textoDeDia(fecha)} quedó cubierta y tu racha sigue.${extra}`,
      );
    } catch (e) {
      setError(textoDeErrorDeEconomia(e, 'No se pudo usar el protector. Probá de nuevo.'));
    }
  }

  const puede = (precio: number) => tienda.dePrueba || tienda.saldo >= precio;
  const ocupado = comprar.isPending || usarProtector.isPending;

  return (
    <div className="flex flex-col gap-8">
      <div ref={billetera} className="scroll-mt-16">
        <Billetera tienda={tienda} sobres={sobres} alAbrir={abrirGuardado} guardadoEn={guardadoEn} />
      </div>

      <div ref={resultado} aria-live="polite" className="scroll-mt-16 empty:hidden">
        {error && (
          <p role="alert" className="rounded-tarjeta bg-club-cl p-3 text-sm font-semibold">
            {error}
          </p>
        )}
        {comprado && (
          <p role="status" className="rounded-tarjeta bg-sube-fondo p-3 text-sm font-semibold">
            {comprado}
          </p>
        )}
        {recien && (
          <AvisoDeCompra imagen={assetUrl('sobre', recien.calidad)} sobre>
            <p className="m-0 font-titulo text-xl leading-tight font-semibold uppercase">¡{nombreDeSobre(recien.calidad)} comprado!</p>
            <p className="m-0 text-sm text-gris">
              {tienda.dePrueba ? 'Sobre de prueba: no se guarda si no lo abrís ahora.' : 'Abrilo ya o guardalo: te espera en «Para abrir».'}
            </p>
            <div className="mt-1 flex flex-wrap gap-2">
              <Boton
                tamano="chico"
                onClick={() =>
                  recien.sobreId ? abrirGuardado({ id: recien.sobreId, calidad: recien.calidad }) : abrirDePrueba(recien.calidad, false)
                }
              >
                Abrir ahora
              </Boton>
              {recien.sobreId && (
                <Boton tamano="chico" variante="contorno" onClick={guardarParaDespues}>
                  Guardar para después
                </Boton>
              )}
            </div>
          </AvisoDeCompra>
        )}
        {equipable && (
          <AvisoDeCompra imagen={equipable.imagen} titulo={equipable.tipo === 'titulo' ? equipable.nombre : undefined}>
            <p className="m-0 font-titulo text-xl leading-tight font-semibold uppercase">¡{equipable.nombre} es tuyo!</p>
            <p className="m-0 text-sm text-gris">Lo vas a encontrar en Tu Carrera, marcado como nuevo.</p>
            <div className="mt-1 flex flex-wrap gap-2">
              {/* Relativo: Tu Carrera es la pantalla hermana, en la app (/jugador) y en el laboratorio. */}
              <Link to={`../carrera?personalizar=${PESTANA_DE_TIPO[equipable.tipo]}`} relative="path" className={claseBoton({ tamano: 'chico' })}>
                Equipar ahora
              </Link>
              <Boton tamano="chico" variante="contorno" onClick={() => setEquipable(null)}>
                Seguir comprando
              </Boton>
            </div>
          </AvisoDeCompra>
        )}
      </div>

      {tienda.dePrueba && <ModoPrueba alAbrir={abrirDePrueba} />}

      <Rotacion tienda={tienda} puede={puede} ocupado={ocupado} alComprar={alComprar} />

      <section aria-labelledby="tienda-utilidades">
        <h2 id="tienda-utilidades" className={SUBTITULO}>Utilidades</h2>
        <Protector tienda={tienda} puede={puede} ocupado={ocupado} alComprar={alComprar} alCubrir={alCubrir} />
      </section>

      <section aria-labelledby="tienda-sobres">
        <h2 id="tienda-sobres" className={SUBTITULO}>Sobres</h2>
        <p className="mb-3 text-sm text-gris">Cada sobre trae 3 premios. Si te sale uno repetido, te devuelve puntos.</p>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {tienda.sobres.map((s) => (
            <li key={s.calidad} className={cn(TARJETA, 'group flex flex-col gap-2 overflow-hidden p-3')}>
              {/* El sobre manda: ocupa la tarjeta casi entera sobre el negro de la Tienda, y se levanta apenas al pasar. */}
              <div className="relative -mx-3 -mt-3 bg-[#18181B] px-3 pt-4 pb-3">
                <ImagenConFallback
                  src={assetUrl('sobre', s.calidad)}
                  nombre={nombreDeSobre(s.calidad)}
                  className="mx-auto h-auto w-full max-w-[11rem] drop-shadow-[0_10px_18px_rgba(0,0,0,.55)] transition-transform duration-[var(--dur-2)] ease-[var(--ease-salida)] [@media(hover:hover)]:group-hover:-translate-y-1"
                />
                <button
                  type="button"
                  aria-label={`Probabilidades del ${nombreDeSobre(s.calidad)}`}
                  onClick={() => setProbabilidades(s.calidad)}
                  className="absolute top-0 right-0 grid size-11 place-items-center rounded-full outline-offset-[-4px] focus-visible:outline-2 focus-visible:outline-tinta"
                >
                  <span aria-hidden className="grid size-7 place-items-center rounded-full border border-white/25 bg-black/50 font-mono text-sm font-semibold text-white">
                    ?
                  </span>
                </button>
              </div>
              <p className="font-titulo text-xl leading-none font-semibold uppercase">{NOMBRE_DE_RAREZA[s.calidad]}</p>
              <Precio precio={s.precio} />
              <BotonDeCompra
                nombre={nombreDeSobre(s.calidad)}
                precio={s.precio}
                saldo={tienda.saldo}
                puede={puede(s.precio)}
                ocupado={ocupado}
                alComprar={() => alComprar({ tipo: 'sobre', id: s.calidad }, nombreDeSobre(s.calidad))}
              />
            </li>
          ))}
        </ul>
      </section>

      <Hoja
        abierta={probabilidades !== null}
        alCambiar={(a) => !a && setProbabilidades(null)}
        titulo={probabilidades ? `Probabilidades del ${nombreDeSobre(probabilidades)}` : 'Probabilidades'}
        descripcion="Qué tan seguido sale cada rareza en cada premio del sobre."
        etiquetaCerrar="Cerrar las probabilidades"
      >
        {probabilidades && <TablaDeProbabilidades calidad={probabilidades} conSuerte={suerte} />}
      </Hoja>

      <PantallaDeSobre abierta={abierto !== null} alCerrar={() => setAbierto(null)}>
        {abierto && (
          <SobreConPremios calidad={abierto.calidad} abrir={abierto.abrir} alCerrar={() => setAbierto(null)} />
        )}
      </PantallaDeSobre>
    </div>
  );
}

function ContadorParaAbrir({ cantidad, guardadoEn }: { cantidad: number; guardadoEn: number }) {
  return (
    <motion.span
      key={`${cantidad}-${guardadoEn}`}
      initial={guardadoEn ? { scale: 1.7 } : false}
      animate={{ scale: 1 }}
      transition={{ type: 'spring', stiffness: 380, damping: 14 }}
      data-contador-para-abrir
      className="cifra ml-1.5 inline-grid min-w-5 place-items-center rounded-full bg-lima px-1.5 font-mono text-xs text-sobre-lima"
    >
      {cantidad}
    </motion.span>
  );
}

function Billetera({
  tienda,
  sobres,
  alAbrir,
  guardadoEn,
}: {
  tienda: EstadoDeTienda;
  sobres: MisSobres | null;
  alAbrir: (s: SobreSinAbrir) => void;
  guardadoEn: number;
}) {
  const sinAbrir = sobres?.sinAbrir ?? [];
  return (
    <section aria-label="Tu billetera" className={cn(TARJETA, 'flex flex-col gap-4 p-4')}>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div>
          <p className={cn(SUBTITULO, 'mb-1')}>Tus puntos</p>
          <p className="flex items-center gap-2">
            <Coins aria-hidden className="size-6 text-club-texto" />
            <span className="cifra font-titulo text-4xl leading-none font-bold">{tienda.saldo}</span>
          </p>
        </div>
        <p className="flex items-center gap-1.5 text-sm">
          <ShieldCheck aria-hidden className="size-4 text-gris" />
          Protectores <span className="cifra font-mono font-semibold">{tienda.protectores}/{tienda.maxProtectores}</span>
        </p>
      </div>

      {tienda.buffs.length > 0 && (
        <ul aria-label="Buffs activos" className="flex flex-wrap gap-2">
          {tienda.buffs.map((b, i) => (
            <li key={`${b.tipo}-${i}`}>
              <Badge icono={iconoDeBuff(b)}>{textoDeBuff(b)}</Badge>
            </li>
          ))}
        </ul>
      )}

      <div>
        <p className={SUBTITULO}>
          Para abrir
          {sinAbrir.length > 0 && <ContadorParaAbrir cantidad={sinAbrir.length} guardadoEn={guardadoEn} />}
        </p>
        {sinAbrir.length === 0 ? (
          <p className="text-sm text-gris">No tenés sobres sin abrir. Los ganás subiendo de escalón, en la ruleta o comprándolos acá.</p>
        ) : (
          <ul className="scroll-fino -mx-1 flex gap-3 overflow-x-auto px-1 pb-1">
            {sinAbrir.map((s) => (
              <li key={s.id} className="flex w-36 shrink-0 flex-col items-center gap-2 rounded-tarjeta bg-sup-2 p-2 text-center">
                <ImagenConFallback src={assetUrl('sobre', s.calidad)} nombre={nombreDeSobre(s.calidad)} className="h-24 w-auto" />
                <div>
                  <p className="text-sm font-semibold">{nombreDeSobre(s.calidad)}</p>
                  <p className="text-xs text-gris">{ORIGEN_DEL_SOBRE[s.origen] ?? 'Sobre'}</p>
                </div>
                <Boton tamano="chico" className="mt-auto w-full" aria-label={`Abrir ${nombreDeSobre(s.calidad)}`} onClick={() => alAbrir(s)}>
                  Abrir
                </Boton>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

const iconoDeBuff = (b: BuffActivo): LucideIcon => (b.tipo === 'suerte_epica_x2' ? Sparkles : Zap);

function Badge({ icono: Icono, children }: { icono: LucideIcon; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-linea bg-sup-2 px-3 py-1 text-sm font-semibold">
      <Icono aria-hidden className="size-4 text-club-texto" />
      {children}
    </span>
  );
}

function Precio({ precio }: { precio: number }) {
  return (
    <p className="text-sm">
      <span className="cifra font-mono font-semibold">{precio}</span> puntos
    </p>
  );
}

/** Comprar, apagado sin saldo y diciendo cuánto falta: nadie toca un botón que no hace nada sin saber por qué. */
function BotonDeCompra({
  nombre,
  precio,
  saldo,
  puede,
  ocupado,
  alComprar,
}: {
  nombre: string;
  precio: number;
  saldo: number;
  puede: boolean;
  ocupado: boolean;
  alComprar: () => void;
}) {
  const id = useId();
  const falta = Math.max(precio - saldo, 0);
  return (
    <div className="mt-auto flex flex-col gap-1">
      <Boton
        tamano="chico"
        className="w-full"
        aria-label={`Comprar ${nombre}`}
        aria-describedby={puede ? undefined : id}
        disabled={!puede || ocupado}
        onClick={alComprar}
      >
        Comprar
      </Boton>
      {!puede && (
        <p id={id} className="text-xs text-gris">
          Te faltan <span className="cifra font-mono">{falta}</span> puntos
        </p>
      )}
    </div>
  );
}

function Rotacion({
  tienda,
  puede,
  ocupado,
  alComprar,
}: {
  tienda: EstadoDeTienda;
  puede: (precio: number) => boolean;
  ocupado: boolean;
  alComprar: (a: ArticuloAComprar, nombre: string) => void;
}) {
  const ahora = useAhora();
  return (
    <section aria-labelledby="tienda-rotacion">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="tienda-rotacion" className={cn(SUBTITULO, 'mb-0')}>Esta semana</h2>
        <p className="flex items-center gap-1.5 text-sm text-gris">
          <Clock aria-hidden className="size-4" />
          Cambia en <span className="cifra font-mono font-semibold text-tinta">{textoDeCuentaRegresiva(tienda.cierraEn, ahora)}</span>
        </p>
      </div>
      {tienda.rotacion.length === 0 ? (
        <p className="text-sm text-gris">Ya tenés todo lo de esta semana. El lunes cambia la rotación.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {tienda.rotacion.map((item) => (
            <ItemDeLaRotacion key={`${item.tipo}-${item.id}-${item.variante}`} item={item} saldo={tienda.saldo} puede={puede(item.precio)} ocupado={ocupado} alComprar={alComprar} />
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * El aviso de lo que se acaba de comprar: con su imagen (o su placa, si es un subtítulo) y las acciones para no
 * preguntarse «¿a dónde fue?». Sobre el negro de la Tienda, como las tarjetas de la rotación.
 */
function AvisoDeCompra({ imagen, titulo, sobre = false, children }: { imagen: string | null; titulo?: string; sobre?: boolean; children: ReactNode }) {
  return (
    <div role="status" data-aviso-de-compra className="flex items-center gap-4 rounded-tarjeta border border-lima/60 bg-sup p-3 shadow-[0_0_0_3px_color-mix(in_srgb,var(--lima)_18%,transparent)]">
      <div className={cn('grid shrink-0 place-items-center overflow-hidden rounded-[0.5rem] bg-[#18181B]', sobre ? 'h-24 w-16' : 'size-20')}>
        {titulo ? (
          <PlacaDeTitulo nombre={titulo} chica />
        ) : imagen ? (
          <ImagenConFallback src={imagen} nombre="" className={cn('size-full', sobre ? 'object-contain p-1' : 'object-cover')} />
        ) : null}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">{children}</div>
    </div>
  );
}

/** Un subtítulo se vende como una placa deportiva: el nombre en mayúsculas, con bisel y una franja del club. */
function PlacaDeTitulo({ nombre, chica = false }: { nombre: string; chica?: boolean }) {
  return (
    <span
      data-placa-de-titulo
      className={cn(
        'relative flex flex-col items-center justify-center rounded-[0.375rem] border border-white/15 bg-gradient-to-b from-[#2A2A2E] to-[#111113] text-center text-white shadow-[inset_0_1px_0_rgba(255,255,255,.12)]',
        chica ? 'px-1.5 py-1' : 'px-4 py-3',
      )}
    >
      <span aria-hidden className="absolute inset-x-0 top-0 h-1 rounded-t-[0.375rem] bg-club" />
      {!chica && <span className="mb-1 font-mono text-[0.625rem] tracking-[.2em] text-white/55 uppercase">Subtítulo</span>}
      <span className={cn('font-titulo leading-none font-bold tracking-wide uppercase', chica ? 'text-xs' : 'text-2xl')}>{nombre}</span>
    </span>
  );
}

/**
 * Una oferta de la semana con su vista previa real: un escenario o un fondo de carta cubren toda la tarjeta con el
 * texto encima (sobre un degradado oscuro, para que se lea); un sticker va entero sobre negro; un subtítulo, como
 * placa. Nada de cajas vacías.
 */
function ItemDeLaRotacion({
  item,
  saldo,
  puede,
  ocupado,
  alComprar,
}: {
  item: ItemDeRotacion;
  saldo: number;
  puede: boolean;
  ocupado: boolean;
  alComprar: (a: ArticuloAComprar, nombre: string) => void;
}) {
  const { nombre, clase, imagen } = premioParaMostrar(item);
  const holo = item.variante === 'holo';
  const nombreCompleto = holo ? `${nombre} holo` : nombre;
  const deFondo = (item.tipo === 'fondo' || item.tipo === 'fondo_carta') && imagen;
  const compra = item.loTenes ? (
    <p className="mt-auto rounded-btn bg-black/40 py-2 text-center text-sm font-semibold text-white/75">Ya lo tenés</p>
  ) : (
    <BotonDeCompra
      nombre={nombreCompleto}
      precio={item.precio}
      saldo={saldo}
      puede={puede}
      ocupado={ocupado}
      alComprar={() => alComprar({ tipo: item.tipo, id: item.id, variante: item.variante }, nombreCompleto)}
    />
  );
  const datos = (
    <div className="min-w-0">
      <p className="line-clamp-2 font-semibold leading-tight">{nombre}</p>
      <p className="flex items-center gap-1.5 text-xs opacity-75">
        <span aria-hidden className={cn('size-2 shrink-0 rounded-full', PUNTO_DE_RAREZA[item.rareza])} />
        {clase} · {NOMBRE_DE_RAREZA_DE_ITEM[item.rareza]}
      </p>
    </div>
  );
  const marcaHolo = holo && (
    <span className="absolute top-2 left-2 z-10 inline-flex items-center gap-1 rounded-full bg-negro px-2 py-0.5 text-xs font-semibold text-sobre-negro">
      <Sparkles aria-hidden className="size-3" />
      Holo
    </span>
  );

  if (deFondo) {
    return (
      <li data-oferta={item.tipo} className="relative isolate flex min-h-64 flex-col justify-end gap-2 overflow-hidden rounded-tarjeta border border-linea bg-[#18181B] p-3 text-white">
        <ImagenConFallback src={imagen} nombre={nombreCompleto} className="absolute inset-0 -z-10 size-full object-cover" />
        <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
        {marcaHolo}
        {/* Todo al pie, sobre la parte más oscura del degradado: la imagen se ve entera arriba. */}
        <div className="mt-auto flex flex-col gap-2">
          {datos}
          <Precio precio={item.precio} />
          {compra}
        </div>
      </li>
    );
  }
  return (
    <li data-oferta={item.tipo} className="flex flex-col gap-2 overflow-hidden rounded-tarjeta border border-linea bg-[#18181B] p-3 text-white">
      <div className="relative -mx-3 -mt-3 grid aspect-[4/3] place-items-center">
        {imagen ? (
          <ImagenConFallback src={imagen} nombre={nombreCompleto} className="size-full object-contain p-4 drop-shadow-[0_6px_10px_rgba(0,0,0,.5)]" />
        ) : (
          <PlacaDeTitulo nombre={nombre} />
        )}
        {marcaHolo}
      </div>
      {datos}
      <Precio precio={item.precio} />
      {compra}
    </li>
  );
}

function Protector({
  tienda,
  puede,
  ocupado,
  alComprar,
  alCubrir,
}: {
  tienda: EstadoDeTienda;
  puede: (precio: number) => boolean;
  ocupado: boolean;
  alComprar: (a: ArticuloAComprar, nombre: string) => void;
  alCubrir: (fecha: string) => void;
}) {
  const lleno = tienda.protectores >= tienda.protector.max;
  return (
    <div className={cn(TARJETA, 'p-4')}>
    <div className="flex flex-wrap items-center gap-4">
      <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-sup-2">
        <ShieldCheck className="size-6 text-club-texto" />
      </span>
      <div className="min-w-0 flex-1 basis-48">
        <p className="font-semibold">Protector de racha</p>
        <p className="text-sm text-gris">Si un día no podés venir, cubre ese día y la racha sigue. Podés guardar hasta {tienda.protector.max}.</p>
        <p className="mt-1 text-sm">
          <span className="cifra font-mono font-semibold">{tienda.protector.precio}</span> puntos · guardados{' '}
          <span className="cifra font-mono font-semibold">{tienda.protectores}/{tienda.protector.max}</span>
        </p>
      </div>
      <div className="w-full sm:w-40">
        {lleno ? (
          <p className="rounded-btn bg-sup-2 py-2 text-center text-sm font-semibold text-gris">Tenés el máximo</p>
        ) : (
          <BotonDeCompra
            nombre="Protector de racha"
            precio={tienda.protector.precio}
            saldo={tienda.saldo}
            puede={puede(tienda.protector.precio)}
            ocupado={ocupado}
            alComprar={() => alComprar({ tipo: 'protector' }, 'el protector de racha')}
          />
        )}
      </div>
    </div>
      {tienda.faltasCubribles.length > 0 && <FaltasCubribles tienda={tienda} ocupado={ocupado} alCubrir={alCubrir} />}
    </div>
  );
}

/**
 * Las faltas de la última semana que puede cubrir. Usar un protector no se deshace, así que pide confirmar y dice
 * qué pasa: la racha sigue, pero ese día no suma presente.
 */
function FaltasCubribles({ tienda, ocupado, alCubrir }: { tienda: EstadoDeTienda; ocupado: boolean; alCubrir: (fecha: string) => void }) {
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const sinProtector = tienda.protectores === 0 && !tienda.dePrueba;
  const aviso = useId();
  return (
    <div className="mt-4 border-t border-linea pt-4">
      <p className="text-sm font-semibold">Faltas de esta semana que podés cubrir</p>
      {sinProtector && (
        <p id={aviso} className="mt-1 text-xs text-gris">
          Necesitás un protector guardado para cubrir una falta.
        </p>
      )}
      <ul className="mt-2 flex flex-col gap-2">
        {tienda.faltasCubribles.map((fecha) => (
          <li key={fecha} className="flex flex-wrap items-center gap-3 rounded-btn bg-sup-2 px-3 py-2">
            {confirmando === fecha ? (
              <>
                <p className="min-w-0 flex-1 basis-48 text-sm">
                  ¿Cubrir la falta del <span className="font-semibold">{textoDeDia(fecha)}</span>? Gastás un protector: la racha
                  sigue, pero ese día no suma presente.
                </p>
                <div className="flex gap-2">
                  <Boton
                    tamano="chico"
                    disabled={ocupado}
                    onClick={() => {
                      setConfirmando(null);
                      alCubrir(fecha);
                    }}
                  >
                    Sí, cubrir
                  </Boton>
                  <Boton tamano="chico" variante="contorno" onClick={() => setConfirmando(null)}>
                    Cancelar
                  </Boton>
                </div>
              </>
            ) : (
              <>
                <p className="min-w-0 flex-1 text-sm">
                  Falta del <span className="font-semibold">{textoDeDia(fecha)}</span>
                </p>
                <Boton
                  tamano="chico"
                  aria-label={`Usar protector en la falta del ${textoDeDia(fecha)}`}
                  aria-describedby={sinProtector ? aviso : undefined}
                  disabled={sinProtector || ocupado}
                  onClick={() => setConfirmando(fecha)}
                >
                  Usar protector
                </Boton>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function TablaDeProbabilidades({ calidad, conSuerte }: { calidad: CalidadDeSobre; conSuerte: boolean }) {
  const normal = PROBABILIDADES[calidad];
  const potenciada = probabilidadesConSuerte(normal);
  return (
    <div className="px-4 pt-12 pb-6">
      <div className="mb-4 flex items-center gap-3">
        <ImagenConFallback src={assetUrl('sobre', calidad)} nombre={nombreDeSobre(calidad)} className="h-20 w-auto" />
        <div>
          <p className="font-titulo text-2xl leading-none font-semibold uppercase">{nombreDeSobre(calidad)}</p>
          <p className="mt-1 text-sm text-gris">Cada uno de los 3 premios sale con esta chance.</p>
        </div>
      </div>
      <table className="w-full text-sm">
        <caption className="sr-only">Probabilidad de cada rareza</caption>
        <thead>
          <tr className="border-b border-linea text-left text-xs text-gris">
            <th scope="col" className="py-2 font-semibold">Rareza</th>
            <th scope="col" className="py-2 text-right font-semibold">Chance</th>
            <th scope="col" className={cn('py-2 text-right font-semibold', conSuerte && 'text-tinta')}>Con Suerte Épica x2</th>
          </tr>
        </thead>
        <tbody>
          {(RAREZAS_DE_ITEM as readonly RarezaDeItem[]).map((r) => (
            <tr key={r} className="border-b border-linea last:border-0">
              <th scope="row" className="py-2 text-left font-normal">
                <span className="flex items-center gap-2">
                  <span aria-hidden className={cn('size-2.5 rounded-full', PUNTO_DE_RAREZA[r])} />
                  {NOMBRE_DE_RAREZA_DE_ITEM[r]}
                </span>
              </th>
              <td className="cifra py-2 text-right font-mono">{normal[r]} %</td>
              <td className={cn('cifra py-2 text-right font-mono', conSuerte ? 'font-semibold' : 'text-gris')}>{potenciada[r]} %</td>
            </tr>
          ))}
        </tbody>
      </table>
      {conSuerte && <p className="mt-3 text-sm text-gris">Tenés Suerte Épica activa: tus próximos sobres usan la columna de la derecha.</p>}
    </div>
  );
}

/** Sólo la cuenta de prueba (`dePrueba`): abre al instante cualquier calidad, con o sin suerte, sin guardar nada. */
function ModoPrueba({ alAbrir }: { alAbrir: (calidad: CalidadDeSobre, conSuerte: boolean) => void }) {
  const [calidad, setCalidad] = useState<CalidadDeSobre>('oro');
  const [conSuerte, setConSuerte] = useState(false);
  return (
    <details className="rounded-tarjeta border border-dashed border-borde-control/60 p-3">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-mono text-xs tracking-wide text-gris uppercase">
        <FlaskConical aria-hidden className="size-4" />
        Modo prueba
      </summary>
      <div className="mt-2 flex flex-col gap-3">
        <p className="text-sm text-gris">Es la cuenta de prueba: comprar no descuenta puntos y nada de lo que abras se guarda.</p>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            Calidad
            <select
              value={calidad}
              onChange={(e) => setCalidad(e.target.value as CalidadDeSobre)}
              className="min-h-11 rounded-[0.375rem] border border-linea bg-sup px-2 text-tinta"
            >
              {(CALIDADES_DE_SOBRE as readonly CalidadDeSobre[]).map((c) => (
                <option key={c} value={c}>{NOMBRE_DE_RAREZA[c]}</option>
              ))}
            </select>
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={conSuerte} onChange={(e) => setConSuerte(e.target.checked)} className="size-5 accent-[var(--club)]" />
            Con Suerte Épica x2
          </label>
          <Boton variante="contorno" tamano="chico" onClick={() => alAbrir(calidad, conSuerte)}>
            <Package aria-hidden className="size-4" />
            Abrir de prueba
          </Boton>
        </div>
      </div>
    </details>
  );
}
