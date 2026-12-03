// Tests del cierre del Chrome que se queda abierto de una lectura anterior (2.4.0).
// El fallo: node muere de golpe, su Chrome sigue vivo con el perfil de la sesión, la siguiente lectura no puede
// arrancar Chrome y salía con un código 4 que culpaba a WhatsApp Web. Lo simulado no abre WhatsApp; la prueba real
// lanza el Chrome de puppeteer sobre un perfil vacío y mata su node con SIGKILL (se salta si no hay Chrome o es Windows).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { usaEstePerfil, leerPuertoDevtools, cerrarNavegadorColgado, esPerfilOcupado, queCerrar, listarProcesos, hayRastro } from '../lib/navegador-colgado.mjs';

const MAC = '/Users/ana/.whatsapp-skill/sesion/session-principal';
const WIN = 'C:\\Users\\Ana Pérez\\.whatsapp-skill\\sesion\\session-principal';

test('reconoce el Chrome de la skill por su perfil, y solo ese', () => {
  assert.equal(usaEstePerfil(`/x/Google Chrome for Testing --headless --user-data-dir=${MAC} --no-sandbox`, MAC, 'darwin'), true);
  assert.equal(usaEstePerfil(`/x/Google Chrome for Testing --user-data-dir=${MAC}`, MAC, 'darwin'), true);
  assert.equal(usaEstePerfil(`/x/Chrome --user-data-dir=${MAC}-2 --no-sandbox`, MAC, 'darwin'), false);      // otro perfil que empieza igual
  assert.equal(usaEstePerfil('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', MAC, 'darwin'), false);   // el Chrome del usuario
  assert.equal(usaEstePerfil('/x/Chrome --user-data-dir=/Users/ana/Library/Application Support/Google/Chrome', MAC, 'darwin'), false);
  // Windows: espacios en la ruta, comillas, mayúsculas distintas y barras al revés
  assert.equal(usaEstePerfil(`"C:\\x\\chrome.exe" --headless --user-data-dir="${WIN}" --no-sandbox`, WIN, 'win32'), true);
  assert.equal(usaEstePerfil(`C:\\x\\chrome.exe --user-data-dir=${WIN.toLowerCase()} --no-sandbox`, WIN, 'win32'), true);
  assert.equal(usaEstePerfil(`C:\\x\\chrome.exe --user-data-dir=${WIN.replace(/\\/g, '/')}`, WIN, 'win32'), true);
  assert.equal(usaEstePerfil('"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --flag-switches-begin', WIN, 'win32'), false);
});

test('lee el puerto de DevTools del perfil y descarta un fichero roto', () => {
  const d = mkdtempSync(join(tmpdir(), 'wa-perfil-'));
  assert.equal(leerPuertoDevtools(d), null);
  writeFileSync(join(d, 'DevToolsActivePort'), '57928\n/devtools/browser/4e34-aa\n');
  assert.deepEqual(leerPuertoDevtools(d), { puerto: 57928, ws: 'ws://127.0.0.1:57928/devtools/browser/4e34-aa' });
  writeFileSync(join(d, 'DevToolsActivePort'), 'basura');
  assert.equal(leerPuertoDevtools(d), null);
  assert.equal(hayRastro(d), true);
  assert.equal(hayRastro(mkdtempSync(join(tmpdir(), 'wa-perfil-'))), false);
});

// Un «sistema» de mentira: procesos que se van cuando se les pide (o no).
function sistema({ procesos, seVanCon = 'cualquiera', devtools = null }) {
  const vivos = new Map(procesos.map((p) => [p.pid, p]));
  const llamadas = [];
  return {
    llamadas, vivos,
    dep: {
      plataforma: 'darwin', esperar: async () => {}, esperaMs: 2000,
      leer: () => { if (!devtools) throw new Error('no hay'); return `${devtools}\n/devtools/browser/abc\n`; },
      conectar: devtools ? async (ws) => { llamadas.push(['conectar', ws]); return { close: async () => { llamadas.push(['close']); vivos.clear(); } }; } : null,
      procesos: () => [...vivos.values()],
      terminar: (pid, forzar) => { llamadas.push([forzar ? 'forzar' : 'terminar', pid]); if (seVanCon === 'cualquiera' || (seVanCon === 'forzar' && forzar)) vivos.delete(pid); return true; },
    },
  };
}
const chromeSkill = (pid) => ({ pid, ordenes: `/x/Google Chrome for Testing --user-data-dir=${MAC} --headless` });
const chromeUsuario = { pid: 900, ordenes: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' };

test('sin navegador colgado no hace nada (ni toca el Chrome del usuario)', async () => {
  const s = sistema({ procesos: [chromeUsuario] });
  const r = await cerrarNavegadorColgado(MAC, s.dep);
  assert.deepEqual(r, { habia: false, cerrado: true, via: 'nada', pids: [] });
  assert.deepEqual(s.llamadas, []);
  assert.ok(s.vivos.has(900));
});

test('con DevTools vivo lo cierra limpio, sin matar procesos', async () => {
  const s = sistema({ procesos: [chromeSkill(101), chromeSkill(102), chromeUsuario], devtools: 57928 });
  s.dep.procesos = () => [...s.vivos.values()];
  // close() deja vivo solo el Chrome del usuario
  s.dep.conectar = async () => ({ close: async () => { s.llamadas.push(['close']); s.vivos.delete(101); s.vivos.delete(102); } });
  const r = await cerrarNavegadorColgado(MAC, s.dep);
  assert.equal(r.cerrado, true); assert.equal(r.via, 'devtools');
  assert.ok(!s.llamadas.some(([k]) => k === 'terminar' || k === 'forzar'));
  assert.ok(s.vivos.has(900));
});

test('sin DevTools, pide cerrar los procesos de ESTE perfil y solo esos', async () => {
  const s = sistema({ procesos: [chromeSkill(201), chromeSkill(202), chromeUsuario] });
  const r = await cerrarNavegadorColgado(MAC, s.dep);
  assert.equal(r.cerrado, true); assert.equal(r.via, 'proceso'); assert.deepEqual(r.pids, [201, 202]);
  assert.deepEqual(s.llamadas, [['terminar', 201], ['terminar', 202]]);
  assert.ok(s.vivos.has(900));
});

test('si no se van por las buenas, los fuerza', async () => {
  const s = sistema({ procesos: [chromeSkill(301)], seVanCon: 'forzar' });
  const r = await cerrarNavegadorColgado(MAC, s.dep);
  assert.equal(r.cerrado, true); assert.equal(r.via, 'forzado');
  assert.deepEqual(s.llamadas, [['terminar', 301], ['forzar', 301]]);
});

test('si no hay forma de cerrarlo, lo dice con sus pid y qué cerrar', async () => {
  const s = sistema({ procesos: [chromeSkill(401)], seVanCon: 'nunca' });
  const r = await cerrarNavegadorColgado(MAC, s.dep);
  assert.equal(r.cerrado, false); assert.deepEqual(r.pids, [401]);
  const mac = queCerrar(MAC, r.pids, 'darwin');
  assert.match(mac, /Google Chrome for Testing/); assert.match(mac, /401/); assert.match(mac, /no tu Chrome/);
  assert.match(queCerrar(WIN, [], 'win32'), /chrome\.exe.*puppeteer/);
});

test('reconoce el error de «perfil ocupado» de puppeteer y no otros', () => {
  assert.equal(esPerfilOcupado(new Error('The browser is already running for /x/session-principal. Use a different `userDataDir` or stop the running browser first.')), true);
  assert.equal(esPerfilOcupado(new Error('Failed to launch the browser process! ... ProcessSingleton ... profile appears to be in use')), true);
  assert.equal(esPerfilOcupado(new Error('Could not find Chrome (ver. 146)')), false);
  assert.equal(esPerfilOcupado(new Error('Waiting failed: 30000ms exceeded')), false);
});

// ── Real: un Chrome huérfano de verdad (node muerto con SIGKILL) se cierra y el perfil queda libre ─────────────
let puppeteer = null;
try { puppeteer = (await import('puppeteer')).default; } catch { /* sin dependencias instaladas */ }
const chromeOk = !!puppeteer && process.platform !== 'win32' && (() => { try { return existsSync(puppeteer.executablePath()); } catch { return false; } })();

test('real: el Chrome de una lectura muerta a medias se cierra y el perfil vuelve a arrancar', { skip: !chromeOk && 'sin Chrome de puppeteer (o Windows): prueba solo en Mac/Linux con la skill instalada', timeout: 120000 }, async () => {
  const perfil = join(mkdtempSync(join(tmpdir(), 'wa-huerfano-')), 'session-principal');
  mkdirSync(perfil);
  // Un node que lanza el Chrome de la skill con este perfil y se mata a sí mismo de golpe, como un Bash que corta.
  const codigo = `const p=(await import(${JSON.stringify(import.meta.resolve('puppeteer'))})).default;`
    + `const b=await p.launch({headless:true,userDataDir:${JSON.stringify(perfil)},args:['--no-sandbox']});`
    + `console.log(b.process().pid);process.kill(process.pid,'SIGKILL');`;
  const h = spawnSync(process.execPath, ['--input-type=module', '-e', codigo], { encoding: 'utf8', timeout: 60000 });
  const pidHuerfano = parseInt(h.stdout, 10);
  assert.ok(pidHuerfano > 0, `no arrancó el huérfano: ${h.stderr}`);
  const delPerfil = () => listarProcesos().filter((p) => usaEstePerfil(p.ordenes, perfil));
  assert.ok(delPerfil().length > 0, 'el Chrome debía seguir vivo tras matar su node');

  // Así fallaba antes: con el huérfano vivo, Chrome no arranca sobre el perfil.
  await assert.rejects(puppeteer.launch({ headless: true, userDataDir: perfil, args: ['--no-sandbox'] }), (e) => esPerfilOcupado(e));

  const r = await cerrarNavegadorColgado(perfil, { conectar: (ws) => puppeteer.connect({ browserWSEndpoint: ws }) });
  assert.equal(r.cerrado, true); assert.equal(r.via, 'devtools');
  assert.equal(delPerfil().length, 0);

  // Y ahora sí arranca.
  const b = await puppeteer.launch({ headless: true, userDataDir: perfil, args: ['--no-sandbox'] });
  await b.close();
});

test('solo se deja de esperar si Chrome no llegó a abrir página', async () => {
  const { chromeNoArranco } = await import('../lib/navegador-colgado.mjs');
  assert.equal(chromeNoArranco(null, false), false);                                    // arrancando todavía
  assert.equal(chromeNoArranco(new Error('The browser is already running'), false), true);   // no arrancó
  // La librería a veces rechaza tarde («Waiting failed») con la página ya abierta: se sigue esperando como antes.
  assert.equal(chromeNoArranco(new Error('Waiting failed: 30000ms exceeded'), true), false);
});
