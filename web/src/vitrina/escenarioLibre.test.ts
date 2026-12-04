import { describe, expect, it } from 'vitest';
import { ESCENARIO_LIBRE, stickersDeEscenarioValidos } from '@datos/coleccion.js';
import type { StickerEnEscenario } from '../datos/repositorio';
import {
  LADO_DE_STICKER, VISIBLE_MINIMO, agregarSticker, afueraDelEscenario, alFrente, corazonPara, enElCorazon, escalarSticker,
  girarSticker, lugarAlSoltar, lugarLibre, moverSticker, normalizarCapas, quitarSticker,
} from './escenarioLibre';
import { CARTA_EN_LIENZO } from './lienzo';

const pegado = (instanceId: string, cambios: Partial<StickerEnEscenario> = {}): StickerEnEscenario => ({
  instanceId, stickerId: 'bandera', xPct: 8, yPct: 50, rotation: 0, scale: 1, zIndex: 1, ...cambios,
});

let n = 0;
const nuevoId = () => `i${++n}`;
const azarFijo = (v: number) => () => v;

describe('lugarAlSoltar', () => {
  it('deja exactamente donde se soltó todo lo que asoma: márgenes, esquinas y el borde de la carta', () => {
    expect(lugarAlSoltar(3.17, 91.42, 1)).toEqual({ xPct: 3.17, yPct: 91.42 });
    expect(lugarAlSoltar(50, 2.5, 1)).toEqual({ xPct: 50, yPct: 2.5 });
    // Medio escondido detrás del borde izquierdo de la carta: vale.
    expect(lugarAlSoltar(CARTA_EN_LIENZO.x + 1, 40, 1)).toEqual({ xPct: CARTA_EN_LIENZO.x + 1, yPct: 40 });
  });

  it('empuja al borde más cercano del corazón lo que quedaría sepultado detrás de la carta', () => {
    const c = corazonPara(1);
    expect(lugarAlSoltar(c.x + 2, 50, 1)).toEqual({ xPct: Math.round(c.x * 100) / 100, yPct: 50 });
    expect(lugarAlSoltar(60, c.y + c.alto - 1, 1)).toEqual({ xPct: 60, yPct: Math.round((c.y + c.alto) * 100) / 100 });
    const { xPct, yPct } = lugarAlSoltar(50, 50, 1);
    expect(enElCorazon(xPct, yPct, 1)).toBe(false);
  });

  it('en el borde del corazón asoma al menos VISIBLE_MINIMO del sticker, por fuera de la carta', () => {
    for (const scale of [0.8, 1, 1.3]) {
      const c = corazonPara(scale);
      const izquierda = c.x - (LADO_DE_STICKER * scale) / 2;
      expect((CARTA_EN_LIENZO.x - izquierda) / (LADO_DE_STICKER * scale)).toBeCloseTo(VISIBLE_MINIMO);
    }
  });

  it('acota el centro al escenario', () => {
    expect(lugarAlSoltar(-12, 140, 1)).toEqual({ xPct: 0, yPct: 100 });
  });
});

describe('agregarSticker', () => {
  it('pega uno nuevo arriba de los otros stickers, recto o apenas girado y fuera del corazón', () => {
    const lista = agregarSticker([pegado('a')], 'glorioso', { azar: azarFijo(0.9), nuevoId });
    const nuevo = lista[lista.length - 1]!;
    expect(nuevo).toMatchObject({ stickerId: 'glorioso', scale: 1, zIndex: 2 });
    expect(Math.abs(nuevo.rotation)).toBeLessThanOrEqual(10);
    expect(enElCorazon(nuevo.xPct, nuevo.yPct, 1)).toBe(false);
    expect(stickersDeEscenarioValidos(lista)).toBe(true);
  });

  it('el giro inicial va de -10° a 10°', () => {
    expect(agregarSticker([], 'bandera', { azar: azarFijo(0), nuevoId })[0].rotation).toBe(-10);
    expect(agregarSticker([], 'bandera', { azar: azarFijo(1), nuevoId })[0].rotation).toBe(10);
  });

  it('si se soltó en un lugar, va ahí (empujado si cayó sepultado)', () => {
    const [nuevo] = agregarSticker([], 'bandera', { nuevoId, en: { x: 93.21, y: 11.5 } });
    expect(nuevo).toMatchObject({ xPct: 93.21, yPct: 11.5 });
    const [tapado] = agregarSticker([], 'bandera', { nuevoId, en: { x: 50, y: 50 } });
    expect(enElCorazon(tapado.xPct, tapado.yPct, 1)).toBe(false);
  });

  it('el lugar libre se aleja de los que ya están', () => {
    const lugar = lugarLibre([pegado('a', { xPct: 8, yPct: 10 })], azarFijo(0));
    expect(Math.hypot(lugar.xPct - 8, lugar.yPct - 10)).toBeGreaterThan(50);
  });

  it(`hasta ${ESCENARIO_LIBRE.maxStickers}, todos válidos para la base, y con lugar distinto`, () => {
    let lista: StickerEnEscenario[] = [];
    for (let i = 0; i < ESCENARIO_LIBRE.maxStickers + 3; i++) lista = agregarSticker(lista, 'bandera', { azar: Math.random, nuevoId });
    expect(lista).toHaveLength(ESCENARIO_LIBRE.maxStickers);
    expect(stickersDeEscenarioValidos(lista)).toBe(true);
    expect(new Set(lista.map((p) => `${p.xPct},${p.yPct}`)).size).toBe(lista.length);
  });
});

describe('editar uno pegado', () => {
  const lista = [pegado('a', { zIndex: 1 }), pegado('b', { zIndex: 2 }), pegado('c', { zIndex: 3 })];

  it('moverlo lo deja en coordenadas continuas, sin redondear a lugares', () => {
    expect(moverSticker(lista, 'b', 87.654, 63.21).find((p) => p.instanceId === 'b')).toMatchObject({ xPct: 87.65, yPct: 63.21 });
  });

  it('al tocarlo pasa adelante de los demás stickers, con capas de 1 a n', () => {
    const r = alFrente(lista, 'a');
    expect(r.map((p) => [p.instanceId, p.zIndex])).toEqual([['a', 3], ['b', 1], ['c', 2]]);
  });

  it('el giro y la escala tienen tope', () => {
    let r = lista;
    for (let i = 0; i < 5; i++) r = girarSticker(r, 'a', 15);
    expect(r[0].rotation).toBe(ESCENARIO_LIBRE.giroMaximo);
    for (let i = 0; i < 9; i++) r = escalarSticker(r, 'a', 0.1);
    expect(r[0].scale).toBe(ESCENARIO_LIBRE.escalaMaxima);
    for (let i = 0; i < 9; i++) r = escalarSticker(r, 'a', -0.1);
    expect(r[0].scale).toBe(ESCENARIO_LIBRE.escalaMinima);
    expect(stickersDeEscenarioValidos(r)).toBe(true);
  });

  it('agrandado al borde de la carta, se vuelve a ubicar para que siga asomando', () => {
    const c = corazonPara(1);
    const r = escalarSticker([pegado('a', { xPct: c.x, yPct: 50 })], 'a', 0.3);
    expect(enElCorazon(r[0].xPct, r[0].yPct, r[0].scale)).toBe(false);
  });

  it('quitarlo renumera las capas', () => {
    expect(quitarSticker(lista, 'b').map((p) => p.zIndex)).toEqual([1, 2]);
    expect(normalizarCapas([pegado('x', { zIndex: 7 }), pegado('y', { zIndex: 3 })]).map((p) => p.zIndex)).toEqual([2, 1]);
  });

  it('soltado afuera del escenario, vuelve al cajón', () => {
    expect(afueraDelEscenario(50, 110)).toBe(true);
    expect(afueraDelEscenario(-5, 50)).toBe(true);
    expect(afueraDelEscenario(101, 99)).toBe(false);
  });
});
