# 6g-skills

Skills de Claude de 6 Grados, instalables por el equipo y los clientes. Cada carpeta es una skill con su `SKILL.md`.

## Skills

| Carpeta | Qué hace |
|---|---|
| [`cerebro/`](cerebro/) | El instalador del cerebro: la carpeta donde Claude guarda lo que aprende de ti y de tu trabajo. Un instalador para Mac (`instalar-mac.sh`) y otro para Windows (`instalar-windows.ps1`): una línea en la terminal y deja la carpeta «Cerebro» en tu nube. No es una skill: no se copia a `~/.claude/skills/`. Pasos en su `README.md`. |
| [`edicion/`](edicion/) | El instalador de la app de edición de vídeo de 6 Grados (cortar y editar tus vídeos de redes con Claude). Uno para Mac (`instalar-mac.sh`) y otro para Windows (`instalar-windows.ps1`): una línea en la terminal, y la misma línea la pone al día sin tocar tus vídeos. La app es privada: hace falta una cuenta de GitHub con acceso (se pide a hola@6grados.es). No es una skill. Pasos en su `README.md`. |
| [`whatsapp/`](whatsapp/) | Lee chats y grupos de tu WhatsApp (enteros o desde una fecha), busca por nombre o por número, descarga documentos, fotos y audios, transcribe notas de voz, recuerda quién es quién (personas frecuentes) y deja mensajes escritos y abiertos en la app para que los envíes tú. Nunca envía ni marca como leído. Funciona en Windows y Mac. Antes se llamaba `whatsapp-borrador` (el modo borrador sigue dentro y no necesita enlazar nada). |
| [`6g-reuniones/`](6g-reuniones/) | **Solo equipo.** El conector con Claude de las reuniones de 6 Grados (producto, redes, daily, weekly): «añade un tema a la reunión», «añade un punto de informar», «apunta un siguiente paso», «marca como hecho X», «qué to-dos tengo», «crea la reunión de producto de hoy». Mismo formato que la web Reuniones (Revisar · Informar · Temas · Siguientes pasos, líneas `Nombre - …` de 15 palabras como máximo). Desde el 15-nov-2026 las reuniones viven en la base propia de la web Reuniones, **ya no en Notion**: no hace falta el conector de Notion. Necesita clonar el repo privado `6grados-es/6g-reuniones` (trae el comando que usa la skill) y conectar tu ordenador una vez en Reuniones → Ajustes → «Conectar Claude». Pasos: `skill/README.md` de ese repo. |
| [`6g-plaud/`](6g-plaud/) | **Solo equipo.** Saca la transcripción literal de una reunión de la grabadora Plaud (cuenta del equipo) y pone nombre a cada hablante. La usa `6g-reuniones`. |
| [`analisis-sistemico/`](analisis-sistemico/) | Cuando Claude se equivoca, averigua por qué y lo arregla de raíz en tu cerebro (una ficha, una regla o una skill) para que no vuelva a pasar. Skill sencilla: copia la carpeta a tu carpeta de skills. |
| [`alta-proceso/`](alta-proceso/) | Da de alta un proceso de trabajo en «Mis procesos» de tu plataforma: le cuentas cómo trabajas (o le pasas una hoja, un organigrama o tus notas), te hace pocas preguntas y lo deja paso a paso, con qué hace Claude, qué haces tú, qué pone en marcha cada paso y en qué paso está cada caso. |
| [`crear-skill-desde-video/`](crear-skill-desde-video/) | Convierte un vídeo de pantalla en el que explicas un proceso en una guía visual paso a paso (capturas con el clic marcado, datos personales difuminados) y en el borrador de la skill de ese proceso. Transcribe en local con faster-whisper. Necesita ffmpeg, Python y `pip install faster-whisper pillow numpy` (pasos para Windows en `INSTALAR-WINDOWS.md`). Borrador: probado con un vídeo de prueba. |

## Cómo instalar una skill

Hace falta **Claude Code** en tu ordenador (aplicación de escritorio o terminal). Estas skills no funcionan en la web de claude.ai.

**Skills sencillas (solo un `SKILL.md`)**: copia la carpeta dentro de la carpeta de skills de Claude y reinicia Claude.

- Mac: `~/.claude/skills/`
- Windows: `%USERPROFILE%\.claude\skills\` (por ejemplo `C:\Users\TU_USUARIO\.claude\skills\`)

**Skills con código, como `whatsapp`**: llevan un instalador que lo deja todo listo.

1. Instala Node.js (versión LTS) desde https://nodejs.org.
2. Descarga este repositorio: botón verde «Code», «Download ZIP», y extrae el ZIP (no hace falta git).
3. Abre una terminal dentro de la carpeta de la skill (en Windows, en el Explorador: clic derecho, «Abrir en Terminal») y lanza:

   ```
   node instalar.mjs
   ```

4. Reinicia Claude Code. Para comprobarlo, pídele lo que dice la descripción de la skill (por ejemplo, «ábreme un WhatsApp para…»).

Cada skill con código trae su propio `README.md` con los pasos para una persona no técnica.

## Cómo añadir una skill

Una carpeta nueva con su `SKILL.md` (nombre igual que la carpeta, descripción que diga cuándo usarla). Sin datos personales de nadie: ni números, ni claves, ni sesiones, ni nombres de clientes. El `.gitignore` excluye lo habitual (`node_modules`, sesiones, `personas-frecuentes.json`, `claves.env`, `.env`), pero se revisa a mano antes de cada subida.
