-- Deshace 0071 en el Docker LOCAL. No se corre contra producción sin revisarlo:
-- borra todos los reconocimientos que dejaron los profes. Las misiones de 0055
-- no se tocan (mis_misiones sólo las lee).
--
-- Borra también la fila de schema_migrations para poder volver a aplicar 0071
-- con `npx supabase migration up`.
begin;

drop function if exists mis_misiones();
drop function if exists mis_reconocimientos();
drop function if exists guardar_reconocimientos(uuid, date, jsonb);
drop table if exists reconocimiento_entrenamiento;
drop function if exists sellar_reconocimiento();

delete from supabase_migrations.schema_migrations where version = '0071';
commit;
