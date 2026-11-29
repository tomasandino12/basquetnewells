-- Verificación de 0070 (repaso de jugadas, con pregunta opcional). Spec:
-- docs/superpowers/specs/2026-11-29-vitrina-fase-1-design.md §0070.
--
-- CÓMO SE CORRE: pegado entero en el SQL Editor de Supabase, como service
-- role, DESPUÉS de aplicar 0070 (y 0035 y 0068, de las que depende).
-- En la base local: docker exec -i <contenedor supabase_db_...> psql -U postgres < tests/verificarRepasos.sql
--
-- LOS RESULTADOS SALEN COMO TABLA, una fila por caso: OK, FALLA o "no corrió".
--
-- NO DEJA NADA. Crea usuarios, planteles, fichas y jugadas sintéticos (ZZTEST,
-- dominio .invalid) dentro de un sub-bloque que al final se deshace a propósito
-- con un SQLSTATE reservado. Ningún dato real de ningún menor entra ni sale de
-- acá. Los planteles son propios, así que los conteos no dependen de las
-- cuentas reales.
--
-- La impersonación (role = authenticated + request.jwt.claims) es exactamente
-- como PostgREST evalúa RLS para una sesión real.

drop table if exists verificacion_repasos;
create temporary table verificacion_repasos (
  n integer primary key, caso text, estado text, detalle text
);

do $$
declare
  v_club uuid := '20000000-0000-0000-0000-000000000001';   -- club del piloto (como verificarConstancia)
  v_rol_previo text := current_setting('role');
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_vacia jsonb := '{"cancha": "media", "fichas": [], "pelota": null, "pasos": []}';
  v_t uuid;

  v_p1 uuid := gen_random_uuid();   -- plantel de A, B y C (3 cuentas)
  v_p2 uuid := gen_random_uuid();   -- plantel de A solo (1 cuenta)

  v_p  uuid := gen_random_uuid();   -- profe de P1 y P2, autor de las jugadas
  v_o  uuid := gen_random_uuid();   -- otro profe del club, sin esos planteles
  v_c  uuid := gen_random_uuid();   -- coordinador puro
  v_f  uuid := gen_random_uuid();   -- cuenta de familia de A
  v_s  uuid := gen_random_uuid();   -- cuenta sin ningún vínculo
  v_k1 uuid := gen_random_uuid();   -- cuentas de jugador: A, B, C
  v_k2 uuid := gen_random_uuid();
  v_k3 uuid := gen_random_uuid();

  v_j1 uuid := gen_random_uuid();   -- A (en P1 y P2)
  v_j2 uuid := gen_random_uuid();   -- B
  v_j3 uuid := gen_random_uuid();   -- C

  v_sin uuid;   -- jugada sin pregunta, asignada a P1
  v_con uuid;   -- jugada con pregunta (correcta = 1), asignada a P1 y P2
  v_suelta uuid;  -- jugada del mismo autor, sin asignar a nadie

  v_res jsonb;
  v_u uuid;
  n integer;
  txt text;

  nombres text[] := array[
    '1. Sin pregunta: marca una vez por día, acerto null y la fecha la pone el servidor',
    '2. Con pregunta: un intento por día, acierte o no, y sin respuesta no gasta el intento',
    '3. El jugador lee las preguntas de sus jugadas sin la correcta, y no marca una jugada ajena',
    '4. Nadie lee ni escribe practica_jugador directo; el jugador no ve pregunta_jugada',
    '5. Sólo el autor de la jugada pone, cambia o saca la pregunta; los checks de la pregunta',
    '6. mis_repasos: lo suyo, 12 semanas y sin mezclarse con mis_practicas',
    '7. Profe, coordinador, familia y cuenta sin vínculo reciben null (y no marcan)',
    '8. El profe ve conteos por jugada, sin ids, y null con menos de 3 cuentas',
    '9. Si se borra la jugada, el día repasado queda con jugada_id null',
    '10. Con la cuenta cerrada se borran los repasos'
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
      (v_p1, v_club, v_t, 'ZZTEST REPASOS 1', 'U17M'),
      (v_p2, v_club, v_t, 'ZZTEST REPASOS 2', 'U17M');

    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at,
                            raw_user_meta_data)
    select u.id, '00000000-0000-0000-0000-000000000000'::uuid, 'authenticated', 'authenticated',
           'zztest-' || u.etiqueta || '@verificacion.invalid', now(), now(), now(),
           jsonb_build_object('nombre', 'ZZTEST Nombre ' || u.etiqueta)
    from (values (v_p,'p'), (v_o,'o'), (v_c,'c'), (v_f,'f'), (v_s,'s'),
                 (v_k1,'k1'), (v_k2,'k2'), (v_k3,'k3')) as u(id, etiqueta);

    insert into miembro_club (user_id, club_id, es_entrenador, es_coordinador) values
      (v_p, v_club, true, false), (v_o, v_club, true, false), (v_c, v_club, false, true);
    insert into asignacion_plantel (miembro_club_user_id, miembro_club_club_id, plantel_id, origen) values
      (v_p, v_club, v_p1, 'manual'), (v_p, v_club, v_p2, 'manual');

    insert into jugador (id, club_id, nombre_clave, nombre_limpio) values
      (v_j1, v_club, 'ZZTEST REPASOS UNO',  'ZZTEST, REPASOS UNO'),
      (v_j2, v_club, 'ZZTEST REPASOS DOS',  'ZZTEST, REPASOS DOS'),
      (v_j3, v_club, 'ZZTEST REPASOS TRES', 'ZZTEST, REPASOS TRES');

    insert into pertenencia (club_id, jugador_id, plantel_id, temporada_id, desde)
    select v_club, j, v_p1, v_t, '2026-03-01' from unnest(array[v_j1, v_j2, v_j3]) as j;
    insert into pertenencia (club_id, jugador_id, plantel_id, temporada_id, desde)
      values (v_club, v_j1, v_p2, v_t, '2026-03-01');

    insert into cuenta_jugador (user_id, club_id, jugador_id, aprobado_por) values
      (v_k1, v_club, v_j1, v_p), (v_k2, v_club, v_j2, v_p), (v_k3, v_club, v_j3, v_p);
    insert into vinculo_familia (user_id, club_id, jugador_id) values (v_f, v_club, v_j1);

    -- Las jugadas, su pregunta y sus asignaciones las hace el profe: el sello
    -- de autoría lee auth.uid().
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    insert into jugada (club_id, nombre, tipo, datos) values (v_club, 'ZZTEST sin pregunta', 'ataque', v_vacia)
      returning id into v_sin;
    insert into jugada (club_id, nombre, tipo, datos) values (v_club, 'ZZTEST con pregunta', 'defensa', v_vacia)
      returning id into v_con;
    insert into jugada (club_id, nombre, tipo, datos) values (v_club, 'ZZTEST suelta', 'otro', v_vacia)
      returning id into v_suelta;
    insert into jugada_plantel (club_id, jugada_id, plantel_id) values
      (v_club, v_sin, v_p1), (v_club, v_con, v_p1), (v_club, v_con, v_p2);
    insert into pregunta_jugada (jugada_id, club_id, enunciado, opciones, correcta)
      values (v_con, v_club, '¿Quién corta?', array['El 4', 'El 5', 'El 1'], 1);
    insert into pregunta_jugada (jugada_id, club_id, enunciado, opciones, correcta)
      values (v_suelta, v_club, '¿A dónde va la pelota?', array['Al poste', 'Al ala'], 0);
    perform set_config('role', v_rol_previo, true);


    /* ---------- 1: sin pregunta ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_k1, 'role', 'authenticated')::text, true);
    v_res := marcar_repaso(v_sin, null);
    if v_res is distinct from '{"acerto": null, "yaHoy": false}'::jsonb then
      txt := txt || 'el primer repaso devolvió ' || coalesce(v_res::text, 'null') || ' (esperaba acerto null, yaHoy false); ';
    end if;
    v_res := marcar_repaso(v_sin, 2);   -- otra vez, y con una opción que no existe: se ignora
    if v_res is distinct from '{"acerto": null, "yaHoy": true}'::jsonb then
      txt := txt || 'el segundo repaso devolvió ' || coalesce(v_res::text, 'null') || ' (esperaba yaHoy true); ';
    end if;
    perform set_config('role', v_rol_previo, true);
    select count(*) into n from practica_jugador
      where jugador_id = v_j1 and jugada_id = v_sin and tipo = 'jugada' and fecha = v_hoy and acerto is null;
    if n <> 1 then txt := txt || 'quedaron ' || n || ' filas de hoy (esperaba 1, con acerto null); '; end if;
    estados[1] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[1] := case when txt = '' then 'Una fila de hoy con acerto null; el segundo toque dice yaHoy y no anota nada.' else txt end;


    /* ---------- 2: con pregunta ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_k1, 'role', 'authenticated')::text, true);
    begin
      perform marcar_repaso(v_con, null);
      txt := txt || 'sin respuesta no dio error; ';
    exception when others then
      if sqlerrm <> 'RESPUESTA_INVALIDA' then txt := txt || 'sin respuesta dio ' || sqlerrm || '; '; end if;
    end;
    begin
      perform marcar_repaso(v_con, 3);
      txt := txt || 'una opción fuera de rango no dio error; ';
    exception when others then
      if sqlerrm <> 'RESPUESTA_INVALIDA' then txt := txt || 'fuera de rango dio ' || sqlerrm || '; '; end if;
    end;
    v_res := marcar_repaso(v_con, 0);   -- A se equivoca
    if v_res is distinct from '{"acerto": false, "yaHoy": false}'::jsonb then
      txt := txt || 'A equivocándose recibió ' || coalesce(v_res::text, 'null') || '; ';
    end if;
    v_res := marcar_repaso(v_con, 1);   -- y prueba con la buena: no vale
    if v_res is distinct from '{"acerto": false, "yaHoy": true}'::jsonb then
      txt := txt || 'el segundo intento de A recibió ' || coalesce(v_res::text, 'null') || ' (esperaba acerto false, yaHoy true); ';
    end if;
    perform set_config('request.jwt.claims', json_build_object('sub', v_k2, 'role', 'authenticated')::text, true);
    v_res := marcar_repaso(v_con, 1);   -- B acierta
    if v_res is distinct from '{"acerto": true, "yaHoy": false}'::jsonb then
      txt := txt || 'B acertando recibió ' || coalesce(v_res::text, 'null') || '; ';
    end if;
    perform set_config('role', v_rol_previo, true);
    select count(*) into n from practica_jugador where jugador_id = v_j1 and jugada_id = v_con;
    if n <> 1 then txt := txt || 'A quedó con ' || n || ' filas de la jugada (esperaba 1: el error no gasta, el segundo intento no anota); '; end if;
    select count(*) into n from practica_jugador where jugador_id = v_j1 and jugada_id = v_con and acerto is false;
    if n <> 1 then txt := txt || 'el intento de A no quedó como error; '; end if;
    estados[2] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[2] := case when txt = '' then 'Sin respuesta o fuera de rango: RESPUESTA_INVALIDA y nada anotado. Errar gasta el intento del día; B acierta.' else txt end;


    /* ---------- 3: lo que lee el jugador, y lo ajeno ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_k1, 'role', 'authenticated')::text, true);
    select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into v_res from mis_preguntas_de_jugadas() x;
    if jsonb_array_length(v_res) <> 1 then
      txt := txt || 'A lee ' || jsonb_array_length(v_res) || ' preguntas (esperaba 1: la suelta no está asignada); ';
    elsif v_res->0->>'jugada_id' <> v_con::text or jsonb_array_length(v_res->0->'opciones') <> 3 then
      txt := txt || 'la pregunta que lee A no es la de su jugada con sus 3 opciones; ';
    end if;
    if v_res::text ~* ('(correcta|creado_por|' || v_p || ')') then txt := txt || 'sale la correcta o el autor; '; end if;
    v_res := marcar_repaso(v_suelta, 0);
    if v_res is not null then txt := txt || 'marcar una jugada sin asignar no dio null; '; end if;
    v_res := marcar_repaso(gen_random_uuid(), null);
    if v_res is not null then txt := txt || 'marcar una jugada que no existe no dio null; '; end if;
    perform set_config('role', v_rol_previo, true);
    select count(*) into n from practica_jugador where jugada_id = v_suelta;
    if n <> 0 then txt := txt || 'se anotó la jugada sin asignar; '; end if;
    estados[3] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[3] := case when txt = '' then 'Sólo la pregunta de su jugada, con enunciado y opciones; lo ajeno o inexistente da null sin anotar.' else txt end;


    /* ---------- 4: tablas cerradas ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    begin
      perform 1 from practica_jugador;
      txt := txt || 'el entrenador pudo leer practica_jugador; ';
    exception when insufficient_privilege then null; end;
    perform set_config('request.jwt.claims', json_build_object('sub', v_k1, 'role', 'authenticated')::text, true);
    begin
      perform 1 from practica_jugador;
      txt := txt || 'el jugador pudo leer practica_jugador; ';
    exception when insufficient_privilege then null; end;
    begin
      insert into practica_jugador (jugador_id, club_id, fecha, tipo, jugada_id, acerto)
        values (v_j1, v_club, v_hoy - 1, 'jugada', v_sin, true);
      txt := txt || 'el jugador pudo insertar un repaso directo; ';
    exception when insufficient_privilege then null; end;
    select count(*) into n from pregunta_jugada;
    if n <> 0 then txt := txt || 'el jugador lee ' || n || ' filas de pregunta_jugada (con la correcta); '; end if;
    begin
      insert into pregunta_jugada (jugada_id, club_id, enunciado, opciones, correcta)
        values (v_sin, v_club, 'ZZTEST', array['a', 'b'], 0);
      txt := txt || 'el jugador pudo crear una pregunta; ';
    exception when insufficient_privilege then null; end;
    perform set_config('role', v_rol_previo, true);
    estados[4] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[4] := case when txt = '' then 'practica_jugador: permiso denegado a los dos. pregunta_jugada: el jugador lee 0 filas y no inserta.' else txt end;


    /* ---------- 5: quién escribe la pregunta, y los checks ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_o, 'role', 'authenticated')::text, true);
    select count(*) into n from pregunta_jugada where jugada_id in (v_con, v_suelta);
    if n <> 2 then txt := txt || 'el otro profe del club lee ' || n || ' preguntas (esperaba 2); '; end if;
    update pregunta_jugada set correcta = 0 where jugada_id = v_con;
    delete from pregunta_jugada where jugada_id = v_suelta;
    begin
      insert into pregunta_jugada (jugada_id, club_id, enunciado, opciones, correcta)
        values (v_sin, v_club, 'ZZTEST ajena', array['a', 'b'], 0);
      txt := txt || 'el otro profe le puso pregunta a una jugada ajena; ';
    exception when insufficient_privilege then null; end;
    perform set_config('request.jwt.claims', json_build_object('sub', v_c, 'role', 'authenticated')::text, true);
    select count(*) into n from pregunta_jugada where jugada_id in (v_con, v_suelta);
    if n <> 0 then txt := txt || 'el coordinador puro lee ' || n || ' preguntas; '; end if;

    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    begin
      insert into pregunta_jugada (jugada_id, club_id, enunciado, opciones, correcta)
        values (v_sin, v_club, 'ZZTEST', array['una sola'], 0);
      txt := txt || 'aceptó una sola opción; ';
    exception when check_violation then null; end;
    begin
      insert into pregunta_jugada (jugada_id, club_id, enunciado, opciones, correcta)
        values (v_sin, v_club, 'ZZTEST', array['a', 'b', 'c', 'd', 'e'], 0);
      txt := txt || 'aceptó cinco opciones; ';
    exception when check_violation then null; end;
    begin
      insert into pregunta_jugada (jugada_id, club_id, enunciado, opciones, correcta)
        values (v_sin, v_club, 'ZZTEST', array['a', repeat('x', 81)], 0);
      txt := txt || 'aceptó una opción de 81 caracteres; ';
    exception when check_violation then null; end;
    begin
      insert into pregunta_jugada (jugada_id, club_id, enunciado, opciones, correcta)
        values (v_sin, v_club, 'ZZTEST', array['a', '  '], 0);
      txt := txt || 'aceptó una opción vacía; ';
    exception when check_violation then null; end;
    begin
      insert into pregunta_jugada (jugada_id, club_id, enunciado, opciones, correcta)
        values (v_sin, v_club, 'ZZTEST', array['a', 'b'], 2);
      txt := txt || 'aceptó correcta fuera de rango; ';
    exception when check_violation then null; end;
    begin
      insert into pregunta_jugada (jugada_id, club_id, enunciado, opciones, correcta)
        values (v_sin, v_club, repeat('x', 151), array['a', 'b'], 0);
      txt := txt || 'aceptó un enunciado de 151 caracteres; ';
    exception when check_violation then null; end;
    -- El autor sí la cambia, y no puede mover la pregunta de jugada.
    update pregunta_jugada set enunciado = '¿Quién corta primero?' where jugada_id = v_con;
    perform set_config('role', v_rol_previo, true);

    select count(*) into n from pregunta_jugada where jugada_id = v_con and correcta = 1 and enunciado = '¿Quién corta primero?';
    if n <> 1 then txt := txt || 'la pregunta del autor no quedó como él la dejó (¿la cambió el otro profe?); '; end if;
    select count(*) into n from pregunta_jugada where jugada_id = v_suelta;
    if n <> 1 then txt := txt || 'el otro profe borró una pregunta ajena; '; end if;
    select count(*) into n from pregunta_jugada where jugada_id = v_con and creado_por = v_p;
    if n <> 1 then txt := txt || 'creado_por no quedó sellado con el autor; '; end if;
    estados[5] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[5] := case when txt = '' then 'El otro profe la lee y no la toca; el coordinador no la ve; los checks rechazan 1 y 5 opciones, 81 y 151 caracteres, vacía y fuera de rango.' else txt end;


    /* ---------- 6: mis_repasos ---------- */

    -- Un repaso de A de hace 100 días (fuera de las 12 semanas) y uno de hace 10.
    insert into practica_jugador (jugador_id, club_id, fecha, tipo, jugada_id, acerto) values
      (v_j1, v_club, current_date - 100, 'jugada', v_sin, null),
      (v_j1, v_club, current_date - 10,  'jugada', v_con, true);

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_k1, 'role', 'authenticated')::text, true);
    v_res := mis_repasos();
    if jsonb_array_length(v_res) <> 3 then
      txt := txt || 'A lee ' || jsonb_array_length(v_res) || ' repasos (esperaba 3: dos de hoy y el de hace 10 días); ';
    elsif (v_res->2->>'fecha') <> (current_date - 10)::text or (v_res->2->>'acerto') <> 'true' then
      txt := txt || 'no vienen del más nuevo al más viejo con su acerto; ';
    end if;
    if v_res::text like '%' || (current_date - 100)::text || '%' then txt := txt || 'A lee un repaso de hace más de 12 semanas; '; end if;
    if exists (select 1 from jsonb_array_elements(v_res) x
               where (select array_agg(k order by k) from jsonb_object_keys(x) k) <> array['acerto', 'fecha', 'jugadaId']) then
      txt := txt || 'un repaso trae otras claves que fecha, jugadaId y acerto; ';
    end if;
    if jsonb_array_length(mis_practicas()) <> 0 then txt := txt || 'mis_practicas trae repasos de jugadas; '; end if;
    perform set_config('request.jwt.claims', json_build_object('sub', v_k2, 'role', 'authenticated')::text, true);
    v_res := mis_repasos();
    if jsonb_array_length(v_res) <> 1 then txt := txt || 'B lee ' || jsonb_array_length(v_res) || ' repasos (esperaba 1: el suyo); '; end if;
    perform set_config('role', v_rol_previo, true);
    estados[6] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[6] := case when txt = '' then 'Cada uno lee los suyos, con fecha, jugadaId y acerto, hasta 12 semanas; la rutina no los mezcla.' else txt end;


    /* ---------- 7: quien no es jugador recibe null ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    foreach v_u in array array[v_p, v_c, v_f, v_s] loop
      perform set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
      if mis_repasos() is not null then txt := txt || 'mis_repasos no dio null (' || v_u || '); '; end if;
      if marcar_repaso(v_sin, null) is not null then txt := txt || 'marcar_repaso no dio null (' || v_u || '); '; end if;
      select count(*) into n from mis_preguntas_de_jugadas();
      if n <> 0 then txt := txt || 'mis_preguntas_de_jugadas trajo ' || n || ' filas (' || v_u || '); '; end if;
    end loop;
    perform set_config('role', v_rol_previo, true);
    select count(*) into n from practica_jugador where jugada_id = v_sin and fecha = v_hoy;
    if n <> 1 then txt := txt || 'hay ' || n || ' repasos de hoy de la jugada sin pregunta (esperaba 1: el de A); '; end if;
    estados[7] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[7] := case when txt = '' then 'Profe, coordinador, familia (con vínculo a A) y cuenta sin vínculo: null, cero preguntas y ningún repaso.' else txt end;


    /* ---------- 8: el conteo del profe ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    v_res := repasos_del_plantel(v_p1);
    -- 3 cuentas. Hoy: A repasó las dos, B la de pregunta. Hace 10 días, A la de
    -- pregunta (la de hace 100 días cuenta para «alguna vez»).
    if (v_res->>'conCuenta')::int is distinct from 3 then txt := txt || 'conCuenta = ' || coalesce(v_res->>'conCuenta', 'null') || ' (esperaba 3); '; end if;
    select count(*) into n from jsonb_array_elements(v_res->'jugadas') x
      where x->>'jugadaId' = v_con::text and (x->>'estaSemana')::int = 2 and (x->>'algunaVez')::int = 2;
    if n <> 1 then txt := txt || 'la jugada con pregunta no sale con 2 esta semana y 2 alguna vez; '; end if;
    select count(*) into n from jsonb_array_elements(v_res->'jugadas') x
      where x->>'jugadaId' = v_sin::text and (x->>'estaSemana')::int = 1 and (x->>'algunaVez')::int = 1;
    if n <> 1 then txt := txt || 'la jugada sin pregunta no sale con 1 esta semana y 1 alguna vez; '; end if;
    if jsonb_array_length(v_res->'jugadas') <> 2 then txt := txt || 'salen ' || jsonb_array_length(v_res->'jugadas') || ' jugadas (esperaba 2: la suelta no está asignada); '; end if;
    if v_res::text ~* ('(' || v_j1 || '|' || v_j2 || '|' || v_j3 || '|' || v_k1 || '|acert|ZZTEST)') then
      txt := txt || 'el conteo contiene un id, un nombre o los aciertos; ';
    end if;
    v_res := repasos_del_plantel(v_p2);   -- una sola cuenta
    if (v_res->>'conCuenta')::int is distinct from 1 then txt := txt || 'P2: conCuenta no es 1; '; end if;
    if exists (select 1 from jsonb_array_elements(v_res->'jugadas') x
               where x->'estaSemana' <> 'null'::jsonb or x->'algunaVez' <> 'null'::jsonb) then
      txt := txt || 'P2, con 1 cuenta, muestra conteos; ';
    end if;
    foreach v_u in array array[v_o, v_c, v_k1] loop
      perform set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
      if repasos_del_plantel(v_p1) is not null then txt := txt || 'repasos_del_plantel no dio null (' || v_u || '); '; end if;
    end loop;
    perform set_config('role', v_rol_previo, true);
    estados[8] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[8] := case when txt = '' then 'Sólo conteos por jugada: con pregunta 2 y 2, sin pregunta 1 y 1; null con 1 cuenta; otro profe, coordinador y jugador: null.' else txt end;


    /* ---------- 9: borrar la jugada ---------- */

    txt := '';
    select count(*) into n from practica_jugador where jugada_id = v_con;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    delete from jugada where id = v_con;
    perform set_config('role', v_rol_previo, true);
    if exists (select 1 from jugada where id = v_con) then txt := txt || 'el autor no pudo borrar la jugada; '; end if;
    if exists (select 1 from pregunta_jugada where jugada_id = v_con) then txt := txt || 'la pregunta quedó sin jugada; '; end if;
    select count(*) into n from practica_jugador
      where jugador_id in (v_j1, v_j2) and tipo = 'jugada' and jugada_id is null and acerto is not null;
    if n <> 3 then txt := txt || 'quedaron ' || n || ' repasos con jugada_id null y su acerto (esperaba 3: A hoy y hace 10 días, B hoy); '; end if;
    estados[9] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[9] := case when txt = '' then 'Se va la pregunta; los días repasados quedan con jugada_id null y su acerto.' else txt end;


    /* ---------- 10: cerrar la cuenta ---------- */

    txt := '';
    update cuenta_jugador set hasta = now(), revocado_por = v_p where jugador_id = v_j1 and hasta is null;
    select count(*) into n from practica_jugador where jugador_id = v_j1;
    if n <> 0 then txt := txt || 'A conserva ' || n || ' repasos con la cuenta cerrada; '; end if;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_k1, 'role', 'authenticated')::text, true);
    if marcar_repaso(v_sin, null) is not null then txt := txt || 'con la cuenta cerrada marcar_repaso no dio null; '; end if;
    if mis_repasos() is not null then txt := txt || 'con la cuenta cerrada mis_repasos no dio null; '; end if;
    perform set_config('role', v_rol_previo, true);
    select count(*) into n from practica_jugador where jugador_id = v_j2;
    if n <> 1 then txt := txt || 'cerrar la cuenta de A tocó los repasos de B; '; end if;
    estados[10] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[10] := case when txt = '' then 'Cerrar la cuenta borra sus repasos (trigger de 0068); después no marca ni lee; los de B quedan.' else txt end;

    raise exception using errcode = 'ZY001', message = 'fin';

  exception
    when sqlstate 'ZY001' then
      null;  -- salida normal: todo lo escrito arriba quedó deshecho
    when others then
      falla_setup := sqlerrm;
  end;

  perform set_config('role', v_rol_previo, true);

  if falla_setup is not null then
    insert into verificacion_repasos values
      (0, 'SETUP', 'ERROR', falla_setup || '  (los casos que no llegaron a correr dicen "no corrió")');
  end if;

  for i in 1..10 loop
    insert into verificacion_repasos values (i, nombres[i], estados[i], detalles[i]);
  end loop;
end $$;

select n as "#", caso, estado, detalle
from verificacion_repasos
order by n;
