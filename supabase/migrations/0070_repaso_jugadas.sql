-- REPASO DE JUGADAS: el jugador marca «repasé esta jugada», con una pregunta
-- opcional del profe que valida el repaso. Spec:
-- docs/superpowers/specs/2026-11-29-vitrina-fase-1-design.md (§0070). Plan:
-- docs/superpowers/plans/2026-11-29-vitrina-fase-1.md (task 1).
--
-- Antes de aplicar: npm run backup (docs/guias/BACKUP.md). Orden: backup,
-- `npx supabase db push`, tests/verificarRepasos.sql y recién después el
-- código que lee estas funciones. Rollback (sólo base local): tests/rollback0070.sql.
--
-- Son datos de menores y reusa la tabla de 0068 con sus mismas reglas:
--   * practica_jugador sigue SIN grants ni policies. El tipo nuevo `jugada` se
--     escribe sólo por marcar_repaso(), que pone la fecha el servidor y sólo
--     acepta jugadas asignadas a un plantel donde el chico está hoy.
--   * Un intento por jugada y día, acierte o no: así no se prueban todas las
--     opciones hasta dar con la buena. No se desmarca.
--   * pregunta_jugada la ve el cuerpo técnico y la escribe sólo el autor de la
--     jugada (como la jugada, 0035). El jugador no tiene grants: lee la pregunta
--     por mis_preguntas_de_jugadas(), que NUNCA devuelve cuál es la correcta.
--     Lo único que sabe de la correcta es si acertó, después de su intento.
--   * El profe lee por repasos_del_plantel(): conteos por jugada, ningún id de
--     jugador, y null con menos de 3 cuentas (regla de practicas_del_plantel).
--   * Los borrados de 0068 (sin pertenencia vigente, cuenta cerrada) ya alcanzan
--     a las filas nuevas: borran todo lo del chico en practica_jugador.
--   * mis_practicas() y practicas_del_plantel() filtran tipo = 'recurso': los
--     repasos no se mezclan con la rutina y no cambian.
--
-- La lista de `tipo` la espeja TIPOS_DE_PRACTICA en src/data/constancia.js y los
-- topes de la pregunta, src/data/preguntaJugada.js (tests/contratoConstancia.test.js
-- y tests/contratoPreguntaJugada.test.js las comparan).

do $$
begin
  if to_regclass('public.practica_jugador') is null
     or to_regprocedure('public.sellar_practica()') is null then
    raise exception '0070 necesita 0068 aplicada (no existe practica_jugador).';
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.practica_jugador'::regclass
                   and conname = 'practica_jugador_tipo_check') then
    raise exception '0070 esperaba el check practica_jugador_tipo_check de 0068: ¿se cambió a mano?';
  end if;
  if to_regclass('public.jugada') is null or to_regclass('public.jugada_plantel') is null then
    raise exception '0070 necesita 0035 aplicada (no existen jugada ni jugada_plantel).';
  end if;
  if to_regprocedure('public.mi_jugador()') is null then
    raise exception '0070 necesita 0030 aplicada (no existe mi_jugador()).';
  end if;
  if to_regprocedure('public.es_entrenador_de(uuid)') is null
     or to_regprocedure('public.puede_ver_plantel(uuid)') is null then
    raise exception '0070 necesita 0017 aplicada (no existen es_entrenador_de ni puede_ver_plantel).';
  end if;
end $$;


/* =====================================================================
   1. practica_jugador: el tipo `jugada`
   ===================================================================== */

alter table practica_jugador
  drop constraint practica_jugador_tipo_check,
  add constraint practica_jugador_tipo_check check (tipo in ('recurso', 'fisico', 'jugada')),
  -- Null en un repaso cuya jugada se borró: el día repasado no se le borra.
  add column jugada_id uuid,
  -- Null = la jugada no tenía pregunta ese día (cuenta como repaso igual).
  add column acerto boolean,
  add constraint practica_jugada_sin_recurso check (tipo <> 'jugada' or recurso_id is null),
  add constraint practica_sin_jugada check (tipo = 'jugada' or (jugada_id is null and acerto is null)),
  -- Sólo anula jugada_id, como el de recurso_id en 0068.
  add constraint practica_jugador_jugada_fkey
    foreign key (club_id, jugada_id) references jugada (club_id, id) on delete set null (jugada_id);

-- Un intento por jugada y día. Con jugada_id null (jugada borrada) no choca,
-- igual que el índice de recursos de 0068.
create unique index practica_jugada_por_dia
  on practica_jugador (jugador_id, fecha, jugada_id) where tipo = 'jugada';
create index practica_jugador_jugada_idx on practica_jugador (jugada_id);

-- Igual que en 0068, ahora con las dos columnas nuevas: una fila no se edita.
-- Las únicas ediciones que pasan son los `on delete set null` de recurso_id y
-- de jugada_id. Un recurso nunca tiene jugada y una jugada nunca tiene
-- recurso (checks de arriba), así que cada FK anula la suya con la otra ya en
-- null. `create or replace` conserva los permisos de 0068.
create or replace function sellar_practica()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if tg_op = 'UPDATE' then
    if new.recurso_id is not null
       or new.jugada_id is not null
       or (new.id, new.jugador_id, new.club_id, new.fecha, new.tipo, new.marcado_en, new.acerto)
          is distinct from (old.id, old.jugador_id, old.club_id, old.fecha, old.tipo, old.marcado_en, old.acerto) then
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
  'Un día en que el jugador practicó un recurso, hizo el físico o repasó una jugada (con acerto si tenía pregunta). Cerrada a todos: se escribe por marcar_practica y marcar_repaso, y el profe la ve sólo como conteo (practicas_del_plantel, repasos_del_plantel; mínimo 3 cuentas). Se borra al quedar el chico sin pertenencia o sin cuenta. v0068, v0070.';


/* =====================================================================
   2. pregunta_jugada: la pregunta opcional de una jugada
   ===================================================================== */

-- Un check no puede tener una subconsulta: el recorrido de las opciones va en
-- una función inmutable, como jugada_notas_validas (0035). unnest no depende
-- del índice inicial del arreglo. El 80 es TOPES_PREGUNTA.opcion de
-- src/data/preguntaJugada.js (LIMITE.opcionPregunta).
create function pregunta_opciones_validas(p_opciones text[])
returns boolean
language sql
immutable
set search_path = ''
as $fn$
  select coalesce(bool_and(o is not null and btrim(o) <> '' and char_length(o) <= 80), false)
  from unnest(p_opciones) as o;
$fn$;

-- No lee ninguna tabla: otorgarla no expone nada, y el check la necesita
-- ejecutable por quien inserta (como jugada_notas_validas).
revoke execute on function pregunta_opciones_validas(text[]) from public, anon;
grant execute on function pregunta_opciones_validas(text[]) to authenticated;

create table pregunta_jugada (
  -- Una por jugada. Borrar la jugada la borra.
  jugada_id uuid primary key,
  club_id uuid not null references club(id),
  enunciado text not null check (char_length(enunciado) <= 150),
  -- De 2 a 4, en el orden en que se muestran.
  opciones text[] not null,
  -- Posición de la correcta dentro de `opciones`, contando desde 0 (como el
  -- arreglo que recibe el cliente).
  correcta smallint not null,
  creado_por uuid not null default auth.uid() references auth.users(id),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  foreign key (club_id, jugada_id) references jugada (club_id, id) on delete cascade,
  constraint pregunta_enunciado_no_vacio check (btrim(enunciado) <> ''),
  -- array_ndims: un arreglo de dos dimensiones no es una lista de opciones.
  constraint pregunta_cantidad_opciones check (array_ndims(opciones) = 1 and cardinality(opciones) between 2 and 4),
  constraint pregunta_opciones_largo check (public.pregunta_opciones_validas(opciones)),
  constraint pregunta_correcta_en_rango check (correcta >= 0 and correcta < cardinality(opciones))
);

create index pregunta_jugada_club_id_idx on pregunta_jugada(club_id);

-- La autoría y las fechas las pone el servidor; la jugada y el club no se
-- mueven (mismo razonamiento que sellar_jugada, 0035).
create function sellar_pregunta_jugada()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if tg_op = 'INSERT' then
    new.creado_por := auth.uid();
    new.creado_en := now();
  else
    new.jugada_id := old.jugada_id;
    new.club_id := old.club_id;
    new.creado_por := old.creado_por;
    new.creado_en := old.creado_en;
  end if;
  new.actualizado_en := now();
  return new;
end;
$fn$;

create trigger pregunta_jugada_sellar
  before insert or update on pregunta_jugada
  for each row execute function sellar_pregunta_jugada();

alter table pregunta_jugada enable row level security;

-- La ve el cuerpo técnico del club, como la jugada. Coordinación sin rol de
-- entrenador no la ve; el jugador tampoco (no es entrenador de nadie).
create policy pregunta_jugada_leer on pregunta_jugada
  for select using (es_entrenador_de(pregunta_jugada.club_id));

-- Sólo el autor de la jugada le pone, cambia o saca la pregunta. La subconsulta
-- a jugada corre con la RLS de quien llama (jugada_leer: cuerpo técnico).
create policy pregunta_jugada_crear on pregunta_jugada
  for insert with check (
    es_entrenador_de(pregunta_jugada.club_id)
    and exists (select 1 from jugada j
                where j.id = pregunta_jugada.jugada_id
                  and j.club_id = pregunta_jugada.club_id
                  and j.creado_por = auth.uid()));

create policy pregunta_jugada_editar on pregunta_jugada
  for update
  using (
    es_entrenador_de(pregunta_jugada.club_id)
    and exists (select 1 from jugada j
                where j.id = pregunta_jugada.jugada_id and j.creado_por = auth.uid()))
  with check (
    es_entrenador_de(pregunta_jugada.club_id)
    and exists (select 1 from jugada j
                where j.id = pregunta_jugada.jugada_id and j.creado_por = auth.uid()));

create policy pregunta_jugada_borrar on pregunta_jugada
  for delete using (
    es_entrenador_de(pregunta_jugada.club_id)
    and exists (select 1 from jugada j
                where j.id = pregunta_jugada.jugada_id and j.creado_por = auth.uid()));

-- Supabase concede ALL por defecto sobre tablas nuevas (ver 0017): se revoca
-- todo y se concede lo mínimo, por columna.
revoke all on pregunta_jugada from public, anon, authenticated;
grant select, delete on pregunta_jugada to authenticated;
grant insert (jugada_id, club_id, enunciado, opciones, correcta) on pregunta_jugada to authenticated;
grant update (enunciado, opciones, correcta) on pregunta_jugada to authenticated;

comment on table pregunta_jugada is
  'Pregunta opcional de una jugada (2 a 4 opciones, correcta desde 0). La lee el cuerpo técnico y la escribe sólo el autor de la jugada; el jugador la lee por mis_preguntas_de_jugadas(), sin la correcta. v0070.';


/* =====================================================================
   3. mis_preguntas_de_jugadas(): lo que lee el jugador
   ===================================================================== */

-- Las preguntas de las jugadas que ve en mis_jugadas() (asignadas a un plantel
-- donde tiene pertenencia vigente). Nunca `correcta` ni el autor. Cero filas a
-- quien no tiene cuenta de jugador vigente (como mis_jugadas).
create function mis_preguntas_de_jugadas()
returns table (jugada_id uuid, enunciado text, opciones text[])
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_jugador uuid := public.mi_jugador();
begin
  if v_jugador is null then
    return;
  end if;

  return query
    select q.jugada_id, q.enunciado, q.opciones
    from public.pregunta_jugada q
    where exists (
      select 1
      from public.jugada_plantel jp
      join public.pertenencia pe on pe.plantel_id = jp.plantel_id
      where jp.jugada_id = q.jugada_id
        and pe.jugador_id = v_jugador
        and pe.hasta is null
    );
end;
$fn$;


/* =====================================================================
   4. mis_repasos(): sus repasos de las últimas 12 semanas
   ===================================================================== */

-- [{ fecha, jugadaId, acerto }] de las últimas 12 semanas (84 días contando
-- hoy), más nuevos primero. jugadaId es null si la jugada se borró; acerto es
-- null si no tenía pregunta. Null (no []) sin cuenta de jugador vigente.
create function mis_repasos()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_jugador uuid := public.mi_jugador();
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  if v_jugador is null then
    return null;
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object('fecha', p.fecha, 'jugadaId', p.jugada_id, 'acerto', p.acerto)
                     order by p.fecha desc, p.marcado_en desc)
    from public.practica_jugador p
    where p.jugador_id = v_jugador
      and p.tipo = 'jugada'
      and p.fecha > v_hoy - 84
  ), '[]'::jsonb);
end;
$fn$;


/* =====================================================================
   5. marcar_repaso(): lo llama el jugador
   ===================================================================== */

-- La fecha no se recibe: es hoy en Argentina. p_opcion es la posición elegida
-- (desde 0) si la jugada tiene pregunta; sin pregunta se ignora y acerto queda
-- null. Devuelve { acerto, yaHoy }:
--   * yaHoy false: el intento de hoy es éste, y acerto dice cómo le fue.
--   * yaHoy true: ya la había repasado hoy. No se anota nada ni se vuelve a
--     evaluar: acerto es el de su primer intento (un intento por día).
-- No se desmarca. Null si quien llama no tiene cuenta de jugador vigente o si
-- la jugada no está asignada a un plantel donde está hoy: no debe poder
-- averiguar qué jugadas existen (como marcar_practica). Con pregunta y sin
-- respuesta válida da RESPUESTA_INVALIDA y no gasta el intento.
create function marcar_repaso(p_jugada_id uuid, p_opcion integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $fn$
declare
  v_jugador uuid := public.mi_jugador();
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_club uuid;
  v_opciones text[];
  v_correcta smallint;
  v_acerto boolean;
  v_previo boolean;
begin
  if v_jugador is null then
    return null;
  end if;

  select j.club_id into v_club
  from public.jugada j
  where j.id = p_jugada_id
    and exists (
      select 1
      from public.jugada_plantel jp
      join public.pertenencia pe on pe.plantel_id = jp.plantel_id
      where jp.jugada_id = j.id
        and pe.jugador_id = v_jugador
        and pe.hasta is null
    );
  if v_club is null then
    return null;
  end if;

  -- Ya la repasó hoy: se devuelve lo que quedó, sin mirar p_opcion.
  select p.acerto into v_previo
  from public.practica_jugador p
  where p.jugador_id = v_jugador and p.tipo = 'jugada'
    and p.jugada_id = p_jugada_id and p.fecha = v_hoy;
  if found then
    return jsonb_build_object('acerto', v_previo, 'yaHoy', true);
  end if;

  select q.opciones, q.correcta into v_opciones, v_correcta
  from public.pregunta_jugada q
  where q.jugada_id = p_jugada_id;
  if found then
    if p_opcion is null or p_opcion < 0 or p_opcion >= cardinality(v_opciones) then
      raise exception 'RESPUESTA_INVALIDA' using errcode = 'P0001';
    end if;
    v_acerto := (p_opcion = v_correcta);
  end if;

  insert into public.practica_jugador (jugador_id, club_id, fecha, tipo, jugada_id, acerto)
  values (v_jugador, v_club, v_hoy, 'jugada', p_jugada_id, v_acerto)
  on conflict do nothing;

  -- Dos toques a la vez: el segundo choca con el índice único y se queda con
  -- el intento que entró primero.
  if not found then
    select p.acerto into v_previo
    from public.practica_jugador p
    where p.jugador_id = v_jugador and p.tipo = 'jugada'
      and p.jugada_id = p_jugada_id and p.fecha = v_hoy;
    return jsonb_build_object('acerto', v_previo, 'yaHoy', true);
  end if;

  return jsonb_build_object('acerto', v_acerto, 'yaHoy', false);
end;
$fn$;


/* =====================================================================
   6. repasos_del_plantel(): lo lee el entrenador del plantel
   ===================================================================== */

-- Como practicas_del_plantel (0068): sólo entre los chicos con pertenencia
-- vigente y cuenta vigente, cuántas cuentas hay y, por cada jugada asignada
-- al plantel, cuántos la repasaron esta semana (lunes a domingo, hora de
-- Argentina) y alguna vez. Ningún id de jugador, y nada de quién acertó. Con
-- menos de 3 cuentas los conteos salen null. Null a quien no es entrenador
-- vigente del plantel.
create function repasos_del_plantel(p_plantel_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  c_minimo constant integer := 3;
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_lunes date := date_trunc('week', v_hoy::timestamp)::date;
begin
  if not public.puede_ver_plantel(p_plantel_id) then
    return null;
  end if;

  return (
    with con_cuenta as (
      select pe.jugador_id
      from public.pertenencia pe
      join public.cuenta_jugador c on c.jugador_id = pe.jugador_id and c.hasta is null
      where pe.plantel_id = p_plantel_id and pe.hasta is null
    ),
    marcas as (
      select pj.jugador_id, pj.jugada_id, pj.fecha
      from public.practica_jugador pj
      join con_cuenta cc on cc.jugador_id = pj.jugador_id
      where pj.tipo = 'jugada' and pj.jugada_id is not null
    ),
    cuentas as (
      select count(*)::int as n from con_cuenta
    ),
    por_jugada as (
      select jp.jugada_id,
             (select count(distinct m.jugador_id)::int from marcas m
               where m.jugada_id = jp.jugada_id and m.fecha >= v_lunes) as esta_semana,
             (select count(distinct m.jugador_id)::int from marcas m
               where m.jugada_id = jp.jugada_id) as alguna_vez
      from public.jugada_plantel jp
      where jp.plantel_id = p_plantel_id
    )
    select jsonb_build_object(
      'conCuenta', (select n from cuentas),
      'jugadas', coalesce((
        select jsonb_agg(jsonb_build_object(
          'jugadaId', r.jugada_id,
          'estaSemana', case when (select n from cuentas) >= c_minimo then r.esta_semana end,
          'algunaVez', case when (select n from cuentas) >= c_minimo then r.alguna_vez end
        ))
        from por_jugada r
      ), '[]'::jsonb)
    )
  );
end;
$fn$;


/* =====================================================================
   7. Permisos de ejecución
   ===================================================================== */

-- La de sellado es del disparador: nadie la llama.
revoke execute on function sellar_pregunta_jugada()            from public, anon, authenticated;

revoke execute on function mis_preguntas_de_jugadas()          from public, anon;
revoke execute on function mis_repasos()                       from public, anon;
revoke execute on function marcar_repaso(uuid, integer)        from public, anon;
revoke execute on function repasos_del_plantel(uuid)           from public, anon;

grant execute on function mis_preguntas_de_jugadas()           to authenticated;
grant execute on function mis_repasos()                        to authenticated;
grant execute on function marcar_repaso(uuid, integer)         to authenticated;
grant execute on function repasos_del_plantel(uuid)            to authenticated;
