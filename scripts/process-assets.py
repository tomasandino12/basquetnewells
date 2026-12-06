"""Procesa el arte crudo de la Vitrina y deja los webp que usa la app. Determinista: mismas fuentes, mismos webp.

Uso:
  python scripts/process-assets.py

Fuentes (no van a git ni al deploy: .gitignore y .vercelignore):
  * public/raw-assets/stickers/nba-*.jpg   planchas en grilla exacta, fondo gris oscuro liso
  * public/fondos-carta/{merito,cosmeticos}.jpg   grillas 2×2 con una línea negra entre celdas
  * public/escenarios/*.jpg               fotos 16:9 (y el vestuario vertical)
  * public/packs/raw/*.jpg                los sobres, con scripts/packs/preparar.py

Sólo Pillow y numpy (en la máquina no hay sharp ni scipy, y un agente no instala paquetes).

Stickers: en cada celda se inunda desde el borde de la celda todo lo que se parece al gris del fondo. El relleno frena
en el troquel blanco, así que el negro de adentro de un escudo (Nets, Spurs) queda; el de los Suns no tiene troquel y
frena en el violeta/naranja, por eso la tolerancia es chica. De lo que queda se toma la pieza que toca el centro (un
pedazo del vecino que se mete en la celda no es parte del sticker), se recorta a su caja y se achica a LADO_MAXIMO.
"""
import importlib.util
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

RAIZ = Path(__file__).resolve().parent.parent
PUBLIC = RAIZ / 'public'
LADO_MAXIMO = 320  # igual que scripts/stickers/recortar.py: el sticker se ve a ~60 px; 320 cubre 3x con zoom.
TOLERANCIA = 26  # diferencia máxima (0–255, por canal) con el gris del fondo para contar como fondo.
MARGEN = 3
# La grilla del arte no es exacta: hay stickers que se pasan unos píxeles de su celda. Cada celda se procesa con esta
# holgura alrededor; lo del vecino que entra en la ventana queda afuera porque no toca la pieza del centro.
HOLGURA = 40

# Las planchas: (columnas, filas a usar, filas de la grilla, slugs en orden de lectura). El archivo sale como
# public/stickers/nba-<slug>.webp. Los que ya eran ids de 0082 conservan el id y apuntan a este archivo desde
# web/src/vitrina/catalogo.ts (ARCHIVO_DE_STICKER); los demás son ids nuevos de 0084 (nba-<slug>).
PLANCHAS = {
    'nba-equipos-1.jpg': (4, 4, 5, [  # la fila 5 repite la 4: se ignora
        'bulls', 'lakers', 'celtics', 'warriors',
        'spurs', 'heat', 'knicks', 'mavericks',
        'nuggets', '76ers', 'nets', 'timberwolves',
        'grizzlies', 'thunder', 'pacers', 'magic',
    ]),
    'nba-equipos-2.jpg': (3, 5, 5, [
        'hawks', 'hornets', 'cavaliers',
        'pistons', 'rockets', 'clippers',
        'bucks', 'pelicans', 'suns',
        'blazers', 'kings', 'raptors',
        'jazz', 'wizards', 'logo',
    ]),
    # Sin nombres de jugadores: equipo y número, como en 0082.
    'nba-jugadores.jpg': (4, 4, 4, [
        'warriors-30', 'bulls-23', 'lakers-6', 'lakers-24',
        'grizzlies-12', 'hawks-11', 'blazers-0', 'spurs-20',
        'mavericks-77', 'spurs-1', 'timberwolves-5', 'nuggets-15',
        'warriors-chef', 'tres-leyendas', 'volcada', 'pelota-planeta',
    ]),
}

# Recortes viejos de la plancha chica de 0082 (500 px, borrosos o deformes) que ahora tienen arte nuevo: se borran.
VIEJOS_REEMPLAZADOS = ['bulls', 'lakers', 'heat', 'knicks', 'nuggets', 'spurs', 'logo-nba', 'spurs-1', 'warriors-30',
                       'lakers-24', 'warriors-festejo', 'jugador-pelota']

# Grillas 2×2 de fondos de carta: celdas en orden arriba-izquierda, arriba-derecha, abajo-izquierda, abajo-derecha.
GRILLAS_DE_FONDO = {
    'merito.jpg': ['quinteto-del-anio', 'gran-salto', 'en-llamas', 'sangre-fria'],
    'cosmeticos.jpg': ['neon-shatter', 'fiesta-holo', 'destello-solar', 'alas-rojinegras'],
}
RECORTE_DE_LINEA = 8  # px que se comen de cada lado de una celda: la línea negra divisoria y el marco.

# Escenarios: archivo crudo → nombre del webp («caludio» venía con un error de tipeo).
ESCENARIOS = {
    'caludio-newell.jpg': 'claudio-newell',
    'claudio-newell.jpg': 'claudio-newell',
    'cancha-terminal.jpg': 'cancha-terminal',
    'noche-de-final.jpg': 'noche-de-final',
    'vestuario-local.jpg': 'vestuario-local',
}
ANCHO_DE_ESCENARIO = 1600


def inundar(pasable: np.ndarray, semilla: np.ndarray) -> np.ndarray:
    lleno = semilla & pasable
    while True:
        antes = lleno
        for _ in range(8):
            d = lleno.copy()
            d[1:, :] |= lleno[:-1, :]
            d[:-1, :] |= lleno[1:, :]
            d[:, 1:] |= lleno[:, :-1]
            d[:, :-1] |= lleno[:, 1:]
            lleno = d & pasable
        if np.array_equal(lleno, antes):
            return lleno


def recortar_celda(celda: Image.Image) -> Image.Image:
    rgb = np.asarray(celda.convert('RGB')).astype(int)
    borde = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
    fondo = np.median(borde, axis=0)
    parecido = np.abs(rgb - fondo).max(axis=2) <= TOLERANCIA
    semilla = np.zeros(parecido.shape, bool)
    semilla[0, :] = semilla[-1, :] = semilla[:, 0] = semilla[:, -1] = True
    sticker = ~inundar(parecido, semilla)
    h, w = sticker.shape
    centro = np.zeros_like(sticker)
    centro[int(h * .4):int(h * .6), int(w * .4):int(w * .6)] = True
    sticker = inundar(sticker, centro)
    if not sticker.any():
        raise ValueError('celda sin sticker en el centro')
    alfa = Image.fromarray((sticker * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))
    ys, xs = np.where(sticker)
    caja = (max(xs.min() - MARGEN, 0), max(ys.min() - MARGEN, 0), min(xs.max() + 1 + MARGEN, w), min(ys.max() + 1 + MARGEN, h))
    rgba = celda.convert('RGB').copy()
    rgba.putalpha(alfa)
    rgba = rgba.crop(caja)
    escala = min(1, LADO_MAXIMO / max(rgba.size))
    if escala < 1:
        rgba = rgba.resize((round(rgba.width * escala), round(rgba.height * escala)), Image.LANCZOS)
    return rgba


def procesar_planchas() -> list[str]:
    hechos = []
    carpeta = PUBLIC / 'raw-assets' / 'stickers'
    salida = PUBLIC / 'stickers'
    for viejo in VIEJOS_REEMPLAZADOS:
        (salida / f'{viejo}.webp').unlink(missing_ok=True)
    for archivo, (cols, filas, filas_grilla, slugs) in PLANCHAS.items():
        origen = carpeta / archivo
        if not origen.exists():
            print(f'falta {origen}')
            continue
        img = Image.open(origen).convert('RGB')
        ancho, alto = img.width / cols, img.height / filas_grilla
        assert len(slugs) == cols * filas, archivo
        for i, slug in enumerate(slugs):
            c, f = i % cols, i // cols
            celda = img.crop((max(round(c * ancho) - HOLGURA, 0), max(round(f * alto) - HOLGURA, 0),
                              min(round((c + 1) * ancho) + HOLGURA, img.width), min(round((f + 1) * alto) + HOLGURA, img.height)))
            destino = salida / f'nba-{slug}.webp'
            recortar_celda(celda).save(destino, 'WEBP', quality=88, method=6)
            hechos.append(destino.name)
    sobrantes = sorted(set(p.name for p in carpeta.iterdir()) - set(PLANCHAS))
    if sobrantes:
        print(f'planchas sin entrada en PLANCHAS (agregarlas): {sobrantes}')
    return hechos


def procesar_fondos() -> list[str]:
    hechos = []
    carpeta = PUBLIC / 'fondos-carta'
    for archivo, ids in GRILLAS_DE_FONDO.items():
        origen = carpeta / archivo
        if not origen.exists():
            print(f'falta {origen}')
            continue
        img = Image.open(origen).convert('RGB')
        mw, mh = img.width // 2, img.height // 2
        r = RECORTE_DE_LINEA
        for i, id_ in enumerate(ids):
            c, f = i % 2, i // 2
            caja = (c * mw + r, f * mh + r, (c + 1) * mw - r, (f + 1) * mh - r)
            destino = carpeta / f'{id_}.webp'
            img.crop(caja).save(destino, 'WEBP', quality=86, method=6)
            hechos.append(destino.name)
    return hechos


def procesar_escenarios() -> list[str]:
    hechos = []
    carpeta = PUBLIC / 'escenarios'
    for archivo, nombre in ESCENARIOS.items():
        origen = carpeta / archivo
        if not origen.exists():
            continue
        img = Image.open(origen).convert('RGB')
        if img.width > ANCHO_DE_ESCENARIO:
            img = img.resize((ANCHO_DE_ESCENARIO, round(img.height * ANCHO_DE_ESCENARIO / img.width)), Image.LANCZOS)
        destino = carpeta / f'{nombre}.webp'
        img.save(destino, 'WEBP', quality=90, method=6)
        hechos.append(destino.name)
    return hechos


def procesar_sobres() -> None:
    spec = importlib.util.spec_from_file_location('preparar', RAIZ / 'scripts' / 'packs' / 'preparar.py')
    preparar = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(preparar)
    sys.argv = [sys.argv[0], str(PUBLIC / 'packs' / 'raw'), str(PUBLIC / 'packs')]
    preparar.main()


def main() -> None:
    for nombre, paso in [('stickers', procesar_planchas), ('fondos de carta', procesar_fondos), ('escenarios', procesar_escenarios)]:
        hechos = paso()
        print(f'{nombre}: {len(hechos)} webp')
    procesar_sobres()


if __name__ == '__main__':
    main()
