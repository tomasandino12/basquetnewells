-- Deshace 0070 en el Docker LOCAL. No se corre contra producción sin revisarlo:
-- borra todos los repasos de jugadas que marcaron los jugadores (filas con
-- tipo = 'jugada' de practica_jugador) y todas las preguntas de las jugadas.
-- Las prácticas de recursos, las jugadas y las cuentas no se tocan.
--
-- Borra también la fila de schema_migrations para poder volver a aplicar 0070
-- con `npx supabase migration up`.
begin;

drop function if exists repasos_del_plantel(uuid);
drop function if exists marcar_repaso(uuid, integer);
drop function if exists mis_repasos();
drop function if exists mis_preguntas_de_jugadas();
drop table if exists pregunta_jugada;
drop function if exists sellar_pregunta_jugada();
drop function if exists pregunta_opciones_validas(text[]);

delete from practica_jugador where tipo = 'jugada';
drop index if exists practica_jugada_por_dia;
drop index if exists practica_jugador_jugada_idx;
alter table practica_jugador
  drop constraint if exists practica_jugador_jugada_fkey,
  drop constraint if exists practica_jugada_sin_recurso,
  drop constraint if exists practica_sin_jugada,
  drop column if exists jugada_id,
  drop column if exists acerto,
  drop constraint practica_jugador_tipo_check,
  add constraint practica_jugador_tipo_check check (tipo in ('recurso', 'fisico'));

-- sellar_practica vuelve a la de 0068.
create or replace function sellar_practica()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if tg_op = 'UPDATE' then
    if new.recurso_id is not null
       or (new.id, new.jugador_id, new.club_id, new.fecha, new.tipo, new.marcado_en)
          is distinct from (old.id, old.jugador_id, old.club_id, old.fecha, old.tipo, old.marcado_en) then
      raise exception 'PRACTICA_INMUTABLE' using errcode = 'P0001';
    end if;
    return new;
  end if;
  if new.fecha > (now() at time zone 'America/Argentina/Buenos_Aires')::date then
    raise exception 'FECHA_FUTURA' using errcode = 'P0001';
  end if;
  new.marcado_en := now();
  return new;
end;
$fn$;

comment on table practica_jugador is
  'Un día en que el jugador practicó un recurso (o hizo el físico). Cerrada a todos: se escribe por marcar_practica y la ve el profe sólo como conteo (practicas_del_plantel, mínimo 3 cuentas). Se borra al quedar el chico sin pertenencia o sin cuenta. v0068.';

delete from supabase_migrations.schema_migrations where version = '0070';
commit;
