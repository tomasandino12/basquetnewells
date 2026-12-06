"""Recorta los stickers troquelados de las planchas y los deja en public/stickers/<id>.webp, con fondo transparente.

Uso:
  python scripts/stickers/recortar.py listar <carpeta-fuente> <carpeta-salida>
      Dibuja una hoja de contactos por plancha con cada recorte numerado y su punto (para armar stickers.json).
  python scripts/stickers/recortar.py exportar <carpeta-fuente> [public/stickers] [id1,id2,...]
      Exporta los de scripts/stickers/stickers.json (o sólo los ids dados).
  «listar» acepta como 4º argumento las planchas a dibujar (a.png,b.jpg).

Las planchas no van a git (docs/privado/stickers-fuente/): traen piezas que la app no usa. Este script y stickers.json
sí, para poder rehacer los recortes. La de NBA (5.png) se recorta entera desde E10 (decisión de Tomás, 05/12). Sólo Pillow y numpy: en la máquina no hay sharp ni scipy.

Dos modos, según la plancha:
  * «borde» (fondo oscuro, madera o degradado): el borde blanco del troquel encierra cada sticker. Lo que se llega
    desde el marco de la imagen sin cruzar un píxel blanco es fondo; lo demás, sticker. Así las partes negras de
    adentro (la mitad negra de la bandera) no se confunden con el fondo gris.
  * «blanco» (plancha blanca): el borde blanco se funde con el fondo, así que se separa el dibujo del blanco y el
    troquel se le vuelve a poner engordando la silueta.
  * «fondo» (degradado claro con sombra, la plancha de NBA): el troquel casi no se distingue del fondo pastel, así que
    se ajusta un polinomio al color del marco (el fondo «esperado» en cada punto) y es fondo lo que se le parece o es
    una versión más oscura del mismo tono (la sombra que proyecta cada sticker).

«escala» en una plancha la agranda antes de recortar (los puntos se siguen dando en píxeles de la original): en una
plancha chica el canto sale más prolijo. «separar» en un sticker corta los puentes finos con el vecino (troqueles que se
tocan): se erosiona ese radio, se toma la pieza y se la vuelve a engordar dentro de la máscara. Si ni así se separan,
«caja» recorta la pieza a un rectángulo.

Un sticker en varias piezas sueltas (la «O» del NOB no toca la N ni la B) lleva más de un punto en «puntos»: se suman
las piezas y el troquel las une.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

RAIZ = Path(__file__).resolve().parent
LADO_MAXIMO = 320  # px: el sticker se ve a ~60 px de ancho; 320 cubre pantallas 3x con zoom y pesa poco en webp.
AREA_MINIMA = 900  # px²: menos que esto son estrellitas sueltas, motas o restos del borde.


def es_blanco(rgb: np.ndarray, minimo: int = 215, tono: int = 30) -> np.ndarray:
    lo = rgb.min(axis=2)
    hi = rgb.max(axis=2)
    return (lo >= minimo) & (hi - lo <= tono)


def inundar(pasable: np.ndarray, semilla: np.ndarray) -> np.ndarray:
    """Relleno por dilatación restringida: cada vuelta avanza hasta 8 px (vecinos en cruz, repetidos) sin salir de `pasable`."""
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


def desde_el_marco(pasable: np.ndarray) -> np.ndarray:
    semilla = np.zeros_like(pasable)
    semilla[0, :] = semilla[-1, :] = True
    semilla[:, 0] = semilla[:, -1] = True
    return inundar(pasable, semilla)


def dilatar(m: np.ndarray, radio: int) -> np.ndarray:
    # Disco aproximado: el borde del troquel tiene que quedar redondeado, no cuadrado.
    img = Image.fromarray((m * 255).astype(np.uint8))
    for _ in range(radio):
        img = img.filter(ImageFilter.MaxFilter(3))
        img = img.filter(ImageFilter.GaussianBlur(0.6)).point(lambda v: 255 if v > 90 else 0)
    return np.array(img) > 0


def fondo_esperado(rgb: np.ndarray) -> np.ndarray:
    """Polinomio cúbico en (x, y) por canal, ajustado a una franja del marco, que es todo fondo."""
    h, w, _ = rgb.shape
    yy, xx = np.mgrid[0:h, 0:w]
    franja = max(h, w) // 60
    marco = np.zeros((h, w), bool)
    marco[:franja] = marco[-franja:] = True
    marco[:, :franja] = marco[:, -franja:] = True

    def base(x, y):
        x, y = x / w, y / h
        return np.stack([np.ones_like(x), x, y, x * x, x * y, y * y, x ** 3, y ** 3, x * x * y, x * y * y], -1)

    a = base(xx[marco], yy[marco])
    todo = base(xx, yy)
    modelo = np.zeros(rgb.shape, float)
    for c in range(3):
        coef, *_ = np.linalg.lstsq(a, rgb[..., c][marco].astype(float), rcond=None)
        modelo[..., c] = todo @ coef
    return modelo


def mascara_por_fondo(rgb: np.ndarray, umbral: float = 14, sombra: float = 0.5, croma: float = 16) -> np.ndarray:
    modelo = fondo_esperado(rgb)
    f = rgb.astype(float)
    parecido = np.abs(f - modelo).max(-1) < umbral
    k = f.mean(-1) / np.maximum(modelo.mean(-1), 1)
    # Sombra: el mismo tono del fondo, más oscuro. El troquel blanco es más claro (k > 1) y frena el relleno.
    es_sombra = (k > sombra) & (k < 1.03) & (np.abs(f - k[..., None] * modelo).max(-1) < croma)
    return ~desde_el_marco(parecido | es_sombra)


def mascara_de_sticker(rgb: np.ndarray, modo: str, blanco: dict | None = None) -> np.ndarray:
    if modo == 'borde':
        # En una foto el blanco del troquel sale gris o cálido por la luz: ahí se afloja el umbral («blanco» en stickers.json).
        return ~desde_el_marco(~es_blanco(rgb, **(blanco or {})))
    if modo == 'blanco':
        return ~desde_el_marco(es_blanco(rgb, minimo=238, tono=18))
    if modo == 'fondo':
        return mascara_por_fondo(rgb)
    raise ValueError(modo)


def componente_en(mascara: np.ndarray, x: int, y: int) -> np.ndarray:
    if not mascara[y, x]:
        # Un punto entre letras puede caer en un hueco del fondo: vale el píxel de sticker más cercano (hasta 20 px).
        ys, xs = np.nonzero(mascara[max(y - 20, 0):y + 21, max(x - 20, 0):x + 21])
        if len(ys) == 0:
            raise ValueError(f'El punto ({x}, {y}) no cae sobre un sticker')
        i = int(np.argmin((ys - min(y, 20)) ** 2 + (xs - min(x, 20)) ** 2))
        y, x = int(ys[i]) + max(y - 20, 0), int(xs[i]) + max(x - 20, 0)
    semilla = np.zeros_like(mascara)
    semilla[y, x] = True
    return inundar(mascara, semilla)


def componentes(mascara: np.ndarray):
    pendiente = mascara.copy()
    while pendiente.any():
        ys, xs = np.nonzero(pendiente)
        comp = componente_en(pendiente, int(xs[0]), int(ys[0]))
        pendiente &= ~comp
        if comp.sum() >= AREA_MINIMA:
            yield comp


def recortar(rgb: np.ndarray, comp: np.ndarray, modo: str, troquel: int) -> Image.Image:
    # Sin agujeros: lo encerrado por la silueta es parte del sticker aunque sea del color del fondo.
    dibujo = ~desde_el_marco(~comp)
    sin_agujeros = dibujo
    if modo == 'blanco':
        sin_agujeros = ~desde_el_marco(~dilatar(sin_agujeros, troquel))
    ys, xs = np.nonzero(sin_agujeros)
    m = 3
    y0, y1 = max(ys.min() - m, 0), min(ys.max() + m + 1, rgb.shape[0])
    x0, x1 = max(xs.min() - m, 0), min(xs.max() + m + 1, rgb.shape[1])
    alfa = Image.fromarray((sin_agujeros[y0:y1, x0:x1] * 255).astype(np.uint8))
    # Un píxel adentro y apenas suavizado: saca el halo del fondo y deja el canto limpio.
    alfa = alfa.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    color = rgb[y0:y1, x0:x1].copy()
    if modo == 'blanco':
        # Lo engordado es el troquel: blanco parejo, aunque abajo hubiera sombra o el contorno gris de la plancha.
        nuevo = sin_agujeros[y0:y1, x0:x1] & ~dibujo[y0:y1, x0:x1]
        color[nuevo] = 255
    img = Image.fromarray(color).convert('RGBA')
    img.putalpha(alfa)
    img.thumbnail((LADO_MAXIMO, LADO_MAXIMO), Image.LANCZOS)
    return img


def cargar(ruta: Path, escala: int = 1) -> np.ndarray:
    img = Image.open(ruta).convert('RGB')
    if escala > 1:
        img = img.resize((img.width * escala, img.height * escala), Image.LANCZOS)
    return np.array(img).astype(np.uint8)


def separado(mascara: np.ndarray, x: int, y: int, radio: int) -> np.ndarray:
    img = Image.fromarray((mascara * 255).astype(np.uint8))
    for _ in range(radio):
        img = img.filter(ImageFilter.MinFilter(3))
    nucleo = componente_en(np.array(img) > 0, x, y)
    return dilatar(nucleo, radio + 1) & mascara


def repartir(mascara: np.ndarray, semillas: list[tuple[int, int]], radio: int) -> np.ndarray:
    """Troqueles pegados: se erosiona hasta que cada semilla quede en su propio núcleo y después todos crecen a la vez
    dentro de la máscara; cada píxel es del núcleo que llega primero. El corte cae sólo en el puente que los une, sin
    caja recta ni puntas comidas (la erosión de «separar» se lleva lo fino, como las letras del logo de Lakers)."""
    img = Image.fromarray((mascara * 255).astype(np.uint8))
    for _ in range(radio):
        img = img.filter(ImageFilter.MinFilter(3))
    erosionada = np.array(img) > 0
    etiquetas = np.full(mascara.shape, -1, np.int32)
    for i, (x, y) in enumerate(semillas):
        try:
            nucleo = componente_en(erosionada, x, y)
        except ValueError:
            continue
        etiquetas[nucleo & (etiquetas < 0)] = i
    while True:
        libre = mascara & (etiquetas < 0)
        nuevas = etiquetas.copy()
        for corrida in (np.roll(etiquetas, 1, 0), np.roll(etiquetas, -1, 0), np.roll(etiquetas, 1, 1), np.roll(etiquetas, -1, 1)):
            tomar = libre & (nuevas < 0) & (corrida >= 0)
            nuevas[tomar] = corrida[tomar]
        if np.array_equal(nuevas, etiquetas):
            return etiquetas
        etiquetas = nuevas


def listar(fuente: Path, salida: Path, solo: set[str] | None = None) -> None:
    salida.mkdir(parents=True, exist_ok=True)
    modos = json.loads((RAIZ / 'stickers.json').read_text(encoding='utf-8'))['planchas']
    for nombre, plancha in modos.items():
        if solo and nombre not in solo:
            continue
        rgb = cargar(fuente / nombre, plancha.get('escala', 1))
        hoja = Image.fromarray(rgb).convert('RGB')
        dib = ImageDraw.Draw(hoja)
        for i, comp in enumerate(componentes(mascara_de_sticker(rgb, plancha['modo'], plancha.get('blanco')))):
            ys, xs = np.nonzero(comp)
            dib.rectangle([xs.min(), ys.min(), xs.max(), ys.max()], outline=(0, 255, 0), width=2)
            cy, cx = int(np.median(ys)), int(np.median(xs))
            if not comp[cy, cx]:
                cy, cx = int(ys[len(ys) // 2]), int(xs[len(xs) // 2])
            dib.text((xs.min() + 4, ys.min() + 2), f'{i} ({cx},{cy})', fill=(0, 255, 0))
        hoja.save(salida / f'contactos-{Path(nombre).stem}.png')
        print(nombre, 'listo')


def exportar(fuente: Path, destino: Path, ids: set[str] | None = None) -> None:
    conf = json.loads((RAIZ / 'stickers.json').read_text(encoding='utf-8'))
    destino.mkdir(parents=True, exist_ok=True)
    mascaras = {}
    for s in conf['stickers']:
        if ids and s['id'] not in ids:
            continue
        nombre = s['plancha']
        plancha = conf['planchas'][nombre]
        modo = plancha['modo']
        escala = plancha.get('escala', 1)
        if nombre not in mascaras:
            rgb = cargar(fuente / nombre, escala)
            mascaras[nombre] = (rgb, mascara_de_sticker(rgb, modo, plancha.get('blanco')))
        rgb, mascara = mascaras[nombre]
        comp = np.zeros_like(mascara)
        if s.get('repartir'):
            # Semillas: el primer punto de cada sticker de la plancha, así el vecino pegado reclama su parte.
            hermanos = [o for o in conf['stickers'] if o['plancha'] == nombre]
            clave = (nombre, s['repartir'])
            if clave not in mascaras:
                semillas = [tuple(v * escala for v in o.get('puntos', [o.get('punto')])[0]) for o in hermanos]
                mascaras[clave] = repartir(mascara, semillas, s['repartir'] * escala)
            comp = mascaras[clave] == hermanos.index(s)
        for punto in [] if s.get('repartir') else s.get('puntos', [s.get('punto')]):
            x, y = punto[0] * escala, punto[1] * escala
            comp |= separado(mascara, x, y, s['separar'] * escala) if s.get('separar') else componente_en(mascara, x, y)
        if s.get('cerrar'):
            # Una raya clara adentro del dibujo (la del ticket) que llega al borde se lee como fondo y deja una muesca:
            # engordar y volver a adelgazar la pieza la tapa sin cambiar el contorno.
            r = s['cerrar'] * escala
            img = Image.fromarray((comp * 255).astype(np.uint8))
            for f in [ImageFilter.MaxFilter(3)] * r + [ImageFilter.MinFilter(3)] * r:
                img = img.filter(f)
            comp = np.array(img) > 0
        if s.get('caja'):
            # Dos troqueles fundidos que la erosión no separa: se corta por una caja (x0, y0, x1, y1 de la original).
            x0, y0, x1, y1 = (v * escala for v in s['caja'])
            dentro = np.zeros_like(comp)
            dentro[y0:y1, x0:x1] = True
            comp &= dentro
        img = recortar(rgb, comp, modo, s.get('troquel', 6))
        img.save(destino / f"{s['id']}.webp", 'WEBP', quality=88, method=6)
        print(f"{s['id']:<24} {img.size}")


if __name__ == '__main__':
    accion, fuente = sys.argv[1], Path(sys.argv[2])
    if accion == 'listar':
        listar(fuente, Path(sys.argv[3]), set(sys.argv[4].split(',')) if len(sys.argv) > 4 else None)
    elif accion == 'exportar':
        exportar(fuente, Path(sys.argv[3]) if len(sys.argv) > 3 else Path('public/stickers'),
                 set(sys.argv[4].split(',')) if len(sys.argv) > 4 else None)
    else:
        sys.exit(__doc__)
