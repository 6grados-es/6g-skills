// Pruebas de la rutina banco-dia: node cerrar-chat/tests/banco-dia.mjs
// Chats inventados en una carpeta temporal y un banco de mentira que guarda como el de verdad: por (chat, día, parte), reemplaza,
// y una fila «rutina» no pisa un «cierre». No toca ~/banco-horas ni internet.
// Con REGLAS_BANCO=<ruta de reglas-banco.js de la plataforma>, el banco de mentira valida además cada envío con las reglas de verdad.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const GUION = path.join(AQUI, '..', 'skills', 'banco-dia', 'scripts', 'banco.mjs');
const { montar } = await import(pathToFileURL(path.join(path.dirname(GUION), 'pasada.mjs')).href);
const SECRETO = 'zarzaparrilla-secreta', CLAVE = '6gh_clave_inventada_para_probar_000000';
const p2 = (n) => String(n).padStart(2, '0');
const fecha = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const HOY = fecha(new Date());
const D = (n, desde = HOY) => { const t = new Date(desde + 'T12:00:00'); t.setDate(t.getDate() + n); return fecha(t); };
let bien = 0, mal = 0;
const ok = (que, si, extra = '') => { if (si) bien++; else { mal++; console.log(`  ✗ ${que} ${extra}`); } };
const igual = (que, a, b) => ok(que, JSON.stringify(a) === JSON.stringify(b), `\n      sale   ${JSON.stringify(a)}\n      espero ${JSON.stringify(b)}`);

// ── un ordenador inventado ──────────────────────────────────────────────────────────────────────────────────
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'banco-dia-'));
let nCaso = 0;
function ordenador({ clave = true, desde = D(-6) } = {}) {
  const casa = path.join(base, String(++nCaso)), dir = path.join(casa, 'banco-horas');
  fs.mkdirSync(dir, { recursive: true }); fs.mkdirSync(path.join(casa, '.claude', 'projects', 'p'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ base: 'https://banco.invalid', desde }));
  if (clave) fs.writeFileSync(path.join(dir, 'clave'), CLAVE + '\n');
  // el banco de mentira: sustituye a fetch dentro del proceso y guarda en un fichero
  const servidor = path.join(casa, 'servidor.json');
  fs.writeFileSync(servidor, JSON.stringify({ modo: 'bien', filas: {}, envios: 0, dias: {}, malos: [] }));
  const falso = path.join(casa, 'falso.mjs');
  fs.writeFileSync(falso, `import fs from 'node:fs';
const F = ${JSON.stringify(servidor)}, HOY = process.env.BANCO_HOY;
const reglas = process.env.REGLAS_BANCO ? await import(process.env.REGLAS_BANCO) : null;
const r = (status, o) => new Response(typeof o === 'string' ? o : JSON.stringify(o), { status });
globalThis.fetch = async (url, op) => {
  const s = JSON.parse(fs.readFileSync(F)), b = JSON.parse(op.body);
  const cae = s.malDia && b.desde === s.malDia;
  if (s.modo === 'sin_red') throw new TypeError('fetch failed');
  if (s.modo === '500') return r(500, { ok: false });
  if (s.modo === '401') return r(401, { ok: false, reintentar: false, error: 'Esa clave no vale: ' + b.clave });
  if (s.modo === 'wifi') return r(200, '<html>Acepta las condiciones de la wifi</html>');
  if (cae) return r(400, { ok: false, reintentar: false, error: 'El JSON no vale', errores: ['Fila 1: inventado'] });
  if (reglas) { const v = reglas.limpiarDias(b, HOY); if (!v.ok) { s.malos.push(v.errores); fs.writeFileSync(F, JSON.stringify(s)); return r(400, { ok: false, reintentar: false, errores: v.errores }); } }
  const grupos = {};
  for (const f of b.filas) (grupos[f.sesion + '|' + f.dia] ||= []).push(f);
  for (const [k, l] of Object.entries(grupos)) { const ya = s.filas[k]; if (ya && ya[0].fuente === 'cierre' && l[0].fuente === 'rutina') continue; s.filas[k] = l; }
  s.envios++; s.dias[b.desde] = (s.dias[b.desde] || 0) + 1; s.ultimo = op.body;
  fs.writeFileSync(F, JSON.stringify(s));
  return r(200, { ok: true });
};
`);
  const o = {
    casa, dir, hoy: HOY, estimadas: 0, leidos: '',
    servidor: () => JSON.parse(fs.readFileSync(servidor)),
    pon: (x) => fs.writeFileSync(servidor, JSON.stringify({ ...o.servidor(), ...x })),
    orden(que, mas = {}) {
      const r = spawnSync(process.execPath, ['--import', pathToFileURL(falso).href, GUION, que], { encoding: 'utf8', env: { ...process.env, HOME: casa, USERPROFILE: casa, CLAUDE_CONFIG_DIR: '', APPDATA: casa, BANCO_DIR: dir, BANCO_RAIZ: path.join(casa, '.claude'), BANCO_HOY: o.hoy, REGLAS_BANCO: process.env.REGLAS_BANCO ? pathToFileURL(process.env.REGLAS_BANCO).href : '', ...mas } });
      return { que, txt: r.stdout + r.stderr, cod: r.status, corte: r.signal };
    },
    // la IA de mentira: lee el fichero que le dicen y estima todos los chats
    estimar(quita = () => false) {
      const t = fs.readFileSync(path.join(dir, 'pasada', 'leer.md'), 'utf8'), datos = t.slice(t.indexOf('## Los datos de esta tanda'));
      const id = /Tanda: (\w+)/.exec(datos)[1], ns = [...datos.matchAll(/"n":(\d+)/g)].map((x) => +x[1]);
      o.estimadas++; o.leidos += datos;
      fs.writeFileSync(path.join(dir, 'pasada', 'estimacion.json'), JSON.stringify({ tanda: id, filas: ns.filter((n) => !quita(n)).map((n) => ({ n, m: 'B', h: 2, s: '2 informes × 1 h', q: 'Un informe', a: 'Informes', c: 'media', p: 2, x: [] })), usos: [], preguntas: [] }));
    },
    // una pasada entera, como la hace la skill
    pasada(mas = {}) {
      const dicho = [];
      for (let i = 0; i < 40; i++) {
        const a = o.orden('preparar', mas); dicho.push(a.txt); if (a.corte || !/LEE /.test(a.txt)) return { ...a, txt: dicho.join('') };
        o.estimar();
        const c = o.orden('cerrar', mas); dicho.push(c.txt); if (c.corte || !/QUEDAN/.test(c.txt)) return { ...c, txt: dicho.join('') };
      }
      throw new Error('no acaba');
    },
    cierre(sesion, dia, que, escrito = new Date().toISOString()) { fs.appendFileSync(path.join(dir, 'registro.jsonl'), JSON.stringify({ v: 1, fuente: 'cierre', escrito, sesion: entero(sesion), chat: 'Cerrado', filas: [{ dia, parte: 1, que_se_hizo: que, mecanismo: 'A', actividad: 'Correos', sin_ia_h: 1, supuesto: '6 correos × 10 min', confianza: 'alta', perfil: 'Asistente y administración', sistemas: [] }] }) + '\n'); },
  };
  return o;
}
let u = 0;
function chat(o, id, dias, titulo = `Chat ${id}`) {
  const l = [];
  for (const dia of dias) {
    for (let i = 0; i < 6; i++) {
      const t = (s) => new Date(`${dia}T10:${p2(i * 3)}:${p2(s)}`).toISOString(), com = { sessionId: entero(id), cwd: path.join(o.casa, 'trabajo'), entrypoint: 'claude-desktop', version: '2.0.0' };
      l.push({ parentUuid: null, isSidechain: false, type: 'user', origin: { kind: 'human' }, uuid: `u${++u}`, timestamp: t(0), ...com, message: { role: 'user', content: `Prepárame el informe número ${i} con ${SECRETO}` } });
      l.push({ parentUuid: null, isSidechain: false, type: 'assistant', uuid: `a${++u}`, timestamp: t(40), ...com, message: { id: `m${u}`, role: 'assistant', content: [{ type: 'tool_use', id: `t${u}`, name: 'Write', input: { file_path: path.join(o.casa, 'trabajo', `informe-${i}.md`), content: '# Uno\n\nTexto del informe\n'.repeat(20) } }] } });
    }
  }
  fs.writeFileSync(path.join(o.casa, '.claude', 'projects', 'p', `${entero(id)}.jsonl`), l.map((x) => JSON.stringify(x)).join('\n') + '\n' + JSON.stringify({ type: 'custom-title', customTitle: titulo, sessionId: entero(id) }) + '\n');
}
// Ids como los de verdad: 36 letras en el registro del chat y en el cierre; la medida se queda con las 8 primeras.
const entero = (id) => `${id.padEnd(8, '0')}-1111-4222-8333-444444444444`;
const claves = (o) => Object.keys(o.servidor().filas).sort();
const TODO = ['uno00000|' + D(-6), 'uno00000|' + D(-5), 'uno00000|' + D(-4), 'dos00000|' + D(-3), 'tres0000|' + D(-1)].sort();
const normal = (op) => { const o = ordenador(op); chat(o, 'uno', [D(-6), D(-5), D(-4)]); chat(o, 'dos', [D(-3)]); chat(o, 'tres', [D(-1)]); chat(o, 'hoy', [HOY]); return o; };
const filasSin = (o) => Object.fromEntries(Object.entries(o.servidor().filas).sort());

// BANCO_PARTE=1/4 … 4/4: para pasarlas en trozos a la vez. El primer caso va en todos: de él sale lo que se compara.
const [PARTE, DE] = (process.env.BANCO_PARTE || '1/1').split('/').map(Number); let turno = -1;
const caso = (n, f) => { if (++turno && turno % DE !== PARTE - 1) return; const m = mal; f(); console.log(`${mal === m ? '✓' : '✗'} ${n}`); };
let patron;
caso('una pasada normal cuenta cada (chat, día) una vez y no cuenta hoy', () => {
  const o = normal(); o.cierre('uno', D(-5), 'Lo que apuntó el chat al cerrarse');
  const r = o.pasada();
  ok('acaba al día', /AL DÍA/.test(r.txt), r.txt); igual('todos los días', claves(o), TODO);
  const f = o.servidor().filas;
  ok('el cierre manda', f['uno00000|' + D(-5)][0].fuente === 'cierre' && f['uno00000|' + D(-5)][0].que_se_hizo.startsWith('Lo que apuntó'));
  ok('los otros días, la rutina', f['uno00000|' + D(-6)][0].fuente === 'rutina' && f['uno00000|' + D(-4)][0].fuente === 'rutina');
  ok('minutos medidos', Object.values(f).every((l) => l.reduce((a, x) => a + x.con_claude_min, 0) > 5), JSON.stringify(Object.values(f).map((l) => l[0].con_claude_min)));
  ok('una sola lectura', o.estimadas === 1); ok('avisa de que sigue', /"sigue_al":1/.test(o.leidos));
  igual('un envío por día', o.servidor().dias, Object.fromEntries([-6, -5, -4, -3, -2, -1].map((n) => [D(n), 1]))); igual('nada rechazado por las reglas', o.servidor().malos, []);
  ok('ni texto de los chats ni la clave en lo que sale', !JSON.stringify(o.servidor().filas).includes(SECRETO) && !o.servidor().ultimo.includes(SECRETO) && !r.txt.includes(CLAVE));
  igual('no quedan restos', fs.readdirSync(path.join(o.dir, 'pasada')), []);
  const e = o.servidor().envios, r2 = o.pasada();
  ok('otra pasada no hace nada', /AL DÍA/.test(r2.txt) && o.servidor().envios === e && o.estimadas === 1);
  const s = normal(); s.pasada(); patron = filasSin(s);
});
caso('varios días apagado: al volver cuenta los que faltan, y solo esos', () => {
  const o = normal({ desde: D(-6) }); o.hoy = D(-5); o.pasada(); igual('primer día', claves(o), ['uno00000|' + D(-6)]);
  o.hoy = HOY; const r = o.pasada(); igual('todos', claves(o), TODO); ok('el primero no se repite', o.servidor().dias[D(-6)] === 1); ok('dice cuántos', /5 días/.test(r.txt), r.txt);
});
caso('más de 29 días apagado: cuenta lo que Claude guarda y dice lo que se perdió', () => {
  const o = normal({ desde: D(-40) }); const r = o.pasada(); ok('lo dice una vez', /11 días sin contar/.test(r.txt), r.txt); igual('lo demás está', claves(o), TODO); ok('no insiste', !/sin contar/.test(o.pasada().txt));
});
for (const punto of ['midiendo', 'medida', 'leer', 'tanda', 'dia', 'registro', 'cerrado', 'enviado']) caso(`corte a mitad («${punto}»): retoma sin perder ni duplicar`, () => {
  const o = normal(); const r = o.pasada({ BANCO_CORTE: punto }); ok('se corta de verdad', r.corte === 'SIGKILL', r.txt);
  const antes = o.estimadas, f = o.pasada(); ok('acaba', /AL DÍA/.test(f.txt), f.txt);
  igual('lo mismo que sin corte', filasSin(o), patron); ok('no se estima dos veces', o.estimadas === 1, String([antes, o.estimadas]));
  const reg = fs.readFileSync(path.join(o.dir, 'registro.jsonl'), 'utf8').trim().split('\n').map((x) => JSON.parse(x)).map((x) => `${x.sesion}|${x.filas[0].dia}`);
  igual('el registro, sin repetir', reg.length, new Set(reg).size);
});
caso('cortes en todos los puntos, uno detrás de otro', () => {
  const o = normal(); for (const p of ['medida', 'leer', 'tanda', 'dia', 'dia', 'registro', 'enviado', 'enviado', 'enviado']) o.pasada({ BANCO_CORTE: p });
  o.pasada(); igual('lo mismo que sin cortes', filasSin(o), patron);
});
caso('corte mientras la IA escribe: la estimación a medias se tira y la tanda sigue', () => {
  const o = normal(); o.orden('preparar'); o.estimar(); const e = path.join(o.dir, 'pasada', 'estimacion.json'); fs.writeFileSync(e, fs.readFileSync(e, 'utf8').slice(0, 90));
  const c = o.orden('cerrar'); ok('no la da por buena', c.cod === 1 && /No vale/.test(c.txt), c.txt);
  o.pasada(); igual('todo', filasSin(o), patron);
});
caso('sin internet: se cuenta igual, no se estima otra vez y sale al volver', () => {
  const o = normal(); o.pon({ modo: 'sin_red' }); const r = o.pasada(); ok('dice que espera', /6 días esperan/.test(r.txt), r.txt); igual('nada enviado', claves(o), []);
  o.pasada(); ok('no estima otra vez', o.estimadas === 1); o.pon({ modo: 'bien' }); o.pasada();
  igual('todo', filasSin(o), patron); ok('sigue en una estimación', o.estimadas === 1); ok('un envío por día', o.servidor().envios === 6);
});
for (const modo of ['500', 'wifi', '401']) caso(`el banco contesta mal (${modo}): no se da por enviado`, () => {
  const o = normal(); o.pon({ modo }); const r = o.pasada(); ok('espera', /esperan/.test(r.txt), r.txt); ok('la clave no sale', !r.txt.includes(CLAVE)); o.pon({ modo: 'bien' }); o.pasada(); igual('todo', filasSin(o), patron);
});
caso('un día rechazado no frena a los demás ni se reintenta en bucle', () => {
  const o = normal(); o.pon({ malDia: D(-5) }); const r = o.pasada(); ok('lo dice', /RECHAZADO/.test(r.txt), r.txt); igual('los demás', claves(o), TODO.filter((k) => k !== 'uno00000|' + D(-5)));
  ok('no lo repite', !/RECHAZADO/.test(o.pasada().txt)); ok('estado lo cuenta', /1 rechazados/.test(o.orden('estado').txt));
  o.pon({ malDia: null }); o.cierre('uno', D(-5), 'Ahora sí'); o.pasada(); igual('si cambia, sale', claves(o), TODO);
});
caso('un cierre que llega después sustituye, sin sumar y sin gastar', () => {
  const o = normal(); o.pasada(); o.cierre('dos', D(-3), 'Contado al cerrar'); o.pasada(); const f = o.servidor().filas['dos00000|' + D(-3)];
  igual('una fila y es la del cierre', f.map((x) => [x.fuente, x.que_se_hizo]), [['cierre', 'Contado al cerrar']]); igual('las mismas claves', claves(o), TODO); ok('sin estimar otra vez', o.estimadas === 1);
});
caso('faltan chats en la estimación: lo pide una vez y luego entran por lo bajo', () => {
  const o = normal(); o.orden('preparar'); o.estimar((n) => n === 2); const a = o.orden('cerrar'); ok('lo pide', a.cod === 1 && /Faltan 1/.test(a.txt), a.txt);
  const b = o.orden('cerrar'); ok('sigue', /AL DÍA/.test(b.txt), b.txt); const f = o.servidor().filas; igual('todos', claves(o), TODO); ok('por lo bajo', Object.values(f).flat().filter((x) => x.sin_ia_h < 1).length === 1); ok('ni así sale texto', !JSON.stringify(f).includes(SECRETO));
});
caso('por tandas: cada una queda guardada antes de la siguiente', () => {
  const o = normal(); const r = o.pasada({ BANCO_TANDA: '1' }); ok('varias', o.estimadas === 5, String(o.estimadas)); ok('acaba', /AL DÍA/.test(r.txt)); igual('todo', claves(o), TODO); ok('sabe lo ya contado', /"ya_contado"/.test(o.leidos));
});
caso('medir tarda más de lo que espera Claude: la siguiente llamada recoge la misma medida', () => {
  const o = normal(), r = o.orden('preparar', { BANCO_ESPERA: '1' }); ok('dice MIDIENDO', /MIDIENDO/.test(r.txt), r.txt);
  const r2 = o.orden('preparar', { BANCO_CORTE: 'midiendo' }); ok('la recoge sin empezar otra', !r2.corte && /LEE /.test(r2.txt), r2.txt); // con ese corte, empezar otra la mataría
  o.pasada(); igual('lo mismo que sin corte', filasSin(o), patron);
});
caso('la medida se corta a medias: se mide otra vez', () => {
  const o = normal(); o.orden('preparar', { BANCO_ESPERA: '1' });
  const f = path.join(o.dir, 'pasada', 'medida-en-marcha.json'), x = JSON.parse(fs.readFileSync(f, 'utf8')); try { process.kill(x.pid, 'SIGKILL'); } catch { /* ya acabó */ } fs.rmSync(x.M1, { force: true });
  o.pasada(); igual('lo mismo que sin corte', filasSin(o), patron);
});
caso('un cierre de un día sin mensajes: cuenta con 0 minutos, y no si la rutina ya estima el día de al lado', () => {
  const o = normal(); chat(o, 'dos', [D(-3)]); o.cierre('dos', D(-3), 'Lo del día con mensajes'); o.cierre('dos', D(-2), 'Lo que Claude siguió solo'); o.pasada();
  const f = o.servidor().filas, x = f['dos00000|' + D(-2)]; ok('cuenta', !!x && x[0].fuente === 'cierre' && x[0].con_claude_min === 0, JSON.stringify(x));
  const s = normal(); s.cierre('dos', D(-2), 'Con el día cambiado'); s.pasada(); ok('no dos veces', !s.servidor().filas['dos00000|' + D(-2)] && !!s.servidor().filas['dos00000|' + D(-3)]);
  // Día a día, como va de verdad: la medida de D(-2) sola no conoce el chat, pero su día anterior ya está guardado.
  const q = normal(); chat(q, 'dos', [D(-3)]); q.cierre('dos', D(-3), 'Lo del día con mensajes'); q.hoy = D(-2); q.pasada(); q.cierre('dos', D(-2), 'Lo que Claude siguió solo'); q.hoy = D(-1); q.pasada(); ok('también en la pasada diaria', !!q.servidor().filas['dos00000|' + D(-2)]);
  const e = normal(); e.cierre('otro', D(-2), 'De un chat que la medida no conoce'); e.pasada(); ok('ni uno que no se mide', !Object.keys(e.servidor().filas).some((k) => k.startsWith('otro')));
});
caso('construir el 15 % de un chat no carga con todo el código del chat', () => {
  const res = { desde: HOY, hasta: HOY, chats: [{ n: 1, id: 'a', dia: HOY, min: 60, codigo: 6000, n_ficheros: 9 }] };
  const c = montar(res, { filas: [{ n: 1, parte: 0.85, m: 'B', h: 20 }, { n: 1, parte: 0.15, m: 'C', h: 16 }] }).filas.find((f) => f.mecanismo === 'C');
  ok('se queda en la suya', c.sin_ia_h === 16, String(c.sin_ia_h));
  ok('entero, sí las lleva', montar(res, { filas: [{ n: 1, parte: 1, m: 'C', h: 16 }] }).filas[0].sin_ia_h === 108);
});
caso('dos pasadas a la vez y un candado abandonado', () => {
  const o = normal(); fs.writeFileSync(path.join(o.dir, '.en-marcha'), JSON.stringify({ pid: process.pid, en: Date.now() })); ok('se aparta', /EN MARCHA/.test(o.orden('preparar').txt));
  const m = spawnSync(process.execPath, ['-e', '0']); fs.writeFileSync(path.join(o.dir, '.en-marcha'), JSON.stringify({ pid: m.pid, en: Date.now() })); o.pasada(); igual('quien lo puso murió', claves(o), TODO);
});
caso('una línea del registro cortada no estropea nada', () => {
  const o = normal(); fs.writeFileSync(path.join(o.dir, 'registro.jsonl'), '{"v":1,"fuente":"cierre","sesion":"uno","fil'); o.pasada(); igual('todo', filasSin(o), patron); o.cierre('tres', D(-1), 'Cerrado luego'); o.pasada(); ok('y se sigue leyendo', o.servidor().filas['tres0000|' + D(-1)][0].fuente === 'cierre');
});
caso('sin clave se queda en este ordenador', () => {
  const o = normal({ clave: false }); const r = o.pasada(); ok('lo dice', /sin enviar/.test(r.txt), r.txt); igual('nada sale', o.servidor().envios, 0); ok('seis días en limpio', fs.readdirSync(path.join(o.dir, 'dias')).filter((x) => x.endsWith('.md')).length === 6);
});
caso('sin registros de Claude termina bien', () => { const o = ordenador(); fs.rmSync(path.join(o.casa, '.claude', 'projects'), { recursive: true }); const r = o.orden('preparar'); ok('al día', r.cod === 0 && /AL DÍA/.test(r.txt), r.txt); });

fs.rmSync(base, { recursive: true, force: true });
console.log(`\n${mal ? 'MAL' : 'BIEN'}: ${bien} comprobaciones bien, ${mal} mal${process.env.REGLAS_BANCO ? ' (con las reglas de verdad)' : ''}.`);
process.exitCode = mal ? 1 : 0;
