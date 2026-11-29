-- Verificación de 0071 (reconocimientos del profe y misiones del jugador).
-- Spec: docs/superpowers/specs/2026-11-29-vitrina-fase-1-design.md §0071.
--
-- CÓMO SE CORRE: pegado entero en el SQL Editor de Supabase, como service
-- role, DESPUÉS de aplicar 0071 (y 0055, de la que depende).
-- En la base local: docker exec -i <contenedor supabase_db_...> psql -U postgres < tests/verificarReconocimientos.sql
--
-- LOS RESULTADOS SALEN COMO TABLA, una fila por caso: OK, FALLA o "no corrió".
--
-- NO DEJA NADA. Crea usuarios, planteles y fichas sintéticos (ZZTEST, dominio
-- .invalid) dentro de un sub-bloque que al final se deshace a propósito con un
-- SQLSTATE reservado. Ningún dato real de ningún menor entra ni sale de acá.
--
-- La impersonación (role = authenticated + request.jwt.claims) es exactamente
-- como PostgREST evalúa RLS para una sesión real.

drop table if exists verificacion_reconocimientos;
create temporary table verificacion_reconocimientos (
  n integer primary key, caso text, estado text, detalle text
);

do $$
declare
  v_club uuid := '20000000-0000-0000-0000-000000000001';   -- club del piloto (como verificarRepasos)
  v_rol_previo text := current_setting('role');
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_t uuid;

  v_p1 uuid := gen_random_uuid();   -- plantel de A y B
  v_p2 uuid := gen_random_uuid();   -- plantel de A (A está en dos)
  v_p3 uuid := gen_random_uuid();   -- plantel de C, de otro profe

  v_p  uuid := gen_random_uuid();   -- profe de P1 y P2
  v_o  uuid := gen_random_uuid();   -- otro profe del club, con P3
  v_c  uuid := gen_random_uuid();   -- coordinador puro
  v_f  uuid := gen_random_uuid();   -- cuenta de familia de A
  v_s  uuid := gen_random_uuid();   -- cuenta sin ningún vínculo
  v_k1 uuid := gen_random_uuid();   -- cuentas de jugador: A, B
  v_k2 uuid := gen_random_uuid();

  v_j1 uuid := gen_random_uuid();   -- A (en P1 y P2)
  v_j2 uuid := gen_random_uuid();   -- B (en P1)
  v_j3 uuid := gen_random_uuid();   -- C (en P3)

  v_previa uuid := gen_random_uuid();
  v_previa_vieja uuid := gen_random_uuid();

  v_res jsonb;
  v_u uuid;
  n integer;
  txt text;

  nombres text[] := array[
    '1. El profe guarda el día: recorta el mensaje, vacío es null, origen profe por defecto y autoría del servidor',
    '2. Guardar otra vez reemplaza el día del plantel; [] lo vacía; otros días y planteles no se tocan',
    '3. Errores con código: sin permiso, fecha futura, chico de otro plantel, filas que no son lista; tipo y largo los frena la base',
    '4. El mismo tipo el mismo día desde otro plantel del chico no se duplica',
    '5. Leen el cuerpo técnico del plantel; otro profe, coordinador, jugador y familia, 0 filas; anon, nada',
    '6. Nadie escribe directo lo que no puede, y nadie edita una fila',
    '7. mis_reconocimientos: lo suyo, 12 meses, sólo fecha, tipo y mensaje',
    '8. mis_misiones: sólo las evaluadas, 12 meses, sin comentario ni autor',
    '9. Profe, coordinador, familia y cuenta sin vínculo reciben null',
    '10. Con la cuenta cerrada lee null, y los reconocimientos quedan'
  ];
  estados  text[] := array_fill('no corrió'::text, array[10]);
  detalles text[] := array_fill(''::text, array[10]);
  falla_setup text := null;
begin

  begin

    /* ---------- setup, como service role ---------- */

    select temporada_id into v_t from plantel where club_id = v_club and categoria = 'U17M';
    if v_t is null then
      raise exception 'No encontré U17M en el club del piloto (de ahí saco la temporada).';
    end if;

    insert into plantel (id, club_id, temporada_id, categoria, categoria_codigo) values
      (v_p1, v_club, v_t, 'ZZTEST RECONOCIMIENTOS 1', 'U17M'),
      (v_p2, v_club, v_t, 'ZZTEST RECONOCIMIENTOS 2', 'U17M'),
      (v_p3, v_club, v_t, 'ZZTEST RECONOCIMIENTOS 3', 'U17M');

    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at,
                            raw_user_meta_data)
    select u.id, '00000000-0000-0000-0000-000000000000'::uuid, 'authenticated', 'authenticated',
           'zztest-rec-' || u.etiqueta || '@verificacion.invalid', now(), now(), now(),
           jsonb_build_object('nombre', 'ZZTEST Nombre ' || u.etiqueta)
    from (values (v_p,'p'), (v_o,'o'), (v_c,'c'), (v_f,'f'), (v_s,'s'),
                 (v_k1,'k1'), (v_k2,'k2')) as u(id, etiqueta);

    insert into miembro_club (user_id, club_id, es_entrenador, es_coordinador) values
      (v_p, v_club, true, false), (v_o, v_club, true, false), (v_c, v_club, false, true);
    insert into asignacion_plantel (miembro_club_user_id, miembro_club_club_id, plantel_id, origen) values
      (v_p, v_club, v_p1, 'manual'), (v_p, v_club, v_p2, 'manual'), (v_o, v_club, v_p3, 'manual');

    insert into jugador (id, club_id, nombre_clave, nombre_limpio) values
      (v_j1, v_club, 'ZZTEST RECONOCIMIENTOS UNO',  'ZZTEST, RECONOCIMIENTOS UNO'),
      (v_j2, v_club, 'ZZTEST RECONOCIMIENTOS DOS',  'ZZTEST, RECONOCIMIENTOS DOS'),
      (v_j3, v_club, 'ZZTEST RECONOCIMIENTOS TRES', 'ZZTEST, RECONOCIMIENTOS TRES');

    insert into pertenencia (club_id, jugador_id, plantel_id, temporada_id, desde) values
      (v_club, v_j1, v_p1, v_t, '2026-03-01'),
      (v_club, v_j2, v_p1, v_t, '2026-03-01'),
      (v_club, v_j1, v_p2, v_t, '2026-03-01'),
      (v_club, v_j3, v_p3, v_t, '2026-03-01');

    insert into cuenta_jugador (user_id, club_id, jugador_id, aprobado_por) values
      (v_k1, v_club, v_j1, v_p), (v_k2, v_club, v_j2, v_p);
    insert into vinculo_familia (user_id, club_id, jugador_id) values (v_f, v_club, v_j1);


    /* ---------- 1: el profe guarda el día ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    n := guardar_reconocimientos(v_p1, v_hoy, jsonb_build_array(
      jsonb_build_object('jugadorId', v_j1, 'tipo', 'defensa', 'mensaje', '  Cerraste bien el lado débil  '),
      jsonb_build_object('jugadorId', v_j1, 'tipo', 'esfuerzo', 'mensaje', '   '),
      jsonb_build_object('jugadorId', v_j2, 'tipo', 'companerismo', 'origen', 'ia')));
    if n <> 3 then txt := txt || 'devolvió ' || n || ' (esperaba 3); '; end if;
    perform set_config('role', v_rol_previo, true);
    if not exists (select 1 from reconocimiento_entrenamiento
                   where jugador_id = v_j1 and tipo = 'defensa' and mensaje = 'Cerraste bien el lado débil') then
      txt := txt || 'el mensaje no quedó recortado; ';
    end if;
    if not exists (select 1 from reconocimiento_entrenamiento
                   where jugador_id = v_j1 and tipo = 'esfuerzo' and mensaje is null) then
      txt := txt || 'un mensaje en blanco no quedó null; ';
    end if;
    select count(*) into n from reconocimiento_entrenamiento
      where plantel_id = v_p1 and fecha = v_hoy and creado_por = v_p and club_id = v_club;
    if n <> 3 then txt := txt || 'sólo ' || n || ' filas con el profe como autor; '; end if;
    select count(*) into n from reconocimiento_entrenamiento
      where plantel_id = v_p1 and ((tipo = 'companerismo' and origen = 'ia') or (tipo <> 'companerismo' and origen = 'profe'));
    if n <> 3 then txt := txt || 'el origen no quedó como vino (ia) o como profe por defecto; '; end if;
    estados[1] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[1] := case when txt = '' then 'Tres filas: mensaje recortado, en blanco es null, origen ia cuando viene y profe si no; autor el profe.' else txt end;


    /* ---------- 2: reemplazar el día ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    -- Ayer en P1 y hoy en P2: no tienen que tocarse al reemplazar hoy en P1.
    perform guardar_reconocimientos(v_p1, v_hoy - 1, jsonb_build_array(
      jsonb_build_object('jugadorId', v_j2, 'tipo', 'mejora')));
    perform guardar_reconocimientos(v_p2, v_hoy, jsonb_build_array(
      jsonb_build_object('jugadorId', v_j1, 'tipo', 'liderazgo')));
    n := guardar_reconocimientos(v_p1, v_hoy, jsonb_build_array(
      jsonb_build_object('jugadorId', v_j2, 'tipo', 'concentracion')));
    if n <> 1 then txt := txt || 'el reemplazo devolvió ' || n || ' (esperaba 1); '; end if;
    perform set_config('role', v_rol_previo, true);
    select count(*) into n from reconocimiento_entrenamiento where plantel_id = v_p1 and fecha = v_hoy;
    if n <> 1 then txt := txt || 'hoy en P1 quedaron ' || n || ' (esperaba 1: el reemplazo); '; end if;
    if not exists (select 1 from reconocimiento_entrenamiento where plantel_id = v_p1 and fecha = v_hoy - 1) then
      txt := txt || 'el reemplazo de hoy borró el de ayer; ';
    end if;
    if not exists (select 1 from reconocimiento_entrenamiento where plantel_id = v_p2 and fecha = v_hoy) then
      txt := txt || 'el reemplazo de P1 borró el de P2; ';
    end if;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    n := guardar_reconocimientos(v_p1, v_hoy, '[]'::jsonb);
    if n <> 0 then txt := txt || '[] devolvió ' || n || '; '; end if;
    perform set_config('role', v_rol_previo, true);
    select count(*) into n from reconocimiento_entrenamiento where plantel_id = v_p1 and fecha = v_hoy;
    if n <> 0 then txt := txt || '[] dejó ' || n || ' filas hoy en P1; '; end if;
    -- Se vuelve a dejar el día de hoy para los casos que siguen.
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    perform guardar_reconocimientos(v_p1, v_hoy, jsonb_build_array(
      jsonb_build_object('jugadorId', v_j1, 'tipo', 'defensa', 'mensaje', 'Gran defensa'),
      jsonb_build_object('jugadorId', v_j2, 'tipo', 'esfuerzo')));
    perform set_config('role', v_rol_previo, true);
    estados[2] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[2] := case when txt = '' then 'El segundo guardado deja sólo lo nuevo; [] vacía el día; ayer en P1 y hoy en P2 quedan.' else txt end;


    /* ---------- 3: errores con código ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    begin
      perform guardar_reconocimientos(v_p1, v_hoy + 1, '[]'::jsonb);
      txt := txt || 'una fecha futura no dio error; ';
    exception when others then
      if sqlerrm <> 'FECHA_FUTURA' then txt := txt || 'fecha futura dio ' || sqlerrm || '; '; end if;
    end;
    begin
      perform guardar_reconocimientos(v_p1, null, '[]'::jsonb);
      txt := txt || 'sin fecha no dio error; ';
    exception when others then
      if sqlerrm <> 'FECHA_INVALIDA' then txt := txt || 'sin fecha dio ' || sqlerrm || '; '; end if;
    end;
    begin
      perform guardar_reconocimientos(v_p1, v_hoy, jsonb_build_array(
        jsonb_build_object('jugadorId', v_j1, 'tipo', 'mejora'),
        jsonb_build_object('jugadorId', v_j3, 'tipo', 'mejora')));
      txt := txt || 'un chico de otro plantel no dio error; ';
    exception when others then
      if sqlerrm <> 'JUGADOR_FUERA_DEL_PLANTEL' then txt := txt || 'chico ajeno dio ' || sqlerrm || '; '; end if;
    end;
    begin
      perform guardar_reconocimientos(v_p1, v_hoy, '{"jugadorId": "x"}'::jsonb);
      txt := txt || 'filas que no son lista no dieron error; ';
    exception when others then
      if sqlerrm <> 'FILAS_INVALIDAS' then txt := txt || 'filas no lista dio ' || sqlerrm || '; '; end if;
    end;
    begin
      perform guardar_reconocimientos(v_p1, v_hoy, jsonb_build_array(
        jsonb_build_object('jugadorId', v_j1, 'tipo', 'goleador')));
      txt := txt || 'un tipo fuera de la lista entró; ';
    exception when check_violation then null; end;
    begin
      perform guardar_reconocimientos(v_p1, v_hoy, jsonb_build_array(
        jsonb_build_object('jugadorId', v_j1, 'tipo', 'mejora', 'mensaje', repeat('a', 141))));
      txt := txt || 'un mensaje de 141 entró; ';
    exception when check_violation then null; end;
    begin
      perform guardar_reconocimientos(v_p1, v_hoy, jsonb_build_array(
        jsonb_build_object('jugadorId', v_j1, 'tipo', 'mejora', 'origen', 'modelo')));
      txt := txt || 'un origen fuera de la lista entró; ';
    exception when check_violation then null; end;
    foreach v_u in array array[v_o, v_c, v_k1] loop
      perform set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
      begin
        perform guardar_reconocimientos(v_p1, v_hoy, '[]'::jsonb);
        txt := txt || 'guardó en P1 alguien sin el plantel (' || v_u || '); ';
      exception when others then
        if sqlerrm <> 'SIN_PERMISO' then txt := txt || 'sin el plantel dio ' || sqlerrm || '; '; end if;
      end;
    end loop;
    perform set_config('role', v_rol_previo, true);
    select count(*) into n from reconocimiento_entrenamiento where plantel_id = v_p1 and fecha = v_hoy;
    if n <> 2 then txt := txt || 'después de los errores hoy en P1 hay ' || n || ' filas (esperaba las 2 de antes); '; end if;
    estados[3] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[3] := case when txt = '' then 'FECHA_FUTURA, FECHA_INVALIDA, JUGADOR_FUERA_DEL_PLANTEL, FILAS_INVALIDAS y SIN_PERMISO (otro profe, coordinador, jugador); tipo, origen y 141 caracteres por check; el día quedó como estaba.' else txt end;


    /* ---------- 4: mismo tipo desde otro plantel ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    -- A ya tiene «defensa» hoy por P1: desde P2 no se duplica, «liderazgo» sí queda.
    n := guardar_reconocimientos(v_p2, v_hoy, jsonb_build_array(
      jsonb_build_object('jugadorId', v_j1, 'tipo', 'defensa', 'mensaje', 'Otra vez'),
      jsonb_build_object('jugadorId', v_j1, 'tipo', 'liderazgo')));
    if n <> 1 then txt := txt || 'devolvió ' || n || ' (esperaba 1: la defensa ya estaba por P1); '; end if;
    perform set_config('role', v_rol_previo, true);
    select count(*) into n from reconocimiento_entrenamiento where jugador_id = v_j1 and fecha = v_hoy and tipo = 'defensa';
    if n <> 1 then txt := txt || 'A tiene ' || n || ' «defensa» hoy; '; end if;
    if not exists (select 1 from reconocimiento_entrenamiento
                   where jugador_id = v_j1 and fecha = v_hoy and tipo = 'defensa' and plantel_id = v_p1 and mensaje = 'Gran defensa') then
      txt := txt || 'no quedó la de P1, la que entró primero; ';
    end if;
    estados[4] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[4] := case when txt = '' then 'Queda la de P1; desde P2 entra sólo lo que no estaba y lo cuenta bien.' else txt end;


    /* ---------- 5: quién lee la tabla ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    select count(*) into n from reconocimiento_entrenamiento where jugador_id in (v_j1, v_j2);
    if n <> 4 then txt := txt || 'el profe lee ' || n || ' filas (esperaba 4: hoy y ayer en P1, hoy en P2); '; end if;
    foreach v_u in array array[v_o, v_c, v_k1, v_f, v_s] loop
      perform set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
      select count(*) into n from reconocimiento_entrenamiento;
      if n <> 0 then txt := txt || v_u || ' lee ' || n || ' filas; '; end if;
    end loop;
    perform set_config('role', 'anon', true);
    perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
    begin
      perform 1 from reconocimiento_entrenamiento;
      txt := txt || 'anon pudo leer la tabla; ';
    exception when insufficient_privilege then null; end;
    begin
      perform mis_reconocimientos();
      txt := txt || 'anon pudo ejecutar mis_reconocimientos; ';
    exception when insufficient_privilege then null; end;
    begin
      perform guardar_reconocimientos(v_p1, v_hoy, '[]'::jsonb);
      txt := txt || 'anon pudo ejecutar guardar_reconocimientos; ';
    exception when insufficient_privilege then null; end;
    perform set_config('role', v_rol_previo, true);
    estados[5] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[5] := case when txt = '' then 'El profe ve sus 4; otro profe, coordinador puro, jugador, familia y cuenta sin vínculo, 0; anon: permiso denegado.' else txt end;


    /* ---------- 6: escrituras directas ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    foreach v_u in array array[v_c, v_k1, v_o] loop
      perform set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
      begin
        insert into reconocimiento_entrenamiento (club_id, plantel_id, jugador_id, fecha, tipo)
          values (v_club, v_p1, v_j1, v_hoy - 2, 'mejora');
        txt := txt || v_u || ' insertó directo en P1; ';
      exception when insufficient_privilege then null; end;
      delete from reconocimiento_entrenamiento where plantel_id = v_p1;
    end loop;
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    begin
      insert into reconocimiento_entrenamiento (club_id, plantel_id, jugador_id, fecha, tipo)
        values (v_club, v_p1, v_j3, v_hoy - 2, 'mejora');
      txt := txt || 'el profe insertó directo a un chico de otro plantel; ';
    exception when insufficient_privilege then null; end;
    begin
      insert into reconocimiento_entrenamiento (club_id, plantel_id, jugador_id, fecha, tipo, creado_por)
        values (v_club, v_p1, v_j1, v_hoy - 2, 'mejora', v_o);
      txt := txt || 'el profe pudo mandar creado_por; ';
    exception when insufficient_privilege then null; end;
    begin
      update reconocimiento_entrenamiento set mensaje = 'cambiado' where plantel_id = v_p1;
      txt := txt || 'el profe pudo editar una fila; ';
    exception when insufficient_privilege then null; end;
    perform set_config('role', v_rol_previo, true);
    select count(*) into n from reconocimiento_entrenamiento where plantel_id = v_p1;
    if n <> 3 then txt := txt || 'P1 quedó con ' || n || ' filas (esperaba 3: nadie sin el plantel borró); '; end if;
    begin
      update reconocimiento_entrenamiento set mensaje = 'cambiado' where plantel_id = v_p1;
      txt := txt || 'el service role editó una fila; ';
    exception when others then
      if sqlerrm <> 'RECONOCIMIENTO_INMUTABLE' then txt := txt || 'editar como service role dio ' || sqlerrm || '; '; end if;
    end;
    estados[6] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[6] := case when txt = '' then 'Coordinador, jugador y otro profe no insertan ni borran; el profe no mete un chico ajeno ni autoría; nadie edita (RECONOCIMIENTO_INMUTABLE).' else txt end;


    /* ---------- 7: mis_reconocimientos ---------- */

    txt := '';
    -- Uno de hace 13 meses: no tiene que salir.
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    perform guardar_reconocimientos(v_p1, v_hoy - 400, jsonb_build_array(
      jsonb_build_object('jugadorId', v_j1, 'tipo', 'mejora')));
    perform set_config('request.jwt.claims', json_build_object('sub', v_k1, 'role', 'authenticated')::text, true);
    v_res := mis_reconocimientos();
    if jsonb_typeof(v_res) is distinct from 'array' or jsonb_array_length(v_res) <> 2 then
      txt := txt || 'A recibió ' || coalesce(v_res::text, 'null') || ' (esperaba 2: defensa de P1 y liderazgo de P2, de hoy); ';
    else
      if exists (select 1 from jsonb_array_elements(v_res) x
                 where (select array_agg(k order by k) from jsonb_object_keys(x) k) <> array['fecha', 'mensaje', 'tipo']) then
        txt := txt || 'sale algo más que fecha, tipo y mensaje; ';
      end if;
      if not exists (select 1 from jsonb_array_elements(v_res) x
                     where x->>'tipo' = 'defensa' and x->>'mensaje' = 'Gran defensa' and (x->>'fecha')::date = v_hoy) then
        txt := txt || 'no está la defensa de hoy con su mensaje; ';
      end if;
    end if;
    if v_res::text ~* (v_p::text || '|' || v_p1::text || '|creado|origen') then txt := txt || 'sale el autor, el plantel o el origen; '; end if;
    perform set_config('request.jwt.claims', json_build_object('sub', v_k2, 'role', 'authenticated')::text, true);
    v_res := mis_reconocimientos();
    if jsonb_array_length(v_res) <> 2 or exists (select 1 from jsonb_array_elements(v_res) x where x->>'tipo' in ('defensa', 'liderazgo')) then
      txt := txt || 'B recibió ' || coalesce(v_res::text, 'null') || ' (esperaba sus 2: esfuerzo hoy y mejora ayer); ';
    end if;
    perform set_config('role', v_rol_previo, true);
    estados[7] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[7] := case when txt = '' then 'A ve sus 2 de hoy (de los dos planteles), no el de hace 13 meses; B, los suyos; sólo fecha, tipo y mensaje.' else txt end;


    /* ---------- 8: mis_misiones ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    insert into previa_partido (id, club_id, plantel_id, fecha, rival) values
      (v_previa, v_club, v_p1, v_hoy - 3, 'ZZTEST Rival'),
      (v_previa_vieja, v_club, v_p1, v_hoy - 400, null);
    insert into mision_jugador (club_id, previa_id, jugador_id, orden, metrica, valor, texto) values
      (v_club, v_previa, v_j1, 1, 'reb_def', 5, null),
      (v_club, v_previa, v_j1, 2, null, null, 'ZZTEST defender al base'),
      (v_club, v_previa, v_j2, 1, 'ast', 3, null),
      (v_club, v_previa_vieja, v_j1, 1, 'rec', 2, null);
    update mision_jugador set estado = 'logrado', comentario = 'ZZTEST comentario privado'
      where previa_id = v_previa and jugador_id = v_j1 and orden = 1;
    update mision_jugador set estado = 'logrado' where previa_id = v_previa and jugador_id = v_j2;
    update mision_jugador set estado = 'logrado' where previa_id = v_previa_vieja;
    -- La de texto de A queda sin evaluar a propósito: no tiene que salir.
    perform set_config('request.jwt.claims', json_build_object('sub', v_k1, 'role', 'authenticated')::text, true);
    v_res := mis_misiones();
    if jsonb_typeof(v_res) is distinct from 'array' or jsonb_array_length(v_res) <> 1 then
      txt := txt || 'A recibió ' || coalesce(v_res::text, 'null') || ' (esperaba 1: la evaluada de hace 3 días); ';
    elsif v_res->0 is distinct from jsonb_build_object('fecha', v_hoy - 3, 'estado', 'logrado',
                                                        'metrica', 'reb_def', 'valor', 5, 'texto', null) then
      txt := txt || 'la misión de A salió como ' || (v_res->0)::text || '; ';
    end if;
    if v_res::text ~* ('comentario|' || v_p::text) then txt := txt || 'sale el comentario o el autor; '; end if;
    -- Evaluar la de texto: ahora sale, con texto y sin métrica.
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    update mision_jugador set estado = 'en_proceso' where previa_id = v_previa and jugador_id = v_j1 and orden = 2;
    perform set_config('request.jwt.claims', json_build_object('sub', v_k1, 'role', 'authenticated')::text, true);
    v_res := mis_misiones();
    if jsonb_array_length(v_res) <> 2
       or not exists (select 1 from jsonb_array_elements(v_res) x
                      where x->>'estado' = 'en_proceso' and x->>'texto' = 'ZZTEST defender al base'
                        and x->'metrica' = 'null'::jsonb and x->'valor' = 'null'::jsonb) then
      txt := txt || 'después de evaluar la de texto A recibió ' || coalesce(v_res::text, 'null') || '; ';
    end if;
    perform set_config('request.jwt.claims', json_build_object('sub', v_k2, 'role', 'authenticated')::text, true);
    v_res := mis_misiones();
    if jsonb_array_length(v_res) <> 1 or v_res->0->>'metrica' <> 'ast' then
      txt := txt || 'B recibió ' || coalesce(v_res::text, 'null') || ' (esperaba su asistencia); ';
    end if;
    perform set_config('role', v_rol_previo, true);
    estados[8] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[8] := case when txt = '' then 'Sólo las evaluadas de 12 meses, con fecha de la previa y número o texto; sin comentario ni autor; B ve sólo la suya.' else txt end;


    /* ---------- 9: null a quien no es jugador ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    foreach v_u in array array[v_p, v_c, v_f, v_s] loop
      perform set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
      if mis_reconocimientos() is not null then txt := txt || 'mis_reconocimientos no dio null (' || v_u || '); '; end if;
      if mis_misiones() is not null then txt := txt || 'mis_misiones no dio null (' || v_u || '); '; end if;
    end loop;
    perform set_config('role', v_rol_previo, true);
    estados[9] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[9] := case when txt = '' then 'Profe, coordinador, familia y cuenta sin vínculo: null en las dos.' else txt end;


    /* ---------- 10: cerrar la cuenta ---------- */

    txt := '';
    select count(*) into n from reconocimiento_entrenamiento where jugador_id = v_j1;
    update cuenta_jugador set hasta = now(), revocado_por = v_p where jugador_id = v_j1 and hasta is null;
    if (select count(*) from reconocimiento_entrenamiento where jugador_id = v_j1) <> n then
      txt := txt || 'cerrar la cuenta borró reconocimientos (son del profe, como la asistencia); ';
    end if;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_k1, 'role', 'authenticated')::text, true);
    if mis_reconocimientos() is not null then txt := txt || 'con la cuenta cerrada mis_reconocimientos no dio null; '; end if;
    if mis_misiones() is not null then txt := txt || 'con la cuenta cerrada mis_misiones no dio null; '; end if;
    perform set_config('role', v_rol_previo, true);
    estados[10] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[10] := case when txt = '' then 'Con la cuenta cerrada las dos dan null; los reconocimientos quedan para el profe.' else txt end;

    raise exception using errcode = 'ZY001', message = 'fin';

  exception
    when sqlstate 'ZY001' then
      null;  -- salida normal: todo lo escrito arriba quedó deshecho
    when others then
      falla_setup := sqlerrm;
  end;

  perform set_config('role', v_rol_previo, true);

  if falla_setup is not null then
    insert into verificacion_reconocimientos values
      (0, 'SETUP', 'ERROR', falla_setup || '  (los casos que no llegaron a correr dicen "no corrió")');
  end if;

  for i in 1..10 loop
    insert into verificacion_reconocimientos values (i, nombres[i], estados[i], detalles[i]);
  end loop;
end $$;

select n as "#", caso, estado, detalle
from verificacion_reconocimientos
order by n;
