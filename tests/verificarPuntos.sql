-- Verificación de 0073 (puntos y cierre de práctica).
-- Spec: docs/superpowers/specs/2026-11-29-vitrina-fase-2a-design.md («Puntos» y
-- «Base de datos»). Plan: docs/superpowers/plans/2026-11-29-vitrina-fase-2a.md (task 5).
--
-- CÓMO SE CORRE: pegado entero en el SQL Editor de Supabase, como service
-- role, DESPUÉS de aplicar 0073 (y 0072, de la que depende).
-- En la base local: docker exec -i <contenedor supabase_db_...> psql -U postgres < tests/verificarPuntos.sql
--
-- LOS RESULTADOS SALEN COMO TABLA, una fila por caso: OK, FALLA o "no corrió".
--
-- NO DEJA NADA. Crea usuarios, planteles, fichas, asistencia, lesiones y
-- mediciones sintéticos (ZZTEST, dominio .invalid) dentro de un sub-bloque que
-- al final se deshace a propósito con un SQLSTATE reservado. Ningún dato real
-- de ningún menor entra ni sale de acá. Los planteles son propios.
--
-- LAS FECHAS: cerrar_practica sólo acepta hoy o ayer (Argentina), así que todo
-- se arma alrededor de H = hoy. P1 tiene práctica de H-9 a H; H-3 ya está
-- cerrado. Los chicos de P1:
--   A: presente los 10 días (racha de 5 en H-5 y de 10 en H). Marcas: sprint
--      30 m 5000 -> 4950 (no: 50 ms) -> 4840 en H-2 (sí); CMJ 400 -> 410 ms en
--      H-4 (no: +0,99 cm) -> 430 ms en H-1 (sí: +2,06 cm); Abalakov 450 ms en
--      H-1 (la primera: no); tiro 20/40 -> 22/40 en H-6 (no concluyente) ->
--      36/40 en H-5 (sí); Yo-Yo 20 -> 22 en H-15 (sí, pero fuera de los 7 días).
--      Son los casos de tests/puntos.test.js.
--   B: lesionado de H-20 al alta en H-2; ausente hasta H-1, presente en H (vuelve en H).
--   C: presente de H-9 a H-6, justificada en H-5 (corta), presente de H-4 a H (racha de 5 en H).
--   D: sin asistencia; sprint 5000 -> 4800 en H-5 (marca), y una fila de carta
--      guardada en la semana de H-5 para ver el «Récord».
-- Esperado al cerrar H con reconocimientos (A: defensa y esfuerzo; B: liderazgo):
--   A = 7 presentes (H-7…H sin H-3) 35 + rachas 30 + reconocimientos 20 + marcas 45 = 130
--   B = presente 5 + reconocimiento 10 + vuelta 20 = 35
--   C = 6 presentes 30 + racha 15 = 45
--   D = marca 15
--
-- La impersonación (role = authenticated + request.jwt.claims) es exactamente
-- como PostgREST evalúa RLS para una sesión real. Las altas de la carga van como
-- dueño pero con request.jwt.claims del profe: los sellos de autoría leen
-- auth.uid().

drop table if exists verificacion_puntos;
create temporary table verificacion_puntos (
  n integer primary key, caso text, estado text, detalle text
);

do $$
declare
  v_club uuid := '20000000-0000-0000-0000-000000000001';   -- club del piloto (como verificarCarta)
  v_rol_previo text := current_setting('role');
  h date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_t uuid;

  v_p1 uuid := gen_random_uuid();   -- plantel de A, B, C y D
  v_p2 uuid := gen_random_uuid();   -- plantel de otro profe, con X
  v_p3 uuid := gen_random_uuid();   -- plantel del mismo profe, sin asistencia tomada

  v_p  uuid := gen_random_uuid();   -- profe de P1 y P3
  v_o  uuid := gen_random_uuid();   -- otro profe del club, con P2
  v_c  uuid := gen_random_uuid();   -- coordinador puro
  v_f  uuid := gen_random_uuid();   -- cuenta de familia de A
  v_s  uuid := gen_random_uuid();   -- cuenta sin ningún vínculo
  v_k1 uuid := gen_random_uuid();   -- cuenta de jugador de A
  v_k2 uuid := gen_random_uuid();   -- cuenta de jugador de B

  v_a uuid := gen_random_uuid();
  v_b uuid := gen_random_uuid();
  v_cc uuid := gen_random_uuid();
  v_d uuid := gen_random_uuid();
  v_x uuid := gen_random_uuid();

  v_lunes_d date;
  v_sesion uuid;
  v_ent uuid;
  v_dia date;
  v_res jsonb;
  v_rec jsonb;
  v_esperado jsonb;
  v_u uuid;
  n integer;
  m integer;
  r record;
  txt text;

  nombres text[] := array[
    '1. Lo que vale cada motivo (PUNTOS_POR_MOTIVO)',
    '2. Errores con código: sin permiso, sin fecha, fuera de hoy/ayer, sin asistencia; nada a medias',
    '3. Cerrar hoy: presentes, rachas, reconocimientos, vuelta de lesión y marcas; los saldos esperados',
    '4. Idempotente: cerrar otra vez no suma dos veces (ni con los reconocimientos reemplazados)',
    '5. Los días: un día cerrado no se vuelve a acreditar, más de 7 atrás tampoco; cerrar ayer acredita el que faltaba',
    '6. Racha cada 5 presentes seguidos; la justificada corta y un día lesionado no',
    '7. Marca personal sólo fuera del margen (tiro concluyente, salto +2 cm, sprint 0,1 s, Yo-Yo una ida)',
    '8. Borrar un reconocimiento se lleva sus puntos',
    '9. El «Récord» en la carta: carta_edicion y la fila ya guardada de la semana',
    '10. mis_puntos: el jugador ve lo suyo, sin autor ni lesión; los demás reciben null',
    '11. puntos_del_plantel: el profe ve el saldo de sus chicos; otro profe, coordinador y jugador, null',
    '12. Cerrado a todos: nadie lee ni escribe la libreta ni uso_ia, ni ejecuta las internas; el cierre lo ve sólo el profe',
    '13. El sellado: un movimiento no se edita, sus puntos son los de su motivo, no se duplica; un cierre no se edita',
    '14. uso_ia: sumar_uso_ia cuenta de a uno y sólo la ejecuta el service role'
  ];
  estados  text[] := array_fill('no corrió'::text, array[14]);
  detalles text[] := array_fill(''::text, array[14]);
  falla_setup text := null;
begin

  begin

    /* ---------- setup, como service role ---------- */

    select temporada_id into v_t from plantel where club_id = v_club and categoria = 'U17M';
    if v_t is null then
      raise exception 'No encontré U17M en el club del piloto (de ahí saco la temporada).';
    end if;

    insert into plantel (id, club_id, temporada_id, categoria, categoria_codigo) values
      (v_p1, v_club, v_t, 'ZZTEST PUNTOS 1', 'U17M'),
      (v_p2, v_club, v_t, 'ZZTEST PUNTOS 2', 'U17M'),
      (v_p3, v_club, v_t, 'ZZTEST PUNTOS 3', 'U17M');

    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at,
                            raw_user_meta_data)
    select u.id, '00000000-0000-0000-0000-000000000000'::uuid, 'authenticated', 'authenticated',
           'zztest-puntos-' || u.etiqueta || '@verificacion.invalid', now(), now(), now(),
           jsonb_build_object('nombre', 'ZZTEST Nombre ' || u.etiqueta)
    from (values (v_p,'p'), (v_o,'o'), (v_c,'c'), (v_f,'f'), (v_s,'s'), (v_k1,'k1'), (v_k2,'k2')) as u(id, etiqueta);

    insert into miembro_club (user_id, club_id, es_entrenador, es_coordinador) values
      (v_p, v_club, true, false), (v_o, v_club, true, false), (v_c, v_club, false, true);
    insert into asignacion_plantel (miembro_club_user_id, miembro_club_club_id, plantel_id, origen) values
      (v_p, v_club, v_p1, 'manual'), (v_p, v_club, v_p3, 'manual'), (v_o, v_club, v_p2, 'manual');

    insert into jugador (id, club_id, nombre_clave, nombre_limpio) values
      (v_a,  v_club, 'ZZTEST PUNTOS A', 'ZZTEST, PUNTOS A'),
      (v_b,  v_club, 'ZZTEST PUNTOS B', 'ZZTEST, PUNTOS B'),
      (v_cc, v_club, 'ZZTEST PUNTOS C', 'ZZTEST, PUNTOS C'),
      (v_d,  v_club, 'ZZTEST PUNTOS D', 'ZZTEST, PUNTOS D'),
      (v_x,  v_club, 'ZZTEST PUNTOS X', 'ZZTEST, PUNTOS X');

    insert into pertenencia (club_id, jugador_id, plantel_id, temporada_id, desde) values
      (v_club, v_a,  v_p1, v_t, h - 60), (v_club, v_b, v_p1, v_t, h - 60),
      (v_club, v_cc, v_p1, v_t, h - 60), (v_club, v_d, v_p1, v_t, h - 60),
      (v_club, v_x,  v_p2, v_t, h - 60);

    insert into cuenta_jugador (user_id, club_id, jugador_id, aprobado_por) values
      (v_k1, v_club, v_a, v_p), (v_k2, v_club, v_b, v_p);
    insert into vinculo_familia (user_id, club_id, jugador_id) values (v_f, v_club, v_a);

    -- Los sellos de autoría leen auth.uid(): todo lo que sigue se carga como el
    -- profe, pero con los permisos de dueño.
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);

    -- Asistencia de P1, de H-9 a H.
    insert into lesion (club_id, jugador_id, desde, hasta, zona) values (v_club, v_b, h - 20, h - 2, 'tobillo');
    for i in 0..9 loop
      v_dia := h - 9 + i;
      insert into entrenamiento (club_id, plantel_id, fecha) values (v_club, v_p1, v_dia) returning id into v_ent;
      insert into asistencia (entrenamiento_id, jugador_id, club_id, estado) values
        (v_ent, v_a, v_club, 'presente'),
        (v_ent, v_b, v_club, case when v_dia = h then 'presente' else 'ausente' end),
        (v_ent, v_cc, v_club, case when v_dia = h - 5 then 'justificada' else 'presente' end);
    end loop;
    -- X, en P2: un día tomado, para que el otro profe pueda cerrar el suyo.
    insert into entrenamiento (club_id, plantel_id, fecha) values (v_club, v_p2, h) returning id into v_ent;
    insert into asistencia (entrenamiento_id, jugador_id, club_id, estado) values (v_ent, v_x, v_club, 'presente');
    -- P3: el día de hoy existe pero no se tomó a nadie.
    insert into entrenamiento (club_id, plantel_id, fecha) values (v_club, v_p3, h);
    -- H-3 ya estaba cerrado (sin acreditar: así se ve que no se vuelve a mirar).
    insert into cierre_practica (club_id, plantel_id, fecha) values (v_club, v_p1, h - 3);

    -- Mediciones de A.
    for r in select * from (values (h - 30, 5000), (h - 20, 4950), (h - 2, 4840)) as e(fecha, ms) loop
      insert into sesion_medicion (club_id, plantel_id, fecha, tipo, distancia_sprint_m)
        values (v_club, v_p1, r.fecha, 'sprint', 30) returning id into v_sesion;
      insert into medicion_sprint (club_id, sesion_id, jugador_id, intento, tiempo_ms, origen)
        values (v_club, v_sesion, v_a, 1, r.ms, 'propio');
    end loop;
    for r in select * from (values (h - 30, 'cmj', 400), (h - 4, 'cmj', 410), (h - 1, 'cmj', 430), (h - 1, 'abalakov', 450))
             as e(fecha, test, ms) loop
      insert into sesion_medicion (club_id, plantel_id, fecha, tipo, test_salto)
        values (v_club, v_p1, r.fecha, 'salto', r.test) returning id into v_sesion;
      insert into medicion_salto (club_id, sesion_id, jugador_id, intento, tiempo_vuelo_ms, fps_captura)
        values (v_club, v_sesion, v_a, 1, r.ms, 240);
    end loop;
    -- Tiro: dos posiciones por batería (la batería entera es lo que se compara).
    for r in select * from (values (h - 30, 10, 10), (h - 6, 11, 11), (h - 5, 18, 18)) as e(fecha, a1, a2) loop
      insert into sesion_medicion (club_id, plantel_id, fecha, tipo)
        values (v_club, v_p1, r.fecha, 'tiro') returning id into v_sesion;
      insert into medicion_tiro (club_id, sesion_id, jugador_id, posicion, anotados, intentos) values
        (v_club, v_sesion, v_a, 'frontal', r.a1, 20), (v_club, v_sesion, v_a, 'esq_izq', r.a2, 20);
    end loop;
    for r in select * from (values (h - 30, 20), (h - 15, 22)) as e(fecha, idas) loop
      insert into sesion_medicion (club_id, plantel_id, fecha, tipo)
        values (v_club, v_p1, r.fecha, 'yoyo') returning id into v_sesion;
      insert into medicion_yoyo (club_id, sesion_id, jugador_id, idas, origen) values (v_club, v_sesion, v_a, r.idas, 'propio');
    end loop;
    -- D: un sprint de marca en H-5 y su carta de esa semana ya guardada, sin edición.
    for r in select * from (values (h - 30, 5000), (h - 5, 4800)) as e(fecha, ms) loop
      insert into sesion_medicion (club_id, plantel_id, fecha, tipo, distancia_sprint_m)
        values (v_club, v_p1, r.fecha, 'sprint', 30) returning id into v_sesion;
      insert into medicion_sprint (club_id, sesion_id, jugador_id, intento, tiempo_ms, origen)
        values (v_club, v_sesion, v_d, 1, r.ms, 'propio');
    end loop;
    v_lunes_d := date_trunc('week', (h - 5)::timestamp)::date;
    insert into carta_semana (jugador_id, club_id, lunes, con, tec, tir, tac, fis, act, xp)
      values (v_d, v_club, v_lunes_d, 40, 40, 40, 40, 40, 40, '{"CON":0,"TEC":0,"TIR":0,"TAC":0,"FIS":0,"ACT":0}');

    v_rec := jsonb_build_array(
      jsonb_build_object('jugadorId', v_a, 'tipo', 'defensa'),
      jsonb_build_object('jugadorId', v_a, 'tipo', 'esfuerzo', 'mensaje', 'Gran partido'),
      jsonb_build_object('jugadorId', v_b, 'tipo', 'liderazgo', 'origen', 'ia'));


    /* ---------- 1: valores ---------- */

    txt := '';
    for r in select * from (values ('presente', 5), ('racha', 15), ('reconocimiento', 10),
                                   ('marca_personal', 15), ('volvio_de_lesion', 20)) as e(motivo, puntos) loop
      if puntos_por_motivo(r.motivo) is distinct from r.puntos then
        txt := txt || r.motivo || ' vale ' || coalesce(puntos_por_motivo(r.motivo)::text, 'null') || '; ';
      end if;
    end loop;
    if puntos_por_motivo('inventado') is not null then txt := txt || 'un motivo inventado vale algo; '; end if;
    estados[1] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[1] := case when txt = '' then 'presente 5, racha 15, reconocimiento 10, marca personal 15, vuelta de lesión 20; lo demás, null.' else txt end;


    /* ---------- 2: errores con código ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    foreach v_u in array array[v_o, v_c, v_k1, v_f, v_s] loop
      perform set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
      begin
        perform cerrar_practica(v_p1, h, v_rec);
        txt := txt || 'cerró sin ser del plantel (' || v_u || '); ';
      exception when others then
        if sqlerrm <> 'SIN_PERMISO' then txt := txt || 'sin permiso dio ' || sqlerrm || '; '; end if;
      end;
    end loop;
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    for r in select * from (values (null::date, 'FECHA_INVALIDA'), (h - 2, 'FECHA_FUERA_DE_PLAZO'),
                                   (h + 1, 'FECHA_FUERA_DE_PLAZO'), (h - 30, 'FECHA_FUERA_DE_PLAZO')) as e(fecha, codigo) loop
      begin
        perform cerrar_practica(v_p1, r.fecha, v_rec);
        txt := txt || 'cerró el ' || coalesce(r.fecha::text, 'null') || '; ';
      exception when others then
        if sqlerrm <> r.codigo then txt := txt || coalesce(r.fecha::text, 'null') || ' dio ' || sqlerrm || '; '; end if;
      end;
    end loop;
    begin
      perform cerrar_practica(v_p3, h, '[]'::jsonb);
      txt := txt || 'cerró un día sin asistencia tomada; ';
    exception when others then
      if sqlerrm <> 'SIN_ASISTENCIA' then txt := txt || 'sin asistencia dio ' || sqlerrm || '; '; end if;
    end;
    begin
      perform cerrar_practica(v_p3, h - 1, '[]'::jsonb);
      txt := txt || 'cerró un día sin práctica; ';
    exception when others then
      if sqlerrm <> 'SIN_ASISTENCIA' then txt := txt || 'sin práctica dio ' || sqlerrm || '; '; end if;
    end;
    begin
      perform cerrar_practica(v_p1, h, jsonb_build_array(jsonb_build_object('jugadorId', v_x, 'tipo', 'defensa')));
      txt := txt || 'cerró con un chico de otro plantel; ';
    exception when others then
      if sqlerrm <> 'JUGADOR_FUERA_DEL_PLANTEL' then txt := txt || 'chico ajeno dio ' || sqlerrm || '; '; end if;
    end;
    perform set_config('role', v_rol_previo, true);
    select count(*) into n from cierre_practica where plantel_id in (v_p1, v_p3) and fecha <> h - 3;
    if n <> 0 then txt := txt || 'quedaron ' || n || ' cierres de los intentos fallidos; '; end if;
    select count(*) into n from movimiento_puntos where jugador_id in (v_a, v_b, v_cc, v_d, v_x);
    if n <> 0 then txt := txt || 'quedaron ' || n || ' movimientos de los intentos fallidos; '; end if;
    select count(*) into n from reconocimiento_entrenamiento where plantel_id = v_p1;
    if n <> 0 then txt := txt || 'quedaron ' || n || ' reconocimientos; '; end if;
    estados[2] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[2] := case when txt = '' then 'SIN_PERMISO (otro profe, coordinador, jugador, familia, sin vínculo), FECHA_INVALIDA, FECHA_FUERA_DE_PLAZO (anteayer, mañana, hace un mes), SIN_ASISTENCIA y JUGADOR_FUERA_DEL_PLANTEL; no quedó nada.' else txt end;


    /* ---------- 3: cerrar hoy ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    v_res := cerrar_practica(v_p1, h, v_rec);
    perform set_config('role', v_rol_previo, true);
    if (v_res->>'reconocimientos')::integer is distinct from 3 then txt := txt || 'devolvió ' || v_res::text || '; '; end if;
    -- A 7 + 2 + 2 + 3, B 3, C 6 + 1, D 1.
    if (v_res->>'movimientos')::integer is distinct from 25 then
      txt := txt || 'guardó ' || coalesce(v_res->>'movimientos', 'null') || ' movimientos (esperaba 25); ';
    end if;
    for r in select * from (values (v_a, 130), (v_b, 35), (v_cc, 45), (v_d, 15), (v_x, 0)) as e(jugador, saldo) loop
      select coalesce(sum(puntos), 0) into n from movimiento_puntos where jugador_id = r.jugador;
      if n <> r.saldo then txt := txt || 'un chico tiene ' || n || ' (esperaba ' || r.saldo || '); '; end if;
    end loop;
    for r in select * from (values
        (v_a, 'presente', 7), (v_a, 'racha', 2), (v_a, 'reconocimiento', 2), (v_a, 'marca_personal', 3),
        (v_b, 'presente', 1), (v_b, 'reconocimiento', 1), (v_b, 'volvio_de_lesion', 1), (v_b, 'racha', 0),
        (v_cc, 'presente', 6), (v_cc, 'racha', 1), (v_d, 'marca_personal', 1)) as e(jugador, motivo, cuantos) loop
      select count(*) into n from movimiento_puntos where jugador_id = r.jugador and motivo = r.motivo;
      if n <> r.cuantos then txt := txt || r.motivo || ': ' || n || ' (esperaba ' || r.cuantos || '); '; end if;
    end loop;
    if not exists (select 1 from movimiento_puntos m join lesion l on l.id::text = m.referencia
                   where m.jugador_id = v_b and m.motivo = 'volvio_de_lesion' and m.fecha = h) then
      txt := txt || 'la vuelta de B no es la de su lesión en H; ';
    end if;
    if not exists (select 1 from cierre_practica where plantel_id = v_p1 and fecha = h and cerrado_por = v_p) then
      txt := txt || 'no quedó el cierre de hoy a nombre del profe; ';
    end if;
    if (select count(*) from reconocimiento_entrenamiento where plantel_id = v_p1 and fecha = h and origen = 'ia') <> 1 then
      txt := txt || 'el reconocimiento de la IA no quedó con su origen; ';
    end if;
    estados[3] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[3] := case when txt = '' then 'A 130, B 35, C 45, D 15 (25 movimientos); el cierre queda a nombre del profe y los reconocimientos con su origen.' else txt end;


    /* ---------- 4: idempotente ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    v_res := cerrar_practica(v_p1, h, v_rec);
    -- Los reconocimientos se reemplazan (ids nuevos): se van sus movimientos y entran los nuevos.
    if (v_res->>'movimientos')::integer is distinct from 3 then txt := txt || 'cerrar otra vez guardó ' || (v_res->>'movimientos') || ' (esperaba 3: los reconocimientos reemplazados); '; end if;
    v_res := cerrar_practica(v_p1, h, null);
    perform set_config('role', v_rol_previo, true);
    if (v_res->>'movimientos')::integer is distinct from 0 then txt := txt || 'cerrar con null guardó ' || (v_res->>'movimientos') || '; '; end if;
    if (v_res->>'reconocimientos')::integer is distinct from 3 then txt := txt || 'cerrar con null tocó los reconocimientos; '; end if;
    for r in select * from (values (v_a, 130), (v_b, 35), (v_cc, 45), (v_d, 15)) as e(jugador, saldo) loop
      select coalesce(sum(puntos), 0) into n from movimiento_puntos where jugador_id = r.jugador;
      if n <> r.saldo then txt := txt || 'un chico pasó a ' || n || ' (esperaba ' || r.saldo || '); '; end if;
    end loop;
    select count(*) into n from movimiento_puntos where jugador_id in (v_a, v_b) and motivo = 'reconocimiento';
    if n <> 3 then txt := txt || 'hay ' || n || ' movimientos de reconocimiento (esperaba 3); '; end if;
    if exists (select 1 from movimiento_puntos m where m.motivo = 'reconocimiento' and m.jugador_id in (v_a, v_b)
               and not exists (select 1 from reconocimiento_entrenamiento re where re.id::text = m.referencia)) then
      txt := txt || 'quedó un movimiento de un reconocimiento que ya no existe; ';
    end if;
    select count(*) into n from cierre_practica where plantel_id = v_p1 and fecha = h;
    if n <> 1 then txt := txt || 'hay ' || n || ' cierres de hoy; '; end if;
    estados[4] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[4] := case when txt = '' then 'Cerrar otra vez deja los mismos saldos; los reconocimientos reemplazados no se duplican; con null no se tocan.' else txt end;


    /* ---------- 5: qué días se acreditan ---------- */

    txt := '';
    if exists (select 1 from movimiento_puntos where jugador_id in (v_a, v_cc) and motivo = 'presente' and fecha = h - 3) then
      txt := txt || 'se acreditó H-3, que ya estaba cerrado; ';
    end if;
    if exists (select 1 from movimiento_puntos where jugador_id in (v_a, v_cc) and motivo = 'presente' and fecha < h - 7) then
      txt := txt || 'se acreditó un día de más de 7 atrás; ';
    end if;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    v_res := cerrar_practica(v_p1, h - 1, null);
    perform set_config('role', v_rol_previo, true);
    -- Desde ayer, H-8 entra en los 7 días y no estaba cerrado: A y C presentes.
    if (v_res->>'movimientos')::integer is distinct from 2 then
      txt := txt || 'cerrar ayer guardó ' || coalesce(v_res->>'movimientos', 'null') || ' (esperaba 2: A y C en H-8); ';
    end if;
    if (select count(*) from movimiento_puntos where jugador_id in (v_a, v_cc) and motivo = 'presente' and fecha = h - 8) <> 2 then
      txt := txt || 'H-8 no quedó acreditado; ';
    end if;
    if exists (select 1 from movimiento_puntos where jugador_id in (v_a, v_cc) and fecha = h - 9) then
      txt := txt || 'se acreditó H-9; ';
    end if;
    if not exists (select 1 from cierre_practica where plantel_id = v_p1 and fecha = h - 1) then
      txt := txt || 'no quedó el cierre de ayer; ';
    end if;
    if exists (select 1 from cierre_practica where plantel_id = v_p1 and fecha in (h - 8, h - 7, h - 2)) then
      txt := txt || 'marcó cerrados días que el profe no cerró; ';
    end if;
    estados[5] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[5] := case when txt = '' then 'H-3 (cerrado) y H-9 (más de 7 atrás) no se acreditan; cerrar ayer suma H-8 y no marca cerrados los días que acredita.' else txt end;


    /* ---------- 6: racha ---------- */

    txt := '';
    select count(*) into n from puntos_rachas(v_a, h) x where x.racha % 5 = 0;
    if n <> 2 then txt := txt || 'A llega a múltiplo de 5 ' || n || ' veces (esperaba 2); '; end if;
    if (select x.racha from puntos_rachas(v_a, h) x where x.fecha = h - 5) is distinct from 5 then txt := txt || 'A no llega a 5 en H-5; '; end if;
    if (select x.racha from puntos_rachas(v_a, h) x where x.fecha = h) is distinct from 10 then txt := txt || 'A no llega a 10 en H; '; end if;
    if (select x.racha from puntos_rachas(v_cc, h) x where x.fecha = h - 6) is distinct from 4 then txt := txt || 'C no lleva 4 en H-6; '; end if;
    if (select x.racha from puntos_rachas(v_cc, h) x where x.fecha = h - 4) is distinct from 1 then txt := txt || 'la justificada no cortó la racha de C; '; end if;
    if (select x.racha from puntos_rachas(v_cc, h) x where x.fecha = h) is distinct from 5 then txt := txt || 'C no llega a 5 en H; '; end if;
    -- B: los ausentes de cuando estaba lesionado no cuentan; los de después del alta, sí.
    if (select x.racha from puntos_rachas(v_b, h) x where x.fecha = h) is distinct from 1 then txt := txt || 'B no arranca en 1 en H; '; end if;
    if exists (select 1 from puntos_rachas(v_b, h) x where x.fecha < h) then txt := txt || 'B tiene presentes antes de H; '; end if;
    if not exists (select 1 from movimiento_puntos where jugador_id = v_a and motivo = 'racha' and referencia = to_char(h - 5, 'YYYY-MM-DD'))
       or not exists (select 1 from movimiento_puntos where jugador_id = v_cc and motivo = 'racha' and referencia = to_char(h, 'YYYY-MM-DD')) then
      txt := txt || 'las rachas no quedaron con su día como referencia; ';
    end if;
    estados[6] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[6] := case when txt = '' then 'A: 5 en H-5 y 10 en H; C: la justificada de H-5 corta y llega a 5 en H; B: lo lesionado no cuenta.' else txt end;


    /* ---------- 7: marcas personales ---------- */

    txt := '';
    v_esperado := jsonb_build_array(
      jsonb_build_object('fecha', h - 15, 'prueba', 'yoyo'),
      jsonb_build_object('fecha', h - 5, 'prueba', 'tiro'),
      jsonb_build_object('fecha', h - 2, 'prueba', 'sprint'),
      jsonb_build_object('fecha', h - 1, 'prueba', 'salto'));
    select coalesce(jsonb_agg(jsonb_build_object('fecha', x.fecha, 'prueba', x.prueba) order by x.fecha, x.prueba), '[]'::jsonb)
      into v_res from puntos_marcas(v_a, h - 60, h) x;
    if v_res <> v_esperado then txt := txt || 'las marcas de A son ' || v_res::text || '; '; end if;
    -- La de H-15 es marca pero no entra: está fuera de los 7 días del cierre.
    select count(*) into n from movimiento_puntos m join sesion_medicion sm on sm.id::text = m.referencia
      where m.jugador_id = v_a and m.motivo = 'marca_personal' and sm.fecha = h - 15;
    if n <> 0 then txt := txt || 'se acreditó una marca de hace 15 días; '; end if;
    select count(*) into n from movimiento_puntos m join sesion_medicion sm on sm.id::text = m.referencia and sm.fecha = m.fecha
      where m.jugador_id = v_a and m.motivo = 'marca_personal';
    if n <> 3 then txt := txt || 'las marcas acreditadas no apuntan a su sesión y su fecha; '; end if;
    estados[7] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[7] := case when txt = '' then 'Tiro 36/40 sí (22/40 no), CMJ +2,06 cm sí (+0,99 no), Abalakov primera no, sprint −110 ms sí (−50 no), Yo-Yo +2 sí; la de hace 15 días no se acredita.' else txt end;


    /* ---------- 8: borrar un reconocimiento ---------- */

    txt := '';
    -- El profe vuelve a guardar el día con sólo la defensa de A (el flujo de la fase 1).
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    perform guardar_reconocimientos(v_p1, h, jsonb_build_array(jsonb_build_object('jugadorId', v_a, 'tipo', 'defensa')));
    perform set_config('role', v_rol_previo, true);
    select count(*) into n from movimiento_puntos where jugador_id in (v_a, v_b) and motivo = 'reconocimiento';
    if n <> 0 then txt := txt || 'quedaron ' || n || ' movimientos de reconocimientos borrados; '; end if;
    select coalesce(sum(puntos), 0) into n from movimiento_puntos where jugador_id = v_b;
    if n <> 25 then txt := txt || 'B quedó en ' || n || ' (esperaba 25); '; end if;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    v_res := cerrar_practica(v_p1, h, null);
    perform set_config('role', v_rol_previo, true);
    if (v_res->>'movimientos')::integer is distinct from 1 then txt := txt || 'cerrar de nuevo guardó ' || (v_res->>'movimientos') || ' (esperaba 1); '; end if;
    select coalesce(sum(puntos), 0) into n from movimiento_puntos where jugador_id = v_a;
    if n <> 125 then txt := txt || 'A quedó en ' || n || ' (esperaba 125: 130 + H-8 − esfuerzo); '; end if;
    estados[8] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[8] := case when txt = '' then 'Reemplazar el día se lleva los puntos de los reconocimientos borrados; al cerrar otra vez, el que quedó vuelve a sumar.' else txt end;


    /* ---------- 9: el «Récord» ---------- */

    txt := '';
    if carta_edicion(v_d, v_lunes_d) is distinct from 'record' then
      txt := txt || 'carta_edicion de D en su semana da ' || coalesce(carta_edicion(v_d, v_lunes_d), 'null') || '; ';
    end if;
    if carta_edicion(v_d, v_lunes_d - 7) is not null then txt := txt || 'una semana sin marca tiene edición; '; end if;
    if (select edicion from carta_semana where jugador_id = v_d and lunes = v_lunes_d) is distinct from 'record' then
      txt := txt || 'la fila guardada de la semana de D no quedó en «record»; ';
    end if;
    if (select fecha from movimiento_puntos where jugador_id = v_d and motivo = 'marca_personal') is distinct from h - 5 then
      txt := txt || 'la marca de D no quedó con la fecha de su sesión; ';
    end if;
    estados[9] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[9] := case when txt = '' then 'Una marca personal en la semana da «record»; al cerrar, la fila ya guardada de esa semana pasa a «record».' else txt end;


    /* ---------- 10: mis_puntos ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_k1, 'role', 'authenticated')::text, true);
    v_res := mis_puntos();
    perform set_config('role', v_rol_previo, true);
    select count(*), coalesce(sum(puntos), 0) into n, m from movimiento_puntos where jugador_id = v_a;
    if jsonb_typeof(v_res) is distinct from 'object' then
      txt := txt || 'A recibió ' || coalesce(v_res::text, 'null') || '; ';
    else
      if (v_res->>'saldo')::integer is distinct from 125 or (v_res->>'saldo')::integer <> m then txt := txt || 'el saldo de A es ' || (v_res->>'saldo') || '; '; end if;
      if jsonb_array_length(v_res->'movimientos') <> least(n, 30) then
        txt := txt || 'salieron ' || jsonb_array_length(v_res->'movimientos') || ' movimientos (esperaba ' || least(n, 30) || '); ';
      end if;
      if exists (select 1 from jsonb_object_keys(v_res) k where k not in ('saldo', 'movimientos')) then txt := txt || 'trae claves de más; '; end if;
      if exists (select 1 from jsonb_array_elements(v_res->'movimientos') e
                 where (select array_agg(k order by k) from jsonb_object_keys(e) k)
                       <> array['fecha', 'motivo', 'prueba', 'puntos', 'racha', 'tipo']) then
        txt := txt || 'un movimiento no trae exactamente fecha, motivo, puntos, tipo, prueba y racha; ';
      end if;
      if not exists (select 1 from jsonb_array_elements(v_res->'movimientos') e
                     where e->>'motivo' = 'racha' and (e->>'racha')::integer = 10 and (e->>'fecha')::date = h) then
        txt := txt || 'la racha de 10 no dice a cuántos llegó; ';
      end if;
      if (select array_agg(e->>'prueba' order by e->>'prueba') from jsonb_array_elements(v_res->'movimientos') e
          where e->>'motivo' = 'marca_personal') is distinct from array['salto', 'sprint', 'tiro'] then
        txt := txt || 'las marcas no dicen su prueba; ';
      end if;
      if not exists (select 1 from jsonb_array_elements(v_res->'movimientos') e
                     where e->>'motivo' = 'reconocimiento' and e->>'tipo' = 'defensa') then
        txt := txt || 'el reconocimiento no dice su tipo; ';
      end if;
      if exists (select 1 from jsonb_array_elements(v_res->'movimientos') e
                 where e->>'motivo' = 'presente' and (e->'tipo' <> 'null'::jsonb or e->'prueba' <> 'null'::jsonb or e->'racha' <> 'null'::jsonb)) then
        txt := txt || 'un presente trae datos que no aplican; ';
      end if;
      if (select array_agg((e.v->>'fecha')::date order by e.i) from jsonb_array_elements(v_res->'movimientos') with ordinality as e(v, i))
         is distinct from (select array_agg((e->>'fecha')::date order by (e->>'fecha')::date desc) from jsonb_array_elements(v_res->'movimientos') e) then
        txt := txt || 'no vienen más nuevos primero; ';
      end if;
    end if;
    -- B: la vuelta no dice qué lesión.
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_k2, 'role', 'authenticated')::text, true);
    v_res := mis_puntos();
    perform set_config('role', v_rol_previo, true);
    if (v_res->>'saldo')::integer is distinct from 25 then txt := txt || 'el saldo de B es ' || coalesce(v_res->>'saldo', 'null') || '; '; end if;
    -- (El motivo se llama volvio_de_lesion: lo que no puede salir es cuál fue.)
    if v_res::text ~* 'tobillo|zona'
       or exists (select 1 from lesion l where l.jugador_id = v_b and v_res::text like '%' || l.id::text || '%') then
      txt := txt || 'B ve algo de su lesión; ';
    end if;
    if v_res::text like '%' || v_p::text || '%' then txt := txt || 'B ve el id del profe; '; end if;
    -- Nadie más recibe un saldo.
    perform set_config('role', 'authenticated', true);
    foreach v_u in array array[v_p, v_o, v_c, v_f, v_s] loop
      perform set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
      if mis_puntos() is not null then txt := txt || 'mis_puntos no dio null (' || v_u || '); '; end if;
    end loop;
    perform set_config('role', v_rol_previo, true);
    -- Con la cuenta cerrada, tampoco.
    update cuenta_jugador set hasta = now(), revocado_por = v_p where jugador_id = v_b and hasta is null;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_k2, 'role', 'authenticated')::text, true);
    if mis_puntos() is not null then txt := txt || 'con la cuenta cerrada mis_puntos no dio null; '; end if;
    perform set_config('role', v_rol_previo, true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    estados[10] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[10] := case when txt = '' then 'A ve su saldo (125) y sus movimientos con tipo, prueba y racha, sin autor; B no ve su lesión; profe, coordinador, familia, sin vínculo y cuenta cerrada: null.' else txt end;


    /* ---------- 11: puntos_del_plantel ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    v_res := puntos_del_plantel(v_p1);
    perform set_config('role', v_rol_previo, true);
    if jsonb_typeof(v_res) is distinct from 'array' then
      txt := txt || 'el profe recibió ' || coalesce(v_res::text, 'null') || '; ';
    else
      if jsonb_array_length(v_res) <> 4 then txt := txt || 'salieron ' || jsonb_array_length(v_res) || ' chicos (esperaba 4); '; end if;
      for r in select * from (values (v_a, 125), (v_b, 25), (v_cc, 50), (v_d, 15)) as e(jugador, saldo) loop
        if (select (e->>'saldo')::integer from jsonb_array_elements(v_res) e where (e->>'jugadorId')::uuid = r.jugador) is distinct from r.saldo then
          txt := txt || 'un saldo no es el esperado (' || r.saldo || '); ';
        end if;
      end loop;
      if exists (select 1 from jsonb_array_elements(v_res) e
                 where (select array_agg(k order by k) from jsonb_object_keys(e) k) <> array['jugadorId', 'saldo']) then
        txt := txt || 'trae algo más que jugadorId y saldo; ';
      end if;
    end if;
    perform set_config('role', 'authenticated', true);
    foreach v_u in array array[v_o, v_c, v_k1, v_f, v_s] loop
      perform set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
      if puntos_del_plantel(v_p1) is not null then txt := txt || 'puntos_del_plantel no dio null (' || v_u || '); '; end if;
    end loop;
    -- El otro profe ve el suyo: X sin puntos todavía.
    perform set_config('request.jwt.claims', json_build_object('sub', v_o, 'role', 'authenticated')::text, true);
    v_res := puntos_del_plantel(v_p2);
    perform set_config('role', v_rol_previo, true);
    if v_res is distinct from jsonb_build_array(jsonb_build_object('jugadorId', v_x, 'saldo', 0)) then
      txt := txt || 'el otro profe recibió ' || coalesce(v_res::text, 'null') || '; ';
    end if;
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    estados[11] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[11] := case when txt = '' then 'El profe ve A 125, B 25, C 50, D 15; otro profe, coordinador, jugador, familia y sin vínculo: null; X en 0.' else txt end;


    /* ---------- 12: cerrado a todos ---------- */

    txt := '';
    foreach v_u in array array[v_p, v_c, v_k1, v_f, v_s] loop
      perform set_config('role', 'authenticated', true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
      begin
        perform 1 from movimiento_puntos limit 1;
        txt := txt || 'leyó movimiento_puntos (' || v_u || '); ';
      exception when insufficient_privilege then null;
      end;
      begin
        insert into movimiento_puntos (club_id, jugador_id, fecha, motivo, referencia, puntos)
          values (v_club, v_a, h, 'presente', 'zz', 5);
        txt := txt || 'escribió movimiento_puntos (' || v_u || '); ';
      exception when insufficient_privilege then null;
      end;
      begin
        delete from movimiento_puntos;
        txt := txt || 'borró movimiento_puntos (' || v_u || '); ';
      exception when insufficient_privilege then null;
      end;
      begin
        perform 1 from uso_ia limit 1;
        txt := txt || 'leyó uso_ia (' || v_u || '); ';
      exception when insufficient_privilege then null;
      end;
      begin
        insert into cierre_practica (club_id, plantel_id, fecha) values (v_club, v_p1, h - 2);
        txt := txt || 'escribió cierre_practica (' || v_u || '); ';
      exception when insufficient_privilege then null;
      end;
      begin
        perform puntos_acreditar(v_p1, h);
        txt := txt || 'ejecutó puntos_acreditar (' || v_u || '); ';
      exception when insufficient_privilege then null;
      end;
      begin
        perform puntos_marcas(v_a, h - 60, h);
        txt := txt || 'ejecutó puntos_marcas (' || v_u || '); ';
      exception when insufficient_privilege then null;
      end;
      begin
        perform puntos_rachas(v_a, h);
        txt := txt || 'ejecutó puntos_rachas (' || v_u || '); ';
      exception when insufficient_privilege then null;
      end;
      begin
        perform sumar_uso_ia(v_u);
        txt := txt || 'ejecutó sumar_uso_ia (' || v_u || '); ';
      exception when insufficient_privilege then null;
      end;
      perform set_config('role', v_rol_previo, true);
    end loop;
    -- El cierre: lo ve el profe del plantel; el coordinador puro, ninguna fila.
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    select count(fecha) into n from cierre_practica where plantel_id = v_p1;
    if n <> 3 then txt := txt || 'el profe ve ' || n || ' cierres (esperaba 3: H-3, H-1 y H); '; end if;
    begin
      perform cerrado_por from cierre_practica limit 1;
      txt := txt || 'el profe leyó cerrado_por; ';
    exception when insufficient_privilege then null;
    end;
    foreach v_u in array array[v_o, v_c, v_k1, v_f] loop
      perform set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
      select count(fecha) into n from cierre_practica where plantel_id = v_p1;
      if n <> 0 then txt := txt || 'alguien que no es del plantel ve ' || n || ' cierres (' || v_u || '); '; end if;
    end loop;
    perform set_config('role', 'anon', true);
    begin
      perform cerrar_practica(v_p1, h, null);
      txt := txt || 'anon ejecutó cerrar_practica; ';
    exception when insufficient_privilege then null;
    end;
    begin
      perform mis_puntos();
      txt := txt || 'anon ejecutó mis_puntos; ';
    exception when insufficient_privilege then null;
    end;
    begin
      perform puntos_del_plantel(v_p1);
      txt := txt || 'anon ejecutó puntos_del_plantel; ';
    exception when insufficient_privilege then null;
    end;
    begin
      perform 1 from cierre_practica limit 1;
      txt := txt || 'anon leyó cierre_practica; ';
    exception when insufficient_privilege then null;
    end;
    perform set_config('role', v_rol_previo, true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    estados[12] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[12] := case when txt = '' then 'Nadie lee, escribe ni borra la libreta ni uso_ia, ni ejecuta las internas; el cierre lo lee el profe (sin cerrado_por), nadie lo escribe directo; anon, nada.' else txt end;


    /* ---------- 13: el sellado ---------- */

    txt := '';
    begin
      update movimiento_puntos set puntos = 500 where jugador_id = v_a;
      txt := txt || 'dejó editar un movimiento; ';
    exception when others then
      if sqlerrm <> 'MOVIMIENTO_INMUTABLE' then txt := txt || 'editar dio ' || sqlerrm || '; '; end if;
    end;
    begin
      insert into movimiento_puntos (club_id, jugador_id, fecha, motivo, referencia, puntos)
        values (v_club, v_x, h, 'presente', 'zz-1', 500);
      txt := txt || 'dejó un presente de 500; ';
    exception when others then
      if sqlerrm <> 'PUNTOS_FUERA_DE_REGLA' then txt := txt || 'un presente de 500 dio ' || sqlerrm || '; '; end if;
    end;
    begin
      insert into movimiento_puntos (club_id, jugador_id, fecha, motivo, referencia, puntos)
        values (v_club, v_x, h, 'inventado', 'zz-2', 5);
      txt := txt || 'dejó un motivo inventado; ';
    exception when check_violation then null;
    when others then
      if sqlerrm <> 'PUNTOS_FUERA_DE_REGLA' then txt := txt || 'un motivo inventado dio ' || sqlerrm || '; '; end if;
    end;
    begin
      insert into movimiento_puntos (club_id, jugador_id, fecha, motivo, referencia, puntos)
        values (v_club, v_a, h, 'presente', to_char(h, 'YYYY-MM-DD'), 5);
      txt := txt || 'dejó duplicar el presente de hoy; ';
    exception when unique_violation then null;
    when others then txt := txt || 'duplicar dio ' || sqlerrm || '; ';
    end;
    begin
      insert into movimiento_puntos (club_id, jugador_id, fecha, motivo, referencia, puntos)
        values (v_club, v_x, h + 2, 'presente', 'zz-3', 5);
      txt := txt || 'dejó un movimiento futuro; ';
    exception when others then
      if sqlerrm <> 'FECHA_FUTURA' then txt := txt || 'un movimiento futuro dio ' || sqlerrm || '; '; end if;
    end;
    begin
      update cierre_practica set cerrado_en = now() - interval '1 day' where plantel_id = v_p1;
      txt := txt || 'dejó editar un cierre; ';
    exception when others then
      if sqlerrm <> 'CIERRE_INMUTABLE' then txt := txt || 'editar un cierre dio ' || sqlerrm || '; '; end if;
    end;
    estados[13] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[13] := case when txt = '' then 'MOVIMIENTO_INMUTABLE, PUNTOS_FUERA_DE_REGLA, motivo inventado, duplicado, FECHA_FUTURA y CIERRE_INMUTABLE.' else txt end;


    /* ---------- 14: uso_ia ---------- */

    txt := '';
    if sumar_uso_ia(v_p) <> 1 then txt := txt || 'el primer uso no es 1; '; end if;
    if sumar_uso_ia(v_p) <> 2 then txt := txt || 'el segundo uso no es 2; '; end if;
    if sumar_uso_ia(v_o) <> 1 then txt := txt || 'otro profe no arranca en 1; '; end if;
    if (select cuantas from uso_ia where usuario_id = v_p and fecha = h) is distinct from 2 then txt := txt || 'no quedó 2 en el día de hoy; '; end if;
    if not has_function_privilege('service_role', 'public.sumar_uso_ia(uuid)', 'execute') then txt := txt || 'el service role no puede ejecutarla; '; end if;
    if has_function_privilege('authenticated', 'public.sumar_uso_ia(uuid)', 'execute')
       or has_function_privilege('anon', 'public.sumar_uso_ia(uuid)', 'execute') then
      txt := txt || 'authenticated o anon pueden ejecutarla; ';
    end if;
    estados[14] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[14] := case when txt = '' then 'Cuenta 1, 2 por profe y día; la ejecuta el service role y no authenticated ni anon.' else txt end;

    raise exception using errcode = 'ZY001', message = 'fin';

  exception
    when sqlstate 'ZY001' then
      null;  -- salida normal: todo lo escrito arriba quedó deshecho
    when others then
      falla_setup := sqlerrm;
  end;

  perform set_config('role', v_rol_previo, true);

  if falla_setup is not null then
    insert into verificacion_puntos values
      (0, 'SETUP', 'ERROR', falla_setup || '  (los casos que no llegaron a correr dicen "no corrió")');
  end if;

  for i in 1..14 loop
    insert into verificacion_puntos values (i, nombres[i], estados[i], detalles[i]);
  end loop;
end $$;

select n as "#", caso, estado, detalle
from verificacion_puntos
order by n;
