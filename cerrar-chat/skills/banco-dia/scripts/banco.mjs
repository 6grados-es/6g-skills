#!/usr/bin/env node
// banco.mjs · Rutina diaria del banco de horas de 6 Grados (skill banco-dia del plugin cerrar-chat) · versión 2, una sola pasada.
// Solo Node 18 o más (módulos node:), sin instalar nada. Trabaja en la carpeta banco-horas de la persona (~/banco-horas).
//
//   node banco.mjs preparar   → manda lo que quedó sin enviar, mide los días que faltan y deja UN fichero para que la IA lo lea
//   node banco.mjs cerrar     → con la estimación de la IA: hace las cuentas, guarda cada día y lo envía
//   node banco.mjs estado     → qué días hay contados, enviados, pendientes y rechazados
//
// `preparar` acaba en una de estas líneas: «AL DÍA…», «EN MARCHA…», «MIDIENDO…» o «LEE <fichero> · ESCRIBE <fichero>».
//
// Por qué aguanta un apagado, un corte o estar sin internet:
//   · Un día está contado si existe dias/<día>.json, y nada más. Lo que falta son los huecos: no hay un «hasta aquí» que avanzar.
//   · Cada fichero se escribe aparte y se cambia de nombre al final: o está entero o no está.
//   · Cada fase deja su resultado (medida, tanda, estimación). Al volver se sigue desde la última: no se mide ni se estima dos veces.
//   · Un día está enviado si la huella de lo que se mandó es la de lo que hay ahora. Sin internet no se apunta y sale en la próxima
//     pasada; si después llega el «cierre» de un chat, la huella cambia y ese día se manda otra vez, sin volver a calcular.
//   · El banco guarda por (chat, día) y reemplaza: mandar dos veces lo mismo no suma. Hoy nunca se cuenta, solo días terminados.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resumir, montar, tapar, PERFILES, PERSONAL } from './pasada.mjs';

export const VERSION = 2;
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.BANCO_DIR || path.join(os.homedir(), 'banco-horas');
const F = (...n) => path.join(DIR, ...n);
const LEER = F('pasada', 'leer.md'), ESTIMACION = F('pasada', 'estimacion.json');
const DIAS_CLAUDE = 29; // Claude borra sus registros a los 30 días
const DIAS_BANCO = 44; // el banco no acepta días más viejos
const ESPERA = Number(process.env.BANCO_ESPERA) || 480000; // lo que se espera a la medida en una llamada: Claude corta las órdenes a los 10 min
const TANDA_MAX = Number(process.env.BANCO_TANDA) || 40000; // letras de datos por tanda: que quepa en una sola lectura

// ── ficheros ──────────────────────────────────────────────────────────────────────────────────────────────────
const crudo = (f) => fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '');
const leer = (f, def = null) => { try { return JSON.parse(crudo(f)); } catch { return def; } };
const borrar = (...l) => l.forEach((f) => fs.rmSync(f, { force: true }));
function cambiar(de, a) {
  // En Windows un antivirus puede tener el fichero cogido un momento.
  for (let i = 0; ; i++) { try { fs.renameSync(de, a); return; } catch (e) { if (i >= 5 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100); } }
}
function escribir(f, x) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const t = `${f}.${process.pid}.tmp`, h = fs.openSync(t, 'w');
  try { fs.writeFileSync(h, typeof x === 'string' ? x : JSON.stringify(x, null, 1)); fs.fsyncSync(h); } finally { fs.closeSync(h); }
  cambiar(t, f);
}
// Solo para las pruebas: se para en seco en un punto, como si se fuera la luz.
const corte = (p) => { if (process.env.BANCO_CORTE === p) process.kill(process.pid, 'SIGKILL'); };

// ── fechas (hora de este ordenador) ───────────────────────────────────────────────────────────────────────────
const fecha = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hoy = () => process.env.BANCO_HOY || fecha(new Date());
const mas = (d, n) => { const t = new Date(d + 'T12:00:00'); t.setDate(t.getDate() + n); return fecha(t); };
const rango = (a, b) => { const l = []; for (let d = a; d <= b; d = mas(d, 1)) l.push(d); return l; };
const esDia = (x) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);

// ── un solo proceso a la vez: el candado vale mientras viva quien lo puso ─────────────────────────────────────
const vive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
export async function conCandado(nombre, hacer) {
  const f = F(nombre);
  fs.mkdirSync(DIR, { recursive: true });
  for (let i = 0; i < 2; i++) {
    try { fs.writeFileSync(f, JSON.stringify({ pid: process.pid, en: Date.now() }), { flag: 'wx' }); break; } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      const c = leer(f, {}), arranque = Date.now() - os.uptime() * 1000 - 60000;
      if (i || (c.pid && vive(c.pid) && c.en > arranque && Date.now() - c.en < 6 * 3600e3)) return { fin: 'en_marcha', dicho: ['EN MARCHA: ya hay otra pasada trabajando. Termino sin hacer nada.'] };
      borrar(f); // quien lo puso murió a medias (se apagó, se cortó)
    }
  }
  try { return await hacer(); } finally { borrar(f); }
}

// ── lo que hay guardado ───────────────────────────────────────────────────────────────────────────────────────
const config = () => leer(F('config.json'), {}) || {};
const estado = () => { const e = leer(F('estado.json'), {}) || {}; e.envios ||= {}; return e; };
const guardarEstado = (e) => escribir(F('estado.json'), e);
const diaGuardado = (d) => { const x = leer(F('dias', `${d}.json`)); return x && x.v === VERSION && Array.isArray(x.sesiones) ? x : null; };
function registro() {
  let t = ''; try { t = crudo(F('registro.jsonl')); } catch { return []; }
  return t.split('\n').flatMap((l) => { try { const r = JSON.parse(l); return r && r.sesion && Array.isArray(r.filas) ? [r] : []; } catch { return []; } });
}
// Lo que apuntó cada chat al cerrarse, por (chat, día): manda sobre lo que estime la rutina, y entre dos cierres el más nuevo.
// El cierre apunta el id entero y la medida solo sus 8 primeras letras: se casan por esas 8.
const corto = (id) => String(id).slice(0, 8);
function cierres() {
  const m = new Map();
  for (const r of registro()) {
    if (r.fuente !== 'cierre') continue;
    for (const dia of new Set(r.filas.map((f) => f && f.dia).filter(esDia))) {
      const k = `${corto(r.sesion)}|${dia}`, ya = m.get(k);
      if (!ya || (r.escrito || '') >= (ya.escrito || '')) m.set(k, { escrito: r.escrito, filas: r.filas.filter((f) => f && f.dia === dia) });
    }
  }
  return m;
}
// Los días por contar: los huecos entre el primero y ayer. El primero se apunta la primera vez, para no perder los que vengan.
function faltan(e) {
  const ayer = mas(hoy(), -1), c = config();
  if (!esDia(e.desde)) { e.desde = esDia(c.desde) ? c.desde : ayer; guardarEstado(e); }
  const desde = esDia(c.desde) && c.desde < e.desde ? c.desde : e.desde, tope = mas(hoy(), -DIAS_CLAUDE);
  const hecho = (d) => (e.enviado_hasta && d <= e.enviado_hasta) || !!diaGuardado(d); // enviado_hasta: lo que mandó la versión 1
  const todos = desde <= ayer ? rango(desde, ayer).filter((d) => !hecho(d)) : [];
  return { dias: todos.filter((d) => d >= tope), perdidos: todos.filter((d) => d < tope) };
}

// ── las filas de un día, como las quiere el banco ─────────────────────────────────────────────────────────────
const cifra = (v) => { if (v && typeof v === 'object') v = v.probable ?? v.prudente ?? v.optimista ?? 0; const n = +v; return Number.isFinite(n) && n > 0 ? +Math.min(500, n).toFixed(3) : 0; };
function limpiar(s, dia, lista, fuente) {
  const partes = lista.map((f) => (+f.parte > 0 ? +f.parte : 0)), total = partes.every((x) => x > 0) ? partes.reduce((a, b) => a + b, 0) : 0;
  return lista.slice(0, 50).map((f, i) => {
    let mec = String(f.mecanismo || '').trim().toUpperCase()[0]; if (!'ABCDP'.includes(mec || '?')) mec = 'A';
    const parte = total ? partes[i] / total : 1 / lista.length;
    const conf = ['alta', 'media', 'baja'].includes(f.confianza) ? f.confianza : 'baja';
    return { sesion: s.id, dia, parte_n: i + 1, parte: +parte.toFixed(4), fuente, chat: s.chat || tapar(f.actividad, 80) || 'Chat sin título', con_claude_min: +(Math.min(1440, s.min) * parte).toFixed(1),
      que_se_hizo: tapar(f.que_se_hizo, 380) || 'Trabajo con Claude', mecanismo: mec, actividad: tapar(f.actividad, 80) || null, sin_ia_h: mec === 'P' ? 0 : cifra(f.sin_ia_h),
      supuesto: tapar(f.supuesto, 380) || 'estimado por lo que salió', confianza: conf, perfil: PERFILES.includes(f.perfil) ? f.perfil : null,
      sistemas: (Array.isArray(f.sistemas) ? f.sistemas : []).map((x) => tapar(x, 80)).filter(Boolean).slice(0, 6),
      pesos: f.pesos && typeof f.pesos === 'object' && !Array.isArray(f.pesos) && Object.keys(f.pesos).length ? f.pesos : null, metricas: s.metricas || {} };
  });
}
const POR_LO_BAJO = { parte: 1, que_se_hizo: 'Consulta sin resultado a la vista', mecanismo: 'A', actividad: 'Consultas cortas', sin_ia_h: 0.083, supuesto: 'sin estimar: 5 min por lo bajo', confianza: 'baja', perfil: PERFILES[6] };
function montarDia(x, deCierre) {
  const filas = x.sesiones.flatMap((s) => { const c = deCierre.get(`${s.id}|${x.dia}`); return c ? limpiar(s, x.dia, c.filas, 'cierre') : limpiar(s, x.dia, s.filas && s.filas.length ? s.filas : [POR_LO_BAJO], 'rutina'); });
  const c = cuenta(filas, x.usos);
  const informe = [`Día ${x.dia}, contado por la rutina diaria en una sola pasada: ${filas.length} filas de ${x.sesiones.length} chats y ${x.usos.length} usos de sistemas. Con Claude, ${es(c.con)} h medidas; ahorro, ${es(c.ahorro)} h antes del tope semanal.`,
    ...filas.map((f) => `· ${f.chat}: ${f.que_se_hizo} (${f.mecanismo}, ${es(f.sin_ia_h)} h sin IA; ${f.supuesto}; confianza ${f.confianza})`), ...x.usos.map((u) => `· ${u.sistema}: ${u.usos} × ${u.unidad}`)].join('\n').slice(0, 20000);
  const envio = { accion: 'dia', version: 1, desde: x.dia, hasta: x.dia, filas, usos: x.usos, preguntas: x.preguntas || [], informe };
  return { envio, cuenta: c, huella: crypto.createHash('sha256').update(JSON.stringify(envio)).digest('hex').slice(0, 24) };
}
const es = (n) => (Math.round(n * 10) / 10).toLocaleString('es-ES');
function cuenta(filas, usos) {
  let con = 0, ahorro = 0;
  for (const f of filas) { con += f.con_claude_min / 60; if (f.mecanismo !== 'P') ahorro += Math.max(0, f.sin_ia_h - f.con_claude_min / 60); }
  for (const u of usos) if (u.evidencia) ahorro += (Math.max(0, u.antes_min - (u.despues_min || 0)) * u.usos) / 60;
  return { con, ahorro };
}
function enLimpio(d, { envio, cuenta: c }) {
  const t = (x) => String(x ?? '').replace(/\|/g, '/');
  return [`# Banco de horas · ${d}`, '', '| Chat | Con Claude | Qué se hizo | Vía | Sin IA | Cómo se ha contado | Lo escribió |', '|---|--:|---|:-:|--:|---|---|',
    ...envio.filas.map((f) => `| ${t(f.chat)} | ${f.con_claude_min} min | ${t(f.que_se_hizo)} | ${f.mecanismo} | ${es(f.sin_ia_h)} h | ${t(f.supuesto)} (${f.confianza}) | ${f.fuente === 'cierre' ? 'el chat al cerrarse' : 'la rutina'} |`),
    ...envio.usos.map((u) => `| ${t(u.sistema)} | sin ti delante | ${u.usos} × ${t(u.unidad)} | D | ${es((u.antes_min * u.usos) / 60)} h | ${t(u.evidencia || 'sin prueba: cuenta 0')} | la rutina |`),
    '', `Con Claude: ${es(c.con)} h. Ahorro: ${es(c.ahorro)} h (antes del tope semanal).`, ''].join('\n');
}

// ── enviar: cada día por su cuenta, y solo lo que no está ya mandado tal cual ─────────────────────────────────
async function enviar(e) {
  const c = config(), base = String(c.base || '').replace(/\/$/, '');
  let clave = ''; try { clave = crudo(F('clave')).trim(); } catch { /* sin clave: se guarda aquí */ }
  const deCierre = cierres(), limite = mas(hoy(), -DIAS_BANCO), porMandar = [];
  let nombres = []; try { nombres = fs.readdirSync(F('dias')); } catch { /* aún no hay días */ }
  for (const d of nombres.map((n) => n.slice(0, 10)).filter((d, i) => esDia(d) && nombres[i] === `${d}.json`).sort()) {
    const x = d >= limite && diaGuardado(d); if (!x) continue;
    const m = montarDia(x, deCierre), ya = e.envios[d] || {};
    if (ya.huella === m.huella) continue;
    if (ya.rechazo && ya.rechazo.huella === m.huella && ya.rechazo.version === VERSION) continue; // mandar lo mismo da lo mismo
    porMandar.push([d, m]);
  }
  if (!porMandar.length) return [];
  if (!base || !clave) { for (const [d, m] of porMandar) { const f = F('dias', `${d}.md`), t = enLimpio(d, m); let ya = ''; try { ya = crudo(f); } catch { /* nuevo */ } if (ya !== t) escribir(f, t); } return [`${porMandar.length} ${porMandar.length === 1 ? 'día guardado' : 'días guardados'} en este ordenador, sin enviar (falta la dirección o la clave del banco).`]; }
  const sinClave = (t) => String(t).split(clave).join('«clave»');
  const dicho = []; let bien = 0, parado = '';
  for (const [d, m] of porMandar) {
    escribir(F('dias', `${d}.md`), enLimpio(d, m));
    let r, j = null;
    try {
      r = await fetch(`${base}/api/horas`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...m.envio, clave }), signal: AbortSignal.timeout(45000) });
      j = await r.json().catch(() => null);
    } catch { parado = 'no hay internet o el banco no responde'; break; }
    corte('enviado');
    // Solo vale el «ok» del banco: la página de entrada de una wifi también contesta 200.
    if (r.ok && j && j.ok === true) { e.envios[d] = { huella: m.huella, en: new Date().toISOString() }; guardarEstado(e); bien++; continue; }
    if (r.status === 401 || r.status === 403) { parado = 'el banco no reconoce la clave: hay que pedir una nueva a 6 Grados'; break; }
    if (r.ok || !j || r.status >= 500 || r.status === 408 || r.status === 429) { parado = `el banco no está disponible (respuesta ${r.status})`; break; }
    const motivo = sinClave([j.error, ...(Array.isArray(j.errores) ? j.errores : [])].filter(Boolean).join(' · ') || `respuesta ${r.status}`).slice(0, 700);
    e.envios[d] = { ...(e.envios[d] || {}), rechazo: { huella: m.huella, version: VERSION, estado: r.status, motivo, en: new Date().toISOString() } }; guardarEstado(e);
    dicho.push(`RECHAZADO el ${d} (respuesta ${r.status}): ${motivo}. Queda guardado aquí.`);
  }
  if (bien) dicho.unshift(`${bien} ${bien === 1 ? 'día enviado' : 'días enviados'}.`);
  if (parado) { const n = porMandar.length - bien - dicho.filter((x) => x.startsWith('RECHAZADO')).length; dicho.push(`${n} ${n === 1 ? 'día espera' : 'días esperan'} a la próxima pasada: ${parado}.`); }
  return dicho;
}

// ── medir: una vez para todos los días que faltan; si se corta después, la medida sirve ───────────────────────
const MEDIDA = F('pasada', 'medida.json'), DETALLE = F('pasada', 'detalle.json'), LISTA = F('pasada', 'medida-lista.json');
// Llevan el comienzo de algunos mensajes: no se quedan.
const limpiarMedida = () => { let l = []; try { l = fs.readdirSync(F('pasada')); } catch { /* no hay */ } borrar(LISTA, ...l.filter((n) => /^(medida|detalle)/.test(n)).map((n) => F('pasada', n))); };
// Mide un proceso aparte, que sigue vivo aunque esta orden se acabe: si tarda más que ESPERA, la próxima llamada recoge la misma medida.
const MIDIENDO = F('pasada', 'medida-en-marcha.json');
const dormir = (ms) => new Promise((r) => { setTimeout(r, ms); });
async function medir(desde, hasta) {
  const l = leer(LISTA);
  if (l && l.desde <= desde && l.hasta >= hasta) { const m = leer(MEDIDA), d = leer(DETALLE); if (m && d) return { m, d }; }
  const fin = Date.now() + ESPERA, otra = leer(MIDIENDO);
  if (otra && otra.pid && otra.desde <= desde && otra.hasta >= hasta && otra.en > Date.now() - os.uptime() * 1000 - 60000 && Date.now() - otra.en < 6 * 3600e3) {
    while (vive(otra.pid) && Date.now() < fin) await dormir(Math.min(500, ESPERA));
    if (vive(otra.pid)) return { sigue: true };
    const x = recoger(otra); if (x !== undefined) return x; // murió a medias: se mide otra vez
  }
  limpiarMedida(); fs.mkdirSync(F('pasada'), { recursive: true });
  const M1 = `${MEDIDA}.${process.pid}.tmp`, D1 = `${DETALLE}.${process.pid}.tmp`; // con su número: si quedó otra medida viva de un corte, no se mezclan
  const c = config(), args = [path.join(AQUI, 'medir.mjs'), '--desde', desde, '--salida', M1, '--detalle', D1];
  if (process.env.BANCO_RAIZ) args.push('--raiz', process.env.BANCO_RAIZ);
  for (const x of [].concat(c.excluir_ruta || [])) args.push('--excluir-ruta', String(x));
  for (const x of [].concat(c.excluir_palabra || [])) args.push('--excluir-palabra', String(x));
  const err = F('pasada', 'medida-error.txt'), h = fs.openSync(err, 'w');
  const p = spawn(process.execPath, args, { cwd: DIR, detached: true, windowsHide: true, stdio: ['ignore', 'ignore', h] });
  fs.closeSync(h);
  let acabo = null; p.on('exit', (c, señal) => { acabo = [c, señal]; }); p.on('error', (e) => { acabo = [e.message]; });
  const yo = { pid: p.pid, en: Date.now(), desde, hasta, M1, D1 };
  if (p.pid) escribir(MIDIENDO, yo);
  corte('midiendo');
  while (!acabo && Date.now() < fin) await dormir(Math.min(200, ESPERA));
  if (!acabo) { p.unref(); return { sigue: true }; }
  const x = recoger(yo); if (x !== undefined) return x;
  let dice = ''; try { dice = crudo(err).trim().split('\n').pop().slice(0, 200); } catch { /* nada */ }
  borrar(MIDIENDO);
  throw new Error(`no se ha podido medir (${acabo.filter((v) => v !== null).join(' ')}): ${dice}`);
}
// La medida que dejó ese proceso: null si no hay registros que medir, undefined si no la acabó.
function recoger({ desde, hasta, M1, D1 }) {
  const m = leer(M1), d = leer(D1);
  if (m && m.ok === false) { borrar(M1, D1, MIDIENDO); return null; }
  if (!m || !d) return undefined;
  cambiar(D1, DETALLE); cambiar(M1, MEDIDA);
  escribir(LISTA, { desde, hasta }); borrar(MIDIENDO);
  return { m, d };
}

// ── la tanda: los días que caben en una lectura, chat a chat y día a día ──────────────────────────────────────
const TANDA = F('pasada', 'tanda.json');
const DEL_BANCO = /banco (?:de horas|del d[ií]a)|banco-dia/i;
function hacerTanda(dias, { m, d }) {
  const c = config(), deCierre = cierres(), casa = os.homedir();
  const porDia = {}, ver = [], ultimo = new Map(); let n = 0, ns = 1000, letras = 0;
  const antes = (id, dia) => rango(mas(dia, -7), mas(dia, -1)).flatMap((x) => { const g = porDia[x] ? null : diaGuardado(x), s = g && g.sesiones.find((y) => y.id === id); return ((s && s.filas) || []).map((f) => tapar(f.que_se_hizo, 90)); }).slice(-4);
  const datos = new Map((m.sesiones || []).map((s) => [s.id, s]));
  const literal = new Map([...Object.entries(d).filter(([k]) => k !== 'automaticas').map(([k, x]) => [k, x.titulo_literal !== false]), ...(d.automaticas || []).map((x) => [x.id, x.titulo_literal !== false])]);
  const nombre = (x) => (literal.get(x.id) === false ? x.titulo || null : null); // un título que es un trozo de mensaje no sale de aquí
  for (const dia of dias) {
    const r = resumir(m, d, { desde: dia, hasta: dia, casa });
    const chats = (r.chats || []).slice(), solos = (r.solos || []).filter((x) => !(x.skills || []).some(([s]) => DEL_BANCO.test(s)) && !DEL_BANCO.test(x.titulo || ''));
    const rutinas = (r.rutinas || []).filter((x) => !DEL_BANCO.test(x.titulo || ''));
    const sesiones = [], cerrados = [], porVer = { chats: [], solos: [] };
    const una = (x, suyo) => {
      const metricas = datos.get(x.id)?.por_dia?.[dia] || {};
      const cierre = deCierre.get(`${x.id}|${dia}`);
      if (cierre) { sesiones.push({ id: x.id, chat: nombre(x), min: x.min || 0, metricas, filas: null }); cerrados.push([x.titulo, ...cierre.filas.map((f) => tapar(f.que_se_hizo, 90))].join(' · ')); return; }
      x.n = suyo ? ++n : ++ns;
      (suyo ? porVer.chats : porVer.solos).push({ ...x, chat: nombre(x), metricas });
    };
    chats.forEach((x) => una(x, true)); solos.forEach((x) => una(x, false));
    // Un chat cerrado con trabajo de un día sin mensajes de la persona (Claude siguió solo) no sale en la medida de ese día: cuenta con
    // 0 minutos. Solo si se conoce, por la medida o por un día ya guardado (uno excluido no entra; en la pasada diaria solo se mide ese día) y la rutina no estima ya el día de al lado: sería contarlo dos veces.
    const vistos = new Set([...(r.chats || []), ...(r.solos || [])].map((x) => x.id));
    const laRutina = (id, x) => !deCierre.has(`${id}|${x}`) && ((datos.get(id)?.por_dia?.[x]?.presencia_min || 0) > 0 || !!diaGuardado(x)?.sesiones?.some((s) => s.id === id));
    const conocido = (id) => literal.has(id) || rango(mas(dia, -DIAS_CLAUDE), mas(dia, -1)).some((x) => !!diaGuardado(x)?.sesiones?.some((s) => s.id === id));
    for (const k of deCierre.keys()) {
      const [id, x] = k.split('|');
      if (x !== dia || vistos.has(id) || laRutina(id, mas(dia, -1)) || laRutina(id, mas(dia, 1)) || !conocido(id)) continue;
      sesiones.push({ id, chat: nombre({ id, titulo: datos.get(id)?.titulo }), min: 0, metricas: {}, filas: null });
    }
    const vista = { dia };
    const enseñar = (x) => { const { id, dia: _, chat, metricas, claude_solo_min, mensajes, palabras, ...o } = x; const prev = ultimo.get(id), a = prev ? [] : antes(id, dia); return { ...o, ...(prev ? { sigue_al: prev } : {}), ...(a.length ? { ya_contado: a } : {}) }; };
    if (porVer.chats.length) vista.chats = porVer.chats.map(enseñar);
    if (porVer.solos.length) vista.solos = porVer.solos.map(enseñar);
    if (rutinas.length) vista.rutinas = rutinas;
    if (cerrados.length && (vista.chats || vista.solos || vista.rutinas)) vista.cerrados = cerrados;
    const pesa = JSON.stringify(vista).length;
    if (Object.keys(porDia).length && letras + pesa > TANDA_MAX) { n -= porVer.chats.length; ns -= porVer.solos.length; break; }
    letras += pesa;
    [...porVer.chats, ...porVer.solos].forEach((x) => ultimo.set(x.id, x.n));
    porDia[dia] = { sesiones, chats: porVer.chats, solos: porVer.solos };
    if (vista.chats || vista.solos || vista.rutinas) ver.push(vista);
  }
  const t = { v: VERSION, id: crypto.randomBytes(3).toString('hex'), dias: Object.keys(porDia), ia: ver.length > 0, porDia };
  borrar(ESTIMACION, LEER);
  if (t.ia) {
    // Una línea por chat: se lee de una vez y sin gastar en espacios.
    const linea = (v) => { const { dia, ...o } = v; return `{"dia":"${dia}",${Object.entries(o).map(([k, l]) => `"${k}":[\n${l.map((x) => JSON.stringify(x)).join(',\n')}\n]`).join(',\n')}}`; };
    escribir(LEER, `${crudo(path.join(AQUI, '..', 'references', 'reglas.md')).trim()}\n\n## Los datos de esta tanda\n\nTanda: ${t.id}\n${Array.isArray(c.antes) && c.antes.length ? `\nLo que ya hacía antes de tener Claude: ${c.antes.map((x) => tapar(x, 160)).slice(0, 60).join(' · ')}\n` : ''}\n${ver.map(linea).join('\n\n')}\n`);
  }
  corte('leer');
  escribir(TANDA, t); // lo último: sin este fichero, la tanda no existe y se vuelve a hacer
  return t;
}

// La estimación vale si se lee entera y es de esta tanda. Una cortada a medias se tira.
function estimacion(t) {
  if (!t.ia) return { filas: [], usos: [], preguntas: [] };
  const x = leer(ESTIMACION);
  return x && x.tanda === t.id && Array.isArray(x.filas) ? x : null;
}
const tanda = () => { const t = leer(TANDA); return t && t.v === VERSION && t.porDia ? t : null; };

function guardarTanda(t, est) {
  const ahora = new Date().toISOString(), ya = new Set(registro().filter((r) => r.fuente === 'rutina').flatMap((r) => r.filas.map((f) => `${r.sesion}|${f.dia}`)));
  const deCierre = cierres(), hechos = [], lineas = [];
  const ultimoDia = t.dias[t.dias.length - 1];
  const sinTitulo = (x) => ({ ...x, titulo: x.chat || 'Trabajo con Claude' }); // para que un trozo de mensaje no acabe de descripción
  for (const dia of t.dias) {
    const p = t.porDia[dia], suyos = new Set([...p.chats, ...p.solos].map((x) => x.n));
    const g = montar({ desde: dia, hasta: dia, medido: true, chats: p.chats.map(sinTitulo), solos: p.solos.map(sinTitulo) },
      { filas: est.filas.filter((f) => f && suyos.has(Number(f.n))), usos: (Array.isArray(est.usos) ? est.usos : []).filter((u) => u && (t.dias.includes(u.dia) ? u.dia === dia : dia === ultimoDia)), preguntas: dia === ultimoDia ? est.preguntas : [] });
    const sesiones = [...p.sesiones];
    for (const x of [...p.chats, ...p.solos]) {
      const filas = g.filas.filter((f) => f.sesion === x.id).map(({ parte, que_se_hizo, mecanismo, actividad, sin_ia_h, supuesto, confianza, perfil, sistemas }) => ({ parte, que_se_hizo, mecanismo, actividad, sin_ia_h, supuesto, confianza, perfil, sistemas }));
      if (!filas.length) continue; // un subchat sin fila: su resultado ya lo cuenta quien lo lanzó
      sesiones.push({ id: x.id, chat: x.chat || null, min: x.min || 0, metricas: x.metricas || {}, filas });
      if (!ya.has(`${x.id}|${dia}`)) lineas.push(JSON.stringify({ v: 1, fuente: 'rutina', escrito: ahora, sesion: x.id, chat: x.titulo || 'Chat sin título', filas: filas.map((f) => ({ dia, ...f })) }));
    }
    const usos = g.usos.map((u) => ({ ...u, sistema: tapar(u.sistema, 80), unidad: tapar(u.unidad, 40) || 'uso', antes_min: Math.min(600, u.antes_min), despues_min: Math.min(600, u.despues_min), usos: Math.min(5000, u.usos), evidencia: tapar(u.evidencia, 200) || null }));
    const x = { v: VERSION, dia, calculado: ahora, sesiones, usos, preguntas: g.preguntas.map((q) => tapar(q, 300)) };
    escribir(F('dias', `${dia}.json`), x);
    corte('dia');
    hechos.push(montarDia(x, deCierre));
  }
  // Para que el chat que se cierre después sepa qué está contado ya. Si la última línea quedó a medias, se salta.
  if (lineas.length) { let pega = ''; try { const s = crudo(F('registro.jsonl')); if (s && !s.endsWith('\n')) pega = '\n'; } catch { /* nuevo */ } fs.appendFileSync(F('registro.jsonl'), pega + lineas.join('\n') + '\n'); }
  corte('registro');
  borrar(TANDA, ESTIMACION, LEER);
  const s = hechos.reduce((a, h) => ({ con: a.con + h.cuenta.con, ahorro: a.ahorro + h.cuenta.ahorro, chats: a.chats + new Set(h.envio.filas.map((f) => f.sesion)).size }), { con: 0, ahorro: 0, chats: 0 });
  return `Contado ${t.dias.length === 1 ? `el ${t.dias[0]}` : `del ${t.dias[0]} al ${ultimoDia} (${t.dias.length} días)`}: ${s.chats} chats, ${es(s.con)} h con Claude, ${es(s.ahorro)} h ahorradas (antes del tope semanal).`;
}

// ── las dos órdenes ───────────────────────────────────────────────────────────────────────────────────────────
const pedir = (t, dicho) => ({ fin: 'leer', tanda: t.id, leer: LEER, escribir: ESTIMACION, dicho: [...dicho, `LEE ${LEER} · ESCRIBE ${ESTIMACION} · y después lanza «cerrar». (${t.dias.length} ${t.dias.length === 1 ? 'día' : 'días'}, tanda ${t.id})`] });
export const preparar = () => conCandado('.en-marcha', async () => {
  const e = estado(), dicho = [];
  const lanza = async () => { dicho.push(...await enviar(e)); };
  let f = faltan(e);
  if (f.perdidos.length && e.perdidos !== f.perdidos[f.perdidos.length - 1]) { dicho.push(`${f.perdidos.length} días sin contar: Claude ya había borrado sus registros (del ${f.perdidos[0]} al ${f.perdidos[f.perdidos.length - 1]}).`); e.perdidos = f.perdidos[f.perdidos.length - 1]; guardarEstado(e); }
  for (;;) {
    let t = tanda();
    if (t) {
      const est = estimacion(t);
      if (!est) { if (fs.existsSync(LEER)) { borrar(ESTIMACION); await lanza(); return pedir(t, [...dicho, 'Sigo con lo que quedó a medias.']); } borrar(TANDA); t = null; }
      else { dicho.push(guardarTanda(t, est)); f = faltan(e); continue; }
    }
    if (!f.dias.length) break;
    const med = await medir(f.dias[0], f.dias[f.dias.length - 1]);
    if (med && med.sigue) { await lanza(); return { fin: 'seguir', dicho: [...dicho, 'MIDIENDO: hay muchos registros y la medida sigue por su cuenta. Lanza otra vez «preparar»: la recoge donde va.'] }; }
    if (!med) { await lanza(); return { fin: 'al_dia', dicho: [...dicho, 'AL DÍA: en este ordenador no hay registros de Claude que medir.'] }; }
    corte('medida');
    t = hacerTanda(f.dias, med);
    corte('tanda');
    if (t.ia) { await lanza(); return pedir(t, dicho); }
  }
  limpiarMedida();
  await lanza();
  return { fin: 'al_dia', dicho: [...dicho, 'AL DÍA: no queda ningún día por contar.'] };
});

export const cerrar = () => conCandado('.en-marcha', async () => {
  const t = tanda(), e = estado();
  if (!t) return { fin: 'seguir', dicho: ['No hay nada que cerrar: lanza «preparar».'] };
  const est = estimacion(t);
  if (!est) return { fin: 'mal', dicho: [`No vale ${ESTIMACION}: tiene que ser un JSON completo, con "tanda":"${t.id}" y su lista "filas". Escríbelo otra vez entero y repite «cerrar».`] };
  const con = new Set(est.filas.map((f) => Number(f && f.n))), sin = Object.values(t.porDia).flatMap((p) => p.chats.map((x) => x.n)).filter((n) => !con.has(n));
  if (sin.length && !t.avisado) { t.avisado = true; escribir(TANDA, t); return { fin: 'mal', sin, dicho: [`Faltan ${sin.length} chats en la estimación (n: ${sin.join(', ')}). Añádelos a ${ESTIMACION} y repite «cerrar»; si no se puede, repítelo igual y entrarán por lo bajo.`] }; }
  const dicho = [guardarTanda(t, est)];
  corte('cerrado');
  dicho.push(...await enviar(e));
  const q = faltan(e).dias.length;
  if (q) return { fin: 'seguir', dicho: [...dicho, `QUEDAN ${q} ${q === 1 ? 'día' : 'días'}: lanza otra vez «preparar».`] };
  limpiarMedida();
  return { fin: 'al_dia', dicho: [...dicho, 'AL DÍA: no queda ningún día por contar.'] };
});

export function comoVa() {
  const e = estado(), f = faltan(e), deCierre = cierres();
  let l = []; try { l = fs.readdirSync(F('dias')).filter((n) => /^\d{4}-\d{2}-\d{2}\.json$/.test(n)).map((n) => n.slice(0, 10)).sort(); } catch { /* nada */ }
  const d = l.map((dia) => [dia, diaGuardado(dia)]).filter(([, x]) => x).map(([dia, x]) => { const m = montarDia(x, deCierre), y = e.envios[dia] || {}; return { dia, chats: x.sesiones.length, con_h: +m.cuenta.con.toFixed(1), ahorro_h: +m.cuenta.ahorro.toFixed(1), estado: y.huella === m.huella ? 'enviado' : y.rechazo?.huella === m.huella ? 'rechazado' : 'sin enviar' }; });
  return { contados: d, por_contar: f.dias, perdidos: f.perdidos, a_medias: !!tanda() };
}

// ── línea de órdenes ──────────────────────────────────────────────────────────────────────────────────────────
let principal = false;
try { principal = !!process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)); } catch { principal = false; }
if (principal) {
  const que = process.argv[2];
  try {
    if (que === 'preparar' || que === 'cerrar') { const r = await (que === 'preparar' ? preparar() : cerrar()); console.log(r.dicho.join('\n')); process.exitCode = r.fin === 'mal' ? 1 : 0; }
    else if (que === 'estado') { const s = comoVa(); console.log(`${s.contados.length} días contados (${s.contados.filter((x) => x.estado === 'enviado').length} enviados, ${s.contados.filter((x) => x.estado === 'rechazado').length} rechazados), ${s.por_contar.length} por contar, ${s.perdidos.length} perdidos.${s.a_medias ? ' Hay una tanda a medias.' : ''}`); for (const x of s.contados) console.log(`${x.dia} · ${x.chats} chats · ${es(x.con_h)} h con Claude · ${es(x.ahorro_h)} h ahorradas · ${x.estado}`); }
    else { console.log('Uso: node banco.mjs preparar | cerrar | estado'); process.exitCode = 2; }
  } catch (e) { console.error(`banco: ${e.message}`); process.exitCode = 1; }
}
