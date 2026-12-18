#!/usr/bin/env node
// Comprueba los procesos de pasos numerados de datos.js antes de dar el alta por buena.
// Uso: node comprobar.mjs <ruta a datos.js> [id del proceso]
// Sale con 0 si todo cuadra; si no, lista cada fallo y sale con 1.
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
const idsProc = new Set();
for (const p of procs) {
  const donde = `proceso «${p.nombre || p.id}»`;
  if (!p.id) fallos.push(`${donde}: falta id`);
  if (idsProc.has(p.id)) fallos.push(`${donde}: id repetido`); idsProc.add(p.id);
  if (!p.nombre) fallos.push(`${donde}: falta nombre`);
  if (!Array.isArray(p.fases) || !p.fases.length) { fallos.push(`${donde}: sin fases`); continue; }
  const pasos = p.fases.flatMap(f => f.pasos || []);
  const ids = new Set();
  pasos.forEach((x, i) => {
    const d = `${donde}, paso ${x.n || '?'} «${x.texto || ''}»`;
    if (!x.id) fallos.push(`${d}: falta id`);
    else if (ids.has(x.id)) fallos.push(`${d}: id repetido (${x.id})`); else ids.add(x.id);
    if (!x.texto) fallos.push(`${d}: falta texto`);
    if (x.tipo !== 'skill' && x.tipo !== 'persona') fallos.push(`${d}: tipo tiene que ser "skill" o "persona"`);
    if (x.tipo === 'skill' && x.quien !== 'claude') fallos.push(`${d}: una skill va con quien "claude"`);
    if (x.tipo === 'persona' && x.quien !== 'yo') fallos.push(`${d}: un paso de la persona va con quien "yo"`);
    if (x.tipo === 'skill' && !x.skill) fallos.push(`${d}: una skill necesita su nombre en "skill"`);
    if (x.tipo === 'skill' && (!Array.isArray(x.subpasos) || !x.subpasos.length)) fallos.push(`${d}: una skill lleva sus subpasos`);
    if (x.tipo === 'skill' && !['yo', 'solo'].includes(x.lo_activa)) {
      const t = `${d}: lo_activa tiene que ser "yo" (la lanza la persona) o "solo" (arranca sin ella)`;
      if (x.lo_activa === undefined) avisos.push(t); else fallos.push(t);
    }
    if (x.tipo === 'persona' && x.lo_activa !== undefined) fallos.push(`${d}: un paso de la persona no lleva lo_activa`);
    if (x.lo_revisa !== undefined && (x.lo_revisa !== 'yo' || x.tipo !== 'skill')) fallos.push(`${d}: lo_revisa solo puede ser "yo" y solo en una skill`);
    if ((x.lo_revisa === 'yo') !== !!x.revision) fallos.push(`${d}: lo_revisa y revision van juntos (revision dice qué hace la persona al revisarlo)`);
    if (x.tipo === 'skill' && x.skill && !x.por_crear && !existe(x.skill)) fallos.push(`${d}: la skill «${x.skill}» no existe en este ordenador: ponle por_crear: true`);
    if (x.tipo && !x.se_sabe) avisos.push(`${d}: falta se_sabe (de dónde se sabe que está hecho)`);
    if (!x.activador) fallos.push(`${d}: falta activador (qué lo pone en marcha)`);
    if (!x.n) fallos.push(`${d}: falta n (su número)`);
  });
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
