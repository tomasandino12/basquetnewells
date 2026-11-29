# Nota rápida con IA: clave de Gemini y despliegue de `nota-rapida`

La Edge Function `supabase/functions/nota-rapida/` recibe la nota del profe **ya anonimizada** («Jugador N», nunca nombres), la manda a Gemini y devuelve propuestas de reconocimiento. Spec: `docs/superpowers/specs/2026-11-29-vitrina-fase-2a-design.md`.

## Proveedor y modelo (verificado el 29/11/2026)

- **Modelo:** `gemini-3.5-flash-lite` (Stable, «Last update: July 2026»; admite *structured outputs*). Se puede cambiar sin tocar código con el secreto `GEMINI_MODELO`.
  Fuente: <https://aistudio.google.com/docs/models> y <https://aistudio.google.com/docs/models/gemini-3.5-flash-lite>.
- **Plan gratis:** en la tabla de precios, Gemini 3.5 Flash-Lite figura «Free of charge» en el Free Tier, y en la fila «Used to improve our products» dice **Yes** para el plan gratis y No para el pago (por eso el aviso de privacidad lo dice). Fuente: <https://aistudio.google.com/docs/pricing>.
- **Límites del plan gratis:** la página general (<https://aistudio.google.com/docs/rate-limits>) no publica los números de Flash-Lite: remite a <https://aistudio.google.com/rate-limit>, que se ve con la cuenta del proyecto. Mirarlos ahí antes de habilitar la función. Los límites son por proyecto de Google y el diario se reinicia a medianoche del Pacífico. Nuestro tope propio es de 20 notas por profe y día (`uso_ia`, 0073).
- **Salida JSON con esquema:** `models/{modelo}:generateContent` (`POST https://generativelanguage.googleapis.com/v1beta/models/{modelo}:generateContent`, clave en el header `x-goog-api-key`), con `generationConfig.responseMimeType = "application/json"` y `generationConfig.responseJsonSchema` (el esquema lo arma `esquemaDeRespuesta` de `validar.js`). Fuente: <https://aistudio.google.com/api-reference/generate-content>. La doc nueva también ofrece la Interactions API (`/v1beta/interactions`, <https://aistudio.google.com/docs/structured-output>); se usa `generateContent` porque la referencia lo sigue listando como método vigente. Si Google lo da de baja, se cambia sólo `proponer()` en `index.ts`.

Antes de cada cambio de modelo, volver a mirar esas páginas y actualizar esta sección.

## 1. Sacar la clave

1. Entrar a <https://aistudio.google.com/apikey> con la cuenta de Google que vaya a ser dueña del proyecto (la del club o la del desarrollador, no la personal de un profe).
2. «Create API key» en un proyecto propio para la app. No pegarla en ningún archivo del repo ni en el chat.

## 2. Ponerla en los secretos de Supabase

Desde la carpeta del proyecto, con la CLI logueada y el proyecto vinculado:

```bash
npx supabase secrets set GEMINI_API_KEY=<la clave>
# opcional: otro modelo sin tocar código
npx supabase secrets set GEMINI_MODELO=gemini-3.5-flash-lite
npx supabase secrets list   # muestra los nombres, no los valores
```

`SUPABASE_URL` y las claves de Supabase las pone la plataforma sola en toda Edge Function: no hay que cargarlas. En producción, un secreto nuevo vale al instante, sin redeploy.

## 3. Desplegar

Requisitos: **0073 aplicada** (backup antes, `docs/guias/BACKUP.md`), porque la función usa `sumar_uso_ia` y `uso_ia`.

```bash
npx supabase functions deploy nota-rapida
```

Se despliega con la verificación de JWT de la plataforma prendida (la opción por defecto): la función es para usuarios con sesión, y además verifica la sesión, que quien llama sea del cuerpo técnico del plantel (`puede_escribir_plantel`) y el tope del día.

## 4. Probar

Con un plantel de prueba (sin chicos reales), desde la app en la vista previa (task 8 del plan): escribir una nota, revisar la vista previa, «Ver qué sale». Respuestas esperables:

| Estado | `codigo` | Qué pasó |
|---|---|---|
| 200 | — | `{ propuestas: [{ jugador, tipo, mensaje }] }` |
| 400 / 422 | `TEXTO_VACIO`, `TEXTO_LARGO`, `JUGADORES_INVALIDOS`, `PLANTEL_INVALIDO` | pedido mal armado |
| 422 | `NOMBRE_EN_TEXTO` | apareció un nombre del plantel: no se llamó al modelo |
| 401 / 403 | `SIN_SESION` / `SIN_PERMISO` | sin sesión, o no es del cuerpo técnico de ese plantel |
| 429 | `TOPE_DIARIO` | pasó las 20 del día |
| 502 | `IA_NO_DISPONIBLE` | el modelo falló o no hay clave: la app abre la carga manual |

Los logs (Dashboard → Edge Functions → nota-rapida → Logs) muestran sólo el código, el estado y cuentas: nunca el texto de la nota.

## Cambiar de proveedor

Todo lo de Gemini está en `proponer()` de `index.ts`. `validar.js` (forma del pedido, control de nombres, filtro de propuestas, esquema) no depende del proveedor. Si el nuevo proveedor recibe datos distintos, actualizar el §6 del aviso de privacidad y subir `VERSION_LEGAL`.
