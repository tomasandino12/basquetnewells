# Fotos de la carta: dónde están y cómo se limpian

La foto de la carta de la Vitrina la sube el propio jugador (migración 0074, spec
`docs/superpowers/specs/2026-11-29-carta-con-foto-design.md`). Es la foto de un
menor: esta guía es para que no quede ningún archivo que ya no tenga que estar.

## Dónde está cada cosa

- **El archivo**: Supabase Storage, bucket **privado** `fotos-de-carta`, en
  `<club_id>/<jugador_id>` (sin extensión desde 0076: webp, o PNG/JPEG si el celular no sabe webp; hasta 300 KB). No tiene URL pública: la
  app pide un enlace firmado que vence en 1 hora.
- **La fila**: `foto_de_carta` (una por jugador): cuándo la subió y, si el profe
  la sacó, quién y cuándo.
- **Quién la ve**: el chico y el profe de un plantel donde el chico está hoy. El
  coordinador puro, otro profe, las familias y el portal, no.
- **Saber si hay foto sin verla** (0075): el chico, con `mi_foto_de_carta()`
  (si tiene y desde qué fecha la puede cambiar); el profe, con
  `fotos_del_plantel(p_plantel_id)` (sólo sí o no por chico, sin la ruta).

## Cuándo un archivo sobra

La base deja de mostrarlo **al instante** en estos casos, pero el archivo queda
en el bucket hasta que alguien lo borra (Supabase no deja borrar archivos desde
SQL):

| Motivo | Qué pasó |
|---|---|
| `sacada` | el profe la sacó porque no correspondía |
| `fuera_del_club` | el chico ya no tiene ningún plantel vigente (dejó el club) |
| `reemplazada` | abrió una subida y no llegó a subir el archivo nuevo: quedó el viejo, que ya no ve nadie |
| `sin_ficha` | un archivo sin fila (no debería pasar; se borra igual) |

> Un enlace firmado que alguien ya tenía abierto sigue andando hasta que vence
> (como mucho 1 hora). Por eso la limpieza no es urgente, pero tampoco se deja
> para siempre.

## La limpieza (una vez por semana, después del backup)

1. En el panel de Supabase, **SQL Editor**, correr:

   ```sql
   select * from fotos_de_carta_para_borrar();
   ```

   Devuelve `ruta` y `motivo` de cada archivo que sobra. Si no devuelve nada,
   listo.
2. En **Storage → fotos-de-carta**, entrar a la carpeta del club y borrar cada
   archivo de la lista (el nombre del archivo es el id del jugador). No borrar
   ninguno que no esté en la lista.
3. Volver a correr la consulta del paso 1: tiene que dar vacío.

Si un chico vuelve al club, puede subir una foto nueva en el momento: sin el
archivo, el plazo de 180 días no cuenta.

## Lo que no hace la app (a propósito)

- **No hay borrado desde la app**: ni el chico ni el profe borran archivos (no
  hay policy de delete). El profe la *saca* y la base la esconde; el archivo se
  va en esta limpieza.
- **El backup no guarda las fotos.** `npm run backup` guarda la fila de cada
  archivo (`storage.objects` viene en los datos) pero no los bytes. Es una
  decisión: es una foto que el chico vuelve a subir, y cuantas menos copias de
  la cara de un menor, mejor. Si se restaura un backup en un proyecto nuevo, las
  fotos no vuelven: quedan filas en Storage que apuntan a archivos que no
  existen. Borrarlas desde **Storage → fotos-de-carta** (si no, la base cree que
  el chico ya tiene foto y no lo deja cambiarla hasta que pasen los 180 días).

## Para probar en local

`tests/verificarFoto.sql` prueba las reglas sin subir archivos de verdad (deja
todo como estaba). `tests/rollback0075.sql` y después `tests/rollback0074.sql`
deshacen las migraciones en el Docker local.
