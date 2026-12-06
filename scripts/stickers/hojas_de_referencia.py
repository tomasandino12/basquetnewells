r"""Arma dos hojas de referencia (grilla 4x4) con los 32 stickers de los lotes de la ronda 2.

Uso:
  python scripts/stickers/hojas_de_referencia.py                 # escribe en el escritorio de Tomás
  python scripts/stickers/hojas_de_referencia.py --salida DIR    # otra carpeta

Salida por defecto: C:\Users\PC\Desktop\stickers-referencia\referencia-lote-1.png y referencia-lote-2.png.
EFERENCIA-lote-1.png y referencia-lote-2.png.
Sólo lee public/stickers/: no escribe nada adentro del repo (el lote 2 tiene marcas NBA y no se versiona).
Si falta algún sticker, corta con un error que lo nombra.
"""
import argparse
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

RAIZ = Path(__file__).resolve().parents[2]
CARPETA = RAIZ / 'public' / 'stickers'
SALIDA_POR_DEFECTO = Path(r'C:\Users\PC\Desktop\stickers-referencia')

LOTE_1 = [
    'escudo-historico', 'escudo-estrellas', 'escudo-clasico', 'amar-estos-colores',
    'nob-letras', 'nob-ovalo', 'nob-1903', 'newells-letras',
    'silencio-no-es-mi-idioma', 'prohibido-el-silencio', 'dejarlo-todo', 'dos-colores-una-pasion',
    'banner-rojinegro', 'si-muero-lepra', 'mas-grande-del-interior', 'escudo-monograma',
]
LOTE_2 = [
    'pelota-corona', 'raptors', 'gorra-nba', 'orlando-magic',
    'pelota-nba', 'spurs-espuela', 'bulls-letras', 'entradas-nba',
    'mano-lakers', 'magic-1', 'zapatilla-retro', 'lakers-23',
    'jumpman', 'trofeo-nba', 'nba-warriors', 'nba-bulls-23',
]

CELDA = 320
COLUMNAS = 4
FONDO = '#222222'
COLOR_ID = '#dddddd'
ALTO_TEXTO = 28
MARGEN = 12
ESCALA_MAXIMA = 2


def cargar_fuente():
    for ruta in (r'C:\Windows\Fonts\arial.ttf', 'arial.ttf'):
        try:
            return ImageFont.truetype(ruta, 15)
        except OSError:
            continue
    return ImageFont.load_default()


def armar_hoja(ids, fuente):
    faltan = [i for i in ids if not (CARPETA / f'{i}.webp').is_file()]
    if faltan:
        sys.exit(f'Error: faltan stickers en {CARPETA}: {", ".join(faltan)}')
    filas = (len(ids) + COLUMNAS - 1) // COLUMNAS
    hoja = Image.new('RGBA', (COLUMNAS * CELDA, filas * CELDA), FONDO)
    dibujo = ImageDraw.Draw(hoja)
    caja_w, caja_h = CELDA - 2 * MARGEN, CELDA - ALTO_TEXTO - 2 * MARGEN
    for n, id_ in enumerate(ids):
        x0, y0 = (n % COLUMNAS) * CELDA, (n // COLUMNAS) * CELDA
        with Image.open(CARPETA / f'{id_}.webp') as original:
            img = original.convert('RGBA')
        escala = min(caja_w / img.width, caja_h / img.height, ESCALA_MAXIMA)
        tam = (max(1, round(img.width * escala)), max(1, round(img.height * escala)))
        img = img.resize(tam, Image.LANCZOS)
        hoja.alpha_composite(img, (x0 + (CELDA - tam[0]) // 2, y0 + MARGEN + (caja_h - tam[1]) // 2))
        ancho_texto = dibujo.textlength(id_, font=fuente)
        dibujo.text((x0 + (CELDA - ancho_texto) / 2, y0 + CELDA - ALTO_TEXTO - 2), id_, fill=COLOR_ID, font=fuente)
    return hoja.convert('RGB')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--salida', type=Path, default=SALIDA_POR_DEFECTO, help='carpeta de salida')
    args = ap.parse_args()
    args.salida.mkdir(parents=True, exist_ok=True)
    fuente = cargar_fuente()
    for n, ids in enumerate((LOTE_1, LOTE_2), start=1):
        destino = args.salida / f'referencia-lote-{n}.png'
        armar_hoja(ids, fuente).save(destino)
        print(destino)


if __name__ == '__main__':
    main()
