-- Verificación de 0079 (cuenta de prueba).
--
-- CÓMO SE CORRE: después de aplicar 0079, como service role:
--   npx supabase db query --remote --yes -f tests/verificarCuentaDePrueba.sql
-- (o pegado entero en el SQL Editor). LOS RESULTADOS SALEN COMO TABLA, una
-- fila por caso: OK, FALLA o "no corrió".
--
-- NO DEJA NADA. Crea dos cuentas de jugador sintéticas (ZZTEST, dominio
-- .invalid), P de prueba y N normal, sin asistencia, dentro de un sub-bloque
-- que al final se deshace a propósito con un SQLSTATE reservado. Ningún dato
-- real de ningún menor entra ni sale de acá. La impersonación (role =
-- authenticated + request.jwt.claims) es como PostgREST evalúa una sesión real.

drop table if exists verificacion_cuenta_de_prueba;
create temporary table verificacion_cuenta_de_prueba (
  n integer primary key, caso text, estado text, detalle text
);

do $$
declare
  v_club uuid := '20000000-0000-0000-0000-000000000001';   -- club del piloto (como verificarColeccion)
  v_rol_previo text := current_setting('role');
  h date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_l date := date_trunc('week', h::timestamp)::date;
  v_t uuid;
  v_pl uuid := gen_random_uuid();
  v_p  uuid := gen_random_uuid();   -- profe (aprueba las cuentas)
  v_kp uuid := gen_random_uuid();   -- cuenta de P
  v_kn uuid := gen_random_uuid();   -- cuenta de N
  v_jp uuid := gen_random_uuid();
  v_jn uuid := gen_random_uuid();
  v_res jsonb;
  v_res2 jsonb;
  n integer;
  txt text;
  f text;

  nombres text[] := array[
    '1. coleccion_completa = el catálogo entero (stickers y escenarios)',
    '2. mi_coleccion: P tiene todo; N, sólo lo inicial',
    '3. ruleta_estado: P disponible sin entrenamientos y con dePrueba; N sin claves nuevas',
    '4. girar_ruleta: P gira dos veces, premio de su gajo, sin guardar giro ni puntos; N, FALTAN_ENTRENAMIENTOS',
    '5. guardar_mi_escenario: P puede poner un sticker reservado; N no (NO_LO_TENES)',
    '6. Cerrado: authenticated no lee ni escribe cuenta_de_prueba ni ejecuta las internas; no se edita'
  ];
  estados  text[] := array_fill('no corrió'::text, array[6]);
  detalles text[] := array_fill(''::text, array[6]);
  falla_setup text := null;
begin
  begin
    /* ---------- setup, como service role ---------- */
    select temporada_id into v_t from plantel where club_id = v_club and categoria = 'U17M';
    if v_t is null then
      raise exception 'No encontré U17M en el club del piloto (de ahí saco la temporada).';
    end if;

    insert into plantel (id, club_id, temporada_id, categoria, categoria_codigo) values
      (v_pl, v_club, v_t, 'ZZTEST PRUEBA', 'U17M');

    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_user_meta_data)
    select u.id, '00000000-0000-0000-0000-000000000000'::uuid, 'authenticated', 'authenticated',
           'zztest-prueba-' || u.etiqueta || '@verificacion.invalid', now(), now(), now(),
           jsonb_build_object('nombre', 'ZZTEST Nombre ' || u.etiqueta)
    from (values (v_p, 'p'), (v_kp, 'kp'), (v_kn, 'kn')) as u(id, etiqueta);

    insert into miembro_club (user_id, club_id, es_entrenador, es_coordinador) values (v_p, v_club, true, false);
    insert into asignacion_plantel (miembro_club_user_id, miembro_club_club_id, plantel_id, origen) values (v_p, v_club, v_pl, 'manual');

    insert into jugador (id, club_id, nombre_clave, nombre_limpio) values
      (v_jp, v_club, 'ZZTEST PRUEBA P', 'ZZTEST, PRUEBA P'),
      (v_jn, v_club, 'ZZTEST PRUEBA N', 'ZZTEST, PRUEBA N');
    insert into pertenencia (club_id, jugador_id, plantel_id, temporada_id, desde) values
      (v_club, v_jp, v_pl, v_t, v_l - 70), (v_club, v_jn, v_pl, v_t, v_l - 70);
    insert into cuenta_jugador (user_id, club_id, jugador_id, aprobado_por) values
      (v_kp, v_club, v_jp, v_p), (v_kn, v_club, v_jn, v_p);

    insert into cuenta_de_prueba (jugador_id, club_id) values (v_jp, v_club);


    /* ---------- 1: el catálogo entero ---------- */
    txt := '';
    select count(*) into n from coleccion_completa() c where c.tipo = 'sticker';
    if n <> 38 then txt := txt || n || ' stickers (esperaba 38); '; end if;
    select count(*) into n from coleccion_completa() c where c.tipo = 'fondo';
    -- 0080 sumó 4 escenarios al catálogo (antes 4).
    if n <> 8 then txt := txt || n || ' fondos (esperaba 8); '; end if;
    if not exists (select 1 from coleccion_completa() c where c.tipo = 'sticker' and c.id = 'coloso') then txt := txt || 'falta coloso; '; end if;
    estados[1] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[1] := case when txt = '' then '38 stickers y 8 fondos.' else txt end;


    /* ---------- 2: mi_coleccion ---------- */
    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kp, 'role', 'authenticated')::text, true);
    v_res := mi_coleccion();
    perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
    v_res2 := mi_coleccion();
    perform set_config('role', v_rol_previo, true);
    if jsonb_array_length(v_res->'stickers') <> 38 then txt := txt || 'P tiene ' || jsonb_array_length(v_res->'stickers') || ' stickers; '; end if;
    if jsonb_array_length(v_res->'fondos') <> 8 then txt := txt || 'P tiene ' || jsonb_array_length(v_res->'fondos') || ' fondos; '; end if;
    if jsonb_array_length(v_res2->'stickers') <> 24 then txt := txt || 'N tiene ' || jsonb_array_length(v_res2->'stickers') || ' stickers; '; end if;
    if jsonb_array_length(v_res2->'fondos') <> 2 then txt := txt || 'N tiene ' || jsonb_array_length(v_res2->'fondos') || ' fondos; '; end if;
    estados[2] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[2] := case when txt = '' then 'P: 38 + 8. N: 24 + 2.' else txt end;


    /* ---------- 3: ruleta_estado ---------- */
    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kp, 'role', 'authenticated')::text, true);
    v_res := ruleta_estado();
    perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
    v_res2 := ruleta_estado();
    perform set_config('role', v_rol_previo, true);
    if (v_res->>'disponible')::boolean is distinct from true then txt := txt || 'P no está disponible; '; end if;
    if (v_res->>'dePrueba')::boolean is distinct from true then txt := txt || 'P sin dePrueba; '; end if;
    if v_res->'resultado' <> 'null'::jsonb then txt := txt || 'P trae resultado; '; end if;
    if (v_res->>'entrenamientos')::integer is distinct from 0 then txt := txt || 'P tiene entrenamientos; '; end if;
    if (v_res2->>'disponible')::boolean is distinct from false then txt := txt || 'N aparece disponible; '; end if;
    if (select array_agg(k order by k) from jsonb_object_keys(v_res2) k)
       <> array['disponible', 'entrenamientos', 'lunes', 'meta', 'resultado'] then txt := txt || 'N trae otras claves: ' || v_res2::text || '; '; end if;
    estados[3] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[3] := case when txt = '' then v_res::text else txt end;


    /* ---------- 4: girar_ruleta ---------- */
    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kp, 'role', 'authenticated')::text, true);
    v_res := girar_ruleta();
    v_res2 := girar_ruleta();
    perform set_config('role', v_rol_previo, true);
    if v_res is null or v_res2 is null then txt := txt || 'P recibió null; '; end if;
    if not exists (select 1 from ruleta_gajos() g
                   where g.gajo = (v_res->>'gajo')::integer
                     and g.premio_tipo = v_res->'premio'->>'tipo'
                     and g.premio_id is not distinct from v_res->'premio'->>'id') then
      txt := txt || 'el premio no es el de su gajo: ' || coalesce(v_res::text, 'null') || '; ';
    end if;
    if (v_res2->>'yaGirada')::boolean is distinct from false then txt := txt || 'el segundo giro dice yaGirada; '; end if;
    if exists (select 1 from giro_semanal where jugador_id = v_jp) then txt := txt || 'quedó un giro de P; '; end if;
    if exists (select 1 from movimiento_puntos where jugador_id = v_jp) then txt := txt || 'quedaron puntos de P; '; end if;
    begin
      perform set_config('role', 'authenticated', true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
      v_res := girar_ruleta();
      perform set_config('role', v_rol_previo, true);
      txt := txt || 'N giró sin entrenamientos; ';
    exception when others then
      perform set_config('role', v_rol_previo, true);
      if sqlerrm <> 'FALTAN_ENTRENAMIENTOS' then txt := txt || 'N dio ' || sqlerrm || '; '; end if;
    end;
    estados[4] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[4] := case when txt = '' then 'Dos giros de P, nada guardado; N frenado.' else txt end;


    /* ---------- 5: guardar_mi_escenario ---------- */
    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kp, 'role', 'authenticated')::text, true);
    v_res := guardar_mi_escenario('vestuario', 'cero-uno',
      '[{"instanceId": "p-1", "stickerId": "coloso", "xPct": 10, "yPct": 10, "rotation": 0, "scale": 1, "zIndex": 1}]'::jsonb);
    perform set_config('role', v_rol_previo, true);
    if v_res->'escenario'->>'fondo' is distinct from 'vestuario' or v_res->'escenario'->>'carta' is distinct from 'cero-uno' then
      txt := txt || 'P no guardó: ' || coalesce(v_res::text, 'null') || '; ';
    end if;
    begin
      perform set_config('role', 'authenticated', true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
      v_res := guardar_mi_escenario(null, 'cero-uno', '[]'::jsonb);
      perform set_config('role', v_rol_previo, true);
      txt := txt || 'N puso un reservado; ';
    exception when others then
      perform set_config('role', v_rol_previo, true);
      if sqlerrm <> 'NO_LO_TENES' then txt := txt || 'N dio ' || sqlerrm || '; '; end if;
    end;
    estados[5] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[5] := case when txt = '' then 'P guardó vestuario + cero-uno + coloso; N, NO_LO_TENES.' else txt end;


    /* ---------- 6: cerrado ---------- */
    txt := '';
    if has_table_privilege('authenticated', 'public.cuenta_de_prueba', 'select')
       or has_table_privilege('authenticated', 'public.cuenta_de_prueba', 'insert')
       or has_table_privilege('authenticated', 'public.cuenta_de_prueba', 'delete')
       or has_table_privilege('anon', 'public.cuenta_de_prueba', 'select') then
      txt := txt || 'cuenta_de_prueba tiene grants; ';
    end if;
    foreach f in array array['es_cuenta_de_prueba(uuid)', 'coleccion_completa()', 'sellar_cuenta_de_prueba()'] loop
      if has_function_privilege('authenticated', 'public.' || f, 'execute') or has_function_privilege('anon', 'public.' || f, 'execute') then
        txt := txt || f || ' se puede ejecutar; ';
      end if;
    end loop;
    begin
      update cuenta_de_prueba set club_id = club_id where jugador_id = v_jp;
      txt := txt || 'dejó editar; ';
    exception when others then
      if sqlerrm <> 'CUENTA_DE_PRUEBA_INMUTABLE' then txt := txt || 'editar dio ' || sqlerrm || '; '; end if;
    end;
    estados[6] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[6] := case when txt = '' then 'Sin grants, internas cerradas, CUENTA_DE_PRUEBA_INMUTABLE.' else txt end;

    raise exception using errcode = 'ZY001', message = 'fin';
  exception
    when sqlstate 'ZY001' then
      null;  -- salida normal: todo lo escrito arriba quedó deshecho
    when others then
      falla_setup := sqlerrm;
  end;

  perform set_config('role', v_rol_previo, true);

  if falla_setup is not null then
    insert into verificacion_cuenta_de_prueba values
      (0, 'SETUP', 'ERROR', falla_setup || '  (los casos que no llegaron a correr dicen "no corrió")');
  end if;
  for i in 1..6 loop
    insert into verificacion_cuenta_de_prueba values (i, nombres[i], estados[i], detalles[i]);
  end loop;
end $$;

select n as "#", caso, estado, detalle
from verificacion_cuenta_de_prueba
order by n;
