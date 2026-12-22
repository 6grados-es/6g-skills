#!/usr/bin/env node
// instalar.mjs — deja la skill revisar-condiciones lista en este ordenador (Mac o Windows; Claude y Codex).
//   node instalar.mjs [--datos <ruta de datos.js de tu plataforma>] [--destino <carpeta de skills>]
// Copia la skill a la carpeta de skills de Claude y, si existe, a la de Codex (sin pisar tu `local.md`), pasa sus
// pruebas y apunta dónde está tu plataforma. No crea ninguna tarea programada ni toca `datos.js`: eso lo hace tu
// asistente siguiendo el apartado «Instalar» del SKILL.md, porque depende de cómo esté montado tu pulso.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opcion = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const CASA = os.homedir();
const ARCHIVOS = ['SKILL.md', 'scripts/condiciones.mjs', 'scripts/condiciones.test.mjs'];

const mayor = Number(process.versions.node.split('.')[0]);
if (mayor < 18) { console.error(`Hace falta Node 18 o más (tienes ${process.versions.node}). Bájalo de https://nodejs.org y repite.`); process.exit(1); }

const claude = process.env.CLAUDE_CONFIG_DIR || path.join(CASA, '.claude');
const codex = process.env.CODEX_HOME || path.join(CASA, '.codex');
let destinos = opcion('--destino') ? [path.resolve(opcion('--destino'))]
  : [claude, codex].filter(d => fs.existsSync(d)).map(d => path.join(d, 'skills'));
if (!destinos.length) destinos = [path.join(claude, 'skills')];

const hechas = [];
for (const d of destinos) {
  const carpeta = path.join(d, 'revisar-condiciones');
  if (path.resolve(carpeta) !== path.resolve(AQUI)) {
    for (const f of ARCHIVOS) {
      fs.mkdirSync(path.dirname(path.join(carpeta, f)), { recursive: true });
      fs.copyFileSync(path.join(AQUI, f), path.join(carpeta, f));
    }
  }
  hechas.push(carpeta);
}
const motor = path.join(hechas[0], 'scripts', 'condiciones.mjs');
const pruebas = spawnSync(process.execPath, ['--test', path.join(hechas[0], 'scripts', 'condiciones.test.mjs')], { encoding: 'utf8' });
const datos = opcion('--datos');
const inst = spawnSync(process.execPath, [motor, 'instalar', ...(datos ? ['--datos', datos] : [])], { encoding: 'utf8' });
let estado = null;
try { estado = JSON.parse(inst.stdout); } catch { /* lo cuenta abajo */ }

console.log(JSON.stringify({
  skill_en: hechas,
  motor,
  pruebas: pruebas.status === 0 ? 'pasan' : 'FALLAN: ' + (pruebas.stdout + pruebas.stderr).split('\n').filter(l => /not ok|✖|Error/.test(l)).slice(0, 5).join(' | '),
  plataforma: estado ? estado.datos : null,
  filas_activas: estado ? estado.filas_activas : null,
  falta: [
    ...(estado && estado.datos ? [] : ['Decir dónde está la plataforma: node "' + motor + '" instalar --datos <ruta de datos.js>']),
    'Engancharla a tu pulso y decirle su horario (apartado «Instalar» del SKILL.md, pasos 2 a 4).',
    'Hacer la primera lectura de las filas que ya tengas (apartado «La primera lectura de una fila»).',
  ],
}, null, 1));
process.exit(pruebas.status === 0 && estado ? 0 : 1);
