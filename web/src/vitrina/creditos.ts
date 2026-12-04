/**
 * Lo que la app usa de otros y les debe crédito: lo lista la pantalla «Créditos» (Recursos del jugador).
 *
 * Librerías: cada una de `dependencies` de web/package.json (las que llegan al navegador), con la licencia que dice
 * su propio package.json en node_modules. `creditos.test.ts` vigila las dos cosas: una dependencia nueva sin acreditar
 * o una licencia que cambió rompen la prueba. Las que esas librerías usan por dentro son todas MIT, ISC, Apache-2.0 o
 * 0BSD (revisado el 04/12/2026 con `npm ls --omit=dev --all`); no hay nada GPL.
 *
 * Archivos: las fuentes y el modelo de recorte que se sirven desde el sitio, con los datos de sus avisos
 * (public/fonts/LICENCIAS.txt, web/src/fuentes/LICENCIAS.txt y public/recorte/AVISO.txt). Hoy no se usa ningún
 * archivo CC BY (ni game-icons ni Figma): si se suma uno, va acá con su autor y su enlace, y el test lo exige.
 * Los fondos, los acabados y la ruleta son CSS y SVG escritos acá; del brillo de las cartas no se copió nada de
 * `pokemon-cards-css` (GPL-3.0). Los stickers salen de las planchas de scripts/stickers (fuera de git): si alguna
 * plancha pide atribución, su autor va en ARCHIVOS.
 */

export type CreditoDeLibreria = { paquete: string; licencia: string; paraQue: string };

export type CreditoDeArchivo = { nombre: string; autor: string; licencia: string; enlace: string; paraQue: string };

/** La página de npm del paquete: sale del nombre, así no hay enlaces escritos a mano que se rompan. */
export const enlaceDeLibreria = (paquete: string): string => `https://www.npmjs.com/package/${paquete}`;

export const LIBRERIAS: readonly CreditoDeLibreria[] = [
  { paquete: 'react', licencia: 'MIT', paraQue: 'La base de toda la interfaz.' },
  { paquete: 'react-dom', licencia: 'MIT', paraQue: 'Dibuja la interfaz en el navegador.' },
  { paquete: 'react-router', licencia: 'MIT', paraQue: 'Las direcciones de cada pantalla.' },
  { paquete: '@tanstack/react-query', licencia: 'MIT', paraQue: 'Pide y guarda los datos de la base.' },
  { paquete: 'motion', licencia: 'MIT', paraQue: 'El giro de la carta, el sobre y la ruleta.' },
  { paquete: 'react-parallax-tilt', licencia: 'MIT', paraQue: 'La inclinación de tu carta.' },
  { paquete: 'canvas-confetti', licencia: 'ISC', paraQue: 'El papelito al subir de nivel y en la ruleta.' },
  { paquete: '@mediapipe/tasks-vision', licencia: 'Apache-2.0', paraQue: 'Le saca el fondo a tu foto, dentro de tu celular.' },
  { paquete: 'radix-ui', licencia: 'MIT', paraQue: 'Ventanas, menús y pestañas accesibles.' },
  { paquete: 'lucide-react', licencia: 'ISC', paraQue: 'Los íconos.' },
  { paquete: 'class-variance-authority', licencia: 'Apache-2.0', paraQue: 'Las variantes de botones y etiquetas.' },
  { paquete: 'clsx', licencia: 'MIT', paraQue: 'Arma las clases de estilo.' },
  { paquete: 'tailwind-merge', licencia: 'MIT', paraQue: 'Junta las clases de estilo sin repetirlas.' },
];

export const ARCHIVOS: readonly CreditoDeArchivo[] = [
  {
    nombre: 'Barlow Condensed',
    autor: 'The Barlow Project Authors',
    licencia: 'SIL Open Font License 1.1',
    enlace: 'https://github.com/jpt/barlow',
    paraQue: 'La letra de los títulos.',
  },
  {
    nombre: 'DM Sans',
    autor: 'The DM Sans Project Authors',
    licencia: 'SIL Open Font License 1.1',
    enlace: 'https://github.com/googlefonts/dm-fonts',
    paraQue: 'La letra de los textos.',
  },
  {
    nombre: 'IBM Plex Mono',
    autor: 'IBM Corp.',
    licencia: 'SIL Open Font License 1.1',
    enlace: 'https://github.com/IBM/plex',
    paraQue: 'La letra de los números y las fechas.',
  },
  {
    nombre: 'Modelo de recorte de personas de MediaPipe',
    autor: 'Google LLC',
    licencia: 'Apache-2.0',
    enlace: 'https://huggingface.co/litert-community/MediaPipe-ImageSegmenter-Selfie-Multiclass',
    paraQue: 'Encuentra tu silueta en la foto. Se baja de este mismo sitio y el recorte se hace en tu celular.',
  },
];

/** Las licencias Creative Commons con atribución (CC BY, CC BY-SA…) piden nombrar al autor y enlazar la obra. */
export const esCcBy = (licencia: string): boolean => /^CC BY\b/i.test(licencia.trim());
