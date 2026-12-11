# Códigos de salida y qué decir

El lector (`leer-chat.mjs`) imprime `CODIGO: n` y lo deja también en `codigo.txt` junto a la salida.

| Código | Significa | Qué se dice al usuario |
|---|---|---|
| 0 | Hecho | Lo leído, con cabecera y citas. |
| 2 | Error de uso | Nada; se corrige la orden. No se abrió ninguna sesión. |
| 3 | Timeout global | Un reintento tras esperar. Si repite, salida barata. |
| 4 | La página de WhatsApp Web nunca quedó usable | La salida dice lo que se vio: `socket=… chats=…`. Sin página: red o WhatsApp Web cambiando. Conectado y sin chats: la cuenta se acaba de enlazar y aún sincroniza (que espere unos minutos). `Chrome no arrancó: …`: el motivo va en la línea. Después, un reintento. WhatsApp Web abierto en el navegador del usuario no debería ser la causa (es otro dispositivo vinculado; sin probar con una sesión enlazada): se le pide cerrarlo solo si el 4 se repite tras el reintento. Un 4 que se repetía en todas las lecturas seguidas solía ser un Chrome de la skill colgado de una lectura cortada a medias; desde la 2.4.0 la skill lo cierra sola antes de arrancar. |
| 5 | No se pudo leer el chat | Un reintento. Si repite, salida barata. |
| 6 | Chat no encontrado | «No he encontrado a X entre N chats; la sincronización estaba (completa / a medias).» Con a medias no se dice «no existe». |
| 7 | Varios chats (o varias personas guardadas) casan | Lista y pregunta cuál, con tu recomendación. Nunca se elige solo. |
| 8 | `--bajar`: ningún adjunto casa con el filtro | Se amplía la ventana (N mayor, `--desde`, `--todo`) o se cambia `--tipo`/`--fichero`. No es «no existe»: puede ser más viejo que la ventana. |
| 9 | `--bajar`: había adjuntos y no se bajó ninguno | Suele ser un archivo caducado en los servidores de WhatsApp o un tope de tamaño; se da el motivo de cada `✗`. Si sale `AVISO: … NO traen id`, WhatsApp Web ha cambiado el formato y hay que revisar `idDe()` del lector. |
| 10 | Sesión no vinculada o no válida | «Tu WhatsApp no está enlazado (o se desenlazó). No lo reenlazo por mi cuenta: escanear un QR de más puede desincronizarte WhatsApp. Si quieres, lo vemos con calma.» Nunca QR, nunca restaurar copias. |
| 11 | Falta el Chrome de puppeteer | Se repone con `npx puppeteer browsers install chrome` en `scripts/`; no toca la sesión. |
| 12 | La sesión la usa otro proceso | Se espera a que acabe y se repite. Si no hay otro proceso real y el bloqueo es viejo, el código lo retira solo; si persiste, mira `sesion.lock` en la carpeta de datos (no lo borres a ciegas). |
| 13 | El Chrome de la skill de una lectura anterior sigue con la sesión abierta y no se pudo cerrar (ni por DevTools ni terminando el proceso) | La línea `NAVEGADOR DE LA SKILL OCUPADO` dice qué proceso cerrar (Mac: «Google Chrome for Testing» en el Monitor de Actividad; Windows: `chrome.exe` de `.cache\puppeteer` en el Administrador de tareas) o reiniciar. Luego se repite. No toca la sesión ni hay que enlazar. |
| 14 | `--transcribir` sin motor disponible | «Los audios quedan descargados sin transcribir» y el motivo: con el motor local, falta su librería (repetir `node instalar.mjs`); con Groq u OpenAI, falta la clave. |
| 15 | Falló alguna transcripción | Se citan los `✗` con su motivo (clave rechazada, sin ffmpeg, servicio caído). |

`vincular.mjs` también cierra antes el Chrome colgado de un intento anterior. Salidas: 0 vinculado · 1 error al arrancar · 2 WhatsApp rechazó la sesión · 3 no se escaneó a tiempo (10 minutos desde el primer QR) · 10 ya hay sesión (no hace nada) · 11 falta Chrome · 12 sesión en uso · 16 WhatsApp cerró la sesión · 17 se escaneó y la sincronización no acabó en 15 minutos.
Con 16 o 17 nunca se lanza otro QR seguido (varios enlaces que se cierran pueden acabar en un bloqueo temporal). Se pide quitar en el móvil el dispositivo recién añadido (los demás, no), se guarda el registro y se mira el motivo que da WhatsApp en `logout_reason`: 0 fallo interno de WhatsApp Web · 1 falló la sincronización · 2 se agotó el tiempo de la sincronización inicial del historial (lo primero que hay que mirar: ordenador muy cargado o mala conexión; cerrar programas antes de repetir) · 3 cuenta bloqueada (no repetir) · sin dato: WhatsApp no lo dijo. El registro lleva la hora de cada fase, estado y porcentaje, sin datos de la cuenta. Antes de enviárselo a nadie se quitan los QR dibujados con bloques y las rutas (llevan el nombre de usuario del ordenador).
`transcribir.mjs`: 0 · 2 uso · 14 sin clave · 15 fallo.
`personas.mjs`: 0 · 2 uso · 6 ninguna · 7 varias.
