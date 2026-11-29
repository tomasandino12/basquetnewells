-- Deshace 0074 en el Docker LOCAL. No se corre contra producción sin revisarlo:
-- borra la fila de cada foto (foto_de_carta), las filas de storage.objects del
-- bucket y el bucket. Los BYTES de los archivos no los borra SQL: en local, si
-- se subió algo de prueba, borrarlo antes desde Studio (Storage) o con la API;
-- en producción no se corre (ahí la limpieza es docs/guias/FOTOS-DE-CARTA.md).
--
-- Supabase frena los delete directos sobre storage (protect_delete); el
-- `storage.allow_delete_query` de esta transacción es el permiso explícito
-- que pide ese trigger.
--
-- Borra la fila de schema_migrations para poder volver a aplicar 0074 con
-- `npx supabase migration up`.
begin;

set local storage.allow_delete_query = 'true';

drop policy if exists fotos_de_carta_ver on storage.objects;
drop policy if exists fotos_de_carta_subir on storage.objects;
drop policy if exists fotos_de_carta_reemplazar on storage.objects;

drop function if exists fotos_de_carta_para_borrar();
drop function if exists sacar_foto_de_carta(uuid);
drop function if exists subir_mi_foto();
drop function if exists foto_de_carta_puede_subir(text);
drop function if exists foto_de_carta_puede_ver(text, timestamptz);
drop table if exists foto_de_carta;
drop function if exists sellar_foto_de_carta();

delete from storage.objects where bucket_id = 'fotos-de-carta';
delete from storage.buckets where id = 'fotos-de-carta';

delete from supabase_migrations.schema_migrations where version = '0074';
commit;
