-- VITRINA, PULIDO RONDA 2: se descartan 6 stickers del arte y se suman 13 de
-- Newell's (decisión de Tomás, 06/12). Spec: docs/vitrina-pulido/SPEC-2.md. Tasks 4 y 6
-- del plan (la base cambia una sola vez: por eso van en la misma migración).
--
--   Se sacan: estadio-cubierto, tablero-roto, cero-uno, mano-pelota, aro-y-red, basketball
--   Se suman (plancha newells.jpg): rosario, idolo-gambeta, idolo-capitan, idolo-pibe,
--   idolo-dt, idolo-saludo, idolo-melena, idolo-dedo-arriba, idolo-orejas, idolo-sonrisa
--   (raros) y messi-10, maxi-11, idolo-beso-escudo (épicos); todos de sobre.
--   `estrella-74` ya existe (0078/0080): sólo cambia el dibujo, no hay nada que insertar.
--
-- Antes de aplicar: npm run backup (docs/guias/BACKUP.md). Necesita 0080–0084.
-- Orden: backup, `npx supabase db push --remote`, y recién después el deploy del
-- código que ya no los lista (con el código viejo, catalogo.ts rompe al ver un id
-- que la base ya no tiene; con el nuevo, un id viejo en la base).
--
-- Qué hace, en este orden (cada paso depende del anterior):
--   1. escenario_jugador: saca esos stickers de la carta y de los libres.
--   2. sobre_jugador: los saca del contenido de los sobres ya abiertos.
--   3. giro_semanal: borra los giros que dieron uno de ellos (el jugador puede
--      volver a girar esa semana; la fila no tiene otro dato que el premio).
--   4. coleccion_jugador: borra lo que tenían (hay que sacarlo antes del
--      catálogo, por la clave foránea).
--   5. coleccionable: borra los 6 del catálogo. Su trigger de sellado prohíbe el
--      DELETE («lo que existe no se borra»): esta migración es el único caso
--      autorizado, así que lo apaga sólo para este delete y lo vuelve a prender.
--   6. coleccionable: inserta los 13 nuevos. El trigger sólo vigila update y delete,
--      así que el insert no necesita apagarlo (como 0082 y 0084).
--
-- Lo que NO toca, a propósito:
--   * El dominio id_de_sticker: desde 0080 sólo valida el formato; la lista de
--     ids es coleccionable. No hay check que recrear.
--   * compra: es el registro de lo que se pagó (sin clave foránea al catálogo) y
--     COMPRA_INMUTABLE la protege. Si alguien compró uno, queda su fila y sus
--     puntos gastados; si hace falta reintegrar, es una decisión aparte.
--   * Mérito: ningún RPC ni logro entrega `tablero-roto` (sólo estaba en el
--     catálogo como `merito`, sin quien lo diera), así que no hay premio que
--     reemplazar.
--   * La foto «sede» del portal (public/img/fotos/estadio-cubierto): no es un
--     sticker.

do $$
begin
  if to_regclass('public.coleccionable') is null then
    raise exception '0085 necesita 0080 aplicada.';
  end if;
end $$;

-- 1. El escenario: la carta queda sin sticker y los libres, sin esos.
update public.escenario_jugador
set sticker_carta = case
      when sticker_carta in ('estadio-cubierto', 'tablero-roto', 'cero-uno', 'mano-pelota', 'aro-y-red', 'basketball')
      then null else sticker_carta end,
    stickers = coalesce((
      select jsonb_agg(s)
      from jsonb_array_elements(stickers) s
      where s->>'stickerId' not in ('estadio-cubierto', 'tablero-roto', 'cero-uno', 'mano-pelota', 'aro-y-red', 'basketball')
    ), '[]'::jsonb)
where sticker_carta in ('estadio-cubierto', 'tablero-roto', 'cero-uno', 'mano-pelota', 'aro-y-red', 'basketball')
   or exists (
     select 1 from jsonb_array_elements(stickers) s
     where s->>'stickerId' in ('estadio-cubierto', 'tablero-roto', 'cero-uno', 'mano-pelota', 'aro-y-red', 'basketball')
   );

-- 2. Los sobres abiertos: el trigger sólo deja abrir un sobre una vez, así que
-- se apaga para este arreglo del contenido.
alter table public.sobre_jugador disable trigger sobre_jugador_sellar;

update public.sobre_jugador
set contenido = coalesce((
      select jsonb_agg(p)
      from jsonb_array_elements(contenido) p
      where not (p->>'tipo' = 'sticker'
                 and p->>'id' in ('estadio-cubierto', 'tablero-roto', 'cero-uno', 'mano-pelota', 'aro-y-red', 'basketball'))
    ), '[]'::jsonb)
where exists (
  select 1 from jsonb_array_elements(contenido) p
  where p->>'tipo' = 'sticker'
    and p->>'id' in ('estadio-cubierto', 'tablero-roto', 'cero-uno', 'mano-pelota', 'aro-y-red', 'basketball')
);

alter table public.sobre_jugador enable trigger sobre_jugador_sellar;

-- 3. Los giros de la ruleta que dieron uno de ellos.
delete from public.giro_semanal
where premio_tipo = 'sticker'
  and premio_id in ('estadio-cubierto', 'tablero-roto', 'cero-uno', 'mano-pelota', 'aro-y-red', 'basketball');

-- 4. Las colecciones (normal y holo).
delete from public.coleccion_jugador
where tipo = 'sticker'
  and item_id in ('estadio-cubierto', 'tablero-roto', 'cero-uno', 'mano-pelota', 'aro-y-red', 'basketball');

-- 5. El catálogo.
alter table public.coleccionable disable trigger coleccionable_sellar;

delete from public.coleccionable
where tipo = 'sticker'
  and id in ('estadio-cubierto', 'tablero-roto', 'cero-uno', 'mano-pelota', 'aro-y-red', 'basketball');

alter table public.coleccionable enable trigger coleccionable_sellar;

-- 6. Los ídolos y momentos de Newell's. Rareza y origen los espeja
-- src/data/economia.js (CATALOGO): tests/contratoEconomia.test.js compara.
insert into public.coleccionable (tipo, id, rareza, origen) values
  ('sticker', 'rosario', 'raro', 'sobre'),
  ('sticker', 'idolo-gambeta', 'raro', 'sobre'),
  ('sticker', 'idolo-capitan', 'raro', 'sobre'),
  ('sticker', 'idolo-pibe', 'raro', 'sobre'),
  ('sticker', 'idolo-dt', 'raro', 'sobre'),
  ('sticker', 'idolo-saludo', 'raro', 'sobre'),
  ('sticker', 'idolo-melena', 'raro', 'sobre'),
  ('sticker', 'idolo-dedo-arriba', 'raro', 'sobre'),
  ('sticker', 'idolo-orejas', 'raro', 'sobre'),
  ('sticker', 'idolo-sonrisa', 'raro', 'sobre'),
  ('sticker', 'messi-10', 'epico', 'sobre'),
  ('sticker', 'maxi-11', 'epico', 'sobre'),
  ('sticker', 'idolo-beso-escudo', 'epico', 'sobre');
