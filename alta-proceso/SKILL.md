---
name: alta-proceso
description: Lleva un proceso de trabajo de principio a fin hasta «Mis procesos» de tu plataforma (la plataforma descargable de 6 Grados, en localhost:4700) en tres tiempos - lo coge (entrevista corta a partir de lo que cuentas o de lo que ya tengas, una hoja, un organigrama, fotos de una pizarra, notas, un correo, un vídeo), lo documenta con la nomenclatura de procesos (quién lo hace, subpasos, automatización con su skill, script o app, activador, conectores y flecos, que son los escenarios alternativos) y lo implementa (crea las skills que faltan o monta lo que tiene que pasar solo y lo deja funcionando en la plataforma, con la tabla de en qué paso está cada caso). Úsala siempre que digan «da de alta este proceso», «mete este proceso en mi plataforma», «documenta cómo hago X», «documenta y automatiza este proceso», «pásame este organigrama a Mis procesos», «quiero ver mi proceso de presupuestos en la plataforma», «hazme el proceso de altas de clientes», «añade un proceso», «añade los flecos», «/alta-proceso», o cuando alguien explique paso a paso cómo trabaja y lo quiera ver en su plataforma, aunque no diga «proceso».
---

# Alta de un proceso

Convierte un proceso de trabajo en un proceso de «Mis procesos» de la plataforma, con el formato de pasos numerados y la nomenclatura de procesos. El fin es que la persona vea, de un vistazo, quién hace cada paso, qué lo automatiza, qué lo pone en marcha, qué puede salir distinto (los flecos) y en qué paso está cada caso; y que lo que tenga que pasar solo pase.

Va en **tres tiempos, en este orden**. No saltes al segundo sin tener el primero ni al tercero sin el visto bueno del segundo:

1. **Coger el proceso**: sacarlo de la cabeza de la persona (o de sus documentos) con una entrevista corta.
2. **Documentarlo**: dejarlo con la nomenclatura, enseñarlo, escribirlo en la plataforma y comprobarlo.
3. **Implementarlo**: crear lo que falte (las skills «por crear», los guiones) y dejarlo todo funcionando.

Se lanza: a demanda.

Antes de empezar, si la persona tiene cerebro (una carpeta con `CLAUDE.md` y fichas), abre la ficha del tema del proceso y la de sus procesos si existe: ahí puede estar ya medio contado y una regla suya manda sobre esta skill.

**Comprueba la versión de la plataforma.** La nomenclatura (subpasos con quién, `act`, `con`, `fl`, `persona`, `fuera`, `script`, `app` y la vista Extendida) llegó el 22-dic-2026. Si `procesos.mjs validar` dice «campo desconocido» de uno de ellos, o la pestaña no enseña el botón **Compacta | Extendida**, su plataforma es anterior: baja `index.html` y la carpeta `procesos/` de la última versión (https://github.com/6grados-es/plataforma), sin tocar `datos.js` ni `procesos/mis-procesos.json`.

## La idea que lo ordena todo: la pausa

Un proceso se corta por sus **pausas**: cada vez que hay que esperar a algo o a alguien (que llegue un correo, que la persona revise, que llegue el día de la visita). Entre dos pausas solo puede pasar una de dos cosas:

- **Automático** (lo hace Claude o un programa), sin esperar a nada. Aunque sean diez cosas, si van seguidas sin pausa, es **un solo paso** con diez subpasos. Partirlo solo añade traspasos. Según cómo se automatice:
  - **Skill** (`/nombre`): hace falta el criterio de Claude (leer, redactar, decidir, clasificar).
  - **Script** (`<nombre>`): es siempre lo mismo y no necesita criterio (mandar un aviso con texto fijo, copiar un archivo, cuadrar una cifra). Un guion que solo es una parte de lo que hace una skill sigue siendo un subpaso de esa skill.
  - **App** (`(nombre)`): ya hay una aplicación que lo hace y el paso solo la usa o la avisa.
- **Persona**: lo que hace una persona (revisar, aprobar, visitar, llamar), con su nombre o su papel en el título o en `persona`. Si es alguien de fuera del equipo (el cliente, un proveedor), `fuera: true`.

Si el paso lo hace otra persona del equipo (el recepcionista, el mecánico), sigue siendo un paso de persona.

**Lo que llega a un cliente de la persona.** Si un paso automático manda algo a un cliente (un correo, un WhatsApp, un presupuesto), pregunta si la persona quiere verlo antes. Si sí, deja un borrador y el paso lleva `lo_revisa` («Lo lees, lo corriges y lo envías»). Si dice que salga solo, déjalo así, pero dilo en el cierre.

**Hacer algo y revisarlo es un solo paso.** Cuando la persona solo mira, corrige, aprueba o envía lo que Claude acaba de hacer, no abras un paso de persona detrás: es el mismo, con `lo_revisa` (persona → robot → persona, o robot → persona si arranca solo). «Correo con el presupuesto» y «Revisar y enviar el correo» son uno. El paso de persona suelto es para cuando hace otra cosa (visita, llama, pasa consulta) o cuando quien lo mira es otra persona, otro día.

Un trozo que se repite en varios sitios y se hace igual (revisar con un juez, hacer una copia de trabajo) es una **subskill**: dentro de los subpasos se escribe `→ /nombre-subskill`, y se crea una vez.

**Rama o fleco.** Si lo alternativo tiene **sus propios pasos** («Si hay ampliación»: otro presupuesto, otra visita), es una **rama**: una fase aparte, nunca una nota dentro de un paso. Si es un **escenario corto** que cuelga de un paso y acaba en una sola cosa (volver a un paso, acabar, empezar otro proceso o una acción), es un **fleco**.

## La nomenclatura de cada paso

Cada paso se dice con las mismas piezas, siempre en este orden:

- **Quién**: un icono, y el nombre solo si en el proceso trabaja más de una persona. Robot = automático. Robot → persona = Claude lo hace y alguien lo revisa. Persona = del equipo; persona con solo el borde = de fuera. En la plataforma de una sola persona (la de un autónomo sin equipo) la columna lleva **solo los iconos**: ni «Automático», ni «Lo activa…», ni su nombre, porque todo lo hace ella y el nombre no dice nada. En un negocio con varios (una imprenta con oficina, preimpresión y taller) sí sale el nombre o el papel: «Preimpresión». Tampoco hay línea «Lo revisa X»: el robot → persona ya lo dice. Va en `quien` (`claude`/`yo`), `lo_revisa`, `persona` y `fuera`.
- **Título**, y «por crear» (un martillo) si su skill, script o app aún no existe.
- **Subpasos** `n.1`, `n.2`… justo bajo el título, **sin icono**: «2.1 Mira los márgenes», «2.2 Mira que el archivo esté en el formato pedido». También en los pasos de persona. Frases cortas, en el orden en que pasan. Van en `subpasos`; solo si un subpaso lo hace alguien distinto a quien hace el paso, `{ t, q }` (la `q` no se pinta, queda de dato).
- **Automatización** (solo en pasos automáticos): skill `/nombre` (libro), script `<nombre>` (`</>`), app `(nombre)` (cuadritos). Va en `skill`, `script` o `app`, y `tipo` lo dice.
- **Activador**: qué lo pone en marcha. **Por hora** (días y hora: «Lunes a viernes · 9:00»), **Por condición** («Acaba una sesión»), **Secuencial** («Tras el paso 2») o **a mano** (el nombre de quien lo lanza). Va en `act`, y su frase en `activador`.
- **Conectores** (un enchufe): las herramientas que toca («Gmail», «Drive», el CRM). La fila no sale si no hay ninguno. Va en `con`.
- **Flecos** (una escoba): los escenarios alternativos. La fila no sale si no hay. Va en `fl`.

**Flecos.** Se numeran con el número del paso y una letra (2a, 2b). Cada uno es **un tipo**, **una condición corta** y **un destino**:

- Tipo `si` («Si…», una rama: «Falta un dato», «Pide cambios») o `espera` («Pasa tiempo»: «7 días sin respuesta»).
- Destino, uno de cuatro: `["paso", N]` vuelve al paso N (la plataforma lo pinta como botón que lleva a ese paso; N tiene que existir en la misma fase o en el camino principal; un tercer valor, `"rehace"`, añade un texto), `["fin", "Se descarta"]` acaba el proceso ahí, `["proc", "Nombre del otro proceso"]` empieza otro proceso, `["accion", "Se lo recuerda"]` una acción corta.
- Todos los chips se ven iguales y **nunca parten el texto en dos líneas**: condición y destino, y cada línea de fleco es **una sola línea**: lo que se ve entre condición y destino (el «Vuelve al paso 3 · rehace» cuenta entero) cabe con unas 40 letras; pasado eso acaba en «…». Igual con el activador: unas 30 letras de dato. Lo largo va en un subpaso. `comprobar.mjs` lo avisa.

## Las dos vistas

En la plataforma, la pantalla del proceso tiene un botón **Compacta | Extendida**. Al enseñárselo a la persona, descríbelo así:

- **Compacta** (la de siempre, la que se abre sola): la lista simple de pasos, cada uno con **su número, su quién y su título**, nada más; si el paso tiene subpasos, un círculo con su número. Al pulsar el círculo se despliegan **solo los subpasos**, sin más detalles. El activador, la automatización, los conectores, los flecos y la leyenda son de la Extendida: en la Compacta se ve de un vistazo el orden de los pasos y quién hace cada uno, y si se cargara de detalles dejaría de servir para eso.
- **Extendida**: todo a la vista y una leyenda arriba (Quién, Automatización, Activador, Conectores, Flecos, Subpasos). Cada paso enseña sus subpasos y, debajo, una línea por cada cosa que tenga: Automatización, Activador, Conectores y Flecos. Lo que no tiene, no sale. Es donde se leen los flecos.

La vista previa que enseñas en el chat (paso «Enséñalo antes de escribirlo») es la Extendida.

## 1. Coger el proceso (la entrevista)

Si hay instalada una skill que entreviste procesos (`entrevistador-procesos`), úsala primero: te devuelve el proceso contado; sigue en el tiempo 2 con eso. Si no la hay, la entrevista es esta, y se hace igual de bien:

1. **Lee primero lo que haya.** Si hay documentos, fotos o notas, léelos enteros antes de preguntar nada; si hay un adjunto, comprueba que es de esta persona y de este proceso (puede ser un ejemplo de otro). Saca de ahí todo lo que puedas.
2. **Fija el marco** (pregunta solo lo que no sepas): qué lo dispara; cuándo acaba; cómo se llama cada caso que pasa por él («expediente», «pedido», «cliente»: es la `unidad`); si hay ramas.
3. **Recórrelo de principio a fin buscando las pausas** y corta en pasos.
4. **Para cada paso saca estas ocho cosas**, proponiéndolas tú para que ella corrija, no preguntándolas en abierto:
   - qué pasa, en orden (los subpasos) y quién lo hace; si lo revisa alguien y qué hace al revisarlo;
   - si es automático, de qué clase: ¿hace falta criterio (skill), es siempre igual (script) o ya existe una app?;
   - qué lo pone en marcha: ¿una hora, algo que pasa, el paso anterior, o lo lanza alguien a mano? Si es skill, `lo_activa`: `yo` si la lanza la persona (pulsa «Ejecutar», se lo pide a Claude, acepta algo) o `solo` si arranca sin ella. En la duda, `yo`: es peor creer que algo sale solo y que no salga;
   - qué herramientas toca (los conectores);
   - **qué puede salir distinto** (los flecos): «¿Y si falta un dato? ¿Y si el cliente no contesta en unos días? ¿Y si dice que no? ¿Y si hay que repetirlo?». Propón el fleco con su tipo y su destino: «Entiendo que si no contesta en 3 días se le recuerda y se vuelve a esperar: ¿lo pongo como "Pasa tiempo → vuelve al paso 4"?»;
   - de dónde se sabe que el paso está hecho (`se_sabe`): el sitio y la señal exactos («Calendar: la cita existe con fecha futura»). De ahí sale la tabla de casos; sin una señal buena, la tabla miente a la primera semana. Si solo lo sabe la persona, «lo dice ella»;
   - si desde ese paso se puede volver atrás o repetir y no es un fleco corto (`vuelta`);
   - `por_crear` si esa skill, script o app aún no existe. No lo des por sabido: busca su `SKILL.md` o su archivo.
5. **Pregunta poco y bien.** Una o dos preguntas a la vez, cortas y habladas. Si algo no queda claro tras dos vueltas, déjalo marcado y sigue: un proceso a medias que se ve es mejor que uno perfecto que no llega.

**Entrevista en vivo** (la persona cuenta el proceso en una sesión, con alguien delante, o pide verlo mientras lo cuenta): no esperes al final. En cuanto tengas el marco y los primeros pasos, escríbelo ya (tiempo 2) y ábreselo, aunque esté a medias; después sigue preguntando de una en una, y guarda y repinta tras cada respuesta que cambie algo, sin pedir permiso cada vez. Lo que aún no sepas va como paso de persona con el texto «Por completar: <qué falta>», para que se vea el hueco.

## 2. Documentarlo

1. **Enséñalo antes de escribirlo**, en el chat y entero, en su vista Extendida:

   ```
   Presupuesto de una reforma · cada caso: «presupuesto»

    1  🤖→🧍 Recepción del encargo                 🔨 por crear
          1.1 Crea la carpeta del presupuesto
          1.2 Saca del correo dirección, plazos y contacto
          1.3 Revisa con el juez → /juez
          📖 Automatización  Skill /presupuesto-recepcion
          ⚡ Activador        Por condición · Llega un correo de encargo
          🔌 Conectores      Correo · Drive
          🧹 Flecos
             1a  ⑂ Falta un dato          ──▶  ↗ Se lo pide al cliente
             1b  ⑂ No es un encargo       ──▶  ▢ Se descarta
    2  🧍 Visita la obra y sube fotos y medidas
          2.1 Hace las fotos de cada estancia
          2.2 Toma las medidas
          ⚡ Activador        Secuencial · Tras el paso 1
    3  🧍→🤖→🧍 Presupuesto                         🔨 por crear
          3.1 Calcula las partidas
          3.2 Redacta el presupuesto y lo deja en borrador
          📖 Automatización  Skill /presupuesto-borrador
          ⚡ Activador        A mano · lo pides tú con las medidas subidas
          🧹 Flecos
             3a  ⑂ Pide cambios          ──▶  ↺ Vuelve al paso 3
             3b  ⏳ 7 días sin respuesta  ──▶  ↗ Se lo recuerda
   ```

   `🤖` arranca solo y nadie lo revisa, `🤖→🧍` arranca solo y ella lo revisa, `🧍→🤖` lo activa la persona y lo hace Claude, `🧍→🤖→🧍` además lo revisa ella, `🧍` lo hace una persona. `📖` skill, `</>` script, `▦` app. Pon solo las filas que el paso tenga.

   Espera su visto bueno o sus cambios. Cuando corrija, repinta el proceso entero, no solo lo cambiado.
2. **Escríbelo** (ver «Formato» abajo). Toca solo el proceso nuevo; no cambies los demás procesos ni otras pestañas. Si ya existe un proceso con ese `id`, lo reemplazas solo con el ok de la persona.
   - **Si la plataforma tiene la carpeta `procesos/`** (el paquete de «Mis procesos»): escribe el proceso en `procesos/mis-procesos.json` (formato de `procesos/procesos.schema.json`: `{ "version": 1, "procesos": [ … ] }`, sin `ejecuciones`) y ponlo en la plataforma con `node procesos/procesos.mjs instalar procesos/mis-procesos.json`. Ese archivo es la copia de sus procesos: se guarda.
   - **Si no la tiene**: escríbelo directamente en `procesos` de `datos.js`.
3. **Comprueba** y arregla lo que diga hasta que salga ✓: con el paquete, `node procesos/procesos.mjs validar procesos/mis-procesos.json`; sin él, el guion de esta skill (comprueba además que cada fleco tiene tipo, condición y un destino válido, y que cada «vuelve al paso N» apunta a un paso que existe):

   ```bash
   node <carpeta de esta skill>/scripts/comprobar.mjs <carpeta de la plataforma>/datos.js <id del proceso>
   ```

   Los ⚠ no impiden el alta; léelos: son lo que se verá cortado o lo que falta para que la vista Extendida enseñe todo.
4. **Ábreselo** en el navegador: `http://localhost:4700/?proceso=<id>#procesos` (y `&modo=extendida` para la vista Extendida). Si la plataforma no está en marcha, dile cómo abrirla (el «Abrir plataforma» de su carpeta).
5. **Revisa las dos vistas** antes de darlo por hecho, mirando la pantalla (no el JSON):
   - **Compacta**: cada paso enseña solo número, quién y título (y el círculo si tiene subpasos). Si sale el activador, la automatización u otra fila, la plataforma tiene una pantalla antigua: no lo arregles tocando el proceso; díselo a la persona y que lo pase a quien le lleva la plataforma.
   - **Quién**: si en el proceso solo trabaja una persona, la columna enseña solo iconos, sin «Automático», «Lo activa…» ni su nombre; quita `persona` de los pasos donde sobre. Si son varias, cada persona lleva su nombre o su papel.

## 3. Implementarlo

Con el proceso documentado y aprobado, haz que funcione. Recorre los pasos `por_crear` en orden y, para cada uno:

- **Skill**: créala llamando a la skill `skill-creator` (si está), con el `skill` del paso como nombre y sus subpasos como guion; su primer paso es abrir la ficha del proceso si la hay. Si el paso tiene que correr **solo** (`lo_activa: "solo"`, o `act` por hora o por condición) y está instalada la skill `r-procesos-automatizar`, llámala: monta el lanzamiento con su interruptor apagado, pruebas y simulación con datos reales sin enviar. Si no está instalada, crea la skill y deja dicho que el lanzamiento automático queda pendiente.
- **Script**: escríbelo, pruébalo con un caso real sin enviar nada a nadie y guárdalo donde la persona guarda sus guiones.
- **App**: confirma que existe y qué usa el paso de ella; si no existe, queda pendiente y se dice.
- Cuando el paso esté creado y probado, quítale `por_crear` (en las skills lo quita `instalar` solo al verlas en el disco; en un script o una app, a mano) y vuelve a comprobar.
- Nada de lo que llegue a un cliente de la persona se enciende solo sin su ok: se prueba en borrador o simulado.

Al acabar:

1. Deja el proceso en la plataforma (`instalar` otra vez, si cambió) y ábreselo.
2. **Cierra** diciendo en pocas líneas: cuántos pasos automáticos y de persona tiene, cuántos flecos, qué quedó creado, qué sigue `por crear` o pendiente y por qué, y si hay casos en marcha que quiera meter en la tabla. Si su plataforma lleva el estado en Supabase (`procesos_estado: "supabase"` en `datos.js`), los casos no se escriben en `datos.js`: se dan de alta con `node procesos/procesos.mjs caso <proceso> <referencia> --hecho <paso>`, y cada skill del proceso acaba con `--listo <paso>` para marcar el suyo: si la persona lo revisa, queda «por revisar»; cuando ella dice que está bien o lo envía, Claude lo cierra con `--hecho <paso>`.
3. Si no quiere implementar ahora, deja el proceso documentado con sus `por_crear` y dile cuál sería el siguiente paso.

## Formato en `datos.js`

Cada proceso va en `procesos` de `window.PLATAFORMA` (o en `procesos/mis-procesos.json`, igual pero en JSON):

```js
{
  id: 'presupuesto',                    // corto, minúsculas, sin espacios
  nombre: 'Presupuesto de una reforma',
  para: 'Se dispara cuando entra un correo pidiendo presupuesto.',
  figura: 'documento',                  // icono plano (ver INSTRUCCIONES.md de la plataforma)
  secuencial: true,
  unidad: 'presupuesto',                // cómo se llama cada caso
  prefijo_unidad: 'P-',                 // opcional: lo que va delante de la referencia
  ejemplo_unidad: '2026-014',           // opcional: ejemplo en el campo «Añadir»
  entran_solos: '',                     // opcional: una frase si los casos llegan solos desde otra app
  fases: [
    { titulo: 'Paso a paso', pasos: [
      { id: 'p1', n: '1', texto: 'Recepción del encargo', quien: 'claude', tipo: 'skill',
        skill: 'presupuesto-recepcion', por_crear: true,
        activador: 'Llega un correo de encargo', lo_activa: 'solo',
        act: { k: 'condicion', c: 'Llega un correo de encargo' },
        con: ['Correo', 'Drive'],
        se_sabe: 'Carpeta Presupuestos: existe la del cliente con su ficha',
        subpasos: ['Crea la carpeta del presupuesto', 'Saca del correo dirección, plazos y contacto', 'Revisa con el juez → /juez'],
        fl: [ { k: 'si', c: 'Falta un dato', va: ['accion', 'Se lo pide al cliente'] },
              { k: 'si', c: 'No es un encargo', va: ['fin', 'Se descarta'] } ] },
      { id: 'p2', n: '2', texto: 'Visita la obra y sube fotos y medidas', quien: 'yo', tipo: 'persona',
        persona: 'Aparejador', activador: 'Paso 1: Recepción del encargo', act: { k: 'secuencial', paso: '1' },
        se_sabe: 'Carpeta Presupuestos: están las fotos y las medidas',
        subpasos: ['Hace las fotos de cada estancia', 'Toma las medidas'] },
      { id: 'p3', n: '3', texto: 'Presupuesto', quien: 'claude', tipo: 'skill',
        skill: 'presupuesto-borrador', por_crear: true,
        activador: 'Se lo pides a Claude con las medidas subidas', lo_activa: 'yo',
        act: { k: 'mano', quien: 'Tú' },
        lo_revisa: 'yo', revision: 'Lo lees, lo corriges y lo envías',
        se_sabe: 'Correo, Enviados: el presupuesto con su PDF adjunto',
        subpasos: ['Calcula las partidas', 'Redacta el presupuesto', 'Lo deja en borrador', 'Revisa con el juez → /juez'],
        fl: [ { k: 'si', c: 'Pide cambios', va: ['paso', 3, 'rehace'] },
              { k: 'espera', c: '7 días sin respuesta', va: ['accion', 'Se lo recuerda'] } ] }
    ] },
    // Una rama (lo alternativo con pasos propios) es otra fase detrás de esta: { titulo: 'Si hay ampliación', pasos: [ … ] },
    // con ids distintos (pa1, pa2…) y n siguiendo la cuenta ('4', '5'…). Una fase sin pasos no pasa la comprobación.
  ],
  ejecuciones: []
}
```

Reglas del formato:

- `tipo` es `skill`, `script`, `app` o `persona`. En los tres automáticos `quien` es `claude` y el nombre va en `skill`, `script` o `app` (el script, sin los signos `<>`); en una persona, `quien` es `yo`. Así salen el robot y la persona en blanco y negro.
- `lo_activa` va en todos los pasos automáticos y en ninguno de la persona: `'yo'` (lo lanza la persona: sale persona → robot y «Lo activas tú: …») o `'solo'` (arranca sin ella). El `activador` se escribe para que se lea bien detrás de «Lo activas tú:». Escribe siempre `activador` (la frase de la vista Compacta) **y** `act` (el chip de la Extendida): el uno no sustituye al otro.
- `act` es `{ k: 'hora', dias, hora }`, `{ k: 'condicion', c }`, `{ k: 'secuencial', paso: '2' }` (o `tras: 'Tras «Otro proceso»'` si viene de otro proceso) o `{ k: 'mano', quien }`. Un paso de persona no arranca por hora ni por condición: es `mano` o `secuencial`.
- `lo_revisa: 'yo'` y `revision` van juntos y solo en pasos automáticos. `revision` se escribe para leerse detrás de «Lo revisas tú:». `persona` es el nombre de quien revisa o lo hace; sin ponerlo, es quien usa la plataforma.
- `subpasos`: textos cortos o `{ t, q }`; el que llama a otra skill acaba en `→ /nombre`.
- `fl`: `{ k: 'si' | 'espera', c: 'condición', va: ['paso', N, texto?] | ['fin', texto] | ['proc', nombre] | ['accion', texto] }`. Sin tipo, sin condición o con un destino que no existe, no pasa la comprobación; un `['paso', N]` tiene que apuntar a un paso de la misma fase o del camino principal.
- `n` va como texto: seguido desde 1 en la primera fase; una rama sigue la cuenta desde donde se separa (si se separa tras el paso 2, empieza en 3), sin saltos.
- `secuencial: true` cuando los pasos van en orden y las ramas van después del camino principal (pulsar una casilla de la tabla marca hecho todo lo de antes). `false` cuando una rama sustituye a pasos del camino principal: con `true`, ese caso saldría con pasos marcados que no pasaron.
- Los ids de paso no se repiten en todo el proceso.

**Casos en marcha** (opcional): si la persona tiene casos ya empezados, cada uno es una ejecución. La tabla del pie y «Qué toca ahora» salen de aquí:

```js
{ id: 'e1', nombre: 'P-2026-014', tipo: 'presupuesto', sub: 'Presupuesto', desde: '2026-12-01',
  pasos: { p1: 'hecho', p2: 'en-marcha' },   // hecho, por-revisar (solo con lo_revisa), en-marcha o pendiente; lo que no está, pendiente
  vence: { p2: '2026-12-15T13:00:00+01:00' } } // cuándo debería estar hecho el paso en marcha
```

«Qué toca ahora» los coloca en Retrasado (pasó su hora), Toca hoy (hoy o sin hora) o Próximamente. Si otra app de la persona lleva los casos, lo suyo es que sea esa app la que escriba las ejecuciones; aquí solo se ponen a mano los que diga la persona.

## Lo que no hace

- No se inventa pasos, flecos ni activadores: lo que no sabe, lo pregunta o lo deja marcado.
- No implementa sin el visto bueno de la documentación, ni enciende nada que llegue a un cliente de la persona sin su ok.
- No escribe datos privados de terceros (datos de salud, cuentas, documentos de identidad). En el proceso van los pasos, no los casos de nadie; en las ejecuciones, el caso va por su referencia o por el nombre con el que lo llama la persona («Panadería Ruiz»), sin más datos suyos.
- No cambia el diseño de la pantalla de procesos de la plataforma ni los demás procesos.
