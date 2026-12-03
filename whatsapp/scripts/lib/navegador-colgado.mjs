// navegador-colgado.mjs — cierra el Chrome de la skill que se quedó abierto de una lectura anterior.
// Por qué (2.4.0, 3-dic-2026): si el proceso de node muere de golpe (el Bash de Claude corta por tiempo, se cierra la
// ventana, Windows lo termina), su Chrome sin ventana sigue vivo con el perfil de la sesión abierto. El candado
// `sesion.lock` se libera (su pid ya no existe), pero el perfil no: la siguiente lectura no puede arrancar Chrome
// («The browser is already running for …»), la librería se lo traga y el lector esperaba 45-150 s para salir con un
// código 4 que culpaba a WhatsApp Web. Reproducido en Mac: un Chrome huérfano sobre el perfil da código 4 siempre.
//
// Orden: 1) por DevTools (el fichero DevToolsActivePort del perfil): conectar y `browser.close()`, un cierre limpio
// que guarda el perfil; 2) si no se puede, buscar los procesos cuya línea de órdenes lleva ESTE perfil
// (`--user-data-dir=<carpeta>`; nunca el Chrome del usuario, que usa otro) y pedirles que se cierren; solo si siguen
// vivos al rato, se fuerza. Quien llama tiene `sesion.lock`, así que cualquier Chrome con este perfil es huérfano.
import { lstatSync, readFileSync } from 'fs';
import { join } from 'path';
import { execFileSync } from 'child_process';

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

/** Lee `DevToolsActivePort` del perfil: primera línea el puerto, segunda la ruta del navegador. */
export function leerPuertoDevtools(carpetaPerfil, leer = (r) => readFileSync(r, 'utf8')) {
  try {
    const [puerto, ruta] = leer(join(carpetaPerfil, 'DevToolsActivePort')).split(/\r?\n/);
    const p = parseInt(puerto, 10);
    if (!(p > 0 && p < 65536) || !ruta || !ruta.startsWith('/devtools/browser/')) return null;
    return { puerto: p, ws: `ws://127.0.0.1:${p}${ruta.trim()}` };
  } catch { return null; }
}

/** Normaliza una ruta para compararla dentro de una línea de órdenes (Windows: sin mayúsculas y con `\`). */
const normal = (s, plataforma) => (plataforma === 'win32' ? String(s).replace(/\//g, '\\').toLowerCase() : String(s));

/** ¿Esta línea de órdenes es de un Chrome que usa exactamente este perfil? */
export function usaEstePerfil(lineaOrdenes, carpetaPerfil, plataforma = process.platform) {
  const l = normal(lineaOrdenes, plataforma);
  const c = normal(carpetaPerfil, plataforma).replace(/[\\/]+$/, '');
  const i = l.indexOf('--user-data-dir=');
  if (i < 0) return false;
  const v = l.slice(i + '--user-data-dir='.length);
  if (v.startsWith('"')) { const j = v.indexOf('"', 1); return (j > 0 ? v.slice(1, j) : v.slice(1)).replace(/[\\/]+$/, '') === c; }
  if (!v.startsWith(c)) return false;
  const resto = v.slice(c.length).replace(/^[\\/]+/, '');
  return resto === '' || /^[\s"]/.test(resto);   // justo después de la carpeta acaba el valor: no vale «…principal-2»
}

/** Procesos del sistema: [{pid, ordenes}]. Mac/Linux con `ps`; Windows con PowerShell (CIM). */
export function listarProcesos(plataforma = process.platform, ejecutar = execFileSync) {
  if (plataforma === 'win32') {
    const ps = "Get-CimInstance Win32_Process -Filter \"Name like '%chrome%'\" | ForEach-Object { \"$($_.ProcessId)`t$($_.CommandLine)\" }";
    const out = ejecutar('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8', windowsHide: true, timeout: 20000 });
    return out.split(/\r?\n/).filter(Boolean).map((l) => { const t = l.indexOf('\t'); return { pid: parseInt(l.slice(0, t), 10), ordenes: l.slice(t + 1) }; }).filter((p) => p.pid > 0);
  }
  const out = ejecutar('ps', ['-axww', '-o', 'pid=,command='], { encoding: 'utf8', timeout: 20000, maxBuffer: 32 * 1024 * 1024 });
  return out.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const m = l.match(/^(\d+)\s+(.*)$/); return m ? { pid: parseInt(m[1], 10), ordenes: m[2] } : null; }).filter(Boolean);
}

/** Termina un pid: con `forzar`, sin contemplaciones. Windows: taskkill (con /T, el árbol entero). */
export function terminarProceso(pid, forzar, plataforma = process.platform, ejecutar = execFileSync) {
  try {
    if (plataforma === 'win32') ejecutar('taskkill', ['/PID', String(pid), '/T', ...(forzar ? ['/F'] : [])], { stdio: 'ignore', windowsHide: true, timeout: 20000 });
    else process.kill(pid, forzar ? 'SIGKILL' : 'SIGTERM');
    return true;
  } catch { return false; }
}

/** Mensaje para la persona cuando no se pudo cerrar: qué cerrar exactamente. */
export function queCerrar(carpetaPerfil, pids = [], plataforma = process.platform) {
  const nombre = plataforma === 'win32' ? '«chrome.exe» (el de la carpeta .cache\\puppeteer, no tu Chrome)' : '«Google Chrome for Testing» (no tu Chrome)';
  const como = plataforma === 'win32' ? 'en el Administrador de tareas (Ctrl+Mayús+Esc), pestaña Detalles' : 'en el Monitor de Actividad';
  return `El navegador sin ventana de la skill sigue abierto de una lectura anterior y no lo pude cerrar${pids.length ? ` (pid ${pids.join(', ')})` : ''}. `
    + `Ciérralo ${como}: proceso ${nombre}, o reinicia el ordenador. Su perfil es ${carpetaPerfil}. Tu WhatsApp Web del navegador no debería molestar (es otro dispositivo vinculado).`;
}

/**
 * Cierra cualquier Chrome que tenga abierto el perfil de la sesión. Devuelve
 * {habia:boolean, cerrado:boolean, via:'nada'|'devtools'|'proceso'|'forzado'|null, pids:number[]}.
 * `dep` se inyecta en las pruebas: { conectar(ws) → browser, procesos() → [{pid,ordenes}], terminar(pid, forzar),
 * leer(ruta), plataforma, esperaMs }.
 */
export async function cerrarNavegadorColgado(carpetaPerfil, dep = {}, log = () => {}) {
  const plataforma = dep.plataforma || process.platform;
  const procesos = dep.procesos || (() => listarProcesos(plataforma));
  const terminar = dep.terminar || ((pid, f) => terminarProceso(pid, f, plataforma));
  const pausa = dep.esperar || esperar;
  const esperaMs = dep.esperaMs ?? 10000;
  const delPerfil = () => { try { return procesos().filter((p) => p.pid !== process.pid && usaEstePerfil(p.ordenes, carpetaPerfil, plataforma)); } catch (e) { log(`no pude listar procesos: ${e.message}`); return []; } };
  const hastaQueSeVayan = async (ms) => { for (let t = 0; t < ms; t += 500) { if (!delPerfil().length) return true; await pausa(500); } return !delPerfil().length; };

  // 1) Cierre limpio por DevTools.
  const dt = leerPuertoDevtools(carpetaPerfil, dep.leer);
  if (dt && dep.conectar) {
    try {
      const browser = await Promise.race([dep.conectar(dt.ws), pausa(5000).then(() => { throw new Error('sin respuesta en 5 s'); })]);
      log(`había un navegador de una lectura anterior (puerto ${dt.puerto}): lo cierro limpio`);
      await Promise.race([browser.close(), pausa(10000)]);
      if (await hastaQueSeVayan(esperaMs)) return { habia: true, cerrado: true, via: 'devtools', pids: [] };
    } catch (e) { log(`DevTools no contesta (${e.message}); busco el proceso`); }
  }

  // 2) Por proceso: primero que se cierre solo; si no, a la fuerza.
  const vivos = delPerfil();
  if (!vivos.length) return { habia: false, cerrado: true, via: 'nada', pids: [] };
  const pids = vivos.map((p) => p.pid);
  log(`navegador de una lectura anterior con el perfil abierto (pid ${pids.join(', ')}): le pido que se cierre`);
  for (const pid of pids) terminar(pid, false);
  if (await hastaQueSeVayan(esperaMs)) return { habia: true, cerrado: true, via: 'proceso', pids };
  log('no se cerró: lo fuerzo');
  for (const p of delPerfil()) terminar(p.pid, true);
  if (await hastaQueSeVayan(esperaMs)) return { habia: true, cerrado: true, via: 'forzado', pids };
  return { habia: true, cerrado: false, via: null, pids: delPerfil().map((p) => p.pid) };
}

/**
 * ¿Hay que dejar de esperar a la página? Solo si `initialize()` falló Y no llegó a haber página: Chrome no arrancó.
 * Si la página existe, un rechazo tardío de la librería («Waiting failed», el `ready` que no llega) no se tiene en
 * cuenta: el lector no depende de su arranque y la página aún puede quedar usable.
 */
export const chromeNoArranco = (errorArranque, hayPagina) => !!errorArranque && !hayPagina;

/** ¿El error de arranque es «el perfil está en uso por otro Chrome»? */
export const esPerfilOcupado = (e) => /already running|ProcessSingleton|profile (is |appears to be )?in use|SingletonLock|user data directory is already in use/i.test(String(e?.message || e || ''));

/** ¿Existe rastro de un navegador en el perfil? (para no listar procesos si no hace falta) */
// lstat y no existsSync: en Mac `SingletonLock` es un enlace a un destino que no existe.
export const hayRastro = (carpetaPerfil) => ['DevToolsActivePort', 'SingletonLock', 'lockfile'].some((f) => { try { lstatSync(join(carpetaPerfil, f)); return true; } catch { return false; } });
