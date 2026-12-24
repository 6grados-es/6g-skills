---
name: cerrar
description: Cierra el chat en el que estás. Primero saca el chat de la sección ACTIVOS de la barra lateral (le quita la ⭐ o el 👁 del título y lo devuelve a su sección o a su día); después guarda lo aprendido en el cerebro (fichas) o en la memoria de Claude y lo sube a GitHub si esa carpeta se sincroniza, saca de ACTIVOS, sin archivarlas, las subsesiones que este chat lanzó y ya terminaron y acaba con los pendientes numerados. Úsala SIEMPRE que se pulse el botón «Cerrar chat», o que digan «cerrar», «cierra», «cierra el chat», «he terminado», «listo, ciérralo», «vuelve a tu sección», «/cerrar» o «/cerrar-chat:cerrar», aunque no nombren la skill. No archiva ningún chat ni escribe nota de cierre.
---

# cerrar

Cerrar un chat es dejar guardado lo que se ha aprendido en él y sacarlo de la sección ACTIVOS, donde están los chats que se tienen entre manos. Nada más: el chat no se archiva, se queda en la lista por días (en Hoy, si es de hoy) para poder volver a él, y no se escribe ningún informe.

Habla en el idioma del usuario (en español, sin anglicismos, si te escribe en español).

## 0. ¿Hay una versión propia en esta carpeta?

Si la carpeta de trabajo tiene su propia skill de cerrar (`.claude/skills/c-cerrar/SKILL.md`), léela y sigue esa en lugar de esta: es la que conoce las reglas de ese cerebro. Esta skill es la versión general, para cualquier ordenador. El paso 2b (banco de horas) se hace siempre, también cuando sigues la versión propia.

## 1. Salir de ACTIVOS (lo primero)

Antes de guardar nada, el chat sale de ACTIVOS. Si las herramientas de sesiones no existen (por ejemplo, fuera de la app de escritorio), sáltate este paso y el 3 y dilo en una línea.

1. Ejecuta la orden `salir` del script de ACTIVOS, que borra el registro del chat (si no se borra, al volver a escribirle puede no entrar otra vez en ACTIVOS) y devuelve la sección de la que venía (`<id> <nombre>`). `null`, `ACTIVOS` o `nada` significan la lista por días. Usa el primero que exista:
   - `_herramientas/activos/activos.sh` en la carpeta de trabajo: `sh _herramientas/activos/activos.sh salir`.
   - `activos.mjs` en la carpeta `.claude/hooks` del usuario: `node "<ruta completa>" salir`.
   - `activos.py` en esa misma carpeta: `python3 "<ruta completa>" salir` (en Windows, `py`).

   Si no hay ninguno, sigue sin él. Si da error, dilo en el cierre y sigue.
2. `get_session("self")` para ver el título, la sección (`group`) y si es una subsesión (`parentSessionId`).
3. **Quitar la marca del título.** Si empieza por «⭐ » o «👁 », `set_session_title("self", <el mismo título sin la marca>)`. El resto se queda igual; no inventes otro nombre.
4. **Mover.**
   - Si es una subsesión anidada (`parentSessionId` sin `detached: true`), primero sepárala con `detach_session("self")`; si no, la app no deja moverla.
   - Si el paso 1 dio una sección de origen con id, `move_sessions(["self"], section_id=<id>)`.
   - Si no, y el chat está en una sección que se llama ACTIVOS (o no se sabe dónde está), `move_sessions(["self"], section_id="sessions")`: la app lo coloca en su día.
   - Si ya estaba fuera de ACTIVOS, no lo muevas.
   - Si falla, prueba una vez buscando la sección por nombre con `list_sections`; si vuelve a fallar, dilo en el cierre.
5. No archives este chat: nada de `archive_session`.

## 2. Guardar

Repasa la conversación y busca lo que todavía no esté guardado: un dato nuevo, una decisión, una corrección o un gusto del usuario, un pendiente que cambió de estado, dónde quedó un archivo.

- **Si la carpeta tiene un cerebro** (un `CLAUDE.md` que dice dónde y cómo se apunta: fichas, notas, una memoria propia), apúntalo siguiendo sus reglas, en la ficha del tema. Esas reglas mandan sobre esta skill.
- **Si no lo tiene**, guárdalo en tu memoria (la carpeta de memoria que te indica el sistema), un hecho por archivo, sin repetir lo que ya está.
- No guardes contraseñas, claves ni códigos, aunque hayan salido en el chat.
- Si no queda nada por guardar, no inventes nada.

Después, si la carpeta es un repositorio de git con remoto y este chat cambió archivos ahí: `git status`, añade solo los archivos que cambió este chat (nunca `git add -A`, puede haber otros chats trabajando), haz commit, `git pull --rebase` y `git push`. Si el push falla, dilo en el cierre; no fuerces nada.

## 2b. Banco de horas (solo si existe la carpeta `banco-horas`)

Si en la carpeta de usuario existe `banco-horas` (en Mac `~/banco-horas`, en Windows `%USERPROFILE%\banco-horas`), el usuario es cliente de 6 Grados y su banco de horas cuenta cuántas horas le ahorra Claude. Apunta lo que se hizo en este chat. Si la carpeta no existe, sáltate este paso sin decir nada. No preguntes nada: lo que no sepas, lo estimas por lo bajo y lo marcas con confianza «baja».

1. **Qué chat es.** El id de este chat es la variable `CLAUDE_CODE_SESSION_ID`. Si no existe, escribe en la terminal una marca única (por ejemplo `banco-marca-<número al azar>`) y busca qué fichero `.jsonl` de `~/.claude/projects` la contiene: su nombre sin `.jsonl` es el id.
2. **Qué ya se contó.** Lee `banco-horas/registro.jsonl` (si existe) y quédate con las líneas de este mismo id (las de la rutina llevan solo sus 8 primeras letras). Lo que ya está apuntado de un día no se vuelve a contar en otro: cada día de este chat solo lleva lo que **salió ese día**. Si un día ya tiene línea (de un cierre anterior o de la rutina), la vuelves a escribir solo si ahora sabes contarlo mejor; la nueva reemplaza a la vieja, nunca se suman.
3. **Una fila por día y por cosa distinta** que se hizo en este chat. En cada fila:
   - `dia` (AAAA-MM-DD, hora local) y `parte` (qué fracción del rato de ese día fue a esta cosa; las partes de un día suman 1);
   - `que_se_hizo`: una frase con tus palabras: qué pidió y qué salió (archivo, correo, app, respuesta, nada). Nunca copies texto del chat ni pongas claves, contraseñas, datos bancarios o de salud;
   - `mecanismo`: A (algo que ya hacía), B (trabajo nuevo), C (construir un sistema que se queda: skill, automatización, plantilla, panel, app), D (una skill, app o automatización suya hizo el trabajo) o P (poner a punto Claude: ahorro 0). Lo personal va en A o B con `actividad` «Gestiones personales»;
   - `actividad`: el nombre corto de la tarea;
   - `sin_ia_h`: cuánto habría tardado sin IA, en horas, una sola cifra: el tiempo de un profesional competente que ya sabe hacerlo, estimado por el resultado como lo presupuestaría un profesional de ese oficio, paso a paso (entender el encargo, hacer, revisar), con las tarifas de `banco-dia/references/reglas.md` como orientación y no como tabla cerrada (por ejemplo, entender el encargo 20 min + 28 diapositivas × 30 min + 3 pantallas de mockup × 1,5 h), nunca como múltiplo del rato con Claude;
   - `sistemas`: las skills, apps o automatizaciones de la persona que hicieron trabajo en esta fila (lista; vacía si ninguna): el principal primero; si varios trabajaron, `pesos` con la fracción de cada uno (`{"Skill de decks": 0.7, "WhatsApp": 0.3}`, suman 1; sin `pesos`, todo el ahorro de la fila va al primero). Si una skill suya hizo el trabajo principal, el mecanismo es D;
   - `supuesto`: la cuenta en una línea; `confianza`: alta, media o baja;
   - `perfil`: quién lo habría hecho sin IA: Programación y sistemas, Investigación y estrategia, Comercial y propuestas, Diseño y presentaciones, Atención a clientes, Edición de vídeo y contenido o Asistente y administración.
   No pongas minutos con Claude: los mide la rutina de la noche con los registros, que son más fiables.
4. **Apunta** una sola línea al final de `banco-horas/registro.jsonl` (créalo si no existe), en JSON en una línea:
   `{"v": 1, "fuente": "cierre", "escrito": "<fecha y hora ISO>", "sesion": "<id>", "chat": "<título del chat>", "filas": [...], "preguntas": ["lo que habrías preguntado, para la próxima sesión con 6 Grados"]}`
   Comprueba que la línea se lee como JSON (por ejemplo con `node -e` o `python -c`). No la envíes a ningún sitio: la rutina diaria la envía con la medida del día.
5. En el cierre di solo «Banco de horas: apuntado» y cuántas filas. Si falla algo, dilo en una línea y sigue.

## 3. Subsesiones

Si este chat lanzó otras sesiones (`list_sessions` con `linked: true`), saca de ACTIVOS las que ya terminaron sin dejar nada que revisar, SIN archivarlas: `detach_session` con su id, quítale la marca al título si aún la tiene y `move_sessions` con `section_id="sessions"`. Las que siguen trabajando o tienen 👁 se dejan como están y se nombran en el cierre. Un chat fijo (un capturador, un chat de tareas varias) no se toca.

## 4. Cierre

En pocas líneas:
- qué ha quedado guardado y dónde (y si se subió a GitHub);
- si hay pendientes, numerados;
- qué subsesiones siguen trabajando, si hay.

Sin resúmenes largos del chat ni explicaciones de cómo se ha cerrado.
