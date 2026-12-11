// Plazos y finales de la vinculación, con un reloj de mentira. Nada de esto abre WhatsApp.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearVinculacion, destinoSesion, escaneado, motivoCierre, opcionesNavegador, PLAZOS, SALIDA } from '../lib/vinculacion.mjs';

const MIN = 60 * 1000;
function montar(plazos) {
  let ahora = 0, id = 0; const cola = new Map(); const finales = []; const fases = [];
  const v = crearVinculacion({
    plazos, alTerminar: (f) => finales.push({ ...f, en: ahora }), alCambiar: (f) => fases.push(f),
    poner: (fn, ms) => { cola.set(++id, { fn, en: ahora + ms }); return id; }, quitar: (i) => cola.delete(i),
  });
  const avanzar = (ms) => {
    const hasta = ahora + ms;
    for (;;) {
      const sig = [...cola].filter(([, t]) => t.en <= hasta).sort((a, b) => a[1].en - b[1].en)[0];
      if (!sig) break;
      cola.delete(sig[0]); ahora = sig[1].en; sig[1].fn();
    }
    ahora = hasta;
  };
  return { v, avanzar, finales, fases, pendientes: () => cola.size };
}

test('el fallo de la 2.4.0: un QR escaneado al final del plazo ya no se corta a medio sincronizar', () => {
  const { v, avanzar, finales } = montar();
  v.qr(); avanzar(PLAZOS.qr - 1000); v.escaneado(); avanzar(10 * MIN);
  assert.deepEqual(finales, []);
  v.autenticado(); v.listo();
  assert.equal(finales.length, 1);
  assert.equal(finales[0].salida, SALIDA.vinculado);
});

test('el plazo del QR cuenta desde el primer QR, no desde el arranque, y los QR siguientes no lo alargan', () => {
  const { v, avanzar, finales } = montar();
  avanzar(4 * MIN); v.qr(); avanzar(9 * MIN);
  assert.deepEqual(finales, []);
  assert.equal(v.qr(), true); avanzar(1 * MIN);
  assert.equal(finales[0].salida, SALIDA.sinEscanear);
  assert.equal(finales[0].en, 14 * MIN);
});

test('cada fase tiene su tope: arranque sin QR, sincronización que no acaba, ready que no llega', () => {
  const a = montar(); a.avanzar(PLAZOS.arranque);
  assert.equal(a.finales[0].salida, SALIDA.arranque);
  const b = montar(); b.v.qr(); b.v.escaneado(); b.avanzar(PLAZOS.sincronizar);
  assert.deepEqual([b.finales[0].salida, b.finales[0].fase], [SALIDA.sinTerminar, 'sincronizando']);
  const c = montar(); c.v.qr(); c.v.escaneado(); c.v.autenticado(); c.avanzar(PLAZOS.listo);
  assert.deepEqual([c.finales[0].salida, c.finales[0].fase], [SALIDA.vinculado, 'vinculado']);
});

test('si WhatsApp cierra la sesión se para: ni otro QR ni un segundo final', () => {
  const { v, avanzar, finales, pendientes } = montar();
  v.qr(); v.escaneado();
  v.cerrada('https://web.whatsapp.com/?post_logout=1&logout_reason=2');
  assert.equal(finales[0].salida, SALIDA.cerrada);
  assert.equal(finales[0].motivo.codigo, '2');
  assert.equal(v.qr(), false);
  v.autenticado(); v.listo(); avanzar(60 * MIN);
  assert.equal(finales.length, 1);
  assert.equal(pendientes(), 0);
});

test('tras el escaneo no se enseña otro QR, y avisar dos veces del escaneo no alarga el plazo', () => {
  const { v, avanzar, finales, fases } = montar();
  assert.equal(v.qr(), true); v.escaneado();
  assert.equal(v.qr(), false);
  avanzar(PLAZOS.sincronizar - 1000); v.escaneado(); avanzar(1000);
  assert.equal(finales[0].salida, SALIDA.sinTerminar);
  assert.deepEqual(fases, ['esperando', 'sincronizando']);
});

test('el motivo del cierre sale de la dirección y no arrastra nada más de ella', () => {
  assert.deepEqual(motivoCierre('https://web.whatsapp.com/?post_logout=1&logout_reason=2&x=secreto'), { codigo: '2', texto: 'se agotó el tiempo de la sincronización inicial del historial' });
  assert.deepEqual(motivoCierre('https://web.whatsapp.com/?post_logout=1&logout_reason=77'), { codigo: '77', texto: 'motivo desconocido' });
  for (const u of ['https://web.whatsapp.com/?post_logout=1', 'https://web.whatsapp.com/?logout_reason=abc', null, undefined, '']) assert.equal(motivoCierre(u).codigo, null);
});

test('qué cuenta como escaneado: una cuenta o el socket conectado; los estados de antes del QR, no', () => {
  assert.equal(escaneado({ cuenta: true, estado: 'OPENING' }), true);
  assert.equal(escaneado({ cuenta: false, estado: 'CONNECTED' }), true);
  for (const estado of ['UNPAIRED', 'UNPAIRED_IDLE', 'OPENING', 'PAIRING', 'UNLAUNCHED', 'TIMEOUT', null]) assert.equal(escaneado({ cuenta: false, estado }), false);
  assert.equal(escaneado(), false);
});

test('la carpeta de sesión: se guarda solo si quedó vinculada, se aparta si se escaneó y se borra si nadie escaneó', () => {
  assert.equal(destinoSesion({ salida: SALIDA.vinculado, fase: 'vinculado' }), 'guardar');
  assert.equal(destinoSesion({ salida: SALIDA.vinculado, fase: 'esperando' }), 'borrar');       // --solo-qr
  assert.equal(destinoSesion({ salida: SALIDA.sinEscanear, fase: 'esperando' }), 'borrar');
  assert.equal(destinoSesion({ salida: SALIDA.arranque, fase: 'arrancando' }), 'borrar');
  assert.equal(destinoSesion({ salida: SALIDA.sinTerminar, fase: 'sincronizando' }), 'apartar');
  for (const fase of ['esperando', 'sincronizando', 'vinculado']) assert.equal(destinoSesion({ salida: SALIDA.cerrada, fase }), 'apartar');
});

test('Chrome y WhatsApp Web tienen 2 minutos para abrir, dentro del plazo de arranque', () => {
  const o = opcionesNavegador();
  assert.equal(o.puppeteer.timeout, 2 * MIN);       // «Timed out… WS endpoint» salía a los 30 s
  assert.equal(o.authTimeoutMs, 2 * MIN);
  assert.ok(o.puppeteer.timeout + o.authTimeoutMs < PLAZOS.arranque);
});

test('los finales tras un escaneo no comparten número con los del lector, que aconsejan reintentar', () => {
  assert.deepEqual([SALIDA.cerrada, SALIDA.sinTerminar], [16, 17]);
});
