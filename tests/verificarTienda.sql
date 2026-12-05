-- Verificación de 0081 (ruleta v2 y Tienda semanal).
--
-- CÓMO SE CORRE: después de aplicar 0081, como service role:
--   npx supabase db query --remote --yes -f tests/verificarTienda.sql
-- (o pegado entero en el SQL Editor). En la base local:
--   docker exec -i <contenedor supabase_db_...> psql -U postgres -d postgres -q < tests/verificarTienda.sql
-- LOS RESULTADOS SALEN COMO TABLA, una fila por caso: OK, FALLA o "no corrió".
--
-- NO DEJA NADA. Crea cuentas de jugador sintéticas (ZZTEST, dominio .invalid),
-- P de prueba y N normal, dentro de un sub-bloque que al final se deshace a
-- propósito con un SQLSTATE reservado. Ningún dato real de ningún menor entra
-- ni sale de acá. Modelo: tests/verificarEconomia.sql.
--
-- La ruleta sortea con random(): el caso 8 fija la semilla (setseed) y gira 40
-- semanas pasadas, así es reproducible.

drop table if exists verificacion_tienda;
create temporary table verificacion_tienda (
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
  v_ent uuid;
  v_res jsonb;
  v_res2 jsonb;
  v_rot jsonb;
  v_id text;
  v_holo text;
  v_saldo integer;
  n integer;
  m integer;
  txt text;
  f text;

  nombres text[] := array[
    '1. tienda_estado: saldo, 4 lugares de origen sobre con precio, 5 sobres, protector, cierraEn; no-jugador null',
    '2. Rotación: la misma para todos, estable en la semana aunque compre (loTenes)',
    '3. comprar sin saldo: SALDO_INSUFICIENTE y no escribe nada',
    '4. comprar un sobre: compra, movimiento negativo y sobre cerrado de la Tienda',
    '5. Protectores: dos se compran, el tercero TOPE_DE_PROTECTORES',
    '6. Ítems: compra el sticker y el holo; YA_LO_TENES, FUERA_DE_ROTACION, NO_EXISTE',
    '7. Prueba: compra a costo 0 sin escribir; rotación entera sin loTenes',
    '8. Ruleta v2: cada premio es de su gajo y se otorga; protector con 2 y rotación sin nada dan +10',
    '9. girar_ruleta_de_prueba: fuerza cada gajo sin escribir; fuera de rango NO_EXISTE; N recibe null',
    '10. Cerrado: internas cerradas, RPC sólo authenticated, ítem único en giro_semanal, sello v2'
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
      (v_pl, v_club, v_t, 'ZZTEST TIENDA', 'U17M');

    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_user_meta_data)
    select u.id, '00000000-0000-0000-0000-000000000000'::uuid, 'authenticated', 'authenticated',
           'zztest-tienda-' || u.etiqueta || '@verificacion.invalid', now(), now(), now(),
           jsonb_build_object('nombre', 'ZZTEST Nombre ' || u.etiqueta)
    from (values (v_p, 'p'), (v_kp, 'kp'), (v_kn, 'kn')) as u(id, etiqueta);

    insert into miembro_club (user_id, club_id, es_entrenador, es_coordinador) values (v_p, v_club, true, false);
    insert into asignacion_plantel (miembro_club_user_id, miembro_club_club_id, plantel_id, origen) values (v_p, v_club, v_pl, 'manual');

    insert into jugador (id, club_id, nombre_clave, nombre_limpio) values
      (v_jp, v_club, 'ZZTEST TIENDA P', 'ZZTEST, TIENDA P'),
      (v_jn, v_club, 'ZZTEST TIENDA N', 'ZZTEST, TIENDA N');
    insert into pertenencia (club_id, jugador_id, plantel_id, temporada_id, desde) values
      (v_club, v_jp, v_pl, v_t, v_l - 7 * 45), (v_club, v_jn, v_pl, v_t, v_l - 7 * 45);
    insert into cuenta_jugador (user_id, club_id, jugador_id, aprobado_por) values
      (v_kp, v_club, v_jp, v_p), (v_kn, v_club, v_jn, v_p);

    insert into cuenta_de_prueba (jugador_id, club_id) values (v_jp, v_club);

    -- Los sellos de autoría leen auth.uid(): asistencia y puntos se cargan como el profe.
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    -- N: presente lunes, martes y miércoles de las semanas 1 a 40 (para la ruleta del caso 8).
    for k in 1..40 loop
      for d in 0..2 loop
        insert into entrenamiento (club_id, plantel_id, fecha) values (v_club, v_pl, v_l - 7 * k + d) returning id into v_ent;
        insert into asistencia (entrenamiento_id, jugador_id, club_id, estado) values (v_ent, v_jn, v_club, 'presente');
      end loop;
    end loop;


    /* ---------- 1: tienda_estado ---------- */
    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
    v_res := tienda_estado();
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    v_res2 := tienda_estado();
    perform set_config('role', v_rol_previo, true);
    if v_res2 is not null then txt := txt || 'el profe recibió la Tienda; '; end if;
    if (v_res->>'saldo')::integer <> 0 or (v_res->>'protectores')::integer <> 0 or (v_res->>'maxProtectores')::integer <> 2
       or (v_res->>'sobresSinAbrir')::integer <> 0 or jsonb_array_length(v_res->'buffs') <> 0
       or (v_res->>'dePrueba')::boolean is distinct from false then
      txt := txt || 'cabecera: ' || v_res::text || '; ';
    end if;
    if jsonb_array_length(v_res->'rotacion') <> 4 then txt := txt || 'rotación: ' || (v_res->'rotacion')::text || '; '; end if;
    if exists (select 1 from jsonb_array_elements(v_res->'rotacion') e
               left join coleccionable c on c.tipo = e->>'tipo' and c.id = e->>'id'
               where c.origen is distinct from 'sobre'
                  or (e->>'precio')::integer is distinct from economia_precio(e->>'tipo', e->>'id', e->>'variante')
                  or (e->>'loTenes')::boolean) then
      txt := txt || 'un lugar fuera de regla: ' || (v_res->'rotacion')::text || '; ';
    end if;
    if (select array_agg(e->>'tipo' order by o) from jsonb_array_elements(v_res->'rotacion') with ordinality x(e, o))
       not in (array['fondo', 'titulo', 'sticker', 'sticker'], array['fondo_carta', 'titulo', 'sticker', 'sticker'])
       or v_res->'rotacion'->3->>'variante' <> 'holo' then
      txt := txt || 'orden de los lugares: ' || (v_res->'rotacion')::text || '; ';
    end if;
    if v_res->'sobres' <> '[{"calidad": "bronce", "precio": 40}, {"calidad": "plata", "precio": 80}, {"calidad": "oro", "precio": 150},
                          {"calidad": "club", "precio": 260}, {"calidad": "leyenda", "precio": 450}]'::jsonb
       or v_res->'protector' <> '{"precio": 60, "max": 2}'::jsonb then
      txt := txt || 'precios: ' || (v_res->'sobres')::text || (v_res->'protector')::text || '; ';
    end if;
    if (v_res->>'cierraEn')::timestamptz <> ((v_l + 7)::timestamp at time zone 'America/Argentina/Buenos_Aires') then
      txt := txt || 'cierraEn ' || (v_res->>'cierraEn') || '; ';
    end if;
    v_rot := v_res->'rotacion';
    estados[1] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[1] := case when txt = '' then (v_res->'rotacion')::text else txt end;


    /* ---------- 2: rotación estable ---------- */
    txt := '';
    if (select jsonb_agg(jsonb_build_object('tipo', r.tipo, 'id', r.id, 'variante', r.variante) order by r.lugar)
        from tienda_rotacion(v_jp, v_l) r)
       is distinct from (select jsonb_agg(jsonb_build_object('tipo', e->>'tipo', 'id', e->>'id', 'variante', e->>'variante'))
                         from jsonb_array_elements(v_rot) e) then
      txt := txt || 'P (sin filtro) y N (sin nada) no ven lo mismo; ';
    end if;
    if (select jsonb_agg(r.id order by r.lugar) from tienda_rotacion(v_jn, v_l - 7) r)
       = (select jsonb_agg(e->>'id') from jsonb_array_elements(v_rot) e)
       and (select jsonb_agg(r.id order by r.lugar) from tienda_rotacion(v_jn, v_l - 14) r)
       = (select jsonb_agg(e->>'id') from jsonb_array_elements(v_rot) e) then
      txt := txt || 'tres semanas con la misma rotación; ';
    end if;
    detalles[2] := txt;  -- se completa en el caso 6, después de comprar


    /* ---------- 3: sin saldo ---------- */
    txt := '';
    begin
      perform set_config('role', 'authenticated', true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
      v_res := comprar('sobre', 'bronce');
      perform set_config('role', v_rol_previo, true);
      txt := txt || 'compró sin saldo; ';
    exception when others then
      perform set_config('role', v_rol_previo, true);
      if sqlerrm <> 'SALDO_INSUFICIENTE' then txt := txt || 'sin saldo dio ' || sqlerrm || '; '; end if;
    end;
    if exists (select 1 from compra where jugador_id = v_jn) or exists (select 1 from movimiento_puntos where jugador_id = v_jn)
       or exists (select 1 from sobre_jugador where jugador_id = v_jn) then
      txt := txt || 'quedó algo escrito; ';
    end if;
    estados[3] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[3] := case when txt = '' then 'SALDO_INSUFICIENTE, nada escrito.' else txt end;


    /* ---------- 4: comprar un sobre ---------- */
    txt := '';
    -- 600 puntos para N: 40 movimientos de ruleta de 15 (referencias que no son lunes).
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    insert into movimiento_puntos (club_id, jugador_id, fecha, motivo, referencia, puntos)
    select v_club, v_jn, h, 'ruleta', 'zztest-' || g, 15 from generate_series(1, 40) g;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
    v_res := comprar('sobre', 'bronce');
    v_res2 := mis_sobres();
    perform set_config('role', v_rol_previo, true);
    if (v_res->>'precio')::integer <> 40 or (v_res->>'saldo')::integer <> 560 or v_res->>'sobre' is null then
      txt := txt || 'devolvió ' || coalesce(v_res::text, 'null') || '; ';
    end if;
    if not exists (select 1 from compra c join movimiento_puntos m on m.referencia = c.id::text and m.motivo = 'compra'
                   where c.jugador_id = v_jn and c.articulo_tipo = 'sobre' and c.articulo_id = 'bronce' and c.precio = 40 and m.puntos = -40) then
      txt := txt || 'sin compra o sin movimiento -40; ';
    end if;
    if not exists (select 1 from sobre_jugador s where s.id = (v_res->>'sobre')::uuid and s.origen = 'tienda'
                     and s.calidad = 'bronce' and s.abierto_en is null) then
      txt := txt || 'sin sobre cerrado de la Tienda; ';
    end if;
    if jsonb_array_length(v_res2->'sinAbrir') <> 1 then txt := txt || 'mis_sobres: ' || v_res2::text || '; '; end if;
    estados[4] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[4] := case when txt = '' then 'Bronce a 40, saldo 560, sobre cerrado.' else txt end;


    /* ---------- 5: protectores ---------- */
    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
    perform comprar('protector', null);
    perform comprar('protector', null);
    begin
      perform comprar('protector', null);
      txt := txt || 'compró un tercer protector; ';
    exception when others then
      if sqlerrm <> 'TOPE_DE_PROTECTORES' then txt := txt || 'tercero dio ' || sqlerrm || '; '; end if;
    end;
    v_res := tienda_estado();
    perform set_config('role', v_rol_previo, true);
    if (v_res->>'protectores')::integer <> 2 then txt := txt || 'protectores: ' || (v_res->>'protectores') || '; '; end if;
    if (v_res->>'saldo')::integer <> 440 then txt := txt || 'saldo ' || (v_res->>'saldo') || ' (esperaba 440); '; end if;
    select count(*) into n from compra where jugador_id = v_jn and articulo_tipo = 'protector';
    if n <> 2 then txt := txt || n || ' compras de protector; '; end if;
    estados[5] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[5] := case when txt = '' then '2 a 60, el tercero TOPE_DE_PROTECTORES, saldo 440.' else txt end;


    /* ---------- 6: ítems de la rotación ---------- */
    txt := '';
    v_id := v_rot->2->>'id';
    v_holo := v_rot->3->>'id';
    v_saldo := 440 - (v_rot->2->>'precio')::integer - 120;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
    v_res := comprar('sticker', v_id);
    v_res2 := comprar('sticker', v_holo, 'holo');
    begin
      perform comprar('sticker', v_id);
      txt := txt || 'compró dos veces lo mismo; ';
    exception when others then
      if sqlerrm <> 'YA_LO_TENES' then txt := txt || 'repetido dio ' || sqlerrm || '; '; end if;
    end;
    begin
      perform comprar('sticker', (select c.id from coleccionable c where c.tipo = 'sticker' and c.origen = 'sobre'
                                    and c.id not in (v_id, v_holo) limit 1));
      txt := txt || 'compró fuera de la rotación; ';
    exception when others then
      if sqlerrm <> 'FUERA_DE_ROTACION' then txt := txt || 'fuera de rotación dio ' || sqlerrm || '; '; end if;
    end;
    begin
      perform comprar('titulo', 'capitan');
      txt := txt || 'compró un mérito; ';
    exception when others then
      if sqlerrm <> 'FUERA_DE_ROTACION' then txt := txt || 'mérito dio ' || sqlerrm || '; '; end if;
    end;
    foreach f in array array['sticker:no-existe:normal', 'titulo:clutch:holo', 'sobre:diamante:normal', 'cosa:x:normal'] loop
      begin
        perform comprar(split_part(f, ':', 1), split_part(f, ':', 2), split_part(f, ':', 3));
        txt := txt || 'compró ' || f || '; ';
      exception when others then
        if sqlerrm <> 'NO_EXISTE' then txt := txt || f || ' dio ' || sqlerrm || '; '; end if;
      end;
    end loop;
    v_rot := tienda_estado()->'rotacion';
    perform set_config('role', v_rol_previo, true);
    if (v_res2->>'saldo')::integer <> v_saldo or (v_res2->>'precio')::integer <> 120 then
      txt := txt || 'holo: ' || v_res2::text || ' (saldo esperado ' || v_saldo || '); ';
    end if;
    if not exists (select 1 from coleccion_jugador where jugador_id = v_jn and tipo = 'sticker' and item_id = v_id and variante = 'normal' and origen = 'tienda')
       or not exists (select 1 from coleccion_jugador where jugador_id = v_jn and tipo = 'sticker' and item_id = v_holo and variante = 'holo' and origen = 'tienda') then
      txt := txt || 'no quedaron en la colección; ';
    end if;
    estados[6] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[6] := case when txt = '' then v_id || ' y ' || v_holo || ' holo; los cuatro errores con código.' else txt end;

    -- 2, segunda mitad: la rotación de N no cambió y marca lo comprado.
    if jsonb_array_length(v_rot) <> 4 or v_rot->2->>'id' <> v_id or v_rot->3->>'id' <> v_holo
       or (v_rot->2->>'loTenes')::boolean is distinct from true or (v_rot->3->>'loTenes')::boolean is distinct from true
       or (v_rot->1->>'loTenes')::boolean is distinct from false then
      txt := 'después de comprar: ' || v_rot::text || '; ';
    else
      txt := '';
    end if;
    if detalles[2] <> '' or txt <> '' then
      estados[2] := 'FALLA';
      detalles[2] := detalles[2] || txt;
    else
      estados[2] := 'OK';
      detalles[2] := 'P y N ven lo mismo, cambia por semana, después de comprar sigue igual con loTenes.';
    end if;


    /* ---------- 7: prueba ---------- */
    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kp, 'role', 'authenticated')::text, true);
    v_res := comprar('sobre', 'leyenda');
    v_res2 := comprar('sticker', (tienda_estado()->'rotacion'->2->>'id'));
    perform comprar('protector', null);
    perform comprar('protector', null);
    perform comprar('protector', null);
    v_rot := tienda_estado()->'rotacion';
    v_res2 := tienda_estado();
    perform set_config('role', v_rol_previo, true);
    if (v_res->>'precio')::integer <> 0 or (v_res->>'dePrueba')::boolean is distinct from true then
      txt := txt || 'P pagó: ' || v_res::text || '; ';
    end if;
    if exists (select 1 from compra where jugador_id = v_jp) or exists (select 1 from movimiento_puntos where jugador_id = v_jp)
       or exists (select 1 from sobre_jugador where jugador_id = v_jp) or exists (select 1 from protector_racha where jugador_id = v_jp)
       or exists (select 1 from coleccion_jugador where jugador_id = v_jp) then
      txt := txt || 'quedó algo de P; ';
    end if;
    if jsonb_array_length(v_rot) <> 4 or exists (select 1 from jsonb_array_elements(v_rot) e where (e->>'loTenes')::boolean) then
      txt := txt || 'rotación de P: ' || v_rot::text || '; ';
    end if;
    if (v_res2->>'dePrueba')::boolean is distinct from true then txt := txt || 'tienda_estado sin dePrueba; '; end if;
    estados[7] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[7] := case when txt = '' then 'Leyenda, sticker y 3 protectores a 0, nada escrito.' else txt end;


    /* ---------- 8: ruleta v2 ---------- */
    txt := '';
    -- N tiene todo lo que sale en la rotación y 2 protectores (caso 5): los
    -- gajos 3 y 7 tienen que dar +10.
    insert into coleccion_jugador (club_id, jugador_id, tipo, item_id, variante, origen)
    select v_club, v_jn, c.tipo, c.id, 'normal', 'sobre' from coleccionable c where c.origen = 'sobre'
    on conflict (jugador_id, tipo, item_id, variante) do nothing;
    select count(*) into m from movimiento_puntos where jugador_id = v_jn and motivo = 'ruleta';
    perform setseed(0.42);
    for k in 1..40 loop
      v_res := ruleta_girar(v_jn, v_l - 7 * k + 6);
      if not ruleta_premio_valido((v_res->>'gajo')::integer, v_res->'premio'->>'tipo', v_res->'premio'->>'id') then
        txt := txt || 'semana ' || k || ': ' || v_res::text || '; ';
      end if;
      if (v_res->>'gajo')::integer in (3, 7) and v_res->'premio' <> '{"tipo": "puntos", "id": "10"}'::jsonb then
        txt := txt || 'semana ' || k || ' sin reemplazo: ' || v_res::text || '; ';
      end if;
    end loop;
    select count(*) into n from giro_semanal where jugador_id = v_jn and gajo in (3, 7);
    if n = 0 then txt := txt || 'en 40 giros no salió el 3 ni el 7; '; end if;
    if (select count(*) from protector_racha where jugador_id = v_jn) <> 2 then txt := txt || 'cambió la cantidad de protectores; '; end if;
    if (select count(*) from giro_semanal where jugador_id = v_jn and premio_tipo = 'buff')
       <> (select count(*) from buff_jugador where jugador_id = v_jn and origen = 'ruleta') then
      txt := txt || 'buffs sin otorgar; ';
    end if;
    if exists (select 1 from buff_jugador b join giro_semanal g on g.jugador_id = b.jugador_id and to_char(g.lunes, 'YYYY-MM-DD') = b.referencia
               where b.jugador_id = v_jn and b.origen = 'ruleta'
                 and not ((b.tipo = 'puntos_x2' and b.hasta = b.desde + 6 and b.desde = g.lunes + 6)
                          or (b.tipo = 'suerte_epica_x2' and b.sobres_restantes = 2))) then
      txt := txt || 'un buff con otra forma; ';
    end if;
    if (select count(*) from giro_semanal where jugador_id = v_jn and premio_tipo = 'sobre')
       <> (select count(*) from sobre_jugador s join giro_semanal g on g.jugador_id = s.jugador_id
             and to_char(g.lunes, 'YYYY-MM-DD') = s.referencia and g.premio_id = s.calidad
           where s.jugador_id = v_jn and s.origen = 'ruleta') then
      txt := txt || 'sobres sin otorgar; ';
    end if;
    if (select coalesce(sum(premio_id::integer), 0) from giro_semanal where jugador_id = v_jn and premio_tipo = 'puntos')
       <> (select coalesce(sum(puntos), 0) from movimiento_puntos where jugador_id = v_jn and motivo = 'ruleta'
             and referencia ~ '^\d{4}-\d{2}-\d{2}$') then
      txt := txt || 'los puntos de la libreta no son los de los giros; ';
    end if;
    if exists (select 1 from giro_semanal where jugador_id = v_jn and premio_tipo in ('sticker', 'fondo', 'fondo_carta', 'titulo', 'protector')) then
      txt := txt || 'salió un ítem o un protector teniendo todo; ';
    end if;
    estados[8] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[8] := case when txt = '' then
      (select string_agg(premio_tipo || coalesce(':' || premio_id, ''), ', ' order by lunes) from giro_semanal where jugador_id = v_jn)
      else txt end;


    /* ---------- 9: girar_ruleta_de_prueba ---------- */
    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kp, 'role', 'authenticated')::text, true);
    for k in 0..7 loop
      v_res := girar_ruleta_de_prueba(k);
      perform set_config('role', v_rol_previo, true);
      if (v_res->>'gajo')::integer is distinct from k or (v_res->>'dePrueba')::boolean is distinct from true
         or not ruleta_premio_valido(k, v_res->'premio'->>'tipo', v_res->'premio'->>'id') then
        txt := txt || 'gajo ' || k || ': ' || coalesce(v_res::text, 'null') || '; ';
      end if;
      perform set_config('role', 'authenticated', true);
    end loop;
    v_res := girar_ruleta_de_prueba(null);
    v_res2 := girar_ruleta();
    begin
      perform girar_ruleta_de_prueba(8);
      txt := txt || 'aceptó el gajo 8; ';
    exception when others then
      if sqlerrm <> 'NO_EXISTE' then txt := txt || 'gajo 8 dio ' || sqlerrm || '; '; end if;
    end;
    perform set_config('request.jwt.claims', json_build_object('sub', v_kn, 'role', 'authenticated')::text, true);
    if girar_ruleta_de_prueba(0) is not null then txt := txt || 'N giró de prueba; '; end if;
    perform set_config('role', v_rol_previo, true);
    if v_res->'gajo' is null or (v_res2->>'dePrueba')::boolean is distinct from true
       or not ruleta_premio_valido((v_res2->>'gajo')::integer, v_res2->'premio'->>'tipo', v_res2->'premio'->>'id') then
      txt := txt || 'al azar: ' || coalesce(v_res::text, 'null') || ' / ' || coalesce(v_res2::text, 'null') || '; ';
    end if;
    if exists (select 1 from giro_semanal where jugador_id = v_jp) or exists (select 1 from buff_jugador where jugador_id = v_jp)
       or exists (select 1 from sobre_jugador where jugador_id = v_jp) or exists (select 1 from protector_racha where jugador_id = v_jp)
       or exists (select 1 from coleccion_jugador where jugador_id = v_jp) or exists (select 1 from movimiento_puntos where jugador_id = v_jp) then
      txt := txt || 'quedó algo de P; ';
    end if;
    estados[9] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[9] := case when txt = '' then 'Los 8 gajos forzados, al azar, NO_EXISTE y null a N; nada escrito.' else txt end;


    /* ---------- 10: cerrado y sellos ---------- */
    txt := '';
    foreach f in array array['precio_de_rareza(text)', 'economia_precio(text, text, text)', 'tienda_tenia(uuid, text, text, text, date)',
                             'tienda_rotacion(uuid, date)', 'ruleta_premio_valido(integer, text, text)',
                             'ruleta_simular(uuid, date, integer)', 'ruleta_girar(uuid, date)', 'ruleta_gajos()'] loop
      if has_function_privilege('authenticated', 'public.' || f, 'execute') then txt := txt || f || ' se puede ejecutar; '; end if;
    end loop;
    foreach f in array array['tienda_estado()', 'comprar(text, text, text)', 'girar_ruleta_de_prueba(integer)', 'girar_ruleta()'] loop
      if not has_function_privilege('authenticated', 'public.' || f, 'execute') then txt := txt || f || ' cerrada a authenticated; '; end if;
      if has_function_privilege('anon', 'public.' || f, 'execute') then txt := txt || f || ' abierta a anon; '; end if;
    end loop;
    begin
      insert into giro_semanal (club_id, jugador_id, lunes, gajo, premio_tipo, premio_id) values (v_club, v_jp, v_l - 7, 3, 'sobre', 'plata');
      txt := txt || 'aceptó un sobre en el gajo del protector; ';
    exception when others then
      if sqlerrm <> 'PREMIO_FUERA_DE_REGLA' then txt := txt || 'gajo ajeno dio ' || sqlerrm || '; '; end if;
    end;
    begin
      insert into giro_semanal (club_id, jugador_id, lunes, gajo, premio_tipo, premio_id) values (v_club, v_jp, v_l - 7, 7, 'titulo', 'capitan');
      txt := txt || 'aceptó un mérito en la rotación; ';
    exception when others then
      if sqlerrm <> 'PREMIO_FUERA_DE_REGLA' then txt := txt || 'mérito en la rotación dio ' || sqlerrm || '; '; end if;
    end;
    insert into giro_semanal (club_id, jugador_id, lunes, gajo, premio_tipo, premio_id) values (v_club, v_jp, v_l - 7, 7, 'titulo', 'clutch');
    begin
      insert into giro_semanal (club_id, jugador_id, lunes, gajo, premio_tipo, premio_id) values (v_club, v_jp, v_l - 14, 7, 'titulo', 'clutch');
      txt := txt || 'un ítem salió dos veces; ';
    exception when unique_violation then null;
    when others then txt := txt || 'ítem repetido dio ' || sqlerrm || '; ';
    end;
    insert into giro_semanal (club_id, jugador_id, lunes, gajo, premio_tipo, premio_id) values (v_club, v_jp, v_l - 14, 1, 'puntos', '10');
    insert into giro_semanal (club_id, jugador_id, lunes, gajo, premio_tipo, premio_id) values (v_club, v_jp, v_l - 21, 1, 'puntos', '10');
    estados[10] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[10] := case when txt = '' then 'Internas cerradas; PREMIO_FUERA_DE_REGLA; ítem único (23505); puntos se repiten.' else txt end;

    raise exception using errcode = 'ZY001', message = 'fin';
  exception
    when sqlstate 'ZY001' then
      null;  -- salida normal: todo lo escrito arriba quedó deshecho
    when others then
      falla_setup := sqlerrm;
  end;

  perform set_config('role', v_rol_previo, true);

  if falla_setup is not null then
    insert into verificacion_tienda values
      (0, 'SETUP', 'ERROR', falla_setup || '  (los casos que no llegaron a correr dicen "no corrió")');
  end if;
  for i in 1..10 loop
    insert into verificacion_tienda values (i, nombres[i], estados[i], detalles[i]);
  end loop;
end $$;

select n as "#", caso, estado, detalle
from verificacion_tienda
order by n;
