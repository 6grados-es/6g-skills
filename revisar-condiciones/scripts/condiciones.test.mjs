// Pruebas del motor de revisar-condiciones.  node --test condiciones.test.mjs
// No tocan nada real: plataforma, estado y reloj van a una carpeta temporal por variables de entorno.
process.env.TZ = 'Europe/Madrid';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const GUION = path.join(AQUI, 'condiciones.mjs');
const { leer, salta, normalizar, proximoPulso, validarReceta } = await import('./condiciones.mjs');

// El pulso del ejemplo: lunes a viernes a las 7, 8, 10, 12, 14, 16, 18, 20 y 22.
const PULSO = { dias: [1, 2, 3, 4, 5], horas: ['07:00', '08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '22:00'], instalado: '2026-12-01T00:00:00+01:00' };
const CADA_HORA = { dias: [0, 1, 2, 3, 4, 5, 6], cada_min: 60, desde: '00:00', hasta: '23:59' };
const T = s => new Date(s + '+01:00');
const ev = (ini, fin) => normalizar({ id: 'e1', titulo: 'Sesión 3 - Ana', inicio: ini + '+01:00', fin: (fin || ini) + '+01:00' });

test('el lector entiende las frases como las escribe una persona', () => {
  const casos = [
    ['Acaba una reunión de equipo', { tipo: 'despues', minutos: 0 }, 'calendario', 'equipo'],
    ['Acaba una sesión con un cliente', { tipo: 'despues', minutos: 0 }, 'calendario', 'cliente'],
    ['Falta una hora para una sesión con un cliente', { tipo: 'antes', minutos: 60 }, 'calendario', 'cliente'],
    ['Mañana hay una sesión con un cliente', { tipo: 'vispera', dias: 1 }, 'calendario', 'cliente'],
    ['El día antes de una sesión con un cliente', { tipo: 'vispera', dias: 1 }, 'calendario', 'cliente'],
    ['Faltan 10 minutos para una reunión', { tipo: 'antes', minutos: 10 }, 'calendario', null],
    ['un día antes de la reunión con un cliente', { tipo: 'vispera', dias: 1 }, 'calendario', 'cliente'],
    ['cuando me llegue una factura', { tipo: 'nuevo' }, 'correo', null],
    ['si un cliente no contesta en 3 días', { tipo: 'sin_respuesta', minutos: 4320 }, 'whatsapp', 'cliente'],
    ['media hora antes de cada cita', { tipo: 'antes', minutos: 30 }, 'calendario', null],
    ['dos días antes de la entrega', { tipo: 'vispera', dias: 2 }, 'calendario', null],
    ['una semana antes del vencimiento del seguro', { tipo: 'vispera', dias: 7 }, 'calendario', null],
    ['al día siguiente de la sesión', { tipo: 'despues', dias: 1 }, 'calendario', null],
    ['48h después de mandar el presupuesto', { tipo: 'despues', minutos: 2880 }, 'correo', null],
    ['cuando alguien rellena el formulario de la web', { tipo: 'nuevo' }, 'web', null],
    ['cuando un alumno lleva 7 días sin ver las clases', { tipo: 'sin_respuesta', minutos: 10080 }, 'calendario', 'cliente'],
    ['Cuando termina la visita a una obra', { tipo: 'despues', minutos: 0 }, 'calendario', null],
    ['si me escribe un proveedor por WhatsApp', { tipo: 'nuevo' }, 'whatsapp', 'proveedor'],
  ];
  for (const [frase, momento, fuente, sobre] of casos) {
    const l = leer(frase);
    assert.deepEqual(l.momento, momento, frase);
    assert.equal(l.fuentes[0], fuente, frase + ' → fuente');
    assert.equal(l.sobre, sobre, frase + ' → sobre');
    assert.equal(l.entendido, true, frase);
  }
  assert.deepEqual(leer('cuando me llegue una factura').filtro, { texto: 'factura' });
  assert.equal(leer('cuando me llegan mensajes nuevos').filtro, null);
});

test('el lector separa lo que no es una condición y no se inventa lo que no entiende', () => {
  assert.equal(leer('cada lunes a las 9').clase, 'programado');
  assert.equal(leer('todos los días a primera hora').clase, 'programado');
  assert.equal(leer('cuando termine la skill de facturas').clase, 'encadenado');
  const raro = leer('si el cliente parece enfadado');
  assert.equal(raro.entendido, false);
  assert.equal(raro.clase, 'condicion');
  assert.equal(leer('si no me pagan').dudas.length, 1);     // sin plazo: lo supone y lo dice
});

test('el próximo pulso respeta días y horas', () => {
  assert.equal(+proximoPulso(T('2026-12-22T14:05:00'), PULSO), +T('2026-12-22T16:00:00'));
  assert.equal(+proximoPulso(T('2026-12-18T22:00:00'), PULSO), +T('2026-12-21T07:00:00'));   // viernes noche → lunes
  assert.equal(+proximoPulso(T('2026-12-22T14:05:00'), CADA_HORA), +T('2026-12-22T15:00:00'));
});

test('«falta una hora» salta en el último pulso anterior, también si el pulso late cada dos horas', () => {
  const m = { tipo: 'antes', minutos: 60 }, e = ev('2026-12-22T16:00:00', '2026-12-22T17:00:00');
  assert.equal(salta(m, e, T('2026-12-22T12:00:00'), PULSO), null);
  const s = salta(m, e, T('2026-12-22T14:00:00'), PULSO);
  assert.equal(+s.cuando, +T('2026-12-22T15:00:00'));     // da la hora exacta para programarlo
  assert.equal(s.tarde, false);
  assert.equal(salta(m, e, T('2026-12-22T16:00:00'), PULSO), null);
  // con pulso cada hora espera al de las 15:00
  assert.equal(salta(m, e, T('2026-12-22T14:00:00'), CADA_HORA), null);
  assert.ok(salta(m, e, T('2026-12-22T15:00:00'), CADA_HORA));
  // una sesión de las 9:30 del lunes se prepara en el pulso de las 8:00, tarde no
  const l = salta(m, ev('2026-12-21T09:30:00'), T('2026-12-21T08:00:00'), PULSO);
  assert.equal(+l.cuando, +T('2026-12-21T08:30:00'));
  // si se creó tarde, salta igual y lo dice
  assert.equal(salta(m, ev('2026-12-22T16:30:00'), T('2026-12-22T16:00:00'), PULSO).tarde, true);
});

test('«el día antes» de un lunes salta el viernes, porque el fin de semana no hay pulso', () => {
  const m = { tipo: 'vispera', dias: 1 }, lunes = ev('2026-12-21T10:00:00', '2026-12-21T11:00:00');
  assert.equal(salta(m, lunes, T('2026-12-17T10:00:00'), PULSO), null);          // jueves: aún queda el viernes
  const v = salta(m, lunes, T('2026-12-18T07:00:00'), PULSO);                      // viernes
  assert.equal(v.adelantada, true);
  const mie = ev('2026-12-23T10:00:00');
  assert.equal(salta(m, mie, T('2026-12-21T12:00:00'), PULSO), null);            // lunes: aún queda el martes
  assert.deepEqual([salta(m, mie, T('2026-12-22T07:00:00'), PULSO).adelantada, salta(m, mie, T('2026-12-22T07:00:00'), PULSO).tarde], [false, false]);
  // con pulso todos los días, el lunes se prepara el domingo
  assert.equal(salta(m, lunes, T('2026-12-19T10:00:00'), CADA_HORA), null);
  assert.ok(salta(m, lunes, T('2026-12-20T10:00:00'), CADA_HORA));
  // creada el mismo día: salta tarde si aún queda un pulso entero; si no, ya no
  assert.equal(salta(m, ev('2026-12-22T18:30:00'), T('2026-12-22T10:00:00'), PULSO).tarde, true);
  assert.equal(salta(m, ev('2026-12-22T10:30:00'), T('2026-12-22T10:00:00'), PULSO), null);
});

test('«acaba» salta en el primer pulso posterior, recupera el fin de semana y no lo de antes de instalarse', () => {
  const m = { tipo: 'despues', minutos: 0 };
  assert.equal(salta(m, ev('2026-12-22T12:00:00', '2026-12-22T13:00:00'), T('2026-12-22T12:30:00'), PULSO), null);
  assert.ok(salta(m, ev('2026-12-22T12:00:00', '2026-12-22T13:00:00'), T('2026-12-22T14:00:00'), PULSO));
  assert.ok(salta(m, ev('2026-12-18T19:30:00', '2026-12-18T22:30:00'), T('2026-12-21T07:00:00'), PULSO));   // viernes noche → lunes
  assert.equal(salta(m, ev('2026-12-15T12:00:00', '2026-12-15T13:00:00'), T('2026-12-22T07:00:00'), PULSO), null);   // hace una semana
  assert.equal(salta(m, ev('2026-12-22T12:00:00', '2026-12-22T13:00:00'), T('2026-12-22T14:00:00'), { ...PULSO, instalado: '2026-12-22T13:30:00+01:00' }), null);
  const sig = { tipo: 'despues', dias: 1 };
  assert.equal(salta(sig, ev('2026-12-22T12:00:00', '2026-12-22T13:00:00'), T('2026-12-22T22:00:00'), PULSO), null);
  assert.ok(salta(sig, ev('2026-12-22T12:00:00', '2026-12-22T13:00:00'), T('2026-12-23T07:00:00'), PULSO));
});

test('«llega algo» y «no contesta en N días»', () => {
  const correo = normalizar({ hilo: 'h1', asunto: 'Factura de diciembre', fecha: 'Tue, 22 Dec 2026 13:10:00 +0100', de: 'Gestoría <a@b.es>' });
  assert.equal(correo.id, 'h1');
  assert.ok(salta({ tipo: 'nuevo' }, correo, T('2026-12-22T14:00:00'), PULSO));
  assert.equal(salta({ tipo: 'nuevo' }, correo, T('2026-12-22T14:00:00'), { ...PULSO, instalado: '2026-12-22T13:30:00+01:00' }), null);
  const chat = normalizar({ chat: 'Ana', ultimo: '2026-12-19T10:00+01:00' });
  assert.equal(salta({ tipo: 'sin_respuesta', minutos: 4320 }, chat, T('2026-12-21T10:00:00'), PULSO), null);   // 2 días
  assert.ok(salta({ tipo: 'sin_respuesta', minutos: 4320 }, chat, T('2026-12-22T10:00:00'), PULSO));            // 3 días
});

test('una receta mal hecha no se guarda', () => {
  assert.ok(validarReceta({ momento: { tipo: 'cuando_sea' }, fuente: 'correo', como: 'x' }).length);
  assert.ok(validarReceta({ momento: { tipo: 'nuevo' } }).length >= 2);
  assert.ok(validarReceta({ momento: { tipo: 'nuevo' }, fuente: 'correo', como: 'x', filtro: { texto: '(' } }).length);
  assert.deepEqual(validarReceta({ momento: { tipo: 'nuevo' }, fuente: 'correo', como: 'Con el conector de Gmail: is:unread newer_than:2d' }), []);
});

// ─── De punta a punta, por la línea de órdenes ───────────────────────────────────────────────────────────────────────
function banco() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'condiciones-'));
  const datos = path.join(dir, 'datos.js');
  const escribe = condiciones => fs.writeFileSync(datos, 'window.PLATAFORMA = ' + JSON.stringify({
    condiciones,
    rutinas: [{ nombre: 'Pulso', evalua_condiciones: true, activa: true }, { nombre: 'Recordatorios', cubre: ['c-hora'], activa: true }],
  }) + ';\n');
  const env = { ...process.env, TZ: 'Europe/Madrid', PLATAFORMA_DATOS: datos, CONDICIONES_ESTADO: path.join(dir, 'estado'), CONDICIONES_AHORA: '2026-12-22T14:00:00+01:00' };
  const corre = (args, extra = {}) => spawnSync(process.execPath, [GUION, ...args], { encoding: 'utf8', env: { ...env, ...extra } });
  return { dir, escribe, corre };
}
const FILAS = [
  { id: 'c-acaba', condicion: 'Acaba una sesión con un cliente', mira: 'Calendario', skill: 'procesar-sesion', accion: 'Procesar la sesión', modo: 'propone', activa: true },
  { id: 'c-hora', condicion: 'Falta una hora para una sesión con un cliente', skill: '', accion: 'Recordatorio', modo: 'automatico', activa: true },
  { id: 'c-factura', condicion: 'cuando me llegue una factura', mira: 'el correo', skill: 'subir-factura', accion: 'Subirla a contabilidad', modo: 'propone', activa: true },
  { id: 'c-apagada', condicion: 'Mañana hay una sesión', activa: false },
];

test('tabla, cumple, apuntar y visto', () => {
  const b = banco(); b.escribe(FILAS);
  assert.equal(b.corre(['pulso', '--horas', PULSO.horas.join(','), '--dias', '1-5', '--instalado', '2026-12-01T00:00:00+01:00']).status, 0);
  const t = JSON.parse(b.corre(['tabla']).stdout);
  assert.equal(t.condiciones.length, 3);
  assert.equal(t.condiciones.find(c => c.id === 'c-hora').cubierta_por, 'Recordatorios');
  assert.equal(t.condiciones.find(c => c.id === 'c-acaba').receta, 'falta');
  assert.equal(t.condiciones.find(c => c.id === 'c-acaba').sobre, 'cliente');
  assert.equal(t.pulso.proximo.slice(0, 16), '2026-12-22T16:00');

  const els = path.join(b.dir, 'eventos.json');
  fs.writeFileSync(els, JSON.stringify([
    { id: 'a', titulo: 'Sesión 3 - Ana', inicio: '2026-12-22T12:00:00+01:00', fin: '2026-12-22T13:00:00+01:00' },
    { id: 'b', titulo: 'Sesión 1 - Luis', inicio: '2026-12-22T15:00:00+01:00', fin: '2026-12-22T16:00:00+01:00' },
  ]));
  let r = JSON.parse(b.corre(['cumple', 'c-acaba', '--elementos', els]).stdout);
  assert.deepEqual(r.saltan.map(s => s.clave), ['c-acaba|a|2026-12-22']);
  assert.equal(b.corre(['visto', 'c-acaba|a|2026-12-22']).status, 1);
  assert.equal(b.corre(['apuntar', 'c-acaba|a|2026-12-22', 'propuesta']).status, 0);
  assert.equal(b.corre(['visto', 'c-acaba|a|2026-12-22']).status, 0);
  r = JSON.parse(b.corre(['cumple', 'c-acaba', '--elementos', els]).stdout);
  assert.equal(r.saltan.length, 0);
  assert.equal(r.ya_tratados, 1);
  // «falta una hora» para la de las 15:00, mirado a las 14:00 con pulso cada dos horas: salta ya, para las 14:00
  r = JSON.parse(b.corre(['cumple', 'c-hora', '--elementos', els]).stdout);
  assert.deepEqual(r.saltan.map(s => [s.id, s.cuando.slice(11, 16)]), [['b', '14:00']]);
});

test('una receta con orden hace que la fila la mire el código; si la frase cambia, hay que releerla', () => {
  const b = banco(); b.escribe(FILAS);
  b.corre(['pulso', '--cada', '60', '--instalado', '2026-12-01T00:00:00+01:00']);
  let p = JSON.parse(b.corre(['pasada']).stdout);
  assert.deepEqual(p.por_leer.map(x => x.id).sort(), ['c-acaba', 'c-factura']);
  assert.deepEqual(p.cubiertas.map(x => x.id), ['c-hora']);

  const fuente = path.join(b.dir, 'correos.mjs');
  fs.writeFileSync(fuente, `console.log(JSON.stringify([
    { hilo: 'h1', asunto: 'Factura F-2026-118', de: 'Gestoría <a@b.es>', fecha: '2026-12-22T13:10:00+01:00' },
    { hilo: 'h2', asunto: 'Oferta de Navidad', de: 'Tienda <t@t.es>', fecha: '2026-12-22T13:20:00+01:00' }]))`);
  const receta = path.join(b.dir, 'receta.json');
  fs.writeFileSync(receta, JSON.stringify({ momento: { tipo: 'nuevo' }, fuente: 'correo', orden: `"${process.execPath}" "${fuente}"`, filtro: { texto: 'factura' }, juicio: '¿Es una factura de un proveedor?' }));
  assert.equal(b.corre(['receta', 'c-factura', '--guardar', receta]).status, 0);
  fs.writeFileSync(receta, JSON.stringify({ momento: { tipo: 'nuevo' }, fuente: 'correo' }));
  assert.equal(b.corre(['receta', 'c-acaba', '--guardar', receta]).status, 2);      // sin «orden» ni «como»: no se guarda

  p = JSON.parse(b.corre(['pasada', '--marcar']).stdout);
  assert.deepEqual(p.saltan.map(s => [s.condicion_id, s.id, s.skill, s.modo]), [['c-factura', 'h1', 'subir-factura', 'propone']]);
  assert.equal(p.fallos.length, 0);

  const otras = FILAS.map(f => (f.id === 'c-factura' ? { ...f, condicion: 'cuando me llegue un presupuesto firmado' } : f));
  b.escribe(otras);
  p = JSON.parse(b.corre(['pasada']).stdout);
  assert.ok(p.por_leer.find(x => x.id === 'c-factura' && /cambiado/.test(x.motivo)));
  assert.match(b.corre(['estado']).stdout, /falta releerla/);
});

test('lo que es horario o encadenado no se trata como condición, y la rutina en pausa no evalúa', () => {
  const b = banco();
  b.escribe([{ id: 'c1', condicion: 'cada lunes a las 9', activa: true }]);
  const p = JSON.parse(b.corre(['pasada']).stdout);
  assert.equal(p.no_son_condiciones[0].es, 'programado');
  fs.writeFileSync(path.join(b.dir, 'datos.js'), 'window.PLATAFORMA = ' + JSON.stringify({ condiciones: FILAS, rutinas: [{ evalua_condiciones: true, activa: false }] }));
  const q = JSON.parse(b.corre(['pasada']).stdout);
  assert.equal(q.rutina_activa, false);
  assert.equal(q.por_leer.length + q.saltan.length, 0);
});
