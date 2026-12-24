#!/usr/bin/env node
// medir.mjs · Banco de horas de 6 Grados (versión 4) · port a Node de medir.py, mismo JSON de salida.
//
// Mide, en este ordenador y sin enviar nada a ningún sitio, cuánto tiempo has trabajado con Claude Code
// a partir de los registros que Claude guarda en tu equipo (~/.claude/projects/**/*.jsonl).
// SOLO LEE (y lanza `git log` en las carpetas de trabajo para saber cuándo nacieron). No abre conexiones.
// Escribe un único JSON con cifras, títulos de sesión y carpetas: nunca el texto de tus conversaciones.
//
// Requisitos: Node >= 18, un solo fichero, sin dependencias (solo módulos `node:`).
//
// Uso:
//   node medir.mjs [--dias 35 | --desde AAAA-MM-DD | --desde AAAA-MM-DDTHH:MM] [--salida banco-medida.json] [--hueco 5]
//                  [--excluir-ruta TROZO]... [--excluir-palabra REGEX]... [--detalle FICHERO] [--raiz CARPETA]
//
// Qué mide (todo por día y hora LOCAL de este ordenador):
//   · reloj      minutos en que alguna sesión tuya está en marcha (huecos entre eventos < hueco).
//   · presencia  la parte del reloj que cae a menos de <hueco> minutos de un mensaje TUYO. Es «tu tiempo con Claude».
//                Si Claude sigue trabajando solo más allá, ese rato no cuenta como tuyo.
//   · escribir   el rato que acaba en un mensaje tuyo (el extremo bajo de la banda).
//   · reparto    cuando hay varias sesiones a la vez, cada minuto de presencia se reparte a partes iguales
//                entre ellas: lo de todas las sesiones de un día suma exactamente la presencia de ese día.
// Una sesión es «tuya» si tiene al menos un mensaje escrito por ti; el resto son automáticas (rutinas, agentes).
// Por cada sesión tuya, `carpeta_nace` = fecha en que nació su carpeta de trabajo, la de DONDE SE ABRIÓ el chat (primer
// commit de git; si no es un repo, fecha de creación de la carpeta; null si no existe o el sistema no la da). Solo
// ejecuta `git log` para eso. Quien abre siempre el chat desde la misma carpeta no puede fechar así lo que construyó,
// por eso:
//   · `escritos_nacen` (en la medida) = por cada carpeta de `escritos` (la misma clave de texto), la fecha en que nació
//     ESA carpeta: la del primer commit del repo que la contiene o, si no es un repo, la de creación de la carpeta;
//     null si ya no existe o no se sabe. Si dos rutas reales caen en la misma clave recortada, la fecha más antigua.
//     Sirve para saber si una app o un resultado es nuevo de esta semana. Es solo una fecha por carpeta: ningún texto.
//   · `ficheros` (solo en el fichero --detalle, que es LOCAL y no se envía) = los hasta 15 ficheros que más escribió
//     la sesión, `[[ruta, veces], ...]` de más a menos (a igualdad, por orden alfabético), con la ruta completa (solo
//     `~` en vez de tu carpeta de usuario) para poder abrirlos y contar lo que hay dentro (diapositivas, páginas...).
//     No entran ficheros de rutas o palabras excluidas. En el detalle, cada sesión es `{"mensajes": [[hora, arranque]...],
//     "ficheros": [[ruta, veces]...]}`.
//   · `por_dia` (versión 4, en cada sesión de la medida) = `{"AAAA-MM-DD": {...}}`: lo de ESA sesión en ESE día local, solo
//     cifras (nunca texto). Solo salen los días en que la sesión hizo algo (todo a cero no sale). Campos, en este orden:
//       presencia_min      lo mismo que `dias` de la sesión, con el reparto entre chats a la vez (sin el corte de 6 s de `dias`).
//       reloj_min          minutos en que la sesión estuvo en marcha ese día, con el MISMO reparto (cada minuto en marcha se reparte a
//                          partes iguales entre los chats que están en marcha a la vez): sumados todos los chats dan el `reloj_min` del día.
//                          No es el `reloj_min` de la sesión entera (ese es el propio, sin repartir).
//       escribir_min       el rato de la sesión que acaba en un mensaje tuyo, con el mismo reparto: sumados dan el `escribir_min` del día.
//       reloj_propio_min   minutos en que ESTA sesión estuvo en marcha ese día, SIN repartir (dos chats a la vez suman más que el día).
//       presencia_propia_min  la presencia de ESTA sesión ese día (sus minutos a menos de <hueco> de un mensaje tuyo), SIN repartir.
//       claude_solo_min    max(0, reloj_propio_min − presencia_propia_min) calculado sobre los segundos: Claude trabajando en ESTA
//                          sesión sin ti delante. Es de la sesión sola: con chats a la vez, sumados dan más que reloj − presencia del día.
//       mensajes           mensajes escritos por ti (los mismos que `mensajes` del día).
//       caracteres         suma de caracteres (puntos de código) de lo que escribiste, sin espacios en los extremos de cada mensaje.
//       palabras           suma de palabras (`str.split()`, partido por espacios) de lo mismo.
//                          Solo cuenta TU texto: no resultados de herramientas, ni mensajes de sistema o «meta», ni comandos con
//                          <command-name>, ni lo que pegan los ganchos (<system-reminder>…</system-reminder>, <user-prompt-submit-hook>…).
//       primera_hora       «HH:MM» local de tu primer mensaje ese día (null si ese día no escribiste).
//       ultima_hora        «HH:MM» local de tu último mensaje ese día (null si no escribiste).
//       horas              {"HH": presencia_min} de esa sesión ese día, solo las horas con algo (la suma puede diferir 0,1 de presencia_min por redondeos).
//       herramientas       usos de herramientas de Claude ese día.
//       agentes            lanzamientos de subagentes (Agent o Task) ese día.
//       commits            órdenes `git commit` ese día.
//       despliegues        despliegues (vercel --prod, desplegar.sh, publicar-6g.sh) ese día.
//       ficheros_escritos  número de ficheros DISTINTOS escritos (Write, Edit, MultiEdit, NotebookEdit) ese día.
//                          Estos cinco últimos se cuentan en el día de la respuesta de Claude que los hizo.
//
// Notas de fidelidad con medir.py (las diferencias de comportamiento Python/JS que se han resuelto):
//   · Las líneas se leen como bytes (latin1) para que los cortes `l[:240]`, `l[:4000]` y `len(l)` sean los de Python;
//     el JSON se decodifica como UTF-8 estricto (si no es UTF-8 válido cuenta como línea rota, igual que Python).
//   · `round()`/`%.1f` de Python redondean al par en los empates exactos; `toFixed` de JS no: se replica a mano.
//   · `sum()` de Python (>= 3.12) suma floats con compensación de Neumaier: se replica.
//   · `\b`, `\w`, `\d`, `\s` de las expresiones regulares de Python (Unicode) no son los de JS: las expresiones que
//     pasa la persona con --excluir-palabra se traducen a JS con los mismos límites de palabra (letras y números
//     Unicode y «_»); las de este fichero (claves, commit, despliegue) usan la misma traducción o clases explícitas.
//   · `str.split()`/`strip()` de Python usan su propia lista de espacios (incluye \x1c-\x1f y \x85, no ﻿).
//   · Los cortes `[:200]`, `[:140]`, `[:60]`, `[:220]`, `[:4000]` son por puntos de código, no por unidades UTF-16.
//   · El JSON se escribe con un serializador propio que imita a `json.dump` de Python: 5.0 (no 5), separadores,
//     orden de claves (Map, para que las claves tipo «12345678» no se reordenen) y escapes con ensure_ascii=False.
//   · Los ficheros se recorren en el orden en que los devuelve el sistema (como `os.walk`), no ordenados:
//     importa, porque la primera aparición de un uuid decide a qué sesión se asigna un evento repetido.
//   · La fecha/hora local replica `datetime.fromtimestamp` (redondeo a microsegundos al par).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const VERSION = 4;
const HOME = os.homedir();
const PLAT = process.platform;

// ── utilidades que imitan a Python ────────────────────────────────────────────────────────────────────────────
// Verdad de Python: None, False, 0, '', [] y {} son falsos.
function T(v) {
  if (v === null || v === undefined || v === false || v === 0 || v === '') return false;
  if (v instanceof PyFloat) return v.v !== 0;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'object') return Object.keys(v).length > 0;
  return true;
}
const esDict = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof PyFloat);
const tiene = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
// d.get(k): null si falta o no es un diccionario.
function get(o, k) {
  if (!esDict(o)) return null;
  const v = o[k];
  return v === undefined ? null : v;
}

function pyRepr(v) {
  if (typeof v === 'string') {
    const q = v.includes("'") && !v.includes('"') ? '"' : "'";
    return q + v.replace(/\\/g, '\\\\').split(q).join('\\' + q).replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t') + q;
  }
  return pyStr(v);
}
function pyStr(v) {
  if (typeof v === 'string') return v;
  if (v === null || v === undefined) return 'None';
  if (v === true) return 'True';
  if (v === false) return 'False';
  if (typeof v === 'number') return String(v);
  if (v instanceof PyFloat) return reprFloat(v.v);
  if (Array.isArray(v)) return '[' + v.map(pyRepr).join(', ') + ']';
  return '{' + Object.entries(v).map(([k, x]) => pyRepr(k) + ': ' + pyRepr(x)).join(', ') + '}';
}

// Python >= 3.12: sum() de floats con compensación de Neumaier (Kahan-Babuska).
function sumF(arr) {
  let f = 0;
  let c = 0;
  for (const x of arr) {
    const t = f + x;
    if (Math.abs(f) >= Math.abs(x)) c += (f - t) + x;
    else c += (x - t) + f;
    f = t;
  }
  if (c && Number.isFinite(c)) f += c;
  return f;
}

// round(x, nd) de Python: decimal más cercano al valor exacto; en un empate exacto (x = impar/2^(nd+1)) gana el par.
function pyRound(x, nd) {
  if (!Number.isFinite(x)) return x;
  const q = x * 2 ** (nd + 1);
  if (Number.isInteger(q) && Math.abs(q) % 2 === 1) {
    const escalado = x * 10 ** nd; // n + 0.5 exacto
    const lo = Math.floor(escalado);
    const n = lo % 2 === 0 ? lo : lo + 1;
    return n / 10 ** nd;
  }
  return Number(x.toFixed(nd));
}
// '%.{nd}f' de Python (también al par en los empates exactos).
function pyFixed(x, nd) {
  if (!Number.isFinite(x)) return String(x);
  const q = x * 2 ** (nd + 1);
  if (Number.isInteger(q) && Math.abs(q) % 2 === 1) {
    const escalado = x * 10 ** nd;
    const lo = Math.floor(escalado);
    const n = lo % 2 === 0 ? lo : lo + 1;
    return (n / 10 ** nd).toFixed(nd);
  }
  return x.toFixed(nd);
}
// Python: mn // 60 con mn float (división entera de floats).
function floorDivF(a, b) {
  const mod = a % b;
  let div = (a - mod) / b;
  if (mod && (b < 0) !== (mod < 0)) div -= 1;
  let fd;
  if (div) {
    fd = Math.floor(div);
    if (div - fd > 0.5) fd += 1;
  } else {
    fd = 0;
  }
  return fd;
}

// Corte por puntos de código (s[:n] de Python).
function cpSlice(s, n) {
  if (s.length <= n) return s;
  let i = 0;
  let k = 0;
  while (i < s.length && k < n) {
    const c = s.charCodeAt(i);
    i += c >= 0xd800 && c <= 0xdbff && i + 1 < s.length && (s.charCodeAt(i + 1) & 0xfc00) === 0xdc00 ? 2 : 1;
    k++;
  }
  return s.slice(0, i);
}
// Comparación de cadenas por puntos de código (Python), no por unidades UTF-16.
function cmpStr(a, b) {
  if (a === b) return 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    let x = a.charCodeAt(i);
    let y = b.charCodeAt(i);
    if (x !== y) {
      if (x >= 0xd800) x = x >= 0xe000 ? x - 0x800 : x + 0x2000;
      if (y >= 0xd800) y = y >= 0xe000 ? y - 0x800 : y + 0x2000;
      return x < y ? -1 : 1;
    }
  }
  return a.length < b.length ? -1 : a.length > b.length ? 1 : 0;
}

// Espacios de Python (str.isspace): tabulador a retorno, 0x1c a 0x20, 0x85, 0xa0, 0x1680, 0x2000 a 0x200a, 0x2028, 0x2029, 0x202f, 0x205f y 0x3000.
const WS = '\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000';
const RX_WS_RUN = new RegExp(`[${WS}]+`, 'gu');
const RX_WS_LEAD = new RegExp(`^[${WS}]+`, 'u');
const RX_NO_WS = new RegExp(`[^${WS}]`, 'u');

// Python: `' '.join(txt.split())`
const normalizarEspacios = (txt) => txt.replace(RX_WS_RUN, ' ').replace(/^ | $/g, '');
// Python: `txt.strip()` (con la misma lista de espacios), `len(txt)` (puntos de código) y `len(txt.split())`.
const RX_WS_CHAR = new RegExp(`^[${WS}]$`, 'u');
const RX_PALABRA = new RegExp(`[^${WS}]+`, 'gu');
function trimPy(s) {
  let i = 0;
  let j = s.length;
  while (i < j && RX_WS_CHAR.test(s[i])) i++;
  while (j > i && RX_WS_CHAR.test(s[j - 1])) j--;
  return s.slice(i, j);
}
function nCp(s) {
  let n = s.length;
  for (let i = 0; i + 1 < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && (s.charCodeAt(i + 1) & 0xfc00) === 0xdc00) {
      n--;
      i++;
    }
  }
  return n;
}
const nPalabras = (s) => (s.match(RX_PALABRA) || []).length;

// ── expresiones regulares de Python -> JS ─────────────────────────────────────────────────────────────────────
// \w de Python (str) = letras y números Unicode y «_»; \b se define con él.
const W_IN = '\\p{L}\\p{N}_';
const LIM = `(?:(?<=[${W_IN}])(?![${W_IN}])|(?<![${W_IN}])(?=[${W_IN}]))`;
const NOLIM = `(?:(?<=[${W_IN}])(?=[${W_IN}])|(?<![${W_IN}])(?![${W_IN}]))`;
const SINT = '^$\\.*+?()[]{}|/';

function traducirRegexPy(src) {
  const n = src.length;
  let out = '';
  let i = 0;
  let clase = false;
  let inicioClase = false;
  const falla = (m) => {
    throw new Error(`expresión regular no admitida (${m}): ${src}`);
  };
  const cp = () => {
    const s = String.fromCodePoint(src.codePointAt(i));
    i += s.length;
    return s;
  };
  const hex = (len) => {
    const h = src.slice(i + 1, i + 1 + len);
    if (h.length !== len || !/^[0-9a-fA-F]+$/.test(h)) falla('escape hexadecimal incompleto');
    i += 1 + len;
    return h;
  };
  const cod = (v) => (v <= 0xff ? '\\x' + v.toString(16).padStart(2, '0') : '\\u{' + v.toString(16) + '}');
  // Escape tras la barra: i apunta a la barra.
  const escape = () => {
    i++;
    if (i >= n) falla('barra al final');
    const c = src[i];
    if (c >= '0' && c <= '9') {
      if (clase) {
        if (c > '7') falla('escape inválido en clase');
        const m = /^[0-7]{1,3}/.exec(src.slice(i))[0];
        i += m.length;
        return cod(parseInt(m, 8));
      }
      if (c === '0') {
        const m = /^0[0-7]{0,2}/.exec(src.slice(i))[0];
        i += m.length;
        return cod(parseInt(m, 8));
      }
      const m3 = /^[0-7]{3}/.exec(src.slice(i));
      if (m3 && c <= '3') {
        i += 3;
        return cod(parseInt(m3[0], 8));
      }
      const m = /^\d{1,2}/.exec(src.slice(i))[0];
      i += m.length;
      return '(?:\\' + m + ')';
    }
    switch (c) {
      case 'd': i++; return '\\p{Nd}';
      case 'D': i++; return '\\P{Nd}';
      case 'w': i++; return clase ? W_IN : `[${W_IN}]`;
      case 'W': i++; if (clase) falla('\\W dentro de una clase'); return `[^${W_IN}]`;
      case 's': i++; return clase ? WS : `[${WS}]`;
      case 'S': i++; if (clase) falla('\\S dentro de una clase'); return `[^${WS}]`;
      case 'b': i++; return clase ? '\\x08' : LIM;
      case 'B': i++; if (clase) falla('\\B dentro de una clase'); return NOLIM;
      case 'A': i++; if (clase) falla('\\A dentro de una clase'); return '^';
      case 'Z': i++; if (clase) falla('\\Z dentro de una clase'); return '$';
      case 'n': case 'r': case 't': case 'f': case 'v': i++; return '\\' + c;
      case 'a': i++; return '\\x07';
      case 'x': return '\\x' + hex(2);
      case 'u': return '\\u' + hex(4);
      case 'U': return '\\u{' + parseInt(hex(8), 16).toString(16) + '}';
      default:
    }
    if (/[A-Za-z]/.test(c)) falla('escape inválido \\' + c);
    const ch = cp();
    return SINT.includes(ch) || (clase && ch === '-') ? '\\' + ch : ch;
  };

  while (i < n) {
    const c = src[i];
    if (clase) {
      if (c === ']' && !inicioClase) {
        out += ']';
        clase = false;
        i++;
        continue;
      }
      if (c === '\\') {
        out += escape();
      } else if (c === '[' || c === ']') {
        out += '\\' + c;
        i++;
      } else {
        out += cp();
      }
      inicioClase = false;
      continue;
    }
    switch (c) {
      case '\\':
        out += escape();
        break;
      case '[':
        clase = true;
        out += '[';
        i++;
        if (src[i] === '^') {
          out += '^';
          i++;
        }
        inicioClase = true;
        break;
      case '(':
        if (src[i + 1] === '?') {
          const r = src.slice(i + 2);
          if (r.startsWith(':')) { out += '(?:'; i += 3; }
          else if (r.startsWith('=') || r.startsWith('!')) { out += '(?' + r[0]; i += 3; }
          else if (r.startsWith('<=') || r.startsWith('<!')) { out += '(?' + r.slice(0, 2); i += 4; }
          else if (r.startsWith('P<')) { out += '(?<'; i += 4; }
          else if (r.startsWith('P=')) {
            const j = src.indexOf(')', i);
            if (j < 0) falla('grupo sin cerrar');
            out += '\\k<' + src.slice(i + 4, j) + '>';
            i = j + 1;
          } else if (r.startsWith('#')) {
            const j = src.indexOf(')', i);
            if (j < 0) falla('comentario sin cerrar');
            i = j + 1;
          } else falla('construcción (?...)');
        } else {
          out += '(';
          i++;
        }
        break;
      case '.': out += '[^\\n]'; i++; break;
      case '$': out += '(?=\\n?$)'; i++; break;
      case '{': {
        const m = /^\{(\d*)(?:(,)(\d*))?\}/.exec(src.slice(i));
        if (m && src[i + 1] !== '}') {
          const lo = m[1];
          const coma = m[2];
          const hi = m[3];
          if (!coma) out += '{' + lo + '}';
          else out += '{' + (lo || '0') + ',' + (hi || '') + '}';
          i += m[0].length;
        } else {
          out += '\\{';
          i++;
        }
        break;
      }
      case '}': out += '\\}'; i++; break;
      case ']': out += '\\]'; i++; break;
      default:
        out += cp();
    }
  }
  if (clase) falla('clase sin cerrar');
  return out;
}

// «ci»: la palabra sin distinguir mayúsculas como (?i:...) de Python, con sus equivalencias (ſ=s, K=k, ı/İ=i).
const CI_EXTRA = { s: 'ſ', i: 'ıİ', k: 'K' };
const ci = (w) =>
  [...w].map((ch) => {
    const lo = ch.toLowerCase();
    return `[${lo}${ch.toUpperCase()}${CI_EXTRA[lo] || ''}]`;
  }).join('');

const SISTEMA = ['<command-name>', '<command-message>', '[Request interrupted', '<bash-input', '<bash-stdout',
  '<local-command', '<task-notification', '<system-reminder', 'Caveat:', '<user-prompt-submit-hook',
  '<side-sessions-event', '<ci-monitor-event'];
const ESCRIBEN = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);
const RX_COMMIT = new RegExp(traducirRegexPy('\\bgit\\b[^|;&\\n]*\\bcommit\\b'), 'u');
const RX_DEPLOY = new RegExp(traducirRegexPy('\\bvercel\\b[^|;&\\n]*(--prod|\\bdeploy\\b)|desplegar\\.sh|publicar-6g\\.sh'), 'u');
const INTERACTIVAS = ['cli', 'claude-vscode', 'claude-jetbrains'];
// Claves y contraseñas pegadas en un chat: nunca salen, ni siquiera al detalle local.
const RX_CLAVE = new RegExp(
  '(?<![A-Za-z0-9])(?:gsk_|sk-|sk_|pk_|rk_|ghp_|gho_|ghs_|github_pat_|xox[abp]-|AKIA|AIza|ya29\\.|eyJ|sbp_|vercel_|6gh_)[A-Za-z0-9_\\-\\.=]{8,}' +
  '|(?<![A-Za-z0-9/])(?=[A-Za-z0-9_\\-+/=]*\\p{Nd})(?=[A-Za-z0-9_\\-+/=]*[a-z])(?=[A-Za-z0-9_\\-+/=]*[A-Z])[A-Za-z0-9_\\-+=]{28,}' +
  `|(?:${ci('contrase')}[ñÑnN]${ci('a')}|${ci('password')})[${WS}]*(?:(?:a|es|=|:)[${WS}]*)?["«“'][^"»”']{3,}["»”']` +
  `|(?:${ci('contrase')}[ñÑnN]${ci('a')}|${ci('password')}|${ci('clave')}|${ci('token')}|${ci('secret')}|${ci('api')}[ _-]?${ci('key')})` +
  `[${WS}]*(?:es|=|:)[${WS}]*[^${WS}]+` +
  `|(?<![^${WS}])(?=[^${WS}]*[A-Za-z])(?=[^${WS}]*\\p{Nd})(?=[^${WS}]*[@#$%&*^+])[^${WS}/]{8,}(?![^${WS}])`,
  'gu');

function frase(txt) {
  return cpSlice(cpSlice(normalizarEspacios(txt), 200).replace(RX_CLAVE, '[clave oculta]'), 140);
}

function textoDe(c) {
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) {
    const partes = [];
    for (const b of c) {
      if (esDict(b) && b.type === 'text') {
        const x = b.text === undefined ? '' : b.text;
        partes.push(typeof x === 'string' ? x : pyStr(x));
      }
    }
    return partes.join(' ');
  }
  return '';
}

// Lo que escribió la persona en un mensaje (para contar caracteres y palabras, nunca para guardarlo): como textoDe, pero sin los
// bloques de texto de sistema (los que pega un gancho) ni los <system-reminder>…</system-reminder> pegados dentro del texto.
const RX_HOOK = /<(system-reminder|user-prompt-submit-hook)>[\s\S]*?<\/\1>/g;
function textoPersona(c) {
  let s = '';
  if (typeof c === 'string') {
    s = c;
  } else if (Array.isArray(c)) {
    const partes = [];
    for (const b of c) {
      if (esDict(b) && b.type === 'text') {
        const x0 = b.text === undefined ? '' : b.text;
        const x = typeof x0 === 'string' ? x0 : pyStr(x0);
        const ini = x.replace(RX_WS_LEAD, '');
        if (!SISTEMA.some((p) => ini.startsWith(p))) partes.push(x);
      }
    }
    s = partes.join(' ');
  }
  return trimPy(s.replace(RX_HOOK, ''));
}

const claseOrigen = (o) => (esDict(o) ? get(o, 'kind') : o === undefined ? null : o);

// ── rutas ─────────────────────────────────────────────────────────────────────────────────────────────────────
// os.path.dirname de Python (posix: solo «/»; Windows: «/» y «\», con unidad).
function pyDirname(p) {
  if (PLAT === 'win32') {
    const m = /^([a-zA-Z]:)?([\\/]*)/.exec(p);
    const unidad = m[1] || '';
    const raiz = m[2] || '';
    const resto = p.slice(unidad.length + raiz.length);
    let i = resto.length;
    while (i && resto[i - 1] !== '/' && resto[i - 1] !== '\\') i--;
    return unidad + raiz + resto.slice(0, i).replace(/[\\/]+$/, '');
  }
  const i = p.lastIndexOf('/') + 1;
  let head = p.slice(0, i);
  if (head && head !== '/'.repeat(head.length)) head = head.replace(/\/+$/, '');
  return head;
}

function corta(ruta, niveles = 4) {
  let r = (ruta || '').replace(/\\/g, '/');
  const h = HOME.replace(/\\/g, '/');
  if (r.startsWith(h)) r = '~' + r.slice(h.length);
  r = r.split('/.claude/worktrees/')[0];
  return r.split('/').slice(0, niveles + 1).join('/');
}

// ── tiempo local (como datetime.fromtimestamp / .date() / .timestamp()) ───────────────────────────────────────
const pad = (n, w = 2) => String(n).padStart(w, '0');
const isoFecha = (Y, M, D) => `${pad(Y, 4)}-${pad(M)}-${pad(D)}`;

// redondeo al par (como _PyTime_Round HALF_EVEN)
function redondeaPar(x) {
  const f = Math.floor(x);
  const d = x - f;
  if (d < 0.5) return f;
  if (d > 0.5) return f + 1;
  return f % 2 === 0 ? f : f + 1;
}
// datetime.fromtimestamp(t): campos locales con los microsegundos redondeados al par.
function fts(t) {
  const ip = Math.trunc(t);
  let secs = ip;
  let us = redondeaPar((t - ip) * 1e6);
  if (us >= 1e6) {
    secs += 1;
    us -= 1e6;
  } else if (us < 0) {
    secs -= 1;
    us += 1e6;
  }
  const d = new Date(secs * 1000);
  return { Y: d.getFullYear(), M: d.getMonth() + 1, D: d.getDate(), h: d.getHours(), m: d.getMinutes(), s: d.getSeconds(), us };
}
function diaDe(t) {
  const x = fts(t);
  return isoFecha(x.Y, x.M, x.D);
}
function isoMinutos(t) {
  const x = fts(t);
  return `${isoFecha(x.Y, x.M, x.D)}T${pad(x.h)}:${pad(x.m)}`;
}
function medianocheSiguiente(t) {
  const x = fts(t);
  return new Date(x.Y, x.M - 1, x.D + 1, 0, 0, 0, 0).getTime() / 1000;
}
function horaSiguiente(t) {
  const x = fts(t);
  return t - (x.m * 60 + x.s + x.us / 1e6) + 3600;
}
// [a,b] partido por medianoches locales -> [fecha, a, b]
function trocearDias(a, b) {
  const out = [];
  while (a < b) {
    let e = Math.min(b, medianocheSiguiente(a));
    if (e <= a) e = b;
    out.push([diaDe(a), a, e]);
    a = e;
  }
  return out;
}
function addDias(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return isoFecha(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}
function fechaValida(y, m, d) {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return y >= 1 && m >= 1 && m <= 12 && d >= 1 && dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
// date.fromisoformat (AAAA-MM-DD o AAAAMMDD)
function parseFechaIso(s) {
  const m = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(s);
  if (!m || !fechaValida(+m[1], +m[2], +m[3])) throw new Error(`Invalid isoformat string: '${s}'`);
  return isoFecha(+m[1], +m[2], +m[3]);
}
function medianoche(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0).getTime() / 1000;
}
function hoyIso() {
  const n = new Date();
  return isoFecha(n.getFullYear(), n.getMonth() + 1, n.getDate());
}

// datetime.fromisoformat(ts.replace('Z', '+00:00')).timestamp(); null si Python daría ValueError.
const RX_TS = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2})(?::(\d{2})(?::(\d{2})(?:[.,](\d+))?)?)?)?(?:([+-])(\d{2})(?::?(\d{2})(?::?(\d{2})(?:[.,]\d+)?)?)?)?$/;
function parseTs(ts) {
  if (typeof ts !== 'string') return null;
  const m = RX_TS.exec(ts.replaceAll('Z', '+00:00'));
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3], h = +(m[4] || 0), mi = +(m[5] || 0), s = +(m[6] || 0);
  if (!fechaValida(y, mo, d) || h > 23 || mi > 59 || s > 59) return null;
  const us = m[7] ? +cpSlice(m[7], 6).padEnd(6, '0') : 0;
  if (m[8]) {
    const oh = +m[9], om = +(m[10] || 0), os_ = +(m[11] || 0);
    if (oh > 23 || om > 59 || os_ > 59) return null;
    const off = (m[8] === '-' ? -1 : 1) * (oh * 3600 + om * 60 + os_);
    const epoch = Date.UTC(y, mo - 1, d, h, mi, s) / 1000 - off;
    return (epoch * 1e6 + us) / 1e6;
  }
  const sec = new Date(y, mo - 1, d, h, mi, s).getTime() / 1000;
  return sec + us / 1e6;
}

// time.tzname[0]: abreviatura de la hora estándar de este ordenador (CET, no CEST).
function zonaCorta() {
  const y = new Date().getFullYear();
  const ene = new Date(y, 0, 1);
  const jul = new Date(y, 6, 1);
  const est = ene.getTimezoneOffset() >= jul.getTimezoneOffset() ? ene : jul;
  let ultimo = 'UTC';
  for (const loc of ['en-US', 'en-GB']) {
    try {
      const p = new Intl.DateTimeFormat(loc, { timeZoneName: 'short' }).formatToParts(est).find((x) => x.type === 'timeZoneName');
      if (!p) continue;
      ultimo = p.value;
      if (!/^GMT[+-]/.test(ultimo)) return ultimo;
    } catch {
      /* siguiente */
    }
  }
  const m = /^GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(ultimo);
  return m ? m[1] + pad(m[2]) + (m[3] || '') : ultimo;
}

// ── intervalos ────────────────────────────────────────────────────────────────────────────────────────────────
const cmpIv = (x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : 0);
const cmpEv = (x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : 0);

function fundir(iv) {
  const orden = iv.slice().sort(cmpIv);
  const out = [];
  for (const [a, b] of orden) {
    const u = out[out.length - 1];
    if (u && a <= u[1]) {
      if (b > u[1]) u[1] = b;
    } else {
      out.push([a, b]);
    }
  }
  return out;
}
function cruzar(A, B) {
  const out = [];
  let i = 0;
  let j = 0;
  while (i < A.length && j < B.length) {
    const a = Math.max(A[i][0], B[j][0]);
    const b = Math.min(A[i][1], B[j][1]);
    if (a < b) out.push([a, b]);
    if (A[i][1] < B[j][1]) i++;
    else j++;
  }
  return out;
}
const largo = (iv) => sumF(iv.map(([a, b]) => b - a));

// ── JSON como lo escribe Python ───────────────────────────────────────────────────────────────────────────────
class PyFloat {
  constructor(v) {
    this.v = v;
  }
}
const F = (v) => new PyFloat(v);
// repr(float) de Python
function reprFloat(x) {
  if (Number.isNaN(x)) return 'NaN';
  if (!Number.isFinite(x)) return x > 0 ? 'Infinity' : '-Infinity';
  if (Object.is(x, -0)) return '-0.0';
  const [mant, exp] = x.toExponential().split('e');
  const E = parseInt(exp, 10);
  const digitos = mant.replace('.', '').replace('-', '');
  const signo = x < 0 ? '-' : '';
  if (E >= -4 && E < 16) {
    if (E >= 0) {
      const ent = digitos.slice(0, E + 1).padEnd(E + 1, '0');
      return signo + ent + '.' + (digitos.slice(E + 1) || '0');
    }
    return signo + '0.' + '0'.repeat(-E - 1) + digitos;
  }
  return signo + digitos[0] + (digitos.length > 1 ? '.' + digitos.slice(1) : '') + 'e' + (E < 0 ? '-' : '+') + String(Math.abs(E)).padStart(2, '0');
}
// json.dumps(o, ensure_ascii=False, indent=indent): con indent separadores (',', ': '); sin él (', ', ': ').
function dumpsPy(o, indent = null, nivel = 0) {
  if (o === null || o === undefined) return 'null';
  if (o === true) return 'true';
  if (o === false) return 'false';
  if (o instanceof PyFloat) return reprFloat(o.v);
  if (typeof o === 'number') return Number.isInteger(o) ? String(o) : reprFloat(o);
  if (typeof o === 'string') return JSON.stringify(o);
  const esLista = Array.isArray(o);
  const items = esLista ? o : o instanceof Map ? [...o.entries()] : Object.entries(o);
  if (items.length === 0) return esLista ? '[]' : '{}';
  let nl = '';
  let sep = indent === null ? ', ' : ',';
  let cierre = '';
  if (indent !== null) {
    nl = '\n' + ' '.repeat(indent * (nivel + 1));
    sep += nl;
    cierre = '\n' + ' '.repeat(indent * nivel);
  }
  const partes = items.map((it) => (esLista ? dumpsPy(it, indent, nivel + 1) : JSON.stringify(String(it[0])) + ': ' + dumpsPy(it[1], indent, nivel + 1)));
  return (esLista ? '[' : '{') + nl + partes.join(sep) + cierre + (esLista ? ']' : '}');
}

// ── recorrido de carpetas (como os.walk / glob: en el orden del sistema, sin ordenar) ─────────────────────────
function listaCruda(dir) {
  let d;
  try {
    d = fs.opendirSync(dir);
  } catch {
    return null;
  }
  const out = [];
  try {
    let e;
    while ((e = d.readSync()) !== null) {
      let esDir = false;
      try {
        esDir = e.isDirectory() || (e.isSymbolicLink() && fs.statSync(path.join(dir, e.name)).isDirectory());
      } catch {
        esDir = false;
      }
      out.push([e.name, esDir]);
    }
  } catch {
    return null;
  } finally {
    try {
      d.closeSync();
    } catch {
      /* nada */
    }
  }
  return out;
}
function esEnlace(p) {
  try {
    return fs.lstatSync(p).isSymbolicLink();
  } catch {
    return false;
  }
}
function esCarpeta(p) {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}
function caminar(top, t0, ficheros) {
  const lista = listaCruda(top);
  if (!lista) return;
  for (const [f, esDir] of lista) {
    if (esDir || !f.endsWith('.jsonl') || f === 'journal.jsonl' || f.includes('.superseded-')) continue;
    const p = path.join(top, f);
    let st;
    try {
      st = fs.statSync(p);
    } catch {
      continue;
    }
    if (st.mtimeMs / 1000 >= t0) ficheros.push([p, st.size]);
  }
  for (const [d, esDir] of lista) {
    if (!esDir) continue;
    const np = path.join(top, d);
    if (!esEnlace(np)) caminar(np, t0, ficheros);
  }
}

// ── lectura de los registros ──────────────────────────────────────────────────────────────────────────────────
// Ruta completa para poder abrirla: solo cambia la carpeta de usuario por `~` (sin recortar niveles).
function conTilde(ruta) {
  const r = pyStr(ruta);
  const rn = r.replace(/\\/g, '/');
  const hn = HOME.replace(/\\/g, '/');
  if (rn === hn || rn.startsWith(hn + '/')) return '~' + rn.slice(hn.length);
  return r;
}

function sesNueva() {
  return {
    ev: [], hum: [], ent: null, cwd: null, titulo: null, privada: false, msgs: new Map(), resp: new Set(), tools: 0,
    frases: [], arranques: [], skills: new Map(), agentes: 0, escritos: new Map(), escritosReales: new Map(), ficheros: new Map(), commits: 0, despliegues: 0, sinOrigen: [], conOrigen: false,
    resumen: null, programada: false, pd: new Map(),
  };
}
const inc = (m, k, n = 1) => m.set(k, (m.get(k) || 0) + n);
// Lo de cada día de una sesión (para `por_dia`): usos de herramientas y lo que escribió la persona.
// Líneas que escribe una orden de Write/Edit (solo la cuenta): Write, las del fichero; Edit, las que quedan distintas de las que había.
function lineasDe(inp) {
  const n = (x) => (typeof x === 'string' && x ? x.split('\n').filter((l) => RX_NO_WS.test(l)) : []);
  const una = (e) => {
    if (typeof get(e, 'content') === 'string') return n(e.content).length;
    const viejas = new Set(n(get(e, 'old_string')));
    return n(get(e, 'new_string') ?? get(e, 'new_source')).filter((l) => !viejas.has(l)).length;
  };
  const ed = get(inp, 'edits');
  return Array.isArray(ed) ? ed.reduce((m, e) => m + (esDict(e) ? una(e) : 0), 0) : una(inp);
}
// Lo que salió un día de una sesión, para el detalle LOCAL: ficheros [ruta, veces, líneas], skills y cuentas. Nunca texto.
function obraDia(r) {
  return new Map([['lineas', r.lineas], ['commits', r.commits], ['despliegues', r.desp], ['agentes', r.agentes], ['skills', [...r.skills.entries()].sort((x, y) => y[1] - x[1]).slice(0, 8)],
    ['ficheros', [...r.obra.entries()].sort((x, y) => y[1][1] - x[1][1] || cmpStr(x[0], y[0])).slice(0, 40).map(([f, [v, l]]) => [f, v, l])]]);
}
// ¿El título es un trozo literal de lo que se escribió en el chat? (los primeros mensajes, enteros). Solo sale el sí o el no; si no hay mensaje que mirar, sí (el título no saldrá).
const llanoTit = (x) => normalizarEspacios(pyStr(x)).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const tituloLiteral = (s) => { const t = T(s.titulo) ? llanoTit(s.titulo) : ''; return !s.arranques.length || (t.split(' ').length >= 3 && s.arranques.some((a) => a.includes(t))); };
function regDia(s, dia) {
  let r = s.pd.get(dia);
  if (!r) {
    r = { tools: 0, agentes: 0, commits: 0, desp: 0, ficheros: new Set(), lineas: 0, obra: new Map(), skills: new Map(), car: 0, pal: 0, primera: null, ultima: null };
    s.pd.set(dia, r);
  }
  return r;
}
// Un mensaje escrito por la persona: lo cuenta en `msgs` y en su día.
function anotaMensaje(s, dia, t, car, pal) {
  inc(s.msgs, dia);
  const r = regDia(s, dia);
  r.car += car;
  r.pal += pal;
  if (r.primera === null || t < r.primera) r.primera = t;
  if (r.ultima === null || t > r.ultima) r.ultima = t;
}
const TIPOS = new Set(['user', 'assistant', 'system', 'attachment']);
const DEC = new TextDecoder('utf-8', { fatal: true });
// json.loads(bytes): UTF-8 estricto; lanza si no es JSON o no es UTF-8 válido (ValueError en Python).
const parseLinea = (l) => JSON.parse(DEC.decode(Buffer.from(l, 'latin1')));

async function leer(raiz, t0, rutasFuera, rxFuera) {
  const S = new Map();
  const vistos = new Set();
  let nFich = 0;
  let nLin = 0;
  let rotas = 0;
  let bytes = 0;
  const base = path.join(raiz, 'projects');
  const ficheros = [];
  caminar(base, t0, ficheros);

  const priv = (txt) => {
    if (!txt) return false;
    const low = txt.toLowerCase().replace(/\\/g, '/');
    if (rutasFuera.some((x) => low.includes(x))) return true;
    return !!(rxFuera && rxFuera.test(txt));
  };

  const linea = (l, s, sub) => {
    if (l.startsWith('{"type":"')) {
      const cab = l.slice(9, 30);
      if (cab.startsWith('custom-title"') || cab.startsWith('ai-title"')) {
        let d;
        try {
          d = parseLinea(l);
        } catch {
          return;
        }
        const a = get(d, 'customTitle');
        const b = get(d, 'aiTitle');
        const t_ = T(a) ? a : T(b) ? b : get(d, 'title');
        if (T(t_) && (cab.startsWith('custom') || !T(s.titulo))) s.titulo = pyStr(t_);
        return;
      }
      if (!(cab.startsWith('user"') || cab.startsWith('assistant"') || cab.startsWith('system"'))) return;
    } else if (!l.startsWith('{"parentUuid"')) {
      // en Python len(l) incluye el salto de línea
      if (l.length + 1 > 200000 || !l.startsWith('{')) return;
    }
    if (l.slice(0, 240).includes('"attachment":') && !l.slice(0, 4000).includes('queued_command')) return;
    let d;
    try {
      d = parseLinea(l);
    } catch {
      rotas++;
      return;
    }
    nLin++;
    const typ = get(d, 'type');
    const ts = get(d, 'timestamp');
    if (!T(ts) || !TIPOS.has(typ)) return;
    const t = parseTs(ts);
    if (t === null) return;
    // Para saber si el título copia un mensaje se miran siempre los primeros, aunque sean de antes del periodo o estén repetidos en otro registro.
    if (typ === 'user' && s.arranques.length < 6 && !sub && !T(get(d, 'isMeta'))) {
      const c0 = get(T(get(d, 'message')) ? d.message : {}, 'content');
      if (!(Array.isArray(c0) && c0.length > 0 && esDict(c0[0]) && c0[0].type === 'tool_result')) {
        const x0 = textoDe(c0);
        if (RX_NO_WS.test(x0)) s.arranques.push(llanoTit(cpSlice(x0, 60000)));
      }
    }
    if (t < t0) return;
    const u = get(d, 'uuid');
    if (T(u)) {
      if (vistos.has(u)) return;
      vistos.add(u);
    }
    s.ent = T(s.ent) ? s.ent : get(d, 'entrypoint');
    if (!T(s.cwd) && T(get(d, 'cwd'))) {
      s.cwd = d.cwd;
      if (priv(s.cwd)) s.privada = true;
    }
    let humano = false;
    let dia = null; // diaDe(t), solo cuando hace falta
    let car = 0; // lo escrito por la persona en este mensaje (solo cifras)
    let pal = 0;
    if (typ === 'user') {
      const m0 = get(d, 'message');
      const m = T(m0) ? m0 : {};
      const c = get(m, 'content');
      const esRes = Array.isArray(c) && c.length > 0 && esDict(c[0]) && c[0].type === 'tool_result';
      if (!(esRes || sub || T(get(d, 'isSidechain')) || T(get(d, 'isMeta')) || T(get(d, 'isCompactSummary')))) {
        const txt = textoDe(c);
        const sinEspIni = txt.replace(RX_WS_LEAD, '');
        if (!SISTEMA.some((x) => sinEspIni.startsWith(x)) && RX_NO_WS.test(txt)) {
          const org = claseOrigen(get(d, 'origin'));
          if (tiene(d, 'origin')) s.conOrigen = true;
          if (org === 'human' || org === null) {
            const tp = textoPersona(c);
            car = nCp(tp);
            pal = nPalabras(tp);
          }
          if (org === 'human') {
            humano = true;
          } else if (org === null) {
            dia = diaDe(t);
            s.sinOrigen.push([t, dia, car, pal]);
          }
          if ((humano || org === null) && priv(txt)) s.privada = true;
          if (humano || org === null) s.frases.push([t, frase(txt)]);
        }
      }
    } else if (typ === 'assistant') {
      const m0 = get(d, 'message');
      const m = T(m0) ? m0 : {};
      const modelo = get(m, 'model');
      if (T(modelo) && modelo !== '<synthetic>') {
        const id = get(m, 'id');
        s.resp.add(T(id) ? id : u);
      }
      const cont = get(m, 'content');
      let rd = null; // lo de este día en la sesión, solo si hay herramientas
      for (const b of Array.isArray(cont) ? cont : []) {
        if (esDict(b) && b.type === 'tool_use') {
          const nm0 = get(b, 'name');
          const nm = T(nm0) ? nm0 : '?';
          const inp0 = get(b, 'input');
          const inp = T(inp0) && esDict(inp0) ? inp0 : {};
          s.tools++;
          if (rd === null) rd = regDia(s, diaDe(t));
          rd.tools++;
          const f1 = get(inp, 'file_path');
          const f2 = get(inp, 'path');
          const f3 = get(inp, 'notebook_path');
          const fp = T(f1) ? f1 : T(f2) ? f2 : T(f3) ? f3 : '';
          if (nm === 'Skill') {
            inc(s.skills, pyStr(get(inp, 'skill')));
            inc(rd.skills, pyStr(get(inp, 'skill')));
          } else if (nm === 'Agent' || nm === 'Task') {
            s.agentes++;
            rd.agentes++;
          } else if (ESCRIBEN.has(nm) && T(fp)) {
            rd.ficheros.add(pyStr(fp));
            const dReal = pyDirname(pyStr(fp));
            const kCorta = corta(dReal, 5);
            inc(s.escritos, kCorta);
            if (!s.escritosReales.has(kCorta)) s.escritosReales.set(kCorta, new Set());
            s.escritosReales.get(kCorta).add(dReal);
            if (!priv(pyStr(fp))) {
              inc(s.ficheros, conTilde(fp));
              const nl = lineasDe(inp);
              const o = rd.obra.get(conTilde(fp)) || [0, 0];
              rd.obra.set(conTilde(fp), [o[0] + 1, o[1] + nl]);
              rd.lineas += nl;
            }
          } else if (nm === 'Bash') {
            const c0 = get(inp, 'command');
            const cm = pyStr(T(c0) ? c0 : '');
            if (RX_COMMIT.test(cm)) {
              s.commits++;
              rd.commits++;
            }
            if (RX_DEPLOY.test(cm)) {
              s.despliegues++;
              rd.desp++;
            }
            const cml = cm.toLowerCase();
            if (rutasFuera.some((x) => cml.includes(x))) s.privada = true;
          }
          if (T(fp)) {
            const fl = pyStr(fp).toLowerCase().replace(/\\/g, '/');
            if (rutasFuera.some((x) => fl.includes(x))) s.privada = true;
          }
        }
      }
    } else if (typ === 'attachment') {
      const a0 = get(d, 'attachment');
      const a = T(a0) && esDict(a0) ? a0 : {};
      if (!sub && get(a, 'commandMode') === 'prompt' && claseOrigen(get(a, 'origin')) === 'human') {
        humano = true;
        s.conOrigen = true;
        if (priv(cpSlice(dumpsPy(a), 4000))) s.privada = true;
        s.frases.push([t, frase(textoDe(get(a, 'prompt')))]);
        const tp = textoPersona(get(a, 'prompt'));
        car = nCp(tp);
        pal = nPalabras(tp);
      } else {
        return;
      }
    }
    if (humano) {
      if (dia === null) dia = diaDe(t);
      s.hum.push(t);
      anotaMensaje(s, dia, t, car, pal);
    }
    s.ev.push([t, humano ? 'U' : 'C']);
  };

  for (const [p, sz] of ficheros) {
    const rel = path.relative(base, p).split(path.sep);
    const sub = rel.length > 2;
    const sid = sub ? rel[1] : rel[rel.length - 1].slice(0, -6);
    let s = S.get(sid);
    if (!s) {
      s = sesNueva();
      S.set(sid, s);
    }
    nFich++;
    bytes += sz;
    let fd;
    try {
      fd = fs.openSync(p, 'r');
    } catch {
      continue;
    }
    const rs = fs.createReadStream(null, { fd, encoding: 'latin1' });
    const rl = readline.createInterface({ input: rs, crlfDelay: Infinity });
    rl.on('line', (l) => linea(l, s, sub));
    await new Promise((resolve, reject) => {
      rs.on('error', reject);
      rl.on('close', resolve);
    });
  }

  // sesiones de terminal o editor (no marcan el origen): el texto sin marca es del usuario
  for (const s of S.values()) {
    if (s.hum.length === 0 && !s.conOrigen && INTERACTIVAS.includes(s.ent) && s.sinOrigen.length > 0) {
      const marcas = new Set(s.sinOrigen.map((x) => x[0]));
      for (const [t, dia, car, pal] of s.sinOrigen) {
        s.hum.push(t);
        anotaMensaje(s, dia, t, car, pal);
      }
      s.ev = s.ev.map(([t, k]) => [t, marcas.has(t) ? 'U' : k]);
    }
    if (priv(s.titulo || '')) s.privada = true;
  }
  return [S, { ficheros: nFich, gb: pyRound(bytes / 1e9, 2), lineas: nLin, rotas }];
}

// Metadatos de la app de escritorio (título y resumen de cada sesión), si existen: según el sistema.
function basesEscritorio() {
  if (PLAT === 'darwin') return [path.join(HOME, 'Library', 'Application Support', 'Claude')];
  if (PLAT === 'win32') return [path.join(process.env.APPDATA || path.join(HOME, 'AppData', 'Roaming'), 'Claude')];
  return [path.join(HOME, '.config', 'Claude')];
}
// `t0`: una ficha que no se toca desde antes del primer día medido es de un chat sin actividad en esos días, y no se abre. Las
// demás se leen de 16 en 16: con miles de chats y un antivirus que revisa cada fichero al abrirlo, de una en una eran minutos.
async function escritorio(t0) {
  const out = new Map();
  for (const b of basesEscritorio()) {
    if (!b || !esCarpeta(b)) continue;
    const raiz = path.join(b, 'claude-code-sessions');
    for (const [n1, d1] of listaCruda(raiz) || []) {
      if (!d1 || n1.startsWith('.')) continue;
      for (const [n2, d2] of listaCruda(path.join(raiz, n1)) || []) {
        if (!d2 || n2.startsWith('.')) continue;
        const rutas = (listaCruda(path.join(raiz, n1, n2)) || []).map(([f]) => f)
          .filter((f) => f.length >= 11 && f.startsWith('local_') && f.endsWith('.json')).map((f) => path.join(raiz, n1, n2, f))
          .filter((f) => { try { return fs.statSync(f).mtimeMs / 1000 >= t0; } catch { return false; } });
        const leidas = new Array(rutas.length);
        let k = 0;
        await Promise.all(Array.from({ length: 16 }, async () => {
          while (k < rutas.length) {
            const i = k++;
            try { leidas[i] = JSON.parse(DEC.decode(await fs.promises.readFile(rutas[i]))); } catch { /* ilegible: sin título */ }
          }
        }));
        for (const d of leidas) {
          if (!esDict(d)) continue;
          const pts0 = get(d, 'postTurnSummary');
          const pts = T(pts0) ? pts0 : {};
          const sd = get(pts, 'status_detail');
          const tw0 = get(d, 'turnWrapUp');
          const info = {
            titulo: get(d, 'title'),
            resumen: T(sd) ? sd : get(T(tw0) ? tw0 : {}, 'description'),
            programada: T(get(d, 'scheduledTaskId')),
          };
          const prev = get(d, 'priorCliSessionIds');
          for (const i of [get(d, 'cliSessionId'), ...(Array.isArray(prev) ? prev : [])]) {
            if (T(i) && (!out.has(i) || T(info.resumen))) out.set(i, info);
          }
        }
      }
    }
  }
  return out;
}

// ── cuándo nació la carpeta de trabajo ────────────────────────────────────────────────────────────────────────
// Fecha del primer commit (git) o, si no es un repo o git falla, la de creación de la carpeta; null si no existe
// o el sistema no da la fecha. Una sola consulta por carpeta distinta (caché). Solo se guarda la fecha.
const ENV_GIT = (() => {
  const e = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' };
  for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete e[k];
  return e;
})();
const RX_WORKTREE = /[\\/]\.claude[\\/]worktrees[\\/]/;
const NACE = new Map();
function naceGit(c) {
  let out;
  try {
    out = execFileSync('git', ['-C', c, 'log', '--max-parents=0', '--format=%as', 'HEAD'], {
      encoding: 'utf8', timeout: 3000, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'ignore'], env: ENV_GIT, maxBuffer: 1 << 20, windowsHide: true,
    });
  } catch {
    return null;
  }
  const f = out.split(/\s+/).filter((x) => /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(x));
  return f.length ? f.reduce((a, b) => (b < a ? b : a)) : null;
}
function naceCarpeta(c) {
  try {
    const b = fs.statSync(c).birthtimeMs;
    return b > 0 ? diaDe(b / 1000) : null;
  } catch {
    return null;
  }
}
function carpetaNace(cwd) {
  if (typeof cwd !== 'string' || !cwd) return null;
  const c = cwd.split(RX_WORKTREE)[0];
  if (!c) return null;
  if (NACE.has(c)) return NACE.get(c);
  let r = null;
  if (esCarpeta(c)) {
    r = naceGit(c);
    if (r === null) r = naceCarpeta(c);
  }
  NACE.set(c, r);
  return r;
}

// ── cuentas ───────────────────────────────────────────────────────────────────────────────────────────────────
function medirSesion(s, gap, evOrdenado = null) {
  const ev = evOrdenado || s.ev.slice().sort(cmpEv);
  const pares = [];
  for (let i = 0; i + 1 < ev.length; i++) if (ev[i + 1][0] - ev[i][0] < gap) pares.push([ev[i][0], ev[i + 1][0]]);
  const reloj = fundir(pares);
  const vent = fundir(s.hum.map((t) => [t - gap, t + gap]));
  const pres = cruzar(reloj, vent);
  return [reloj, pres, null, ev];
}

// Barrido: cada tramo con k sesiones presentes da tramo/k a cada una. Devuelve por sesión y día, por día y hora.
// Si se pasa `horasSes` (Map), se llena además con lo de cada sesión por día y hora: sid -> día -> 24 segundos.
function repartir(presPorSesion, conHoras = true, horasSes = null) {
  const marcas = [];
  for (const [sid, iv] of presPorSesion) {
    for (const [a, b] of iv) {
      marcas.push([a, 1, sid]);
      marcas.push([b, 0, sid]);
    }
  }
  marcas.sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : x[1] - y[1]));
  const porSesion = new Map();
  const porDia = new Map();
  const porHora = new Map();
  const pico = new Map();
  const activas = new Set();
  let prev = null;
  for (const [t, abre, sid] of marcas) {
    if (prev !== null && activas.size > 0 && t > prev) {
      const k = activas.size;
      for (const [dia, a0, b] of trocearDias(prev, t)) {
        porDia.set(dia, (porDia.get(dia) || 0) + (b - a0));
        pico.set(dia, Math.max(pico.get(dia) || 0, k));
        for (const x of activas) {
          let m = porSesion.get(x);
          if (!m) {
            m = new Map();
            porSesion.set(x, m);
          }
          m.set(dia, (m.get(dia) || 0) + (b - a0) / k);
        }
        if (conHoras || horasSes) {
          let h = porHora.get(dia);
          if (!h) {
            h = new Array(24).fill(0);
            porHora.set(dia, h);
          }
          let a = a0;
          while (a < b) {
            let e = Math.min(b, horaSiguiente(a));
            if (e <= a) e = b;
            const hh = fts(a).h;
            h[hh] += e - a;
            if (horasSes) {
              for (const x of activas) {
                let dm = horasSes.get(x);
                if (!dm) {
                  dm = new Map();
                  horasSes.set(x, dm);
                }
                let hs = dm.get(dia);
                if (!hs) {
                  hs = new Array(24).fill(0);
                  dm.set(dia, hs);
                }
                hs[hh] += (e - a) / k;
              }
            }
            a = e;
          }
        }
      }
    }
    if (abre) activas.add(sid);
    else activas.delete(sid);
    prev = t;
  }
  return [porSesion, porDia, porHora, pico];
}

// Segundos de unos intervalos (disjuntos y ordenados) en cada día local.
function porDias(iv) {
  const o = new Map();
  for (const [a, b] of iv) for (const [dia, x, y] of trocearDias(a, b)) o.set(dia, (o.get(dia) || 0) + (y - x));
  return o;
}
// Los ratos de cada sesión que acaban en un mensaje de la persona (fundidos): lo que se reparte para `escribir_min` de `por_dia`.
// Sin los de largo cero (dos eventos a la vez): en el barrido de `repartir` un rato que abre y cierra en el mismo instante dejaría la sesión «presente» para siempre.
const conLargo = (iv) => iv.filter(([a, b]) => b > a);
function escribirSesion(ev, gap) {
  const iv = [];
  for (let i = 0; i + 1 < ev.length; i++) if (ev[i + 1][1] === 'U' && ev[i + 1][0] - ev[i][0] < gap) iv.push([ev[i][0], ev[i + 1][0]]);
  return conLargo(fundir(iv));
}

// `por_dia` de una sesión: lo suyo en cada día local (solo cifras). `relojD`, `escrD` y `ps` son su reloj, su escribir y su presencia
// por día (segundos), los tres repartidos entre los chats a la vez como la presencia; `hs` su presencia repartida por día y hora
// (segundos; Map o null); `relojP` y `presP` su reloj y su presencia por día SIN repartir (segundos).
function porDiaSesion(s, relojD, escrD, ps, hs, relojP, presP) {
  const m1 = (seg) => pyRound(seg / 60, 1);
  const dias = new Set([...s.pd.keys(), ...s.msgs.keys(), ...ps.keys(), ...relojD.keys(), ...escrD.keys(), ...relojP.keys(), ...presP.keys()]);
  const hhmm = (t) => {
    const x = fts(t);
    return `${pad(x.h)}:${pad(x.m)}`;
  };
  const out = new Map();
  for (const dia of [...dias].sort(cmpStr)) {
    const r = s.pd.get(dia);
    const pres = ps.get(dia) || 0;
    const rel = relojD.get(dia) || 0;
    const relP = relojP.get(dia) || 0;
    const presP_ = presP.get(dia) || 0;
    const horas = new Map();
    const hd = hs && hs.get(dia);
    if (hd) {
      for (let h = 0; h < 24; h++) {
        const v = m1(hd[h]);
        if (v > 0) horas.set(pad(h), F(v));
      }
    }
    const e = {
      presencia_min: m1(pres), reloj_min: m1(rel), escribir_min: m1(escrD.get(dia) || 0), reloj_propio_min: m1(relP), presencia_propia_min: m1(presP_),
      claude_solo_min: m1(Math.max(0, relP - presP_)),
      mensajes: s.msgs.get(dia) || 0, caracteres: r ? r.car : 0, palabras: r ? r.pal : 0,
      primera_hora: r && r.primera !== null ? hhmm(r.primera) : null, ultima_hora: r && r.ultima !== null ? hhmm(r.ultima) : null,
      horas, herramientas: r ? r.tools : 0, agentes: r ? r.agentes : 0, commits: r ? r.commits : 0, despliegues: r ? r.desp : 0,
      ficheros_escritos: r ? r.ficheros.size : 0,
    };
    if (e.presencia_min === 0 && e.reloj_min === 0 && e.escribir_min === 0 && e.reloj_propio_min === 0 && e.presencia_propia_min === 0 &&
      e.claude_solo_min === 0 && e.mensajes === 0 && e.herramientas === 0 && e.agentes === 0 && e.commits === 0 && e.despliegues === 0 &&
      e.ficheros_escritos === 0) continue;
    for (const k of ['presencia_min', 'reloj_min', 'escribir_min', 'reloj_propio_min', 'presencia_propia_min', 'claude_solo_min']) e[k] = F(e[k]);
    out.set(dia, e);
  }
  return out;
}

// ── línea de órdenes (como argparse) ──────────────────────────────────────────────────────────────────────────
const OPCIONES = [
  { flag: '--dias', dest: 'dias', tipo: 'int' },
  { flag: '--desde', dest: 'desde', tipo: 'str' },
  { flag: '--salida', dest: 'salida', tipo: 'str' },
  { flag: '--hueco', dest: 'hueco', tipo: 'float' },
  { flag: '--excluir-ruta', dest: 'excluir_ruta', tipo: 'str', append: true },
  { flag: '--excluir-palabra', dest: 'excluir_palabra', tipo: 'str', append: true },
  { flag: '--detalle', dest: 'detalle', tipo: 'str' },
  { flag: '--raiz', dest: 'raiz', tipo: 'str' },
];
const USO = 'usage: medir.mjs [-h] [--dias DIAS] [--desde DESDE] [--salida SALIDA] [--hueco HUECO]\n' +
  '                [--excluir-ruta EXCLUIR_RUTA] [--excluir-palabra EXCLUIR_PALABRA]\n' +
  '                [--detalle DETALLE] [--raiz RAIZ]\n' +
  '       medir.mjs entrega --medida MEDIDA --tareas TAREAS --semana SEMANA [--salida SALIDA] [--clave CLAVE] [--informe INFORME] [--si]\n' +
  '       medir.mjs entrega --medida MEDIDA --tareas TAREAS --vista';
const AYUDA = `${USO}

Banco de horas: mide el tiempo con Claude Code (solo lee).

options:
  -h, --help            show this help message and exit
  --dias DIAS
  --desde DESDE         AAAA-MM-DD, o AAAA-MM-DDTHH:MM para contar desde esa hora
  --salida SALIDA
  --hueco HUECO         minutos
  --excluir-ruta EXCLUIR_RUTA
  --excluir-palabra EXCLUIR_PALABRA
  --detalle DETALLE     fichero LOCAL con el arranque de cada mensaje tuyo y los ficheros que más escribió cada sesión, para agrupar en tareas; no se envía
  --raiz RAIZ           carpeta de configuración de Claude (por defecto ~/.claude)

entrega: monta el JSON que se manda al banco (medir.mjs entrega --help).
`;
const ESPEC_MEDIR = {
  opciones: OPCIONES, uso: USO, ayuda: AYUDA, requeridas: [],
  nuevo: () => ({ dias: 35, desde: null, salida: 'banco-medida.json', hueco: 5.0, excluir_ruta: [], excluir_palabra: [], detalle: null, raiz: null }),
};
const OPCIONES_ENTREGA = [
  { flag: '--medida', dest: 'medida', tipo: 'str' },
  { flag: '--tareas', dest: 'tareas', tipo: 'str' },
  { flag: '--semana', dest: 'semana', tipo: 'str' },
  { flag: '--salida', dest: 'salida', tipo: 'str' },
  { flag: '--clave', dest: 'clave', tipo: 'str' },
  { flag: '--informe', dest: 'informe', tipo: 'str' },
  { flag: '--si', dest: 'si', tipo: 'bool' },
  { flag: '--vista', dest: 'vista', tipo: 'bool' },
];
const USO_ENTREGA = 'usage: medir.mjs entrega [-h] --medida MEDIDA --tareas TAREAS --semana SEMANA [--salida SALIDA] [--clave CLAVE] [--informe INFORME] [--si]\n' +
  '       medir.mjs entrega [-h] --medida MEDIDA --tareas TAREAS --vista';
const AYUDA_ENTREGA = `${USO_ENTREGA}

Monta el JSON que se manda al banco: solo lee la medida y las tareas, no usa la red.

options:
  -h, --help         show this help message and exit
  --medida MEDIDA    banco-medida.json que escribió la medida
  --tareas TAREAS    banco-tareas.json con las tareas de la semana
  --semana SEMANA    lunes de la semana, AAAA-MM-DD (tiene que haber terminado)
  --salida SALIDA
  --clave CLAVE      clave del banco: solo va al fichero, nunca a pantalla
  --informe INFORME  banco-informe.md con el informe completo de la semana (texto)
  --si               el cliente ha aprobado el envío
  --vista            solo enseña todo lo medido (para la sesión): no escribe ni prepara ningún envío
`;
const ESPEC_ENTREGA = {
  opciones: OPCIONES_ENTREGA, uso: USO_ENTREGA, ayuda: AYUDA_ENTREGA, requeridas: ['--medida', '--tareas'],
  nuevo: () => ({ medida: null, tareas: null, semana: null, salida: null, clave: null, informe: null, si: false, vista: false }),
};
class ErrorUso extends Error {}
function parseArgs(argv, spec) {
  const a = spec.nuevo();
  const pareceOpcion = (x) => x.startsWith('-') && x.length > 1 && !/^-\d+$|^-\d*\.\d+$/.test(x) && !x.includes(' ');
  const sobran = [];
  for (let i = 0; i < argv.length; i++) {
    const x = argv[i];
    if (x === '-h' || x === '--help') return { ayuda: true };
    if (!pareceOpcion(x) || !x.startsWith('--')) {
      sobran.push(x);
      continue;
    }
    const eq = x.indexOf('=');
    const nombre = eq >= 0 ? x.slice(0, eq) : x;
    const todas = [...spec.opciones, { flag: '--help' }];
    let cands = todas.filter((o) => o.flag === nombre);
    if (cands.length === 0) cands = todas.filter((o) => o.flag.startsWith(nombre));
    if (cands.length > 1) throw new ErrorUso(`ambiguous option: ${nombre} could match ${cands.map((o) => o.flag).join(', ')}`);
    if (cands.length === 0) {
      sobran.push(x);
      continue;
    }
    const o = cands[0];
    if (o.flag === '--help') return { ayuda: true };
    if (o.tipo === 'bool') {
      if (eq >= 0) throw new ErrorUso(`argument ${o.flag}: ignored explicit argument ${pyRepr(x.slice(eq + 1))}`);
      a[o.dest] = true;
      continue;
    }
    let v;
    if (eq >= 0) {
      v = x.slice(eq + 1);
    } else {
      if (i + 1 >= argv.length || pareceOpcion(argv[i + 1])) throw new ErrorUso(`argument ${o.flag}: expected one argument`);
      v = argv[++i];
    }
    if (o.tipo === 'int') {
      if (!/^\s*[+-]?\d+(_\d+)*\s*$/.test(v)) throw new ErrorUso(`argument ${o.flag}: invalid int value: ${pyRepr(v)}`);
      v = parseInt(v.replace(/_/g, ''), 10);
    } else if (o.tipo === 'float') {
      const n = Number(v.replace(/_/g, ''));
      if (v.trim() === '' || Number.isNaN(n)) throw new ErrorUso(`argument ${o.flag}: invalid float value: ${pyRepr(v)}`);
      v = n;
    }
    if (o.append) a[o.dest].push(v);
    else a[o.dest] = v;
  }
  if (sobran.length) throw new ErrorUso(`unrecognized arguments: ${sobran.join(' ')}`);
  const faltan = spec.requeridas.filter((f) => a[spec.opciones.find((o) => o.flag === f).dest] === null);
  if (faltan.length) throw new ErrorUso(`the following arguments are required: ${faltan.join(', ')}`);
  return a;
}

// ── entrega: monta el JSON que se manda al banco (sin red, sin tocar nada más) ────────────────────────────────
// JSON como lo lee Python: los números con punto o exponente son float (PyFloat) y los demás int, para que al
// volver a escribirlos salgan igual (5.0 sigue siendo 5.0 y 0 sigue siendo 0).
function parseJsonPy(text) {
  let i = 0;
  const n = text.length;
  const err = () => {
    throw new SyntaxError('JSON inválido');
  };
  const ws = () => {
    while (i < n) {
      const c = text.charCodeAt(i);
      if (c === 32 || c === 9 || c === 10 || c === 13) i++;
      else break;
    }
  };
  const cadena = () => {
    let j = i + 1;
    for (;;) {
      if (j >= n) err();
      const c = text[j];
      if (c === '"') break;
      j += c === '\\' ? 2 : 1;
    }
    const r = JSON.parse(text.slice(i, j + 1));
    i = j + 1;
    return r;
  };
  const RX_NUM = /-?(?:0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?/y;
  const val = () => {
    ws();
    if (i >= n) err();
    const c = text[i];
    if (c === '{') {
      i++;
      const o = Object.create(null);
      ws();
      if (text[i] === '}') {
        i++;
        return o;
      }
      for (;;) {
        ws();
        if (text[i] !== '"') err();
        const k = cadena();
        ws();
        if (text[i] !== ':') err();
        i++;
        o[k] = val();
        ws();
        if (text[i] === ',') {
          i++;
          continue;
        }
        if (text[i] === '}') {
          i++;
          return o;
        }
        err();
      }
    }
    if (c === '[') {
      i++;
      const o = [];
      ws();
      if (text[i] === ']') {
        i++;
        return o;
      }
      for (;;) {
        o.push(val());
        ws();
        if (text[i] === ',') {
          i++;
          continue;
        }
        if (text[i] === ']') {
          i++;
          return o;
        }
        err();
      }
    }
    if (c === '"') return cadena();
    if (text.startsWith('true', i)) { i += 4; return true; }
    if (text.startsWith('false', i)) { i += 5; return false; }
    if (text.startsWith('null', i)) { i += 4; return null; }
    RX_NUM.lastIndex = i;
    const m = RX_NUM.exec(text);
    if (!m) err();
    i = RX_NUM.lastIndex;
    const x = Number(m[0]);
    return m[1] || m[2] ? new PyFloat(x) : x === 0 ? 0 : x;
  };
  const v = val();
  ws();
  if (i !== n) err();
  return v;
}
const DEC_BOM = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

const DIAS_SEMANA = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const CLASES = ['ya', 'nuevo', 'puesta'];
const CAMPOS_DIA = ['fecha', 'presencia_min', 'reloj_min', 'escribir_min', 'sesiones', 'mensajes', 'pico_paralelo', 'automaticas', 'horas'];
const esNum = (v) => typeof v === 'number' || v instanceof PyFloat;
const nv = (v) => (v instanceof PyFloat ? v.v : v);
const cpLen = (s) => [...s].length;
const padCp = (s, n) => s + ' '.repeat(Math.max(0, n - cpLen(s)));
function hm(m) {
  const t = pyRound(m, 0);
  return `${Math.floor(t / 60)} h ${pad(t % 60)}`;
}
function fallo(errores) {
  process.stderr.write(`medir entrega: no se puede montar el envío (${errores.length} ${errores.length === 1 ? 'problema' : 'problemas'}). No se ha escrito nada.\n`);
  for (const e of errores) process.stderr.write(`  · ${e}\n`);
  return 1;
}

function entrega(argv) {
  let a;
  try {
    a = parseArgs(argv, ESPEC_ENTREGA);
    // --vista: lo hecho desde la última medición, para la sesión. Solo se imprime; lo que se guarda es la semana cerrada de --semana.
    if (!a.ayuda) {
      if (a.vista) {
        const sobra = [['--semana', a.semana], ['--salida', a.salida], ['--clave', a.clave], ['--informe', a.informe], ['--si', a.si || null]].filter(([, v]) => v !== null).map(([f]) => f);
        if (sobra.length) throw new ErrorUso(`--vista solo enseña: no admite ${sobra.join(', ')}`);
      } else if (a.semana === null) {
        throw new ErrorUso('the following arguments are required: --semana');
      }
      if (a.salida === null) a.salida = 'banco-envio.json';
    }
  } catch (e) {
    if (!(e instanceof ErrorUso)) throw e;
    process.stderr.write(`${USO_ENTREGA}\nmedir.mjs entrega: error: ${e.message}\n`);
    return 2;
  }
  if (a.ayuda) {
    process.stdout.write(AYUDA_ENTREGA);
    return 0;
  }
  const errores = [];
  const lee = (ruta, que) => {
    try {
      return parseJsonPy(DEC_BOM.decode(fs.readFileSync(ruta)));
    } catch {
      errores.push(`No se puede leer ${que} «${ruta}» (no existe o no es un JSON válido).`);
      return null;
    }
  };
  let M = lee(a.medida, 'la medida');
  let Tr = lee(a.tareas, 'las tareas');
  // El informe completo (texto que escribe Claude): va tal cual en el envío, el servidor lo limpia.
  let informe = null;
  if (a.informe) {
    try {
      informe = DEC_BOM.decode(fs.readFileSync(a.informe)).trim();
      if (!informe) errores.push(`El informe «${a.informe}» está vacío.`);
    } catch {
      errores.push(`No se puede leer el informe «${a.informe}» (no existe).`);
    }
  }
  const hoy = hoyIso();
  let lun = null;
  let dom = null;
  if (a.vista) {
    if (M !== null) {
      const bien = (v) => typeof v === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v) && fechaValida(...v.split('-').map(Number));
      if (esDict(M) && bien(get(M, 'desde')) && bien(get(M, 'hasta')) && M.desde <= M.hasta && M.hasta <= hoy) {
        lun = M.desde;
        dom = M.hasta;
      } else {
        errores.push('La medida no dice bien desde qué día y hasta qué día va.');
      }
    }
  } else if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(a.semana)) {
    const [y, m, d] = a.semana.split('-').map(Number);
    if (fechaValida(y, m, d)) lun = a.semana;
  }
  if (a.vista) {
    // Nada de lunes ni de semana terminada: vale cualquier tramo.
  } else if (lun === null) {
    errores.push(`--semana «${a.semana}» no es una fecha AAAA-MM-DD.`);
  } else {
    dom = addDias(lun, 6);
    const [y, m, d] = lun.split('-').map(Number);
    const wd = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
    if (wd !== 0) errores.push(`--semana ${a.semana} es ${DIAS_SEMANA[wd]}: tiene que ser el lunes de la semana.`);
    if (dom >= hoy) errores.push(`La semana del ${lun} al ${dom} no ha terminado todavía (hoy es ${hoy}).`);
  }
  if (M !== null) {
    const ok = esDict(M) && Array.isArray(get(M, 'sesiones')) && Array.isArray(get(M, 'dias')) &&
      M.sesiones.every((x) => esDict(x) && typeof get(x, 'id') === 'string' && esDict(get(x, 'dias')) && esNum(get(x, 'presencia_min')) &&
        Object.values(x.dias).every(esNum)) &&
      M.dias.every((x) => esDict(x) && CAMPOS_DIA.every((k) => tiene(x, k)) && esNum(x.presencia_min));
    if (!ok) {
      errores.push('La medida no tiene el formato que escribe medir (sesiones con id, dias y presencia_min; dias con fecha, presencia_min y demás).');
      M = null;
    }
  }
  if (Tr !== null) {
    if (!(esDict(Tr) && Array.isArray(get(Tr, 'tareas')))) {
      errores.push('Las tareas no tienen el formato esperado (falta la lista «tareas»).');
      Tr = null;
    } else if (get(Tr, 'sistemas') !== null && !(Array.isArray(get(Tr, 'sistemas')) && Tr.sistemas.every((x) => esDict(x) && typeof get(x, 'nombre') === 'string'))) {
      // Los sistemas (apps, automatizaciones, skills, rutinas) y sus usos de la semana: van tal cual, las cuentas las hace el servidor.
      errores.push('«sistemas» tiene que ser una lista de sistemas, cada uno con su «nombre».');
    } else if (a.vista) {
      // Las tareas de la semana cerrada no valen aquí: sus partes son de otros días.
      if (lun !== null && get(Tr, 'desde') !== (get(M, 'desde_hora') ?? lun)) errores.push(`Las tareas de la vista tienen que llevar "desde": "${get(M, 'desde_hora') ?? lun}" (y no son las de la semana que se manda).`);
    } else if (get(Tr, 'desde') !== null) {
      errores.push('Las tareas son de la vista («desde»): para mandar la semana hacen falta las suyas («semana»).');
    } else if (get(Tr, 'semana') !== null && get(Tr, 'semana') !== a.semana) {
      errores.push(`Las tareas son de la semana ${pyStr(get(Tr, 'semana'))}, no de la ${a.semana}.`);
    }
  }
  if (errores.length) return fallo(errores);

  const dias = [];
  for (let d = lun; d <= dom; d = addDias(d, 1)) dias.push(d);
  const diasSet = new Set(dias);
  const ses = new Map();
  for (const x of M.sesiones) ses.set(x.id, x);
  const esperadas = M.sesiones.filter((x) => Object.keys(x.dias).some((d) => diasSet.has(d))).map((x) => x.id);
  const partes = new Map();
  const buenas = [];
  Tr.tareas.forEach((t, idx) => {
    const n = idx + 1;
    if (!esDict(t)) {
      errores.push(`Tarea ${n}: no es un objeto.`);
      return;
    }
    const nombre = get(t, 'nombre');
    let etq;
    if (typeof nombre !== 'string' || !RX_NO_WS.test(nombre)) {
      errores.push(`Tarea ${n}: falta el nombre.`);
      etq = `Tarea ${n}`;
    } else {
      etq = `Tarea ${n} «${cpSlice(nombre, 60)}»`;
    }
    const clase = get(t, 'clase');
    let mal = false;
    if (!CLASES.includes(clase)) {
      errores.push(`${etq}: la clase «${pyStr(clase)}» no vale (ya, nuevo o puesta).`);
      mal = true;
    }
    if (!Array.isArray(get(t, 'sesiones'))) {
      errores.push(`${etq}: «sesiones» tiene que ser una lista.`);
      return;
    }
    const ps = [];
    for (const p of t.sesiones) {
      if (!esDict(p) || typeof get(p, 'id') !== 'string') {
        errores.push(`${etq}: hay una sesión sin id.`);
        mal = true;
      } else if (!ses.has(p.id)) {
        errores.push(`${etq}: la sesión ${p.id} no está en la medida.`);
        mal = true;
      } else if (!esNum(get(p, 'parte')) || nv(p.parte) <= 0) {
        errores.push(`${etq}: la sesión ${p.id} tiene parte ${pyStr(get(p, 'parte'))} (tiene que ser un número mayor que 0).`);
        mal = true;
      } else {
        partes.set(p.id, (partes.get(p.id) || 0) + nv(p.parte));
        ps.push(p);
      }
    }
    const am = get(t, 'a_mano');
    if (clase === 'ya' || clase === 'nuevo') {
      if (!esDict(am) || !esNum(get(am, 'prudente'))) {
        errores.push(`${etq}: falta a_mano.prudente (un número de horas).`);
        mal = true;
      } else {
        for (const k of ['probable', 'optimista']) {
          if (tiene(am, k) && !esNum(am[k])) {
            errores.push(`${etq}: a_mano.${k} no es un número.`);
            mal = true;
          }
        }
      }
    }
    if (!mal) buenas.push({ n, t, ps });
  });
  for (const i of esperadas) {
    const pt = partes.get(i) || 0;
    if (Math.abs(pt - 1) > 0.011) {
      const ti = get(ses.get(i), 'titulo');
      errores.push(`La sesión ${i} «${T(ti) ? pyStr(ti) : ''}» suma ${pyFixed(pt, 2)} partes (tiene que sumar 1).`);
    }
  }
  if (errores.length) return fallo(errores);

  const res = [];
  for (const { t, ps } of buenas) {
    const porDia = new Map();
    let minSem = 0.0;
    let minTot = 0.0;
    for (const p of ps) {
      const s = ses.get(p.id);
      const parte = nv(p.parte);
      const ent = Object.entries(s.dias);
      for (const [d, m] of ent) {
        if (diasSet.has(d)) {
          const x = nv(m) * parte;
          porDia.set(d, (porDia.get(d) || 0) + x);
          minSem += x;
        }
      }
      const enSem = sumF(ent.filter(([d]) => diasSet.has(d)).map(([, m]) => nv(m)));
      minTot += parte >= 0.99 ? nv(s.presencia_min) : enSem * parte;
    }
    if (minSem <= 0) continue;
    // «estimacion»: «semana» = a_mano es solo lo de esta semana (no se toca); si no, es de la sesión entera y se reparte.
    const fr = get(Tr, 'estimacion') === 'semana' ? 1 : (minTot ? minSem / minTot : 1);
    const am = T(get(t, 'a_mano')) ? t.a_mano : {};
    let mano = t.clase === 'puesta' ? [0, 0, 0]
      : ['prudente', 'probable', 'optimista'].map((k) => {
        const r = pyRound(nv(tiene(am, k) ? am[k] : 0) * 60 * fr, 0);
        return r === 0 ? 0 : r;
      });
    mano = [mano[0], Math.max(mano[0], mano[1]), Math.max(mano[0], mano[1], mano[2])];
    const dd = new Map();
    for (const [d, m] of [...porDia.entries()].sort((x, y) => cmpStr(x[0], y[0]))) {
      const r = pyRound(m, 2);
      if (r > 0) dd.set(d, r);
    }
    const o = (k) => (T(get(t, k)) ? t[k] : '');
    res.push({ nombre: t.nombre, clase: t.clase, min: minSem, mano, dias: dd, actividad: o('actividad'), supuesto: o('supuesto'), confianza: o('confianza') });
  }
  const suma = new Map();
  for (const r of res) for (const [d, m] of r.dias) suma.set(d, (suma.get(d) || 0) + m);
  const pres = new Map();
  for (const x of M.dias) pres.set(x.fecha, nv(x.presencia_min));
  for (const d of dias) {
    const s = suma.get(d) || 0;
    const p = pres.has(d) ? pres.get(d) : 0;
    if (s > p + 2) errores.push(`El ${d} las tareas suman ${pyFixed(s, 2)} min y la presencia medida es ${pyFixed(p, 2)} min (más de 2 min de margen).`);
  }
  if (errores.length) return fallo(errores);

  const sal = new Map();
  if (T(a.clave)) sal.set('clave', a.clave);
  sal.set('aprobado_por_cliente', !!a.si);
  sal.set('periodo', new Map([['desde', lun], ['hasta', dom]]));
  sal.set('medicion', new Map([
    ['fuente', 'registros'],
    ['hueco_min', get(M, 'hueco_min')],
    ['dias', M.dias.filter((x) => diasSet.has(x.fecha) && nv(x.presencia_min) > 0).map((x) => new Map(CAMPOS_DIA.map((k) => [k, x[k]])))],
  ]));
  sal.set('tareas', res.map((r, i) => new Map([
    ['id', i + 1],
    ['descripcion', cpSlice(r.nombre, 300)],
    ['clase', r.clase],
    ['actividad', r.actividad],
    ['dias', new Map([...r.dias].map(([d, m]) => [d, F(m)]))],
    ['tiempo_sin_ia_min', new Map([['prudente', r.mano[0]], ['probable', r.mano[1]], ['optimista', r.mano[2]]])],
    ['supuestos', r.supuesto],
    ['confianza', r.confianza],
  ])));
  if (Array.isArray(get(Tr, 'sistemas')) && Tr.sistemas.length) sal.set('sistemas', Tr.sistemas);
  if (informe) sal.set('informe', informe);
  sal.set('resumen', new Map([['notas', '']]));
  if (!a.vista) fs.writeFileSync(a.salida, dumpsPy(sal, 1), { encoding: 'utf8', mode: 0o600 });

  const orden = { ya: 0, nuevo: 1, puesta: 2 };
  const out = [a.vista ? `Desde el ${get(M, 'desde_hora') ?? lun} hasta el ${pyStr(get(M, 'generado') ?? dom)} · ${res.length} tareas (solo para verlo: no se guarda ni se manda)` : `Semana del ${lun} al ${dom} · ${res.length} tareas`];
  out.push(`${padCp('clase', 6)}  ${padCp('tarea', 58)}  ${'con Claude'.padStart(10)}  ${'a mano'.padStart(10)}`);
  for (const r of res.slice().sort((x, y) => (orden[x.clase] !== orden[y.clase] ? orden[x.clase] - orden[y.clase] : y.mano[0] - x.mano[0]))) {
    let nm = normalizarEspacios(r.nombre);
    nm = cpLen(nm) <= 58 ? nm : cpSlice(nm, 57) + '…';
    out.push(`${padCp(r.clase, 6)}  ${padCp(nm, 58)}  ${hm(r.min).padStart(10)}  ${hm(r.mano[0]).padStart(10)}`);
  }
  out.push('Totales (a mano = prudente):');
  for (const k of CLASES) {
    const fs_ = res.filter((r) => r.clase === k);
    const con = fs_.reduce((acc, r) => acc + pyRound(r.min, 0), 0);
    const mano = fs_.reduce((acc, r) => acc + r.mano[0], 0);
    out.push(`  ${padCp(k, 6)} ${String(fs_.length).padStart(3)} tareas · con Claude ${hm(con).padStart(10)} · a mano ${hm(mano).padStart(10)}`);
  }
  out.push(`A mano: ${get(Tr, 'estimacion') === 'semana' ? (a.vista ? 'estimado solo lo de este tramo' : 'estimado solo lo de esta semana') : 'estimado de la sesión entera y repartido por semanas según sus minutos'}`);
  const nSis = Array.isArray(get(Tr, 'sistemas')) ? Tr.sistemas.length : 0;
  if (nSis) out.push(`Sistemas: ${nSis} (${a.vista ? 'sus usos no están en estas sumas' : 'el ahorro de sus usos lo cuenta el servidor'})`);
  if (a.vista) {
    out.push('No se ha escrito ningún envío.');
  } else {
    out.push(`Aprobado por el cliente: ${a.si ? 'sí' : 'no'}`);
    out.push(`Guardado en ${path.resolve(a.salida)}`);
  }
  process.stdout.write(out.join('\n') + '\n');
  return 0;
}

async function main(argv) {
  if (argv[0] === 'entrega') return entrega(argv.slice(1));
  let a;
  try {
    a = parseArgs(argv, ESPEC_MEDIR);
  } catch (e) {
    if (!(e instanceof ErrorUso)) throw e;
    process.stderr.write(`${USO}\nmedir.mjs: error: ${e.message}\n`);
    return 2;
  }
  if (a.ayuda) {
    process.stdout.write(AYUDA);
    return 0;
  }
  const w0 = Date.now() / 1000;
  const raiz = a.raiz || process.env.CLAUDE_CONFIG_DIR || path.join(HOME, '.claude');
  const hoy = hoyIso();
  // «--desde» con hora (2026-11-26T09:59): se cuenta solo lo hecho desde ese momento (la última medición).
  const conHora = /^([0-9]{4}-[0-9]{2}-[0-9]{2})T([01][0-9]|2[0-3]):([0-5][0-9])$/.exec(a.desde || '');
  const desde = a.desde ? parseFechaIso(conHora ? conHora[1] : a.desde) : addDias(hoy, -(a.dias - 1));
  let t0 = medianoche(desde);
  if (conHora) {
    const [y, m, d] = desde.split('-').map(Number);
    t0 = new Date(y, m - 1, d, +conHora[2], +conHora[3], 0, 0).getTime() / 1000;
  }
  const gap = a.hueco * 60;
  const rutasFuera = a.excluir_ruta.filter((x) => x).map((x) => x.toLowerCase().replace(/\\/g, '/'));
  const rxFuera = a.excluir_palabra.length
    ? new RegExp(a.excluir_palabra.map((x) => `(?:${traducirRegexPy(x)})`).join('|'), 'iu')
    : null;

  if (!esCarpeta(path.join(raiz, 'projects'))) {
    fs.writeFileSync(a.salida, dumpsPy(new Map([['version', VERSION], ['ok', false], ['motivo', 'sin_registros'], ['raiz', raiz]])), 'utf8');
    console.log(['No hay registros de Claude Code en', raiz, '-> no se puede medir; usa el método de memoria.'].join(' '));
    return 2;
  }
  const [S, lect] = await leer(raiz, t0, rutasFuera, rxFuera);
  const meta = await escritorio(t0);
  for (const [sid, s] of S) {
    const m = meta.get(sid) || {};
    if (!T(s.titulo) && T(m.titulo)) s.titulo = m.titulo;
    s.resumen = m.resumen === undefined ? null : m.resumen;
    s.programada = T(m.programada);
    const txt = [s.titulo, s.resumen].filter((x) => T(x)).map((x) => pyStr(x)).join(' ');
    if (txt) {
      const low = txt.toLowerCase();
      if (rutasFuera.some((x) => low.includes(x)) || (rxFuera && rxFuera.test(txt))) s.privada = true;
    }
  }

  const tuyas = new Map();
  const autos = new Map();
  let descartadas = 0;
  for (const [sid, s] of S) {
    if (s.privada && s.hum.length > 0) descartadas++;
    if (s.hum.length > 0 && !s.privada) tuyas.set(sid, s);
    if (s.hum.length === 0 && !s.privada && s.ev.length > 0) autos.set(sid, s);
  }

  const med = new Map();
  for (const [sid, s] of tuyas) med.set(sid, medirSesion(s, gap));
  const presMed = new Map();
  for (const [sid, m] of med) presMed.set(sid, m[1]);
  const horasSes = new Map();
  const [porSesion, porDia, porHora, pico] = repartir(presMed, true, horasSes);
  // reloj y escribir de cada sesión, repartidos entre los chats a la vez igual que la presencia (para `por_dia`)
  const relojMed = new Map();
  const escrMed = new Map();
  for (const sid of tuyas.keys()) {
    relojMed.set(sid, conLargo(med.get(sid)[0]));
    escrMed.set(sid, escribirSesion(med.get(sid)[3], gap));
  }
  const relojSes = repartir(relojMed, false)[0];
  const escrSes = repartir(escrMed, false)[0];

  const relojDia = new Map();
  const todosReloj = [];
  for (const m of med.values()) for (const p of m[0]) todosReloj.push(p);
  for (const i of fundir(todosReloj)) for (const [dia, x, y] of trocearDias(i[0], i[1])) relojDia.set(dia, (relojDia.get(dia) || 0) + (y - x));
  // ratos que acaban en un mensaje tuyo, fundidos entre sesiones para no contar dos veces los chats en paralelo
  const escrIv = [];
  for (const sid of tuyas.keys()) {
    const ev = med.get(sid)[3];
    for (let i = 0; i + 1 < ev.length; i++) if (ev[i + 1][1] === 'U' && ev[i + 1][0] - ev[i][0] < gap) escrIv.push([ev[i][0], ev[i + 1][0]]);
  }
  const escrDia = new Map();
  for (const i of fundir(escrIv)) for (const [dia, x, y] of trocearDias(i[0], i[1])) escrDia.set(dia, (escrDia.get(dia) || 0) + (y - x));
  const banda = new Map();
  for (const g of [2, 15]) {
    const pm = new Map();
    for (const [sid, s] of tuyas) pm.set(sid, medirSesion(s, g * 60, med.get(sid)[3])[1]);
    banda.set(g, repartir(pm, false)[1]);
  }

  const m1 = (seg) => pyRound(seg / 60, 1);
  const g0 = (mp, k) => mp.get(k) || 0;
  const dias = [];
  // días en que empieza o acaba cada sesión automática (primer y último evento TAL COMO se leyeron, sin ordenar)
  const extremosAutos = [...autos.values()].map((s) => (s.ev.length ? [diaDe(s.ev[0][0]), diaDe(s.ev[s.ev.length - 1][0])] : null));
  for (let d = desde; d <= hoy; d = addDias(d, 1)) {
    let nSes = 0;
    for (const sid of tuyas.keys()) if ((porSesion.get(sid)?.get(d) || 0) > 0) nSes++;
    let nMsgs = 0;
    for (const s of tuyas.values()) nMsgs += s.msgs.get(d) || 0;
    let nAutos = 0;
    for (const x of extremosAutos) if (x && (x[0] === d || x[1] === d)) nAutos++;
    dias.push({
      fecha: d, presencia_min: F(m1(g0(porDia, d))), reloj_min: F(m1(g0(relojDia, d))), escribir_min: F(m1(g0(escrDia, d))),
      presencia_hueco2_min: F(m1(g0(banda.get(2), d))), presencia_hueco15_min: F(m1(g0(banda.get(15), d))),
      sesiones: nSes, mensajes: nMsgs, pico_paralelo: g0(pico, d), automaticas: nAutos,
      horas: porHora.has(d) ? porHora.get(d).map((x) => F(m1(x))) : new Array(24).fill(0),
    });
  }

  const sesiones = [];
  for (const [sid, s] of tuyas) {
    const ev = med.get(sid)[3];
    const ps = porSesion.get(sid) || new Map();
    const tot = sumF([...ps.values()]);
    const diasSes = new Map();
    for (const [k, v] of [...ps.entries()].sort((x, y) => cmpStr(x[0], y[0]))) if (v >= 6) diasSes.set(k, F(m1(v)));
    const ord = (m, n) => [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, n);
    let nMsgs = 0;
    for (const v of s.msgs.values()) nMsgs += v;
    const resumen = cpSlice(T(s.resumen) ? pyStr(s.resumen) : '', 220);
    const escr4 = ord(s.escritos, 4).map((x) => [x[0], x[1]]);
    const nacen = new Map();
    for (const [k] of escr4) {
      let min = null;
      for (const d of s.escritosReales.get(k)) {
        const f = carpetaNace(d);
        if (f && (min === null || f < min)) min = f;
      }
      nacen.set(k, min);
    }
    sesiones.push({
      id: cpSlice(sid, 8), titulo: s.titulo, carpeta: corta(s.cwd), carpeta_nace: carpetaNace(s.cwd), entrada: s.ent,
      inicio: isoMinutos(ev[0][0]), fin: isoMinutos(ev[ev.length - 1][0]),
      mensajes: nMsgs, respuestas: s.resp.size, herramientas: s.tools,
      presencia_min: F(m1(tot)), reloj_min: F(m1(largo(med.get(sid)[0]))),
      dias: diasSes,
      skills: ord(s.skills, 5).map((x) => x[0]), agentes: s.agentes,
      escritos: escr4, escritos_nacen: nacen, commits: s.commits,
      despliegues: s.despliegues, resumen: resumen || null,
      por_dia: porDiaSesion(s, relojSes.get(sid) || new Map(), escrSes.get(sid) || new Map(), ps, horasSes.get(sid),
        porDias(med.get(sid)[0]), porDias(med.get(sid)[1])),
    });
  }
  sesiones.sort((x, y) => cmpStr(x.inicio, y.inicio));

  const grupos = new Map();
  for (const s of autos.values()) {
    const ev = s.ev.slice().sort(cmpEv);
    const k = [cpSlice(T(s.titulo) ? s.titulo : 'sin título', 60), corta(s.cwd, 3), s.programada];
    const clave = JSON.stringify(k);
    let g = grupos.get(clave);
    if (!g) {
      g = { k, n: 0, reloj: 0, dias: new Set(), porDia: new Map() };
      grupos.set(clave, g);
    }
    g.n++;
    const pares = [];
    for (let i = 0; i + 1 < ev.length; i++) if (ev[i + 1][0] - ev[i][0] < gap) pares.push([ev[i][0], ev[i + 1][0]]);
    g.reloj += largo(fundir(pares));
    g.dias.add(diaDe(ev[0][0]));
    // Cuántas veces arrancó cada día: así se cuentan los usos de una rutina o un trabajo automático en la semana que se manda.
    g.porDia.set(diaDe(ev[0][0]), (g.porDia.get(diaDe(ev[0][0])) || 0) + 1);
  }
  const automaticas = [...grupos.values()].sort((x, y) => y.n - x.n).slice(0, 40)
    .map((g) => ({ titulo: g.k[0], carpeta: g.k[1], programada: g.k[2], veces: g.n, reloj_min: F(m1(g.reloj)), dias: g.dias.size,
      por_dia: Object.fromEntries([...g.porDia.entries()].sort((x, y) => cmpStr(x[0], y[0]))) }));

  let sumMsgs = 0;
  for (const s of tuyas.values()) for (const v of s.msgs.values()) sumMsgs += v;
  const ahora = new Date();
  const sal = {
    version: VERSION, ok: true, generado: `${hoyIso()}T${pad(ahora.getHours())}:${pad(ahora.getMinutes())}:${pad(ahora.getSeconds())}`,
    zona: zonaCorta(), desde, ...(conHora ? { desde_hora: a.desde } : {}), hasta: hoy, hueco_min: F(a.hueco), lectura: { ...lect, gb: F(lect.gb) },
    sesiones_tuyas: tuyas.size, sesiones_automaticas: autos.size, descartadas_privadas: descartadas,
    totales: {
      presencia_min: F(m1(sumF([...porDia.values()]))), reloj_min: F(m1(sumF([...relojDia.values()]))),
      escribir_min: F(m1(sumF([...escrDia.values()]))), mensajes: sumMsgs,
    },
    dias, sesiones, automaticas, segundos: F(pyRound(Date.now() / 1000 - w0, 1)),
  };
  fs.writeFileSync(a.salida, dumpsPy(sal, 1), 'utf8');
  if (a.detalle) {
    const det = new Map();
    for (const [sid, s] of tuyas) {
      const fr = s.frases.slice().sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : cmpStr(x[1], y[1])));
      const fich = [...s.ficheros.entries()].sort((x, y) => y[1] - x[1] || cmpStr(x[0], y[0])).slice(0, 15).map(([r, n]) => [r, n]);
      det.set(cpSlice(sid, 8), new Map([
        ['mensajes', fr.filter((x) => x[1]).map(([t, f]) => [isoMinutos(t), f])],
        ['ficheros', fich],
        ['titulo_literal', tituloLiteral(s)],
        ['obra', new Map([...s.pd.entries()].sort((x, y) => cmpStr(x[0], y[0])).map(([dia, r]) => [dia, obraDia(r)]))],
      ]));
    }
    // Lo que trabajó sin la persona delante (rutinas y subchats), uno a uno: solo los que dejaron algo escrito o publicado.
    det.set('automaticas', [...autos.entries()].map(([sid, s]) => new Map([['id', cpSlice(sid, 8)], ['titulo', T(s.titulo) ? pyStr(s.titulo) : null], ['titulo_literal', tituloLiteral(s)],
      ['carpeta', corta(s.cwd, 3)], ['programada', s.programada], ['obra', new Map([...s.pd.entries()].sort((x, y) => cmpStr(x[0], y[0])).map(([dia, r]) => [dia, obraDia(r)]))]]))
      .filter((x) => [...x.get('obra').values()].some((o) => o.get('ficheros').length || o.get('commits') || o.get('despliegues'))));
    fs.writeFileSync(a.detalle, dumpsPy(det), 'utf8');
  }
  const h = (mn) => `${Math.trunc(floorDivF(mn, 60))} h ${pad(Math.trunc(mn % 60))}`;
  const seg = Date.now() / 1000 - w0;
  const out = [
    `Banco de horas · medida de ${conHora ? a.desde : desde} a ${hoy} (${lect.ficheros} ficheros, ${pyFixed(lect.gb, 1)} GB, ${pyFixed(seg, 0)} s)`,
    `Sesiones tuyas: ${tuyas.size} · automáticas: ${autos.size} · descartadas por privadas: ${descartadas}`,
    `Presencia: ${h(sal.totales.presencia_min.v)} · reloj: ${h(sal.totales.reloj_min.v)} · escribiendo: ${h(sal.totales.escribir_min.v)}`,
    `Guardado en ${path.resolve(a.salida)}`,
  ];
  process.stdout.write(out.join('\n') + '\n');
  return 0;
}

// Funciones internas, solo para las pruebas.
export const _prueba = {
  frase, pyRound, pyFixed, sumF, traducirRegexPy, dumpsPy, F, fts, diaDe, isoMinutos, medianocheSiguiente, horaSiguiente, parseTs,
  zonaCorta, pyDirname, corta, cmpStr, cpSlice, normalizarEspacios, RX_COMMIT, RX_DEPLOY, RX_CLAVE, floorDivF, carpetaNace, caminar,
  escritorio, parseJsonPy, entrega,
};

let esPrincipal = false;
try {
  esPrincipal = process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
} catch {
  esPrincipal = false;
}
if (esPrincipal) {
  main(process.argv.slice(2)).then((c) => {
    process.exitCode = c;
  });
}
