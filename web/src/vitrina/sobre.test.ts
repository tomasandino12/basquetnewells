// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { abrirSobre, PROBABILIDAD, sortearRareza, type RarezaDePremio } from './sobre';

describe('sortearRareza', () => {
  it('los cortes del rng dan cada rareza', () => {
    expect(PROBABILIDAD).toEqual({ comun: 0.7, raro: 0.25, epico: 0.05 });
    expect(sortearRareza(() => 0)).toBe('comun');
    expect(sortearRareza(() => 0.69)).toBe('comun');
    expect(sortearRareza(() => 0.7)).toBe('raro');
    expect(sortearRareza(() => 0.94)).toBe('raro');
    expect(sortearRareza(() => 0.96)).toBe('epico');
    expect(sortearRareza(() => 0.999)).toBe('epico');
  });
});

type Premio = { id: string; rareza: RarezaDePremio };

describe('abrirSobre', () => {
  const comun: Premio = { id: 'c', rareza: 'comun' };
  const raro: Premio = { id: 'r', rareza: 'raro' };
  const epico: Premio = { id: 'e', rareza: 'epico' };

  it('devuelve un premio de la rareza sorteada', () => {
    expect(abrirSobre([comun, raro, epico], () => 0.99)).toBe(epico);
    expect(abrirSobre([comun, raro, epico], () => 0.8)).toBe(raro);
    expect(abrirSobre([comun, raro, epico], () => 0.1)).toBe(comun);
  });

  it('elige entre los de la misma rareza con el rng', () => {
    const otroComun: Premio = { id: 'c2', rareza: 'comun' };
    expect(abrirSobre([comun, otroComun], () => 0)).toBe(comun);
    expect(abrirSobre([comun, otroComun], () => 0.69)).toBe(otroComun);
  });

  it('sin épicos cae a raro', () => {
    expect(abrirSobre([comun, raro], () => 0.99)).toBe(raro);
  });

  it('sin épicos ni raros cae a común', () => {
    expect(abrirSobre([comun], () => 0.99)).toBe(comun);
  });

  it('si sólo hay de una rareza más alta, la usa antes que fallar', () => {
    expect(abrirSobre([epico], () => 0.1)).toBe(epico);
  });

  it('sin premios avisa', () => {
    expect(() => abrirSobre([], () => 0.5)).toThrow();
  });
});
