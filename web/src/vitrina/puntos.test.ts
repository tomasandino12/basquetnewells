// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { comprar, ganar, TOPE_DIARIO, type Billetera } from './puntos';

const vacia: Billetera = { saldo: 0, ganadosHoy: 0, x2: false };

describe('ganar', () => {
  it('suma hasta el tope y no más', () => {
    const a = ganar(vacia, 50);
    expect(a).toEqual({ saldo: 50, ganadosHoy: 50, x2: false });
    // Faltan 10 para el tope: de los 25 sólo entran 10.
    const b = ganar(a, 25);
    expect(b).toEqual({ saldo: TOPE_DIARIO, ganadosHoy: TOPE_DIARIO, x2: false });
    // Con el tope lleno, ganar no cambia nada.
    expect(ganar(b, 5)).toEqual(b);
  });

  it('con x2 duplica puntos y tope', () => {
    const conFicha: Billetera = { ...vacia, x2: true };
    expect(ganar(conFicha, 10)).toEqual({ saldo: 20, ganadosHoy: 20, x2: true });
    const casiLleno = ganar({ ...conFicha, saldo: 5 }, TOPE_DIARIO);
    // 60 puntos valen 120 y el tope del día también es 120: entran justo.
    expect(casiLleno.ganadosHoy).toBe(TOPE_DIARIO * 2);
    expect(casiLleno.saldo).toBe(5 + TOPE_DIARIO * 2);
    expect(ganar(casiLleno, 1)).toEqual(casiLleno);
  });

  it('no deja que un puntaje negativo o cero reste', () => {
    const b: Billetera = { saldo: 10, ganadosHoy: 10, x2: false };
    expect(ganar(b, 0)).toEqual(b);
    expect(ganar(b, -5)).toEqual(b);
  });
});

describe('comprar', () => {
  it('descuenta', () => {
    const b: Billetera = { saldo: 40, ganadosHoy: 40, x2: false };
    // El tope es de lo que se gana por día: gastar no libera cupo.
    expect(comprar(b, 15)).toEqual({ saldo: 25, ganadosHoy: 40, x2: false });
  });

  it('sin saldo da null', () => {
    expect(comprar({ saldo: 10, ganadosHoy: 10, x2: false }, 11)).toBeNull();
  });
});
