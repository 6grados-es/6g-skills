#!/usr/bin/env node
// condiciones.mjs — el motor de la skill revisar-condiciones. Solo Node (18 o más), sin dependencias; Mac y Windows.
//
// Lee la tabla «Por condición» de la plataforma (datos.js), entiende cada fila escrita en lenguaje natural, decide con
// el reloj del pulso si salta ahora y recuerda lo ya tratado para no repetirlo. Lo que no es mecánico (mirar el correo
// con un conector, juzgar si algo «es una factura») lo hace Claude siguiendo el SKILL.md, y deja apuntado cómo se mira
// (la receta) para que la siguiente vez vaya por código.
//
//   tabla                         las filas activas, con su receta y si otra rutina ya las cubre (JSON)
//   leer "<frase>"                qué entiende el lector de una condición escrita como le salga a la persona (JSON)
//   receta <id>                   la receta guardada de esa fila, o la lectura si aún no tiene
//   receta <id> --guardar <f>     guarda la receta (JSON en <f>, o «-» para leerla de la entrada)
//   receta <id> --probada         la marca como probada con datos reales
//   cumple <id> [--elementos <f>] qué elementos hacen saltar esa fila AHORA y no se han tratado (JSON);
//                                 con --guardar-saltos los deja en saltos.json para el guion que actúa, si lo hay
//   pasada [--marcar]             todas las filas de una vez: lo que salta por código y lo que tiene que mirar Claude
//   visto <clave>                 «ya» (sale 0) si esa clave ya se trató; si no, «nuevo» (sale 1)
//   apuntar <clave> <qué>         la apunta como tratada
//   pulso [--horas 07:00,08:00 | --cada 60 --desde 08:00 --hasta 21:00] [--dias 1-5]   ver o fijar cuándo late el pulso
//   instalar [--datos <ruta de datos.js>]   deja apuntado dónde está la plataforma y desde cuándo se vigila
//   estado                        resumen para una persona: cada fila, cómo se lee y cuándo saltó por última vez
//
// Variables: PLATAFORMA_DATOS (ruta de datos.js), CONDICIONES_ESTADO (carpeta del estado), CONDICIONES_AHORA (reloj
// simulado, ISO) y PLATAFORMA_CONFIG (carpeta de configuración de la plataforma, por defecto ~/.config/plataforma).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const CASA = os.homedir();
const CONFIG_PLATAFORMA = process.env.PLATAFORMA_CONFIG || path.join(CASA, '.config', 'plataforma');
const VIEJA = path.join(CASA, '.config', 'r-condiciones');   // instalaciones anteriores al cambio de nombre
export const ESTADO = process.env.CONDICIONES_ESTADO
  || (fs.existsSync(path.join(VIEJA, 'registro.json')) ? VIEJA : path.join(CONFIG_PLATAFORMA, 'condiciones'));
const REG = path.join(ESTADO, 'registro.json');
const RECETAS = path.join(ESTADO, 'recetas.json');
const CONFIG = path.join(ESTADO, 'config.json');
const DIA = 864e5, MIN = 6e4;
const TOPE_DESPUES = 4 * DIA;     // lo que acabó hace más de 4 días ya no se trata (cubre un fin de semana largo)
const MEMORIA = 14 * DIA;         // lo que guarda el registro

export const ahoraDe = () => (process.env.CONDICIONES_AHORA ? new Date(process.env.CONDICIONES_AHORA) : new Date());
const leerJSON = (f, def) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return def; } };
function escribirJSON(f, v) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f + '.tmp', JSON.stringify(v, null, 1));
  fs.renameSync(f + '.tmp', f);
}
export const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
const dia0 = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const p2 = n => String(n).padStart(2, '0');
const fechaLocal = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const isoLocal = d => {
  const o = -d.getTimezoneOffset(), s = o < 0 ? '-' : '+', a = Math.abs(o);
  return `${fechaLocal(d)}T${p2(d.getHours())}:${p2(d.getMinutes())}:00${s}${p2(Math.floor(a / 60))}:${p2(a % 60)}`;
};
const hm = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); };

// ─── Dónde está la plataforma ────────────────────────────────────────────────────────────────────────────────────────
function candidatas() {
  const c = [path.join(CASA, 'Documents'), path.join(CASA, 'Documentos'), CASA, path.join(CASA, 'Desktop'), path.join(CASA, 'Escritorio'),
    path.join(CASA, 'Library', 'Mobile Documents', 'com~apple~CloudDocs')];
  for (const base of [path.join(CASA, 'Library', 'CloudStorage'), CASA]) {
    let hijos = [];
    try { hijos = fs.readdirSync(base); } catch { /* no existe */ }
    for (const h of hijos) if (/^(GoogleDrive|OneDrive|Dropbox)/i.test(h)) {
      c.push(path.join(base, h), path.join(base, h, 'Mi unidad'), path.join(base, h, 'My Drive'), path.join(base, h, 'Documents'), path.join(base, h, 'Documentos'));
    }
  }
  return c.flatMap(x => [path.join(x, 'Plataforma', 'datos.js'), path.join(x, 'plataforma', 'datos.js')]);
}
export function rutaDatos() {
  if (process.env.PLATAFORMA_DATOS) return process.env.PLATAFORMA_DATOS;
  const cfg = leerJSON(CONFIG, {});
  if (cfg.datos && fs.existsSync(cfg.datos)) return cfg.datos;
  return candidatas().find(f => fs.existsSync(f)) || null;
}
function leerDatos() {
  const f = rutaDatos();
  if (!f) throw new Error('No encuentro datos.js de la plataforma. Di dónde está: node condiciones.mjs instalar --datos <ruta de datos.js>');
  const caja = { window: {} };
  vm.runInNewContext(fs.readFileSync(f, 'utf8'), caja, { timeout: 2000 });
  return caja.window.PLATAFORMA || {};
}

// ─── El pulso ────────────────────────────────────────────────────────────────────────────────────────────────────────
// El pulso es el único trabajo que se levanta cada cierto tiempo. Saber cuándo vuelve a latir es lo que permite
// decidir bien: «falta una hora» no se puede mirar justo a esa hora si el pulso late cada dos; hay que prepararlo en
// el último latido anterior. Sin pulso apuntado se supone cada hora, todos los días.
const PULSO_DEF = { cada_min: 60, desde: '00:00', hasta: '23:59', dias: [0, 1, 2, 3, 4, 5, 6], supuesto: true };
export function leerPulso() {
  const cfg = leerJSON(CONFIG, {});
  return { ...(cfg.pulso || PULSO_DEF), instalado: cfg.instalado || null, ultima: cfg.ultima || null };
}
function minutosDe(p) {
  if (p.horas && p.horas.length) return p.horas.map(hm).sort((a, b) => a - b);
  const out = [];
  for (let m = hm(p.desde || '00:00'); m <= hm(p.hasta || '23:59'); m += (p.cada_min || 60)) out.push(m);
  return out;
}
const hayPulso = (d, p) => (p.dias || PULSO_DEF.dias).includes(d.getDay());
export function proximoPulso(ahora, p) {
  for (let i = 0; i < 9; i++) {
    const d = dia0(ahora); d.setDate(d.getDate() + i);
    if (!hayPulso(d, p)) continue;
    for (const m of minutosDe(p)) { const t = new Date(d); t.setHours(0, m, 0, 0); if (t > ahora) return t; }
  }
  return new Date(+ahora + 60 * MIN);
}
export function proximoDiaDePulso(ahora, p) {   // el primer día, después de hoy, en que late el pulso
  for (let i = 1; i < 9; i++) { const d = dia0(ahora); d.setDate(d.getDate() + i); if (hayPulso(d, p)) return d; }
  const d = dia0(ahora); d.setDate(d.getDate() + 1); return d;
}

// ─── El lector: de una frase a un momento ────────────────────────────────────────────────────────────────────────────
const PAL = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, doce: 12, quince: 15, veinte: 20, treinta: 30, cuarenta: 40, sesenta: 60, noventa: 90, media: 0.5, medio: 0.5 };
const UNIDAD = u => (/^min/.test(u) ? 1 : /^h/.test(u) ? 60 : /^d/.test(u) ? 1440 : /^s/.test(u) ? 10080 : 43200);
const RE_DUR = new RegExp(`\\b(\\d+(?:[.,]\\d+)?|${Object.keys(PAL).join('|')})\\s+(minutos?|min|horas?|dias?|semanas?|mes(?:es)?)(\\s+y\\s+media)?\\b`);
function duracion(t) {
  const m = t.match(RE_DUR);
  if (!m) return null;
  const n = (m[1] in PAL ? PAL[m[1]] : parseFloat(m[1].replace(',', '.'))) + (m[3] ? 0.5 : 0);
  return { min: Math.round(n * UNIDAD(m[2])), dias: /^(d|s|mes)/.test(m[2]) ? Math.round(n * UNIDAD(m[2]) / 1440) : null, texto: m[0].trim() };
}
const txtMin = m => (m % 1440 === 0 ? `${m / 1440} día${m === 1440 ? '' : 's'}` : m % 60 === 0 ? `${m / 60} hora${m === 60 ? '' : 's'}` : `${m} minutos`);

const FUENTES = [
  ['calendario', /\b(reunion(es)?|sesion(es)?|citas?|eventos?|visitas?|llamadas?|clases?|consultas?|entrevistas?|cafes?|taller(es)?|agenda|calendario|cumpleanos|vencimiento|entrega)\b/],
  ['correo', /\b(correos?|emails?|e-mails?|mails?|gmail|outlook|bandeja|newsletter)\b/],
  ['whatsapp', /\b(whatsapps?|wasaps?|guasaps?|mensajes?|audios?|notas? de voz|chats?)\b/],
  ['archivos', /\b(carpetas?|archivos?|ficheros?|documentos?|pdfs?|descargas|drive|dropbox|excel|hojas?|fotos?|escaneos?)\b/],
  ['pagos', /\b(pag\w+|cobr\w+|transferencias?|stripe|banco|bizum|recibos?|ingresos?)\b/],
  ['web', /\b(formularios?|reservas?|pedidos?|web|tienda|resenas?|comentarios?|leads?|inscripcion(es)?|encuestas?)\b/],
  ['plataforma', /\b(procesos?|casos?|expedientes?|tareas?)\b/],
];
const GENERICAS = new Set(['correo', 'email', 'mail', 'mensaje', 'whatsapp', 'audio', 'cliente', 'clienta', 'cosa', 'algo', 'persona', 'alguien', 'chat', 'aviso', 'nuevo', 'nueva', 'reunion', 'sesion', 'cita', 'evento', 'archivo', 'documento']);

export function leer(frase) {
  let t = ' ' + norm(frase) + ' ';
  t = t.replace(/\b(un )?cuarto de hora\b/g, '15 minutos').replace(/\bun par de\b/g, 'dos')
    .replace(/(\d+)\s*(hs?|hrs?)\b/g, '$1 horas').replace(/(\d+)\s*(m|mins?)\b/g, '$1 minutos').replace(/(\d+)\s*d\b/g, '$1 dias')
    .replace(/\bmedia hora\b/g, '30 minutos');
  const dudas = [];
  const d = duracion(t);
  let m = null, clase = 'condicion';

  const SIN = /\b(no|sin)\s+((me|nos|le|les|lo|la|se)\s+)?((ha|han|haya|hayan|he|hemos)\s+)?(contest\w*|respond\w*|respuesta|pag\w*|firm\w*|confirm\w*|abr\w*|abierto|vist\w*|ve\b|ven\b|entr\w*|rellen\w*|acept\w*|envi\w*|mand\w*|sub\w*|dic\w*|da senales|noticias)/;
  if (/\b(cuando|al)\s+(termin\w*|acab\w*)\s+(de\s+)?(la skill|el paso|el proceso|la rutina|el guion)\b|\bdespues de (la skill|el paso|la rutina)\b/.test(t)) {
    clase = 'encadenado';
  } else if (SIN.test(t) || /\blleva[n]?\b.*\bsin\b/.test(t)) {
    m = { tipo: 'sin_respuesta', minutos: d ? d.min : 3 * 1440 };
    if (!d) dudas.push('No dice cuánto tiempo: he puesto 3 días.');
  } else if (/\b(el|un|1)\s+dia\s+antes\b|\bdia\s+anterior\b|\bvisperas?\b|\bmanana\s+(hay|tengo|tenemos|toca|es|viene|vienen|empieza|vence|caduca|termina|acaba)\b|\bpara\s+manana\b/.test(t)) {
    m = { tipo: 'vispera', dias: 1 };
  } else if (d && (/\bantes\b/.test(t) || /\b(falta|faltan|queda|quedan)\b/.test(t))) {
    m = d.dias ? { tipo: 'vispera', dias: d.dias } : { tipo: 'antes', minutos: d.min };
  } else if (/\b(justo\s+)?antes\s+de\b/.test(t)) {
    m = { tipo: 'antes', minutos: 60 };
    dudas.push('No dice con cuánta antelación: he puesto una hora.');
  } else if (/\bal\s+dia\s+siguiente\b|\bel\s+dia\s+despues\b/.test(t)) {
    m = { tipo: 'despues', dias: 1 };
  } else if (d && /\b(despues|mas\s+tarde|tras|pasad[oa]s?|a\s+los|a\s+las|desde\s+que|de\s+que)\b/.test(t)) {
    m = d.dias ? { tipo: 'despues', dias: d.dias } : { tipo: 'despues', minutos: d.min };
  } else if (/\b(acab\w*|termin\w*|finaliz\w*|al\s+salir|despues\s+de|tras\s+(la|el|una|un|cada|mi|tu|su)|cuelg\w*)\b/.test(t)) {
    m = { tipo: 'despues', minutos: 0 };
  } else if (/\b(lleg\w*|entr[ae]\w*|recib\w*|aparec\w*|nuev[oa]s?|escrib\w*|mand\w*|envi\w*|sub[ea]\w*|cre[ae]\w*|apunt\w*|registr\w*|reserv\w*|pid[ae]\w*|compr\w*|pag\w*|cobr\w*|contest\w*|respond\w*|rellen\w*|firm\w*|acept\w*|cancel\w*|cambi\w*|hay[a]?\s+un)\b/.test(t)) {
    m = { tipo: 'nuevo' };
  } else if (/\bcada\s+(dia|manana|tarde|noche|lunes|martes|miercoles|jueves|viernes|sabado|domingo|semana|mes|hora|\d+)\b|\btodos\s+los\b|\ba\s+las\s+\d|\bel\s+dia\s+\d+\b|\ba\s+primera\s+hora\b|\bal\s+empezar\s+el\s+dia\b|\ba\s+final\s+de\s+mes\b/.test(t)) {
    clase = 'programado';
  }

  const fuentes = FUENTES.filter(([, re]) => re.test(t)).map(([n]) => n);
  if (/\b(facturas?|presupuestos?|contratos?|albaran(es)?|nominas?|justificantes?)\b/.test(t)) for (const f of ['correo', 'archivos']) if (!fuentes.includes(f)) fuentes.push(f);
  if (m && m.tipo === 'sin_respuesta' && !fuentes.length) fuentes.push('whatsapp', 'correo');
  const sobre = /\b(clientes?|clientas?|pacientes?|alumn[oa]s?|leads?|compradores?)\b/.test(t) ? 'cliente'
    : /\b(equipo|daily|weekly|soci[oa]s?|companer[oa]s?)\b/.test(t) ? 'equipo' : /\bproveedor(es)?\b/.test(t) ? 'proveedor' : null;

  let filtro = null;
  if (m && m.tipo === 'nuevo') {
    const w = t.match(/\b(?:un|una|el|la|los|las|algun|alguna|otro|otra|nuevo|nueva|mi|mis)\s+(?:nuev[oa]s?\s+)?([a-z]{4,})\b/);
    if (w && ![w[1], w[1].replace(/s$/, ''), w[1].replace(/es$/, '')].some(x => GENERICAS.has(x))) filtro = { texto: w[1].replace(/(?<=[a-z]{4})e?s$/, '') };
  }
  const falta = [];
  if (m && !fuentes.length) falta.push('Dónde se mira (calendario, correo, WhatsApp, una carpeta, una aplicación…).');
  if (m && fuentes.length > 1) falta.push(`Cuál de estos sitios es el bueno para esta persona: ${fuentes.join(', ')}.`);
  if (m && sobre && fuentes[0] === 'calendario') falta.push(`Cómo se reconoce en su calendario que algo es de «${sobre}» (por el título, el calendario o los invitados).`);
  if (m && sobre && fuentes[0] !== 'calendario') falta.push(`Cómo se sabe que quien escribe es «${sobre}» (una lista, sus contactos, su CRM).`);

  const claro = !m ? (clase === 'programado' ? 'No es una condición: es un horario. Va como rutina programada, no en esta tabla.'
    : clase === 'encadenado' ? 'No es una condición: va encadenado a esa skill o paso (su «después»), no en esta tabla.'
      : 'No sé cuándo tiene que saltar: hay que leerla con calma (lo hace Claude la primera vez).')
    : m.tipo === 'antes' ? `Salta ${txtMin(m.minutos)} antes de que empiece. Lo prepara el último pulso anterior y da la hora exacta.`
      : m.tipo === 'vispera' ? `Salta ${m.dias === 1 ? 'el día antes' : `${m.dias} días antes`}; si ese día no late el pulso, el último día anterior en que sí (un viernes para lo del lunes).`
        : m.tipo === 'despues' ? (m.dias ? `Salta ${m.dias === 1 ? 'al día siguiente' : `a los ${m.dias} días`} de que acabe o llegue.` : m.minutos ? `Salta cuando han pasado ${txtMin(m.minutos)} desde que acabó.` : 'Salta en el primer pulso después de que acabe.')
          : m.tipo === 'nuevo' ? 'Salta en el primer pulso después de que llegue o aparezca.'
            : `Salta cuando pasan ${txtMin(m.minutos)} sin que ocurra.`;
  return { frase, clase, entendido: !!m, momento: m, fuentes, sobre, filtro, dudas, falta_decidir: falta, en_claro: claro };
}

// ─── ¿Salta ahora? ───────────────────────────────────────────────────────────────────────────────────────────────────
function fechaDe(v) {
  if (!v) return null;
  const d = new Date(v);
  return isNaN(d) ? null : d;
}
export function normalizar(el) {
  const ini = fechaDe(el.inicio || el.ini || el.start || el.empieza);
  const fin = fechaDe(el.fin || el.end || el.acaba);
  const fecha = fechaDe(el.fecha || el.date || el.ultimo || el.recibido || el.creado);
  const titulo = String(el.titulo || el.title || el.asunto || el.nombre || el.chat || '').trim();
  const base = ini || fecha || fin;
  const id = String(el.id || el.uid || el.hilo || crypto.createHash('sha1').update(titulo + '|' + (base ? base.toISOString() : '')).digest('hex').slice(0, 12));
  const todoElDia = /^\d{4}-\d\d-\d\d$/.test(String(el.inicio || el.ini || el.start || ''));
  return { ...el, id, titulo, ini, fin, fecha, base, todoElDia };
}
/** Devuelve null si el elemento no hace saltar el momento ahora, o { cuando, tarde, adelantada }. */
export function salta(m, e, ahora, pulso) {
  const inst = pulso.instalado ? new Date(pulso.instalado) : null;
  if (m.tipo === 'antes') {
    if (!e.ini || e.todoElDia || ahora >= e.ini) return null;
    const T = new Date(+e.ini - (m.minutos || 0) * MIN);
    if (T >= proximoPulso(ahora, pulso)) return null;          // el siguiente pulso todavía llega a tiempo
    return { cuando: T > ahora ? T : ahora, tarde: +ahora - +T > 5 * MIN };
  }
  if (m.tipo === 'vispera') {
    if (!e.ini || ahora >= e.ini) return null;
    const D = dia0(e.ini); D.setDate(D.getDate() - (m.dias || 1));
    const hoy = dia0(ahora);
    if (proximoDiaDePulso(ahora, pulso) <= D) return null;     // queda otro día con pulso sin pasarse del día objetivo
    if (+hoy === +dia0(e.ini) && e.ini <= proximoPulso(ahora, pulso)) return null;   // es hoy mismo y ya no da tiempo
    return { cuando: ahora, tarde: hoy > D, adelantada: hoy < D };
  }
  if (m.tipo === 'despues') {
    const b = e.fin || e.fecha || e.ini;
    if (!b) return null;
    let T;
    if (m.dias) { T = dia0(b); T.setDate(T.getDate() + m.dias); } else T = new Date(+b + (m.minutos || 0) * MIN);
    if (T > ahora || +ahora - +T > TOPE_DESPUES) return null;
    if (inst && T <= inst) return null;                         // lo de antes de instalarse no se recupera
    return { cuando: ahora, tarde: false };
  }
  if (m.tipo === 'nuevo') {
    const b = e.fecha || e.ini || e.fin;
    if (!b) return { cuando: ahora, tarde: false };              // sin fecha: basta con que no se haya tratado
    if (b > ahora || +ahora - +b > MEMORIA - DIA) return null;
    if (inst && b <= inst) return null;
    return { cuando: ahora, tarde: false };
  }
  if (m.tipo === 'sin_respuesta') {
    const b = e.fecha || e.fin || e.ini;
    if (!b || +b + (m.minutos || 0) * MIN > +ahora || +ahora - +b > 60 * DIA) return null;
    return { cuando: ahora, tarde: false };
  }
  return null;
}
export const claveDe = (cid, e) => `${cid}|${e.id}|${e.base ? fechaLocal(e.base) : 'sin-fecha'}`;

function pasaFiltro(f, e) {
  if (!f) return true;
  const prueba = (re, txt) => { const r = new RegExp(re, 'i'); return r.test(txt) || r.test(norm(txt)); };
  const todo = [e.titulo, e.de, e.texto, e.calendario || e.cal, e.lugar].filter(Boolean).join(' · ');
  if (f.titulo && !prueba(f.titulo, e.titulo)) return false;
  if (f.texto && !prueba(f.texto, todo)) return false;
  if (f.de && !prueba(f.de, String(e.de || ''))) return false;
  if (f.calendario && !prueba(f.calendario, String(e.calendario || e.cal || ''))) return false;
  if (f.clase && String(e.clase || '') !== f.clase) return false;
  if (f.no && prueba(f.no, todo)) return false;
  return true;
}

// ─── Estado: registro, recetas ───────────────────────────────────────────────────────────────────────────────────────
const leerReg = () => leerJSON(REG, {});
function escribirReg(r) {
  const limite = Date.now() - MEMORIA;
  for (const k of Object.keys(r)) if (Date.parse(r[k].fecha) < limite) delete r[k];
  escribirJSON(REG, r);
}
const TIPOS = ['antes', 'vispera', 'despues', 'nuevo', 'sin_respuesta'];
export function validarReceta(r) {
  const e = [];
  if (!r || typeof r !== 'object') return ['La receta tiene que ser un objeto JSON.'];
  const m = r.momento || {};
  if (!TIPOS.includes(m.tipo)) e.push(`momento.tipo tiene que ser uno de: ${TIPOS.join(', ')}.`);
  if (m.minutos != null && !(Number(m.minutos) >= 0)) e.push('momento.minutos tiene que ser un número.');
  if (m.dias != null && !(Number(m.dias) >= 1)) e.push('momento.dias tiene que ser 1 o más.');
  if (!r.fuente) e.push('Falta «fuente»: dónde se mira (calendario, correo, whatsapp, archivos, pagos, web, plataforma u otra).');
  if (!r.orden && !r.como) e.push('Falta «orden» (la orden que imprime los elementos en JSON) o «como» (cómo los saca Claude con sus conectores).');
  for (const k of ['titulo', 'texto', 'de', 'calendario', 'no']) if (r.filtro && r.filtro[k]) { try { new RegExp(r.filtro[k]); } catch { e.push(`filtro.${k} no es una expresión válida.`); } }
  return e;
}
function recetaDe(c) {
  const g = leerJSON(RECETAS, {})[c.id];
  if (g && norm(g.texto) === norm(c.condicion)) return { ...g, estado: 'lista' };
  const l = leer(c.condicion);
  // Sin receta guardada vale la lectura del código; si la frase no dice dónde mirar, lo dice la columna «mira».
  const deMira = (FUENTES.find(([, re]) => re.test(' ' + norm(c.mira) + ' ')) || [])[0] || null;
  return { estado: g ? 'cambiada' : 'falta', texto: c.condicion, momento: l.momento, fuente: l.fuentes[0] || deMira, filtro: l.filtro, lectura: l };
}

function filas() {
  const d = leerDatos();
  const rutinas = (d.rutinas || []).filter(r => r.activa !== false && !r.evalua_condiciones);
  const propia = (d.rutinas || []).find(r => r.evalua_condiciones);
  const lista = (d.condiciones || []).filter(c => c.activa !== false).map(c => {
    const r = rutinas.find(x => (x.cubre || []).includes(c.id));   // una rutina activa que ya hace esto (lo marca `cubre`)
    return { id: c.id, condicion: c.condicion || '', mira: c.mira || '', skill: c.skill || '', accion: c.accion || '', modo: c.modo === 'automatico' ? 'automatico' : 'propone', nota: c.nota || '', cubierta_por: r ? r.nombre : null };
  });
  return { lista, rutina_activa: propia ? propia.activa !== false : true };
}

function elementosDe(receta, opcion) {
  let bruto;
  if (opcion) bruto = fs.readFileSync(opcion === '-' ? 0 : opcion, 'utf8');
  else if (receta.orden) bruto = execSync(receta.orden, { encoding: 'utf8', timeout: 90000, stdio: ['ignore', 'pipe', 'pipe'], env: process.env });
  else return null;
  const j = JSON.parse(bruto);
  const lista = Array.isArray(j) ? j : (j.elementos || j.eventos || j.items || j.mensajes || j.correos || []);
  return lista.map(normalizar);
}
export function evaluar(c, receta, elementos, ahora, pulso, reg) {
  const saltan = []; let yaTratados = 0, fuera = 0;
  for (const e of elementos) {
    if (!pasaFiltro(receta.filtro, e)) { fuera++; continue; }
    const s = salta(receta.momento, e, ahora, pulso);
    if (!s) continue;
    const clave = claveDe(c.id, e);
    if (reg[clave]) { yaTratados++; continue; }
    saltan.push({ clave, id: e.id, titulo: e.titulo, inicio: e.ini ? isoLocal(e.ini) : null, fin: e.fin ? isoLocal(e.fin) : null, fecha: e.fecha ? isoLocal(e.fecha) : null, de: e.de || null,
      cuando: isoLocal(s.cuando), tarde: !!s.tarde, adelantada: !!s.adelantada });
  }
  return { saltan, ya_tratados: yaTratados, no_pasan_el_filtro: fuera };
}

// ─── Órdenes ─────────────────────────────────────────────────────────────────────────────────────────────────────────
function opcion(args, nombre) { const i = args.indexOf(nombre); return i >= 0 ? args[i + 1] : null; }
function principal(argv) {
  const [orden, ...args] = argv;
  const ahora = ahoraDe();
  const sal = v => console.log(JSON.stringify(v, null, 1));

  if (orden === 'tabla') {
    const { lista, rutina_activa } = filas();
    const pulso = leerPulso();
    sal({ datos: rutaDatos(), ahora: ahora.toString(), rutina_activa, pulso: { proximo: isoLocal(proximoPulso(ahora, pulso)), supuesto: !!pulso.supuesto },
      condiciones: lista.map(c => { const r = recetaDe(c); const l = leer(c.condicion); return { ...c, receta: r.estado, es: l.clase, momento: r.momento || null, fuente: r.fuente || null, sobre: r.sobre || l.sobre || null, filtro: r.filtro || null, con_orden: !!r.orden, con_juicio: !!r.juicio, en_claro: l.en_claro }; }) });
  } else if (orden === 'leer' && args[0]) {
    sal(leer(args.join(' ')));
  } else if (orden === 'receta' && args[0]) {
    const c = filas().lista.find(x => x.id === args[0]);
    if (!c) { console.error(`No hay ninguna fila activa con el id «${args[0]}».`); process.exit(2); }
    const todas = leerJSON(RECETAS, {});
    if (args.includes('--guardar')) {
      const f = opcion(args, '--guardar');
      const r = JSON.parse(fs.readFileSync(!f || f === '-' ? 0 : f, 'utf8'));
      const errores = validarReceta(r);
      if (errores.length) { console.error('No la guardo:\n- ' + errores.join('\n- ')); process.exit(2); }
      todas[c.id] = { ...r, texto: c.condicion, guardada: isoLocal(ahora), probada: !!r.probada };
      escribirJSON(RECETAS, todas);
      console.log(`Receta de «${c.condicion}» guardada${r.orden ? ': desde ahora la mira el código en cada pulso' : ': la mira Claude en cada pulso'}.`);
    } else if (args.includes('--probada')) {
      if (!todas[c.id]) { console.error('Esa fila aún no tiene receta.'); process.exit(2); }
      todas[c.id].probada = true; todas[c.id].probada_el = isoLocal(ahora);
      escribirJSON(RECETAS, todas); console.log('Marcada como probada.');
    } else sal(recetaDe(c));
  } else if (orden === 'cumple' && args[0]) {
    const c = filas().lista.find(x => x.id === args[0]);
    if (!c) { console.error(`No hay ninguna fila activa con el id «${args[0]}».`); process.exit(2); }
    const r = recetaDe(c);
    if (!r.momento) { sal({ id: c.id, condicion: c.condicion, error: 'sin_receta', lectura: r.lectura }); process.exit(3); }
    const els = elementosDe(r, opcion(args, '--elementos'));
    if (!els) { sal({ id: c.id, condicion: c.condicion, error: 'sin_elementos', pista: 'Pásalos con --elementos <fichero JSON> o guarda una receta con «orden».' }); process.exit(3); }
    const pulso = leerPulso();
    const v = evaluar(c, r, els, ahora, pulso, leerReg());
    if (args.includes('--guardar-saltos') && v.saltan.length) {   // para quien tiene un guion que actúa: se los deja en la cola
      const f = path.join(ESTADO, 'saltos.json'), cola = leerJSON(f, []);
      for (const s of v.saltan) if (!cola.some(x => x.clave === s.clave)) cola.push({ ...s, condicion_id: c.id });
      escribirJSON(f, cola);
    }
    sal({ id: c.id, condicion: c.condicion, receta: r.estado, momento: r.momento, ahora: isoLocal(ahora), proximo_pulso: isoLocal(proximoPulso(ahora, pulso)), mirados: els.length, ...v });
  } else if (orden === 'pasada') {
    const { lista, rutina_activa } = filas();
    const pulso = leerPulso(), reg = leerReg();
    const out = { ahora: isoLocal(ahora), proximo_pulso: isoLocal(proximoPulso(ahora, pulso)), pulso_supuesto: !!pulso.supuesto, rutina_activa, saltan: [], con_claude: [], por_leer: [], no_son_condiciones: [], cubiertas: [], fallos: [] };
    if (rutina_activa) for (const c of lista) {
      const r = recetaDe(c);
      if (c.cubierta_por) { out.cubiertas.push({ id: c.id, condicion: c.condicion, por: c.cubierta_por }); continue; }
      if (r.estado !== 'lista') {
        if (r.lectura.clase !== 'condicion') out.no_son_condiciones.push({ id: c.id, condicion: c.condicion, es: r.lectura.clase, en_claro: r.lectura.en_claro });
        else out.por_leer.push({ id: c.id, condicion: c.condicion, mira: c.mira, motivo: r.estado === 'cambiada' ? 'La frase ha cambiado desde que se guardó su receta.' : 'Aún no tiene receta.', lectura: r.lectura });
        continue;
      }
      if (!r.orden) { out.con_claude.push({ id: c.id, condicion: c.condicion, skill: c.skill, accion: c.accion, modo: c.modo, nota: c.nota, fuente: r.fuente, como: r.como, filtro: r.filtro || null, juicio: r.juicio || null, momento: r.momento }); continue; }
      try {
        const v = evaluar(c, r, elementosDe(r, null), ahora, pulso, reg);
        for (const s of v.saltan) out.saltan.push({ ...s, condicion_id: c.id, condicion: c.condicion, skill: c.skill, accion: c.accion, modo: c.modo, nota: c.nota, juicio: r.juicio || null });
      } catch (e) { out.fallos.push({ id: c.id, condicion: c.condicion, error: String(e.message || e).split('\n')[0].slice(0, 200) }); }
    }
    if (args.includes('--marcar')) { const cfg = leerJSON(CONFIG, {}); cfg.ultima = isoLocal(ahora); if (!cfg.instalado) cfg.instalado = cfg.ultima; escribirJSON(CONFIG, cfg); }
    sal(out);
  } else if (orden === 'visto' && args[0]) {
    if (leerReg()[args[0]]) { console.log('ya'); process.exit(0); } else { console.log('nuevo'); process.exit(1); }
  } else if (orden === 'apuntar' && args[0]) {
    const r = leerReg();
    r[args[0]] = { fecha: new Date().toISOString(), que: args.slice(1).join(' ') || 'tratada' };
    escribirReg(r); console.log('apuntada');
  } else if (orden === 'pulso') {
    const cfg = leerJSON(CONFIG, {});
    if (args.length) {
      const p = {};
      const dias = opcion(args, '--dias');
      if (dias) p.dias = dias.includes('-') ? (() => { const [a, b] = dias.split('-').map(Number); const o = []; for (let i = a; i <= b; i++) o.push(i % 7); return o; })() : dias.split(',').map(n => Number(n) % 7);
      if (opcion(args, '--horas')) p.horas = opcion(args, '--horas').split(',').map(s => s.trim());
      else { p.cada_min = Number(opcion(args, '--cada') || 60); p.desde = opcion(args, '--desde') || '00:00'; p.hasta = opcion(args, '--hasta') || '23:59'; }
      cfg.pulso = { dias: PULSO_DEF.dias, ...p };
      if (opcion(args, '--instalado')) cfg.instalado = opcion(args, '--instalado');
      if (!cfg.instalado) cfg.instalado = isoLocal(ahora);
      escribirJSON(CONFIG, cfg);
    }
    const pulso = leerPulso();
    sal({ ...pulso, proximo: isoLocal(proximoPulso(ahora, pulso)), estado: ESTADO });
  } else if (orden === 'instalar') {
    const cfg = leerJSON(CONFIG, {});
    const f = opcion(args, '--datos');
    if (f) { if (!fs.existsSync(f)) { console.error(`No existe ${f}`); process.exit(2); } cfg.datos = path.resolve(f); }
    if (!cfg.instalado) cfg.instalado = isoLocal(ahora);
    escribirJSON(CONFIG, cfg);
    const datos = rutaDatos();
    let n = null; try { n = filas().lista.length; } catch { /* sin plataforma */ }
    sal({ estado: ESTADO, datos, filas_activas: n, instalado: cfg.instalado, pulso: cfg.pulso || 'sin apuntar (se supone cada hora): fíjalo con «pulso»', falta: datos ? [] : ['No encuentro datos.js: pásalo con --datos <ruta>'] });
  } else if (orden === 'estado') {
    const { lista, rutina_activa } = filas();
    const reg = leerReg(), pulso = leerPulso();
    console.log(`Rutina ${rutina_activa ? 'en marcha' : 'EN PAUSA'} · próximo pulso: ${isoLocal(proximoPulso(ahora, pulso)).slice(0, 16).replace('T', ' ')}${pulso.supuesto ? ' (pulso sin apuntar: se supone cada hora)' : ''}`);
    for (const c of lista) {
      const r = recetaDe(c);
      const ult = Object.keys(reg).filter(k => k.startsWith(c.id + '|')).map(k => reg[k]).sort((a, b) => (a.fecha < b.fecha ? 1 : -1))[0];
      const como = c.cubierta_por ? `la cubre «${c.cubierta_por}»` : r.estado !== 'lista' ? (r.lectura.clase !== 'condicion' ? 'NO ES UNA CONDICIÓN' : r.estado === 'cambiada' ? 'la frase cambió: falta releerla' : r.lectura.entendido && r.fuente === 'calendario' ? 'leída por el código, sin receta guardada' : 'falta su receta') : r.orden ? 'la mira el código' : 'la mira Claude';
      console.log(`- «${c.condicion}» [${c.modo}] · ${como}${ult ? ` · última vez: ${ult.fecha.slice(0, 10)} (${ult.que})` : ' · aún no ha saltado'}`);
      console.log(`    ${r.estado === 'lista' ? leer(c.condicion).en_claro : r.lectura.en_claro}`);
    }
  } else {
    console.error('Uso: tabla | leer "<frase>" | receta <id> [--guardar <f> | --probada] | cumple <id> [--elementos <f>] | pasada [--marcar] | visto <clave> | apuntar <clave> <qué> | pulso […] | instalar [--datos <ruta>] | estado');
    process.exit(2);
  }
}

// Solo corre si es el guion ejecutado: importarlo (las pruebas) no hace nada.
const ejecutado = (() => { try { return fs.realpathSync(process.argv[1] || '') === fs.realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } })();
if (ejecutado) {
  try { principal(process.argv.slice(2)); } catch (e) { console.error('No se pudo: ' + (e.message || e)); process.exit(1); }
}
