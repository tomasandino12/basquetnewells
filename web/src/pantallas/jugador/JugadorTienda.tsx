import { Award, Clock, Coins, FlaskConical, Package, ShieldCheck, Sparkles, Store, Zap, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { CALIDADES_DE_SOBRE, PROBABILIDADES, RAREZAS_DE_ITEM, probabilidadesConSuerte } from '@datos/economia.js';
import { Boton } from '../../components/ui/button';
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
  const [probabilidades, setProbabilidades] = useState<CalidadDeSobre | null>(null);
  const suerte = tienda.buffs.some((b) => b.tipo === 'suerte_epica_x2');
  const resultado = useRef<HTMLDivElement>(null);
  // Se compra abajo y el resultado (con «Abrir ahora») sale arriba: se lo trae a la vista para que no pase de largo.
  useEffect(() => {
    if (error || comprado || recien) resultado.current?.scrollIntoView?.({ block: 'center' });
  }, [error, comprado, recien]);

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
    try {
      const compra = await comprar.mutateAsync(articulo);
      if (!compra) throw new Error('No se pudo comprar.');
      if (articulo.tipo === 'sobre') setRecien({ calidad: articulo.id, sobreId: compra.sobre });
      else setComprado(`Listo: ${nombre} ya es tuyo.`);
    } catch (e) {
      setError(textoDeErrorDeEconomia(e, 'No se pudo comprar. Probá de nuevo.'));
    }
  }

  async function alCubrir(fecha: string) {
    setError('');
    setRecien(null);
    setComprado('');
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
      <Billetera tienda={tienda} sobres={sobres} alAbrir={abrirGuardado} />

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
          <div role="status" className="flex flex-wrap items-center gap-3 rounded-tarjeta bg-sube-fondo p-3">
            <p className="min-w-0 flex-1 text-sm font-semibold">
              {tienda.dePrueba
                ? `${nombreDeSobre(recien.calidad)} de prueba: no se guardó.`
                : `Compraste un ${nombreDeSobre(recien.calidad)}. Te espera en «Para abrir».`}
            </p>
            <Boton
              tamano="chico"
              onClick={() =>
                recien.sobreId ? abrirGuardado({ id: recien.sobreId, calidad: recien.calidad }) : abrirDePrueba(recien.calidad, false)
              }
            >
              Abrir ahora
            </Boton>
          </div>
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
            <li key={s.calidad} className={cn(TARJETA, 'flex flex-col gap-2 p-3')}>
              <div className="relative">
                <ImagenConFallback
                  src={assetUrl('sobre', s.calidad)}
                  nombre={nombreDeSobre(s.calidad)}
                  className="mx-auto h-auto w-full max-w-[8rem]"
                />
                <button
                  type="button"
                  aria-label={`Probabilidades del ${nombreDeSobre(s.calidad)}`}
                  onClick={() => setProbabilidades(s.calidad)}
                  className="absolute -top-1 -right-1 grid size-11 place-items-center rounded-full outline-offset-[-4px] focus-visible:outline-2 focus-visible:outline-tinta"
                >
                  <span aria-hidden className="grid size-7 place-items-center rounded-full border border-linea bg-sup font-mono text-sm font-semibold">
                    ?
                  </span>
                </button>
              </div>
              <p className="font-semibold">{NOMBRE_DE_RAREZA[s.calidad]}</p>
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

      <Hoja
        abierta={abierto !== null}
        alCambiar={(a) => !a && setAbierto(null)}
        titulo="Abrir sobre"
        descripcion="Un sobre con 3 premios."
        etiquetaCerrar="Cerrar el sobre"
      >
        {abierto && (
          <div className="px-4 pt-12 pb-6">
            <SobreConPremios calidad={abierto.calidad} abrir={abierto.abrir} alCerrar={() => setAbierto(null)} />
          </div>
        )}
      </Hoja>
    </div>
  );
}

function Billetera({ tienda, sobres, alAbrir }: { tienda: EstadoDeTienda; sobres: MisSobres | null; alAbrir: (s: SobreSinAbrir) => void }) {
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
        <p className={SUBTITULO}>Para abrir</p>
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
  return (
    <li className={cn(TARJETA, 'flex flex-col gap-2 p-3')}>
      <div className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-[0.5rem] bg-sup-2">
        {imagen ? (
          <ImagenConFallback
            src={imagen}
            nombre={nombreCompleto}
            className={cn('size-full', item.tipo === 'sticker' ? 'object-contain p-3' : 'object-cover')}
          />
        ) : (
          <span className="flex flex-col items-center gap-1 px-2 text-center">
            <Award aria-hidden className="size-6 text-club-texto" />
            <span className="font-titulo text-lg leading-tight font-semibold uppercase">{nombre}</span>
          </span>
        )}
        {holo && (
          <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-negro px-2 py-0.5 text-xs font-semibold text-sobre-negro">
            <Sparkles aria-hidden className="size-3" />
            Holo
          </span>
        )}
      </div>
      <div className="min-w-0">
        <p className="line-clamp-2 font-semibold leading-tight">{nombre}</p>
        <p className="flex items-center gap-1.5 text-xs text-gris">
          <span aria-hidden className={cn('size-2 shrink-0 rounded-full', PUNTO_DE_RAREZA[item.rareza])} />
          {clase} · {NOMBRE_DE_RAREZA_DE_ITEM[item.rareza]}
        </p>
      </div>
      <Precio precio={item.precio} />
      {item.loTenes ? (
        <p className="mt-auto rounded-btn bg-sup-2 py-2 text-center text-sm font-semibold text-gris">Ya lo tenés</p>
      ) : (
        <BotonDeCompra
          nombre={nombreCompleto}
          precio={item.precio}
          saldo={saldo}
          puede={puede}
          ocupado={ocupado}
          alComprar={() => alComprar({ tipo: item.tipo, id: item.id, variante: item.variante }, nombreCompleto)}
        />
      )}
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
