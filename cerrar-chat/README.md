# cerrar-chat

Mod de Claude Code (app de escritorio) con dos piezas:

- **Botón «Cerrar chat»** encima del cuadro de escribir, en todos los chats. Al pulsarlo lanza la skill «cerrar» en ese chat, sin teclear nada.
- **Skill «cerrar»** (`skills/cerrar/SKILL.md`): guarda lo aprendido en el cerebro (o en la memoria de Claude) y lo sube a GitHub si la carpeta se sincroniza, saca de ACTIVOS sin archivarlas las subsesiones terminadas, quita la ⭐ o el 👁 del título y saca el chat de la sección ACTIVOS. También se lanza escribiendo «cerrar» o `/cerrar-chat:cerrar`.

Si la carpeta tiene su propia skill `c-cerrar`, la skill «cerrar» sigue esa.

## Banco de horas (desde la 0.3.0)

- **Al cerrar**, si existe la carpeta `~/banco-horas` (la crea el mensaje de instalación del banco diario), la skill «cerrar» apunta en `registro.jsonl` qué se hizo en el chat cada día, con su mecanismo y lo que habría costado sin IA. No mide minutos ni envía nada.
- **Skill «banco-dia»** (`skills/banco-dia/`): la rutina diaria que lanza la tarea programada «Banco de horas diario». Desde la 0.4.0, en una sola pasada: `scripts/banco.mjs preparar` mide los días terminados que falten y deja un fichero; Claude lo lee y escribe la estimación; `banco.mjs cerrar` hace las cuentas, guarda cada día y lo envía.
- **Aguanta un apagado, un corte o estar sin internet**: un día está contado si existe su fichero, cada paso deja su resultado y al volver sigue desde el último; lo que no se pudo enviar sale en la siguiente pasada. Tope: 29 días atrás, lo que guarda Claude.
- **Sin duplicados**: todo va por (chat, día); solo se cuentan días terminados; el servidor reemplaza al reenviar; la descripción de un cierre gana a la de la rutina y nunca al revés; los minutos salen siempre de la medida.
- **Hace falta Node 18 o más.** `scripts/medir.mjs` y `scripts/pasada.mjs` son copia exacta de `medir-v5.mjs` y `pasada.mjs` de la plataforma de clientes, y `references/reglas.md` sale del prompt «Tu banco de horas» con su guion: si cambian allí, se copian aquí.
- **Pruebas**: `node cerrar-chat/tests/banco-dia.mjs` (chats inventados y un banco de mentira; no toca `~/banco-horas` ni internet).
