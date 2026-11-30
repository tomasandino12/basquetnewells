-- FOTO DE LA CARTA, FORMATOS: el bucket acepta también PNG y JPEG, y la ruta
-- deja de llevar extensión. Plan: docs/superpowers/plans/2026-11-29-vitrina-fase-2a.md
-- (task 16). Spec: docs/superpowers/specs/2026-11-29-carta-con-foto-design.md §2.
--
-- Por qué: Safari (iPhone) no codifica webp desde un canvas: `toBlob('image/webp')`
-- devuelve PNG sin avisar, y con 0074 (sólo webp) un chico con iPhone no podía
-- subir su foto. El celular sigue prefiriendo webp; si no puede, usa PNG cuando la
-- foto tiene el fondo quitado (JPEG no tiene transparencia: el fondo saldría negro)
-- y JPEG cuando no. Los tres salen de re-dibujar la foto en un canvas, así que
-- ninguno lleva los metadatos de la original (EXIF, ubicación GPS).
--
-- La ruta queda <club_id>/<jugador_id>, sin extensión: el formato lo dice el
-- content-type con que se sube el archivo (el que valida el bucket), no el nombre.
-- Así un chico que cambia de celular no deja un archivo viejo con otro nombre, y
-- las policies y la limpieza (que comparan nombre = ruta) siguen iguales.
-- `set expression` es de Postgres 17 (local y producción lo son).
--
-- Se aplica junto con 0074 y 0075 en un solo `db push`, con backup antes
-- (docs/guias/BACKUP.md). Verificación: tests/verificarFoto.sql (casos 1 y 3).
-- Rollback (sólo base local): tests/rollback0076.sql. El tope de 300 KB no cambia.
-- tests/contratoFoto.test.js compara los tipos y la ruta con src/data/fotoDeCarta.js.

do $$
begin
  if current_setting('server_version_num')::int < 170000 then
    raise exception '0076 necesita Postgres 17 (alter column ... set expression).';
  end if;
  if not exists (select 1 from storage.buckets where id = 'fotos-de-carta') then
    raise exception '0076 va después de 0074: no existe el bucket fotos-de-carta.';
  end if;
end;
$$;

update storage.buckets
   set allowed_mime_types = array['image/webp', 'image/png', 'image/jpeg']
 where id = 'fotos-de-carta';

alter table foto_de_carta
  alter column ruta set expression as (club_id::text || '/' || jugador_id::text);

comment on column foto_de_carta.ruta is
  'Nombre del archivo en el bucket fotos-de-carta: <club_id>/<jugador_id>, sin extensión (el formato va en el content-type: webp, png o jpeg). Generada: nadie la elige. v0076.';
