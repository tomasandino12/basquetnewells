-- Deshace 0073 en el Docker LOCAL. No se corre contra producción sin revisarlo:
-- borra la libreta de puntos de todos los jugadores (movimiento_puntos), los
-- cierres de práctica y el contador de la IA. Los puntos no se recalculan
-- solos: volver a aplicar 0073 y cerrar las prácticas acredita sólo hoy, ayer
-- y los 7 días anteriores. Los reconocimientos (0071) no se tocan.
--
-- Vuelve carta_edicion a la de 0072 (sin el «record») y borra la fila de
-- schema_migrations para poder volver a aplicar 0073 con
-- `npx supabase migration up`.
begin;

drop trigger if exists reconocimiento_quitar_puntos on reconocimiento_entrenamiento;
drop function if exists puntos_quitar_reconocimiento();
drop function if exists puntos_del_plantel(uuid);
drop function if exists mis_puntos();
drop function if exists cerrar_practica(uuid, date, jsonb);
drop function if exists puntos_acreditar(uuid, date);

create or replace function carta_edicion(p_jugador uuid, p_lunes date)
returns text
language plpgsql
stable
set search_path = ''
as $fn$
declare
  c_edicion_racha constant integer := 10;
  c_edicion_reconocimientos constant integer := 3;

  v_fin date := p_lunes + 6;
  v_reconocimientos integer;
  v_racha integer;
begin
  select count(*) into v_reconocimientos
  from public.reconocimiento_entrenamiento r
  where r.jugador_id = p_jugador and r.fecha between p_lunes and v_fin;
  if v_reconocimientos >= c_edicion_reconocimientos then
    return 'destacado';
  end if;

  -- Los presentes seguidos desde el último día tomado hacia atrás, hasta la
  -- primera falta (asistenciaSeguida de src/data/constancia.js).
  select count(*) into v_racha
  from (
    select bool_or(not d.vino) over (order by d.fecha desc) as cortada
    from public.carta_asistencia_dias(p_jugador, date '1900-01-01', v_fin) d
    where d.vino is not null
  ) x
  where not x.cortada;
  if v_racha >= c_edicion_racha then
    return 'en_llamas';
  end if;

  if exists (
    select 1
    from public.lesion l
    where l.jugador_id = p_jugador and l.hasta is not null
      and (select min(d.fecha)
           from public.carta_asistencia_dias(p_jugador, l.hasta, v_fin) d
           where d.vino is true) between p_lunes and v_fin
  ) then
    return 'volvio';
  end if;

  return null;
end;
$fn$;

drop function if exists puntos_marcas(uuid, date, date);
drop function if exists puntos_rachas(uuid, date);
drop function if exists sumar_uso_ia(uuid);
drop table if exists uso_ia;
drop table if exists movimiento_puntos;
drop function if exists sellar_movimiento_puntos();
drop function if exists puntos_por_motivo(text);
drop table if exists cierre_practica;
drop function if exists sellar_cierre_practica();

delete from supabase_migrations.schema_migrations where version = '0073';
commit;
