#!/usr/bin/env node
// banco.mjs · Rutina diaria del banco de horas de 6 Grados (skill banco-dia del plugin cerrar-chat).
// Solo Node (módulos node:). Trabaja en la carpeta banco-horas de la persona (~/banco-horas).
//
//   node banco.mjs pendientes --medida medida.json   → trabajo.json: qué (sesión, día) toca contar y qué falta describir
//   node banco.mjs montar                            → junta trabajo.json + descripciones.json; escribe dias/<día>.json y .md,
//                                                      apunta las filas de la rutina en registro.jsonl y deja envio.json
//   node banco.mjs enviar                            → manda envio.json al servidor con la clave (nunca la imprime)
//   node banco.mjs primer-dia                        → imprime el primer día que hay que medir (o «nada»)
//
// Contra duplicados (Pedro, 2-dic-2026: «¿cómo hacer para que no se compute 2 veces?»):
//   · Todo se cuenta por (sesión, día). Un día solo se cuenta cuando ya ha terminado (nunca hoy).
//   · El servidor guarda por esa clave y reemplaza al reenviar: reenviar nunca suma.
//   · Si un chat se cerró (fila «cierre») después de que la rutina contara ese día (fila «rutina»), se reenvía ese día
//     con la descripción del cierre, que manda. Una fila «rutina» nunca pisa a una «cierre».
//   · Los minutos salen siempre de la medida, nunca de lo que escriba un chat.
//   · Un solo envío a la vez: candado .en-marcha (caduca a las 2 h).
// Portátil cerrado: la tarea programada se salta la hora y al despertar hace UNA pasada de recuperación. Por eso la rutina
// no cuenta «ayer», sino todos los días terminados desde el último enviado (hasta 29 días, lo que guarda Claude).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DIR = process.env.BANCO_DIR || path.join(os.homedir(), 'banco-horas');
const F = (n) => path.join(DIR, n);
const leer = (n, def) => { try { return JSON.parse(fs.readFileSync(F(n), 'utf8')); } catch { return def; } };
const escribir = (n, o) => { fs.mkdirSync(path.dirname(F(n)), { recursive: true }); fs.writeFileSync(F(n), JSON.stringify(o, null, 1)); };
const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const sumarDias = (d, n) => { const t = new Date(d + 'T12:00:00'); t.setDate(t.getDate() + n); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const salir = (msg, code = 0) => { console.log(msg); process.exit(code); };

// Una sola cifra sin IA (horas). Acepta la forma vieja {prudente, probable, optimista}: vale la probable.
function unaCifra(v) {
  if (v && typeof v === 'object') v = v.probable ?? v.prudente ?? v.optimista ?? 0;
  const n = +v; return Number.isFinite(n) && n > 0 ? +n.toFixed(3) : 0;
}

function registro() {
  if (!fs.existsSync(F('registro.jsonl'))) return [];
  return fs.readFileSync(F('registro.jsonl'), 'utf8').split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
}
// Última descripción de cada (sesión, día): una «cierre» gana siempre a una «rutina»; entre iguales, la más nueva.
function descripciones() {
  const m = new Map();
  for (const r of registro()) for (const f of r.filas || []) {
    if (!f.dia || !r.sesion) continue;
    const k = `${r.sesion}|${f.dia}`, prev = m.get(k);
    const rango = (x) => (x.fuente === 'cierre' ? 1 : 0);
    if (!prev || rango(r) > rango(prev) || (rango(r) === rango(prev) && (r.escrito || '') >= (prev.escrito || ''))) {
      m.set(k, { fuente: r.fuente, escrito: r.escrito, chat: r.chat, filas: (r.filas || []).filter((x) => x.dia === f.dia) });
    }
  }
  return m;
}

const cmd = process.argv[2];
const estado = leer('estado.json', { enviado_hasta: null, enviados: {} });
const config = leer('config.json', {});

if (cmd === 'primer-dia') {
  const tope = sumarDias(hoy(), -29), ayer = sumarDias(hoy(), -1);
  let d = estado.enviado_hasta ? sumarDias(estado.enviado_hasta, 1) : (config.desde || ayer);
  // Reenvíos: un cierre escrito después de enviar un día que salió como «rutina».
  for (const [k, v] of descripciones()) {
    const e = estado.enviados[k];
    if (v.fuente === 'cierre' && e && e.fuente === 'rutina' && k.split('|')[1] < d) d = k.split('|')[1];
  }
  if (d < tope) d = tope;
  salir(d > ayer ? 'nada' : d);
}

if (cmd === 'pendientes') {
  const cand = F('.en-marcha');
  if (fs.existsSync(cand) && Date.now() - fs.statSync(cand).mtimeMs < 2 * 3600e3) salir('Ya hay una pasada en marcha: termino sin hacer nada.', 3);
  fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(cand, new Date().toISOString());
  const med = JSON.parse(fs.readFileSync(arg('--medida') || F('medida.json'), 'utf8'));
  const ayer = sumarDias(hoy(), -1), desde = arg('--desde') || med.desde?.slice(0, 10) || ayer;
  const desc = descripciones();
  const dias = new Set(), trabajo = [];
  for (const s of med.sesiones || []) {
    for (const [dia, pres] of Object.entries(s.dias || {})) {
      if (dia < desde || dia > ayer || !(pres > 0)) continue;
      const k = `${s.id}|${dia}`, d = desc.get(k), e = estado.enviados[k];
      if (e && !(d?.fuente === 'cierre' && e.fuente === 'rutina')) continue; // ya enviado y nada mejor que mandar
      dias.add(dia);
      const previas = [...desc.entries()].filter(([kk]) => kk.startsWith(s.id + '|') && kk.split('|')[1] < dia)
        .flatMap(([, v]) => v.filas.map((f) => `${f.dia}: ${f.que_se_hizo}`));
      trabajo.push({
        sesion: s.id, dia, chat: s.titulo, carpeta: s.carpeta, presencia_min: pres,
        metricas: s.por_dia?.[dia] || { presencia_min: pres },
        skills: s.skills, escritos: s.escritos, escritos_nacen: s.escritos_nacen,
        ya_contado_antes: previas, cierre: d?.fuente === 'cierre' ? d.filas : null,
        describir: d?.fuente !== 'cierre',
      });
    }
  }
  const auto = (med.automaticas || []).filter((a) => !/banco/i.test(a.titulo || ''))
    .map((a) => ({ titulo: a.titulo, carpeta: a.carpeta, programada: a.programada, por_dia: Object.fromEntries(Object.entries(a.por_dia || a.dias || {}).filter(([d]) => d >= desde && d <= ayer)) }))
    .filter((a) => Object.keys(a.por_dia).length);
  escribir('trabajo.json', { desde, hasta: ayer, dias: [...dias].sort(), sesiones: trabajo, automaticas: auto });
  salir(`Pendiente: ${trabajo.length} chat-día en ${dias.size} días; describir ${trabajo.filter((t) => t.describir).length}; automáticas ${auto.length}.`);
}

if (cmd === 'montar') {
  const t = leer('trabajo.json', null); if (!t) salir('Falta trabajo.json', 1);
  const d = leer('descripciones.json', { sesiones: [], usos: [], preguntas: [] });
  const porClave = new Map((d.sesiones || []).map((x) => [`${x.sesion}|${x.dia}`, x.filas || []]));
  const ahora = new Date().toISOString(), porDia = {}, nuevasRutina = [];
  for (const s of t.sesiones) {
    const k = `${s.sesion}|${s.dia}`;
    const filas = s.cierre || porClave.get(k);
    const fuente = s.cierre ? 'cierre' : 'rutina';
    const lista = filas && filas.length ? filas : [{ dia: s.dia, parte: 1, que_se_hizo: 'Sin describir', mecanismo: 'A', actividad: 'Consultas cortas', sin_ia_h: 0, supuesto: 'la rutina no pudo describirlo', confianza: 'baja' }];
    const suma = lista.reduce((a, f) => a + (+f.parte || 0), 0) || 1;
    lista.forEach((f, i) => {
      const parte = (+f.parte || 0) / suma || 1 / lista.length;
      (porDia[s.dia] ||= []).push({
        sesion: s.sesion, dia: s.dia, parte_n: i + 1, fuente, chat: s.chat, parte: +parte.toFixed(3),
        con_claude_min: +(s.presencia_min * parte).toFixed(1), que_se_hizo: f.que_se_hizo, mecanismo: f.mecanismo,
        actividad: f.actividad, sin_ia_h: unaCifra(f.sin_ia_h), supuesto: f.supuesto, confianza: f.confianza, perfil: f.perfil || null,
        sistemas: Array.isArray(f.sistemas) ? f.sistemas : [],
        pesos: f.pesos && typeof f.pesos === 'object' && !Array.isArray(f.pesos) ? f.pesos : null, // {sistema: fracción}: el banco lo normaliza; sin él, todo al primero
        metricas: s.metricas,
      });
    });
    if (!s.cierre && filas) nuevasRutina.push({ v: 1, fuente: 'rutina', escrito: ahora, sesion: s.sesion, chat: s.chat, filas: lista.map((f) => ({ ...f, dia: s.dia })) });
  }
  for (const r of nuevasRutina) fs.appendFileSync(F('registro.jsonl'), JSON.stringify(r) + '\n');
  const usos = d.usos || [];
  for (const [dia, filas] of Object.entries(porDia)) {
    const u = usos.filter((x) => x.dia === dia);
    escribir(`dias/${dia}.json`, { dia, filas, usos: u });
    const h = (m) => `${Math.floor(m / 60)} h ${Math.round(m % 60)} min`;
    const md = [`# Banco de horas · ${dia}`, '', '| Chat | Min con Claude | Qué se hizo | Mec. | Sin IA | Fuente |', '|---|--:|---|:-:|--:|---|',
      ...filas.map((f) => `| ${f.chat} | ${f.con_claude_min} | ${f.que_se_hizo} | ${f.mecanismo} | ${f.sin_ia_h} h | ${f.fuente} |`),
      '', `Con Claude: ${h(filas.reduce((a, f) => a + f.con_claude_min, 0))}.`];
    fs.writeFileSync(F(`dias/${dia}.md`), md.join('\n') + '\n');
  }
  const filas = Object.values(porDia).flat();
  escribir('envio.json', { accion: 'dia', version: 1, desde: t.desde, hasta: t.hasta, filas, usos, preguntas: d.preguntas || [] });
  salir(`Montado: ${filas.length} filas en ${Object.keys(porDia).length} días (${nuevasRutina.length} chats descritos por la rutina).`);
}

if (cmd === 'enviar') {
  const env = leer('envio.json', null); if (!env) salir('Falta envio.json', 1);
  let clave = ''; try { clave = fs.readFileSync(F('clave'), 'utf8').trim(); } catch {}
  const base = (config.base || '').replace(/\/$/, '');
  const fin = (ok, msg) => { try { fs.rmSync(F('.en-marcha')); } catch {} ; salir(msg, ok ? 0 : 1); };
  const cola = () => { fs.mkdirSync(F('cola'), { recursive: true }); fs.copyFileSync(F('envio.json'), F(`cola/envio-${Date.now()}.json`)); };
  if (!clave || !base) { cola(); fin(false, 'Sin clave o sin dirección del banco: lo dejo guardado en cola/ y lo enviará la próxima pasada.'); }
  // Qué se reintenta y qué no. Solo se reintenta lo que puede arreglarse esperando: sin red, un 5xx (servidor caído) y, por ser «prueba
  // luego», el 408 y el 429. Una respuesta 4xx (el JSON no vale, la clave no vale…) o con `reintentar:false` NO se reintenta: mandar
  // lo mismo da lo mismo, y en la cola se quedaría para siempre. Ese lote pasa a rechazados/ con el motivo y se dice en el cierre.
  const sinRemedio = (status, j) => j?.reintentar === false || (status >= 400 && status < 500 && status !== 408 && status !== 429);
  const sinClave = (t) => (clave ? String(t).split(clave).join('«clave»') : String(t)); // el motivo nunca lleva la clave
  const rechazados = [];
  const rechazar = (nombre, status, j) => {
    const motivo = sinClave([j?.error, ...(Array.isArray(j?.errores) ? j.errores : [])].filter(Boolean).join(' · ') || `respuesta ${status}`).slice(0, 700);
    const fichero = nombre.startsWith('cola/') ? path.basename(nombre) : `envio-${Date.now()}.json`;
    fs.mkdirSync(F('rechazados'), { recursive: true });
    if (nombre.startsWith('cola/')) fs.renameSync(F(nombre), F(`rechazados/${fichero}`)); else fs.copyFileSync(F('envio.json'), F(`rechazados/${fichero}`));
    escribir(`rechazados/${fichero.replace(/\.json$/, '')}.motivo.json`, { rechazado: new Date().toISOString(), estado: status, reintentar: j?.reintentar ?? null, motivo });
    rechazados.push({ fichero, status, motivo });
  };
  // Primero lo que quedó en cola de pasadas anteriores, después lo de hoy. El servidor reemplaza por clave: repetir no suma.
  const lotes = fs.existsSync(F('cola')) ? fs.readdirSync(F('cola')).sort().map((n) => ['cola/' + n, leer('cola/' + n)]) : [];
  lotes.push(['envio.json', env]);
  let fallos = 0, enviados = 0;
  for (const [nombre, lote] of lotes) {
    if (!lote?.filas?.length && !lote?.usos?.length) { if (nombre.startsWith('cola/')) fs.rmSync(F(nombre)); continue; }
    let r;
    try { r = await fetch(`${base}/api/horas`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...lote, clave }) }); }
    catch (e) { // sin red: se reintenta en la próxima pasada
      fallos++;
      if (nombre === 'envio.json') cola();
      console.log(`No se pudo enviar (${e.message}): queda en cola/ para la próxima pasada.`);
      continue;
    }
    const j = await r.json().catch(() => null);
    if (r.ok) {
      const ahora = new Date().toISOString();
      for (const f of lote.filas || []) {
        estado.enviados[`${f.sesion}|${f.dia}`] = { fuente: f.fuente, en: ahora };
        if (!estado.enviado_hasta || f.dia > estado.enviado_hasta) estado.enviado_hasta = f.dia;
      }
      if (lote.hasta && (!estado.enviado_hasta || lote.hasta > estado.enviado_hasta)) estado.enviado_hasta = lote.hasta;
      if (nombre.startsWith('cola/')) fs.rmSync(F(nombre));
      enviados++;
    } else if (sinRemedio(r.status, j)) {
      rechazar(nombre, r.status, j); // sus días no se dan por enviados: no entran en estado.enviados
      console.log(`El banco ha rechazado un lote (respuesta ${r.status}) y no se reintenta: ${rechazados[rechazados.length - 1].motivo}`);
    } else {
      fallos++;
      if (nombre === 'envio.json') cola();
      console.log(`No se pudo enviar (respuesta ${r.status}): queda en cola/ para la próxima pasada.`);
    }
  }
  escribir('estado.json', estado);
  const dicho = [];
  if (enviados) dicho.push(`Enviado hasta el ${estado.enviado_hasta}`);
  if (fallos) dicho.push(`${fallos} lote(s) en cola (sin red o servidor caído: se mandan en la próxima pasada)`);
  if (rechazados.length) dicho.push(`${rechazados.length} lote(s) RECHAZADO(S) por el banco, guardados en rechazados/ con su motivo y sin reintentar (${rechazados.map((x) => `${x.fichero}: ${x.status}, ${x.motivo}`).join(' | ')}). Si se arregla la causa, se pasan de rechazados/ a cola/ para mandarlos`);
  fin(!fallos && !rechazados.length, dicho.length ? dicho.join('. ') + '.' : `Enviado hasta el ${estado.enviado_hasta}.`);
}

salir('Uso: node banco.mjs primer-dia | pendientes --medida medida.json [--desde AAAA-MM-DD] | montar | enviar', 2);
