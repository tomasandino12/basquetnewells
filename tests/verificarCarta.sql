-- Verificación de 0072 (la carta de la Vitrina que progresa, calculada por la base).
-- Spec: docs/superpowers/specs/2026-11-29-vitrina-fase-2a-design.md («Carta que
-- progresa» y «Base de datos»). Plan: docs/superpowers/plans/2026-11-29-vitrina-fase-2a.md (task 2).
--
-- CÓMO SE CORRE: pegado entero en el SQL Editor de Supabase, como service
-- role, DESPUÉS de aplicar 0072 (y 0055, 0064, 0070 y 0071, de las que depende).
-- En la base local: docker exec -i <contenedor supabase_db_...> psql -U postgres < tests/verificarCarta.sql
--
-- LOS RESULTADOS SALEN COMO TABLA, una fila por caso: OK, FALLA o "no corrió".
--
-- NO DEJA NADA. Crea usuarios, planteles, fichas, recursos, asistencia y
-- mediciones sintéticos (ZZTEST, dominio .invalid) dentro de un sub-bloque que
-- al final se deshace a propósito con un SQLSTATE reservado. Ningún dato real
-- de ningún menor entra ni sale de acá. Los planteles son propios.
--
-- EL FIXTURE: el jugador A es el de tests/fixtures/sintetico/carta-semanas.json
-- (12 semanas desde el lunes 7/9/2026). Los dos bloques entre $json$ de abajo
-- son ESE archivo, copiados tal cual (`insumos` y `semanas`):
-- tests/contratoCarta.test.js falla si no coinciden, y compara también las
-- ediciones esperadas con las que sacan carta.js y constancia.js. Para correr la
-- cuenta con las fechas del fixture se llama a carta_procesar_semanas(jugador,
-- hoy) con hoy = 30/11/2026, el lunes que cierra la semana 12, en vez del reloj.
-- Lo único que mira el reloj de verdad es actualizar_mi_carta (casos 3 y 5).
-- Hay que correrla de hoy en adelante: el sellado no deja guardar una semana
-- que arranca en el futuro, y la última del fixture arranca el 23/11/2026.
--
-- La impersonación (role = authenticated + request.jwt.claims) es exactamente
-- como PostgREST evalúa RLS para una sesión real. Las altas de la carga van como
-- dueño pero con request.jwt.claims del profe: los sellos de autoría leen
-- auth.uid().

drop table if exists verificacion_carta;
create temporary table verificacion_carta (
  n integer primary key, caso text, estado text, detalle text
);

do $$
declare
  v_club uuid := '20000000-0000-0000-0000-000000000001';   -- club del piloto (como verificarReconocimientos)
  v_rol_previo text := current_setting('role');
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  c_fin date := date '2026-11-30';                         -- el «hoy» del fixture
  v_t uuid;

  v_p1 uuid := gen_random_uuid();   -- plantel de A, B, D y E
  v_p2 uuid := gen_random_uuid();   -- plantel de otro profe

  v_p  uuid := gen_random_uuid();   -- profe de P1
  v_o  uuid := gen_random_uuid();   -- otro profe del club, con P2
  v_c  uuid := gen_random_uuid();   -- coordinador puro
  v_f  uuid := gen_random_uuid();   -- cuenta de familia de A
  v_s  uuid := gen_random_uuid();   -- cuenta sin ningún vínculo
  v_k1 uuid := gen_random_uuid();   -- cuentas de jugador: A, B, D
  v_k2 uuid := gen_random_uuid();
  v_k3 uuid := gen_random_uuid();

  v_j1 uuid := gen_random_uuid();   -- A: el del fixture, 12 semanas
  v_j2 uuid := gen_random_uuid();   -- B: chico nuevo (alta hoy)
  v_j3 uuid := gen_random_uuid();   -- D: salto, lesión, reconocimientos
  v_j4 uuid := gen_random_uuid();   -- E: sin cuenta; para probar el sellado a mano

  v_insumos jsonb := $json${"asistencia":[{"fecha":"2026-09-08","vino":true},{"fecha":"2026-09-10","vino":true},{"fecha":"2026-09-15","vino":true},{"fecha":"2026-09-17","vino":true},{"fecha":"2026-09-22","vino":true},{"fecha":"2026-09-24","vino":true},{"fecha":"2026-09-26","vino":null},{"fecha":"2026-09-29","vino":true},{"fecha":"2026-10-01","vino":true},{"fecha":"2026-10-13","vino":true},{"fecha":"2026-10-15","vino":true},{"fecha":"2026-10-20","vino":true},{"fecha":"2026-10-22","vino":false},{"fecha":"2026-10-27","vino":true},{"fecha":"2026-10-29","vino":false},{"fecha":"2026-11-03","vino":true},{"fecha":"2026-11-05","vino":false},{"fecha":"2026-11-10","vino":false},{"fecha":"2026-11-12","vino":false},{"fecha":"2026-11-17","vino":true},{"fecha":"2026-11-19","vino":true},{"fecha":"2026-11-24","vino":true},{"fecha":"2026-11-26","vino":true}],"practicas":[{"fecha":"2026-09-07","recursoId":"r1"},{"fecha":"2026-09-09","recursoId":"r1"},{"fecha":"2026-09-15","recursoId":"r1"},{"fecha":"2026-09-29","recursoId":"r1"},{"fecha":"2026-10-02","recursoId":"r1"},{"fecha":"2026-10-08","recursoId":"r1"},{"fecha":"2026-10-08","recursoId":"r1"},{"fecha":"2026-10-12","recursoId":"r1"},{"fecha":"2026-10-13","recursoId":"r1"},{"fecha":"2026-10-21","recursoId":"r1"},{"fecha":"2026-10-24","recursoId":"r1"},{"fecha":"2026-10-27","recursoId":"r1"},{"fecha":"2026-11-15","recursoId":"r1"},{"fecha":"2026-11-16","recursoId":"r1"},{"fecha":"2026-11-19","recursoId":"r1"},{"fecha":"2026-11-25","recursoId":"r1"},{"fecha":"2026-11-27","recursoId":"r1"}],"recursos":[{"id":"r1","tipo":"fundamento","frecuenciaSemanal":2},{"id":"rl","tipo":"lectura","frecuenciaSemanal":5}],"progreso":{"tiro":[{"sesionId":"t0","fecha":"2026-09-10","posicion":"p0","anotados":7,"intentos":10},{"sesionId":"t2","fecha":"2026-09-24","posicion":"p0","anotados":5,"intentos":10},{"sesionId":"t3","fecha":"2026-10-01","posicion":"p0","anotados":3,"intentos":5},{"sesionId":"t5","fecha":"2026-10-15","posicion":"p0","anotados":7,"intentos":10},{"sesionId":"t5","fecha":"2026-10-15","posicion":"p1","anotados":7,"intentos":10},{"sesionId":"t6","fecha":"2026-10-22","posicion":"p0","anotados":7,"intentos":20},{"sesionId":"t9","fecha":"2026-11-12","posicion":"p0","anotados":8,"intentos":10},{"sesionId":"t11","fecha":"2026-11-26","posicion":"p0","anotados":4,"intentos":10},{"sesionId":"t11","fecha":"2026-11-26","posicion":"p1","anotados":3,"intentos":10}],"saltos":[],"sprints":[{"sesionId":"p1","fecha":"2026-09-16","distanciaM":30,"intentos":[{"intento":1,"tiempoMs":5000,"parcialMs":null,"origen":"propio"}]},{"sesionId":"p4","fecha":"2026-10-07","distanciaM":30,"intentos":[{"intento":1,"tiempoMs":4900,"parcialMs":null,"origen":"propio"}]},{"sesionId":"p8","fecha":"2026-11-04","distanciaM":30,"intentos":[{"intento":1,"tiempoMs":4700,"parcialMs":null,"origen":"propio"}]},{"sesionId":"p10","fecha":"2026-11-18","distanciaM":30,"intentos":[{"intento":1,"tiempoMs":4400,"parcialMs":null,"origen":"propio"}]}],"yoyos":[{"sesionId":"y6","fecha":"2026-10-21","idas":20,"origen":"propio"},{"sesionId":"y10","fecha":"2026-11-18","idas":22,"origen":"propio"}]},"repasos":[{"fecha":"2026-09-09","jugadaId":"j1","acerto":true},{"fecha":"2026-09-09","jugadaId":"j1","acerto":true},{"fecha":"2026-09-09","jugadaId":"j1","acerto":true},{"fecha":"2026-09-16","jugadaId":"j1","acerto":null},{"fecha":"2026-09-16","jugadaId":"j1","acerto":false},{"fecha":"2026-10-07","jugadaId":"j1","acerto":true},{"fecha":"2026-10-14","jugadaId":"j1","acerto":true},{"fecha":"2026-10-14","jugadaId":"j1","acerto":true},{"fecha":"2026-10-28","jugadaId":"j1","acerto":true},{"fecha":"2026-10-28","jugadaId":"j1","acerto":true},{"fecha":"2026-10-28","jugadaId":"j1","acerto":true},{"fecha":"2026-11-11","jugadaId":"j1","acerto":true},{"fecha":"2026-11-25","jugadaId":"j1","acerto":true}],"misiones":[{"fecha":"2026-09-25","estado":"logrado","metrica":null,"valor":null,"texto":"Marcar al 7"},{"fecha":"2026-10-06","estado":"logrado","metrica":null,"valor":null,"texto":"Marcar al 7"},{"fecha":"2026-11-03","estado":"no_logrado","metrica":null,"valor":null,"texto":"Marcar al 7"},{"fecha":"2026-11-17","estado":"logrado","metrica":null,"valor":null,"texto":"Marcar al 7"},{"fecha":"2026-11-21","estado":"logrado","metrica":null,"valor":null,"texto":"Marcar al 7"}],"reconocimientos":[{"fecha":"2026-09-23","tipo":"esfuerzo","mensaje":null},{"fecha":"2026-10-21","tipo":"esfuerzo","mensaje":null},{"fecha":"2026-11-17","tipo":"esfuerzo","mensaje":null},{"fecha":"2026-11-20","tipo":"esfuerzo","mensaje":null}]}$json$::jsonb;
  v_semanas jsonb := $json$[{"lunes":"2026-09-07","esfuerzos":{"CON":1,"TEC":1,"TIR":1,"TAC":1,"FIS":0,"ACT":0.3333333333333333},"stats":{"CON":41,"TEC":41,"TIR":41,"TAC":41,"FIS":40,"ACT":40},"xp":{"CON":0,"TEC":0,"TIR":0,"TAC":0,"FIS":0,"ACT":0.333333},"subieron":["CON","TEC","TIR","TAC"]},{"lunes":"2026-09-14","esfuerzos":{"CON":1,"TEC":0.5,"TIR":0,"TAC":0.3333333333333333,"FIS":0,"ACT":0.3333333333333333},"stats":{"CON":41,"TEC":41,"TIR":41,"TAC":41,"FIS":40,"ACT":40},"xp":{"CON":1,"TEC":0.5,"TIR":0,"TAC":0.333333,"FIS":0,"ACT":0.666666},"subieron":[]},{"lunes":"2026-09-21","esfuerzos":{"CON":1,"TEC":0,"TIR":0.7142857142857143,"TAC":0.6666666666666666,"FIS":0,"ACT":1},"stats":{"CON":42,"TEC":41,"TIR":41,"TAC":41,"FIS":40,"ACT":41},"xp":{"CON":0.933333,"TEC":0.5,"TIR":0.714286,"TAC":1,"FIS":0,"ACT":0.666666},"subieron":["CON","ACT"]},{"lunes":"2026-09-28","esfuerzos":{"CON":1,"TEC":1,"TIR":0,"TAC":0,"FIS":0,"ACT":0.3333333333333333},"stats":{"CON":43,"TEC":42,"TIR":41,"TAC":41,"FIS":40,"ACT":41},"xp":{"CON":0.8,"TEC":0.433333,"TIR":0.714286,"TAC":1,"FIS":0,"ACT":0.999999},"subieron":["CON","TEC"]},{"lunes":"2026-10-05","esfuerzos":{"CON":0,"TEC":0.5,"TIR":0,"TAC":1,"FIS":0.16666666666666666,"ACT":1},"stats":{"CON":43,"TEC":42,"TIR":41,"TAC":42,"FIS":40,"ACT":42},"xp":{"CON":0.8,"TEC":0.933333,"TIR":0.714286,"TAC":0.933333,"FIS":0.166667,"ACT":0.933332},"subieron":["TAC","ACT"]},{"lunes":"2026-10-12","esfuerzos":{"CON":1,"TEC":1,"TIR":1,"TAC":0.6666666666666666,"FIS":0,"ACT":0.3333333333333333},"stats":{"CON":44,"TEC":43,"TIR":42,"TAC":43,"FIS":40,"ACT":43},"xp":{"CON":0.6,"TEC":0.8,"TIR":0.647619,"TAC":0.466667,"FIS":0.166667,"ACT":0.133332},"subieron":["CON","TEC","TIR","TAC","ACT"]},{"lunes":"2026-10-19","esfuerzos":{"CON":0.5,"TEC":1,"TIR":0.5,"TAC":0,"FIS":0,"ACT":1},"stats":{"CON":44,"TEC":44,"TIR":43,"TAC":43,"FIS":40,"ACT":43},"xp":{"CON":1.1,"TEC":0.6,"TIR":0.014286,"TAC":0.466667,"FIS":0.166667,"ACT":1.133332},"subieron":["TEC","TIR"]},{"lunes":"2026-10-26","esfuerzos":{"CON":0.5,"TEC":0.5,"TIR":0,"TAC":1,"FIS":0,"ACT":0.3333333333333333},"stats":{"CON":45,"TEC":44,"TIR":43,"TAC":44,"FIS":40,"ACT":44},"xp":{"CON":0.333333,"TEC":1.1,"TIR":0.014286,"TAC":0.266667,"FIS":0.166667,"ACT":0.266665},"subieron":["CON","TAC","ACT"]},{"lunes":"2026-11-02","esfuerzos":{"CON":0.5,"TEC":0,"TIR":0,"TAC":0,"FIS":0.5,"ACT":0},"stats":{"CON":45,"TEC":44,"TIR":43,"TAC":44,"FIS":40,"ACT":44},"xp":{"CON":0.833333,"TEC":1.1,"TIR":0.014286,"TAC":0.266667,"FIS":0.666667,"ACT":0.266665},"subieron":[]},{"lunes":"2026-11-09","esfuerzos":{"CON":0,"TEC":0.5,"TIR":1,"TAC":0.3333333333333333,"FIS":0,"ACT":0.3333333333333333},"stats":{"CON":45,"TEC":45,"TIR":43,"TAC":44,"FIS":40,"ACT":44},"xp":{"CON":0.833333,"TEC":0.333333,"TIR":1.014286,"TAC":0.6,"FIS":0.666667,"ACT":0.599998},"subieron":["TEC"]},{"lunes":"2026-11-16","esfuerzos":{"CON":1,"TEC":1,"TIR":0,"TAC":1,"FIS":0.9166666666666666,"ACT":1},"stats":{"CON":46,"TEC":46,"TIR":43,"TAC":45,"FIS":41,"ACT":45},"xp":{"CON":0.5,"TEC":0,"TIR":1.014286,"TAC":0.333333,"FIS":0.583334,"ACT":0.333331},"subieron":["CON","TEC","TAC","FIS","ACT"]},{"lunes":"2026-11-23","esfuerzos":{"CON":1,"TEC":1,"TIR":0.5,"TAC":0.3333333333333333,"FIS":0,"ACT":0.3333333333333333},"stats":{"CON":47,"TEC":46,"TIR":44,"TAC":45,"FIS":41,"ACT":45},"xp":{"CON":0.1,"TEC":1,"TIR":0.314286,"TAC":0.666666,"FIS":0.583334,"ACT":0.666664},"subieron":["CON","TIR"]}]$json$::jsonb;
  -- Las ediciones que salen del fixture (lunes -> edición): 10 presentes
  -- seguidos al cerrar la semana del 12/10 (el 26/9 no se tomó y no corta), y
  -- desde 0073 el «record» de las marcas personales (sprint 5000 -> 4900 el 7/10,
  -- 4700 el 4/11, 4400 y Yo-Yo 20 -> 22 el 18/11). Con sólo 0072 aplicada el
  -- «record» no existe todavía: el caso 1 lo saca de lo esperado.
  v_ediciones jsonb := '{"2026-10-05": "record", "2026-10-12": "en_llamas", "2026-11-02": "record", "2026-11-16": "record"}'::jsonb;

  v_r1 uuid := gen_random_uuid();   -- el recurso practicable del fixture
  v_rl uuid := gen_random_uuid();   -- el de lectura (no se practica)
  v_jug uuid[] := array[gen_random_uuid(), gen_random_uuid(), gen_random_uuid()];   -- jugadas para repasar
  v_sesion uuid;
  v_ent uuid;
  v_previa uuid;
  v_ids jsonb := '{}'::jsonb;       -- sesionId del fixture -> sesión real
  v_dia date;
  v_nro integer;
  v_res jsonb;
  v_fila public.carta_semana%rowtype;
  v_prev public.carta_semana%rowtype;
  v_esp jsonb;
  v_esf jsonb;
  v_u uuid;
  v_stat text;
  x jsonb;
  y jsonb;
  n integer;
  r record;
  txt text;

  nombres text[] := array[
    '1. Las 12 semanas del fixture dan las stats, la xp y las ediciones esperadas, semana a semana',
    '2. El esfuerzo de cada semana es el del fixture (la misma cuenta que carta.js)',
    '3. Idempotente: volver a procesar no suma, y actualizar_mi_carta devuelve la actual y la anterior',
    '4. Arranca en 40, nunca baja y sube como mucho 1 por stat y semana',
    '5. Un chico nuevo recibe la carta inicial (todo en 40) y no deja filas',
    '6. Salto por test, lesión y reconocimientos: FIS promedia las pruebas; vuelta y destacado',
    '7. El sellado frena lo que no puede pasar: bajar, subir de a más de 1, editar, un martes, una semana futura',
    '8. Cerrada a todos: nadie lee ni escribe carta_semana ni ejecuta las internas',
    '9. Profe, coordinador, familia y cuenta sin vínculo reciben null; cada jugador, sólo lo suyo',
    '10. El profe lee la carta actual de sus chicos, sin xp; otro profe, coordinador y jugador, null',
    '11. Los cortes de calidad y el OVR'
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
      (v_p1, v_club, v_t, 'ZZTEST CARTA 1', 'U17M'),
      (v_p2, v_club, v_t, 'ZZTEST CARTA 2', 'U17M');

    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at,
                            raw_user_meta_data)
    select u.id, '00000000-0000-0000-0000-000000000000'::uuid, 'authenticated', 'authenticated',
           'zztest-carta-' || u.etiqueta || '@verificacion.invalid', now(), now(), now(),
           jsonb_build_object('nombre', 'ZZTEST Nombre ' || u.etiqueta)
    from (values (v_p,'p'), (v_o,'o'), (v_c,'c'), (v_f,'f'), (v_s,'s'),
                 (v_k1,'k1'), (v_k2,'k2'), (v_k3,'k3')) as u(id, etiqueta);

    insert into miembro_club (user_id, club_id, es_entrenador, es_coordinador) values
      (v_p, v_club, true, false), (v_o, v_club, true, false), (v_c, v_club, false, true);
    insert into asignacion_plantel (miembro_club_user_id, miembro_club_club_id, plantel_id, origen) values
      (v_p, v_club, v_p1, 'manual'), (v_o, v_club, v_p2, 'manual');

    insert into jugador (id, club_id, nombre_clave, nombre_limpio) values
      (v_j1, v_club, 'ZZTEST CARTA UNO',    'ZZTEST, CARTA UNO'),
      (v_j2, v_club, 'ZZTEST CARTA DOS',    'ZZTEST, CARTA DOS'),
      (v_j3, v_club, 'ZZTEST CARTA TRES',   'ZZTEST, CARTA TRES'),
      (v_j4, v_club, 'ZZTEST CARTA CUATRO', 'ZZTEST, CARTA CUATRO');

    -- A entra el lunes 7/9/2026: es la primera semana del fixture. B, hoy. D y E, el 2/11/2026.
    insert into pertenencia (club_id, jugador_id, plantel_id, temporada_id, desde) values
      (v_club, v_j1, v_p1, v_t, '2026-09-07'),
      (v_club, v_j2, v_p1, v_t, v_hoy),
      (v_club, v_j3, v_p1, v_t, '2026-11-02'),
      (v_club, v_j4, v_p1, v_t, '2026-11-02');

    insert into cuenta_jugador (user_id, club_id, jugador_id, aprobado_por) values
      (v_k1, v_club, v_j1, v_p), (v_k2, v_club, v_j2, v_p), (v_k3, v_club, v_j3, v_p);
    insert into vinculo_familia (user_id, club_id, jugador_id) values (v_f, v_club, v_j1);

    -- Los sellos de autoría leen auth.uid(): todo lo que sigue se carga como el
    -- profe, pero con los permisos de dueño.
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);


    /* ---------- el fixture de A, tal cual lo cargaría la app ---------- */

    -- Asistencia: true = presente, false = ausente, null = no se tomó (sin fila).
    for x in select e from jsonb_array_elements(v_insumos->'asistencia') e loop
      insert into entrenamiento (club_id, plantel_id, fecha) values (v_club, v_p1, (x->>'fecha')::date)
        returning id into v_ent;
      if x->'vino' = 'true'::jsonb then
        insert into asistencia (entrenamiento_id, jugador_id, club_id, estado) values (v_ent, v_j1, v_club, 'presente');
      elsif x->'vino' = 'false'::jsonb then
        insert into asistencia (entrenamiento_id, jugador_id, club_id, estado) values (v_ent, v_j1, v_club, 'ausente');
      end if;
    end loop;

    -- Recursos: el id del fixture 'r1' es el practicable (frecuencia 2) y 'rl' el de lectura.
    insert into recurso (id, club_id, titulo, descripcion, tipo, frecuencia_semanal) values
      (v_r1, v_club, 'ZZTEST rutina', 'x', 'tiro', 2),
      (v_rl, v_club, 'ZZTEST lectura', 'x', 'lectura', 5);
    insert into envio_recurso (club_id, recurso_id, jugador_id, fecha) values
      (v_club, v_r1, v_j1, '2026-09-01'), (v_club, v_rl, v_j1, '2026-09-01');

    -- Prácticas: dos del mismo día y recurso son una (índice único de 0068); no cambia el resultado.
    for x in select e from jsonb_array_elements(v_insumos->'practicas') e loop
      insert into practica_jugador (jugador_id, club_id, fecha, tipo, recurso_id)
        values (v_j1, v_club, (x->>'fecha')::date, 'recurso', v_r1)
        on conflict do nothing;
    end loop;

    -- Tiro: p0 y p1 del fixture son dos posiciones cualquiera.
    for x in select e from jsonb_array_elements(v_insumos->'progreso'->'tiro') e loop
      if not v_ids ? (x->>'sesionId') then
        insert into sesion_medicion (club_id, plantel_id, fecha, tipo)
          values (v_club, v_p1, (x->>'fecha')::date, 'tiro') returning id into v_sesion;
        v_ids := v_ids || jsonb_build_object(x->>'sesionId', v_sesion);
      end if;
      insert into medicion_tiro (club_id, sesion_id, jugador_id, posicion, anotados, intentos)
        values (v_club, (v_ids->>(x->>'sesionId'))::uuid, v_j1,
                case x->>'posicion' when 'p0' then 'frontal' else 'esq_izq' end,
                (x->>'anotados')::integer, (x->>'intentos')::integer);
    end loop;

    -- Sprints (30 m) y Yo-Yo.
    for x in select e from jsonb_array_elements(v_insumos->'progreso'->'sprints') e loop
      insert into sesion_medicion (club_id, plantel_id, fecha, tipo, distancia_sprint_m)
        values (v_club, v_p1, (x->>'fecha')::date, 'sprint', (x->>'distanciaM')::smallint) returning id into v_sesion;
      for y in select i from jsonb_array_elements(x->'intentos') i loop
        insert into medicion_sprint (club_id, sesion_id, jugador_id, intento, tiempo_ms, origen)
          values (v_club, v_sesion, v_j1, (y->>'intento')::smallint, (y->>'tiempoMs')::integer, y->>'origen');
      end loop;
    end loop;
    for x in select e from jsonb_array_elements(v_insumos->'progreso'->'yoyos') e loop
      insert into sesion_medicion (club_id, plantel_id, fecha, tipo)
        values (v_club, v_p1, (x->>'fecha')::date, 'yoyo') returning id into v_sesion;
      insert into medicion_yoyo (club_id, sesion_id, jugador_id, idas, origen)
        values (v_club, v_sesion, v_j1, (x->>'idas')::smallint, x->>'origen');
    end loop;

    -- Repasos de jugadas: varios el mismo día son jugadas distintas (un intento por jugada y día).
    insert into jugada (id, club_id, nombre, tipo, datos) values
      (v_jug[1], v_club, 'ZZTEST jugada 1', 'ataque', '{}'::jsonb),
      (v_jug[2], v_club, 'ZZTEST jugada 2', 'ataque', '{}'::jsonb),
      (v_jug[3], v_club, 'ZZTEST jugada 3', 'ataque', '{}'::jsonb);
    v_dia := null;
    for x in select e from jsonb_array_elements(v_insumos->'repasos') e loop
      if v_dia is distinct from (x->>'fecha')::date then
        v_dia := (x->>'fecha')::date;
        v_nro := 0;
      end if;
      v_nro := v_nro + 1;
      insert into practica_jugador (jugador_id, club_id, fecha, tipo, jugada_id, acerto)
        values (v_j1, v_club, v_dia, 'jugada', v_jug[v_nro],
                case x->'acerto' when 'true'::jsonb then true when 'false'::jsonb then false end);
    end loop;

    -- Misiones evaluadas: una previa por misión, a su fecha.
    for x in select e from jsonb_array_elements(v_insumos->'misiones') e loop
      insert into previa_partido (club_id, plantel_id, fecha) values (v_club, v_p1, (x->>'fecha')::date)
        returning id into v_previa;
      insert into mision_jugador (club_id, previa_id, jugador_id, orden, texto)
        values (v_club, v_previa, v_j1, 1, x->>'texto');
      -- Se evalúa después: el sellado no deja crearla ya evaluada.
      update mision_jugador set estado = x->>'estado' where previa_id = v_previa and jugador_id = v_j1;
    end loop;

    -- Reconocimientos.
    for x in select e from jsonb_array_elements(v_insumos->'reconocimientos') e loop
      insert into reconocimiento_entrenamiento (club_id, plantel_id, jugador_id, fecha, tipo, mensaje)
        values (v_club, v_p1, v_j1, (x->>'fecha')::date, x->>'tipo', x->>'mensaje');
    end loop;


    /* ---------- 1: las 12 semanas del fixture ---------- */

    txt := '';
    if to_regprocedure('public.puntos_marcas(uuid, date, date)') is null then
      v_ediciones := (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
                      from jsonb_each(v_ediciones) e where e.value <> '"record"'::jsonb);
    end if;
    n := carta_procesar_semanas(v_j1, c_fin);
    if n <> 12 then txt := txt || 'guardó ' || n || ' semanas (esperaba 12); '; end if;
    for v_esp in select e from jsonb_array_elements(v_semanas) e loop
      select * into v_fila from carta_semana where jugador_id = v_j1 and lunes = (v_esp->>'lunes')::date;
      if not found then
        txt := txt || 'falta la semana ' || (v_esp->>'lunes') || '; ';
        continue;
      end if;
      foreach v_stat in array array['CON', 'TEC', 'TIR', 'TAC', 'FIS', 'ACT'] loop
        if (case v_stat when 'CON' then v_fila.con when 'TEC' then v_fila.tec when 'TIR' then v_fila.tir
                        when 'TAC' then v_fila.tac when 'FIS' then v_fila.fis else v_fila.act end)
           <> (v_esp->'stats'->>v_stat)::integer then
          txt := txt || (v_esp->>'lunes') || ' ' || v_stat || ' dio otra stat; ';
        end if;
        if abs((v_fila.xp->>v_stat)::numeric - (v_esp->'xp'->>v_stat)::numeric) > 0.000001 then
          txt := txt || (v_esp->>'lunes') || ' ' || v_stat || ' xp ' || (v_fila.xp->>v_stat) || ' (esperaba ' || (v_esp->'xp'->>v_stat) || '); ';
        end if;
      end loop;
      if v_fila.edicion is distinct from (v_ediciones->>(v_esp->>'lunes')) then
        txt := txt || (v_esp->>'lunes') || ' edición ' || coalesce(v_fila.edicion, 'null')
               || ' (esperaba ' || coalesce(v_ediciones->>(v_esp->>'lunes'), 'null') || '); ';
      end if;
    end loop;
    estados[1] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[1] := case when txt = '' then 'Doce semanas: las stats y la xp de cada una son las del fixture; la del 12/10 es «en llamas» y (con 0073) las del 5/10, 2/11 y 16/11, «récord».' else txt end;


    /* ---------- 2: el esfuerzo semana a semana ---------- */

    txt := '';
    for v_esp in select e from jsonb_array_elements(v_semanas) e loop
      v_esf := carta_esfuerzos(v_j1, (v_esp->>'lunes')::date);
      foreach v_stat in array array['CON', 'TEC', 'TIR', 'TAC', 'FIS', 'ACT'] loop
        if abs((v_esf->>v_stat)::numeric - (v_esp->'esfuerzos'->>v_stat)::numeric) > 0.000001 then
          txt := txt || (v_esp->>'lunes') || ' ' || v_stat || ' esfuerzo ' || (v_esf->>v_stat)
                 || ' (esperaba ' || (v_esp->'esfuerzos'->>v_stat) || '); ';
        end if;
      end loop;
    end loop;
    estados[2] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[2] := case when txt = '' then 'Los seis esfuerzos de las 12 semanas coinciden con los de esfuerzosDeSemana.' else txt end;


    /* ---------- 3: idempotente y actualizar_mi_carta ---------- */

    txt := '';
    if carta_procesar_semanas(v_j1, c_fin) <> 0 then txt := txt || 'procesar otra vez guardó semanas; '; end if;
    select count(*) into n from carta_semana where jugador_id = v_j1 and lunes <= '2026-11-23';
    if n <> 12 then txt := txt || 'hay ' || n || ' filas hasta el 23/11 (esperaba 12); '; end if;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_k1, 'role', 'authenticated')::text, true);
    v_res := actualizar_mi_carta();
    perform set_config('role', v_rol_previo, true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    if jsonb_typeof(v_res) is distinct from 'object' or v_res->'actual' is null or jsonb_typeof(v_res->'anterior') is distinct from 'object' then
      txt := txt || 'actualizar_mi_carta dio ' || coalesce(v_res::text, 'null') || '; ';
    else
      -- Lo que el reloj agregue después del 23/11 no tiene datos: la carta queda como la semana 12.
      v_esp := v_semanas->11;
      if v_res->'actual'->'stats' <> v_esp->'stats' then
        txt := txt || 'la actual tiene stats ' || (v_res->'actual'->'stats')::text || '; ';
      end if;
      if (v_res->'actual'->>'lunes')::date < '2026-11-23' then txt := txt || 'la actual es anterior al 23/11; '; end if;
      if (v_res->'actual'->>'ovr')::integer <> 45 or v_res->'actual'->>'calidad' <> 'bronce'
         or (v_res->'actual'->>'division')::integer <> 2 then
        txt := txt || 'OVR/calidad de la actual: ' || (v_res->'actual'->>'ovr') || ' ' || (v_res->'actual'->>'calidad') || '; ';
      end if;
      if exists (select 1 from jsonb_object_keys(v_res->'actual') k
                 where k not in ('lunes', 'stats', 'xp', 'edicion', 'ovr', 'calidad', 'division')) then
        txt := txt || 'la carta trae claves de más; ';
      end if;
      if (v_res->'anterior'->>'lunes')::date >= (v_res->'actual'->>'lunes')::date then
        txt := txt || 'la anterior no es anterior; ';
      end if;
    end if;
    estados[3] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[3] := case when txt = '' then 'Procesar de nuevo no suma; actualizar_mi_carta devuelve actual (Bronce II, OVR 45) y anterior.' else txt end;


    /* ---------- 4: arranca en 40, nunca baja, +1 como mucho ---------- */

    txt := '';
    v_prev := null;
    for v_fila in select * from carta_semana where jugador_id = v_j1 order by lunes loop
      if v_prev.lunes is null then
        if least(v_fila.con, v_fila.tec, v_fila.tir, v_fila.tac, v_fila.fis, v_fila.act) < 40
           or greatest(v_fila.con, v_fila.tec, v_fila.tir, v_fila.tac, v_fila.fis, v_fila.act) > 41 then
          txt := txt || 'la primera semana no está entre 40 y 41; ';
        end if;
      else
        if v_fila.con - v_prev.con not in (0, 1) or v_fila.tec - v_prev.tec not in (0, 1)
           or v_fila.tir - v_prev.tir not in (0, 1) or v_fila.tac - v_prev.tac not in (0, 1)
           or v_fila.fis - v_prev.fis not in (0, 1) or v_fila.act - v_prev.act not in (0, 1) then
          txt := txt || 'la semana ' || v_fila.lunes || ' bajó o subió más de 1; ';
        end if;
      end if;
      v_prev := v_fila;
    end loop;
    estados[4] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[4] := case when txt = '' then 'Todas las semanas de A suben 0 o 1 por stat; ninguna baja.' else txt end;


    /* ---------- 5: un chico nuevo ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_k2, 'role', 'authenticated')::text, true);
    v_res := actualizar_mi_carta();
    perform set_config('role', v_rol_previo, true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    if v_res->'actual'->'lunes' <> 'null'::jsonb then txt := txt || 'el lunes de la inicial no es null; '; end if;
    if v_res->'actual'->'stats' <> '{"CON":40,"TEC":40,"TIR":40,"TAC":40,"FIS":40,"ACT":40}'::jsonb then
      txt := txt || 'las stats iniciales no son todas 40: ' || (v_res->'actual'->'stats')::text || '; ';
    end if;
    if v_res->'anterior' <> 'null'::jsonb then txt := txt || 'la anterior no es null; '; end if;
    if (v_res->'actual'->>'ovr')::integer <> 40 or v_res->'actual'->>'calidad' <> 'bronce'
       or (v_res->'actual'->>'division')::integer <> 1 then
      txt := txt || 'la inicial no es Bronce I con OVR 40; ';
    end if;
    select count(*) into n from carta_semana where jugador_id = v_j2;
    if n <> 0 then txt := txt || 'B dejó ' || n || ' filas; '; end if;
    estados[5] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[5] := case when txt = '' then 'Alta de hoy: carta inicial en 40 (Bronce I), anterior null y ninguna fila guardada.' else txt end;


    /* ---------- 6: D, salto por test, lesión y reconocimientos ---------- */

    txt := '';
    -- Lesión del 2/11 al alta del 12/11, y un día en esas fechas (no cuenta); vuelve el 12/11.
    insert into lesion (club_id, jugador_id, desde, hasta, zona) values (v_club, v_j3, '2026-11-02', '2026-11-12', 'tobillo');
    -- (Los días 3/11 y 12/11 ya los creó el fixture de A en este plantel: se reusan.)
    select id into v_ent from entrenamiento where plantel_id = v_p1 and fecha = '2026-11-03';
    insert into asistencia (entrenamiento_id, jugador_id, club_id, estado) values (v_ent, v_j3, v_club, 'ausente');
    select id into v_ent from entrenamiento where plantel_id = v_p1 and fecha = '2026-11-12';
    insert into asistencia (entrenamiento_id, jugador_id, club_id, estado) values (v_ent, v_j3, v_club, 'presente');
    -- Tres reconocimientos de tipos distintos el 17/11: «destacado» en la semana del 16/11.
    insert into reconocimiento_entrenamiento (club_id, plantel_id, jugador_id, fecha, tipo) values
      (v_club, v_p1, v_j3, '2026-11-17', 'defensa'),
      (v_club, v_p1, v_j3, '2026-11-17', 'esfuerzo'),
      (v_club, v_p1, v_j3, '2026-11-17', 'liderazgo');
    -- CMJ el 3/11 (mejor de 400 ms), CMJ el 17/11 (430 ms: mejora más del 12 %) y la primera de Abalakov el 18/11.
    insert into sesion_medicion (club_id, plantel_id, fecha, tipo, test_salto) values (v_club, v_p1, '2026-11-03', 'salto', 'cmj') returning id into v_sesion;
    insert into medicion_salto (club_id, sesion_id, jugador_id, intento, tiempo_vuelo_ms, fps_captura) values
      (v_club, v_sesion, v_j3, 1, 400, 240), (v_club, v_sesion, v_j3, 2, 380, 240);
    insert into sesion_medicion (club_id, plantel_id, fecha, tipo, test_salto) values (v_club, v_p1, '2026-11-17', 'salto', 'cmj') returning id into v_sesion;
    insert into medicion_salto (club_id, sesion_id, jugador_id, intento, tiempo_vuelo_ms, fps_captura) values
      (v_club, v_sesion, v_j3, 1, 430, 240);
    insert into sesion_medicion (club_id, plantel_id, fecha, tipo, test_salto) values (v_club, v_p1, '2026-11-18', 'salto', 'abalakov') returning id into v_sesion;
    insert into medicion_salto (club_id, sesion_id, jugador_id, intento, tiempo_vuelo_ms, fps_captura) values
      (v_club, v_sesion, v_j3, 1, 450, 240);

    n := carta_procesar_semanas(v_j3, c_fin);
    if n <> 4 then txt := txt || 'D guardó ' || n || ' semanas (esperaba 4: 2/11, 9/11, 16/11 y 23/11); '; end if;
    for r in select * from (values
        (date '2026-11-02', null::text), (date '2026-11-09', 'volvio'),
        (date '2026-11-16', 'destacado'), (date '2026-11-23', null)) as e(lunes, edicion) loop
      if (select c.edicion from carta_semana c where c.jugador_id = v_j3 and c.lunes = r.lunes) is distinct from r.edicion then
        txt := txt || 'la edición del ' || r.lunes || ' no es ' || coalesce(r.edicion, 'null') || '; ';
      end if;
    end loop;
    -- FIS: la primera medición de cada prueba vale 0; el CMJ mejora 15 % (tope 1) y el Abalakov es su primera: (1 + 0) / 2.
    if abs((carta_esfuerzos(v_j3, '2026-11-02')->>'FIS')::numeric - 0) > 0.000001 then txt := txt || 'FIS del 2/11 no es 0; '; end if;
    if abs((carta_esfuerzos(v_j3, '2026-11-16')->>'FIS')::numeric - 0.5) > 0.000001 then
      txt := txt || 'FIS del 16/11 es ' || (carta_esfuerzos(v_j3, '2026-11-16')->>'FIS') || ' (esperaba 0,5); ';
    end if;
    -- CON del 9/11 = 1 (un presente, el día de la lesión no cuenta); ACT del 16/11 = 1 (tres reconocimientos, tope).
    if abs((carta_esfuerzos(v_j3, '2026-11-09')->>'CON')::numeric - 1) > 0.000001 then txt := txt || 'CON del 9/11 no es 1; '; end if;
    if abs((carta_esfuerzos(v_j3, '2026-11-02')->>'CON')::numeric - 0) > 0.000001 then txt := txt || 'CON del 2/11 no es 0 (el día lesionado no se toma); '; end if;
    if abs((carta_esfuerzos(v_j3, '2026-11-16')->>'ACT')::numeric - 1) > 0.000001 then txt := txt || 'ACT del 16/11 no es 1; '; end if;
    -- Consecuencia en la carta: CON 41 el 9/11 y ACT 41 el 16/11.
    if (select c.con from carta_semana c where c.jugador_id = v_j3 and c.lunes = '2026-11-09') <> 41 then txt := txt || 'CON del 9/11 no subió a 41; '; end if;
    if (select c.act from carta_semana c where c.jugador_id = v_j3 and c.lunes = '2026-11-16') <> 41 then txt := txt || 'ACT del 16/11 no subió a 41; '; end if;
    estados[6] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[6] := case when txt = '' then 'FIS promedia CMJ y Abalakov por separado; la vuelta de la lesión marca «volvió» y tres reconocimientos «destacado».' else txt end;


    /* ---------- 7: el sellado ---------- */

    txt := '';
    -- E, sin cuenta: se prueba a mano con filas propias.
    insert into carta_semana (jugador_id, club_id, lunes, con, tec, tir, tac, fis, act, xp)
      values (v_j4, v_club, '2026-11-02', 41, 40, 40, 40, 40, 40, '{"CON":0,"TEC":0,"TIR":0,"TAC":0,"FIS":0,"ACT":0}');
    begin
      insert into carta_semana (jugador_id, club_id, lunes, con, tec, tir, tac, fis, act, xp)
        values (v_j4, v_club, '2026-11-09', 40, 40, 40, 40, 40, 40, '{"CON":0,"TEC":0,"TIR":0,"TAC":0,"FIS":0,"ACT":0}');
      txt := txt || 'dejó bajar una stat; ';
    exception when others then
      if sqlerrm <> 'CARTA_FUERA_DE_REGLA' then txt := txt || 'bajar una stat dio ' || sqlerrm || '; '; end if;
    end;
    begin
      insert into carta_semana (jugador_id, club_id, lunes, con, tec, tir, tac, fis, act, xp)
        values (v_j4, v_club, '2026-11-09', 41, 43, 40, 40, 40, 40, '{"CON":0,"TEC":0,"TIR":0,"TAC":0,"FIS":0,"ACT":0}');
      txt := txt || 'dejó subir 3 en una semana; ';
    exception when others then
      if sqlerrm <> 'CARTA_FUERA_DE_REGLA' then txt := txt || 'subir 3 dio ' || sqlerrm || '; '; end if;
    end;
    begin
      insert into carta_semana (jugador_id, club_id, lunes, con, tec, tir, tac, fis, act, xp)
        values (v_j4, v_club, '2026-11-10', 41, 40, 40, 40, 40, 40, '{"CON":0,"TEC":0,"TIR":0,"TAC":0,"FIS":0,"ACT":0}');
      txt := txt || 'dejó guardar una semana que arranca en martes; ';
    exception when check_violation then null;
    when others then txt := txt || 'un martes dio ' || sqlerrm || '; ';
    end;
    begin
      insert into carta_semana (jugador_id, club_id, lunes, con, tec, tir, tac, fis, act, xp)
        values (v_j4, v_club, date_trunc('week', (v_hoy + 14)::timestamp)::date, 41, 40, 40, 40, 40, 40,
                '{"CON":0,"TEC":0,"TIR":0,"TAC":0,"FIS":0,"ACT":0}');
      txt := txt || 'dejó guardar una semana futura; ';
    exception when others then
      if sqlerrm <> 'FECHA_FUTURA' then txt := txt || 'una semana futura dio ' || sqlerrm || '; '; end if;
    end;
    begin
      insert into carta_semana (jugador_id, club_id, lunes, con, tec, tir, tac, fis, act, xp)
        values (v_j4, v_club, '2026-11-09', 100, 40, 40, 40, 40, 40, '{"CON":0,"TEC":0,"TIR":0,"TAC":0,"FIS":0,"ACT":0}');
      txt := txt || 'dejó una stat de 100; ';
    exception when check_violation then null;
    when others then
      -- Con una fila anterior frena antes el sellado (sube más de 1); sin ella, el check.
      if sqlerrm <> 'CARTA_FUERA_DE_REGLA' then txt := txt || 'una stat de 100 dio ' || sqlerrm || '; '; end if;
    end;
    begin
      -- Antes de la primera fila de E no hay semana anterior: lo frena el check de la escala (40 a 99).
      insert into carta_semana (jugador_id, club_id, lunes, con, tec, tir, tac, fis, act, xp)
        values (v_j4, v_club, '2026-10-26', 39, 40, 40, 40, 40, 40, '{"CON":0,"TEC":0,"TIR":0,"TAC":0,"FIS":0,"ACT":0}');
      txt := txt || 'dejó una stat de 39; ';
    exception when check_violation then null;
    when others then txt := txt || 'una stat de 39 dio ' || sqlerrm || '; ';
    end;
    begin
      insert into carta_semana (jugador_id, club_id, lunes, con, tec, tir, tac, fis, act, xp)
        values (v_j4, v_club, '2026-11-09', 41, 40, 40, 40, 40, 40, '{"CON":0}');
      txt := txt || 'dejó una xp sin las seis stats; ';
    exception when check_violation then null;
    when others then txt := txt || 'una xp incompleta dio ' || sqlerrm || '; ';
    end;
    begin
      insert into carta_semana (jugador_id, club_id, lunes, con, tec, tir, tac, fis, act, xp, edicion)
        values (v_j4, v_club, '2026-11-09', 41, 40, 40, 40, 40, 40, '{"CON":0,"TEC":0,"TIR":0,"TAC":0,"FIS":0,"ACT":0}', 'inventada');
      txt := txt || 'dejó una edición inventada; ';
    exception when check_violation then null;
    when others then txt := txt || 'una edición inventada dio ' || sqlerrm || '; ';
    end;
    -- Una fila no se edita; sólo la edición (que completa 0073).
    begin
      update carta_semana set con = 99 where jugador_id = v_j4 and lunes = '2026-11-02';
      txt := txt || 'dejó editar una stat; ';
    exception when others then
      if sqlerrm <> 'CARTA_INMUTABLE' then txt := txt || 'editar una stat dio ' || sqlerrm || '; '; end if;
    end;
    begin
      update carta_semana set xp = '{"CON":9,"TEC":0,"TIR":0,"TAC":0,"FIS":0,"ACT":0}' where jugador_id = v_j4 and lunes = '2026-11-02';
      txt := txt || 'dejó editar la xp; ';
    exception when others then
      if sqlerrm <> 'CARTA_INMUTABLE' then txt := txt || 'editar la xp dio ' || sqlerrm || '; '; end if;
    end;
    update carta_semana set edicion = 'record' where jugador_id = v_j4 and lunes = '2026-11-02';
    if (select edicion from carta_semana where jugador_id = v_j4 and lunes = '2026-11-02') is distinct from 'record' then
      txt := txt || 'no dejó completar la edición; ';
    end if;
    estados[7] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[7] := case when txt = '' then 'No baja, no sube de a más de 1, no hay martes, semanas futuras, stats de 100 ni ediciones inventadas; sólo se completa la edición.' else txt end;


    /* ---------- 8: cerrada a todos ---------- */

    txt := '';
    foreach v_u in array array[v_p, v_c, v_k1, v_f, v_s] loop
      perform set_config('role', 'authenticated', true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
      begin
        perform 1 from carta_semana limit 1;
        txt := txt || 'authenticated leyó carta_semana (' || v_u || '); ';
      exception when insufficient_privilege then null;
      end;
      begin
        insert into carta_semana (jugador_id, club_id, lunes, con, tec, tir, tac, fis, act, xp)
          values (v_j4, v_club, '2026-11-09', 41, 40, 40, 40, 40, 40, '{"CON":0,"TEC":0,"TIR":0,"TAC":0,"FIS":0,"ACT":0}');
        txt := txt || 'authenticated escribió carta_semana (' || v_u || '); ';
      exception when insufficient_privilege then null;
      end;
      begin
        update carta_semana set edicion = null;
        txt := txt || 'authenticated editó carta_semana (' || v_u || '); ';
      exception when insufficient_privilege then null;
      end;
      begin
        perform carta_procesar_semanas(v_j1, c_fin);
        txt := txt || 'authenticated ejecutó carta_procesar_semanas (' || v_u || '); ';
      exception when insufficient_privilege then null;
      end;
      begin
        perform carta_esfuerzos(v_j1, '2026-11-16');
        txt := txt || 'authenticated ejecutó carta_esfuerzos (' || v_u || '); ';
      exception when insufficient_privilege then null;
      end;
      begin
        perform carta_en_json(v_j1, '2026-11-16');
        txt := txt || 'authenticated ejecutó carta_en_json (' || v_u || '); ';
      exception when insufficient_privilege then null;
      end;
      begin
        perform carta_asistencia_dias(v_j1, '2026-01-01', '2026-12-31');
        txt := txt || 'authenticated ejecutó carta_asistencia_dias (' || v_u || '); ';
      exception when insufficient_privilege then null;
      end;
      perform set_config('role', v_rol_previo, true);
    end loop;
    perform set_config('role', 'anon', true);
    begin
      perform actualizar_mi_carta();
      txt := txt || 'anon ejecutó actualizar_mi_carta; ';
    exception when insufficient_privilege then null;
    end;
    begin
      perform carta_de_mis_jugadores(v_p1);
      txt := txt || 'anon ejecutó carta_de_mis_jugadores; ';
    exception when insufficient_privilege then null;
    end;
    begin
      perform 1 from carta_semana limit 1;
      txt := txt || 'anon leyó carta_semana; ';
    exception when insufficient_privilege then null;
    end;
    perform set_config('role', v_rol_previo, true);
    estados[8] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[8] := case when txt = '' then 'Ni authenticated ni anon leen, escriben o editan la tabla; las internas no se pueden ejecutar.' else txt end;


    /* ---------- 9: null a quien no es jugador; cada uno, lo suyo ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    foreach v_u in array array[v_p, v_o, v_c, v_f, v_s] loop
      perform set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
      if actualizar_mi_carta() is not null then txt := txt || 'actualizar_mi_carta no dio null (' || v_u || '); '; end if;
    end loop;
    -- Cada jugador recibe la suya: A la del fixture, D la suya (el 23/11 de D es el último que tiene).
    perform set_config('request.jwt.claims', json_build_object('sub', v_k3, 'role', 'authenticated')::text, true);
    v_res := actualizar_mi_carta();
    if (v_res->'actual'->'stats'->>'FIS')::integer <> 40 or (v_res->'actual'->'stats'->>'ACT')::integer <> 41 then
      txt := txt || 'D recibió ' || coalesce((v_res->'actual'->'stats')::text, 'null') || ' (esperaba ACT 41 y FIS 40); ';
    end if;
    perform set_config('request.jwt.claims', json_build_object('sub', v_k2, 'role', 'authenticated')::text, true);
    v_res := actualizar_mi_carta();
    if v_res->'actual'->'stats' <> '{"CON":40,"TEC":40,"TIR":40,"TAC":40,"FIS":40,"ACT":40}'::jsonb then
      txt := txt || 'B no recibió la inicial; ';
    end if;
    perform set_config('role', v_rol_previo, true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    -- Con la cuenta cerrada deja de ver su carta.
    update cuenta_jugador set hasta = now(), revocado_por = v_p where jugador_id = v_j2 and hasta is null;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_k2, 'role', 'authenticated')::text, true);
    if actualizar_mi_carta() is not null then txt := txt || 'con la cuenta cerrada actualizar_mi_carta no dio null; '; end if;
    perform set_config('role', v_rol_previo, true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    estados[9] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[9] := case when txt = '' then 'Profe, otro profe, coordinador, familia y cuenta sin vínculo: null; D y B reciben la suya; cuenta cerrada, null.' else txt end;


    /* ---------- 10: el profe lee la carta de sus chicos ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    v_res := carta_de_mis_jugadores(v_p1);
    perform set_config('role', v_rol_previo, true);
    if jsonb_typeof(v_res) is distinct from 'array' then
      txt := txt || 'el profe recibió ' || coalesce(v_res::text, 'null') || '; ';
    else
      -- A, D y E (E tiene filas guardadas a mano) con alguna semana; B (cuenta cerrada, sin filas) no.
      if jsonb_array_length(v_res) <> 3 then txt := txt || 'salieron ' || jsonb_array_length(v_res) || ' chicos (esperaba 3: A, D y E); '; end if;
      if exists (select 1 from jsonb_array_elements(v_res) e where e ? 'xp') then txt := txt || 'sale la xp; '; end if;
      if exists (select 1 from jsonb_array_elements(v_res) e
                 where (select array_agg(k order by k) from jsonb_object_keys(e) k)
                       <> array['calidad', 'division', 'edicion', 'jugadorId', 'lunes', 'ovr', 'stats']) then
        txt := txt || 'las claves no son jugadorId, lunes, stats, edicion, ovr, calidad y division; ';
      end if;
      if exists (select 1 from jsonb_array_elements(v_res) e where (e->>'jugadorId')::uuid = v_j2) then txt := txt || 'sale un chico sin filas; '; end if;
      if (select (e->>'lunes')::date from jsonb_array_elements(v_res) e where (e->>'jugadorId')::uuid = v_j1) < '2026-11-23' then
        txt := txt || 'la carta de A no es la actual; ';
      end if;
    end if;
    -- Otro profe (de otro plantel), coordinador puro, jugador, familia y cuenta sin vínculo: null.
    perform set_config('role', 'authenticated', true);
    foreach v_u in array array[v_o, v_c, v_k1, v_f, v_s] loop
      perform set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
      if carta_de_mis_jugadores(v_p1) is not null then txt := txt || 'carta_de_mis_jugadores no dio null (' || v_u || '); '; end if;
    end loop;
    perform set_config('role', v_rol_previo, true);
    -- Un chico que ya no está en el plantel no sale.
    update pertenencia set hasta = '2026-11-20' where jugador_id = v_j3 and plantel_id = v_p1;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    v_res := carta_de_mis_jugadores(v_p1);
    perform set_config('role', v_rol_previo, true);
    if exists (select 1 from jsonb_array_elements(v_res) e where (e->>'jugadorId')::uuid = v_j3) then
      txt := txt || 'sale un chico que se fue del plantel; ';
    end if;
    estados[10] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[10] := case when txt = '' then 'El profe ve la carta actual de A, D y E sin xp; otro profe, coordinador, jugador y familia, null; quien se fue no sale.' else txt end;


    /* ---------- 11: calidad y OVR ---------- */

    txt := '';
    for r in select * from (values
        (39, 'bronce', 1), (40, 'bronce', 1), (44, 'bronce', 1), (45, 'bronce', 2), (50, 'bronce', 3),
        (54, 'bronce', 3), (55, 'plata', 1), (59, 'plata', 2), (63, 'plata', 3), (67, 'oro', 1),
        (71, 'oro', 2), (75, 'oro', 3), (79, 'oro', 3), (80, 'club', null::integer), (89, 'club', null),
        (90, 'leyenda', null), (99, 'leyenda', null)) as e(ovr, calidad, division) loop
      v_res := carta_calidad(r.ovr);
      if v_res->>'calidad' <> r.calidad or (v_res->>'division')::integer is distinct from r.division then
        txt := txt || 'OVR ' || r.ovr || ' dio ' || v_res::text || '; ';
      end if;
    end loop;
    estados[11] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[11] := case when txt = '' then 'Cada corte (y el OVR de abajo) da su calidad y su división.' else txt end;

    raise exception using errcode = 'ZY001', message = 'fin';

  exception
    when sqlstate 'ZY001' then
      null;  -- salida normal: todo lo escrito arriba quedó deshecho
    when others then
      falla_setup := sqlerrm;
  end;

  perform set_config('role', v_rol_previo, true);

  if falla_setup is not null then
    insert into verificacion_carta values
      (0, 'SETUP', 'ERROR', falla_setup || '  (los casos que no llegaron a correr dicen "no corrió")');
  end if;

  for i in 1..11 loop
    insert into verificacion_carta values (i, nombres[i], estados[i], detalles[i]);
  end loop;
end $$;

select n as "#", caso, estado, detalle
from verificacion_carta
order by n;
