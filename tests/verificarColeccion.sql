-- (0080 sumó al escenario titulo y fondoCarta, y a mi_coleccion fondosCarta, holo y titulos.
--  0081 cambió la ruleta a la v2: los casos 3, 5 y 10 validan con ruleta_premio_valido.)
-- Verificación de 0077 y 0078 (colección, escenario libre, ruleta semanal e hitos de la carta).
-- Spec: docs/gamificacion-visual/SPEC.md (§3 y §4). Tasks: docs/gamificacion-visual/TASKS.md (TASK-04).
--
-- CÓMO SE CORRE: pegado entero en el SQL Editor de Supabase, como service
-- role, DESPUÉS de aplicar 0078 (y 0077, 0072 y 0073, de las que depende).
-- En la base local: docker exec -i <contenedor supabase_db_...> psql -U postgres < tests/verificarColeccion.sql
--
-- LOS RESULTADOS SALEN COMO TABLA, una fila por caso: OK, FALLA o "no corrió".
--
-- NO DEJA NADA. Crea usuarios, un plantel, fichas, asistencia y semanas de
-- carta sintéticos (ZZTEST, dominio .invalid) dentro de un sub-bloque que al
-- final se deshace a propósito con un SQLSTATE reservado. Ningún dato real de
-- ningún menor entra ni sale de acá.
--
-- LAS FECHAS: L = el lunes de esta semana (Argentina). La ruleta se prueba con
-- las internas que reciben la fecha (ruleta_estado_de, ruleta_girar) en semanas
-- ya pasadas: la semana k arranca en L - 7k y se gira «el domingo» L - 7k + 6.
--   A: presente lunes, martes y miércoles de las semanas 1 a 20. Gira las 20.
--      Carta guardada de la semana 6 a la 1: todo en 40, 41 … 45 (OVR 40 a 45:
--      Bronce I hasta la semana 2, Bronce II en la 1).
--   B: presente sólo lunes y martes de la semana 1 (2 de 3: no gira). Nunca giró.
-- La impersonación (role = authenticated + request.jwt.claims) es exactamente
-- como PostgREST evalúa RLS para una sesión real.

drop table if exists verificacion_coleccion;
create temporary table verificacion_coleccion (
  n integer primary key, caso text, estado text, detalle text
);

do $$
declare
  v_club uuid := '20000000-0000-0000-0000-000000000001';   -- club del piloto (como verificarPuntos)
  v_rol_previo text := current_setting('role');
  h date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_l date := date_trunc('week', h::timestamp)::date;
  v_t uuid;

  v_pl uuid := gen_random_uuid();   -- plantel de A y B
  v_p  uuid := gen_random_uuid();   -- profe del plantel
  v_c  uuid := gen_random_uuid();   -- coordinador puro
  v_f  uuid := gen_random_uuid();   -- cuenta de familia de A
  v_s  uuid := gen_random_uuid();   -- cuenta sin ningún vínculo
  v_k1 uuid := gen_random_uuid();   -- cuenta de jugador de A
  v_k2 uuid := gen_random_uuid();   -- cuenta de jugador de B

  v_a uuid := gen_random_uuid();
  v_b uuid := gen_random_uuid();

  v_ent uuid;
  v_dia date;
  v_res jsonb;
  v_res2 jsonb;
  -- Un sticker pegado válido (bandera es inicial): los casos de la sección 6 lo rompen de a una cosa.
  v_pegado jsonb := '{"instanceId": "p-1", "stickerId": "bandera", "xPct": 12.5, "yPct": 80.25, "rotation": -7, "scale": 1.1, "zIndex": 1}';
  v_pegados_a jsonb := '[{"instanceId": "a-1", "stickerId": "mas-grande-del-interior", "xPct": 4.75, "yPct": 50, "rotation": 9.5, "scale": 0.8, "zIndex": 2},
                         {"instanceId": "a-2", "stickerId": "bandera", "xPct": 95, "yPct": 0, "rotation": -45, "scale": 1.3, "zIndex": 1}]';
  v_u uuid;
  v_puntos_giros integer;
  n integer;
  m integer;
  txt text;
  rpcs text[] := array['ruleta_estado()', 'girar_ruleta()', 'mi_coleccion()',
                       'guardar_mi_escenario(text, text, jsonb)', 'mis_hitos_de_carta()'];
  internas text[] := array['sellar_giro_semanal()', 'sellar_escenario_jugador()', 'coleccion_inicial()', 'ruleta_gajos()',
                           'coleccion_de(uuid)', 'coleccion_tiene(uuid, text, text)', 'ruleta_entrenamientos(uuid, date, date)',
                           'ruleta_resultado(giro_semanal)', 'ruleta_estado_de(uuid, date)', 'ruleta_girar(uuid, date)',
                           'puntos_por_motivo(text)', 'stickers_de_escenario_validos(jsonb)'];
  f text;

  nombres text[] := array[
    '1. Lo inicial: stickers comunes, parquet y cancha nocturna, escenario vacío',
    '2. Con menos de 3 entrenamientos no se gira (FALTAN_ENTRENAMIENTOS) y no queda nada',
    '3. Girar: el premio es el de su gajo y ruleta_estado_de lo muestra',
    '4. Idempotente: dos giros en la misma semana devuelven lo mismo',
    '5. Ruleta v2: cada premio es de su gajo y se otorga; un ítem nunca se repite; puntos 10/15 en la libreta',
    '6. guardar_mi_escenario: guarda lo que tiene; NO_LO_TENES, NO_EXISTE y STICKERS_INVALIDOS sin escribir',
    '7. mis_hitos_de_carta: la primera semana y cada cambio de escalón',
    '8. Quien no es jugador (profe, coordinador, familia, sin vínculo) recibe null',
    '9. Cerrado a todos: nadie lee las tablas ni ejecuta las internas; las RPC, sólo authenticated',
    '10. El sellado: un giro no se edita, su premio es el de su gajo, no se repite, no es futuro; el escenario sólo lleva lo que tiene',
    '11. ruleta_estado(): la semana de hoy, con meta 3'
  ];
  estados  text[] := array_fill('no corrió'::text, array[11]);
  detalles text[] := array_fill(''::text, array[11]);
  falla_setup text := null;
begin

  begin

    /* ---------- setup, como service role ---------- */

    select temporada_id into v_t from plantel where club_id = v_club and categoria = 'U17M';
    if v_t is null then
      raise exception 'No encontré U17M en el club del piloto (de ahí saco la temporada).';
    end if;

    insert into plantel (id, club_id, temporada_id, categoria, categoria_codigo) values
      (v_pl, v_club, v_t, 'ZZTEST COLECCION', 'U17M');

    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at,
                            raw_user_meta_data)
    select u.id, '00000000-0000-0000-0000-000000000000'::uuid, 'authenticated', 'authenticated',
           'zztest-coleccion-' || u.etiqueta || '@verificacion.invalid', now(), now(), now(),
           jsonb_build_object('nombre', 'ZZTEST Nombre ' || u.etiqueta)
    from (values (v_p,'p'), (v_c,'c'), (v_f,'f'), (v_s,'s'), (v_k1,'k1'), (v_k2,'k2')) as u(id, etiqueta);

    insert into miembro_club (user_id, club_id, es_entrenador, es_coordinador) values
      (v_p, v_club, true, false), (v_c, v_club, false, true);
    insert into asignacion_plantel (miembro_club_user_id, miembro_club_club_id, plantel_id, origen) values
      (v_p, v_club, v_pl, 'manual');

    insert into jugador (id, club_id, nombre_clave, nombre_limpio) values
      (v_a, v_club, 'ZZTEST COLECCION A', 'ZZTEST, COLECCION A'),
      (v_b, v_club, 'ZZTEST COLECCION B', 'ZZTEST, COLECCION B');

    insert into pertenencia (club_id, jugador_id, plantel_id, temporada_id, desde) values
      (v_club, v_a, v_pl, v_t, v_l - 7 * 25), (v_club, v_b, v_pl, v_t, v_l - 7 * 25);

    insert into cuenta_jugador (user_id, club_id, jugador_id, aprobado_por) values
      (v_k1, v_club, v_a, v_p), (v_k2, v_club, v_b, v_p);
    insert into vinculo_familia (user_id, club_id, jugador_id) values (v_f, v_club, v_a);

    -- Los sellos de autoría leen auth.uid(): la asistencia se carga como el profe.
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);

    for k in 1..20 loop
      for d in 0..2 loop
        v_dia := v_l - 7 * k + d;
        insert into entrenamiento (club_id, plantel_id, fecha) values (v_club, v_pl, v_dia) returning id into v_ent;
        insert into asistencia (entrenamiento_id, jugador_id, club_id, estado) values (v_ent, v_a, v_club, 'presente');
        if k = 1 and d < 2 then
          insert into asistencia (entrenamiento_id, jugador_id, club_id, estado) values (v_ent, v_b, v_club, 'presente');
        end if;
      end loop;
    end loop;

    -- La carta de A: de la semana 6 a la 1, todo en 40 … 45.
    for k in 0..5 loop
      insert into carta_semana (jugador_id, club_id, lunes, con, tec, tir, tac, fis, act, xp)
      values (v_a, v_club, v_l - 7 * (6 - k), 40 + k, 40 + k, 40 + k, 40 + k, 40 + k, 40 + k,
              jsonb_build_object('CON', 0, 'TEC', 0, 'TIR', 0, 'TAC', 0, 'FIS', 0, 'ACT', 0));
    end loop;


    /* ---------- 1: lo inicial ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_k2, 'role', 'authenticated')::text, true);
    v_res := mi_coleccion();
    perform set_config('role', v_rol_previo, true);
    if v_res is null then
      txt := 'B recibió null; ';
    else
      if v_res->'stickers' is distinct from (select jsonb_agg(c.id order by c.id) from coleccion_inicial() c where c.tipo = 'sticker')
         or jsonb_array_length(v_res->'stickers') <> 24 then txt := txt || 'stickers: ' || (v_res->'stickers')::text || '; '; end if;
      if v_res->'fondos' is distinct from '["cancha-nocturna", "parquet"]'::jsonb then txt := txt || 'fondos: ' || (v_res->'fondos')::text || '; '; end if;
      if v_res->'escenario' is distinct from '{"fondo": null, "carta": null, "stickers": [], "titulo": null, "fondoCarta": null}'::jsonb then txt := txt || 'escenario: ' || (v_res->'escenario')::text || '; '; end if;
      if (select array_agg(k order by k) from jsonb_object_keys(v_res) k) <> array['escenario', 'fondos', 'fondosCarta', 'holo', 'stickers', 'titulos'] then txt := txt || 'trae claves de más; '; end if;
    end if;
    estados[1] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[1] := case when txt = '' then '24 stickers comunes, 2 fondos, escenario vacío, sin claves de más.' else txt end;


    /* ---------- 2: menos de 3 ---------- */

    txt := '';
    v_res := ruleta_estado_de(v_b, v_l - 7 + 6);
    if (v_res->>'entrenamientos')::integer is distinct from 2 then txt := txt || 'B tiene ' || (v_res->>'entrenamientos') || ' entrenamientos (esperaba 2); '; end if;
    if (v_res->>'disponible')::boolean is distinct from false then txt := txt || 'B aparece disponible; '; end if;
    if v_res->'resultado' <> 'null'::jsonb then txt := txt || 'B tiene resultado; '; end if;
    begin
      v_res := ruleta_girar(v_b, v_l - 7 + 6);
      txt := txt || 'B giró con 2: ' || v_res::text || '; ';
    exception when others then
      if sqlerrm <> 'FALTAN_ENTRENAMIENTOS' then txt := txt || 'girar con 2 dio ' || sqlerrm || '; '; end if;
    end;
    if exists (select 1 from giro_semanal where jugador_id = v_b) then txt := txt || 'quedó un giro de B; '; end if;
    estados[2] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[2] := case when txt = '' then '2 de 3, no disponible, FALTAN_ENTRENAMIENTOS y nada guardado.' else txt end;


    /* ---------- 3 y 4: girar e idempotencia ---------- */

    txt := '';
    v_res := ruleta_girar(v_a, v_l - 7 + 6);
    if (v_res->>'yaGirada')::boolean is distinct from false then txt := txt || 'el primer giro dice yaGirada; '; end if;
    if not ruleta_premio_valido((v_res->>'gajo')::integer, v_res->'premio'->>'tipo', v_res->'premio'->>'id') then
      txt := txt || 'el premio no es el de su gajo: ' || v_res::text || '; ';
    end if;
    v_res2 := ruleta_estado_de(v_a, v_l - 7 + 6);
    if (v_res2->>'disponible')::boolean is distinct from false then txt := txt || 'después de girar sigue disponible; '; end if;
    if (v_res2->>'entrenamientos')::integer is distinct from 3 then txt := txt || 'A tiene ' || (v_res2->>'entrenamientos') || ' entrenamientos; '; end if;
    if v_res2->'resultado' is distinct from (v_res - 'yaGirada') then txt := txt || 'el estado no muestra el resultado; '; end if;
    if (v_res2->>'lunes')::date is distinct from v_l - 7 then txt := txt || 'el lunes es ' || (v_res2->>'lunes') || '; '; end if;
    estados[3] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[3] := case when txt = '' then 'Gajo ' || (v_res->>'gajo') || ': ' || (v_res->'premio')::text || '.' else txt end;

    txt := '';
    v_res2 := ruleta_girar(v_a, v_l - 7 + 6);
    if (v_res2->>'yaGirada')::boolean is distinct from true then txt := txt || 'el segundo giro no dice yaGirada; '; end if;
    if (v_res2 - 'yaGirada') is distinct from (v_res - 'yaGirada') then txt := txt || 'el segundo giro dio otra cosa: ' || v_res2::text || '; '; end if;
    select count(*) into n from giro_semanal where jugador_id = v_a and lunes = v_l - 7;
    if n <> 1 then txt := txt || 'hay ' || n || ' giros esa semana; '; end if;
    select count(*) into n from movimiento_puntos where jugador_id = v_a and motivo = 'ruleta';
    if n > 1 then txt := txt || 'hay ' || n || ' movimientos de ruleta; '; end if;
    estados[4] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[4] := case when txt = '' then 'Mismo gajo y premio, yaGirada true, un solo giro.' else txt end;


    /* ---------- 5: ruleta v2 (0081): cada premio es de su gajo y se otorga ---------- */

    txt := '';
    for k in 2..20 loop
      v_res := ruleta_girar(v_a, v_l - 7 * k + 6);
      if not ruleta_premio_valido((v_res->>'gajo')::integer, v_res->'premio'->>'tipo', v_res->'premio'->>'id') then
        txt := txt || 'semana ' || k || ': el premio no es el de su gajo; ';
      end if;
    end loop;
    select count(*), count(distinct (premio_tipo, premio_id)) into n, m
    from giro_semanal where jugador_id = v_a and premio_tipo in ('sticker', 'fondo', 'fondo_carta', 'titulo');
    if n <> m then txt := txt || 'hay ítems repetidos (' || n || ' giros, ' || m || ' distintos); '; end if;
    if n <> (select count(*) from coleccion_jugador where jugador_id = v_a and origen = 'ruleta') then
      txt := txt || 'ítems sin otorgar; ';
    end if;
    if (select count(*) from giro_semanal where jugador_id = v_a and premio_tipo = 'buff')
       <> (select count(*) from buff_jugador where jugador_id = v_a and origen = 'ruleta') then
      txt := txt || 'buffs sin otorgar; ';
    end if;
    if (select count(*) from giro_semanal where jugador_id = v_a and premio_tipo = 'sobre')
       <> (select count(*) from sobre_jugador where jugador_id = v_a and origen = 'ruleta') then
      txt := txt || 'sobres sin otorgar; ';
    end if;
    if (select count(*) from giro_semanal where jugador_id = v_a and premio_tipo = 'protector')
       <> (select count(*) from protector_racha where jugador_id = v_a and origen = 'ruleta')
       or (select count(*) from protector_racha where jugador_id = v_a) > 2 then
      txt := txt || 'protectores sin otorgar o de más; ';
    end if;
    select count(*) into v_puntos_giros from giro_semanal where jugador_id = v_a and premio_tipo = 'puntos';
    select count(*), coalesce(sum(puntos), 0) into n, m from movimiento_puntos where jugador_id = v_a and motivo = 'ruleta';
    if n <> v_puntos_giros
       or m <> (select coalesce(sum(premio_id::integer), 0) from giro_semanal where jugador_id = v_a and premio_tipo = 'puntos') then
      txt := txt || v_puntos_giros || ' giros de puntos dieron ' || n || ' movimientos y ' || m || ' puntos; ';
    end if;
    estados[5] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[5] := case when txt = '' then '20 giros v2: ' ||
      (select string_agg(premio_tipo || coalesce(':' || premio_id, ''), ', ' order by lunes) from giro_semanal where jugador_id = v_a)
      else txt end;


    /* ---------- 6: guardar el escenario ---------- */

    txt := '';
    -- Con la ruleta v1 A los ganaba girando; con la v2 (0081) se le dan acá.
    insert into coleccion_jugador (club_id, jugador_id, tipo, item_id, origen)
    select v_club, v_a, x.tipo, x.id, 'sobre'
    from (values ('fondo', 'vestuario'), ('sticker', 'corona'), ('sticker', 'mas-grande-del-interior')) as x(tipo, id)
    on conflict (jugador_id, tipo, item_id, variante) do nothing;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_k1, 'role', 'authenticated')::text, true);
    v_res := guardar_mi_escenario('vestuario', 'corona', v_pegados_a);
    perform set_config('role', v_rol_previo, true);
    if v_res->'escenario' is distinct from jsonb_build_object('fondo', 'vestuario', 'carta', 'corona', 'stickers', v_pegados_a, 'titulo', null, 'fondoCarta', null) then
      txt := txt || 'A guardó y volvió ' || coalesce((v_res->'escenario')::text, 'null') || '; ';
    end if;

    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_k2, 'role', 'authenticated')::text, true);
    begin
      perform guardar_mi_escenario('vestuario', null, '[]'::jsonb);
      txt := txt || 'B guardó un fondo que no tiene; ';
    exception when others then
      if sqlerrm <> 'NO_LO_TENES' then txt := txt || 'fondo ajeno dio ' || sqlerrm || '; '; end if;
    end;
    begin
      perform guardar_mi_escenario(null, 'corona', '[]'::jsonb);
      txt := txt || 'B guardó un sticker que no tiene; ';
    exception when others then
      if sqlerrm <> 'NO_LO_TENES' then txt := txt || 'sticker ajeno dio ' || sqlerrm || '; '; end if;
    end;
    begin
      perform guardar_mi_escenario(null, null, jsonb_build_array(v_pegado || '{"stickerId": "inventado"}'));
      txt := txt || 'B guardó un id inventado; ';
    exception when others then
      if sqlerrm <> 'NO_EXISTE' then txt := txt || 'id inventado dio ' || sqlerrm || '; '; end if;
    end;
    -- STICKERS_INVALIDOS: fuera del escenario, giro de más, sin una clave, capa no entera, instancia repetida, 13.
    foreach v_res2 in array array[
      jsonb_build_array(v_pegado || '{"xPct": 100.5}'),
      jsonb_build_array(v_pegado || '{"rotation": 46}'),
      jsonb_build_array(v_pegado || '{"scale": 0.5}'),
      jsonb_build_array(v_pegado - 'zIndex'),
      jsonb_build_array(v_pegado || '{"zIndex": 1.5}'),
      jsonb_build_array(v_pegado, v_pegado),
      (select jsonb_agg(v_pegado || jsonb_build_object('instanceId', 'i' || g)) from generate_series(1, 13) g),
      '{}'::jsonb
    ] loop
      begin
        perform guardar_mi_escenario(null, null, v_res2);
        txt := txt || 'B guardó ' || v_res2::text || '; ';
      exception when others then
        if sqlerrm <> 'STICKERS_INVALIDOS' then txt := txt || v_res2::text || ' dio ' || sqlerrm || '; '; end if;
      end;
    end loop;
    -- Doce pegados, el mismo sticker repetido, en decimales y en los bordes: vale.
    v_res2 := (select jsonb_agg(v_pegado || jsonb_build_object('instanceId', 'b' || g, 'xPct', g * 8.33, 'yPct', 100 - g * 7.77, 'zIndex', g))
               from generate_series(1, 12) g);
    v_res := guardar_mi_escenario('parquet', null, v_res2);
    perform set_config('role', v_rol_previo, true);
    if v_res->'escenario' is distinct from jsonb_build_object('fondo', 'parquet', 'carta', null, 'stickers', v_res2, 'titulo', null, 'fondoCarta', null) then
      txt := txt || 'B no pudo guardar lo suyo: ' || coalesce((v_res->'escenario')::text, 'null') || '; ';
    end if;
    select count(*) into n from escenario_jugador where jugador_id in (v_a, v_b);
    if n <> 2 then txt := txt || 'hay ' || n || ' escenarios (esperaba 2); '; end if;
    estados[6] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[6] := case when txt = '' then 'A guardó vestuario, corona y 2 pegados; B: NO_LO_TENES (fondo y sticker), NO_EXISTE, 8 STICKERS_INVALIDOS; 12 pegados con el mismo sticker valen.' else txt end;


    /* ---------- 7: hitos ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_k1, 'role', 'authenticated')::text, true);
    v_res := mis_hitos_de_carta();
    perform set_config('role', v_rol_previo, true);
    if v_res is distinct from jsonb_build_array(
         jsonb_build_object('lunes', v_l - 42, 'ovr', 40, 'calidad', 'bronce', 'division', 1),
         jsonb_build_object('lunes', v_l - 7, 'ovr', 45, 'calidad', 'bronce', 'division', 2)) then
      txt := txt || 'A recibió ' || coalesce(v_res::text, 'null') || '; ';
    end if;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_k2, 'role', 'authenticated')::text, true);
    v_res := mis_hitos_de_carta();
    perform set_config('role', v_rol_previo, true);
    if v_res is distinct from '[]'::jsonb then txt := txt || 'B (sin carta) recibió ' || coalesce(v_res::text, 'null') || '; '; end if;
    estados[7] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[7] := case when txt = '' then 'A: Bronce I (40) y Bronce II (45); B, sin carta: [].' else txt end;


    /* ---------- 8: quien no es jugador ---------- */

    txt := '';
    foreach v_u in array array[v_p, v_c, v_f, v_s] loop
      perform set_config('role', 'authenticated', true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
      if ruleta_estado() is not null then txt := txt || v_u || ' recibió ruleta_estado; '; end if;
      if girar_ruleta() is not null then txt := txt || v_u || ' giró; '; end if;
      if mi_coleccion() is not null then txt := txt || v_u || ' recibió mi_coleccion; '; end if;
      if guardar_mi_escenario(null, null, '[]'::jsonb) is not null then txt := txt || v_u || ' guardó un escenario; '; end if;
      if mis_hitos_de_carta() is not null then txt := txt || v_u || ' recibió hitos; '; end if;
      perform set_config('role', v_rol_previo, true);
    end loop;
    select count(*) into n from escenario_jugador where jugador_id not in (v_a, v_b) and club_id = v_club
      and cambiado_en > now() - interval '1 minute';
    if n > 0 then txt := txt || 'quedaron escenarios de otros; '; end if;
    estados[8] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[8] := case when txt = '' then 'Profe, coordinador, familia y sin vínculo: null en las 5 RPC.' else txt end;


    /* ---------- 9: cerrado a todos ---------- */

    txt := '';
    foreach f in array array['giro_semanal', 'escenario_jugador'] loop
      if has_table_privilege('authenticated', 'public.' || f, 'select')
         or has_table_privilege('authenticated', 'public.' || f, 'insert')
         or has_table_privilege('anon', 'public.' || f, 'select') then
        txt := txt || f || ' tiene grants; ';
      end if;
    end loop;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_k1, 'role', 'authenticated')::text, true);
    begin
      perform 1 from giro_semanal limit 1;
      txt := txt || 'el jugador leyó giro_semanal; ';
    exception when insufficient_privilege then null;
    end;
    perform set_config('role', v_rol_previo, true);
    foreach f in array internas loop
      if has_function_privilege('authenticated', 'public.' || f, 'execute')
         or has_function_privilege('anon', 'public.' || f, 'execute') then
        txt := txt || f || ' se puede ejecutar; ';
      end if;
    end loop;
    foreach f in array rpcs loop
      if not has_function_privilege('authenticated', 'public.' || f, 'execute') then txt := txt || f || ' no la ejecuta authenticated; '; end if;
      if has_function_privilege('anon', 'public.' || f, 'execute') then txt := txt || f || ' la ejecuta anon; '; end if;
    end loop;
    estados[9] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[9] := case when txt = '' then 'Tablas sin grants, internas cerradas, RPC sólo para authenticated.' else txt end;


    /* ---------- 10: el sellado ---------- */

    txt := '';
    begin
      update giro_semanal set gajo = gajo where jugador_id = v_a;
      txt := txt || 'dejó editar un giro; ';
    exception when others then
      if sqlerrm <> 'GIRO_INMUTABLE' then txt := txt || 'editar un giro dio ' || sqlerrm || '; '; end if;
    end;
    begin
      insert into giro_semanal (club_id, jugador_id, lunes, gajo, premio_tipo, premio_id)
      values (v_club, v_b, v_l - 14, 0, 'sticker', 'corona');
      txt := txt || 'dejó un premio que no es el de su gajo; ';
    exception when others then
      if sqlerrm <> 'PREMIO_FUERA_DE_REGLA' then txt := txt || 'premio ajeno al gajo dio ' || sqlerrm || '; '; end if;
    end;
    begin
      insert into giro_semanal (club_id, jugador_id, lunes, gajo, premio_tipo, premio_id)
      values (v_club, v_b, v_l - 7 * 22, 7, 'fondo', 'estadio');
      insert into giro_semanal (club_id, jugador_id, lunes, gajo, premio_tipo, premio_id)
      values (v_club, v_b, v_l - 7 * 23, 7, 'fondo', 'estadio');
      txt := txt || 'dejó un premio repetido; ';
    exception when unique_violation then null;
    when others then txt := txt || 'premio repetido dio ' || sqlerrm || '; ';
    end;
    begin
      insert into giro_semanal (club_id, jugador_id, lunes, gajo, premio_tipo, premio_id)
      values (v_club, v_b, v_l + 7, 0, 'puntos', null);
      txt := txt || 'dejó un giro futuro; ';
    exception when others then
      if sqlerrm <> 'FECHA_FUTURA' then txt := txt || 'giro futuro dio ' || sqlerrm || '; '; end if;
    end;
    begin
      update escenario_jugador set stickers = jsonb_build_array(v_pegado || '{"stickerId": "copa"}') where jugador_id = v_a;
      txt := txt || 'dejó poner un sticker reservado; ';
    exception when others then
      if sqlerrm <> 'NO_LO_TENES' then txt := txt || 'sticker reservado dio ' || sqlerrm || '; '; end if;
    end;
    begin
      update escenario_jugador set jugador_id = v_b where jugador_id = v_a;
      txt := txt || 'dejó pasar un escenario a otro; ';
    exception when others then
      if sqlerrm <> 'ESCENARIO_DE_OTRO' then txt := txt || 'cambiar de dueño dio ' || sqlerrm || '; '; end if;
    end;
    estados[10] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[10] := case when txt = '' then 'GIRO_INMUTABLE, PREMIO_FUERA_DE_REGLA, repetido (23505), FECHA_FUTURA, NO_LO_TENES y ESCENARIO_DE_OTRO.' else txt end;


    /* ---------- 11: ruleta_estado() de hoy ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_k2, 'role', 'authenticated')::text, true);
    v_res := ruleta_estado();
    perform set_config('role', v_rol_previo, true);
    if v_res is null then
      txt := 'B recibió null; ';
    else
      if (select array_agg(k order by k) from jsonb_object_keys(v_res) k)
         <> array['disponible', 'entrenamientos', 'lunes', 'meta', 'resultado'] then txt := txt || 'claves: ' || v_res::text || '; '; end if;
      if (v_res->>'meta')::integer is distinct from 3 then txt := txt || 'meta ' || (v_res->>'meta') || '; '; end if;
      if (v_res->>'lunes')::date is distinct from v_l then txt := txt || 'lunes ' || (v_res->>'lunes') || '; '; end if;
      if (v_res->>'entrenamientos')::integer is distinct from 0 then txt := txt || 'B tiene entrenamientos esta semana; '; end if;
    end if;
    estados[11] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[11] := case when txt = '' then v_res::text else txt end;

    raise exception using errcode = 'ZY001', message = 'fin';

  exception
    when sqlstate 'ZY001' then
      null;  -- salida normal: todo lo escrito arriba quedó deshecho
    when others then
      falla_setup := sqlerrm;
  end;

  perform set_config('role', v_rol_previo, true);

  if falla_setup is not null then
    insert into verificacion_coleccion values
      (0, 'SETUP', 'ERROR', falla_setup || '  (los casos que no llegaron a correr dicen "no corrió")');
  end if;

  for i in 1..11 loop
    insert into verificacion_coleccion values (i, nombres[i], estados[i], detalles[i]);
  end loop;
end $$;

select n as "#", caso, estado, detalle
from verificacion_coleccion
order by n;
