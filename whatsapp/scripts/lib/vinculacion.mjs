// vinculacion.mjs — los plazos y los finales de la vinculación, sin navegador (así se prueban en segundos).
//
// Por qué (2.5.0, 11-dic-2026): antes un solo plazo de 4 minutos contaba desde el ARRANQUE y solo lo paraba
// `authenticated`, que llega al final de la sincronización. Un QR escaneado en el minuto 3 se cortaba a medio
// sincronizar y se borraba su sesión. Y cuando WhatsApp cerraba la sesión tras el escaneo, la librería volvía a
// empezar y la página enseñaba OTRO QR, invitando a escanear de nuevo.
//
// Fases: arrancando → esperando (hay QR) → sincronizando (QR escaneado) → vinculado → fin.
// Cada fase tiene su propio plazo y entrar en la siguiente anula el anterior.

export const PLAZOS = {
  arranque: 5 * 60 * 1000,        // Chrome y WhatsApp Web hasta enseñar el primer QR (un ordenador muy cargado tarda)
  qr: 10 * 60 * 1000,             // desde el PRIMER QR que se ve, no desde el arranque
  sincronizar: 15 * 60 * 1000,    // desde el escaneo
  listo: 2 * 60 * 1000,           // desde `authenticated`: WhatsApp Web a veces no llega a emitir `ready`
};

// 30 s (lo de serie en puppeteer y en la librería) no bastan para abrir Chrome en un ordenador muy cargado.
export const ESPERA_NAVEGADOR_MS = 2 * 60 * 1000;
export const opcionesNavegador = () => ({
  authTimeoutMs: ESPERA_NAVEGADOR_MS,
  puppeteer: { headless: true, timeout: ESPERA_NAVEGADOR_MS, args: ['--no-sandbox', '--disable-setuid-sandbox'] },
});

// Salidas propias de la vinculación (las demás, en references/salidas.md). 16 y 17 no chocan con las del lector: ahí
// el 4 y el 5 aconsejan reintentar, y tras un escaneo fallido no se lanza otro QR.
export const SALIDA = { vinculado: 0, arranque: 1, rechazada: 2, sinEscanear: 3, cerrada: 16, sinTerminar: 17 };

// Los motivos que distingue WhatsApp Web (su módulo interno WAWebLogoutReasonConstants, LOGOUT_REASON_CODE).
const MOTIVOS = {
  0: 'un fallo interno de WhatsApp Web',
  1: 'falló la sincronización',
  2: 'se agotó el tiempo de la sincronización inicial del historial',
  3: 'la cuenta está bloqueada',
};

/** Motivo del cierre, leído de la dirección a la que salta WhatsApp Web. Devuelve solo el código: nunca la dirección. */
export function motivoCierre(url) {
  let codigo = null;
  try { const v = new URL(url).searchParams.get('logout_reason'); codigo = v && /^\d{1,3}$/.test(v) ? v : null; } catch { /* sin dirección legible */ }
  return { codigo, texto: codigo === null ? 'WhatsApp no dijo el motivo' : MOTIVOS[codigo] || 'motivo desconocido' };
}

/** ¿El teléfono ya aceptó el QR? `cuenta`: la página ya sabe de quién es; `estado`: el del socket de WhatsApp Web. */
export const escaneado = ({ cuenta = false, estado = null } = {}) => cuenta === true || estado === 'CONNECTED';

/**
 * Controla fases y plazos. `alTerminar({ salida, fase, motivo })` se llama UNA vez; después se ignora todo.
 * `poner`/`quitar` son setTimeout/clearTimeout (las pruebas meten los suyos).
 */
export function crearVinculacion({ plazos = {}, alTerminar, alCambiar = () => {}, poner = setTimeout, quitar = clearTimeout }) {
  const P = { ...PLAZOS, ...plazos };
  let fase = 'arrancando', reloj = null;
  const plazo = (ms, fin) => { if (reloj !== null) quitar(reloj); reloj = poner(() => { reloj = null; fin(); }, ms); };
  const pasar = (nueva) => { fase = nueva; alCambiar(nueva); };
  const terminar = (salida, motivo = null) => {
    if (fase === 'fin') return;
    const antes = fase;
    if (reloj !== null) { quitar(reloj); reloj = null; }
    fase = 'fin';
    alTerminar({ salida, fase: antes, motivo });
  };
  plazo(P.arranque, () => terminar(SALIDA.arranque));
  return {
    get fase() { return fase; },
    /** Ha salido un QR. Devuelve si hay que enseñarlo: nunca después de un escaneo ni al terminar. */
    qr() {
      if (fase === 'arrancando') { pasar('esperando'); plazo(P.qr, () => terminar(SALIDA.sinEscanear)); }
      return fase === 'esperando';
    },
    escaneado() {
      if (fase !== 'arrancando' && fase !== 'esperando') return;
      pasar('sincronizando');
      plazo(P.sincronizar, () => terminar(SALIDA.sinTerminar));
    },
    autenticado() {
      if (fase === 'fin' || fase === 'vinculado') return;
      pasar('vinculado');
      plazo(P.listo, () => terminar(SALIDA.vinculado));
    },
    listo() { terminar(SALIDA.vinculado); },
    /** WhatsApp cerró la sesión. Se para siempre: seguir enseñaría un QR nuevo. */
    cerrada(url) { terminar(SALIDA.cerrada, motivoCierre(url)); },
    terminar,
  };
}

/**
 * Qué hacer con la carpeta de sesión que creó este intento: 'guardar' (vinculada), 'apartar' (se escaneó y no acabó
 * bien: no vale, pero no se destruye) o 'borrar' (nadie escaneó: está vacía de valor). Dejarla en su sitio sin estar
 * vinculada haría creer al lector que hay sesión y `vincular.mjs` se negaría a seguir (salida 10).
 */
export function destinoSesion({ salida, fase }) {
  if (salida === SALIDA.vinculado) return fase === 'vinculado' ? 'guardar' : 'borrar';   // --solo-qr acaba en 0 sin vincular
  return salida === SALIDA.cerrada || fase === 'sincronizando' || fase === 'vinculado' ? 'apartar' : 'borrar';
}
