-- Verificación de 0074 y 0075 (foto de la carta: bucket privado,
-- foto_de_carta, las policies de storage.objects y, desde 0075, las lecturas
-- mi_foto_de_carta y fotos_del_plantel, casos 12 y 13).
-- Spec: docs/superpowers/specs/2026-11-29-carta-con-foto-design.md (§2 y
-- Tests). Plan: docs/superpowers/plans/2026-11-29-vitrina-fase-2a.md (tasks 13 y 13b).
--
-- CÓMO SE CORRE: pegado entero en el SQL Editor de Supabase, como service
-- role, DESPUÉS de aplicar 0074 y 0075 (van juntas; sin 0075 sale SETUP ERROR).
-- Contra producción, con la CLI: npx supabase db query --remote --yes -f tests/verificarFoto.sql
-- En la base local: docker exec -i <contenedor supabase_db_...> psql -U postgres < tests/verificarFoto.sql
-- (`db query --local -f` no corre varias sentencias en un archivo: da "cannot
-- insert multiple commands into a prepared statement").
--
-- LOS RESULTADOS SALEN COMO TABLA, una fila por caso: OK, FALLA o "no corrió".
--
-- NO DEJA NADA. Crea usuarios, planteles, fichas y filas de storage.objects
-- sintéticos (ZZTEST, dominio .invalid; los "archivos" son sólo la fila de
-- metadatos, sin bytes) dentro de un sub-bloque que al final se deshace a
-- propósito con un SQLSTATE reservado. Ninguna foto ni dato real de ningún
-- menor entra ni sale de acá.
--
-- QUÉ NO PRUEBA: el tope de 300 KB y los tipos (webp, png, jpeg) los hace cumplir la API
-- de Storage con la configuración del bucket (caso 1 la mira); el archivo de
-- verdad, el enlace firmado y el upsert se prueban subiendo con una cuenta de
-- prueba (task 15).
--
-- EL RELOJ: todo corre en una transacción, con un solo now(). Para simular
-- "hace 10 días" o "hace 181 días" se apaga el sello de foto_de_carta un
-- momento (como dueño) y se cargan los "archivos" viejos con su fecha; todo se
-- deshace al final.
--
-- La impersonación (role = authenticated + request.jwt.claims) es exactamente
-- como PostgREST y Storage evalúan RLS para una sesión real.
--
-- Los chicos (todos de P1, del profe P, salvo X de P2 del profe O):
--   A: sube la suya (casos 3, 4, 5); el profe se la saca en su ventana (7).
--   B: abrió una subida hace 10 días y no llegó a subir; su archivo es de hace 20 (6).
--   D: foto de hace 5 días que el profe saca, sube otra (7) y deja el club (8).
--   X: de otro plantel.
--   Z: cuenta vigente, sin ninguna pertenencia vigente.
--   E: foto sacada, sin volver a subir (11).  G: como B, para la limpieza (11).
-- Los casos 12 y 13 (0075) leen el estado que dejaron los anteriores.

drop table if exists verificacion_foto;
create temporary table verificacion_foto (
  n integer primary key, caso text, estado text, detalle text
);

do $$
declare
  v_club uuid := '20000000-0000-0000-0000-000000000001';   -- club del piloto (como verificarPuntos)
  v_rol_previo text := current_setting('role');
  v_hoy_ar date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_t uuid;

  v_p1 uuid := gen_random_uuid();
  v_p2 uuid := gen_random_uuid();

  v_p  uuid := gen_random_uuid();   -- profe de P1
  v_o  uuid := gen_random_uuid();   -- otro profe, con P2
  v_c  uuid := gen_random_uuid();   -- coordinador puro
  v_f  uuid := gen_random_uuid();   -- familia de A
  v_s  uuid := gen_random_uuid();   -- sin ningún vínculo
  v_ka uuid := gen_random_uuid();   -- cuentas de jugador
  v_kb uuid := gen_random_uuid();
  v_kd uuid := gen_random_uuid();
  v_kx uuid := gen_random_uuid();
  v_kz uuid := gen_random_uuid();

  v_a uuid := gen_random_uuid();
  v_b uuid := gen_random_uuid();
  v_d uuid := gen_random_uuid();
  v_x uuid := gen_random_uuid();
  v_z uuid := gen_random_uuid();
  v_e uuid := gen_random_uuid();
  v_g uuid := gen_random_uuid();

  v_ruta_a text;
  v_ruta_b text;
  v_ruta_d text;
  v_ruta_x text;
  v_huerfana text := v_club::text || '/' || gen_random_uuid()::text;

  v_res jsonb;
  v_res2 jsonb;
  v_u uuid;
  v_detalle text;
  n integer;
  r record;
  txt text;

  nombres text[] := array[
    '1. El bucket: privado, 300 KB, sólo webp, png y jpeg; sólo las policies de ver, subir y reemplazar',
    '2. Errores con código: SIN_CUENTA, FUERA_DEL_CLUB y SIN_PERMISO; nada a medias',
    '3. El jugador sube la suya (ruta, próximo cambio, ventana, idempotente) y no la de otro',
    '4. Quién la ve: el chico y su profe; otro profe, coordinador, familia, otro chico, sin vínculo y anon no',
    '5. El plazo: antes de 180 días FOTO_EN_PLAZO con la fecha; fuera de la ventana no escribe; a los 180, sí',
    '6. Una subida que no llegó a tener archivo no cuenta, y el archivo viejo no lo ve nadie',
    '7. El profe la saca: nadie la ve, el chico sube otra en el momento y la vieja no reaparece',
    '8. Al dejar el club, nadie la lee (ni él) y no puede subir otra',
    '9. Cerrado: nadie toca foto_de_carta directo ni ejecuta las internas; nadie borra archivos',
    '10. El sellado: chico, club, ventana y autoría no se tocan a mano; los tiempos los pone el servidor',
    '11. La limpieza: fotos_de_carta_para_borrar con sus motivos, sólo para el service role',
    '12. mi_foto_de_carta: si tiene foto y desde cuándo la cambia, igual que subir_mi_foto, sin abrir nada',
    '13. fotos_del_plantel: sólo el profe del plantel, sin la ruta, y lo mismo que dejan ver las policies'
  ];
  estados  text[] := array_fill('no corrió'::text, array[13]);
  detalles text[] := array_fill(''::text, array[13]);
  falla_setup text := null;
begin

  begin

    /* ---------- setup, como service role ---------- */

    select temporada_id into v_t from plantel where club_id = v_club and categoria = 'U17M';
    if v_t is null then
      raise exception 'No encontré U17M en el club del piloto (de ahí saco la temporada).';
    end if;

    insert into plantel (id, club_id, temporada_id, categoria, categoria_codigo) values
      (v_p1, v_club, v_t, 'ZZTEST FOTO 1', 'U17M'),
      (v_p2, v_club, v_t, 'ZZTEST FOTO 2', 'U17M');

    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at,
                            raw_user_meta_data)
    select u.id, '00000000-0000-0000-0000-000000000000'::uuid, 'authenticated', 'authenticated',
           'zztest-foto-' || u.etiqueta || '@verificacion.invalid', now(), now(), now(),
           jsonb_build_object('nombre', 'ZZTEST Nombre ' || u.etiqueta)
    from (values (v_p,'p'), (v_o,'o'), (v_c,'c'), (v_f,'f'), (v_s,'s'),
                 (v_ka,'ka'), (v_kb,'kb'), (v_kd,'kd'), (v_kx,'kx'), (v_kz,'kz')) as u(id, etiqueta);

    insert into miembro_club (user_id, club_id, es_entrenador, es_coordinador) values
      (v_p, v_club, true, false), (v_o, v_club, true, false), (v_c, v_club, false, true);
    insert into asignacion_plantel (miembro_club_user_id, miembro_club_club_id, plantel_id, origen) values
      (v_p, v_club, v_p1, 'manual'), (v_o, v_club, v_p2, 'manual');

    insert into jugador (id, club_id, nombre_clave, nombre_limpio) values
      (v_a, v_club, 'ZZTEST FOTO A', 'ZZTEST, FOTO A'),
      (v_b, v_club, 'ZZTEST FOTO B', 'ZZTEST, FOTO B'),
      (v_d, v_club, 'ZZTEST FOTO D', 'ZZTEST, FOTO D'),
      (v_x, v_club, 'ZZTEST FOTO X', 'ZZTEST, FOTO X'),
      (v_z, v_club, 'ZZTEST FOTO Z', 'ZZTEST, FOTO Z'),
      (v_e, v_club, 'ZZTEST FOTO E', 'ZZTEST, FOTO E'),
      (v_g, v_club, 'ZZTEST FOTO G', 'ZZTEST, FOTO G');

    insert into pertenencia (club_id, jugador_id, plantel_id, temporada_id, desde) values
      (v_club, v_a, v_p1, v_t, v_hoy_ar - 60), (v_club, v_b, v_p1, v_t, v_hoy_ar - 60),
      (v_club, v_d, v_p1, v_t, v_hoy_ar - 60), (v_club, v_e, v_p1, v_t, v_hoy_ar - 60),
      (v_club, v_g, v_p1, v_t, v_hoy_ar - 60), (v_club, v_x, v_p2, v_t, v_hoy_ar - 60);

    insert into cuenta_jugador (user_id, club_id, jugador_id, aprobado_por) values
      (v_ka, v_club, v_a, v_p), (v_kb, v_club, v_b, v_p), (v_kd, v_club, v_d, v_p),
      (v_kx, v_club, v_x, v_o), (v_kz, v_club, v_z, v_p);
    insert into vinculo_familia (user_id, club_id, jugador_id) values (v_f, v_club, v_a);

    v_ruta_a := v_club::text || '/' || v_a::text;
    v_ruta_b := v_club::text || '/' || v_b::text;
    v_ruta_d := v_club::text || '/' || v_d::text;
    v_ruta_x := v_club::text || '/' || v_x::text;

    -- Los estados "de antes" (B, D, E, G), con el sello apagado para poder
    -- poner fechas viejas, y sus "archivos" con su fecha.
    alter table foto_de_carta disable trigger foto_de_carta_sellar;
    insert into foto_de_carta (jugador_id, club_id, subida_en, ventana_hasta, sacada_por, sacada_en) values
      (v_b, v_club, now() - interval '10 days', now() - interval '10 days' + interval '15 minutes', null, null),
      (v_d, v_club, now() - interval '6 days',  now() - interval '6 days' + interval '15 minutes', null, null),
      (v_e, v_club, now() - interval '30 days', null, v_p, now() - interval '20 days'),
      (v_g, v_club, now() - interval '1 day',   now() - interval '1 day' + interval '15 minutes', null, null);
    alter table foto_de_carta enable trigger foto_de_carta_sellar;

    insert into storage.objects (bucket_id, name, owner_id, created_at, updated_at) values
      ('fotos-de-carta', v_ruta_b, v_kb::text, now() - interval '20 days', now() - interval '20 days'),
      ('fotos-de-carta', v_ruta_d, v_kd::text, now() - interval '5 days',  now() - interval '5 days'),
      ('fotos-de-carta', v_club::text || '/' || v_e::text, null, now() - interval '29 days', now() - interval '29 days'),
      ('fotos-de-carta', v_club::text || '/' || v_g::text, null, now() - interval '2 days',  now() - interval '2 days'),
      ('fotos-de-carta', v_huerfana, null, now() - interval '40 days', now() - interval '40 days');


    /* ---------- 1: el bucket ---------- */

    txt := '';
    select * into r from storage.buckets where id = 'fotos-de-carta';
    if not found then
      txt := 'no existe el bucket; ';
    else
      if r.public is distinct from false then txt := txt || 'el bucket es público; '; end if;
      if r.file_size_limit is distinct from 307200 then txt := txt || 'el tope es ' || coalesce(r.file_size_limit::text, 'null') || '; '; end if;
      if r.allowed_mime_types is distinct from array['image/webp', 'image/png', 'image/jpeg'] then
        txt := txt || 'tipos ' || coalesce(r.allowed_mime_types::text, 'cualquiera') || '; ';
      end if;
    end if;
    select string_agg(polname || ':' || polcmd::text, ',' order by polname) into v_detalle
    from pg_policy where polrelid = 'storage.objects'::regclass and polname like 'fotos_de_carta%';
    if v_detalle is distinct from 'fotos_de_carta_reemplazar:w,fotos_de_carta_subir:a,fotos_de_carta_ver:r' then
      txt := txt || 'policies del bucket: ' || coalesce(v_detalle, 'ninguna') || '; ';
    end if;
    if exists (select 1 from pg_policy where polrelid = 'storage.objects'::regclass
                 and polname like 'fotos_de_carta%' and polroles <> array['authenticated'::regrole::oid]) then
      txt := txt || 'una policy del bucket no es sólo de authenticated; ';
    end if;
    -- Ninguna policy de otro nombre que abra este bucket o todo storage.objects.
    if exists (select 1 from pg_policy where polrelid = 'storage.objects'::regclass and polname not like 'fotos_de_carta%') then
      txt := txt || 'hay otras policies en storage.objects (revisar que no abran este bucket); ';
    end if;
    estados[1] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[1] := case when txt = '' then 'Privado, 307200 bytes, sólo image/webp, image/png e image/jpeg; policies ver (select), subir (insert) y reemplazar (update), sólo authenticated; sin delete.' else txt end;


    /* ---------- 2: errores con código ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    foreach v_u in array array[v_p, v_o, v_c, v_f, v_s] loop
      perform set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
      begin
        perform subir_mi_foto();
        txt := txt || 'subió sin cuenta de jugador (' || v_u || '); ';
      exception when others then
        if sqlerrm <> 'SIN_CUENTA' then txt := txt || 'sin cuenta dio ' || sqlerrm || '; '; end if;
      end;
    end loop;
    perform set_config('request.jwt.claims', json_build_object('sub', v_kz, 'role', 'authenticated')::text, true);
    begin
      perform subir_mi_foto();
      txt := txt || 'subió sin pertenencia vigente; ';
    exception when others then
      if sqlerrm <> 'FUERA_DEL_CLUB' then txt := txt || 'sin pertenencia dio ' || sqlerrm || '; '; end if;
    end;
    foreach v_u in array array[v_o, v_c, v_ka, v_kd, v_f, v_s] loop
      perform set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
      begin
        perform sacar_foto_de_carta(v_d);
        txt := txt || 'sacó la foto de D sin ser su profe (' || v_u || '); ';
      exception when others then
        if sqlerrm <> 'SIN_PERMISO' then txt := txt || 'sacar sin permiso dio ' || sqlerrm || '; '; end if;
      end;
    end loop;
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    begin
      perform sacar_foto_de_carta(v_x);
      txt := txt || 'el profe sacó la foto de un chico de otro plantel; ';
    exception when others then
      if sqlerrm <> 'SIN_PERMISO' then txt := txt || 'chico ajeno dio ' || sqlerrm || '; '; end if;
    end;
    perform set_config('role', v_rol_previo, true);
    if exists (select 1 from foto_de_carta where jugador_id in (v_a, v_x, v_z)) then
      txt := txt || 'quedaron filas de los intentos fallidos; ';
    end if;
    if (select sacada_en from foto_de_carta where jugador_id = v_d) is not null then
      txt := txt || 'la foto de D quedó sacada; ';
    end if;
    estados[2] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[2] := case when txt = '' then 'SIN_CUENTA (profe, otro profe, coordinador, familia, sin vínculo), FUERA_DEL_CLUB, SIN_PERMISO para sacar (otro profe, coordinador, jugadores, familia, sin vínculo, un chico de otro plantel); no quedó nada.' else txt end;


    /* ---------- 3: el jugador sube la suya ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_ka, 'role', 'authenticated')::text, true);
    v_res := subir_mi_foto();
    if v_res->>'ruta' is distinct from v_ruta_a then txt := txt || 'ruta ' || coalesce(v_res->>'ruta', 'null') || '; '; end if;
    if v_res->>'proximoCambio' is distinct from to_char((now() + interval '180 days') at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD') then
      txt := txt || 'próximo cambio ' || coalesce(v_res->>'proximoCambio', 'null') || '; ';
    end if;
    if (v_res->>'ventanaHasta')::timestamptz is distinct from now() + interval '15 minutes' then
      txt := txt || 'ventana hasta ' || coalesce(v_res->>'ventanaHasta', 'null') || '; ';
    end if;
    v_res2 := subir_mi_foto();
    if v_res2 is distinct from v_res then txt := txt || 'llamar otra vez en la ventana cambió algo: ' || v_res2::text || '; '; end if;
    begin
      insert into storage.objects (bucket_id, name, owner_id) values ('fotos-de-carta', v_ruta_a, v_ka::text);
    exception when others then
      txt := txt || 'no pudo subir su archivo: ' || sqlerrm || '; ';
    end;
    foreach v_detalle in array array[v_ruta_b, v_ruta_x, v_club::text || '/' || gen_random_uuid()::text,
                                     v_club::text || '/' || v_a::text || '.jpg', v_club::text || '/' || v_a::text || '.webp',
                                     'otra/' || v_a::text] loop
      begin
        insert into storage.objects (bucket_id, name, owner_id) values ('fotos-de-carta', v_detalle, v_ka::text);
        txt := txt || 'escribió en ' || v_detalle || '; ';
      exception when insufficient_privilege then null;
      when others then txt := txt || 'escribir en otra ruta dio ' || sqlerrm || '; ';
      end;
    end loop;
    -- En otro bucket, nada: estas policies son sólo de fotos-de-carta.
    begin
      insert into storage.objects (bucket_id, name, owner_id) values ('otro-bucket', v_ruta_a, v_ka::text);
      txt := txt || 'escribió en otro bucket; ';
    exception when others then null;
    end;
    -- X tampoco escribe la de A.
    perform set_config('request.jwt.claims', json_build_object('sub', v_kx, 'role', 'authenticated')::text, true);
    perform subir_mi_foto();
    update storage.objects set user_metadata = '{"x":1}' where bucket_id = 'fotos-de-carta' and name = v_ruta_a;
    get diagnostics n = row_count;
    if n <> 0 then txt := txt || 'X pisó la foto de A; '; end if;
    perform set_config('role', v_rol_previo, true);
    if (select count(*) from storage.objects where bucket_id = 'fotos-de-carta' and name = v_ruta_a) <> 1 then
      txt := txt || 'no quedó el archivo de A; ';
    end if;
    if (select user_metadata from storage.objects where bucket_id = 'fotos-de-carta' and name = v_ruta_a) is not null then
      txt := txt || 'el archivo de A quedó tocado; ';
    end if;
    estados[3] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[3] := case when txt = '' then 'ruta <club>/<jugador> sin extensión, próximo cambio a 180 días, ventana de 15 minutos, idempotente; no escribe la de B ni la de X, ni otra ruta, extensión o carpeta; X no pisa la de A.' else txt end;


    /* ---------- 4: quién la ve ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    for r in select * from (values (v_ka, 1, 'A'), (v_p, 1, 'su profe'), (v_o, 0, 'otro profe'), (v_c, 0, 'coordinador'),
                                   (v_f, 0, 'familia'), (v_kx, 0, 'otro chico'), (v_kb, 0, 'B'), (v_s, 0, 'sin vínculo'))
                  as e(usuario, esperado, quien) loop
      perform set_config('request.jwt.claims', json_build_object('sub', r.usuario, 'role', 'authenticated')::text, true);
      select count(*) into n from storage.objects where bucket_id = 'fotos-de-carta' and name = v_ruta_a;
      if n <> r.esperado then txt := txt || r.quien || ' ve ' || n || '; '; end if;
    end loop;
    -- El profe ve también la de D (foto vigente de hace 5 días) y ninguna de otro plantel.
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    select count(*) into n from storage.objects where bucket_id = 'fotos-de-carta' and name = v_ruta_d;
    if n <> 1 then txt := txt || 'el profe no ve la de D; '; end if;
    perform set_config('request.jwt.claims', json_build_object('sub', v_o, 'role', 'authenticated')::text, true);
    select count(*) into n from storage.objects where bucket_id = 'fotos-de-carta';
    if n <> 0 then txt := txt || 'otro profe ve ' || n || ' archivos; '; end if;
    perform set_config('role', 'anon', true);
    perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
    begin
      select count(*) into n from storage.objects where bucket_id = 'fotos-de-carta';
      if n <> 0 then txt := txt || 'anon ve ' || n || ' archivos; '; end if;
    exception when insufficient_privilege then null;
    end;
    perform set_config('role', v_rol_previo, true);
    estados[4] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[4] := case when txt = '' then 'La de A la ven A y su profe; no la ven otro profe, coordinador, familia, otro chico, sin vínculo ni anon.' else txt end;


    /* ---------- 5: el plazo ---------- */

    txt := '';
    -- La subida de A fue "hace 10 días" y la ventana ya se cerró; el archivo es de ahora (posterior).
    alter table foto_de_carta disable trigger foto_de_carta_sellar;
    update foto_de_carta set subida_en = now() - interval '10 days', ventana_hasta = now() - interval '10 days' + interval '15 minutes'
    where jugador_id = v_a;
    alter table foto_de_carta enable trigger foto_de_carta_sellar;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_ka, 'role', 'authenticated')::text, true);
    begin
      perform subir_mi_foto();
      txt := txt || 'cambió antes de los 180 días; ';
    exception when others then
      get stacked diagnostics v_detalle = pg_exception_detail;
      if sqlerrm <> 'FOTO_EN_PLAZO' then txt := txt || 'antes de plazo dio ' || sqlerrm || '; ';
      elsif v_detalle is distinct from to_char((now() + interval '170 days') at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD') then
        txt := txt || 'la fecha del próximo cambio es ' || coalesce(v_detalle, 'null') || '; ';
      end if;
    end;
    update storage.objects set user_metadata = '{"x":1}' where bucket_id = 'fotos-de-carta' and name = v_ruta_a;
    get diagnostics n = row_count;
    if n <> 0 then txt := txt || 'pisó su archivo fuera de la ventana; '; end if;
    select count(*) into n from storage.objects where bucket_id = 'fotos-de-carta' and name = v_ruta_a;
    if n <> 1 then txt := txt || 'fuera de la ventana dejó de ver la suya; '; end if;
    perform set_config('role', v_rol_previo, true);
    -- Ahora "hace 181 días".
    alter table foto_de_carta disable trigger foto_de_carta_sellar;
    update foto_de_carta set subida_en = now() - interval '181 days', ventana_hasta = now() - interval '181 days' + interval '15 minutes'
    where jugador_id = v_a;
    alter table foto_de_carta enable trigger foto_de_carta_sellar;
    perform set_config('role', 'authenticated', true);
    begin
      v_res := subir_mi_foto();
      if (v_res->>'subidaEn')::timestamptz is distinct from now() then txt := txt || 'a los 181 días la subida no es de ahora; '; end if;
      update storage.objects set user_metadata = '{"nueva":true}' where bucket_id = 'fotos-de-carta' and name = v_ruta_a;
      get diagnostics n = row_count;
      if n <> 1 then txt := txt || 'a los 181 días no pudo pisar su archivo; '; end if;
    exception when others then
      txt := txt || 'a los 181 días dio ' || sqlerrm || '; ';
    end;
    perform set_config('role', v_rol_previo, true);
    estados[5] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[5] := case when txt = '' then 'A los 10 días FOTO_EN_PLAZO con la fecha (a 170 días); fuera de la ventana no pisa el archivo pero lo sigue viendo; a los 181 días abre otra ventana y lo reemplaza.' else txt end;


    /* ---------- 6: una subida sin archivo no cuenta ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    for r in select * from (values (v_kb, 'B'), (v_p, 'su profe')) as e(usuario, quien) loop
      perform set_config('request.jwt.claims', json_build_object('sub', r.usuario, 'role', 'authenticated')::text, true);
      select count(*) into n from storage.objects where bucket_id = 'fotos-de-carta' and name = v_ruta_b;
      if n <> 0 then txt := txt || r.quien || ' ve el archivo viejo de B; '; end if;
    end loop;
    perform set_config('request.jwt.claims', json_build_object('sub', v_kb, 'role', 'authenticated')::text, true);
    begin
      perform subir_mi_foto();
    exception when others then
      txt := txt || 'B no pudo abrir otra subida: ' || sqlerrm || '; ';
    end;
    update storage.objects set user_metadata = '{"nueva":true}' where bucket_id = 'fotos-de-carta' and name = v_ruta_b;
    get diagnostics n = row_count;
    if n <> 1 then txt := txt || 'B no pudo subir en su ventana; '; end if;
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    select count(*) into n from storage.objects where bucket_id = 'fotos-de-carta' and name = v_ruta_b;
    if n <> 1 then txt := txt || 'el profe no ve la nueva de B; '; end if;
    perform set_config('role', v_rol_previo, true);
    estados[6] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[6] := case when txt = '' then 'El archivo anterior a la última subida no lo ven ni B ni su profe; B abre otra subida sin FOTO_EN_PLAZO, sube, y el profe la ve.' else txt end;


    /* ---------- 7: el profe la saca ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    if sacar_foto_de_carta(v_d) is not true then txt := txt || 'sacar no devolvió true; '; end if;
    if sacar_foto_de_carta(v_d) is not false then txt := txt || 'sacar dos veces no devolvió false; '; end if;
    if sacar_foto_de_carta(v_a) is not true then txt := txt || 'no pudo sacar la de A en su ventana; '; end if;
    for r in select * from (values (v_kd, 'D'), (v_p, 'su profe')) as e(usuario, quien) loop
      perform set_config('request.jwt.claims', json_build_object('sub', r.usuario, 'role', 'authenticated')::text, true);
      select count(*) into n from storage.objects where bucket_id = 'fotos-de-carta' and name = v_ruta_d;
      if n <> 0 then txt := txt || r.quien || ' ve la sacada; '; end if;
    end loop;
    perform set_config('role', v_rol_previo, true);
    select * into r from foto_de_carta where jugador_id = v_d;
    if r.sacada_por is distinct from v_p or r.sacada_en is distinct from now() or r.ventana_hasta is not null then
      txt := txt || 'la sacada quedó ' || row_to_json(r)::text || '; ';
    end if;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_ka, 'role', 'authenticated')::text, true);
    update storage.objects set user_metadata = '{"despues":true}' where bucket_id = 'fotos-de-carta' and name = v_ruta_a;
    get diagnostics n = row_count;
    if n <> 0 then txt := txt || 'A siguió escribiendo después de que se la sacaron; '; end if;
    perform set_config('request.jwt.claims', json_build_object('sub', v_kd, 'role', 'authenticated')::text, true);
    begin
      perform subir_mi_foto();
    exception when others then
      txt := txt || 'D no pudo subir otra después de la sacada: ' || sqlerrm || '; ';
    end;
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    select count(*) into n from storage.objects where bucket_id = 'fotos-de-carta' and name = v_ruta_d;
    if n <> 0 then txt := txt || 'al abrir otra subida, la sacada reapareció para el profe; '; end if;
    perform set_config('request.jwt.claims', json_build_object('sub', v_kd, 'role', 'authenticated')::text, true);
    update storage.objects set user_metadata = '{"nueva":true}' where bucket_id = 'fotos-de-carta' and name = v_ruta_d;
    get diagnostics n = row_count;
    if n <> 1 then txt := txt || 'D no pudo pisar el archivo en su ventana; '; end if;
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    select count(*) into n from storage.objects where bucket_id = 'fotos-de-carta' and name = v_ruta_d;
    if n <> 1 then txt := txt || 'el profe no ve la nueva de D; '; end if;
    perform set_config('role', v_rol_previo, true);
    if (select sacada_en from foto_de_carta where jugador_id = v_d) is not null then
      txt := txt || 'la subida nueva no limpió la sacada; ';
    end if;
    estados[7] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[7] := case when txt = '' then 'Sacar devuelve true y después false; nadie la ve; quedan quién y cuándo y se cierra la ventana; D sube otra en el momento, la vieja no reaparece y la nueva la ve el profe.' else txt end;


    /* ---------- 8: al dejar el club ---------- */

    txt := '';
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    update pertenencia set hasta = v_hoy_ar where jugador_id = v_d and hasta is null;
    perform set_config('role', 'authenticated', true);
    for r in select * from (values (v_kd, 'D'), (v_p, 'su profe')) as e(usuario, quien) loop
      perform set_config('request.jwt.claims', json_build_object('sub', r.usuario, 'role', 'authenticated')::text, true);
      select count(*) into n from storage.objects where bucket_id = 'fotos-de-carta' and name = v_ruta_d;
      if n <> 0 then txt := txt || r.quien || ' la ve después de la baja; '; end if;
    end loop;
    perform set_config('request.jwt.claims', json_build_object('sub', v_kd, 'role', 'authenticated')::text, true);
    update storage.objects set user_metadata = '{"baja":true}' where bucket_id = 'fotos-de-carta' and name = v_ruta_d;
    get diagnostics n = row_count;
    if n <> 0 then txt := txt || 'escribió con la ventana abierta después de la baja; '; end if;
    begin
      perform subir_mi_foto();
      txt := txt || 'abrió otra subida sin pertenencia; ';
    exception when others then
      if sqlerrm <> 'FUERA_DEL_CLUB' then txt := txt || 'sin pertenencia dio ' || sqlerrm || '; '; end if;
    end;
    perform set_config('role', v_rol_previo, true);
    estados[8] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[8] := case when txt = '' then 'Cerrada la pertenencia de D, no la ven ni D ni su profe; no escribe aunque tenga la ventana abierta; FUERA_DEL_CLUB.' else txt end;


    /* ---------- 9: cerrado ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    foreach v_u in array array[v_ka, v_p, v_c] loop
      perform set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
      begin
        perform 1 from foto_de_carta limit 1;
        txt := txt || 'leyó foto_de_carta (' || v_u || '); ';
      exception when insufficient_privilege then null;
      end;
      begin
        insert into foto_de_carta (jugador_id, club_id) values (v_x, v_club);
        txt := txt || 'insertó en foto_de_carta (' || v_u || '); ';
      exception when insufficient_privilege then null;
      end;
      begin
        update foto_de_carta set sacada_en = null where jugador_id = v_d;
        txt := txt || 'actualizó foto_de_carta (' || v_u || '); ';
      exception when insufficient_privilege then null;
      end;
      begin
        perform fotos_de_carta_para_borrar();
        txt := txt || 'ejecutó la limpieza (' || v_u || '); ';
      exception when insufficient_privilege then null;
      end;
      begin
        delete from storage.objects where bucket_id = 'fotos-de-carta';
        get diagnostics n = row_count;
        if n <> 0 then txt := txt || 'borró ' || n || ' archivos (' || v_u || '); '; end if;
      exception when insufficient_privilege then null;
      end;
    end loop;
    perform set_config('role', 'anon', true);
    perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
    begin
      perform subir_mi_foto();
      txt := txt || 'anon ejecutó subir_mi_foto; ';
    exception when insufficient_privilege then null;
    end;
    begin
      perform sacar_foto_de_carta(v_a);
      txt := txt || 'anon ejecutó sacar_foto_de_carta; ';
    exception when insufficient_privilege then null;
    end;
    begin
      perform foto_de_carta_puede_ver(v_ruta_a, now());
      txt := txt || 'anon ejecutó foto_de_carta_puede_ver; ';
    exception when insufficient_privilege then null;
    end;
    begin
      insert into storage.objects (bucket_id, name) values ('fotos-de-carta', v_ruta_x);
      txt := txt || 'anon subió un archivo; ';
    exception when insufficient_privilege then null;
    end;
    perform set_config('role', v_rol_previo, true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    if (select count(*) from storage.objects where bucket_id = 'fotos-de-carta') <> 6 then
      txt := txt || 'cambió la cantidad de archivos; ';
    end if;
    if has_function_privilege('authenticated', 'public.sellar_foto_de_carta()', 'execute') then txt := txt || 'authenticated ejecuta el sello; '; end if;
    if not has_function_privilege('authenticated', 'public.foto_de_carta_puede_subir(text)', 'execute') then txt := txt || 'las policies no pueden llamar al helper; '; end if;
    estados[9] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[9] := case when txt = '' then 'Ni el chico, ni el profe, ni el coordinador leen o escriben foto_de_carta, ni ejecutan la limpieza, ni borran archivos; anon no ejecuta nada ni sube; el sello no se otorga.' else txt end;


    /* ---------- 10: el sellado ---------- */

    txt := '';
    begin
      update foto_de_carta set jugador_id = v_x where jugador_id = v_b;
      txt := txt || 'dejó cambiar el chico; ';
    exception when others then
      if sqlerrm <> 'FOTO_INMUTABLE' then txt := txt || 'cambiar el chico dio ' || sqlerrm || '; '; end if;
    end;
    begin
      update foto_de_carta set ventana_hasta = now() + interval '30 days' where jugador_id = v_b;
      txt := txt || 'dejó estirar la ventana; ';
    exception when others then
      if sqlerrm <> 'FOTO_INMUTABLE' then txt := txt || 'estirar la ventana dio ' || sqlerrm || '; '; end if;
    end;
    begin
      update foto_de_carta set sacada_en = now() - interval '1 day' where jugador_id = v_e;
      txt := txt || 'dejó cambiar cuándo se sacó; ';
    exception when others then
      if sqlerrm <> 'FOTO_INMUTABLE' then txt := txt || 'cambiar la sacada dio ' || sqlerrm || '; '; end if;
    end;
    begin
      update foto_de_carta set sacada_por = v_o where jugador_id = v_e;
      txt := txt || 'dejó cambiar quién la sacó; ';
    exception when others then
      if sqlerrm <> 'FOTO_INMUTABLE' then txt := txt || 'cambiar quién dio ' || sqlerrm || '; '; end if;
    end;
    -- Un alta directa (como service role) con tiempos inventados: los pisa el sello.
    insert into foto_de_carta (jugador_id, club_id, subida_en, ventana_hasta, sacada_por, sacada_en)
      values (v_z, v_club, now() - interval '400 days', now() + interval '1 year', v_o, now());
    select * into r from foto_de_carta where jugador_id = v_z;
    if r.subida_en is distinct from now() or r.ventana_hasta is distinct from now() + interval '15 minutes'
       or r.sacada_en is not null or r.sacada_por is not null then
      txt := txt || 'los tiempos del alta no los puso el servidor: ' || row_to_json(r)::text || '; ';
    end if;
    begin
      update foto_de_carta set ruta = 'otra/ruta.webp' where jugador_id = v_b;
      txt := txt || 'dejó cambiar la ruta; ';
    exception when others then null;  -- columna generada
    end;
    estados[10] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[10] := case when txt = '' then 'FOTO_INMUTABLE al cambiar chico, ventana, cuándo o quién la sacó; la ruta es generada; un alta lleva los tiempos del servidor.' else txt end;


    /* ---------- 11: la limpieza ---------- */

    txt := '';
    select string_agg(
             case when p.ruta = v_huerfana then 'huerfana'
                  when p.ruta = v_ruta_d then 'D'
                  when p.ruta = v_club::text || '/' || v_e::text then 'E'
                  when p.ruta = v_club::text || '/' || v_g::text then 'G'
                  when p.ruta = v_ruta_a then 'A'
                  when p.ruta = v_ruta_b then 'B'
                  else 'otra' end || ':' || p.motivo, ',') into v_detalle
    from fotos_de_carta_para_borrar() p
    where p.ruta in (v_huerfana, v_ruta_a, v_ruta_b, v_ruta_d,
                     v_club::text || '/' || v_e::text, v_club::text || '/' || v_g::text);
    select string_agg(x, ',' order by x) into v_detalle
    from unnest(string_to_array(v_detalle, ',')) as x;
    -- A: sacada (caso 7); D: dejó el club; E: sacada; G: reemplazada; la huérfana sin ficha; B vigente, no.
    if v_detalle is distinct from 'A:sacada,D:fuera_del_club,E:sacada,G:reemplazada,huerfana:sin_ficha' then
      txt := txt || 'la lista es ' || coalesce(v_detalle, 'vacía') || '; ';
    end if;
    if not has_function_privilege('service_role', 'public.fotos_de_carta_para_borrar()', 'execute') then
      txt := txt || 'el service role no la puede ejecutar; ';
    end if;
    if has_function_privilege('authenticated', 'public.fotos_de_carta_para_borrar()', 'execute')
       or has_function_privilege('anon', 'public.fotos_de_carta_para_borrar()', 'execute') then
      txt := txt || 'authenticated o anon la pueden ejecutar; ';
    end if;
    estados[11] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[11] := case when txt = '' then 'Lista sacadas (A, E), la de quien dejó el club (D), la reemplazada sin archivo nuevo (G) y la huérfana; no la vigente (B). Sólo service role.' else txt end;

    /* ---------- 12: mi_foto_de_carta (0075) ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    foreach v_u in array array[v_p, v_o, v_c, v_f, v_s] loop
      perform set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
      if mi_foto_de_carta() is not null then txt := txt || 'sin cuenta de jugador no dio null (' || v_u || '); '; end if;
    end loop;
    -- A: sacada (7). D: dejó el club (8). Z: ventana abierta sin archivo y sin
    -- pertenencia (10). X: ventana abierta sin archivo (3). Ninguno tiene foto y
    -- todos pueden intentar ya (D y Z se van a encontrar con FUERA_DEL_CLUB).
    for r in select * from (values (v_ka, 'A'), (v_kd, 'D'), (v_kz, 'Z'), (v_kx, 'X')) as e(usuario, quien) loop
      perform set_config('request.jwt.claims', json_build_object('sub', r.usuario, 'role', 'authenticated')::text, true);
      v_res := mi_foto_de_carta();
      if v_res is distinct from '{"tieneFoto": false, "subidaEn": null, "proximoCambio": null}'::jsonb then
        txt := txt || r.quien || ' dio ' || coalesce(v_res::text, 'null') || '; ';
      end if;
    end loop;
    -- B subió en su ventana (6), que sigue abierta: tiene foto y puede volver a subir.
    perform set_config('request.jwt.claims', json_build_object('sub', v_kb, 'role', 'authenticated')::text, true);
    v_res := mi_foto_de_carta();
    if (select array_agg(k order by k) from jsonb_object_keys(v_res) k) is distinct from array['proximoCambio', 'subidaEn', 'tieneFoto'] then
      txt := txt || 'las claves son ' || coalesce(v_res::text, 'null') || '; ';
    end if;
    if (v_res->>'tieneFoto')::boolean is not true or (v_res->>'subidaEn')::timestamptz is distinct from now()
       or v_res->>'proximoCambio' is not null then
      txt := txt || 'B con la ventana abierta dio ' || coalesce(v_res::text, 'null') || '; ';
    end if;
    perform set_config('role', v_rol_previo, true);
    -- B "hace 10 días", con la ventana cerrada y el archivo posterior.
    alter table foto_de_carta disable trigger foto_de_carta_sellar;
    update foto_de_carta set subida_en = now() - interval '10 days', ventana_hasta = now() - interval '10 days' + interval '15 minutes'
    where jugador_id = v_b;
    alter table foto_de_carta enable trigger foto_de_carta_sellar;
    perform set_config('role', 'authenticated', true);
    v_res := mi_foto_de_carta();
    if (v_res->>'tieneFoto')::boolean is not true or (v_res->>'subidaEn')::timestamptz is distinct from now() - interval '10 days'
       or v_res->>'proximoCambio' is distinct from to_char((now() + interval '170 days') at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD') then
      txt := txt || 'B a los 10 días dio ' || coalesce(v_res::text, 'null') || '; ';
    end if;
    begin
      perform subir_mi_foto();
      txt := txt || 'mi_foto_de_carta dice en plazo y subir_mi_foto dejó; ';
    exception when others then
      get stacked diagnostics v_detalle = pg_exception_detail;
      if sqlerrm <> 'FOTO_EN_PLAZO' then txt := txt || 'subir a los 10 días dio ' || sqlerrm || '; ';
      elsif v_detalle is distinct from v_res->>'proximoCambio' then
        txt := txt || 'la fecha de FOTO_EN_PLAZO (' || coalesce(v_detalle, 'null') || ') no es la de mi_foto_de_carta; ';
      end if;
    end;
    perform set_config('role', v_rol_previo, true);
    -- B "hace 181 días": puede ya, y subir_mi_foto lo deja.
    alter table foto_de_carta disable trigger foto_de_carta_sellar;
    update foto_de_carta set subida_en = now() - interval '181 days', ventana_hasta = now() - interval '181 days' + interval '15 minutes'
    where jugador_id = v_b;
    alter table foto_de_carta enable trigger foto_de_carta_sellar;
    perform set_config('role', 'authenticated', true);
    v_res := mi_foto_de_carta();
    if (v_res->>'tieneFoto')::boolean is not true or v_res->>'proximoCambio' is not null then
      txt := txt || 'B a los 181 días dio ' || coalesce(v_res::text, 'null') || '; ';
    end if;
    begin
      perform subir_mi_foto();
    exception when others then
      txt := txt || 'mi_foto_de_carta dice que puede y subir_mi_foto dio ' || sqlerrm || '; ';
    end;
    perform set_config('role', v_rol_previo, true);
    -- X sin ninguna fila (nunca subió): sin foto, puede ya, y mirar no crea nada.
    delete from foto_de_carta where jugador_id = v_x;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kx, 'role', 'authenticated')::text, true);
    v_res := mi_foto_de_carta();
    if v_res is distinct from '{"tieneFoto": false, "subidaEn": null, "proximoCambio": null}'::jsonb then
      txt := txt || 'X sin fila dio ' || coalesce(v_res::text, 'null') || '; ';
    end if;
    perform set_config('role', 'anon', true);
    perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
    begin
      perform mi_foto_de_carta();
      txt := txt || 'anon ejecutó mi_foto_de_carta; ';
    exception when insufficient_privilege then null;
    end;
    perform set_config('role', v_rol_previo, true);
    if exists (select 1 from foto_de_carta where jugador_id = v_x) then
      txt := txt || 'mirar creó una fila; ';
    end if;
    estados[12] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[12] := case when txt = '' then 'Null sin cuenta de jugador; sin foto (sacada, fuera del club, ventana sin archivo, sin fila) da false y puede ya; con la ventana abierta, puede ya; a los 10 días, la misma fecha que FOTO_EN_PLAZO; a los 181, puede y subir_mi_foto deja; anon no; no crea nada.' else txt end;


    /* ---------- 13: fotos_del_plantel (0075) ---------- */

    txt := '';
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true);
    v_res := fotos_del_plantel(v_p1);
    -- P1 hoy: A sacada, B con foto (12), E sacada, G subida sin archivo; D dejó el club (no está).
    select string_agg(x, ',' order by x) into v_detalle
    from (
      select case e->>'jugadorId' when v_a::text then 'A' when v_b::text then 'B' when v_d::text then 'D'
                                  when v_e::text then 'E' when v_g::text then 'G' else 'otro' end
             || ':' || coalesce(e->>'tieneFoto', 'null') as x
      from jsonb_array_elements(v_res) e
    ) s;
    if v_detalle is distinct from 'A:false,B:true,E:false,G:false' then
      txt := txt || 'el profe recibió ' || coalesce(v_detalle, v_res::text, 'null') || '; ';
    end if;
    if exists (select 1 from jsonb_array_elements(v_res) e
               where (select array_agg(k order by k) from jsonb_object_keys(e) k) is distinct from array['jugadorId', 'tieneFoto']) then
      txt := txt || 'devuelve algo más que jugadorId y tieneFoto; ';
    end if;
    if position(v_club::text || '/' in coalesce(v_res::text, '')) > 0 then txt := txt || 'devuelve la ruta; '; end if;
    -- Lo mismo que el profe puede leer en storage.objects con las policies de 0074.
    for r in select (e->>'jugadorId')::uuid as j, (e->>'tieneFoto')::boolean as t from jsonb_array_elements(v_res) e loop
      select count(*) into n from storage.objects
      where bucket_id = 'fotos-de-carta' and name = v_club::text || '/' || r.j::text;
      if (n = 1) is distinct from r.t then
        txt := txt || 'para ' || r.j || ' dice ' || r.t || ' y el profe ve ' || n || ' archivos; ';
      end if;
    end loop;
    if fotos_del_plantel(v_p2) is not null then txt := txt || 'el profe recibió otro plantel; '; end if;
    foreach v_u in array array[v_o, v_c, v_ka, v_kb, v_f, v_s] loop
      perform set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
      if fotos_del_plantel(v_p1) is not null then txt := txt || 'no dio null a ' || v_u || '; '; end if;
    end loop;
    -- El otro profe sí recibe el suyo: X, sin foto.
    perform set_config('request.jwt.claims', json_build_object('sub', v_o, 'role', 'authenticated')::text, true);
    v_res := fotos_del_plantel(v_p2);
    if v_res is distinct from jsonb_build_array(jsonb_build_object('jugadorId', v_x, 'tieneFoto', false)) then
      txt := txt || 'el otro profe recibió ' || coalesce(v_res::text, 'null') || '; ';
    end if;
    perform set_config('role', 'anon', true);
    perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
    begin
      perform fotos_del_plantel(v_p1);
      txt := txt || 'anon ejecutó fotos_del_plantel; ';
    exception when insufficient_privilege then null;
    end;
    perform set_config('role', v_rol_previo, true);
    if has_function_privilege('authenticated', 'public.foto_de_carta_vigente(uuid)', 'execute')
       or has_function_privilege('anon', 'public.foto_de_carta_vigente(uuid)', 'execute') then
      txt := txt || 'la interna foto_de_carta_vigente se puede ejecutar; ';
    end if;
    estados[13] := case when txt = '' then 'OK' else 'FALLA' end;
    detalles[13] := case when txt = '' then 'El profe recibe A, B, E y G (D dejó el club) con tieneFoto igual a lo que le dejan leer las policies; sin ruta; null a otro profe, coordinador, jugadores, familia, sin vínculo y para otro plantel; anon no; la interna no se otorga.' else txt end;

    raise exception using errcode = 'ZY001', message = 'fin';

  exception
    when sqlstate 'ZY001' then
      null;  -- salida normal: todo lo escrito arriba quedó deshecho
    when others then
      falla_setup := sqlerrm;
  end;

  perform set_config('role', v_rol_previo, true);

  if falla_setup is not null then
    insert into verificacion_foto values
      (0, 'SETUP', 'ERROR', falla_setup || '  (los casos que no llegaron a correr dicen "no corrió")');
  end if;

  for i in 1..13 loop
    insert into verificacion_foto values (i, nombres[i], estados[i], detalles[i]);
  end loop;
end $$;

select n as "#", caso, estado, detalle
from verificacion_foto
order by n;
