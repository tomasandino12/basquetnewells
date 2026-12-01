// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// El portal del jugador no lleva emojis (Tomás, 01/12: son «AI slop»): si hace falta un símbolo va un ícono de
// lucide-react. Se miran los archivos de la interfaz del jugador y de sus rachas; los tests quedan afuera
// porque pueden nombrar un emoji para asegurarse de que no esté.
const emoji = /\p{Extended_Pictographic}/u;
const carpetas = ['pantallas/jugador', 'interacciones', 'vitrina', 'jugador'];

function archivos(carpeta: string): { nombre: string; url: URL }[] {
  const base = new URL(`./${carpeta}/`, import.meta.url);
  return readdirSync(base, { withFileTypes: true })
    .filter((e) => e.isFile() && /\.(tsx?|css)$/.test(e.name) && !/\.test\./.test(e.name))
    .map((e) => ({ nombre: e.name, url: new URL(e.name, base) }));
}

describe('el portal del jugador no usa emojis', () => {
  for (const carpeta of carpetas) {
    for (const { nombre, url } of archivos(carpeta)) {
      it(`${carpeta}/${nombre}`, () => {
        const linea = readFileSync(url, 'utf8').split('\n').findIndex((l) => emoji.test(l));
        expect(linea, `emoji en la línea ${linea + 1}`).toBe(-1);
      });
    }
  }
});
