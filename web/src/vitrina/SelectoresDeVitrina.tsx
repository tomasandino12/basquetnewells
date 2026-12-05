import { useId, useState, type ReactNode } from 'react';
import { Check, Lock } from 'lucide-react';
import { CATALOGO, NOMBRE_DE_TITULO } from '@datos/economia.js';
import { cn } from '../lib/cn';
import { assetUrl, type TipoDeAsset } from './assets';
import { ImagenConFallback } from './ImagenConFallback';
import { premioParaMostrar } from './premiosDeSobre';

type ItemDelCatalogo = { tipo: string; id: string; origen: 'inicial' | 'sobre' | 'merito' };
const ITEMS = CATALOGO as readonly ItemDelCatalogo[];

/** Cómo se consigue lo que todavía no tiene: lo dice el candado. */
const COMO_SE_CONSIGUE: Record<ItemDelCatalogo['origen'], string> = {
  inicial: 'sale en sobres',
  sobre: 'sale en sobres',
  merito: 'se gana con un mérito',
};

/** Lo del catálogo de un tipo, primero lo que tiene (en el orden del catálogo) y después lo bloqueado. */
function delCatalogo(tipo: 'fondo' | 'fondo_carta' | 'titulo', tiene: readonly string[]) {
  const propios = new Set(tiene);
  const lista = ITEMS.filter((i) => i.tipo === tipo).map((i) => ({
    ...i,
    nombre: premioParaMostrar({ tipo, id: i.id }).nombre,
    propio: propios.has(i.id),
  }));
  return [...lista.filter((i) => i.propio), ...lista.filter((i) => !i.propio)];
}

type PropsDeImagenes = {
  tiene: readonly string[];
  elegido: string | null;
  alElegir: (id: string | null) => void;
};

/** Escenarios (el fondo de la Vitrina): miniaturas 16:9 con el webp de public/escenarios. */
export function SelectorDeEscenario(props: PropsDeImagenes) {
  return <SelectorDeImagenes {...props} tipo="fondo" asset="escenario" leyenda="Escenario" ninguno="Sin escenario" />;
}

/** Fondos de carta (lo de adentro del escudo): miniaturas con el webp de public/fondos-carta. */
export function SelectorDeFondoDeCarta(props: PropsDeImagenes) {
  return <SelectorDeImagenes {...props} tipo="fondo_carta" asset="fondo_carta" leyenda="Fondo de carta" ninguno="El de tu calidad" />;
}

/**
 * Una grilla de tarjetas 16:9 para elegir una (o ninguna). Las imágenes las sube Tomás: si todavía no están, la tarjeta
 * es una superficie neutra con el nombre (ImagenConFallback). Nada se dibuja con degradados. Lo que no tiene se ve con
 * candado y dice cómo se consigue; tocarlo no lo elige, sólo lo cuenta.
 */
function SelectorDeImagenes({ tiene, elegido, alElegir, tipo, asset, leyenda, ninguno }: PropsDeImagenes & {
  tipo: 'fondo' | 'fondo_carta';
  asset: TipoDeAsset;
  leyenda: string;
  ninguno: string;
}) {
  const grupo = useId();
  const [aviso, setAviso] = useState('');
  const items = delCatalogo(tipo, tiene);
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
      <legend className="sr-only">{leyenda}</legend>
      <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0">
        <li>
          <Opcion grupo={grupo} nombre={ninguno} elegida={elegido === null} alElegir={() => alElegir(null)}>
            <span className="grid aspect-video w-full place-items-center rounded-[0.5rem] border border-dashed border-borde-control text-xs text-gris">
              {ninguno}
            </span>
          </Opcion>
        </li>
        {items.map((i) => (
          <li key={i.id}>
            <Opcion
              grupo={grupo}
              nombre={i.nombre}
              elegida={elegido === i.id}
              bloqueada={i.propio ? null : COMO_SE_CONSIGUE[i.origen]}
              alElegir={() => alElegir(i.id)}
              alTocarBloqueada={() => setAviso(`${i.nombre}: todavía no es tuyo, ${COMO_SE_CONSIGUE[i.origen]}.`)}
            >
              <span className="relative block aspect-video w-full overflow-hidden rounded-[0.5rem]">
                <ImagenConFallback src={assetUrl(asset, i.id)} nombre={i.nombre} className={cn('size-full rounded-[0.5rem]', !i.propio && 'opacity-45 grayscale')} />
                {!i.propio && (
                  <span aria-hidden className="absolute right-1.5 bottom-1.5 grid size-6 place-items-center rounded-full bg-tinta text-fondo">
                    <Lock className="size-3.5" strokeWidth={2.5} />
                  </span>
                )}
              </span>
            </Opcion>
          </li>
        ))}
      </ul>
      <p className="m-0 min-h-5 text-sm text-gris" aria-live="polite">{aviso}</p>
    </fieldset>
  );
}

/** Los subtítulos que tiene (y los bloqueados con candado): uno o ninguno, debajo del nombre en la carta. */
export function SelectorDeTitulo({ tiene, elegido, alElegir }: PropsDeImagenes) {
  const grupo = useId();
  const [aviso, setAviso] = useState('');
  const items = delCatalogo('titulo', tiene);
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
      <legend className="sr-only">Subtítulo</legend>
      <p className="m-0 text-sm text-gris">Va debajo de tu nombre en la carta. Se ganan en los sobres y con méritos.</p>
      <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0">
        <li className="col-span-2">
          <Opcion grupo={grupo} nombre="Sin subtítulo" elegida={elegido === null} alElegir={() => alElegir(null)} pastilla>
            Sin subtítulo
          </Opcion>
        </li>
        {items.map((i) => (
          <li key={i.id}>
            <Opcion
              grupo={grupo}
              nombre={(NOMBRE_DE_TITULO as Record<string, string>)[i.id] ?? i.nombre}
              elegida={elegido === i.id}
              bloqueada={i.propio ? null : COMO_SE_CONSIGUE[i.origen]}
              alElegir={() => alElegir(i.id)}
              alTocarBloqueada={() => setAviso(`${i.nombre}: todavía no es tuyo, ${COMO_SE_CONSIGUE[i.origen]}.`)}
              pastilla
            >
              <span className="min-w-0 truncate">{i.nombre}</span>
              {!i.propio && <Lock aria-hidden className="size-3.5 shrink-0" strokeWidth={2.5} />}
            </Opcion>
          </li>
        ))}
      </ul>
      <p className="m-0 min-h-5 text-sm text-gris" aria-live="polite">{aviso}</p>
    </fieldset>
  );
}

/**
 * Una opción: un radio de verdad (flechas y espacio, como cualquier grupo) con su cara. La bloqueada no se puede
 * elegir (`aria-disabled`, no `disabled`: así se enfoca y el lector cuenta cómo se consigue).
 */
function Opcion({ grupo, nombre, elegida, bloqueada = null, alElegir, alTocarBloqueada, pastilla = false, children }: {
  grupo: string;
  nombre: string;
  elegida: boolean;
  bloqueada?: string | null;
  alElegir: () => void;
  alTocarBloqueada?: () => void;
  pastilla?: boolean;
  children: ReactNode;
}) {
  return (
    // `relative`: el input sr-only es absoluto y, sin esto, se escapa del panel con scroll y lo ensancha.
    <label className={cn('relative flex cursor-pointer flex-col gap-1.5', bloqueada && 'cursor-not-allowed')}>
      <input
        type="radio"
        name={grupo}
        checked={elegida}
        aria-disabled={bloqueada ? true : undefined}
        aria-label={bloqueada ? `${nombre}, bloqueado: ${bloqueada}` : nombre}
        onChange={() => (bloqueada ? alTocarBloqueada?.() : alElegir())}
        onClick={(e) => {
          // Un radio bloqueado no se marca: el click se frena y sólo se cuenta cómo conseguirlo.
          if (bloqueada) {
            e.preventDefault();
            alTocarBloqueada?.();
          }
        }}
        className="peer sr-only"
      />
      {pastilla ? (
        <span
          aria-hidden
          className={cn(
            'flex min-h-11 items-center justify-between gap-2 rounded-full border border-linea bg-sup px-4 text-sm font-semibold outline-offset-2',
            'peer-focus-visible:outline-2 peer-focus-visible:outline-tinta',
            elegida && 'border-tinta bg-tinta text-fondo',
            bloqueada && 'text-gris',
          )}
        >
          {children}
          {elegida && <Check className="size-4 shrink-0" strokeWidth={2.75} />}
        </span>
      ) : (
        <>
          <span
            aria-hidden
            className={cn(
              'relative block rounded-[0.625rem] p-0.5 outline-offset-2 peer-focus-visible:outline-2 peer-focus-visible:outline-tinta',
              elegida ? 'ring-3 ring-tinta' : 'ring-1 ring-linea',
            )}
          >
            {children}
            {elegida && (
              <span className="absolute top-1.5 left-1.5 grid size-6 place-items-center rounded-full bg-tinta text-fondo">
                <Check className="size-3.5" strokeWidth={2.75} />
              </span>
            )}
          </span>
          <span aria-hidden className={cn('text-xs leading-tight', elegida && 'font-semibold', bloqueada && 'text-gris')}>
            {nombre}
            {bloqueada && <span className="block text-gris">{bloqueada}</span>}
          </span>
        </>
      )}
    </label>
  );
}
