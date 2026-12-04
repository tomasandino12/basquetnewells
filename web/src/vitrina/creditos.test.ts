import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ARCHIVOS, LIBRERIAS, esCcBy } from './creditos';

const leerJson = (ruta: string): Record<string, unknown> => JSON.parse(readFileSync(new URL(ruta, import.meta.url), 'utf8')) as Record<string, unknown>;

const dependencias = Object.keys(leerJson('../../package.json').dependencies as Record<string, string>);

describe('créditos', () => {
  it('toda dependency de web/package.json está acreditada', () => {
    const acreditadas = LIBRERIAS.map((l) => l.paquete);
    expect([...acreditadas].sort()).toEqual([...dependencias].sort());
    expect(new Set(acreditadas).size).toBe(acreditadas.length);
  });

  it('cada librería dice la licencia de su propio package.json, y ninguna es GPL', () => {
    for (const { paquete, licencia } of LIBRERIAS) {
      const real = leerJson(`../../node_modules/${paquete}/package.json`).license;
      expect(licencia, paquete).toBe(real);
      expect(licencia, paquete).not.toMatch(/GPL/i);
    }
  });

  it('cada asset CC BY tiene autor y enlace', () => {
    for (const archivo of ARCHIVOS.filter((a) => esCcBy(a.licencia))) {
      expect(archivo.autor.trim(), archivo.nombre).not.toBe('');
      expect(archivo.enlace, archivo.nombre).toMatch(/^https:\/\//);
    }
    // Y los que no son CC BY también: el aviso de las fuentes (OFL) y del modelo (Apache) nombra a sus autores.
    for (const archivo of ARCHIVOS) {
      expect(archivo.autor.trim(), archivo.nombre).not.toBe('');
      expect(archivo.enlace, archivo.nombre).toMatch(/^https:\/\//);
    }
  });

  it('reconoce las licencias CC BY y no confunde CC0', () => {
    expect(esCcBy('CC BY 3.0')).toBe(true);
    expect(esCcBy('CC BY-SA 4.0')).toBe(true);
    expect(esCcBy('CC0')).toBe(false);
    expect(esCcBy('MIT')).toBe(false);
  });
});
