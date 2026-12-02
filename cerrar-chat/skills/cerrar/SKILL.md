---
name: cerrar
description: Cierra el chat en el que estás. Primero saca el chat de la sección ACTIVOS de la barra lateral (le quita la ⭐ o el 👁 del título y lo devuelve a su sección o a su día); después guarda lo aprendido en el cerebro (fichas) o en la memoria de Claude y lo sube a GitHub si esa carpeta se sincroniza, saca de ACTIVOS, sin archivarlas, las subsesiones que este chat lanzó y ya terminaron y acaba con los pendientes numerados. Úsala SIEMPRE que se pulse el botón «Cerrar chat», o que digan «cerrar», «cierra», «cierra el chat», «he terminado», «listo, ciérralo», «vuelve a tu sección», «/cerrar» o «/cerrar-chat:cerrar», aunque no nombren la skill. No archiva ningún chat ni escribe nota de cierre.
---

# cerrar

Cerrar un chat es dejar guardado lo que se ha aprendido en él y sacarlo de la sección ACTIVOS, donde están los chats que se tienen entre manos. Nada más: el chat no se archiva, se queda en la lista por días (en Hoy, si es de hoy) para poder volver a él, y no se escribe ningún informe.

Habla en el idioma del usuario (en español, sin anglicismos, si te escribe en español).

## 0. ¿Hay una versión propia en esta carpeta?

Si la carpeta de trabajo tiene su propia skill de cerrar (`.claude/skills/c-cerrar/SKILL.md`), léela y sigue esa en lugar de esta: es la que conoce las reglas de ese cerebro. Esta skill es la versión general, para cualquier ordenador.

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

## 3. Subsesiones

Si este chat lanzó otras sesiones (`list_sessions` con `linked: true`), saca de ACTIVOS las que ya terminaron sin dejar nada que revisar, SIN archivarlas: `detach_session` con su id, quítale la marca al título si aún la tiene y `move_sessions` con `section_id="sessions"`. Las que siguen trabajando o tienen 👁 se dejan como están y se nombran en el cierre. Un chat fijo (un capturador, un chat de tareas varias) no se toca.

## 4. Cierre

En pocas líneas:
- qué ha quedado guardado y dónde (y si se subió a GitHub);
- si hay pendientes, numerados;
- qué subsesiones siguen trabajando, si hay.

Sin resúmenes largos del chat ni explicaciones de cómo se ha cerrado.
