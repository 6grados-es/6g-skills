#!/usr/bin/env node
// pasada.mjs · Banco de horas de 6 Grados · el cálculo en UNA sola pasada.
//
// Hace, sin IA y sin red, todo lo que no es estimar: resume la medida en un fichero corto y, después, las cuentas y el informe.
// En medio, la IA solo lee ese resumen y escribe una estimación por chat. SOLO LEE lo de medir.mjs; no abre conexiones.
//
//   node pasada.mjs resumir --desde AAAA-MM-DD --hasta AAAA-MM-DD [--medida banco-medida.json] [--detalle banco-detalle.json]
//                           [--salida banco-resumen.json] [--para 6grados] [--antes FICHERO]
//   node pasada.mjs cuentas [--resumen banco-resumen.json] [--estimacion banco-estimacion.json] [--medida banco-medida.json]
//                           [--salida banco-desglose.json] [--informe banco-informe.md]
//
// `--para 6grados` monta el paquete que se manda a 6 Grados para que calcule allí: SOLO los campos de CAMPOS_*, sin una palabra
// de los mensajes. El resumen normal lleva además el arranque de unos mensajes (para el Claude de la persona) y no sale del ordenador.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const VERSION_PAQUETE = 1;
export const PERFILES = ['Programación y sistemas', 'Investigación y estrategia', 'Comercial y propuestas', 'Diseño y presentaciones', 'Atención a clientes', 'Edición de vídeo y contenido', 'Asistente y administración'];
export const PERSONAL = 'Gestiones personales';
export const TOPE_A_SEMANA_H = 45;
const CORTO_MIN = 10;

const esDia = (x) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
const dia0 = (x) => Date.parse(x + 'T00:00:00Z');
const diasEntre = (a, b) => Math.round((dia0(b) - dia0(a)) / 864e5) + 1;
const r1 = (n) => Math.round(n * 10) / 10;
const r2 = (n) => Math.round(n * 100) / 100;
const suma = (l, f) => l.reduce((n, x) => n + (Number(f(x)) || 0), 0);
const es = (n) => r1(n).toLocaleString('es-ES');

// ── lo que puede salir en un nombre ───────────────────────────────────────────────────────────────────────────
// Un título o el nombre de un fichero puede llevar un DNI, un IBAN, un teléfono, un correo o una clave: se tapan siempre.
export function tapar(x, max = 90) {
  return [...String(x ?? '').replace(/\s+/g, ' ').trim()
    .replace(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.\p{L}{2,}/gu, '[correo]')
    .replace(/\b[A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]{4}){3,8}(?:[ -]?[A-Z0-9]{1,4})?\b/gi, '[cuenta]')
    .replace(/\b(?:[XYZ][ .-]?)?\d{1,2}[ .]?\d{3}[ .]?\d{3}[ .-]?[A-Z]\b|\b[XYZ][ -]?\d{7}[ -]?[A-Z]\b|\b[A-HJNP-SUVW][ -]?\d{7}[ -]?[0-9A-J]\b/gi, '[documento]')
    .replace(/(?:sk|pk|rk|gh[pousr]|sbp|xox[abp]|6gh|eyJ|AKIA|AIza)[-_A-Za-z0-9.]{8,}/g, '[clave]')
    .replace(/(?=[A-Za-z0-9_-]*\d)(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9]{24,}/g, '[clave]')
    .replace(/(?:\+?\d[ .-]?){9,}/g, (m) => (/^\d{4}-\d{2}-\d{2}/.test(m) ? m.slice(0, 10) + ' ' : '[número] '))]
    .slice(0, max).join('').trim();
}
// Fuera la carpeta del usuario (su nombre): ~/…, /Users/nombre/…, /home/nombre/…, C:/Users/nombre/…
const partes = (r) => String(r).replace(/\\/g, '/').replace(/^(?:~|(?:[A-Za-z]:)?\/(?:Users|home)\/[^/]+)(?=\/|$)/i, '').split('/').filter(Boolean);
// De una ruta salen, como mucho, las dos últimas carpetas (nunca la ruta entera ni el usuario).
const carpetaCorta = (r) => tapar(partes(r).filter((p) => p !== '~' && !/^[A-Z]:$/i.test(p)).slice(-2).join('/'), 80);
const CODIGO = /\.(m?[jt]sx?|c[jt]s|py|sh|zsh|ps1|bat|css|scss|html?|vue|svelte|php|rb|go|rs|java|kt|swift|c|h|cpp|cs|sql|gs|lua|r)$/i;
const RUIDO = /[\\/](?:scratchpad|node_modules|tasks|tool-results|memory)[\\/]|^(?:\/private)?\/(?:tmp|var)\/|[\\/]AppData[\\/]Local[\\/]Temp[\\/]/i;

// Lo que se puede contar de un fichero que salió, abriéndolo aquí: solo un número (secciones de una página, palabras de un texto).
function contar(ruta, casa) {
  try {
    const f = ruta.startsWith('~') ? path.join(casa, ruta.slice(1)) : ruta;
    if (!/\.(html?|md|txt)$/i.test(f) || fs.statSync(f).size > 6e6) return null;
    const t = fs.readFileSync(f, 'utf8');
    if (/\.html?$/i.test(f)) { const n = (t.match(/<section\b/gi) || []).length; return n > 1 ? `${n} secciones` : null; }
    const p = t.split(/\s+/).filter(Boolean).length;
    return p > 50 ? `${Math.round(p / 50) * 50} palabras` : null;
  } catch { return null; }
}

function obraDe(obra, desde, hasta, { casa, abrir = true } = {}) {
  const o = { codigo: 0, texto: 0, commits: 0, despliegues: 0, agentes: 0, skills: new Map(), fich: new Map() };
  for (const [dia, d] of Object.entries(obra || {})) {
    if (dia < desde || dia > hasta) continue;
    o.commits += d.commits || 0; o.despliegues += d.despliegues || 0; o.agentes += d.agentes || 0;
    for (const [s, n] of d.skills || []) o.skills.set(s, (o.skills.get(s) || 0) + n);
    for (const [f, v, l] of d.ficheros || []) {
      const cod = CODIGO.test(f);
      if (cod) o.codigo += l; else o.texto += l;
      if (RUIDO.test(f)) continue;
      const a = o.fich.get(f) || [0, 0];
      o.fich.set(f, [a[0] + v, a[1] + l]);
    }
  }
  const orden = [...o.fich].sort((a, b) => b[1][1] - a[1][1]);
  return { codigo: o.codigo, texto: o.texto, commits: o.commits, despliegues: o.despliegues, agentes: o.agentes, n_ficheros: orden.length,
    skills: [...o.skills].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n, v]) => [tapar(n, 60), v]),
    ficheros: orden.slice(0, 12).map(([f, [v, l]]) => { const c = abrir ? contar(f, casa) : null; return [tapar(partes(f).slice(-2).join('/'), 100), v, l, ...(c ? [c] : [])]; }) };
}

// Los ÚNICOS campos que lleva el paquete para 6 Grados. El servidor rechaza cualquier otro (validarPaquete).
export const CAMPOS_PAQUETE = ['v', 'para', 'desde', 'hasta', 'medido', 'antes', 'tiempo', 'chats', 'solos', 'rutinas'];
export const CAMPOS_CHAT = ['n', 'id', 'titulo', 'dia', 'min', 'claude_solo_min', 'mensajes', 'palabras', 'carpeta', 'carpetas_nuevas', 'codigo', 'texto', 'commits', 'despliegues', 'agentes', 'n_ficheros', 'skills', 'ficheros'];
export const CAMPOS_SOLO = ['n', 'id', 'titulo', 'dia', 'carpeta', 'programada', 'codigo', 'texto', 'commits', 'despliegues', 'agentes', 'n_ficheros', 'skills', 'ficheros'];
export const CAMPOS_RUTINA = ['titulo', 'carpeta', 'programada', 'veces'];
export const CAMPOS_TIEMPO = ['presencia_h', 'escribir_h', 'palabras', 'caracteres', 'claude_solo_h'];
const solo = (o, campos) => Object.fromEntries(campos.filter((k) => o[k] !== undefined && o[k] !== null && o[k] !== 0 && !(Array.isArray(o[k]) && !o[k].length)).map((k) => [k, o[k]]));

export function resumir(m, d, { desde, hasta, para = 'claude', antes = [], casa = '', abrir = true }) {
  if (!esDia(desde) || !esDia(hasta) || desde > hasta) throw new Error('Faltan --desde y --hasta (AAAA-MM-DD).');
  const fuera = para === '6grados';
  const dentro = (x) => x >= desde && x <= hasta;
  const chats = [], t = { presencia: 0, escribir: 0, palabras: 0, caracteres: 0, solo: 0 };
  for (const s of m.sesiones || []) {
    const dias = Object.entries(s.por_dia || {}).filter(([k]) => dentro(k));
    // Con la medida antigua (sin por_dia) solo hay minutos por día.
    const viejos = s.por_dia ? [] : Object.entries(s.dias || {}).filter(([k]) => dentro(k)).map(([k, v]) => [k, { presencia_min: v }]);
    const l = dias.length ? dias : viejos;
    const min = suma(l, ([, x]) => x.presencia_min);
    if (!l.length || (min <= 0 && !suma(l, ([, x]) => x.mensajes))) continue;
    t.presencia += min; t.escribir += suma(l, ([, x]) => x.escribir_min); t.palabras += suma(l, ([, x]) => x.palabras);
    t.caracteres += suma(l, ([, x]) => x.caracteres); t.solo += suma(l, ([, x]) => x.claude_solo_min);
    const det = (d && d[s.id]) || {};
    const o = det.obra ? obraDe(det.obra, desde, hasta, { casa, abrir }) : { skills: (s.skills || []).map((x) => [tapar(x, 60), 1]), commits: suma(l, ([, x]) => x.commits), despliegues: suma(l, ([, x]) => x.despliegues), agentes: suma(l, ([, x]) => x.agentes), ficheros: (det.ficheros || []).filter(([f]) => !RUIDO.test(f)).slice(0, 12).map(([f, v]) => [tapar(partes(f).slice(-2).join('/'), 100), v]) };
    const nuevas = Object.entries(s.escritos_nacen || {}).filter(([k, f]) => f && dentro(f) && !RUIDO.test(k + '/')).map(([k, f]) => [carpetaCorta(k), f]);
    const primero = (l.find(([, x]) => x.presencia_min > 0) || l[0])[0];
    const c = { id: s.id, titulo: !s.titulo || (fuera && det.titulo_literal !== false) ? 'Chat sin título' : tapar(s.titulo), dia: primero, min: r1(min), claude_solo_min: Math.round(suma(l, ([, x]) => x.claude_solo_min)),
      mensajes: suma(l, ([, x]) => x.mensajes), palabras: suma(l, ([, x]) => x.palabras), carpeta: carpetaCorta(s.carpeta || ''), carpetas_nuevas: nuevas, ...o };
    if (!fuera) c.arranques = (det.mensajes || []).filter(([h]) => dentro(h.slice(0, 10))).map(([, x]) => tapar(x, 110)).filter((x) => x.length > 12).slice(0, 8);
    chats.push(solo(c, fuera ? CAMPOS_CHAT : [...CAMPOS_CHAT, 'arranques']));
  }
  chats.sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0)).forEach((c, i) => { c.n = i + 1; });
  // Lo que trabajó sin la persona y dejó algo: cada subchat, con lo que escribió.
  const solos = ((d && d.automaticas) || []).map((s) => {
    const dias = Object.keys(s.obra || {}).filter(dentro).sort();
    if (!dias.length) return null;
    const o = obraDe(s.obra, desde, hasta, { casa, abrir });
    if (!o.n_ficheros && !o.commits && !o.despliegues) return null;
    return solo({ id: s.id, titulo: !s.titulo || (fuera && s.titulo_literal !== false) ? 'Trabajo sin título' : tapar(s.titulo), dia: dias[0], carpeta: carpetaCorta(s.carpeta || ''), programada: !!s.programada, ...o }, CAMPOS_SOLO);
  }).filter(Boolean).sort((a, b) => (b.codigo || 0) + (b.texto || 0) - (a.codigo || 0) - (a.texto || 0)).slice(0, 60);
  solos.forEach((c, i) => { c.n = 1001 + i; });
  // Las rutinas, agrupadas por nombre: cuántas veces arrancaron. El nombre solo sale si es una tarea programada (lo puso la persona).
  const rutinas = (m.automaticas || []).map((x) => ({ titulo: fuera && !x.programada ? 'Trabajo sin título' : tapar(x.titulo, 60), carpeta: carpetaCorta(x.carpeta || ''), programada: !!x.programada, veces: suma(Object.entries(x.por_dia || {}).filter(([k]) => dentro(k)), ([, v]) => v) }))
    .filter((x) => x.veces && x.programada).map((x) => solo(x, CAMPOS_RUTINA));
  return solo({ v: VERSION_PAQUETE, para, desde, hasta, medido: true, antes: antes.map((x) => tapar(x, 160)).slice(0, 60),
    tiempo: { presencia_h: r1(t.presencia / 60), escribir_h: r1(t.escribir / 60), palabras: t.palabras, caracteres: t.caracteres, claude_solo_h: r1(t.solo / 60) }, chats, solos, rutinas }, CAMPOS_PAQUETE);
}

// ── de la estimación de la IA a las filas del banco ───────────────────────────────────────────────────────────
// Estimación: {filas:[{n, m, h, s, q, a, c, p, x, parte}], usos:[{sistema, unidad, antes_min, usos, evidencia, dia}], preguntas:[]}
//   n el número del chat · m la vía (A B C D P) · h horas sin IA · s la cuenta · q qué se hizo · a actividad · c confianza (alta,
//   media, baja) · p perfil (1-7) · x sistemas · parte fracción del chat (si va en varias filas).
// Nunca falla por un hueco: lo que la IA se dejó entra por lo bajo, con confianza baja y dicho en el informe.
const CONF = { a: 'alta', m: 'media', b: 'baja' };
export function montar(res, est) {
  const avisos = [], filas = [];
  const todos = new Map([...(res.chats || []), ...(res.solos || [])].map((c) => [c.n, c]));
  const por = new Map();
  for (const f of Array.isArray(est && est.filas) ? est.filas : []) {
    const c = todos.get(Number(f && f.n));
    if (!c) { avisos.push(`Una fila nombra un chat que no existe (${f && f.n}) y no cuenta.`); continue; }
    if (!por.has(c.n)) por.set(c.n, []);
    por.get(c.n).push(f);
  }
  let faltan = 0;
  for (const c of todos.values()) {
    const min = c.min || 0;
    let l = por.get(c.n);
    if (!l) {
      if (c.n > 1000) continue; // un subchat sin fila: su resultado ya lo cuenta el chat que lo lanzó
      faltan++;
      l = [{ m: 'A', h: Math.max(5, Math.min(min, CORTO_MIN)) / 60, s: 'sin estimar: 5 min por lo bajo', q: 'Consulta sin resultado a la vista', a: 'Consultas cortas', c: 'baja', p: 7 }];
    }
    const dadas = l.map((f) => (Number(f.parte) > 0 ? Number(f.parte) : null));
    const sp = dadas.some((x) => x === null) ? null : suma(dadas, (x) => x);
    l.forEach((f, i) => {
      const parte = sp ? dadas[i] / sp : 1 / l.length;
      let mec = String(f.m || '').trim().toUpperCase()[0];
      if (!'ABCDP'.includes(mec || '?')) { mec = 'A'; avisos.push(`El chat ${c.n} venía sin vía: va a «lo que ya hacía».`); }
      const h = mec === 'P' ? 0 : Math.min(500, Math.max(0, Number(f.h) || 0));
      let conf = CONF[String(f.c || 'b').toLowerCase()[0]] || 'baja', sin = h;
      const visto = c.n_ficheros || c.commits || c.despliegues || (c.skills || []).length || (c.agentes || 0);
      const nota = [];
      // Más de 20 veces su rato y sin nada a la vista: se queda en 20 veces.
      if (mec !== 'P' && c.n < 1000 && h * 60 > 20 * Math.max(min * parte, 1) && !visto) { sin = Math.min(h, Math.max(20 * min * parte, 10) / 60); conf = 'baja'; nota.push('recortado: no se ve el resultado'); }
      // Lo construido se cruza con el código escrito: 30 líneas por hora, y solo las que le tocan por su parte del chat
      // (cargarle todas a una parte pequeña multiplicaba su cifra). Si las dos cuentas difieren más del doble, la media.
      if (mec === 'C' && c.codigo) {
        const suyas = c.codigo * parte, lin = suyas / 30;
        if (sin > 2 * lin || lin > 2 * sin) { const v = (sin + lin) / 2; nota.push(`${Math.round(suyas)} líneas ÷ 30 = ${es(lin)} h; media ${es(v)} h`); sin = v; if (conf === 'alta') conf = 'media'; }
        else nota.push(`${Math.round(suyas)} líneas ÷ 30 = ${es(lin)} h`);
      }
      const x = (Array.isArray(f.x) ? f.x : f.x ? [f.x] : []).map((y) => String(y).trim().slice(0, 80)).filter(Boolean).slice(0, 6);
      filas.push({ sesion: c.id, chat: c.titulo || 'Chat sin título', dia: c.dia, parte: Math.round(parte * 1e4) / 1e4, parte_n: i + 1, con_claude_min: r2(min * parte),
        que_se_hizo: String(f.q || c.titulo || 'Trabajo con Claude').slice(0, 380), mecanismo: mec, actividad: String(f.a || '').slice(0, 80) || null, sin_ia_h: r2(sin),
        supuesto: [String(f.s || 'estimado por el título').slice(0, 260), ...nota].join('; ').slice(0, 390), confianza: conf, perfil: PERFILES[Number(f.p) - 1] || PERFILES[6], sistemas: x });
    });
  }
  if (faltan) avisos.push(`${faltan} ${faltan === 1 ? 'chat ha entrado' : 'chats han entrado'} por lo bajo (5 min) porque la estimación no ${faltan === 1 ? 'lo' : 'los'} traía.`);
  const vistos = new Set();
  const usos = (Array.isArray(est && est.usos) ? est.usos : []).map((u) => ({ dia: esDia(u.dia) && u.dia >= res.desde && u.dia <= res.hasta ? u.dia : res.hasta, sistema: String(u.sistema || '').trim().slice(0, 80), unidad: String(u.unidad || 'uso').slice(0, 80),
    antes_min: Math.max(0, Number(u.antes_min) || 0), despues_min: Math.max(0, Number(u.despues_min) || 0), usos: Math.max(0, Math.round(Number(u.usos) || 0)), evidencia: String(u.evidencia || '').slice(0, 200) || null }))
    .filter((u) => { const k = u.dia + '|' + u.sistema.toLowerCase(); if (!u.sistema || !u.usos || vistos.has(k)) return false; vistos.add(k); return true; });
  return { periodo: { desde: res.desde, hasta: res.hasta }, medido: res.medido !== false, filas, usos, preguntas: (Array.isArray(est && est.preguntas) ? est.preguntas : []).map((x) => String(x).slice(0, 300)).slice(0, 12), avisos };
}

// ── las cuentas (las del prompt, sin sumar de cabeza) ─────────────────────────────────────────────────────────
export function sumar(g) {
  const dias = diasEntre(g.periodo.desde, g.periodo.hasta);
  const topeable = (f) => f.mecanismo === 'A' && f.actividad !== PERSONAL;
  const a = suma(g.filas.filter(topeable), (f) => f.sin_ia_h), tope = (TOPE_A_SEMANA_H * dias) / 7, k = a > tope ? tope / a : 1;
  const mec = {}, perfil = {}, sis = {};
  let sin = 0, con = 0, ahorro = 0;
  const masSis = (n, h) => { const s = (sis[n] ??= { veces: 0, h: 0 }); s.h += h; return s; };
  const filas = g.filas.map((f) => {
    const s = topeable(f) ? f.sin_ia_h * k : f.sin_ia_h, c = f.con_claude_min / 60;
    const ah = f.mecanismo === 'P' ? 0 : Math.max(0, s - c);
    if (f.mecanismo !== 'P') {
      const cual = f.actividad === PERSONAL ? 'Personal' : f.mecanismo;
      const m = (mec[cual] ??= { chats: 0, con: 0, sin: 0, ahorro: 0 });
      m.chats++; m.con += c; m.sin += s; m.ahorro += ah; sin += s; con += c; ahorro += ah;
      perfil[f.perfil] = (perfil[f.perfil] || 0) + s;
      f.sistemas.forEach((n, i) => { const w = f.mecanismo === 'C' ? Math.min(0.03, 1 / f.sistemas.length) : f.pesos ? f.pesos[n] || 0 : i ? 0 : 1; masSis(n, ah * w).veces++; });
    }
    return { ...f, sin_ia_h: r2(s), ahorro_h: r2(ah) };
  });
  for (const u of g.usos) {
    const h = u.evidencia ? (Math.max(0, u.antes_min - u.despues_min) * u.usos) / 60 : 0, s = u.evidencia ? (u.antes_min * u.usos) / 60 : 0;
    const m = (mec.D ??= { chats: 0, con: 0, sin: 0, ahorro: 0 });
    m.sin += s; m.ahorro += h; sin += s; ahorro += h; perfil[PERFILES[6]] = (perfil[PERFILES[6]] || 0) + s;
    masSis(u.sistema, h).veces += u.usos;
  }
  const jornada = (40 * dias) / 7;
  return { dias, filas, mec, sis, total: ahorro, sin, con, al_mes: (ahorro / dias) * 30, equipo: sin / jornada, perfil: Object.fromEntries(Object.entries(perfil).sort((x, y) => y[1] - x[1]).map(([p, h]) => [p, h / jornada])), recorte: k < 1 ? a - tope : 0 };
}

const NOMBRE = { C: 'Sistemas que has construido', D: 'Trabajo que hicieron tus sistemas', B: 'Trabajo nuevo', A: 'Lo que ya hacías', Personal: 'Gestiones personales' };
const celda = (x) => String(x ?? '').replace(/\|/g, '/').replace(/\s+/g, ' ');
export function informe(g, s, tiempo) {
  const o = [];
  o.push('# Tu banco de horas', '', `**Claude te ha ahorrado ${es(s.total)} h en estos ${s.dias} días** (unas ${Math.round(s.al_mes).toLocaleString('es-ES')} h al mes a este ritmo).`, '',
    `Has rendido como un equipo de **${es(s.equipo)} personas** a jornada completa: ${Object.entries(s.perfil).filter(([, n]) => n >= 0.05).map(([p, n]) => `${es(n)} de ${p.toLowerCase()}`).join(', ')}.`);
  if (tiempo) o.push('', `Estuviste ${es(tiempo.presencia_h || 0)} h delante; de ellas, unas ${es(tiempo.escribir_h || 0)} h escribiendo (${(tiempo.palabras || 0).toLocaleString('es-ES')} palabras), y Claude trabajó solo otras ${es(tiempo.claude_solo_h || 0)} h.`);
  o.push('', '## De dónde sale', '', '| | Chats | Con Claude | Sin IA | Ahorro |', '|---|---:|---:|---:|---:|');
  for (const k of ['C', 'D', 'B', 'A', 'Personal']) if (s.mec[k]) { const m = s.mec[k]; o.push(`| ${NOMBRE[k]} | ${m.chats} | ${es(m.con)} h | ${es(m.sin)} h | **${es(m.ahorro)} h** |`); }
  if (s.recorte) o.push('', `En «lo que ya hacías» no caben más de ${TOPE_A_SEMANA_H} h a la semana: se han quitado ${es(s.recorte)} h, repartidas entre todas sus filas.`);
  const sis = Object.entries(s.sis).sort((a, b) => b[1].h - a[1].h);
  if (sis.length) { o.push('', '## Tus sistemas', '', '| Sistema | Veces | Ahorro |', '|---|---:|---:|'); for (const [n, x] of sis) o.push(`| ${celda(n)} | ${x.veces} | ${es(x.h)} h |`); }
  o.push('', '## Chat por chat', '', '| Día | Chat | Con Claude | Qué se hizo | Sin IA | Ahorro | Cómo se ha contado |', '|---|---|---:|---|---:|---:|---|');
  for (const f of s.filas.filter((x) => x.mecanismo !== 'P').sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0))) o.push(`| ${f.dia.slice(8)}-${f.dia.slice(5, 7)} | ${celda(f.chat)} | ${Math.round(f.con_claude_min)} min | ${celda(f.que_se_hizo)} | ${es(f.sin_ia_h)} h | ${es(f.ahorro_h)} h | ${celda(f.supuesto)} (confianza ${f.confianza}) |`);
  if (g.usos.length) { o.push('', '## Lo que tus sistemas hicieron sin ti delante', '', '| Sistema | Qué | Veces | Antes | Se ve en |', '|---|---|---:|---:|---|'); for (const u of g.usos) o.push(`| ${celda(u.sistema)} | ${celda(u.unidad)} | ${u.usos} | ${Math.round(u.antes_min)} min | ${celda(u.evidencia || 'sin prueba: cuenta 0')} |`); }
  const baja = s.filas.filter((f) => f.confianza === 'baja' && f.mecanismo !== 'P').length;
  o.push('', '## Qué se ha visto y qué no', '', `- ${g.medido ? 'El tiempo sale de los registros de Claude de este ordenador; los chats de la web o del móvil no están.' : 'Sin medida: el tiempo está estimado.'}`, '- Las horas sin IA son una estimación de una sola pasada, por lo que salió de cada chat; no se ha abierto cada resultado.',
    ...(baja ? [`- ${baja} ${baja === 1 ? 'fila va' : 'filas van'} con confianza baja.`] : []), ...g.avisos.map((x) => `- ${x}`));
  if (g.preguntas.length) o.push('', '## Preguntas para la próxima sesión', '', ...g.preguntas.map((x, i) => `${i + 1}. ${x}`));
  return o.join('\n') + '\n';
}

// ── línea de órdenes ──────────────────────────────────────────────────────────────────────────────────────────
function main(argv) {
  const [que, ...r] = argv;
  const op = (n, x = null) => { const i = r.indexOf('--' + n); return i < 0 ? x : r[i + 1]; };
  const lee = (f) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''));
  const casa = process.env.HOME || process.env.USERPROFILE || '';
  if (que === 'resumir') {
    const det = op('detalle', 'banco-detalle.json');
    const antes = op('antes') ? fs.readFileSync(op('antes'), 'utf8').split('\n').map((x) => x.replace(/^[-\s]+/, '').trim()).filter(Boolean) : [];
    const p = resumir(lee(op('medida', 'banco-medida.json')), fs.existsSync(det) ? lee(det) : {}, { desde: op('desde'), hasta: op('hasta'), para: op('para') === '6grados' ? '6grados' : 'claude', antes, casa });
    const f = op('salida', p.para === '6grados' ? 'banco-paquete.json' : 'banco-resumen.json');
    // Una línea por chat: se lee de una vez y sin gastar en espacios.
    const lin = (l) => (l && l.length ? `[\n${l.map((x) => JSON.stringify(x)).join(',\n')}\n]` : '[]');
    const { chats, solos, rutinas, ...cab } = p;
    fs.writeFileSync(f, `${JSON.stringify(cab).slice(0, -1)},\n"chats":${lin(chats)},\n"solos":${lin(solos)},\n"rutinas":${lin(rutinas)}}\n`);
    console.log(`Resumen de ${(chats || []).length} chats y ${(solos || []).length} trabajos sin ti delante, del ${p.desde} al ${p.hasta} (${Math.round(fs.statSync(f).size / 1024)} KB): ${path.resolve(f)}`);
    return 0;
  }
  if (que === 'cuentas') {
    const res = lee(op('resumen', 'banco-resumen.json'));
    const g = montar(res, lee(op('estimacion', 'banco-estimacion.json')));
    const s = sumar(g);
    const { avisos, ...limpio } = g;
    fs.writeFileSync(op('salida', 'banco-desglose.json'), JSON.stringify(limpio, null, 1));
    const txt = informe(g, s, res.tiempo), f = op('informe', 'banco-informe.md');
    fs.writeFileSync(f, txt);
    // En pantalla, lo de arriba; el desglose entero está en el fichero.
    console.log(txt.split('\n## Chat por chat')[0].trim());
    console.log(`\nDesglose chat por chat: ${path.resolve(f)}`);
    avisos.forEach((x) => console.log(`Aviso: ${x}`));
    return 0;
  }
  console.log('Uso: node pasada.mjs resumir --desde AAAA-MM-DD --hasta AAAA-MM-DD [--para 6grados] · node pasada.mjs cuentas');
  return 2;
}
let principal = false;
try { principal = !!process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)); } catch { principal = false; }
if (principal) { try { process.exitCode = main(process.argv.slice(2)); } catch (e) { console.error(`pasada: ${e.message}`); process.exitCode = 1; } }
