import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';

/**
 * El recorte de fondo de la foto de la carta (docs/decisiones/recorte-de-foto.md) corre en el celular con
 * MediaPipe y un modelo que se sirve desde nuestro dominio. Este test fija lo que esa decisión promete:
 *   - el paquete está en su versión exacta y el modelo es el archivo que se revisó (tamaño y sha256), con su licencia;
 *   - lo que baja la página sale de nuestro dominio (ni el wasm ni el modelo desde un CDN);
 *   - el único host externo que nombra el paquete (su registro de uso) está bloqueado;
 *   - la política de contenido deja compilar WebAssembly en /app, y nada más.
 */

const leer = (ruta) => readFileSync(ruta, 'utf8').replace(/\r\n/g, '\n');
const sinComentarios = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const MODELO = 'web/public/recorte/selfie_multiclass_256x256.tflite';
const BYTES = 16_371_837;
const SHA256 = 'c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0';

test('contratoRecorte: @mediapipe/tasks-vision está en su versión exacta, sin ^ ni ~, y sin scripts de instalación', () => {
  const paquete = JSON.parse(leer('web/package.json'));
  assert.equal(paquete.dependencies['@mediapipe/tasks-vision'], '1.2.3');
  assert.match(leer('web/.npmrc'), /ignore-scripts=true/);
});

test('contratoRecorte: el modelo es el archivo revisado (tamaño y sha256) y trae su licencia Apache al lado', () => {
  assert.equal(statSync(MODELO).size, BYTES);
  assert.equal(createHash('sha256').update(readFileSync(MODELO)).digest('hex'), SHA256);
  const licencia = leer('web/public/recorte/LICENSE');
  assert.match(licencia, /Apache License\s+Version 2\.0, January 2004/);
  const aviso = leer('web/public/recorte/AVISO.txt');
  assert.ok(aviso.includes(SHA256));
  assert.match(aviso, /Apache License 2\.0/);
  // La decisión anota lo mismo que el archivo.
  const decision = leer('docs/decisiones/recorte-de-foto.md');
  assert.ok(decision.includes(SHA256), 'recorte-de-foto.md anota el sha256 del modelo');
  assert.ok(decision.includes('16.371.837') || decision.includes('16371837'), 'recorte-de-foto.md anota el tamaño del modelo');
});

test('contratoRecorte: recorte.ts sabe el peso del modelo y lo pide a nuestro dominio, sin direcciones externas', () => {
  const fuente = leer('web/src/vitrina/recorte.ts');
  assert.match(fuente, new RegExp(`BYTES_DEL_MODELO = ${BYTES.toLocaleString('en-US').replace(/,/g, '_')}`));
  const codigo = sinComentarios(fuente);
  assert.match(codigo, /\$\{import\.meta\.env\.BASE_URL\}recorte\/selfie_multiclass_256x256\.tflite/);
  assert.doesNotMatch(codigo, /https?:\/\//, 'recorte.ts no nombra ningún servidor');
  // El wasm y su cargador salen del propio paquete, empaquetados por Vite.
  assert.match(codigo, /vision_wasm_internal\.js\?url/);
  assert.match(codigo, /vision_wasm_internal\.wasm\?url/);
  // No se usa ninguna forma de pedir el modelo o el wasm a otro lado.
  assert.doesNotMatch(codigo, /forVisionTasks|modelAssetPath/);
});

test('contratoRecorte: el único servidor que nombra el paquete es el de su registro de uso, y está bloqueado', (t) => {
  const bundle = 'web/node_modules/@mediapipe/tasks-vision/vision_bundle.mjs';
  if (!existsSync(bundle)) return t.skip('web/node_modules no está instalado');
  const hosts = [...new Set([...readFileSync(bundle, 'utf8').matchAll(/https?:\/\/([A-Za-z0-9.-]+)/g)].map((m) => m[1]))];
  assert.deepEqual(hosts, ['odml.pa.googleapis.com'], 'una versión nueva del paquete nombra otros servidores: revisarlos antes de actualizar');
  // El host bloqueado está escrito en sinTelemetria.ts (el test de Vitest prueba que el fetch lo rechaza).
  const bloqueo = leer('web/src/vitrina/sinTelemetria.ts');
  assert.match(bloqueo, /HOSTS_BLOQUEADOS: readonly string\[\] = \['odml\.pa\.googleapis\.com'\]/);
  // Y recorte.ts cierra la puerta antes de crear el segmentador.
  const codigo = sinComentarios(leer('web/src/vitrina/recorte.ts'));
  assert.ok(codigo.indexOf('cerrarLaPuertaATerceros();') > 0 && codigo.indexOf('cerrarLaPuertaATerceros();') < codigo.indexOf('ImageSegmenter.createFromOptions'));
});

test('contratoRecorte: la política de /app deja compilar WebAssembly y no abre connect-src ni img-src a otros servidores por la foto', () => {
  const vercel = JSON.parse(leer('vercel.json'));
  const regla = vercel.headers.find((h) => h.source === '/app/:path*');
  const politica = regla.headers.find((h) => h.key === 'Content-Security-Policy').value;
  const directiva = (n) => politica.split(';').map((s) => s.trim()).find((s) => s.startsWith(`${n} `)).split(/\s+/).slice(1);
  assert.ok(directiva('script-src').includes("'wasm-unsafe-eval'"));
  assert.ok(!directiva('script-src').includes("'unsafe-eval'"));
  // La foto de un chico se muestra desde un blob: en memoria: img-src no nombra a Supabase.
  assert.ok(!directiva('img-src').some((h) => /supabase/.test(h)));
  assert.ok(!directiva('connect-src').some((h) => /googleapis\.com/.test(h) && h !== 'https://www.googleapis.com'));
});

test('contratoRecorte: la foto de un menor no pasa por el caché del navegador al bajarla', () => {
  const codigo = sinComentarios(leer('src/data/repos/fotos.js'));
  assert.match(codigo, /fetch\(url, \{ cache: 'no-store', credentials: 'omit' \}\)/);
});
