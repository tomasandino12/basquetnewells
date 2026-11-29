-- Deshace 0072 en el Docker LOCAL. No se corre contra producción sin revisarlo:
-- borra la carta guardada de todos los jugadores (carta_semana). Se puede
-- recalcular: volver a aplicar 0072 y abrir la Vitrina rehace las semanas
-- desde las fuentes (asistencia, prácticas, mediciones, repasos, misiones y
-- reconocimientos, que no se tocan).
--
-- Borra también la fila de schema_migrations para poder volver a aplicar 0072
-- con `npx supabase migration up`.
begin;

drop function if exists carta_de_mis_jugadores(uuid);
drop function if exists actualizar_mi_carta();
drop function if exists carta_procesar_semanas(uuid, date);
drop function if exists carta_vista(uuid);
drop function if exists carta_en_json(uuid, date);
drop function if exists carta_inicial();
drop function if exists carta_edicion(uuid, date);
drop function if exists carta_esfuerzos(uuid, date);
drop function if exists carta_asistencia_dias(uuid, date, date);
drop function if exists carta_calidad(integer);
drop table if exists carta_semana;
drop function if exists sellar_carta_semana();

delete from supabase_migrations.schema_migrations where version = '0072';
commit;
