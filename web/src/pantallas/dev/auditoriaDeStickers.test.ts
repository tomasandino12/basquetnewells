import { describe, expect, it } from 'vitest';
import { STICKERS } from '../../vitrina/catalogo';
import auditoria from './auditoriaDeStickers.json';

type Entrada = { archivo: string; id: string; ancho: number; alto: number; kb: number; sospechoso: boolean; motivos: string[] };
const entradas = auditoria as Entrada[];
const MOTIVOS = ['baja-resolucion', 'borde-ruidoso', 'halo-claro'];

// El archivo real sale de la URL que resolvió Vite (el catálogo mapea algunos ids a otro nombre de webp).
const archivoDe = (imageUrl: string) => decodeURIComponent(imageUrl.split('?')[0].split('/').pop() ?? '');

describe('auditoría de stickers', () => {
  it('el diagnóstico cubre todos los webp del catálogo', () => {
    const auditados = new Set(entradas.map((e) => e.archivo));
    const faltan = STICKERS.map((s) => archivoDe(s.imageUrl)).filter((a) => !auditados.has(a));
    expect(faltan).toEqual([]);
  });

  it('cada entrada tiene medidas y motivos coherentes con sospechoso', () => {
    expect(entradas.length).toBeGreaterThan(0);
    for (const e of entradas) {
      expect(e.archivo).toBe(`${e.id}.webp`);
      expect(e.ancho).toBeGreaterThan(0);
      expect(e.alto).toBeGreaterThan(0);
      expect(e.kb).toBeGreaterThan(0);
      expect(e.sospechoso).toBe(e.motivos.length > 0);
      for (const m of e.motivos) expect(MOTIVOS).toContain(m);
      expect(e.motivos.includes('baja-resolucion')).toBe(Math.min(e.ancho, e.alto) < 200);
    }
  });

  it('está ordenado por archivo', () => {
    const nombres = entradas.map((e) => e.archivo);
    expect(nombres).toEqual([...nombres].sort());
  });
});
