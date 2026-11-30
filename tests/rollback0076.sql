-- Deshace 0076 en el Docker LOCAL: el bucket vuelve a sólo webp y la ruta a
-- <club>/<jugador>.webp. Si también se deshacen 0075 y 0074, correr esto
-- primero y después tests/rollback0075.sql y tests/rollback0074.sql.
--
-- Borra la fila de schema_migrations para poder volver a aplicar 0076 con
-- `npx supabase migration up --local`.
begin;

update storage.buckets set allowed_mime_types = array['image/webp'] where id = 'fotos-de-carta';
alter table foto_de_carta
  alter column ruta set expression as (club_id::text || '/' || jugador_id::text || '.webp');
comment on column foto_de_carta.ruta is null;

delete from supabase_migrations.schema_migrations where version = '0076';
commit;
