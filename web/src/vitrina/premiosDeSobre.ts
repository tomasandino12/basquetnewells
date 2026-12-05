import { NOMBRE_DE_TITULO } from '@datos/economia.js';
import type { CalidadDeSobre, PremioDeSobre, RarezaDeItem } from '../datos/repositorio';
import { assetUrl } from './assets';
import { fondoPorId, stickerPorId } from './catalogo';
import { FONDOS_DE_CARTA } from './fondos';

/**
 * Dónde termina la tira termosellada de arriba, como fracción del alto del sobre recortado
 * (public/packs/sobre-*.webp, de scripts/packs/preparar.py). Medida en la foto: la tira (dentado, nervaduras y
 * las dos líneas de sellado) llega a la fila 184 de 1200 y el recorte empieza en la 103 y mide 994 → 0,081.
 * La spec estimaba 18 %; con eso el corte caía en medio del cuerpo. Si cambia el arte, volver a medir.
 */
export const FRACCION_DE_TIRA = 0.081;

/** Ancho / alto del webp recortado (600 × 984): el contenedor usa el mismo, así la imagen no se deforma. */
export const ASPECTO_DEL_SOBRE = 600 / 984;

/** El color del destello al abrir, el del metal de cada calidad. `club` se lee de la página (otro club, otro rojo). */
export const COLOR_DE_DESTELLO: Readonly<Record<CalidadDeSobre, string>> = Object.freeze({
  bronce: '#E0A36B',
  plata: '#F1F3F6',
  oro: '#F2C14E',
  club: 'club',
  leyenda: '#C9B8FF',
});

export const NOMBRE_DE_RAREZA_DE_ITEM: Readonly<Record<RarezaDeItem, string>> = Object.freeze({
  comun: 'Común',
  raro: 'Raro',
  epico: 'Épico',
  legendario: 'Legendario',
});

/** Épico, legendario y holo llevan festejo extra al darse vuelta. */
export const esPremioEspecial = (p: Pick<PremioDeSobre, 'rareza' | 'variante'>): boolean =>
  p.rareza === 'epico' || p.rareza === 'legendario' || p.variante === 'holo';

// Un id que todavía no tiene arte en web/ (la base sumó algo antes que la interfaz) igual se lee: «tribuna-rojinegra»
// → «Tribuna rojinegra». Mejor eso que una carta vacía.
const legible = (id: string): string => {
  const t = id.replace(/-/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

export type PremioParaMostrar = {
  nombre: string;
  /** Qué es, en palabras: «Sticker», «Escenario», «Fondo de carta», «Título». */
  clase: string;
  /** El webp del ítem; null para los títulos, que son sólo texto. */
  imagen: string | null;
};

/** Nombre, clase e imagen de un premio, con el arte que ya tiene la Vitrina. */
export function premioParaMostrar(p: Pick<PremioDeSobre, 'tipo' | 'id'>): PremioParaMostrar {
  switch (p.tipo) {
    case 'sticker': {
      const s = stickerPorId(p.id);
      return { nombre: s?.nombre ?? legible(p.id), clase: 'Sticker', imagen: s?.imageUrl ?? assetUrl('sticker', p.id) };
    }
    case 'fondo':
      return { nombre: fondoPorId(p.id)?.nombre ?? legible(p.id), clase: 'Escenario', imagen: assetUrl('escenario', p.id) };
    case 'fondo_carta':
      return {
        nombre: FONDOS_DE_CARTA.find((f) => f.id === p.id)?.nombre ?? legible(p.id),
        clase: 'Fondo de carta',
        imagen: assetUrl('fondo_carta', p.id),
      };
    case 'titulo':
      return { nombre: (NOMBRE_DE_TITULO as Record<string, string>)[p.id] ?? legible(p.id), clase: 'Título', imagen: null };
  }
}
