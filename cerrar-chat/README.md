# cerrar-chat

Mod de Claude Code (app de escritorio) con dos piezas:

- **Botón «Cerrar chat»** encima del cuadro de escribir, en todos los chats. Al pulsarlo lanza la skill «cerrar» en ese chat, sin teclear nada.
- **Skill «cerrar»** (`skills/cerrar/SKILL.md`): guarda lo aprendido en el cerebro (o en la memoria de Claude) y lo sube a GitHub si la carpeta se sincroniza, saca de ACTIVOS sin archivarlas las subsesiones terminadas, quita la ⭐ o el 👁 del título y saca el chat de la sección ACTIVOS. También se lanza escribiendo «cerrar» o `/cerrar-chat:cerrar`.

Si la carpeta tiene su propia skill `c-cerrar`, la skill «cerrar» sigue esa.
