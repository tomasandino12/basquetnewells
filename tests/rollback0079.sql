-- Deshace 0079 (cuenta de prueba): vuelven coleccion_de, ruleta_estado y
-- girar_ruleta de 0077 y se borra cuenta_de_prueba con sus internas. No toca
-- giros ni puntos: la cuenta de prueba no escribía nada.
-- Correr como service role: npx supabase db query --remote --yes -f tests/rollback0079.sql
-- y después marcar la migración como revertida:
--   npx supabase migration repair --remote --status reverted 0079

begin;

create or replace function coleccion_de(p_jugador uuid)
returns table (tipo text, id text)
language sql
stable
set search_path = ''
as $fn$
  select i.tipo, i.id from public.coleccion_inicial() i
  union
  select g.premio_tipo, g.premio_id
  from public.giro_semanal g
  where g.jugador_id = p_jugador and g.premio_tipo <> 'puntos';
$fn$;

create or replace function ruleta_estado()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_jugador uuid := public.mi_jugador();
begin
  if v_jugador is null then
    return null;
  end if;
  return public.ruleta_estado_de(v_jugador, (now() at time zone 'America/Argentina/Buenos_Aires')::date);
end;
$fn$;

create or replace function girar_ruleta()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $fn$
declare
  v_jugador uuid := public.mi_jugador();
begin
  if v_jugador is null then
    return null;
  end if;
  return public.ruleta_girar(v_jugador, (now() at time zone 'America/Argentina/Buenos_Aires')::date);
end;
$fn$;

drop function coleccion_completa();
drop function es_cuenta_de_prueba(uuid);
drop table cuenta_de_prueba;
drop function sellar_cuenta_de_prueba();

commit;
