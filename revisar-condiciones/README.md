# revisar-condiciones

La rutina «por condición» de tu plataforma. Tú escribes en la tabla **Por condición** lo que quieres que pase y cuándo, con tus palabras («un día antes de la reunión con un cliente», «cuando me llegue una factura», «si un cliente no contesta en 3 días»), y esta skill se encarga de comprobarlo cada vez que late tu pulso y de lanzar o proponerte lo que toca.

## Qué necesitas

- La plataforma de 6 Grados instalada (https://github.com/6grados-es/plataforma).
- Node 18 o más (https://nodejs.org).
- Claude Code o Codex en tu ordenador. Mac o Windows.

## Instalarla

Lo normal es pedírselo a tu asistente con el prompt de 6 Grados «Plataforma · Por condición». A mano:

1. Descarga este repositorio (botón verde «Code», «Download ZIP») y extrae el ZIP.
2. Abre una terminal en la carpeta `revisar-condiciones` y lanza:

   ```
   node instalar.mjs
   ```

   Copia la skill a tu carpeta de skills (la de Claude y, si la tienes, la de Codex), pasa sus pruebas y busca tu plataforma. Si no la encuentra: `node instalar.mjs --datos "<ruta de tu datos.js>"`.
3. Reinicia tu asistente y dile: «instala revisar-condiciones». Él la engancha a tu pulso (la tarea que mira tus cosas cada cierto tiempo; si no tienes, crea una sola) y lee las condiciones que ya tengas.

## Usarla

- «Añade una condición: cuando me llegue una factura, súbela a contabilidad.»
- «¿Qué me toca por condición?»
- «¿Por qué no ha saltado la de la víspera de la visita?»

Toda condición empieza en **Me lo propone**: te avisa y tú decides. Solo tú la pasas a **Automático**, en la web. Nada que vaya a un cliente tuyo sale solo.

## Qué hay dentro

- `SKILL.md`: cómo trabaja (la teoría del pulso, la primera lectura de una condición, cómo se instala).
- `scripts/condiciones.mjs`: el motor. Entiende la frase, calcula si salta ahora según el horario de tu pulso y recuerda lo ya tratado. Sin dependencias.
- `scripts/condiciones.test.mjs`: sus pruebas (`node --test scripts/condiciones.test.mjs`). No tocan nada tuyo.
