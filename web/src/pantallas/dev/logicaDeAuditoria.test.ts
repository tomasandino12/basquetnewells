import { describe, expect, it } from 'vitest';
import {
  CLAVE_DE_ESTADOS,
  armarReporte,
  filtrar,
  grupoDeSticker,
  guardarEstados,
  leerEstados,
  unirDiagnosticoYCatalogo,
  type Diagnostico,
  type EntradaDeAuditoria,
} from './logicaDeAuditoria';

const diag = (id: string, extra: Partial<Diagnostico> = {}): Diagnostico => ({
  archivo: `${id}.webp`, id, ancho: 300, alto: 300, kb: 10, sospechoso: false, motivos: [], ...extra,
});
const stk = (id: string, categoria: string, archivo = id) => ({ id, nombre: `Nombre ${id}`, categoria, imageUrl: `/public/stickers/${archivo}.webp?url` });

function memoria(inicial: Record<string, string> = {}) {
  const datos = { ...inicial };
  return { getItem: (k: string) => datos[k] ?? null, setItem: (k: string, v: string) => { datos[k] = v; }, datos };
}

describe('auditoría de stickers (lógica)', () => {
  it('agrupa jugadores y equipos NBA', () => {
    expect(grupoDeSticker('lakers-24', 'nba')).toBe('nba-jugadores');
    expect(grupoDeSticker('nba-bulls-23', 'nba')).toBe('nba-jugadores');
    expect(grupoDeSticker('tres-leyendas', 'nba')).toBe('nba-jugadores');
    expect(grupoDeSticker('warriors-festejo', 'nba')).toBe('nba-jugadores');
    expect(grupoDeSticker('jugador-pelota', 'nba')).toBe('nba-jugadores');
    expect(grupoDeSticker('nba-celtics', 'nba')).toBe('nba-equipos');
    expect(grupoDeSticker('trofeo-nba', 'nba')).toBe('nba-equipos');
    expect(grupoDeSticker('bandera', 'newells')).toBe('newells');
    expect(grupoDeSticker('zapatillas', 'basquet')).toBe('basquet');
    expect(grupoDeSticker('triple', 'logros')).toBe('logros');
  });

  it('une por archivo (aunque el id del catálogo sea otro) y lista huérfanos de los dos lados', () => {
    const { entradas, sinCatalogo, sinArchivo } = unirDiagnosticoYCatalogo(
      [diag('bandera'), diag('nba-lakers-24'), diag('suelto')],
      [stk('bandera', 'newells'), stk('lakers-24', 'nba', 'nba-lakers-24'), stk('fantasma', 'basquet')],
    );
    expect(entradas.map((e) => e.id)).toEqual(['bandera', 'lakers-24']);
    expect(entradas[1].archivo).toBe('nba-lakers-24.webp');
    expect(entradas[1].grupo).toBe('nba-jugadores');
    expect(sinCatalogo).toEqual(['suelto.webp']);
    expect(sinArchivo).toEqual(['fantasma']);
  });

  const entradas: EntradaDeAuditoria[] = unirDiagnosticoYCatalogo(
    [diag('a', { sospechoso: true, motivos: ['baja-resolucion'] }), diag('b'), diag('nba-celtics')],
    [stk('a', 'newells'), stk('b', 'logros'), stk('nba-celtics', 'nba')],
  ).entradas;

  it('filtra sospechosos', () => {
    expect(filtrar(entradas, 'sospechosos').map((e) => e.id)).toEqual(['a']);
    expect(filtrar(entradas, 'todos')).toHaveLength(3);
    expect(filtrar(entradas, 'nba-equipos').map((e) => e.id)).toEqual(['nba-celtics']);
    expect(filtrar(entradas, 'newells').map((e) => e.id)).toEqual(['a']);
  });

  it('el estado por defecto es queda', () => {
    expect(leerEstados(memoria())).toEqual({});
    const r = armarReporte(entradas, {});
    expect(r.datos.para_recuperar).toEqual([]);
    expect(r.datos.para_borrar).toEqual([]);
  });

  it('el reporte lista sólo recuperar y borrar con su archivo', () => {
    const r = armarReporte(entradas, { a: 'rehacer', b: 'borrar', 'nba-celtics': 'queda' });
    expect(r.datos.para_recuperar).toEqual([{ id: 'a', nombre: 'Nombre a', archivo: 'a.webp' }]);
    expect(r.datos.para_borrar).toEqual([{ id: 'b', nombre: 'Nombre b', archivo: 'b.webp' }]);
    expect(r.texto).toContain('"para_recuperar"');
    expect(r.texto).toContain('## Para recuperar');
    expect(r.texto).toContain('b.webp');
    expect(r.texto).not.toContain('nba-celtics');
  });

  it('tolera localStorage roto o ausente', () => {
    expect(leerEstados(memoria({ [CLAVE_DE_ESTADOS]: '{no es json' }))).toEqual({});
    expect(leerEstados(memoria({ [CLAVE_DE_ESTADOS]: '[1,2]' }))).toEqual({});
    expect(leerEstados(memoria({ [CLAVE_DE_ESTADOS]: JSON.stringify({ a: 'borrar', b: 'cualquiera', c: 3 }) }))).toEqual({ a: 'borrar' });
    expect(leerEstados(null)).toEqual({});
    expect(() => guardarEstados(null, { a: 'borrar' })).not.toThrow();
    const roto = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
    expect(leerEstados(roto)).toEqual({});
    expect(() => guardarEstados(roto, { a: 'borrar' })).not.toThrow();
  });

  it('guarda sin los «queda» (es el valor por defecto)', () => {
    const m = memoria();
    guardarEstados(m, { a: 'rehacer', b: 'queda' });
    expect(JSON.parse(m.datos[CLAVE_DE_ESTADOS])).toEqual({ a: 'rehacer' });
  });
});
