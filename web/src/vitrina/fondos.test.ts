// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contraste } from '../contraste';
import { FONDOS_DE_CARTA, degradadoDeFondo, fondoDeCartaPorId, fondoPorDefecto, tonoMasClaro } from './fondos';
import type { Rareza } from './rareza';

const css = readFileSync(new URL('./vitrina.css', import.meta.url), 'utf8');
const estilos = readFileSync(new URL('../estilos.css', import.meta.url), 'utf8');

const CALIDADES: Rareza[] = ['bronce', 'plata', 'oro', 'club', 'leyenda'];

/** El cuerpo de la regla `selector { … }` de vitrina.css. */
function regla(selector: string): string {
  const inicio = css.indexOf(`${selector} {`);
  if (inicio < 0) throw new Error(`vitrina.css no tiene ${selector}`);
  return css.slice(inicio, css.indexOf('}', inicio));
}
const propiedad = (cuerpo: string, nombre: string): string | undefined => new RegExp(`${nombre}:\\s*([^;]+);`).exec(cuerpo)?.[1].trim();

// ---- Colores: #RRGGBB y mezclas, para medir lo que el CSS pinta (la placa semi-opaca sobre cada fondo) ----
const aRgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const aHex = (rgb: number[]): string => `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;
/** `pct` % de `a` y el resto de `b`. */
const mezclar = (a: string, b: string, pct: number): string => aHex(aRgb(a).map((c, i) => (c * pct) / 100 + (aRgb(b)[i] * (100 - pct)) / 100));

/** El color de la calidad (o el base): un hex plano o la mezcla del Club, que se resuelve con el color del club dado. */
function resolver(valor: string, club: string): string {
  if (/^#[0-9A-Fa-f]{6}$/.test(valor)) return valor;
  if (valor === 'var(--club)') return club;
  const mezcla = /^color-mix\(in srgb, var\(--club\) (\d+)%, (#[0-9A-Fa-f]{3,6})\)$/.exec(valor);
  if (!mezcla) throw new Error(`No sé resolver ${valor}`);
  const otro = mezcla[2].length === 4 ? `#${[...mezcla[2].slice(1)].map((c) => c + c).join('')}` : mezcla[2];
  return mezclar(club, otro, Number(mezcla[1]));
}

const CLUB_DEL_PILOTO = /--club:\s*(#[0-9A-Fa-f]{6})/.exec(estilos)![1];

type Acabado = { hi: string; mid: string; dark: string; lip: string; placa: string; texto: string; sub: string; acento: string };

/** Lo que define el CSS para una calidad; lo que no redefine lo hereda de la base (la de «sin medir»). */
function acabado(calidad: Rareza | null, club = CLUB_DEL_PILOTO): Acabado {
  const base = regla('.vt-carta');
  const propia = calidad ? regla(`.vt-carta[data-rareza='${calidad}']`) : '';
  const leer = (nombre: string): string => {
    const v = propiedad(propia, nombre) ?? propiedad(base, nombre);
    if (!v) throw new Error(`Falta ${nombre} en ${calidad ?? 'la base'}`);
    return resolver(v, club);
  };
  return { hi: leer('--metal-hi'), mid: leer('--metal-mid'), dark: leer('--metal-dark'), lip: leer('--metal-lip'), placa: leer('--placa'), texto: leer('--texto'), sub: leer('--texto-sub'), acento: leer('--acento') };
}

const ALFA_DE_PLACA = Number(propiedad(regla('.vt-carta'), '--placa-alfa'));
/** La placa semi-opaca sobre el tono de fondo que haya detrás. */
const placaSobre = (placa: string, fondo: string): string => mezclar(placa, fondo, ALFA_DE_PLACA * 100);

describe('fondos de la carta', () => {
  it('cada fondo tiene id único, tonos #RRGGBB y una trama (o su imagen)', () => {
    const ids = FONDOS_DE_CARTA.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const fondo of FONDOS_DE_CARTA) {
      expect(fondo.colores.length).toBeGreaterThanOrEqual(2);
      for (const color of fondo.colores) expect(color).toMatch(/^#[0-9A-Fa-f]{6}$/);
      if (!fondo.imagen) expect(fondo.formas.length).toBeGreaterThan(0);
      expect(degradadoDeFondo(fondo)).toContain(fondo.colores[0]);
      expect(fondoDeCartaPorId(fondo.id)).toBe(fondo);
    }
  });

  it('no hay halos ni desenfoques: la trama es de bordes nítidos', () => {
    for (const fondo of FONDOS_DE_CARTA) expect(JSON.stringify(fondo.formas)).not.toMatch(/blur|filter|radialGradient/i);
  });

  it('por defecto lleva uno por calidad y las ediciones especiales traen el suyo', () => {
    const porCalidad = CALIDADES.map((c) => fondoPorDefecto(c));
    expect(new Set(porCalidad).size).toBe(CALIDADES.length);
    const porEdicion = (['destacado', 'en_llamas', 'volvio', 'record'] as const).map((e) => fondoPorDefecto('plata', e));
    expect(new Set(porEdicion).size).toBe(4);
    for (const id of porEdicion) expect(porCalidad).not.toContain(id);
    expect(fondoPorDefecto(null)).toBe('marmol');
  });
});

describe('acabados de la carta (vitrina.css)', () => {
  it('cada calidad tiene su bisel (4 tonos distintos) y su placa propios', () => {
    const vistos = new Set<string>();
    for (const calidad of CALIDADES) {
      const a = acabado(calidad);
      // Los cuatro tonos del bisel se distinguen entre sí: brillo, medio, sombra y labio.
      expect(new Set([a.hi, a.mid, a.dark, a.lip]).size).toBe(4);
      // El brillo es más claro que el medio y éste que la sombra: si no, no hay bisel.
      expect(contraste(a.hi, '#000000')).toBeGreaterThan(contraste(a.dark, '#000000'));
      vistos.add(`${a.hi}|${a.mid}|${a.placa}`);
      // La placa es oscura: la letra clara tiene que apoyarse en un fondo oscuro.
      expect(contraste(a.placa, '#000000')).toBeLessThan(2);
    }
    expect(vistos.size).toBe(CALIDADES.length);
  });

  it('contraste de stats ≥ 4,5 en todos los fondos', () => {
    // El peor caso de cada fondo es su tono más claro; y como en la 2b la tienda vende fondos nuevos, también
    // se mide contra el blanco: la placa tiene que sostener la lectura sea cual sea el fondo.
    const peores = [...FONDOS_DE_CARTA.map((f) => ({ nombre: f.id, tono: tonoMasClaro(f) })), { nombre: 'blanco', tono: '#FFFFFF' }];
    for (const calidad of [null, ...CALIDADES]) {
      const a = acabado(calidad);
      for (const { nombre, tono } of peores) {
        const placa = placaSobre(a.placa, tono);
        for (const [que, color] of [['valor', a.texto], ['nombre del stat', a.sub], ['acento', a.acento]] as const) {
          expect(contraste(color, placa), `${calidad ?? 'sin medir'} · ${que} sobre ${nombre}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it('el acento del Club se lee aunque el club sea muy oscuro', () => {
    // Multi-club: el color del club lo pone cada club. Con un club casi negro, el acento aclarado igual llega.
    for (const club of ['#000000', '#0A1F44', '#D9122E', '#FFD400']) {
      const a = acabado('club', club);
      for (const fondo of FONDOS_DE_CARTA) {
        expect(contraste(a.acento, placaSobre(a.placa, tonoMasClaro(fondo))), `${club} sobre ${fondo.id}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe('foto de la carta (vitrina.css)', () => {
  it('la foto no tiene opacidad, mezcla ni máscara', () => {
    const cuerpo = regla('.vt-foto');
    expect(propiedad(cuerpo, 'opacity')).toBe('1');
    expect(propiedad(cuerpo, 'mix-blend-mode')).toBe('normal');
    expect(cuerpo).not.toMatch(/mask/);
    expect(cuerpo).toMatch(/drop-shadow\(0 8px 16px rgba\(0, 0, 0, \.9\)\)/);
  });

  it('el acabado va debajo de la foto, y el HUD arriba', () => {
    const z = (cuerpo: string) => Number(propiedad(cuerpo, 'z-index'));
    expect(z(regla('.vt-arte'))).toBe(1);
    expect(z(regla('.vt-acabado'))).toBe(2);
    expect(z(regla("[data-zona='foto']"))).toBe(3);
    expect(z(regla('.vt-hud'))).toBe(4);
  });

  it('el CSS de la Vitrina no tiene gradientes repetidos', () => {
    expect(css).not.toMatch(/repeating-(linear|radial|conic)-gradient/);
  });

  it('ninguna capa tiene grilla de puntos', () => {
    // Una grilla es un radial-gradient con tamaño de celda: `radial-gradient(...) x y / Ncqw Ncqw`.
    expect(css).not.toMatch(/radial-gradient\([^;]*\)[^;]*\/\s*[\d.]+cqw\s+[\d.]+cqw/);
    expect(css).not.toMatch(/--acabado-textura|vt-acabado-textura|vt-merito\s*\{/);
  });

  it('el acabado no tiene máscara sobre el rostro', () => {
    expect(regla('.vt-acabado')).not.toMatch(/mask/);
  });

  it('el reflejo no pasa de 0,12 en ninguna calidad', () => {
    const bloque = css.slice(css.indexOf('.vt-brillo {'), css.indexOf('/* El cambio de división'));
    const alfas = [...bloque.matchAll(/rgba\([^)]*,\s*(\.?\d*\.?\d+)\)/g)].map((m) => Number(m[1]));
    expect(alfas.length).toBeGreaterThan(0);
    for (const a of alfas) expect(a).toBeLessThanOrEqual(0.12);
    expect(bloque).not.toMatch(/mix-blend-mode/);
  });
});
