-- Verificación de 0080 (economía: catálogo, sobres, buffs, puntos con gastos).
--
-- CÓMO SE CORRE: después de aplicar 0080, como service role:
--   npx supabase db query --remote --yes -f tests/verificarEconomia.sql
-- (o pegado entero en el SQL Editor). LOS RESULTADOS SALEN COMO TABLA, una
-- fila por caso: OK, FALLA o "no corrió".
--
-- NO DEJA NADA. Crea dos cuentas de jugador sintéticas (ZZTEST, dominio
-- .invalid), P de prueba y N normal, dentro de un sub-bloque que al final se
-- deshace a propósito con un SQLSTATE reservado. Ningún dato real de ningún
-- menor entra ni sale de acá. Modelo: tests/verificarCuentaDePrueba.sql.
--
-- Pendiente: los sobres por hito (sobres_de_hitos) necesitan semanas de
-- carta_semana; se prueban a mano con la cuenta de prueba en la app.

drop table if exists verificacion_economia;
create temporary table verificacion_economia (
  n integer primary key, caso text, estado text, detalle text
);

do $$
declare
  v_club uuid := '20000000-0000-0000-0000-000000000001';
  v_rol_previo text := current_setting('role');
  h date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_l date := date_trunc('week', h::timestamp)::date;
  v_t uuid;
  v_pl uuid := gen_random_uuid();
  v_p  uuid := gen_random_uuid();   -- profe
  v_kp uuid := gen_random_uuid();   -- cuenta de P (prueba)
  v_kn uuid := gen_random_uuid();   -- cuenta de N (normal)
  v_jp uuid := gen_random_uuid();
  v_jn uuid := gen_random_uuid();
  v_s1 uuid := gen_random_uuid();
  v_s2 uuid := gen_random_uuid();
  v_s3 uuid := gen_random_uuid();
  v_res jsonb;
  v_res2 jsonb;
  n integer;
  txt text;
  f text;

  nombres text[] := array[
    '1. Catálogo: 149 ítems, legible por authenticated, 15 de mérito',
    '2. mi_coleccion: N sólo lo inicial y sin holo; P todo y con holo',
    '3. abrir_sobre: 3 premios sin mérito, guarda lo nuevo, la segunda vez yaAbierto',
    '4. Suerte Épica x2: abre con suerte y gasta un sobre del buff',
    '5. Repetidos: con todo ganado, 3 repetidos compensados en la libreta',
    '6. Prueba: abrir_sobre_de_prueba sortea sin escribir; N recibe null',
    '7. Puntos x2: un presente con el buff trae bonus_x2 y se va con él',
    '8. guardar_mi_vitrina: NO_EXISTE, NO_LO_TENES y guarda título, fondo de carta y holo',
    '9. Cerrado: sin grants, internas cerradas, sellos (sobre, mérito, protectores, compra)'
  ];
  estados  text[] := array_fill('no corrió'::text, array[9]);
  detalles text[] := array_fill(''::text, array[9]);
  falla_setup text := null;
begin
  begin
    /* ---------- setup, como service role ---------- */
    select temporada_id into v_t from plantel where club_id = v_club and categoria = 'U17M';
    if v_t is null then
      raise exception 'No encontré U17M en el club del piloto (de ahí saco la temporada).';
    end if;

    insert into plantel (id, club_id, temporada_id, categoria, categoria_codigo) values
      (v_pl, v_club, v_t, 'ZZTEST ECONOMIA', 'U17M');

    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_user_meta_data)
    select u.id, '00000000-0000-0000-0000-000000000000'::uuid, 'authenticated', 'authenticated',
           'zztest-economia-' || u.etiqueta || '@verificacion.invalid', now(), now(), now(),
           jsonb_build_object('nombre', 'ZZTEST Nombre ' || u.etiqueta)
    from (values (v_p, 'p'), (v_kp, 'kp'), (v_kn, 'kn')) as u(id, etiqueta);

    insert into miembro_club (user_id, club_id, es_entrenador, es_coordinador) values (v_p, v_club, true, false);
    insert into asignacion_plantel (miembro_club_user_id, miembro_club_club_id, plantel_id, origen) values (v_p, v_club, v_pl, 'manual');

    insert into jugador (id, club_id, nombre_clave, nombre_limpio) values
      (v_jp, v_club, 'ZZTEST ECONOMIA P', 'ZZTEST, ECONOMIA P'),
      (v_jn, v_club, 'ZZTEST ECONOMIA N', 'ZZTEST, ECONOMIA N');
    insert into pertenencia (club_id, jugador_id, plantel_id, temporada_id, desde) values
      (v_club, v_jp, v_pl, v_t, v_l - 70), (v_club, v_jn, v_pl, v_t, v_l - 70);
    insert into cuenta_jugador (user_id, club_id, jugador_id, aprobado_por) values
      (v_kp, v_club, v_jp, v_p), (v_kn, v_club, v_jn, v_p);

    insert into cuenta_de_prueba (jugador_id, club_id) values (v_jp, v_club);

    insert into sobre_jugador (id, club_id, jugador_id, calidad, origen, referencia) values
      (v_s1, v_club, v_jn, 'oro', 'tienda', 'zztest-1'),
      (v_s2, v_club, v_jn, 'bronce', 'tienda', 'zztest-2'),
      (v_s3, v_club, v_jn, 'leyenda', 'tienda', 'zztest-3');


    /* ---------- 1: catálogo ---------- */
    txt := '';
    -- 71 de 0080 más los 29 stickers de NBA de 0082.
    select count(*) into n from coleccionable;
    if n <> 149 then txt := txt || n || ' ítems (esperaba 149); '; end if;
    select count(*) into n from coleccionable where origen = 'merito';
    if n <> 15 then txt := txt || n || ' de mérito (esperaba 15); '; end if;
    if not has_any_column_privilege('authenticated', 'public.coleccionable', 'select') then txt := txt || 'authenticated no lee el catálogo; '; end if;
    if has_table_privilege('authenticated', 'public.coleccionable', 'insert') then txt := txt || 'authenticated escribe el catálogo; '; end if;
    estados[1] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[1] := case when txt = '' then '149 ítems (0084: +42, 0085: −6 y +13), 15 de mérito, sólo lectura.' else txt end;


    /* ---------- 2: mi_coleccion ---------- */
    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
    v_res := mi_coleccion();
    perform set_config('request.jwt.claims', json_build_object('sub', v_kp, 'role', 'authenticated')::text, true);
    v_res2 := mi_coleccion();
    perform set_config('role', v_rol_previo, true);
    if jsonb_array_length(v_res->'stickers') <> 24 or jsonb_array_length(v_res->'fondos') <> 2
       or jsonb_array_length(v_res->'fondosCarta') <> 2 or jsonb_array_length(v_res->'titulos') <> 0
       or jsonb_array_length(v_res->'holo') <> 0 then
      txt := txt || 'N: ' || v_res::text || '; ';
    end if;
    if v_res->'escenario' ? 'titulo' is not true then txt := txt || 'el escenario no trae titulo; '; end if;
    -- 109 stickers (0080 + 0082 + 0084 − 6 y + 13 de 0085; P, la cuenta de prueba, los tiene todos, también en holo).
    if jsonb_array_length(v_res2->'stickers') <> 109 or jsonb_array_length(v_res2->'titulos') <> 16
       or jsonb_array_length(v_res2->'holo') <> 109 then
      txt := txt || 'P: ' || v_res2::text || '; ';
    end if;
    estados[2] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[2] := case when txt = '' then 'N: 24 + 2 + 2, sin títulos ni holo. P: todo.' else txt end;


    /* ---------- 3: abrir_sobre ---------- */
    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
    v_res := abrir_sobre(v_s1);
    v_res2 := abrir_sobre(v_s1);
    perform set_config('role', v_rol_previo, true);
    if jsonb_array_length(v_res->'premios') <> 3 then txt := txt || 'no son 3: ' || coalesce(v_res::text, 'null') || '; '; end if;
    if (v_res->>'yaAbierto')::boolean is distinct from false then txt := txt || 'la primera dice yaAbierto; '; end if;
    if (v_res2->>'yaAbierto')::boolean is distinct from true or v_res2->'premios' <> v_res->'premios' then
      txt := txt || 'la segunda no devuelve lo mismo; ';
    end if;
    if exists (select 1 from jsonb_array_elements(v_res->'premios') e
               join coleccionable c on c.tipo = e->>'tipo' and c.id = e->>'id'
               where c.origen = 'merito') then
      txt := txt || 'salió algo de mérito; ';
    end if;
    select count(*) into n from coleccion_jugador where jugador_id = v_jn;
    if n <> (select count(*) from jsonb_array_elements(v_res->'premios') e where not (e->>'repetido')::boolean) then
      txt := txt || 'guardó ' || n || ' premios; ';
    end if;
    if (select abierto_en from sobre_jugador where id = v_s1) is null then txt := txt || 'el sobre quedó cerrado; '; end if;
    estados[3] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[3] := case when txt = '' then v_res->>'premios' else txt end;


    /* ---------- 4: suerte ---------- */
    txt := '';
    insert into buff_jugador (club_id, jugador_id, tipo, origen, referencia, desde, sobres_restantes)
    values (v_club, v_jn, 'suerte_epica_x2', 'tienda', 'zztest-suerte', h, 2);
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
    v_res := abrir_sobre(v_s2);
    v_res2 := mis_sobres();
    perform set_config('role', v_rol_previo, true);
    if (v_res->>'conSuerte')::boolean is distinct from true then txt := txt || 'abrió sin suerte; '; end if;
    if (v_res2->>'suerte')::integer is distinct from 1 then txt := txt || 'queda suerte ' || coalesce(v_res2->>'suerte', 'null') || '; '; end if;
    if jsonb_array_length(v_res2->'sinAbrir') <> 1 then txt := txt || 'sinAbrir: ' || (v_res2->'sinAbrir')::text || '; '; end if;
    if sobre_probabilidades('bronce', true) <> array[70, 20, 8, 2] then txt := txt || 'bronce con suerte: ' || sobre_probabilidades('bronce', true)::text || '; '; end if;
    if sobre_probabilidades('leyenda', true) <> array[0, 0, 60, 40] then txt := txt || 'leyenda con suerte: ' || sobre_probabilidades('leyenda', true)::text || '; '; end if;
    estados[4] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[4] := case when txt = '' then 'Con suerte; queda 1 sobre de suerte.' else txt end;


    /* ---------- 5: repetidos ---------- */
    txt := '';
    insert into coleccion_jugador (club_id, jugador_id, tipo, item_id, variante, origen)
    select v_club, v_jn, x.tipo, x.id, x.variante, 'sobre'
    from (
      select c.tipo, c.id, 'normal' as variante from coleccionable c where c.origen = 'sobre'
      union all
      select 'sticker', c.id, 'holo' from coleccionable c where c.tipo = 'sticker' and c.origen <> 'merito'
    ) x
    on conflict (jugador_id, tipo, item_id, variante) do nothing;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
    v_res := abrir_sobre(v_s3);
    perform set_config('role', v_rol_previo, true);
    if exists (select 1 from jsonb_array_elements(v_res->'premios') e where not (e->>'repetido')::boolean) then
      txt := txt || 'salió algo nuevo: ' || (v_res->'premios')::text || '; ';
    end if;
    select count(*) into n from movimiento_puntos where jugador_id = v_jn and motivo = 'duplicado' and referencia like v_s3::text || ':%';
    if n <> 3 then txt := txt || n || ' compensaciones (esperaba 3); '; end if;
    if (select sum(puntos) from movimiento_puntos where jugador_id = v_jn and referencia like v_s3::text || ':%')
       <> (select sum((e->>'puntos')::integer) from jsonb_array_elements(v_res->'premios') e) then
      txt := txt || 'los puntos no son los del contenido; ';
    end if;
    estados[5] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[5] := case when txt = '' then v_res->>'premios' else txt end;


    /* ---------- 6: prueba ---------- */
    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kp, 'role', 'authenticated')::text, true);
    v_res := abrir_sobre_de_prueba('leyenda', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
    v_res2 := abrir_sobre_de_prueba('leyenda', true);
    perform set_config('role', v_rol_previo, true);
    if jsonb_array_length(v_res->'premios') <> 3 or (v_res->>'dePrueba')::boolean is distinct from true then
      txt := txt || 'P: ' || coalesce(v_res::text, 'null') || '; ';
    end if;
    if v_res2 is not null then txt := txt || 'N abrió uno de prueba; '; end if;
    if exists (select 1 from coleccion_jugador where jugador_id = v_jp)
       or exists (select 1 from movimiento_puntos where jugador_id = v_jp)
       or exists (select 1 from sobre_jugador where jugador_id = v_jp) then
      txt := txt || 'quedó algo de P; ';
    end if;
    estados[6] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[6] := case when txt = '' then v_res->>'premios' else txt end;


    /* ---------- 7: puntos x2 ---------- */
    txt := '';
    insert into buff_jugador (club_id, jugador_id, tipo, origen, referencia, desde, hasta)
    values (v_club, v_jn, 'puntos_x2', 'tienda', 'zztest-x2', h - 1, h + 5);
    -- El sello pone creado_por = auth.uid(): como el profe.
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    insert into movimiento_puntos (club_id, jugador_id, fecha, motivo, referencia, puntos)
    values (v_club, v_jn, h, 'presente', 'zztest-presente', 5);
    select count(*) into n from movimiento_puntos
    where jugador_id = v_jn and motivo = 'bonus_x2' and referencia = 'presente:zztest-presente' and puntos = 5;
    if n <> 1 then txt := txt || 'sin bonus; '; end if;
    delete from movimiento_puntos where jugador_id = v_jn and motivo = 'presente' and referencia = 'zztest-presente';
    if exists (select 1 from movimiento_puntos where jugador_id = v_jn and motivo = 'bonus_x2') then txt := txt || 'el bonus quedó huérfano; '; end if;
    begin
      insert into movimiento_puntos (club_id, jugador_id, fecha, motivo, referencia, puntos)
      values (v_club, v_jn, h, 'bonus_x2', 'presente:no-existe', 5);
      txt := txt || 'aceptó un bonus sin original; ';
    exception when others then
      if sqlerrm <> 'PUNTOS_FUERA_DE_REGLA' then txt := txt || 'bonus suelto dio ' || sqlerrm || '; '; end if;
    end;
    estados[7] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[7] := case when txt = '' then 'bonus_x2 de 5, se borra con el presente.' else txt end;


    /* ---------- 8: guardar_mi_vitrina ---------- */
    txt := '';
    begin
      perform set_config('role', 'authenticated', true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
      v_res := guardar_mi_vitrina(null, null, '[]'::jsonb, 'no-existe', null);
      perform set_config('role', v_rol_previo, true);
      txt := txt || 'aceptó un título inexistente; ';
    exception when others then
      perform set_config('role', v_rol_previo, true);
      if sqlerrm <> 'NO_EXISTE' then txt := txt || 'inexistente dio ' || sqlerrm || '; '; end if;
    end;
    begin
      perform set_config('role', 'authenticated', true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
      v_res := guardar_mi_vitrina(null, null, '[]'::jsonb, 'capitan', null);
      perform set_config('role', v_rol_previo, true);
      txt := txt || 'puso un título de mérito que no tiene; ';
    exception when others then
      perform set_config('role', v_rol_previo, true);
      if sqlerrm <> 'NO_LO_TENES' then txt := txt || 'mérito dio ' || sqlerrm || '; '; end if;
    end;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
    v_res := guardar_mi_vitrina('tunel', null,
      '[{"instanceId": "n-1", "stickerId": "triple", "variante": "holo", "xPct": 10, "yPct": 10, "rotation": 0, "scale": 1, "zIndex": 1}]'::jsonb,
      'clutch', 'holograma');
    v_res2 := guardar_mi_escenario('parquet', null, '[]'::jsonb);
    perform set_config('role', v_rol_previo, true);
    if v_res->'escenario'->>'titulo' is distinct from 'clutch' or v_res->'escenario'->>'fondoCarta' is distinct from 'holograma'
       or v_res->'escenario'->'stickers'->0->>'variante' is distinct from 'holo' then
      txt := txt || 'no guardó: ' || coalesce(v_res->>'escenario', 'null') || '; ';
    end if;
    if v_res2->'escenario'->>'titulo' is distinct from 'clutch' then txt := txt || 'guardar_mi_escenario borró el título; '; end if;
    estados[8] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[8] := case when txt = '' then 'Errores con código; título, fondo de carta y holo guardados.' else txt end;


    /* ---------- 9: cerrado y sellos ---------- */
    txt := '';
    foreach f in array array['coleccion_jugador', 'sobre_jugador', 'compra', 'buff_jugador', 'protector_racha'] loop
      if has_table_privilege('authenticated', 'public.' || f, 'select') or has_table_privilege('authenticated', 'public.' || f, 'insert')
         or has_table_privilege('anon', 'public.' || f, 'select') then
        txt := txt || f || ' tiene grants; ';
      end if;
    end loop;
    foreach f in array array['sobre_sortear(uuid, text, boolean, boolean)', 'sobre_pool(uuid, text, boolean)',
                             'sobres_de_hitos(uuid)', 'puntos_validos(uuid, text, text, integer)', 'tiene_holo(uuid, text)'] loop
      if has_function_privilege('authenticated', 'public.' || f, 'execute') then txt := txt || f || ' se puede ejecutar; '; end if;
    end loop;
    begin
      update sobre_jugador set calidad = 'leyenda' where id = v_s1;
      txt := txt || 'dejó editar un sobre abierto; ';
    exception when others then
      if sqlerrm <> 'SOBRE_INMUTABLE' then txt := txt || 'editar sobre dio ' || sqlerrm || '; '; end if;
    end;
    begin
      insert into coleccion_jugador (club_id, jugador_id, tipo, item_id, origen) values (v_club, v_jn, 'titulo', 'capitan', 'sobre');
      txt := txt || 'un mérito entró como sobre; ';
    exception when others then
      if sqlerrm <> 'ORIGEN_FUERA_DE_REGLA' then txt := txt || 'mérito dio ' || sqlerrm || '; '; end if;
    end;
    insert into protector_racha (club_id, jugador_id, origen, referencia) values
      (v_club, v_jn, 'tienda', 'zztest-p1'), (v_club, v_jn, 'tienda', 'zztest-p2');
    begin
      insert into protector_racha (club_id, jugador_id, origen, referencia) values (v_club, v_jn, 'tienda', 'zztest-p3');
      txt := txt || 'dejó guardar un tercer protector; ';
    exception when others then
      if sqlerrm <> 'TOPE_DE_PROTECTORES' then txt := txt || 'tercer protector dio ' || sqlerrm || '; '; end if;
    end;
    insert into compra (id, club_id, jugador_id, articulo_tipo, articulo_id, precio)
    values (v_s1, v_club, v_jn, 'sobre', 'oro', 150);
    begin
      insert into movimiento_puntos (club_id, jugador_id, fecha, motivo, referencia, puntos)
      values (v_club, v_jn, h, 'compra', v_s1::text, -10);
      txt := txt || 'aceptó una compra con otro precio; ';
    exception when others then
      if sqlerrm <> 'PUNTOS_FUERA_DE_REGLA' then txt := txt || 'compra dio ' || sqlerrm || '; '; end if;
    end;
    insert into movimiento_puntos (club_id, jugador_id, fecha, motivo, referencia, puntos)
    values (v_club, v_jn, h, 'compra', v_s1::text, -150);
    estados[9] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[9] := case when txt = '' then 'Cerradas; SOBRE_INMUTABLE, ORIGEN_FUERA_DE_REGLA, TOPE_DE_PROTECTORES, PUNTOS_FUERA_DE_REGLA.' else txt end;

    raise exception using errcode = 'ZY001', message = 'fin';
  exception
    when sqlstate 'ZY001' then
      null;  -- salida normal: todo lo escrito arriba quedó deshecho
    when others then
      falla_setup := sqlerrm;
  end;

  perform set_config('role', v_rol_previo, true);

  if falla_setup is not null then
    insert into verificacion_economia values
      (0, 'SETUP', 'ERROR', falla_setup || '  (los casos que no llegaron a correr dicen "no corrió")');
  end if;
  for i in 1..9 loop
    insert into verificacion_economia values (i, nombres[i], estados[i], detalles[i]);
  end loop;
end $$;

select n as "#", caso, estado, detalle
from verificacion_economia
order by n;
