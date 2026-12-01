// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contraste } from './contraste';

// Cada par de texto y fondo de la paleta se mide en los dos temas (H-170): si un valor nuevo
// no se lee, falla acá y se corrige el valor, no la prueba.
const css = readFileSync(new URL('./estilos.css', import.meta.url), 'utf8');

function bloque(tema: 'claro' | 'oscuro'): string {
  const inicio = css.indexOf(tema === 'claro' ? ':root {' : "[data-tema='oscuro'] {");
  return css.slice(inicio, css.indexOf('}', inicio));
}
const leer = (texto: string, nombre: string) => new RegExp(`${nombre}:\\s*(#[0-9A-Fa-f]{6})\\s*;`).exec(texto)?.[1];
/** Valor en el tema; los tokens que no cambian en oscuro se toman del claro. */
function valor(tema: 'claro' | 'oscuro', nombre: string): string {
  const v = (tema === 'oscuro' ? leer(bloque('oscuro'), nombre) : undefined) ?? leer(bloque('claro'), nombre);
  if (!v) throw new Error(`${nombre} no tiene un color #RRGGBB`);
  return v;
}

describe('contraste', () => {
  it('mide como WCAG', () => {
    expect(contraste('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
    expect(contraste('#777777', '#FFFFFF')).toBeCloseTo(4.48, 1);
    expect(contraste('#FFFFFF', '#777777')).toBeCloseTo(4.48, 1);
  });

  const textos: Array<[string, string]> = [
    ['--tinta', '--fondo'],
    ['--tinta', '--sup'],
    ['--tinta', '--sup-2'],
    ['--gris', '--fondo'],
    ['--gris', '--sup'],
    ['--club-texto', '--fondo'],
    ['--club-texto', '--sup'],
    ['--sobre-lima', '--lima'],
    ['--sobre-club', '--club'],
    ['--sube', '--sube-fondo'],
    ['--baja', '--baja-fondo'],
    ['--sobre-negro', '--negro'],
    // Etiquetas de tema y de tipo en Recursos (recursos/colores.ts): letra oscura (--negro) o blanca (--sobre-club).
    ['--negro', '--ambar'],
    ['--negro', '--sol'],
    ['--negro', '--caramelo'],
    ['--sobre-club', '--cuero'],
    ['--sobre-club', '--cereza'],
    ['--sobre-club', '--quemado'],
    ['--sup', '--tinta'],
  ];

  for (const tema of ['claro', 'oscuro'] as const) {
    it.each(textos)(`${tema}: %s sobre %s se lee (4,5:1)`, (texto, fondo) => {
      expect(contraste(valor(tema, texto), valor(tema, fondo))).toBeGreaterThanOrEqual(4.5);
    });

    it(`${tema}: el borde de lo que se toca se ve (3:1)`, () => {
      expect(contraste(valor(tema, '--borde-control'), valor(tema, '--sup'))).toBeGreaterThanOrEqual(3);
      expect(contraste(valor(tema, '--borde-control'), valor(tema, '--fondo'))).toBeGreaterThanOrEqual(3);
    });
  }
});

// Portal del jugador: la misma medición con su paleta propia (bloques `.portal-jugador` de estilos.css).
function bloquePortal(tema: 'claro' | 'oscuro'): string {
  const inicio = css.indexOf(tema === 'claro' ? '.portal-jugador {' : "[data-tema='oscuro'] .portal-jugador {");
  return css.slice(inicio, css.indexOf('}', inicio));
}
/** En el portal oscuro, lo que no redefine cae al portal claro y después a la app. */
function valorPortal(tema: 'claro' | 'oscuro', nombre: string): string {
  return (tema === 'oscuro' ? leer(bloquePortal('oscuro'), nombre) : undefined) ?? leer(bloquePortal('claro'), nombre) ?? valor(tema, nombre);
}

describe('contraste del portal del jugador', () => {
  const pares: Array<[string, string]> = [
    ['--tinta', '--fondo'],
    ['--tinta', '--sup'],
    ['--tinta', '--sup-2'],
    ['--gris', '--fondo'],
    ['--gris', '--sup'],
    ['--gris', '--sup-2'],
    ['--club-texto', '--fondo'],
    ['--club-texto', '--sup'],
    ['--club-texto', '--sup-2'],
    ['--club-texto', '--club-cl'],
    ['--sobre-club', '--club'],
    ['--sobre-club', '--club-osc'],
  ];
  for (const tema of ['claro', 'oscuro'] as const) {
    it.each(pares)(`${tema}: %s sobre %s se lee (4,5:1)`, (texto, fondo) => {
      expect(contraste(valorPortal(tema, texto), valorPortal(tema, fondo))).toBeGreaterThanOrEqual(4.5);
    });
    it(`${tema}: el borde de lo que se toca se ve (3:1)`, () => {
      expect(contraste(valorPortal(tema, '--borde-control'), valorPortal(tema, '--sup'))).toBeGreaterThanOrEqual(3);
      expect(contraste(valorPortal(tema, '--borde-control'), valorPortal(tema, '--fondo'))).toBeGreaterThanOrEqual(3);
    });
  }
});
