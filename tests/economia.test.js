import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CALIDADES_DE_SOBRE, GAJOS_V2, PROBABILIDADES, RAREZAS_DE_ITEM, cierreDeSemana, probabilidadesConSuerte, sobreDeHito, sortearRareza,
} from '../src/data/economia.js';

const suma = (p) => RAREZAS_DE_ITEM.reduce((t, r) => t + p[r], 0);

test('economía: cada calidad de sobre suma 100 y mejora de Bronce a Leyenda', () => {
  for (const c of CALIDADES_DE_SOBRE) assert.equal(suma(PROBABILIDADES[c]), 100, c);
  for (let i = 1; i < CALIDADES_DE_SOBRE.length; i++) {
    const antes = PROBABILIDADES[CALIDADES_DE_SOBRE[i - 1]];
    const ahora = PROBABILIDADES[CALIDADES_DE_SOBRE[i]];
    assert.ok(ahora.comun < antes.comun && ahora.legendario > antes.legendario, CALIDADES_DE_SOBRE[i]);
  }
});

test('economía: la suerte duplica épico y legendario y la fila sigue sumando 100', () => {
  for (const c of CALIDADES_DE_SOBRE) {
    const p = PROBABILIDADES[c];
    const s = probabilidadesConSuerte(p);
    if (c !== 'leyenda') {
      assert.equal(s.epico, p.epico * 2, c);
      assert.equal(s.legendario, p.legendario * 2, c);
    }
    assert.equal(suma(s), 100, c);
    assert.ok(s.comun >= 0 && s.raro >= 0, c);
  }
  // Leyenda: duplicar todo daría 110. Legendario se duplica (40) y épico se queda con lo que sobra (60).
  assert.deepEqual(probabilidadesConSuerte(PROBABILIDADES.leyenda), { comun: 0, raro: 0, epico: 60, legendario: 40 });
});

test('economía: sortearRareza corta en los bordes', () => {
  const p = PROBABILIDADES.bronce; // 75 / 20 / 4 / 1
  assert.equal(sortearRareza(p, () => 0), 'comun');
  assert.equal(sortearRareza(p, () => 0.7499), 'comun');
  assert.equal(sortearRareza(p, () => 0.75), 'raro');
  assert.equal(sortearRareza(p, () => 0.95), 'epico');
  assert.equal(sortearRareza(p, () => 0.99), 'legendario');
  assert.equal(sortearRareza(p, () => 0.999999), 'legendario');
});

test('economía: cierreDeSemana da el próximo lunes', () => {
  assert.equal(cierreDeSemana('2026-12-05'), '2026-12-07'); // sábado
  assert.equal(cierreDeSemana('2026-12-06'), '2026-12-07'); // domingo
  assert.equal(cierreDeSemana('2026-12-07'), '2026-12-14'); // lunes: el de la semana que viene
  assert.equal(cierreDeSemana('2026-12-31'), '2027-01-04'); // cruza el año
});

test('economía: sobre de hito por cambio de calidad o de división', () => {
  assert.equal(sobreDeHito(null, { calidad: 'bronce', division: 1 }), null);
  assert.equal(sobreDeHito({ calidad: 'bronce', division: 3 }, { calidad: 'plata', division: 1 }), 'plata');
  assert.equal(sobreDeHito({ calidad: 'oro', division: 3 }, { calidad: 'club', division: null }), 'club');
  assert.equal(sobreDeHito({ calidad: 'plata', division: 1 }, { calidad: 'plata', division: 2 }), 'bronce');
  assert.equal(sobreDeHito({ calidad: 'plata', division: 2 }, { calidad: 'plata', division: 2 }), null);
});

test('economía: 8 gajos, con buffs, sobres, protector, puntos y rotación', () => {
  assert.equal(GAJOS_V2.length, 8);
  const tipos = new Set(GAJOS_V2.map((g) => g.tipo));
  for (const t of ['buff', 'sobre', 'protector', 'puntos', 'rotacion']) assert.ok(tipos.has(t), t);
  assert.ok(GAJOS_V2.filter((g) => g.tipo === 'sobre').every((g) => g.id === 'bronce' || g.id === 'plata'));
});
