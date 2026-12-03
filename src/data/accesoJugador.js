/*
 * Lista declarada de las funciones que las migraciones de la cuenta de jugador
 * (0029, 0030, 0068, 0070, 0071, 0072, 0073, 0074, 0075 y 0077) otorgan con `grant execute ... to authenticated`. Sin lógica.
 *
 * El jugador comparte el rol `authenticated` con el cuerpo técnico, así que
 * todo lo que se otorga ahí lo puede ejecutar. Lo que lo frena no es el grant
 * sino el cuerpo de cada función (chequea mi_jugador() o el plantel de quien
 * llama). Por eso esta lista existe: tests/contratoAccesoJugador.test.js lee las
 * migraciones y falla si aparece un grant que no está acá, o si acá hay uno que
 * ninguna migración otorga. Sumar una función es sumarla en las dos partes, a
 * propósito.
 */

/**
 * Lo que lee el jugador: funciones y nada más. Ninguna tabla. Las cuatro
 * primeras son de 0030; `mis_practicas` y `mi_asistencia`, de 0068;
 * `mis_preguntas_de_jugadas` (sin la correcta) y `mis_repasos`, de 0070;
 * `mis_reconocimientos` (sin autor) y `mis_misiones` (sin comentario), de 0071; `mis_puntos`
 * (saldo y últimos movimientos, sin autor ni lesión), de 0073; `mi_foto_de_carta` (si tiene
 * foto y desde cuándo la puede cambiar, sin la ruta y sin abrir una subida), de 0075; `mi_coleccion`
 * (lo que tiene y su escenario), `ruleta_estado` (la ruleta de la semana) y `mis_hitos_de_carta` (los cambios
 * de escalón de su carta), de 0077.
 */
export const LECTURA_DEL_JUGADOR = [
  'mi_ficha',
  'mis_recursos',
  'mi_plan',
  'mi_progreso',
  'mis_practicas',
  'mi_asistencia',
  'mis_preguntas_de_jugadas',
  'mis_repasos',
  'mis_reconocimientos',
  'mis_misiones',
  'mis_puntos',
  'mi_foto_de_carta',
  'mi_coleccion',
  'ruleta_estado',
  'mis_hitos_de_carta',
];

/**
 * Lo único que escribe el jugador: marcar que hoy practicó un recurso (0068) y
 * que repasó una jugada, con su respuesta si tiene pregunta (0070). La fecha la
 * pone el servidor. Como `registrar_apertura` (0034), que va aparte.
 *
 * `actualizar_mi_carta` (0072) también escribe (guarda las semanas cerradas de su
 * carta en una tabla cerrada), pero no recibe nada del cliente: el chico, las
 * semanas y la fecha salen de la base, y la cuenta es la de la base. Nadie puede
 * ponerse una stat desde el navegador.
 *
 * `subir_mi_foto` (0074) abre la ventana para subir la foto de su carta a su
 * propia ruta del bucket privado: no recibe nada del cliente y el plazo de 180
 * días lo cuenta la base.
 *
 * `girar_ruleta` (0077) no recibe nada: el premio lo sortea la base, una vez por semana y con 3 entrenamientos.
 * `guardar_mi_escenario` (0077) recibe ids del catálogo, y la base rechaza los que el jugador no tiene.
 */
export const ESCRITURA_DEL_JUGADOR = [
  'marcar_practica', 'marcar_repaso', 'actualizar_mi_carta', 'subir_mi_foto', 'girar_ruleta', 'guardar_mi_escenario',
];

/** Las que usa quien todavía no tiene club, para pedir acceso. */
export const ALTA_DEL_JUGADOR = ['clubes_para_solicitar', 'crear_solicitud_jugador', 'mi_solicitud_jugador'];

/**
 * Las del entrenador del plantel: ver, aprobar, rechazar y revocar, y cuántos
 * del plantel practicaron cada recurso (0068) o repasaron cada jugada (0070),
 * nunca quiénes. Guardar los reconocimientos del día (0071), la puerta por la
 * que entrará también la nota rápida con IA. Y leer la carta actual de los chicos
 * del plantel que ya abrieron su Vitrina (0072), sin la experiencia. Cerrar la práctica (con los
 * reconocimientos, y la base acredita los puntos) y leer el saldo de cada chico del plantel (0073).
 * Sacar la foto de la carta de un chico del plantel si no corresponde (0074) y saber qué chicos del plantel
 * tienen foto, sin la ruta (0075).
 */
export const DEL_CUERPO_TECNICO = [
  'solicitudes_del_plantel',
  'aprobar_solicitud_jugador',
  'rechazar_solicitud_jugador',
  'revocar_cuenta_jugador',
  'practicas_del_plantel',
  'repasos_del_plantel',
  'guardar_reconocimientos',
  'carta_de_mis_jugadores',
  'cerrar_practica',
  'puntos_del_plantel',
  'sacar_foto_de_carta',
  'fotos_del_plantel',
];

/**
 * Funciones de un `check` (0070): no leen ninguna tabla, pero quien inserta
 * tiene que poder ejecutarlas. Van aparte porque no dan acceso a nada.
 */
export const DE_LOS_CHECKS = ['pregunta_opciones_validas'];

/**
 * Las que llaman las policies de storage.objects del bucket fotos-de-carta (0074):
 * la policy corre con el rol de quien pide el archivo, así que authenticated
 * tiene que poder ejecutarlas. Sólo dicen sí o no sobre una ruta, para quien
 * llama: no devuelven ninguna fila.
 */
export const DE_LAS_POLICIES = ['foto_de_carta_puede_ver', 'foto_de_carta_puede_subir'];

export const FUNCIONES_OTORGADAS = [
  ...LECTURA_DEL_JUGADOR,
  ...ESCRITURA_DEL_JUGADOR,
  ...ALTA_DEL_JUGADOR,
  ...DEL_CUERPO_TECNICO,
  ...DE_LOS_CHECKS,
  ...DE_LAS_POLICIES,
];
