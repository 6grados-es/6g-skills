#!/usr/bin/env node
// Comprueba los procesos de pasos numerados de datos.js antes de dar el alta por buena.
// Uso: node comprobar.mjs <ruta a datos.js> [id del proceso]
// Sale con 0 si todo cuadra; si no, lista cada fallo y sale con 1. Un aviso (⚠) no impide el alta.
// Comprueba también la nomenclatura de procesos (22-dic-2026): subpasos, activador estructurado (act), conectores (con)
// y flecos (fl): cada fleco lleva tipo, condición y un destino válido, y un «vuelve al paso N» apunta a un paso que existe.
import fs from 'node:fs';
import vm from 'node:vm';
import os from 'node:os';
import path from 'node:path';

const [ruta, soloId] = process.argv.slice(2);
if (!ruta) { console.error('Uso: node comprobar.mjs <datos.js> [id del proceso]'); process.exit(2); }
const ctx = { window: {} };
try { vm.runInNewContext(fs.readFileSync(ruta, 'utf8'), ctx); }
catch (e) { console.error('✗ datos.js no se puede leer como JavaScript: ' + e.message); process.exit(1); }
const D = ctx.window.PLATAFORMA;
if (!D) { console.error('✗ datos.js no define window.PLATAFORMA'); process.exit(1); }

const TIPOS = ['skill', 'script', 'app', 'persona'];
const ACTS = ['hora', 'condicion', 'secuencial', 'mano'];
const FLECOS = ['si', 'espera'];
const DESTINOS = ['paso', 'fin', 'proc', 'accion'];
// Un chip no parte su texto en dos líneas: lo que no cabe se ve cortado con «…». Medido en la plataforma a 1024 px de pantalla
// (la fila de un paso tiene ~375 px): un fleco cabe con 40 letras entre su condición y su destino (lo que se ve: «Vuelve al paso 3 · con
// los cambios» cuenta entero) y un chip de activador con unas 30 letras de dato tras su nombre.
const MAX_FLECO = 40, MAX_ACT = 30;
const lleno = t => typeof t === 'string' && t.trim().length > 0;
const letra = k => 'abcdefghijklmnopqrstuvwxyz'[k] || String(k + 1);

const fallos = [], avisos = [];   // un aviso no impide el alta: los procesos de antes del 14-dic-2026 no llevan lo_activa
const procs = (D.procesos || []).filter(p => !soloId || p.id === soloId);
if (!procs.length) fallos.push(soloId ? `no hay ningún proceso con id «${soloId}»` : 'no hay procesos');
// Una skill existe si está su SKILL.md en ~/.claude/skills, en un plugin, en la `ruta` de la pestaña Skills o en PLATAFORMA_SKILLS.
const claude = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
const casa = r => String(r || '').replace(/^~(?=[\\/]|$)/, os.homedir()).replace(/%USERPROFILE%/i, os.homedir());
const hijas = c => { try { return fs.readdirSync(c, { withFileTypes: true }).filter(x => !x.isFile() && !x.name.startsWith('.')).map(x => path.join(c, x.name)); } catch { return []; } };
const sitios = [path.join(claude, 'skills'), ...(process.env.PLATAFORMA_SKILLS || '').split(path.delimiter).filter(Boolean).map(casa), ...(D.skills || []).filter(s => s.ruta).map(s => path.dirname(casa(s.ruta).replace(/[\\/]SKILL\.md$/i, '')))];
let nivel = [path.join(claude, 'plugins')];
for (let i = 0; i < 6; i++) { nivel = nivel.flatMap(hijas).filter(x => !/node_modules$/.test(x)); sitios.push(...nivel.filter(x => path.basename(x) === 'skills')); nivel = nivel.filter(x => path.basename(x) !== 'skills'); }
const existe = n => sitios.some(c => fs.existsSync(path.join(c, n, 'SKILL.md')));

// Subpasos, quién, activador estructurado, conectores y flecos de un paso. «Vuelve al paso N» y «Tras el paso N» apuntan a un
// paso de la misma fase o de la primera (el camino principal): la misma regla que usa la vista y `procesos.mjs validar`.
function nomenclatura(p, fase, x, d) {
  const existePaso = n => [fase, p.fases[0]].some(z => (z.pasos || []).some(q => String(q.n) === String(n)));
  if (x.persona !== undefined && !lleno(x.persona)) fallos.push(`${d}: persona tiene que ser el nombre de una persona («Marta», «Almacén»)`);
  if (x.fuera !== undefined && (x.fuera !== true || x.tipo !== 'persona')) fallos.push(`${d}: fuera solo vale como true y en un paso de la persona (alguien de fuera del equipo)`);
  if (x.con !== undefined && (!Array.isArray(x.con) || x.con.some(c => !lleno(c)))) fallos.push(`${d}: con (conectores) tiene que ser una lista de nombres («Gmail», «Drive»)`);
  if (Array.isArray(x.subpasos)) x.subpasos.forEach((s, k) => {
    const dd = `${d}, subpaso ${x.n}.${k + 1}`;
    if (typeof s === 'string') { if (!lleno(s)) fallos.push(`${dd}: está vacío`); }
    else if (!s || typeof s !== 'object' || !lleno(s.t) || (s.q !== undefined && !lleno(s.q)) || Object.keys(s).some(c => c !== 't' && c !== 'q')) fallos.push(`${dd}: tiene que ser un texto o { t, q } (q: quién lo hace, si no es quien hace el paso)`);
  });
  else if (x.subpasos !== undefined) fallos.push(`${d}: subpasos tiene que ser una lista`);
  if (x.act !== undefined) {
    const a = x.act;
    if (!a || typeof a !== 'object' || !ACTS.includes(a.k)) fallos.push(`${d}: act.k tiene que ser hora, condicion, secuencial o mano`);
    else {
      if (a.k === 'hora' && !(lleno(a.dias) && lleno(a.hora))) fallos.push(`${d}: un activador por hora lleva dias y hora («Lunes a viernes», «9:00»)`);
      if (a.k === 'condicion' && !lleno(a.c)) fallos.push(`${d}: un activador por condición lleva c (la condición: «Acaba una sesión»)`);
      if (a.k === 'secuencial') {
        if (a.paso !== undefined && !existePaso(a.paso)) fallos.push(`${d}: act.paso «${a.paso}» no es un paso de este proceso`);
        if (a.paso === undefined && !lleno(a.tras)) fallos.push(`${d}: un activador secuencial lleva paso (su número) o tras (un texto, si viene de otro proceso)`);
      }
      if (a.quien !== undefined && !lleno(a.quien)) fallos.push(`${d}: act.quien tiene que ser un nombre`);
      if (x.tipo === 'persona' && (a.k === 'hora' || a.k === 'condicion')) fallos.push(`${d}: un paso de la persona no arranca por hora ni por condición (eso lo hace una automatización): usa act.k "mano" o "secuencial"`);
      const dato = ['dias', 'hora', 'c', 'quien', 'tras'].reduce((n, c) => n + (typeof a[c] === 'string' ? a[c].length : 0), 0);
      if (dato > MAX_ACT) avisos.push(`${d}: el activador es largo (${dato} letras de dato): en su chip se verá cortado con «…». Acórtalo a unas ${MAX_ACT}`);
    }
  }
  if (x.fl !== undefined) {
    if (!Array.isArray(x.fl)) { fallos.push(`${d}: fl (flecos) tiene que ser una lista`); return; }
    if (x.fl.length > 4) avisos.push(`${d}: ${x.fl.length} flecos en un paso: si cuentan un camino con pasos propios, es una rama (otra fase), no un fleco`);
    x.fl.forEach((e, k) => {
      const dd = `${d}, fleco ${x.n}${letra(k)}`;
      if (!e || typeof e !== 'object') { fallos.push(`${dd}: tiene que ser { k, c, va }`); return; }
      for (const c of Object.keys(e)) if (!['k', 'c', 'va'].includes(c)) fallos.push(`${dd}: campo desconocido «${c}»`);
      if (!FLECOS.includes(e.k)) fallos.push(`${dd}: falta el tipo: k tiene que ser "si" («Si…») o "espera" («Pasa tiempo»)`);
      if (!lleno(e.c)) fallos.push(`${dd}: falta la condición c (cuándo pasa: «Falta un dato», «24 h sin respuesta»)`);
      const v = e.va;
      if (!Array.isArray(v) || !DESTINOS.includes(v[0])) { fallos.push(`${dd}: va tiene que ser ["paso", N], ["fin", texto], ["proc", nombre] o ["accion", texto]`); return; }
      if (v[0] === 'paso') {
        if (!existePaso(v[1])) fallos.push(`${dd}: vuelve al paso «${v[1]}», que no existe en este proceso (tiene que ser de esta fase o del camino principal)`);
        if (v[2] !== undefined && !lleno(v[2])) fallos.push(`${dd}: el texto de «vuelve al paso» está vacío`);
        if (String(v[1]) === String(x.n) && !lleno(v[2])) avisos.push(`${dd}: vuelve al mismo paso ${x.n}: ¿es «repetir este paso»? Dilo en el texto («con los cambios»)`);
      } else if (!lleno(v[1])) fallos.push(`${dd}: el destino ${v[0]} necesita su texto`);
      // Lo que se ve en el fleco: condición + destino («Vuelve al paso 3 · con los cambios» cuenta entero).
      const verDestino = v[0] === 'paso' ? `Vuelve al paso ${v[1]}` + (lleno(v[2]) ? ` · ${v[2]}` : '') : lleno(v[1]) ? v[1] : '';
      const visto = (lleno(e.c) ? e.c.trim().length : 0) + verDestino.length;
      if (visto > MAX_FLECO) avisos.push(`${dd}: «${e.c}» → «${verDestino}» son ${visto} letras: se verá cortado con «…» (cabe con ${MAX_FLECO}). Acorta la condición o el destino; lo largo va en un subpaso`);
    });
  }
}

const idsProc = new Set();
for (const p of procs) {
  const donde = `proceso «${p.nombre || p.id}»`;
  if (!p.id) fallos.push(`${donde}: falta id`);
  if (idsProc.has(p.id)) fallos.push(`${donde}: id repetido`); idsProc.add(p.id);
  if (!p.nombre) fallos.push(`${donde}: falta nombre`);
  if (!Array.isArray(p.fases) || !p.fases.length) { fallos.push(`${donde}: sin fases`); continue; }
  const pasos = p.fases.flatMap(f => f.pasos || []);
  const ids = new Set(), sinAct = [];
  p.fases.forEach(fase => (fase.pasos || []).forEach(x => {
    const d = `${donde}, paso ${x.n || '?'} «${x.texto || ''}»`;
    const auto = x.tipo !== 'persona';
    if (!x.id) fallos.push(`${d}: falta id`);
    else if (ids.has(x.id)) fallos.push(`${d}: id repetido (${x.id})`); else ids.add(x.id);
    if (!x.texto) fallos.push(`${d}: falta texto`);
    if (!TIPOS.includes(x.tipo)) fallos.push(`${d}: tipo tiene que ser "skill", "script", "app" o "persona"`);
    if (TIPOS.includes(x.tipo) && x.tipo !== 'persona' && x.quien !== 'claude') fallos.push(`${d}: ${x.tipo === 'skill' ? 'una skill' : `un ${x.tipo}`} va con quien "claude" (es automático)`);
    if (x.tipo === 'persona' && x.quien !== 'yo') fallos.push(`${d}: un paso de la persona va con quien "yo"`);
    if (x.tipo === 'skill' && !x.skill) fallos.push(`${d}: una skill necesita su nombre en "skill"`);
    if ((x.tipo === 'script' || x.tipo === 'app') && !lleno(x[x.tipo])) fallos.push(`${d}: un ${x.tipo} necesita su nombre en "${x.tipo}"`);
    if (x.tipo === 'persona' && (x.skill || x.script || x.app)) fallos.push(`${d}: un paso de la persona no lleva skill, script ni app`);
    if (x.tipo === 'skill' && (!Array.isArray(x.subpasos) || !x.subpasos.length)) fallos.push(`${d}: una skill lleva sus subpasos`);
    if (TIPOS.includes(x.tipo) && x.tipo !== 'persona' && !['yo', 'solo'].includes(x.lo_activa)) {
      const t = `${d}: lo_activa tiene que ser "yo" (la lanza la persona) o "solo" (arranca sin ella)`;
      if (x.lo_activa === undefined) avisos.push(t); else fallos.push(t);
    }
    if (x.tipo === 'persona' && x.lo_activa !== undefined) fallos.push(`${d}: un paso de la persona no lleva lo_activa`);
    if (x.lo_revisa !== undefined && (x.lo_revisa !== 'yo' || !auto)) fallos.push(`${d}: lo_revisa solo puede ser "yo" y solo en un paso de Claude`);
    if ((x.lo_revisa === 'yo') !== !!x.revision) fallos.push(`${d}: lo_revisa y revision van juntos (revision dice qué hace la persona al revisarlo)`);
    if (x.tipo === 'skill' && x.skill && !x.por_crear && !existe(x.skill)) fallos.push(`${d}: la skill «${x.skill}» no existe en este ordenador: ponle por_crear: true`);
    if (TIPOS.includes(x.tipo) && !x.se_sabe) avisos.push(`${d}: falta se_sabe (de dónde se sabe que está hecho)`);
    if (!x.activador && !x.act) fallos.push(`${d}: falta activador (qué lo pone en marcha)`);
    if (x.activador && !x.act && TIPOS.includes(x.tipo)) sinAct.push(x.n);
    if (x.act && !x.activador) avisos.push(`${d}: con act falta también activador: es el texto de la vista Compacta`);
    if (!x.n) fallos.push(`${d}: falta n (su número)`);
    nomenclatura(p, fase, x, d);
  }));
  if (sinAct.length) avisos.push(`${donde}: los pasos ${sinAct.join(', ')} no llevan act (el activador estructurado: hora, condición, secuencial o a mano): la vista Extendida enseña su texto, sin chip`);
  // Los números van seguidos: desde 1 en la primera fase; una rama sigue desde donde se separa, sin saltos.
  p.fases.forEach((f, fi) => {
    const ps = f.pasos || [], ini = fi === 0 ? 1 : Number((ps[0] || {}).n) || 1;
    ps.forEach((x, i) => { if (String(x.n) !== String(ini + i)) fallos.push(`${donde}: en «${f.titulo}» el paso ${i + 1} lleva n=${x.n} (tocaría ${ini + i})`); });
  });
  // Dos skills seguidas sin pausa entre medias son una sola (teoría de la pausa).
  const prim = p.fases[0].pasos || [];
  prim.forEach((x, i) => {
    const s = prim[i + 1];
    if (x.tipo === 'skill' && s && s.tipo === 'persona' && /^\s*(revis|aprueb|aprob|corrig|valid|da el visto|da el ok)/i.test(s.texto || ''))
      avisos.push(`${donde}: el paso ${s.n} «${s.texto}» parece la revisión del ${x.n}: si solo mira, corrige o envía lo que hizo Claude, es el mismo paso con lo_revisa`);
    if (x.tipo === 'skill' && !x.lo_revisa && s && s.tipo === 'skill' && /^(Termina|Paso)\b/.test(s.activador || '') && !/llega|entra|cuando|día|hora/i.test(s.activador))
      fallos.push(`${donde}: los pasos ${x.n} y ${s.n} son dos skills seguidas sin pausa entre medias: ¿no son una sola?`);
  });
  for (const e of p.ejecuciones || []) {
    const d = `${donde}, caso «${e.nombre || e.id}»`;
    if (!e.id || !e.nombre) fallos.push(`${d}: falta id o nombre`);
    for (const [k, v] of Object.entries(e.pasos || {})) {
      if (!ids.has(k)) fallos.push(`${d}: el paso «${k}» no existe en el proceso`);
      if (!['hecho', 'por-revisar', 'en-marcha', 'pendiente'].includes(v)) fallos.push(`${d}: el paso «${k}» tiene estado «${v}» (vale hecho, por-revisar, en-marcha o pendiente)`);
    }
    for (const [k, v] of Object.entries(e.vence || {})) if (isNaN(Date.parse(v))) fallos.push(`${d}: vence de «${k}» no es una fecha`);
  }
}
avisos.forEach(a => console.log('⚠ ' + a));
if (fallos.length) { fallos.forEach(f => console.log('✗ ' + f)); process.exit(1); }
console.log(`✓ ${procs.length} proceso(s) en orden: ` + procs.map(p => `${p.nombre} (${p.fases.flatMap(f => f.pasos || []).length} pasos, ${(p.ejecuciones || []).length} casos)`).join(' · '));
