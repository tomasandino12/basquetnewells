import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { HtmlTagDescriptor, Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Los pesos de letra que se ven en la primera pantalla. Sin precarga, el navegador los pide recién cuando
// el CSS ya se aplicó y el JavaScript armó la pantalla; con ella, se bajan en paralelo con el código y el
// texto sale ya en su letra (con la de respaldo de estilos.css como red, que mide casi lo mismo).
const FUENTES_PRECARGADAS = [/barlow-condensed-latin-700-normal/, /barlow-condensed-latin-600-normal/, /dm-sans-latin-400-normal/, /dm-sans-latin-600-normal/];

/**
 * Agrega al index.html armado un <link rel="preload"> por cada fuente de FUENTES_PRECARGADAS, con la
 * dirección con hash que les pone Vite al armar (no se pueden escribir a mano en el HTML). En desarrollo
 * no hay armado y no hace nada.
 */
function precargarFuentes(): Plugin {
  return {
    name: 'oficina-precargar-fuentes',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        if (!ctx.bundle) return [];
        const tags: HtmlTagDescriptor[] = [];
        for (const patron of FUENTES_PRECARGADAS) {
          const archivo = Object.keys(ctx.bundle).find((nombre) => nombre.endsWith('.woff2') && patron.test(nombre));
          if (archivo) {
            tags.push({ tag: 'link', injectTo: 'head', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '', href: `/nueva/${archivo}` } });
          }
        }
        return tags;
      },
    },
  };
}

// Las carpetas de arte de la Vitrina (src/vitrina/assets.ts). En Vercel la raíz del repo se publica tal cual y
// /public/packs/… existe; en `vite dev` no, porque Vite sólo sirve web/. Esto las sirve en desarrollo, sólo webp
// y sólo de estas cuatro carpetas. Si el archivo no está, 404 y la pantalla muestra el fallback.
const CARPETAS_DE_ARTE = new Set(['packs', 'escenarios', 'fondos-carta', 'stickers']);

function servirArteDeLaVitrina(): Plugin {
  const raiz = fileURLToPath(new URL('../public/', import.meta.url));
  return {
    name: 'oficina-arte-de-la-vitrina',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const partes = /^\/public\/([a-z-]+)\/([a-z0-9-]+\.webp)$/.exec((req.url ?? '').split('?')[0]);
        if (!partes || !CARPETAS_DE_ARTE.has(partes[1])) return next();
        try {
          const datos = await readFile(`${raiz}${partes[1]}/${partes[2]}`);
          res.setHeader('Content-Type', 'image/webp');
          res.end(datos);
        } catch {
          res.statusCode = 404;
          res.end();
        }
      });
    },
  };
}

// Código de la Vitrina y su economía (web/src/vitrina, src/data/economia.js), las URLs de sus stickers, las animaciones
// de `motion` que usan y el ícono `Sparkles` del holo (lo comparten el cajón y el sobre con premios desde E10).
// Un trozo compartido hecho sólo de esto se llama siempre `vitrina-…`: si no, Rollup lo nombra por uno de sus módulos
// (`useMovimientoReducido-`, `fondos-`…) y el nombre cambia cada vez que otra pantalla lazy empieza a compartirlo
// (pasó con la Tienda, E8). tests/pesoMudanzaReact.test.js mide por nombre y vigila que la entrada nunca importe un
// `vitrina-`: si un día lo hace, esa prueba falla en vez de esconder peso.
const CODIGO_DE_LA_VITRINA =
  /[\\/]web[\\/]src[\\/]vitrina[\\/]|[\\/]src[\\/]data[\\/]economia\.js$|[\\/]public[\\/]stickers[\\/][^\\/]+\.webp\?url$|[\\/]node_modules[\\/](motion|framer-motion|motion-dom|motion-utils)[\\/]|[\\/]lucide-react[\\/]dist[\\/]esm[\\/]icons[\\/]sparkles\.mjs$/;

function nombreDeTrozo(trozo: { name: string; moduleIds: readonly string[]; isDynamicEntry: boolean }): string {
  const deLaVitrina = !trozo.isDynamicEntry && trozo.moduleIds.length > 0 && trozo.moduleIds.every((id) => CODIGO_DE_LA_VITRINA.test(id));
  if (deLaVitrina) return 'assets/vitrina-[hash].js';
  return `assets/${sinDist(trozo.name)}-[hash].js`;
}

// Rollup nombra un trozo por su archivo y, si se llama index, por la carpeta: con paquetes que publican
// dist/index.mjs sale «dist-….js». El deploy de Vercel no sirvió ese archivo (404 el 06/12) y sin él no arrancaba
// /nueva, así que nada armado se llama dist.
const sinDist = (nombre: string) => (/^dist$/i.test(nombre) ? 'compartido' : nombre);

function nombreDeArchivo(archivo: { names: readonly string[] }): string {
  const nombre = (archivo.names[0] ?? 'archivo').replace(/\.[^.]+$/, '');
  return `assets/${sinDist(nombre)}-[hash][extname]`;
}

// La app vieja se sirve sin armado desde /public y /src. Esto se arma en el deploy
// de Vercel y se publica aparte, en /nueva, para que Tomás vaya viendo la mudanza
// (vercel.json). Mudar una pantalla de la app vieja a React sigue siendo un paso aparte.
export default defineConfig({
  base: '/nueva/',
  plugins: [react(), tailwindcss(), precargarFuentes(), servirArteDeLaVitrina()],
  // Que /src/data de la app vieja (lógica pura) se pueda importar tal cual.
  // fileURLToPath y no .pathname: en Windows .pathname da «/C:/…» y el atajo no anda.
  resolve: {
    alias: {
      '@datos': fileURLToPath(new URL('../src/data', import.meta.url)),
      // Los textos de error de la app vieja (sin DOM al importarlos), para no redactarlos dos veces.
      '@ui': fileURLToPath(new URL('../src/ui', import.meta.url)),
      // El lector de planillas (src/parser) no se toca: se importa tal cual, y sólo cuando se sube un archivo.
      '@parser': fileURLToPath(new URL('../src/parser', import.meta.url)),
      xlsx: fileURLToPath(new URL('../public/vendor/xlsx.mjs', import.meta.url)),
      // La app vieja resuelve esto con el importmap de index.html; acá, con la copia vendorizada.
      '@supabase/supabase-js': fileURLToPath(new URL('../public/vendor/supabase-js.mjs', import.meta.url)),
    },
  },
  // Las fuentes se reusan de /public de la app vieja, que queda fuera de web/.
  server: { fs: { allow: ['..'] } },
  // assetsInlineLimit 0: por defecto Vite mete como `data:` las imágenes de menos de 4 KB, y la CSP de vercel.json
  // no deja cargar `data:` en img-src. Así se rompía el sticker «El más grande del interior» (2,6 KB) en producción.
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    assetsInlineLimit: 0,
    rollupOptions: { output: { chunkFileNames: nombreDeTrozo, assetFileNames: nombreDeArchivo } },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/configurarPruebas.ts'],
    testTimeout: 15000,
  },
});
