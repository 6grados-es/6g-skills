---
name: revisar-condiciones
description: La rutina «por condición» de tu plataforma (la plataforma descargable de 6 Grados, en localhost:4700). Lee la tabla «Por condición», entiende cada fila escrita como te salga («un día antes de la reunión con un cliente», «cuando me llegue una factura», «si un cliente no contesta en 3 días»), se busca la vida para comprobarla con lo que haya en tu ordenador (calendario, correo, WhatsApp, una carpeta, una aplicación, un guion) y, cuando se cumple, lanza la skill o el guion que toca o te lo propone, sin repetir lo ya tratado. Úsala SIEMPRE que la lance tu pulso (la tarea programada que mira tus cosas cada cierto tiempo), y cuando digan «revisa las condiciones», «evalúa las condiciones», «qué me toca por condición», «pasa el pulso», «añade una condición», «quiero que cuando pase X se haga Y», «que un día antes de cada cita se prepare…», «por qué no ha saltado la condición de…», «instala revisar-condiciones» o «/revisar-condiciones», aunque no digan la palabra condición pero describan algo que tiene que pasar cuando ocurre otra cosa. NO documenta un proceso entero (eso es `alta-proceso`), no programa algo a una hora fija (eso es una rutina programada) y nunca cambia el modo de una condición ni envía nada a un cliente.
---

# Revisar condiciones

Casi nada de lo que hace una persona en su trabajo pasa «a las 9:00». Pasa **cuando ocurre otra cosa**: acaba una reunión, mañana hay una cita, llega una factura, alguien lleva tres días sin contestar. Esas cosas viven en la tabla **Por condición** de la plataforma (`condiciones` en `datos.js`). Cada fila dice, en lenguaje de persona, *cuándo* (`condicion`), *dónde se mira* (`mira`, orientativo), *qué se hace* (`skill` y `accion`) y *cómo* (`modo`: `propone` o `automatico`).

Esta skill es quien hace verdad esa tabla. La persona escribe la fila como le sale y no tiene por qué saber cómo se comprueba: eso es trabajo tuyo.

Si junto a este archivo hay un `local.md`, léelo ahora: cuenta lo propio de esta instalación (dónde está su pulso, qué hace ya el código, dónde se dejan las propuestas) y manda sobre lo de aquí. Si la persona tiene cerebro (una carpeta con `CLAUDE.md` y fichas), abre la ficha de sus procesos o rutinas antes de cambiar nada.

## La teoría del pulso

Es la idea que ordena la skill. Cinco cosas, y el porqué de cada una:

1. **Un solo pulso.** No se monta una tarea programada por condición: eso acaba en veinte tareas que se pisan, gastan y nadie vigila. Hay **un** trabajo que se levanta cada cierto tiempo (cada una o dos horas, en horario de trabajo) y lo mira todo. Esta skill es un paso de ese pulso, no un pulso más.
2. **Primero se recoge, luego se decide.** El orden del pulso es: recoger las fuentes (calendario, correo, WhatsApp…), poner al día lo que dependa de ellas, **mirar las condiciones**, avisar y, al final, hacer los trabajos. Una condición evaluada con datos de hace tres horas falla sin que nadie lo vea.
3. **El reloj es el del pulso, no el de la frase.** «Falta una hora para la cita» no se puede mirar a la hora exacta si el pulso late cada dos horas: hay que prepararlo en el último latido anterior y dejarlo para su hora. «Mañana hay una cita» de un lunes salta el viernes si el fin de semana no hay pulso. Esto lo calcula el motor con el horario real del pulso; por eso hay que decírselo (orden `pulso`).
4. **Código antes que Claude.** Lo que es siempre igual (¿empieza un evento dentro de una hora?, ¿ha llegado un correo con «factura»?) lo decide un guion en milisegundos. Claude solo entra donde hace falta entender o juzgar, y **una vez**: la primera vez que ve una fila averigua cómo se comprueba y lo deja apuntado (la *receta*); desde entonces, si puede, la mira el código.
5. **Nada dos veces.** Cada cosa tratada se apunta con su clave. Un pulso que repite avisos enseña a la persona a no mirarlos.

Antes de meter algo en la tabla, comprueba que es de verdad una condición. Hay tres formas de que algo pase solo y solo una va aquí: **programado** («cada lunes a las 9»: es una rutina con horario), **encadenado** («cuando termine la skill de facturas»: es el «después» de esa skill) y **por condición** (depende de algo que pasa fuera). El motor lo distingue y lo dice.

## El motor

`scripts/condiciones.mjs`, junto a este archivo. Solo necesita Node (18 o más) y funciona igual en Mac y en Windows. Lánzalo siempre con la ruta completa: `node "<carpeta de esta skill>/scripts/condiciones.mjs" <orden>`.

| Orden | Para qué |
|---|---|
| `pasada` | Todo de una vez: qué salta por código, qué tienes que mirar tú y qué filas están sin leer. Es lo primero de cada pulso. |
| `leer "<frase>"` | Qué entiende de una frase: el momento, dónde cree que se mira y qué falta por decidir. |
| `receta <id>` · `--guardar <f>` · `--probada` | Ver, guardar o dar por probada la receta de una fila. |
| `cumple <id> --elementos <f>` | De una lista de elementos (eventos, correos, mensajes…), cuáles hacen saltar la fila **ahora** y no se han tratado. |
| `apuntar <clave> <qué>` · `visto <clave>` | Apuntar lo tratado y consultarlo. |
| `pulso` | Ver o fijar cuándo late el pulso. |
| `instalar` · `estado` | Dejarlo listo la primera vez · resumen para la persona. |

El estado (recetas, registro de lo tratado, pulso) vive fuera de la plataforma, en su carpeta de configuración. Para probar sin tocar nada real hay tres variables: `PLATAFORMA_DATOS` (una copia de `datos.js`), `CONDICIONES_ESTADO` (otra carpeta de estado) y `CONDICIONES_AHORA` (un reloj simulado, por ejemplo `2026-03-06T16:00:00+01:00`).

## En cada pulso

1. Lanza `pasada`. Si la rutina está en pausa (`rutina_activa: false`) o no hay nada en `saltan`, `con_claude` ni `por_leer`, acaba en una línea («Condiciones: nada que hacer»). La mayoría de los pulsos son así y deben costar segundos.
2. **`saltan`**: lo que el código ya ha comprobado. Para cada uno, actúa (siguiente apartado) y después `apuntar <clave> <qué hiciste>`.
3. **`con_claude`**: filas con receta que hay que mirar con tus herramientas (un conector, una web, una carpeta). Sigue su `como`, reúne los elementos en un archivo JSON, lánzale `cumple <id> --elementos <archivo>` y trata lo que salte como en el punto 2. Si la receta trae `juicio` («¿es de verdad una factura de proveedor?»), contéstalo tú mirando cada candidato antes de actuar; lo que no pase el juicio se apunta como «descartada» para no volver a mirarlo.
4. **`por_leer`**: filas nuevas o cuya frase ha cambiado. Hazles la primera lectura (más abajo). Es la única parte cara y pasa una vez por fila.
5. **`no_son_condiciones`** y **`fallos`**: díselo a la persona en el informe con lo que propone el motor (pasarlo a rutina programada, encadenarlo, o qué orden falló y con qué error). No lo arregles en silencio cambiando su tabla.
6. Cierra con `pasada --marcar` y un informe corto: qué saltó y qué hiciste, qué propones, qué no has podido mirar y por qué.

Los elementos son una lista JSON. De cada uno importa un `id` estable, un `titulo` y sus fechas: `inicio` y `fin` si es algo con horario, `fecha` si es algo que llega, y `de` si tiene remitente.

```json
[{ "id": "evt_81", "titulo": "Visita obra Teatinos", "inicio": "2026-03-09T10:00:00+01:00", "fin": "2026-03-09T11:00:00+01:00" },
 { "id": "hilo_5c", "titulo": "Factura 118 de febrero", "de": "Gestoría <hola@gestoria.es>", "fecha": "2026-03-06T13:10:00+01:00" }]
```

## Actuar cuando algo salta

- **`propone`** (como nace toda fila): no hagas la acción. Déjala propuesta con la frase exacta para pedirla («usa la skill `preparar-visita` para «Visita obra Teatinos» del lunes 9 a las 10:00»), en el informe del pulso y, si esta instalación tiene un sitio para propuestas o avisos (lo dice `local.md`), también ahí.
- **`automatico`**: lanza la `skill` de la fila con ese elemento como contexto y síguela hasta el final. Si la fila no tiene skill, haz la `accion` si es algo tuyo y sin riesgo (un aviso a la persona, abrir algo, preparar un archivo); si no, propónla.
- **Lo que llega a un cliente no sale solo**, aunque la fila esté en automático: el correo queda en borrador y el mensaje escrito, y lo envía la persona. Una condición se dispara sin que nadie esté mirando; un mensaje equivocado a un cliente no se puede recoger.
- **El modo lo cambia solo la persona**, en la web. Aunque te parezca obvio que una fila debería ir sola, propónlo y no lo toques.
- El motor da para cada salto su `cuando`. En las filas de «falta X» suele ser una hora futura (se prepara ahora, toca a esa hora): si la acción es un aviso, prográmalo para esa hora; si es preparar algo, hazlo ya. `tarde: true` significa que la hora ya pasó (el elemento se creó tarde); `adelantada: true`, que se hace antes porque el día que tocaba no hay pulso. Dilo en la propuesta («es para el lunes»).

## La primera lectura de una fila: buscarse la vida

La persona ha escrito «un día antes de la reunión con un cliente» y nada más. Tu trabajo es convertirlo en algo que se pueda comprobar cada dos horas sin ti.

1. **Qué dice.** `leer "<frase>"` da el momento (antes, víspera, después, llega algo, pasa un tiempo sin que ocurra), las fuentes probables y `falta_decidir`. Si `entendido` es falso, léela tú con calma: casi todas las condiciones son uno de esos cinco momentos sobre una lista de cosas con fecha.
2. **Qué hay aquí para mirarlo.** Haz inventario antes de elegir: la pestaña Conectores de la plataforma, tus conectores y herramientas, las skills instaladas, las aplicaciones de la pestaña Apps y lo que ya recoge el pulso. La columna `mira` es una pista de la persona, no una orden. Elige la fuente que **esta** persona usa de verdad: «me llega una factura» puede ser su Gmail, una carpeta de Descargas o el portal de su gestoría.
3. **Cómo se reconoce.** Lo que la frase da por sabido hay que sacarlo de sus datos reales: mira su calendario de las dos últimas semanas para ver cómo se llaman sus reuniones con clientes (¿un calendario aparte?, ¿el título empieza por «Sesión»?, ¿hay invitados de fuera?) y escribe un `filtro` que acierte con esos casos. No inventes el patrón: compruébalo contra lo que hay.
4. **Mejor una orden que tú.** Si los elementos se pueden sacar con una orden (un guion que ya exista, una herramienta de línea de órdenes, un archivo que deja el pulso), pon esa `orden` en la receta: desde ese momento la fila la mira el código y no gasta nada. Si solo se llega con un conector tuyo, escribe en `como` los pasos exactos para repetirlo.
5. **Pruébala.** Reúne elementos reales, lanza `cumple` con `CONDICIONES_AHORA` en un momento en que debería saltar y en otro en que no, y mira que acierta. Entonces guárdala y márcala `--probada`.
6. **Si no se puede**, no la des por buena: dile a la persona qué falta en concreto («para mirar tu correo necesito el conector de Gmail; lo demás está listo») y deja la fila sin receta. Una condición que parece vigilada y no lo está es peor que una que se sabe pendiente.

La receta es un JSON que se guarda con `receta <id> --guardar <archivo>`:

```json
{
  "momento": { "tipo": "vispera", "dias": 1 },
  "fuente": "calendario",
  "como": "Conector de Google Calendar: eventos de hoy a 4 días del calendario «Clientes».",
  "orden": "",
  "filtro": { "titulo": "^(sesión|visita)", "no": "cancelad" },
  "juicio": ""
}
```

- `momento.tipo`: `antes` (con `minutos`), `vispera` (con `dias`), `despues` (con `minutos` o `dias`; 0 es «en cuanto acabe»), `nuevo` (llega o aparece) o `sin_respuesta` (pasan `minutos` desde su `fecha` sin que ocurra: los elementos son solo los que siguen pendientes).
- `fuente`: `calendario`, `correo`, `whatsapp`, `archivos`, `pagos`, `web`, `plataforma` u otra.
- `orden` o `como`: una de las dos hace falta. La orden tiene que imprimir la lista de elementos en JSON.
- `filtro` (opcional): expresiones sobre `titulo`, `texto` (título, remitente y cuerpo), `de`, `calendario`, y `no` para excluir. No distinguen mayúsculas ni tildes.
- `juicio` (opcional): la pregunta de sí o no que el código no sabe contestar.

Si la persona cambia la frase de una fila, su receta deja de valer (el motor lo detecta) y se vuelve a leer.

## Añadir o cambiar una condición

Cuando la persona diga «quiero que cuando X pase Y»:

1. Pasa la frase por `leer`. Si es un horario o un encadenado, dilo y móntalo como tal: no la metas en la tabla.
2. Escribe la fila en `condiciones` de `datos.js` con sus palabras, sin traducirlas a jerga: `{ id, condicion, mira, skill, accion, modo: "propone", activa: true, nota }`. Empieza siempre en `propone`. Si la skill que tendría que lanzar no existe, dilo: se crea aparte.
3. Hazle la primera lectura ahí mismo y enséñale en una frase cómo la has entendido (`en_claro`) y de dónde la vas a mirar, con un ejemplo real de sus datos («habría saltado ayer para tu visita de las 10:00»).
4. Si otra rutina ya hace eso mismo, no dupliques: ponle a esa rutina `cubre: ["<id de la condición>"]`.

## Instalar

1. Localiza la plataforma (la carpeta con `datos.js`, `index.html` y `servidor.mjs`) y lanza `instalar --datos "<ruta de datos.js>"`.
2. **Busca el pulso antes de crear nada.** Si ya hay una rutina que late cada cierto tiempo (un «pulso», una «pasada», un «latido»; mira la pestaña Rutinas y las tareas programadas), añade esta skill como un paso suyo, después de recoger. Si no hay ninguna, crea **una** tarea programada «Pulso» con la herramienta de tareas programadas de tu aplicación (cada 2 horas, de lunes a viernes, en horario de trabajo) cuyo encargo sea: «Usa la skill revisar-condiciones y sigue su apartado “En cada pulso”». No crees una tarea por condición.
3. Dile al motor ese horario: `pulso --horas 08:00,10:00,12:00,14:00,16:00,18:00 --dias 1-5` (o `--cada 60 --desde 08:00 --hasta 20:00`). Sin esto supone un pulso cada hora todos los días y las ventanas salen mal.
4. Apunta la rutina en `rutinas` de `datos.js` con `evalua_condiciones: true` y su horario real (ver `INSTRUCCIONES.md` de la plataforma, «Por condición»), y comprueba con `node rutinas-reales.mjs` que cuadra.
5. Lanza las pruebas (`node --test "<carpeta de esta skill>/scripts/condiciones.test.mjs"`) y una `pasada`. Haz la primera lectura de las filas que ya tenga.
6. Cuenta en tres líneas qué filas quedan vigiladas por código, cuáles miras tú en cada pulso y cuáles no se pueden vigilar todavía y qué falta.

## Cuando algo no ha saltado

`estado` enseña cada fila, cómo se ha entendido y la última vez que saltó. Para reproducir el caso, lanza `cumple <id> --elementos <archivo>` con `CONDICIONES_AHORA` en el momento en que debió saltar: `ya_tratados` (estaba apuntada), `no_pasan_el_filtro` (el filtro no reconoce ese elemento: corrígelo con el caso delante) o una lista vacía (el momento no casa: revisa el horario del pulso con `pulso`). Lo que acabó antes de instalar la skill no se recupera a propósito, para que instalarla no dispare de golpe todo lo de la semana.
