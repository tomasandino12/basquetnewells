-- Deshace 0075 en el Docker LOCAL (sólo funciones: no borra datos). Si también
-- se deshace 0074, correr esto primero y después tests/rollback0074.sql.
--
-- Borra la fila de schema_migrations para poder volver a aplicar 0075 con
-- `npx supabase migration up --local`.
begin;

drop function if exists fotos_del_plantel(uuid);
drop function if exists mi_foto_de_carta();
drop function if exists foto_de_carta_vigente(uuid);

delete from supabase_migrations.schema_migrations where version = '0075';
commit;
