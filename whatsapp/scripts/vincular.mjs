#!/usr/bin/env node
/**
 * vincular.mjs — enlaza TU WhatsApp con la skill. Se hace UNA sola vez.
 *
 * Lo que hace: arranca la versión web de WhatsApp en un Chrome sin ventana, te abre en el NAVEGADOR una página con el
 * código QR (se recarga sola cada pocos segundos, porque WhatsApp cambia el QR cada ~20 s) y, cuando lo
 * escaneas con el móvil (WhatsApp → Ajustes → Dispositivos vinculados → Vincular un dispositivo), deja la sesión
 * guardada en tu carpeta de datos (~/.whatsapp-skill/sesion; en Windows %USERPROFILE%\.whatsapp-skill\sesion).
 * Nada sale de tu ordenador. Para desvincular: en el móvil, Dispositivos vinculados → cerrar la sesión, y borra esa carpeta.
 *
 * Seguridad: si YA hay una sesión guardada, se niega (escanear un QR de más puede desincronizar tu WhatsApp).
 * Solo con --forzar-revincular, y únicamente cuando el usuario ya sabe que su sesión se perdió.
 *
 *   node vincular.mjs                      # vincula (espera hasta 10 minutos desde que sale el QR)
 *   node vincular.mjs --solo-qr            # comprueba que el QR sale y termina, sin vincular nada
 *   node vincular.mjs --no-abrir           # escribe la página del QR pero no abre el navegador (pruebas)
 *   node vincular.mjs --forzar-revincular  # vincula aunque haya una sesión guardada (la aparta primero)
 *
 * Códigos de salida:
 *   0 vinculado (o --solo-qr correcto) · 1 error al arrancar · 2 WhatsApp rechazó la sesión · 3 no se escaneó a tiempo
 *   4 se escaneó y WhatsApp cerró la sesión · 5 se escaneó y no acabó de sincronizar a tiempo
 *   10 ya hay una sesión guardada (no se hace nada) · 11 falta el Chrome de puppeteer · 12 la sesión la usa otro proceso
 *
 * Nunca mates este proceso: corrompe la sesión. Se cierra solo.
 */
import pkg from 'whatsapp-web.js';
import QRCode from 'qrcode';
import qrTerminal from 'qrcode-terminal';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { existsSync, renameSync, rmSync } from 'fs';
import { execFile } from 'child_process';
import { tmpdir } from 'os';
import { dirSesion, dirCacheWeb, asegurar } from './lib/rutas.mjs';
import { asegurarVersionWeb } from './lib/version-web.mjs';
import { escribirPagina } from './lib/qr-pagina.mjs';
import { tomarBloqueo } from './lib/bloqueo.mjs';
import { limpiarPestanasRestauradas } from './lib/perfil.mjs';
import { cerrarNavegadorColgado, hayRastro } from './lib/navegador-colgado.mjs';
import { crearVinculacion, destinoSesion, escaneado, PLAZOS, SALIDA } from './lib/vinculacion.mjs';

const { Client, LocalAuth } = pkg;
const __dirname = dirname(fileURLToPath(import.meta.url));
const CLIENT_ID = 'principal';                              // el lector usa el mismo
const QR_PNG = join(process.env.WHATSAPP_SKILL_TMP || tmpdir(), 'whatsapp-skill-qr.png');
const QR_HTML = join(process.env.WHATSAPP_SKILL_TMP || tmpdir(), 'whatsapp-skill-qr.html');
const NO_ABRIR = process.argv.includes('--no-abrir');        // para pruebas: escribe la página pero no abre el navegador
const pagina = (op) => { try { escribirPagina(QR_HTML, op); } catch (e) { err(`No pude escribir la página del QR: ${e.message}`); } };
const ESPERA_QR_MS = parseInt(process.env.VINCULAR_ESPERA_QR_MS || String(PLAZOS.qr), 10);
const ESPERA_NAVEGADOR_MS = 2 * 60 * 1000;                   // 30 s (lo de serie) no bastan en un ordenador muy cargado

const SOLO_QR = process.argv.includes('--solo-qr');
const FORZAR = process.argv.includes('--forzar-revincular');
const err = (...a) => console.error(...a);
const hora = (ms = Date.now()) => new Date(ms).toTimeString().slice(0, 8);
const paso = (m) => err(`[${hora()}] ${m}`);               // solo fases, estados y porcentajes: nunca datos de la cuenta

const SESION = join(dirSesion(), `session-${CLIENT_ID}`);
if (existsSync(SESION)) {
  if (!FORZAR) {
    err('### YA HAY una sesión de WhatsApp guardada en este ordenador. No hago nada: escanear un QR de más puede desincronizar tu WhatsApp.');
    err('### Si funciona, no hace falta vincular otra vez. Si la lectura falla con «sesión no válida», cierra primero la sesión en el móvil (Dispositivos vinculados) y relanza con --forzar-revincular.');
    process.exit(10);
  }
  const apartada = `${SESION}.apartada-${Date.now()}`;
  renameSync(SESION, apartada);
  err(`### Sesión anterior apartada en ${apartada} (bórrala cuando confirmes que la nueva funciona).`);
}

const bloqueo = tomarBloqueo();
if (!bloqueo.ok) {
  err('### SESIÓN EN USO por otro proceso. No la toco. Espera a que termine (no lo mates) y repite.');
  process.exit(12);
}

// Guarda: que un rechazo de la librería no mate el proceso a medias.
process.on('unhandledRejection', (e) => err('[guarda] unhandledRejection tragado:', e?.message || e));
process.on('uncaughtException', (e) => err('[guarda] uncaughtException tragado:', e?.message || e));

// Un Chrome de un intento anterior que murió a medias sigue con el perfil abierto: se cierra antes (lib/navegador-colgado.mjs).
if (hayRastro(SESION)) {
  let conectar = null;
  try { const p = (await import('puppeteer')).default; conectar = (ws) => p.connect({ browserWSEndpoint: ws, protocolTimeout: 10000 }); } catch { /* solo por procesos */ }
  const r = await cerrarNavegadorColgado(SESION, { conectar }, (m) => err(`[navegador] ${m}`));
  if (!r.cerrado) err('[navegador] no pude cerrar el navegador de un intento anterior: si no arranca, ciérralo (Google Chrome for Testing / chrome.exe de .cache\\puppeteer) y repite');
}
try { limpiarPestanasRestauradas(SESION); } catch (e) { err(`[perfil] no pude limpiar las pestañas guardadas: ${e.message}`); }
// Versión de WhatsApp Web fijada: sin ella no sale el QR desde el 23-nov-2026 (ver lib/version-web.mjs).
const VW = await asegurarVersionWeb();
if (!VW.ok) err(`[version-web] ${VW.motivo}; pruebo con la versión de hoy`);
const client = new Client({
  authStrategy: new LocalAuth({ clientId: CLIENT_ID, dataPath: dirSesion() }),
  webVersion: VW.version,
  webVersionCache: { type: 'local', path: dirCacheWeb() },
  authTimeoutMs: ESPERA_NAVEGADOR_MS,
  puppeteer: { headless: true, timeout: ESPERA_NAVEGADOR_MS, args: ['--no-sandbox', '--disable-setuid-sandbox'] },
});

// Guarda: la librería NO borra la sesión a nuestras espaldas.
client.authStrategy.logout = async () => {
  err('[guarda] BLOQUEADO: la librería quiso BORRAR la sesión del disco. No la borro.');
};

let cerrando = false;
async function cerrar(code, destino = 'guardar') {
  if (cerrando) return; cerrando = true;
  clearInterval(vigia);
  setTimeout(() => { bloqueo.soltar(); process.exit(code); }, 30000).unref();
  try { await client.destroy(); } catch (e) { err('[cierre] destroy:', e?.message); }
  // Solo la carpeta que creó este proceso; nunca una anterior (esa ya se apartó al empezar). Ver destinoSesion().
  if (destino !== 'guardar' && existsSync(SESION)) {
    try {
      if (destino === 'borrar') rmSync(SESION, { recursive: true, force: true });
      else { const a = `${SESION}.apartada-${Date.now()}`; renameSync(SESION, a); err(`Sesión a medias apartada en ${a} (se puede borrar cuando la nueva funcione).`); }
    } catch (e) { err(`### No pude retirar la sesión a medias (${e.message}). Antes de repetir, cambia de nombre la carpeta ${SESION}`); }
  }
  bloqueo.soltar();
  process.exit(code);
}

/** Abre la página del QR con el navegador por defecto: Mac `open`, Windows `explorer.exe`, Linux `xdg-open`. */
function abrirEnNavegador(ruta) {
  const [cmd, args] = process.platform === 'darwin' ? ['open', [ruta]]
    : process.platform === 'win32' ? ['explorer.exe', [ruta]]     // explorer devuelve código 1 aunque funcione: se ignora
    : ['xdg-open', [ruta]];
  return new Promise((res) => execFile(cmd, args, { windowsHide: true }, (e) => res(process.platform === 'win32' ? true : !e)));
}

const QUITAR = 'Mira en el móvil → Ajustes → Dispositivos vinculados y, si aparece el que acabas de añadir, quítalo (los que ya tenías, no).';
let nQr = 0, limite = null;

const vinculacion = crearVinculacion({
  plazos: { qr: ESPERA_QR_MS },
  alCambiar: (fase) => {
    paso(`fase: ${fase}`);
    if (fase === 'sincronizando') {
      err('QR escaneado. Sincronizando: no cierres nada ni escanees otro; puede tardar varios minutos.');
      pagina({ estado: 'escaneado' });
    }
    if (fase === 'vinculado' && nQr === 0) err('Ya estabas vinculado: WhatsApp no ha pedido ningún QR. No hay nada que escanear.');
  },
  alTerminar: async ({ salida, fase, motivo }) => {
    paso(`fin: salida ${salida} (estaba: ${fase})`);
    const avisar = (estado, mensaje) => { pagina({ estado, mensaje }); return nQr && !SOLO_QR && !NO_ABRIR ? abrirEnNavegador(QR_HTML) : null; };
    if (salida === SALIDA.vinculado && fase === 'vinculado') {
      const me = client.info?.wid?.user ? `+${client.info.wid.user}` : null;
      const quien = me ? `${me}${client.info.pushname ? ` (${client.info.pushname})` : ''}` : null;
      if (quien) err(`LISTO. Vinculado como ${quien}.`);
      else err('Vinculado: la sesión quedó guardada, aunque WhatsApp aún estaba sincronizando. La primera lectura de un chat tardará algo más de lo normal.');
      if (nQr) pagina({ estado: 'listo', mensaje: quien ? `Vinculado como ${quien}.` : 'La sesión quedó guardada.' });
      err('Comprueba en tu móvil → Ajustes → Dispositivos vinculados: debe aparecer un dispositivo nuevo.');
    } else if (salida === SALIDA.sinEscanear) {
      err('### No se escaneó ningún QR a tiempo. No se ha vinculado nada. Vuelve a lanzarlo cuando la persona tenga el móvil en la mano.');
      await avisar('caducado');
    } else if (salida === SALIDA.cerrada) {
      err(`### WHATSAPP CERRÓ LA SESIÓN después del escaneo: ${motivo.texto} (logout_reason=${motivo.codigo ?? 'sin dato'}).`);
      err(`### No enseño otro QR: escanear varias veces seguidas puede acabar en un bloqueo temporal. ${QUITAR}`);
      await avisar('error', `WhatsApp cerró la sesión: ${motivo.texto}. No escanees otro código todavía. ${QUITAR}`);
    } else if (salida === SALIDA.sinTerminar) {
      err(`### El QR se escaneó, pero la sincronización no terminó en ${Math.round(PLAZOS.sincronizar / 60000)} minutos. ${QUITAR}`);
      await avisar('error', `La sincronización no terminó a tiempo. No escanees otro código todavía. ${QUITAR}`);
    } else if (salida === SALIDA.rechazada) {
      err('### WhatsApp rechazó la sesión.');
      await avisar('error', 'WhatsApp rechazó la sesión.');
    } else if (salida === SALIDA.arranque) {
      err('### WhatsApp Web tardó demasiado en cargar (la conexión o un ordenador muy cargado). No se ha vinculado nada.');
      pagina({ estado: 'error', mensaje: 'WhatsApp Web no llegó a cargar. Pídele a Claude que lo vuelva a lanzar.' });
    }
    cerrar(salida, destinoSesion({ salida, fase }));
  },
});

// La librería no avisa del escaneo: `authenticated` llega al final de la sincronización. Se le pregunta a la página.
// Solo se lee si ya hay una cuenta (sí o no) y el estado del socket; el número no sale de la página.
let ultimoEstado = null, mirando = false;
const vigia = setInterval(async () => {
  if (mirando || cerrando || !client.pupPage) return;
  mirando = true;
  try {
    const v = await client.pupPage.evaluate(() => {
      const pedir = (m) => { try { return window.require(m); } catch { return null; } };
      const yo = pedir('WAWebUserPrefsMeUser');
      let cuenta = false;
      try { cuenta = !!(yo?.getMaybeMePnUser?.() || yo?.getMaybeMeLidUser?.()); } catch { /* aún sin cuenta */ }
      return { cuenta, estado: pedir('WAWebBackendEventBus')?.BackendEventBus?.socketState ?? pedir('WAWebSocketModel')?.Socket?.state ?? null };
    });
    if (v.estado !== ultimoEstado) { ultimoEstado = v.estado; paso(`estado de WhatsApp Web: ${v.estado}`); }
    if (escaneado(v)) vinculacion.escaneado();
  } catch { /* la página está cargando o navegando: se vuelve a mirar */ } finally { mirando = false; }
}, 2000);

client.on('qr', async (qr) => {
  if (!vinculacion.qr()) return;
  nQr += 1;
  const n = nQr;
  limite ??= Date.now() + ESPERA_QR_MS;
  const hasta = hora(limite).slice(0, 5);
  try { asegurar(dirname(QR_PNG)); await QRCode.toFile(QR_PNG, qr, { width: 640, margin: 2, errorCorrectionLevel: 'M' }); }
  catch (e) { err(`No pude guardar la imagen del QR: ${e.message}`); }
  try {
    const dataUrl = await QRCode.toDataURL(qr, { width: 640, margin: 2, errorCorrectionLevel: 'M' });
    if (vinculacion.fase !== 'esperando' || n !== nQr) return;   // mientras se dibujaba, se escaneó o salió otro
    pagina({ estado: 'qr', n, dataUrl, hasta });
  } catch (e) { err(`No pude preparar la página del QR: ${e.message}`); }
  paso(`QR #${n}, se puede escanear hasta las ${hasta}: en el móvil, WhatsApp → Ajustes → Dispositivos vinculados → Vincular un dispositivo.`);
  qrTerminal.generate(qr, { small: true }, (q) => console.error(q));
  if (n === 1) {
    err(`La página del QR está en: ${QR_HTML} (y la imagen suelta, por si acaso, en ${QR_PNG})`);
    if (!SOLO_QR && !NO_ABRIR) {
      const ok = await abrirEnNavegador(QR_HTML);
      err(ok ? '(abierta en el navegador; se actualiza sola cada pocos segundos, así que el QR que se ve nunca está caducado)' : '(no pude abrir el navegador; abre tú esa ruta con Chrome, Edge o Safari)');
    }
  }
  if (SOLO_QR) {
    err('--solo-qr: el QR sale correctamente. Termino sin vincular nada.');
    vinculacion.terminar(SALIDA.vinculado);                      // fase «esperando»: la sesión vacía se retira abajo
  }
});

client.on('loading_screen', (p) => { paso(`sincronizando: ${p} %`); vinculacion.escaneado(); });
client.on('authenticated', () => vinculacion.autenticado());
client.on('auth_failure', () => vinculacion.terminar(SALIDA.rechazada));
client.on('disconnected', () => { let url = null; try { url = client.pupPage?.url(); } catch { /* sin página */ } vinculacion.cerrada(url); });
client.once('ready', () => vinculacion.listo());

err('Arrancando WhatsApp (sin ventana)… tarda unos segundos hasta que salga el QR; en un ordenador muy cargado, un par de minutos.');
client.initialize().catch((e) => {
  if (cerrando || vinculacion.fase === 'fin') return;            // al cerrar, la librería rechaza lo que tenía a medias
  const m = e?.message || String(e);
  if (/Could not find (Chrome|browser)/i.test(m)) {
    err('### FALTA EL CHROME DE PUPPETEER.');
    err(`### Arreglo: cd "${__dirname}" && npx puppeteer browsers install chrome`);
    return cerrar(11, 'borrar');
  }
  err('### initialize:', m);
  if (vinculacion.fase === 'sincronizando' || vinculacion.fase === 'vinculado') return;   // ya escaneado: manda su plazo
  vinculacion.terminar(SALIDA.arranque);
});
