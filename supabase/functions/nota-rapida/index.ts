// Edge Function `nota-rapida`: convierte la nota del profe, ya anonimizada en
// la app, en propuestas de reconocimiento { jugador: "Jugador N", tipo, mensaje }.
// Spec: docs/superpowers/specs/2026-11-29-vitrina-fase-2a-design.md. Cómo
// desplegarla y dónde va la clave: docs/guias/NOTA-RAPIDA.md.
//
// Lo que no se negocia (son datos de menores):
//   * al modelo sólo va texto sin nombres: si aparece un nombre del plantel, 422
//     sin llamar al modelo (validar.js);
//   * no se guarda nada del texto ni de la respuesta, y los logs llevan sólo
//     códigos y cuentas, nunca el texto ni nombres;
//   * sólo el cuerpo técnico del plantel (puede_escribir_plantel: el
//     coordinador puro no), con tope de 20 por profe y día en uso_ia.

import { createClient } from 'npm:@supabase/supabase-js@2.112.4';
import { TIPOS, cuantosNombresEnTexto, esquemaDeRespuesta, filtrarPropuestas, revisarEntrada } from './validar.js';

const TOPE_POR_DIA = 20;
// El body legítimo es una nota de 600 caracteres y unas etiquetas.
const BYTES_MAX = 16_000;
const ESPERA_MODELO_MS = 20_000;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function responder(estado: number, cuerpo: Record<string, unknown>): Response {
  return new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

// Sólo el código y el estado: ni texto, ni nombres, ni el error del proveedor
// (que puede repetir el pedido).
function registrar(codigo: string, extra: Record<string, number> = {}): void {
  console.log(JSON.stringify({ funcion: 'nota-rapida', codigo, ...extra }));
}

function error(estado: number, codigo: string): Response {
  registrar(codigo, { estado });
  return responder(estado, { codigo });
}

// Las claves nuevas vienen como objeto JSON con nombre ("default"); las
// legacy, sueltas. Se prefiere la nueva y se cae a la vieja.
function clave(nuevas: string, legacy: string): string {
  const crudo = Deno.env.get(nuevas);
  if (crudo) {
    try {
      const porNombre = JSON.parse(crudo);
      if (typeof porNombre?.default === 'string') return porNombre.default;
    } catch { /* no era JSON: se usa la legacy */ }
  }
  const vieja = Deno.env.get(legacy);
  if (!vieja) throw new Error('FALTA_CLAVE_SUPABASE');
  return vieja;
}

/** Los nombres del plantel, leídos con la sesión del profe (RLS decide qué ve). */
async function nombresDelPlantel(usuario: ReturnType<typeof createClient>, plantelId: string) {
  const { data, error: e } = await usuario
    .from('jugador')
    .select('nombre_clave, nombre_limpio, pertenencia!inner(plantel_id, hasta)')
    .eq('pertenencia.plantel_id', plantelId)
    .is('pertenencia.hasta', null);
  if (e) throw new Error('NO_SE_LEYO_EL_PLANTEL');
  return (data ?? []).map((f: { nombre_clave: string | null; nombre_limpio: string | null }) => ({
    nombres: [f.nombre_clave, f.nombre_limpio].filter((n): n is string => typeof n === 'string'),
  }));
}

const INSTRUCCION = [
  'Sos asistente de un entrenador de básquet formativo (chicos y chicas).',
  'El entrenador escribió una nota sobre la práctica de hoy. Los jugadores aparecen como «Jugador N».',
  'Proponé reconocimientos sólo para lo que la nota dice explícitamente de un jugador: no inventes.',
  `Tipos posibles: ${TIPOS.join(', ')}.`,
  'Para cada uno, un mensaje corto y positivo dirigido al jugador, en español rioplatense (voseo), sin nombres, de hasta 140 caracteres.',
  'Si la nota no destaca a nadie, devolvé la lista vacía.',
].join('\n');

/**
 * El proveedor, aislado: cambiarlo es reescribir sólo esta función. Gemini, plan
 * gratis (modelo y fuente en docs/guias/NOTA-RAPIDA.md). Devuelve el JSON tal
 * cual; lo filtra filtrarPropuestas.
 */
async function proponer(texto: string, jugadores: string[]): Promise<unknown> {
  const apiKey = Deno.env.get('GEMINI_API_KEY');
  if (!apiKey) throw new Error('FALTA_GEMINI_API_KEY');
  const modelo = Deno.env.get('GEMINI_MODELO') ?? 'gemini-3.5-flash-lite';
  const r = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      signal: AbortSignal.timeout(ESPERA_MODELO_MS),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: INSTRUCCION }] },
        contents: [{ role: 'user', parts: [{ text: `Jugadores: ${jugadores.join(', ')}\n\nNota:\n${texto}` }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseJsonSchema: esquemaDeRespuesta(jugadores),
          temperature: 0.2,
        },
      }),
    },
  );
  if (!r.ok) {
    // El cuerpo del error no se lee ni se loguea: puede traer el pedido.
    await r.body?.cancel();
    throw new Error(`MODELO_${r.status}`);
  }
  const respuesta = await r.json();
  const partes: Array<{ text?: string; thought?: boolean }> = respuesta?.candidates?.[0]?.content?.parts ?? [];
  const salida = partes.filter((p) => !p.thought && typeof p.text === 'string').map((p) => p.text).join('');
  return JSON.parse(salida);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return error(405, 'METODO');

  const autorizacion = req.headers.get('Authorization') ?? '';
  const token = autorizacion.replace(/^Bearer\s+/i, '');
  if (!token) return error(401, 'SIN_SESION');

  const crudo = await req.text();
  if (crudo.length > BYTES_MAX) return error(413, 'PEDIDO_GRANDE');
  let cuerpo: unknown;
  try { cuerpo = JSON.parse(crudo); } catch { return error(400, 'PEDIDO_INVALIDO'); }
  const revision = revisarEntrada(cuerpo);
  if (!revision.ok) return error(revision.codigo === 'TEXTO_LARGO' ? 422 : 400, revision.codigo);
  const { plantelId, texto, jugadores } = revision.entrada;

  const url = Deno.env.get('SUPABASE_URL');
  if (!url) return error(500, 'CONFIGURACION');
  let usuario, servicio;
  try {
    usuario = createClient(url, clave('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    servicio = createClient(url, clave('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  } catch {
    return error(500, 'CONFIGURACION');
  }

  const { data: sesion, error: eSesion } = await usuario.auth.getUser(token);
  if (eSesion || !sesion?.user) return error(401, 'SIN_SESION');

  // Con la sesión del profe: la misma regla que guardar_reconocimientos (0071).
  const { data: puede, error: ePermiso } = await usuario.rpc('puede_escribir_plantel', { p_plantel_id: plantelId });
  if (ePermiso) return error(500, 'NO_SE_VERIFICO_PERMISO');
  if (puede !== true) return error(403, 'SIN_PERMISO');

  // Doble control: antes del tope, así una nota rechazada no gasta un uso.
  let plantel;
  try { plantel = await nombresDelPlantel(usuario, plantelId); } catch { return error(500, 'NO_SE_LEYO_EL_PLANTEL'); }
  if (cuantosNombresEnTexto(texto, plantel) > 0) return error(422, 'NOMBRE_EN_TEXTO');

  // Se cuenta antes de llamar al modelo, en una sola sentencia (0073).
  const { data: usos, error: eUso } = await servicio.rpc('sumar_uso_ia', { p_usuario_id: sesion.user.id });
  if (eUso || typeof usos !== 'number') return error(500, 'NO_SE_CONTO_EL_USO');
  if (usos > TOPE_POR_DIA) return error(429, 'TOPE_DIARIO');

  let crudas: unknown;
  try {
    crudas = await proponer(texto, jugadores);
  } catch (e) {
    const codigo = e instanceof Error && /^(MODELO_\d+|FALTA_GEMINI_API_KEY)$/.test(e.message) ? e.message : 'MODELO_SIN_RESPUESTA';
    registrar(codigo, { estado: 502 });
    return responder(502, { codigo: 'IA_NO_DISPONIBLE' });
  }

  const { propuestas, descartadas } = filtrarPropuestas(crudas, jugadores);
  registrar('OK', { estado: 200, propuestas: propuestas.length, descartadas, usos });
  return responder(200, { propuestas });
});
