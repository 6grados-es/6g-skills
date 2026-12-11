# Skill «whatsapp» (versión 2.5.0)

Con esta skill, Claude puede trabajar con tu WhatsApp:

- **Leer** un chat o un grupo entero, o desde una fecha.
- **Repasar las últimas 24 horas** (o las que digas): qué chats se han movido, cuáles tienes sin contestar y qué dicen sus audios.
- **Buscar** a una persona o un grupo por nombre o por número de teléfono.
- **Descargar** documentos, fotos, vídeos y audios que te hayan mandado.
- **Transcribir** las notas de voz y los audios.
- **Dejarte un mensaje escrito** y abierto en la app de WhatsApp, con el contacto ya puesto, para que lo envíes tú. Si hay dos personas con ese nombre, te pregunta cuál.
- **Recordar quién es quién** (qué número es cada persona) en un fichero que solo vive en tu ordenador.

Lo que **nunca** hace: enviar mensajes por su cuenta, marcar nada como leído, ni leer chats que no le pidas. Antes de leer, conviene que sepas dos cosas, que están explicadas más abajo: el riesgo de usar una herramienta no oficial y que los audios se transcriben en tu propio ordenador (solo salen fuera si tú eliges un servicio externo).

> Funciona en **Claude Code** (la aplicación de escritorio o la terminal) instalado en tu ordenador. No funciona en la web de claude.ai, porque esa corre en la nube y no ve tu WhatsApp.

## Instalar (Windows)

1. **Instala Node.js.** Entra en https://nodejs.org, descarga la versión «LTS» y ábrela. Siguiente, siguiente, siguiente.
2. **Descarga esta skill.** En https://github.com/6grados-es/6g-skills pulsa el botón verde «Code» y «Download ZIP». Haz clic derecho sobre el ZIP descargado y «Extraer todo».
3. **Abre una terminal en la carpeta `whatsapp`** (dentro de la carpeta extraída, `6g-skills-main`). En el Explorador, entra en `whatsapp`, haz clic derecho en un hueco y elige «Abrir en Terminal».
4. Escribe esto y pulsa Intro (tarda unos minutos la primera vez; descarga un Chrome para WhatsApp Web):

   ```
   node instalar.mjs
   ```

   Al final debe decir «Instalada». Si dice que falta algo, te indica el qué.
5. **Reinicia Claude Code.** Para comprobarlo, pídele: «Ábreme un WhatsApp para 600111222 diciendo hola». Te abrirá la app con el mensaje escrito; el envío lo pulsas tú.

En Mac es igual (Terminal en vez de PowerShell). La skill queda en `~\.claude\skills\whatsapp` (en Windows, `C:\Users\TU_USUARIO\.claude\skills\whatsapp`).

## Enlazar tu WhatsApp (solo si quieres que Claude lea chats)

**Léelo antes.** La skill entra en tu WhatsApp como un «dispositivo vinculado», igual que WhatsApp Web, pero con una librería **no oficial** (`whatsapp-web.js`). WhatsApp no la autoriza en sus condiciones de uso. Solo lee y nunca envía, y no hay datos de que solo leer se castigue, pero el riesgo no es cero: WhatsApp podría restringir o bloquear el número, y en un número personal un bloqueo puede ser permanente. **Si ese número es imprescindible para tu trabajo, no lo enlaces** y usa el modo borrador o exporta los chats a mano (en el móvil: chat, los tres puntos, Más, Exportar chat).

Si decides seguir:

1. Ten el móvil a mano. En Claude Code di: «Enlaza mi WhatsApp con la skill whatsapp». Claude te enseñará el aviso de riesgo y esperará tu «sí».
2. Se abre **en tu navegador** una página con el código QR. La página se actualiza sola cada pocos segundos, así que el QR que ves siempre vale (WhatsApp lo cambia cada poco). Tienes 10 minutos desde que sale; la página te dice hasta qué hora. En el móvil: WhatsApp, Ajustes, **Dispositivos vinculados**, Vincular un dispositivo, y apunta a la pantalla.
3. **Escanea el QR una sola vez.** Escanear dos veces seguidas puede desincronizar tu WhatsApp en otros dispositivos. Espera a que la página diga «Vinculado» (y Claude también): puede tardar varios minutos. Si en su lugar dice que WhatsApp cerró la sesión, no escanees otro: quita en el móvil el dispositivo recién añadido y deja que Claude mire el motivo. Ya puedes cerrar la pestaña.

Se enlaza una única vez. Si algún día falla la lectura con «sesión no válida», Claude no te volverá a pedir el QR por su cuenta: lo decides tú.

Para **desvincular**: en el móvil, Dispositivos vinculados, cierra la sesión, y borra la carpeta `C:\Users\TU_USUARIO\.whatsapp-skill\sesion`.

## Usarla

Habla con Claude con naturalidad:

- «Léeme el chat de Marta López.» · «Léeme lo del grupo del colegio desde el 1 de octubre.» · «Léeme **entero** el chat con Marta.»
- «¿Qué WhatsApp tengo de las últimas 24 horas?» · «¿Qué tengo sin contestar?» · «Léeme los audios de hoy.»
- «Busca en WhatsApp a Marta» · «Busca el 600111222.»
- «Descárgame el PDF que me mandó Luis.» · «Baja los audios de Marta.»
- «Transcríbeme las notas de voz de Marta de esta semana.»
- «Ábreme un WhatsApp para Luis diciéndole que la cita es el jueves.» · «Envíale un mensaje a Marta: llego en 10 minutos.»

La primera lectura de cada sesión tarda entre 30 segundos y un par de minutos: Claude abre WhatsApp Web sin ventana. No cierres nada ni lances otra lectura mientras tanto.

## Personas frecuentes

Claude aprende qué número corresponde a cada persona. Tras encontrar un chat nuevo, o la primera vez que le pides mandarle algo, te pregunta «¿lo guardo como Marta = +34600…?» y, si dices que sí, lo apunta en `personas-frecuentes.json` (carpeta `.whatsapp-skill`). La próxima vez que digas «Marta», para leer o para mandarle un mensaje, irá directo. Si hay dos «Marta», te pregunta cuál por el chat y te deja también elegir tú el contacto en la app. Puedes abrir y editar el fichero a mano (es texto). Es un dato personal: no se sube a ninguna parte.

## Transcribir audios: en tu ordenador, sin clave

Los audios y notas de voz se pasan a texto con **Whisper small**, un modelo de código abierto que funciona en tu propio ordenador: no hace falta ninguna clave y el audio no sale de tu equipo.

1. La primera vez que transcribes, se baja el modelo (unos 250 MB, un minuto) a la carpeta `.whatsapp-skill/modelos`. Después ya no hace falta internet para transcribir.
2. Una nota de voz de un minuto tarda unos segundos (en un Mac reciente, unos 6 s; en un portátil más antiguo, algo más).
3. Whisper se equivoca a veces con nombres propios y cifras: si una nota de voz trae un importe o una fecha importante, compruébalo.
4. **Windows:** si al transcribir sale un error de DLL, instala el componente de Microsoft que le falta: `winget install Microsoft.VCRedist.2015+.x64`, y repite.

Si prefieres un servicio externo (más rápido en ordenadores lentos), se puede usar Groq u OpenAI con tu clave: mira `references/transcripcion.md`. En ese caso el audio sí se manda a ese servicio.

## Si algo falla

- `node instalar.mjs --comprobar` dice cómo está todo.
- «Falta ffmpeg» solo afecta a audios muy largos: `winget install ffmpeg` en PowerShell.
- La librería de WhatsApp no es oficial: cuando WhatsApp cambia su web puede dejar de funcionar hasta que se actualice la skill. Pide una versión nueva en https://github.com/6grados-es/6g-skills.

## Para quien mantiene la skill

`SKILL.md` es lo que lee Claude. Código en `scripts/`; tests con `node --test tests/<fichero>.test.mjs` (de uno en uno). `references/pruebas.md` dice qué está probado y qué no. La librería va copiada y adaptada en `scripts/vendor/` (ver su `NOTICE-6grados.md`).

### Qué cambia en la 2.5.0

- Enlazar ya no se corta a medias: antes había 4 minutos en total desde el arranque, aunque el QR ya estuviera escaneado y sincronizando. Ahora son 10 minutos para escanear desde que sale el QR y otros 15 para sincronizar.
- Si WhatsApp cierra la sesión después del escaneo, la página lo dice con el motivo y no enseña otro QR.
- El QR es exactamente el que pinta WhatsApp Web (antes le faltaba el principio).
- Más margen para arrancar en un ordenador muy cargado (2 minutos en vez de 30 segundos).
- La página del QR dice hasta qué hora se puede escanear y vuelve a abrirse si se acaba el tiempo o si algo falla.
- No hace falta volver a enlazar si ya funcionaba.

### Qué cambia en la 2.4.0

- **Arreglo del código 4 («la sesión no carga»).** Si una lectura se cortaba a medias (Claude cortaba la orden por tiempo, se cerraba la ventana), su Chrome sin ventana se quedaba abierto con la sesión, y todas las lecturas siguientes fallaban con el código 4 hasta reiniciar el ordenador. Ahora, antes de abrir WhatsApp, la skill cierra ese Chrome colgado (por las buenas y, si no, a la fuerza) y, si aun así no arranca, lo vuelve a intentar sola. Si no puede, sale con un código nuevo, el 13, que dice exactamente qué proceso cerrar.
- El código 4 ya no echa la culpa a WhatsApp Web: dice lo que se ha visto (sin red, sin conectar, recién enlazado y aún sincronizando). Tener WhatsApp Web abierto en tu navegador no debería chocar con la skill (es otro dispositivo vinculado); si un 4 se repite, ciérralo y prueba otra vez.
- Si WhatsApp dice que esta misma sesión está abierta en otra ventana, la skill pulsa «Usar aquí» una vez.
- Si el navegador de la skill no cierra en 30 s al acabar, se cierra a la fuerza: ya no queda colgado para la siguiente.

### Qué cambia en la 2.3.0

- **El mensaje se abre con el contacto ya puesto**, como un enlace wa.me: si la persona no está en tus personas frecuentes (o está guardada sin teléfono), la skill busca su número en los contactos de la app de WhatsApp de tu Mac, en local y sin abrir la sesión. Antes, en esos casos te lo abría para que eligieras el contacto a mano.
- Abrir sin contacto ya solo pasa si lo pides tú.

### Qué cambia en la 2.2.1

- Arreglo: desde el 23-nov-2026 no salía el QR al enlazar ni arrancaba la lectura («Waiting failed: 30000ms exceeded»). WhatsApp Web cambió su página de inicio de sesión y la librería no la entiende todavía. La skill carga ahora una versión anterior de WhatsApp Web, fijada y comprobada con su huella (`scripts/lib/version-web.mjs`); el instalador la deja preparada. Si ya tenías la skill, vuelve a lanzar `node instalar.mjs`: no toca tu sesión.

### Qué cambia en la 2.2.0

- Transcripción en tu ordenador por defecto, con Whisper small (código abierto): sin clave de Groq y sin que el audio salga del equipo. Groq u OpenAI quedan como opción.

- El mensaje que te deja escrito se abre donde tú usas WhatsApp: en la aplicación de escritorio si la tienes y, si no, en WhatsApp Web en tu navegador. Se puede forzar con `--en app` o `--en web`.
- Instalación en Windows: si el Chrome para WhatsApp Web se queda a medias al descomprimir, el instalador lo baja otra vez y lo descomprime con la herramienta del propio Windows (`node arreglar-chrome.mjs` lo hace a mano).
- Si una lectura no arranca (salida 4), te dice lo que suele ser: WhatsApp Web abierto a la vez en tu navegador, o una cuenta recién enlazada que aún sincroniza.

### Qué cambia en la 2.1.1

- Arreglo: tras unos cuantos usos, la lectura dejaba de arrancar («Waiting failed», WhatsApp «abierto en otra ventana»). Chrome reabría todas las pestañas de WhatsApp de los usos anteriores. Ahora se limpian antes de cada arranque, sin tocar la sesión.

### Qué cambia en la 2.1.0

- El QR para enlazar se abre en el navegador, en una página que se actualiza sola: ya no caduca antes de escanearlo.
- Repaso de las últimas horas (`leer-chat.mjs --ultimas 24`, con `--transcribir` para los audios). Antes la skill se negaba a hacerlo.
- Mandar un mensaje por nombre: `enlace-borrador.mjs "<texto>" "<nombre>"` busca en las personas frecuentes y, si hay varias, no elige.

### Para actualizar desde la 2.0.0

Descarga otra vez el repositorio y repite `node instalar.mjs` en la carpeta `whatsapp`. No toca tu sesión de WhatsApp ni tus personas frecuentes: no hay que volver a escanear el QR.

### Qué cambia respecto a «leer-whatsapp» 1.0.0 y «whatsapp-borrador»

- Una sola skill (`whatsapp`) que incluye el modo borrador.
- Funciona en Windows: instalador en Node (`instalar.mjs`, sin bash ni rsync), bloqueo por fichero en vez de `lsof`, el QR se abre con `explorer.exe`, rutas con `path`.
- Chat completo (`--todo`), `--hasta`, grupos con autores por teléfono, búsqueda por número, `--miembros` por nombre.
- Descarga de audios y **transcripción** (Groq con tu clave, OpenAI o servidor local).
- Personas frecuentes.
- La sesión vive fuera de la skill (`~/.whatsapp-skill`): reinstalar no la toca. El lector escribe él mismo su salida en una carpeta temporal.
- `vincular.mjs` se niega a escanear otro QR si ya hay sesión.
