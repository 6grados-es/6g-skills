---
name: banco-dia
description: Rutina diaria del banco de horas de 6 Grados. Cuenta cuántas horas ha ahorrado Claude cada día terminado, chat por chat, y lo envía al banco de 6 Grados sin preguntar nada. Junta lo que apuntaron los chats al pulsar «Cerrar chat», describe ella los chats que se trabajaron y no se cerraron (sin tocarlos), no cuenta nada dos veces y se pone al día de los días que falten si el ordenador estuvo apagado. Úsala SIEMPRE que la lance la tarea programada «Banco de horas diario», o que digan «pasa el banco de horas», «banco del día», «cuenta las horas de ayer», «ponte al día con el banco», «/banco-dia» o «/cerrar-chat:banco-dia». No es el cálculo hacia atrás de una sesión con 6 Grados (eso es el prompt «Tu banco de horas»).
---

# banco-dia

Cada día, esta rutina deja contado en el banco de horas de 6 Grados lo que Claude le ahorró a la persona, chat por chat. Suele correr sola, como tarea programada, sin nadie delante: **no preguntes nada** y no pidas permiso. Lo que no sepas, lo estimas por lo bajo con confianza «baja» y lo apuntas en `preguntas` para la próxima sesión con 6 Grados. Siempre tiene que salir algo.

Habla en el idioma de la persona (en español, sin anglicismos).

**Carpeta:** `banco-horas` en la carpeta de usuario (`~/banco-horas`; en Windows `%USERPROFILE%\banco-horas`). Si no existe, la persona no tiene el banco instalado: termina con una línea que lo diga. Dentro están `config.json` (dirección del banco y desde cuándo contar), `clave` (la clave del banco: **nunca la leas en voz alta, ni la imprimas, ni la copies a otro sitio**; solo la usa el guion), `registro.jsonl` (lo que apuntó cada chat al cerrarse), `estado.json` (qué días y chats ya se enviaron) y `dias/` (un JSON y un .md por día).

**Guiones:** están junto a esta skill, en `scripts/` (`banco.mjs`, `medir.mjs` y `medir.py`). Ejecútalos con su ruta completa desde la carpeta `banco-horas`. Si no hay Node, usa `medir.py` con `python3` (en Windows `py`) para medir y sigue el resto a mano con las mismas reglas.

## 1. ¿Qué días faltan?

```
node <scripts>/banco.mjs primer-dia
```

Da el primer día que hay que contar, o `nada`. Con `nada`, termina en una línea («Banco de horas al día»). Nunca se cuenta el día de hoy: solo días terminados, porque la persona puede seguir trabajando hasta la noche. Si el ordenador estuvo cerrado varios días, aquí salen todos (hasta 29 días atrás, lo que guarda Claude).

## 2. Medir

```
node <scripts>/medir.mjs --desde <primer día> --salida medida.json --detalle detalle.json
node <scripts>/banco.mjs pendientes --medida medida.json --desde <primer día>
```

`pendientes` escribe `trabajo.json`: una entrada por chat y día con sus minutos medidos, sus métricas (`metricas`: tiempo de la persona, de Claude trabajando solo, mensajes, caracteres y palabras que escribió, primera y última hora, horas del día, herramientas, ficheros…), lo que ya se contó de ese chat en días anteriores (`ya_contado_antes`) y si ya trae la descripción de su cierre (`cierre`) o hay que describirlo (`describir: true`). Si dice que ya hay una pasada en marcha, termina sin hacer nada.

## 3. Describir los chats que no se cerraron

Para cada entrada con `describir: true`, escribe tú sus filas. Es un chat que la persona trabajó ese día y no cerró: **no lo toques** (ni título, ni sección, ni archivar, ni escribirle). Solo lo cuentas.

Para saber de qué iba, usa `detalle.json` (el arranque de los mensajes de la persona y los ficheros que más escribió), el título, las carpetas escritas y las skills. Si hace falta, abre los ficheros que salieron para contar unidades (diapositivas, correos, páginas). Nunca copies texto de los chats a ningún fichero, y nada de claves, contraseñas, datos bancarios o de salud.

Las reglas para contar (mecanismos A, B, C, D y P, tarifas sin IA, topes) están en `references/reglas.md`: léelas antes de la primera fila. Lo más importante:
- Cada fila es de un día y solo cuenta **lo que salió ese día**. Lo que está en `ya_contado_antes` ya está contado: si el chat siguió con lo mismo, cuenta solo lo nuevo.
- Si un chat hizo varias cosas, varias filas con `parte` (fracciones que suman 1).
- `sin_ia_h` en horas, una sola cifra (un profesional competente que ya sabe hacerlo), por el resultado, estimado paso a paso como lo presupuestaría un profesional de ese oficio; las tarifas de `reglas.md` son una orientación, no una tabla cerrada. Nunca como múltiplo del rato con Claude.
- `sistemas`: las skills o apps de la persona que trabajaron en la fila (salen de `skills` en `trabajo.json`): el principal primero; si varios trabajaron, `pesos` con la fracción de cada uno (`{"Skill de decks": 0.7, "WhatsApp": 0.3}`, suman 1; sin `pesos`, todo el ahorro de la fila va al primero). Si una hizo el trabajo principal, la fila es D.
- Las sesiones automáticas de `trabajo.json` (`automaticas`) son usos D solo si dejaron un resultado con fecha de ese día (un fichero, un correo, una fila). Sin evidencia, nada.

Escribe `descripciones.json`:
```json
{"sesiones": [{"sesion": "<id>", "dia": "AAAA-MM-DD", "filas": [{"parte": 1, "que_se_hizo": "...", "mecanismo": "A", "actividad": "...", "sin_ia_h": 1, "supuesto": "6 correos × 10 min", "confianza": "media", "perfil": "Asistente y administración", "sistemas": [], "pesos": {}}]}],
 "usos": [{"dia": "AAAA-MM-DD", "sistema": "...", "unidad": "...", "antes_min": 30, "despues_min": 0, "usos": 1, "evidencia": "..."}],
 "preguntas": ["..."]}
```
Las entradas que ya traen `cierre` no se describen: manda lo que escribió el chat al cerrarse.

## 4. Montar y enviar

```
node <scripts>/banco.mjs montar
node <scripts>/banco.mjs enviar
```

`montar` pone los minutos (siempre los medidos, por la parte de cada fila), escribe `dias/<día>.json` y `dias/<día>.md`, apunta en `registro.jsonl` lo que describiste (fuente «rutina») y deja `envio.json`. `enviar` lo manda al banco. El banco guarda cada fila por chat y día y la reemplaza si llega otra vez: reenviar no suma. Si falla por algo que se arregla esperando (sin internet, servidor caído), queda en `cola/` y se manda en la siguiente pasada. Si el banco lo rechaza (una respuesta 4xx o con `reintentar:false`: el JSON no vale, la clave no vale…), `enviar` NO lo reintenta: el lote pasa de `cola/` a `rechazados/` con su motivo (`<lote>.motivo.json`) y lo dice. Si el motivo son las filas que acabas de describir, corrige `descripciones.json` y repite `montar` y `enviar` una sola vez; no devuelvas nada de `rechazados/` a `cola/` sin haber arreglado la causa. No lo reintentes en bucle.

Al acabar borra `detalle.json`, `medida.json`, `trabajo.json` y `descripciones.json`.

## 5. Cierre

Una o dos líneas: qué días se contaron, cuántos chats (y cuántos sin cerrar), las horas con Claude y las ahorradas, y si algo quedó en cola o el banco lo rechazó (con el motivo, en una frase). Nada más: nadie lo está leyendo en directo.
