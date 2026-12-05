-- Verificación de 0083 (el protector de racha, aplicado).
--
-- CÓMO SE CORRE: después de aplicar 0083, como service role:
--   npx supabase db query --remote --yes -f tests/verificarProtector.sql
-- (o pegado entero en el SQL Editor). En la base local:
--   docker exec -i <contenedor supabase_db_...> psql -U postgres -d postgres -q < tests/verificarProtector.sql
-- LOS RESULTADOS SALEN COMO TABLA, una fila por caso: OK, FALLA o "no corrió".
--
-- NO DEJA NADA. Crea cuentas de jugador sintéticas (ZZTEST, dominio .invalid),
-- P de prueba y N normal, dentro de un sub-bloque que al final se deshace a
-- propósito con un SQLSTATE reservado. Ningún dato real de ningún menor entra
-- ni sale de acá. Modelo: tests/verificarTienda.sql.
--
-- La asistencia de N (h = hoy en Argentina):
--   h-16 … h-8 presente (8), salvo h-9 ausente y ya cubierta · h-7 sin tomar
--   h-6 ausente · h-5, h-4 presente · h-3 justificada · h-2, h-1 presente
--   · h sin tomar
-- Sin protector la racha de hoy es 2. Cubriendo h-6, h-4 llega a 10 (puntos de
-- racha en el momento); cubriendo también h-3, la racha es 12.

drop table if exists verificacion_protector;
create temporary table verificacion_protector (
  n integer primary key, caso text, estado text, detalle text
);

do $$
declare
  v_club uuid := '20000000-0000-0000-0000-000000000001';
  v_rol_previo text := current_setting('role');
  h date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_lunes date := date_trunc('week', ((now() at time zone 'America/Argentina/Buenos_Aires')::date - 1)::timestamp)::date;
  v_t uuid;
  v_pl uuid := gen_random_uuid();
  v_p  uuid := gen_random_uuid();   -- profe
  v_kp uuid := gen_random_uuid();   -- cuenta de P (prueba)
  v_kn uuid := gen_random_uuid();   -- cuenta de N (normal)
  v_jp uuid := gen_random_uuid();
  v_jn uuid := gen_random_uuid();
  v_ent uuid;
  v_res jsonb;
  v_res2 jsonb;
  v_edicion_antes text;
  v_racha integer;
  n integer;
  txt text;
  esperado text;
  f date;

  nombres text[] := array[
    '1. tienda_estado: faltasCubribles = las faltas de los últimos 7 días (sin la de h-9 ni la sin tomar)',
    '2. Errores antes de escribir: FECHA_INVALIDA, NO_HAY_FALTA, SIN_PROTECTOR',
    '3. Usar: gasta uno y queda el otro; YA_CUBIERTO; deja de ser cubrible',
    '4. Racha: el día cubierto no corta ni suma; puntos de racha del 10 en el momento, sin duplicar',
    '5. La falta sigue siendo falta: carta_asistencia_dias y mi_asistencia (vino false, cubierto true)',
    '6. Edición: «En llamas» con las dos faltas cubiertas',
    '7. Prueba: valida fecha y falta y no escribe nada',
    '8. Cerrado: internas sin permiso, RPC sólo authenticated, un día cubierto una vez, no-jugador null'
  ];
  estados  text[] := array_fill('no corrió'::text, array[8]);
  detalles text[] := array_fill(''::text, array[8]);
  falla_setup text := null;
begin
  begin
    /* ---------- setup, como service role ---------- */
    select temporada_id into v_t from plantel where club_id = v_club and categoria = 'U17M';
    if v_t is null then
      raise exception 'No encontré U17M en el club del piloto (de ahí saco la temporada).';
    end if;

    insert into plantel (id, club_id, temporada_id, categoria, categoria_codigo) values
      (v_pl, v_club, v_t, 'ZZTEST PROTECTOR', 'U17M');

    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_user_meta_data)
    select u.id, '00000000-0000-0000-0000-000000000000'::uuid, 'authenticated', 'authenticated',
           'zztest-protector-' || u.etiqueta || '@verificacion.invalid', now(), now(), now(),
           jsonb_build_object('nombre', 'ZZTEST Nombre ' || u.etiqueta)
    from (values (v_p, 'p'), (v_kp, 'kp'), (v_kn, 'kn')) as u(id, etiqueta);

    insert into miembro_club (user_id, club_id, es_entrenador, es_coordinador) values (v_p, v_club, true, false);
    insert into asignacion_plantel (miembro_club_user_id, miembro_club_club_id, plantel_id, origen) values (v_p, v_club, v_pl, 'manual');

    insert into jugador (id, club_id, nombre_clave, nombre_limpio) values
      (v_jp, v_club, 'ZZTEST PROTECTOR P', 'ZZTEST, PROTECTOR P'),
      (v_jn, v_club, 'ZZTEST PROTECTOR N', 'ZZTEST, PROTECTOR N');
    insert into pertenencia (club_id, jugador_id, plantel_id, temporada_id, desde) values
      (v_club, v_jp, v_pl, v_t, h - 60), (v_club, v_jn, v_pl, v_t, h - 60);
    insert into cuenta_jugador (user_id, club_id, jugador_id, aprobado_por) values
      (v_kp, v_club, v_jp, v_p), (v_kn, v_club, v_jn, v_p);
    insert into cuenta_de_prueba (jugador_id, club_id) values (v_jp, v_club);

    -- Los sellos de autoría leen auth.uid(): la asistencia se carga como el profe.
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    for k in 1..16 loop
      insert into entrenamiento (club_id, plantel_id, fecha) values (v_club, v_pl, h - k) returning id into v_ent;
      if k = 7 then
        continue;  -- sin tomar
      end if;
      insert into asistencia (entrenamiento_id, jugador_id, club_id, estado) values
        (v_ent, v_jn, v_club, case k when 6 then 'ausente' when 3 then 'justificada' else 'presente' end);
      if k in (2, 9) then
        insert into asistencia (entrenamiento_id, jugador_id, club_id, estado) values (v_ent, v_jp, v_club, 'ausente');
      end if;
    end loop;
    -- Una falta de hace 9 días para N: fuera de la semana.
    update asistencia set estado = 'ausente'
    where jugador_id = v_jn and entrenamiento_id = (select id from entrenamiento where plantel_id = v_pl and fecha = h - 9);

    -- La falta de h-9 queda fuera de la ventana: se cubre a mano (como service
    -- role) para que la cuenta del caso 4 sea la del encabezado: 8 presentes
    -- antes de h-6.
    insert into protector_racha (club_id, jugador_id, origen, referencia) values (v_club, v_jn, 'tienda', 'zztest-0');
    update protector_racha set usado_en = h - 9 where jugador_id = v_jn and referencia = 'zztest-0';


    /* ---------- 1: faltas cubribles ---------- */
    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
    v_res := tienda_estado();
    perform set_config('role', v_rol_previo, true);
    if v_res->'faltasCubribles' <> jsonb_build_array(h - 6, h - 3) then
      txt := txt || 'faltasCubribles ' || (v_res->'faltasCubribles')::text || '; ';
    end if;
    if (v_res->>'protectores')::integer <> 0 then txt := txt || 'protectores ' || (v_res->>'protectores') || '; '; end if;
    estados[1] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[1] := case when txt = '' then (v_res->'faltasCubribles')::text else txt end;


    /* ---------- 2: errores ---------- */
    txt := '';
    foreach f in array array[null, h + 1, h - 7, h - 1, h - 6]::date[] loop
      begin
        perform set_config('role', 'authenticated', true);
        perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
        v_res := usar_protector(f);
        perform set_config('role', v_rol_previo, true);
        txt := txt || coalesce(f::text, 'null') || ' no dio error; ';
      exception when others then
        perform set_config('role', v_rol_previo, true);
        -- El esperado va aparte: el THEN de un CASE dentro del IF cortaría la condición.
        esperado := case when f is null or f > h or f = h - 7 then 'FECHA_INVALIDA'
                         when f = h - 1 then 'NO_HAY_FALTA'
                         else 'SIN_PROTECTOR' end;
        if sqlerrm <> esperado then
          txt := txt || coalesce(f::text, 'null') || ' dio ' || sqlerrm || '; ';
        end if;
      end;
    end loop;
    -- Un día de la ventana sin tomar no es falta: hoy, con práctica sin asistencia.
    insert into entrenamiento (club_id, plantel_id, fecha) values (v_club, v_pl, h);
    begin
      perform set_config('role', 'authenticated', true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
      v_res := usar_protector(h);
      perform set_config('role', v_rol_previo, true);
      txt := txt || 'un día sin tomar no dio error; ';
    exception when others then
      perform set_config('role', v_rol_previo, true);
      if sqlerrm <> 'NO_HAY_FALTA' then txt := txt || 'día sin tomar dio ' || sqlerrm || '; '; end if;
    end;
    if exists (select 1 from movimiento_puntos where jugador_id = v_jn)
       or (select count(*) from protector_racha where jugador_id = v_jn) <> 1 then
      txt := txt || 'quedó algo escrito; ';
    end if;
    estados[2] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[2] := case when txt = '' then 'FECHA_INVALIDA (null, mañana, h-7), NO_HAY_FALTA (presente, sin tomar), SIN_PROTECTOR.' else txt end;


    /* ---------- 3: usar ---------- */
    txt := '';
    insert into protector_racha (club_id, jugador_id, origen, referencia) values (v_club, v_jn, 'tienda', 'zztest-1');
    insert into protector_racha (club_id, jugador_id, origen, referencia) values (v_club, v_jn, 'ruleta', 'zztest-2');
    select racha into v_racha from puntos_rachas(v_jn, h) order by fecha desc limit 1;
    if v_racha <> 2 then txt := txt || 'racha antes ' || v_racha || '; '; end if;
    v_edicion_antes := carta_edicion(v_jn, v_lunes);
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
    v_res := usar_protector(h - 6);
    v_res2 := tienda_estado();
    perform set_config('role', v_rol_previo, true);
    if (v_res->>'protectores')::integer <> 1 or (v_res->>'dePrueba')::boolean or (v_res->>'fecha')::date <> h - 6 then
      txt := txt || 'respuesta ' || v_res::text || '; ';
    end if;
    -- Los dos se crearon en esta transacción (mismo creado_en): sólo se puede
    -- ver que gasta uno y deja el otro.
    if (select count(*) from protector_racha where jugador_id = v_jn and referencia in ('zztest-1', 'zztest-2') and usado_en = h - 6) <> 1
       or (select count(*) from protector_racha where jugador_id = v_jn and referencia in ('zztest-1', 'zztest-2') and usado_en is null) <> 1 then
      txt := txt || 'no gastó uno solo; ';
    end if;
    if v_res2->'faltasCubribles' <> jsonb_build_array(h - 3) or (v_res2->>'protectores')::integer <> 1 then
      txt := txt || 'tienda después ' || (v_res2->'faltasCubribles')::text || ' ' || (v_res2->>'protectores') || '; ';
    end if;
    begin
      perform set_config('role', 'authenticated', true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
      v_res2 := usar_protector(h - 6);
      perform set_config('role', v_rol_previo, true);
      txt := txt || 'cubrió dos veces; ';
    exception when others then
      perform set_config('role', v_rol_previo, true);
      if sqlerrm <> 'YA_CUBIERTO' then txt := txt || 'repetido dio ' || sqlerrm || '; '; end if;
    end;
    estados[3] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[3] := case when txt = '' then v_res::text else txt end;


    /* ---------- 4: racha y puntos ---------- */
    txt := '';
    if (select racha from puntos_rachas(v_jn, h) where fecha = h - 4) <> 10 then
      txt := txt || 'h-4 no llegó a 10: ' || coalesce((select racha from puntos_rachas(v_jn, h) where fecha = h - 4)::text, 'null') || '; ';
    end if;
    if exists (select 1 from puntos_rachas(v_jn, h) where fecha = h - 6) then
      txt := txt || 'el día cubierto sumó a la racha; ';
    end if;
    if (v_res->>'puntos')::integer <> puntos_por_motivo('racha')
       or (select count(*) from movimiento_puntos where jugador_id = v_jn and motivo = 'racha') <> 1
       or not exists (select 1 from movimiento_puntos where jugador_id = v_jn and motivo = 'racha' and fecha = h - 4)
       or exists (select 1 from movimiento_puntos where jugador_id = v_jn and motivo <> 'racha') then
      txt := txt || 'puntos: ' || (v_res->>'puntos') || ' / '
             || (select string_agg(motivo || ' ' || fecha, ', ') from movimiento_puntos where jugador_id = v_jn) || '; ';
    end if;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
    v_res := usar_protector(h - 3);
    perform set_config('role', v_rol_previo, true);
    select racha into v_racha from puntos_rachas(v_jn, h) order by fecha desc limit 1;
    if v_racha <> 12 then txt := txt || 'racha con las dos cubiertas ' || v_racha || '; '; end if;
    if (v_res->>'puntos')::integer <> 0 or (v_res->>'protectores')::integer <> 0
       or (select count(*) from movimiento_puntos where jugador_id = v_jn and motivo = 'racha') <> 1 then
      txt := txt || 'segunda cobertura: ' || v_res::text || '; ';
    end if;
    -- Lo que acreditaría el profe después no duplica el 10.
    perform puntos_acreditar(v_pl, h - 1);
    if (select count(*) from movimiento_puntos where jugador_id = v_jn and motivo = 'racha' and fecha = h - 4) <> 1 then
      txt := txt || 'puntos_acreditar duplicó el 10; ';
    end if;
    estados[4] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[4] := case when txt = '' then 'Racha 2 -> 12; +' || puntos_por_motivo('racha') || ' de racha en h-4, una vez.' else txt end;


    /* ---------- 5: la falta sigue siendo falta ---------- */
    txt := '';
    if (select vino from carta_asistencia_dias(v_jn, h - 6, h - 6)) is distinct from false
       or (select vino from racha_dias(v_jn, h - 6, h - 6)) is not null then
      txt := txt || 'carta_asistencia_dias o racha_dias de h-6 fuera de regla; ';
    end if;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
    v_res := mi_asistencia();
    perform set_config('role', v_rol_previo, true);
    if (select count(*) from jsonb_array_elements(v_res) e where (e->>'cubierto')::boolean) <> 3
       or exists (select 1 from jsonb_array_elements(v_res) e
                  where (e->>'cubierto')::boolean and ((e->>'vino')::boolean is distinct from false
                        or (e->>'fecha')::date not in (h - 9, h - 6, h - 3)))
       or exists (select 1 from jsonb_array_elements(v_res) e where e->'cubierto' is null) then
      txt := txt || 'mi_asistencia: ' || v_res::text || '; ';
    end if;
    estados[5] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[5] := case when txt = '' then 'vino false y cubierto true en h-9, h-6 y h-3.' else txt end;


    /* ---------- 6: edición ---------- */
    txt := '';
    if v_edicion_antes is not distinct from 'en_llamas' then txt := txt || 'ya era en_llamas sin protector; '; end if;
    if carta_edicion(v_jn, v_lunes) is distinct from 'en_llamas' then
      txt := txt || 'edición con las dos cubiertas: ' || coalesce(carta_edicion(v_jn, v_lunes), 'null') || '; ';
    end if;
    estados[6] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[6] := case when txt = '' then coalesce(v_edicion_antes, 'null') || ' -> en_llamas' else txt end;


    /* ---------- 7: prueba ---------- */
    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kp, 'role', 'authenticated')::text, true);
    v_res := usar_protector(h - 2);
    v_res2 := tienda_estado();
    perform set_config('role', v_rol_previo, true);
    if (v_res->>'dePrueba')::boolean is distinct from true then txt := txt || 'respuesta ' || v_res::text || '; '; end if;
    if v_res2->'faltasCubribles' <> jsonb_build_array(h - 2) then
      txt := txt || 'faltasCubribles de P ' || (v_res2->'faltasCubribles')::text || '; ';
    end if;
    begin
      perform set_config('role', 'authenticated', true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_kp, 'role', 'authenticated')::text, true);
      v_res := usar_protector(h - 1);
      perform set_config('role', v_rol_previo, true);
      txt := txt || 'P cubrió un día sin falta; ';
    exception when others then
      perform set_config('role', v_rol_previo, true);
      if sqlerrm <> 'NO_HAY_FALTA' then txt := txt || 'P sin falta dio ' || sqlerrm || '; '; end if;
    end;
    if exists (select 1 from protector_racha where jugador_id = v_jp) or exists (select 1 from movimiento_puntos where jugador_id = v_jp) then
      txt := txt || 'P escribió; ';
    end if;
    estados[7] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[7] := case when txt = '' then 'dePrueba sin escribir; NO_HAY_FALTA igual.' else txt end;


    /* ---------- 8: cerrado ---------- */
    txt := '';
    if has_function_privilege('authenticated', 'racha_dias(uuid, date, date)', 'execute')
       or has_function_privilege('authenticated', 'protector_faltas_cubribles(uuid, date)', 'execute')
       or has_function_privilege('authenticated', 'puntos_rachas(uuid, date)', 'execute')
       or has_function_privilege('anon', 'usar_protector(date)', 'execute')
       or not has_function_privilege('authenticated', 'usar_protector(date)', 'execute')
       or not has_function_privilege('authenticated', 'mi_asistencia()', 'execute')
       or not has_function_privilege('authenticated', 'tienda_estado()', 'execute') then
      txt := txt || 'permisos fuera de regla; ';
    end if;
    if has_table_privilege('authenticated', 'protector_racha', 'select')
       or has_table_privilege('authenticated', 'protector_racha', 'update') then
      txt := txt || 'protector_racha abierta; ';
    end if;
    insert into protector_racha (club_id, jugador_id, origen, referencia) values (v_club, v_jn, 'tienda', 'zztest-3');
    begin
      update protector_racha set usado_en = h - 6 where jugador_id = v_jn and referencia = 'zztest-3';
      txt := txt || 'dos protectores en el mismo día; ';
    exception when unique_violation then null;
    when others then txt := txt || 'mismo día dio ' || sqlerrm || '; ';
    end;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    v_res := usar_protector(h - 2);
    perform set_config('role', v_rol_previo, true);
    if v_res is not null then txt := txt || 'el profe usó un protector; '; end if;
    estados[8] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[8] := case when txt = '' then 'Internas cerradas; índice único por día (23505); el profe recibe null.' else txt end;

    raise exception using errcode = 'ZY001', message = 'fin';
  exception
    when sqlstate 'ZY001' then
      null;  -- salida normal: todo lo escrito arriba quedó deshecho
    when others then
      falla_setup := sqlerrm;
  end;

  perform set_config('role', v_rol_previo, true);

  if falla_setup is not null then
    insert into verificacion_protector values
      (0, 'SETUP', 'ERROR', falla_setup || '  (los casos que no llegaron a correr dicen "no corrió")');
  end if;
  for i in 1..8 loop
    insert into verificacion_protector values (i, nombres[i], estados[i], detalles[i]);
  end loop;
end $$;

select n as "#", caso, estado, detalle
from verificacion_protector
order by n;
