---
name: alta-proceso
description: Da de alta un proceso de trabajo en «Mis procesos» de tu plataforma (la plataforma descargable de 6 Grados, en localhost:4700). Parte de lo que cuentas tú o de lo que ya tengas documentado (una hoja, un organigrama, fotos de una pizarra, notas, un correo, un vídeo explicado), te hace pocas preguntas cortas y lo deja paso a paso, con quién hace cada paso (Claude con una skill o la persona), qué lo pone en marcha, los pasos de cada skill plegados y la tabla de en qué paso está cada caso. Úsala siempre que digan «da de alta este proceso», «mete este proceso en mi plataforma», «documenta cómo hago X», «pásame este organigrama a Mis procesos», «quiero ver mi proceso de presupuestos en la plataforma», «hazme el proceso de altas de clientes», «añade un proceso», «/alta-proceso», o cuando alguien explique paso a paso cómo trabaja y lo quiera ver en su plataforma, aunque no diga «proceso».
---

# Alta de un proceso

Convierte un proceso de trabajo en un proceso de «Mis procesos» de la plataforma, con el formato de pasos numerados. El fin es que la persona vea, de un vistazo, qué hace Claude, qué hace ella, qué pone en marcha cada paso (y si lo lanza ella o arranca solo) y en qué paso está cada caso; y que después se puedan crear las skills que falten, una por paso de Claude.

Se lanza: a demanda.

Antes de empezar, si la persona tiene cerebro (una carpeta con `CLAUDE.md` y fichas), abre la ficha del tema del proceso y la de sus procesos si existe: ahí puede estar ya medio contado y una regla suya manda sobre esta skill.

## La idea que lo ordena todo: la pausa

Un proceso se corta por sus **pausas**: cada vez que hay que esperar a algo o a alguien (que llegue un correo, que la persona revise, que llegue el día de la visita). Entre dos pausas solo puede pasar una de dos cosas:

- **Skill** (Claude): lo que Claude hace del tirón, sin esperar a nada. Aunque sean diez cosas, si van seguidas sin pausa, es **una sola skill** con diez subpasos. Partirla en varias skills solo añade traspasos.
- **Persona**: lo que hace la persona (revisar, aprobar, visitar, llamar).

No hay más tipos. Lo que hace un guion fijo sin Claude (mandar un aviso con texto fijo, copiar un archivo) va como subpaso de la skill o del paso donde ocurre, no como paso suelto.

Si el paso lo hace otra persona del equipo (el recepcionista, el mecánico, «alguien del equipo»), sigue siendo un paso de persona: su papel va en el título («Recepción apunta lo que cuenta el cliente»).

**Lo que llega a un cliente de la persona.** Si una skill manda algo a un cliente (un correo, un WhatsApp, un presupuesto), pregunta si la persona quiere verlo antes. Si sí, la skill deja un borrador y el paso lleva `lo_revisa` («Lo lees, lo corriges y lo envías»). Si dice que salga solo, déjalo así, pero dilo en el cierre.

**Hacer algo y revisarlo es un solo paso.** Cuando la persona solo mira, corrige, aprueba o envía lo que Claude acaba de hacer, no abras un paso de persona detrás: es el mismo, con `lo_revisa` (persona → robot → persona, o robot → persona si arranca solo). «Correo con el presupuesto» y «Revisar y enviar el correo» son uno. Partirlo en dos alarga el proceso sin contar nada nuevo. El paso de persona suelto es para cuando hace otra cosa (visita, llama, pasa consulta) o cuando quien lo mira es otra persona, otro día.

Un trozo que se repite en varios sitios y se hace igual (revisar con un juez, hacer una copia de trabajo, el reportaje de fotos) es una **subskill**: dentro de los subpasos se escribe `→ /nombre-subskill`, y se crea una vez.

## Cómo se trabaja

1. **Lee primero lo que haya.** Si hay documentos, fotos o notas, léelos enteros antes de preguntar nada; si hay un adjunto, comprueba que es de esta persona y de este proceso (puede ser un ejemplo de otro). Saca de ahí todo lo que puedas.
2. **Fija el marco** (pregunta solo lo que no sepas):
   - qué lo dispara (el primer activador: «Entra un encargo por correo», «Un cliente firma el presupuesto»);
   - cuándo acaba;
   - cómo se llama cada caso que pasa por él («expediente», «pedido», «cliente»): es la `unidad`;
   - si hay ramas (al final «¿hay ampliación?»: si no, una cosa; si sí, otra). Una rama es una fase aparte con sus propios pasos; nunca una nota dentro de un paso.
3. **Recórrelo de principio a fin buscando las pausas** y corta en pasos: cada tramo de Claude sin pausa es un paso skill; cada cosa de la persona, un paso persona.
4. **Para cada paso**, apunta:
   - título corto (lo que pasa, no el nombre técnico);
   - activador: qué lo pone en marcha. El primero, el evento de fuera; los siguientes, casi siempre «Paso N: <título>» o «Termina el paso N». Si es una revisión con juez, «Termina el paso N, con el juez pasado»;
   - si es skill, **quién la pone en marcha** (`lo_activa`): `yo` si la persona la lanza a mano (pulsa «Ejecutar», se lo pide a Claude, acepta algo) o `solo` si arranca sin ella (una hora, un correo que entra, acaba una reunión). No es lo mismo que quién la hace: «Agendar la sesión» lo hace Claude, pero si hay que pedírselo, lo activa la persona. Si no queda claro, pregúntalo: «¿Esto se lo pides tú o arranca solo?». En la duda, `yo`: es peor creer que algo sale solo y que no salga;
   - si es skill, su nombre (en minúsculas y con guiones, p. ej. `presupuesto-borrador`) y sus subpasos en orden;
   - si es skill, **si la persona lo revisa al acabar** (`lo_revisa: 'yo'`) y qué hace al revisarlo (`revision`: «Lo lees, lo corriges y lo envías»). Si nadie lo mira, no se pone ninguno de los dos;
   - si desde ese paso se puede volver atrás o repetir, la vuelta («Con observaciones, vuelve al paso anterior», «Si falta algo, se le pide otra vez y se repite este paso»);
   - `por_crear` si esa skill aún no existe (lo normal en un alta). No lo des por sabido: busca su `SKILL.md`. Va con la etiqueta aunque la vayas a crear justo después; se quita cuando la skill está, no cuando está prometida. Con el paquete `procesos/`, `instalar` lo mira en el disco y lo pone o lo quita solo;
   - `se_sabe`: de dónde se sabe que ese paso está hecho, con el sitio y la señal exactos («Google Calendar: la cita existe con fecha futura», «Gmail, Enviados: correo a esa persona con el PDF adjunto», «carpeta Menús: existe su archivo»). De ahí sale la tabla de casos: sin una señal buena, la tabla miente a la primera semana. Pregúntalo si no lo ves claro («¿Dónde lo miras tú para saber si ya está?») y compruébalo con un caso real. Si solo lo sabe la persona, pon «lo dice ella».
5. **Pregunta poco y bien.** Una o dos preguntas a la vez, cortas y habladas. Mejor proponer y que corrija («Entiendo que después de mandar el borrador esperas a que el cliente conteste: ¿es así?») que preguntar en abierto («¿Qué pasa después?»). Si algo no queda claro tras dos vueltas, déjalo marcado y sigue: un proceso a medias que se ve es mejor que uno perfecto que no llega.
6. **Enséñalo antes de escribirlo**, en el chat y entero, con este formato:

   ```
   Presupuesto de una reforma · cada caso: «presupuesto»

    1  🤖 Recepción del encargo            /presupuesto-recepcion  [3]
          🚪 Entra un correo pidiendo presupuesto
          1.1 Crea la carpeta del presupuesto
          1.2 Saca del correo dirección, plazos y contacto
          1.3 Revisa con el juez → /juez
    2  🧍 Visita la obra y sube fotos y medidas
          🚪 Paso 1: Recepción del encargo
    3  🧍→🤖→🧍 Presupuesto                  /presupuesto-borrador  [4]  por crear
          🚪 Lo activas tú: se lo pides a Claude con las medidas subidas
          ✓ Lo revisas tú: lo lees, lo corriges y lo envías
          …
   ```

   `🤖` arranca solo, `🧍→🤖` lo activa la persona y lo hace Claude, `🧍→🤖→🧍` además lo revisa ella al acabar, `🤖→🧍` arranca solo y ella lo revisa, `🧍` lo hace la persona.

   Espera su visto bueno o sus cambios. Cuando corrija, repinta el proceso entero, no solo lo cambiado.

   **Entrevista en vivo** (la persona cuenta el proceso en una sesión, con alguien delante, o pide verlo mientras lo cuenta): no esperes al final. En cuanto tengas el marco y los primeros pasos, escríbelo ya (paso 7) y ábreselo (paso 9), aunque esté a medias; después sigue preguntando, de una en una, y guarda y repinta tras cada respuesta que cambie algo, sin pedir permiso cada vez. Lo que aún no sepas va como paso de persona con el texto «Por completar: <qué falta>», para que se vea el hueco. Al acabar, enséñalo entero y pide el visto bueno como siempre.
7. **Escríbelo** (ver «Formato» abajo). Toca solo el proceso nuevo; no cambies los demás procesos ni otras pestañas. Si ya existe un proceso con ese `id`, lo reemplazas solo con el ok de la persona.
   - **Si la plataforma tiene la carpeta `procesos/`** (el paquete de «Mis procesos»): escribe el proceso en `procesos/mis-procesos.json` (formato de `procesos/procesos.schema.json`: `{ "version": 1, "procesos": [ … ] }`, sin `ejecuciones`) y ponlo en la plataforma con `node procesos/procesos.mjs instalar procesos/mis-procesos.json`. Ese archivo es la copia de sus procesos: se guarda.
   - **Si no la tiene**: escríbelo directamente en `procesos` de `datos.js`.
8. **Comprueba** y arregla lo que diga hasta que salga ✓: con el paquete, `node procesos/procesos.mjs validar procesos/mis-procesos.json`; sin él, el guion de esta skill:

   ```bash
   node <carpeta de esta skill>/scripts/comprobar.mjs <carpeta de la plataforma>/datos.js <id del proceso>
   ```

9. **Ábreselo** en el navegador: `http://localhost:4700/?proceso=<id>#procesos`. Si la plataforma no está en marcha, dile cómo abrirla (el «Abrir plataforma» de su carpeta).
10. **Cierra** diciendo en pocas líneas: cuántos pasos de Claude y de la persona tiene, qué skills quedan por crear, y si hay casos en marcha que quiera meter en la tabla. Si su plataforma lleva el estado en Supabase (`procesos_estado: "supabase"` en `datos.js`), los casos no se escriben en `datos.js`: se dan de alta con `node procesos/procesos.mjs caso <proceso> <referencia> --hecho <paso>`, y cada skill del proceso acaba con `--listo <paso>` para marcar el suyo: si la persona lo revisa, queda «por revisar»; cuando ella dice que está bien o lo envía, Claude lo cierra con `--hecho <paso>`. Si quiere, el siguiente paso natural es crear las skills por crear, de una en una.

## Formato en `datos.js`

Cada proceso va en `procesos` de `window.PLATAFORMA`:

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
        activador: 'Entra un correo pidiendo presupuesto', lo_activa: 'solo',
        se_sabe: 'Carpeta Presupuestos: existe la del cliente con su ficha',
        subpasos: ['Crea la carpeta del presupuesto', 'Saca del correo dirección, plazos y contacto', 'Revisa con el juez → /juez'] },
      { id: 'p2', n: '2', texto: 'Visita la obra y sube fotos y medidas', quien: 'yo', tipo: 'persona',
        activador: 'Paso 1: Recepción del encargo' },
      { id: 'p3', n: '3', texto: 'Presupuesto', quien: 'claude', tipo: 'skill',
        skill: 'presupuesto-borrador', por_crear: true,
        activador: 'Se lo pides a Claude con las medidas subidas', lo_activa: 'yo',
        lo_revisa: 'yo', revision: 'Lo lees, lo corriges y lo envías',
        subpasos: ['Calcula las partidas', 'Redacta el presupuesto', 'Lo deja en borrador', 'Revisa con el juez → /juez'] }
    ] },
    // Ramas: una fase más por rama, con su título y sus pasos numerados aparte.
    { titulo: 'Si hay ampliación', pasos: [ /* ids distintos (pa1, pa2…); n sigue la cuenta: '4', '5'… */ ] }
  ],
  ejecuciones: []
}
```

Reglas del formato:

- `quien` es `claude` en una skill y `yo` en un paso de la persona; `tipo`, `skill` o `persona`. Así salen el robot y la persona en blanco y negro.
- `lo_activa` va en todos los pasos de Claude y en ninguno de la persona: `'yo'` (lo lanza la persona: sale persona → robot y «Lo activas tú: …») o `'solo'` (arranca sin ella). El `activador` se escribe para que se lea bien detrás de «Lo activas tú:» («Se lo pides a Claude…», «Aceptas sus pasos…»). 
- `lo_revisa: 'yo'` y `revision` van juntos y solo en pasos de Claude. `revision` se escribe para leerse detrás de «Lo revisas tú:».
- Si la plataforma no pinta las flechas, o `validar` dice «campo desconocido» de `lo_activa`, `lo_revisa` o `revision`, está sin actualizar: baja `index.html` y la carpeta `procesos/` de la última versión (https://github.com/6grados-es/plataforma), sin tocar `datos.js` ni `procesos/mis-procesos.json`.
- `n` va como texto: seguido desde 1 en la primera fase; una rama sigue la cuenta desde donde se separa (si se separa tras el paso 2, empieza en 3), sin saltos.
- `secuencial: true` cuando los pasos van en orden y las ramas van después del camino principal (pulsar una casilla de la tabla marca hecho todo lo de antes). `false` cuando una rama sustituye a pasos del camino principal (el cliente dice que no y no hay reparación): con `true`, ese caso saldría con pasos marcados que no pasaron.
- Los subpasos son frases cortas en el orden en que pasan; el que llama a otra skill acaba en `→ /nombre`.
- Los ids de paso no se repiten en todo el proceso.

**Casos en marcha** (opcional): si la persona tiene casos ya empezados, cada uno es una ejecución. La tabla del pie y «Qué toca ahora» salen de aquí:

```js
{ id: 'e1', nombre: 'P-2026-014', tipo: 'presupuesto', sub: 'Presupuesto', desde: '2026-12-01',
  pasos: { p1: 'hecho', p2: 'en-marcha' },   // hecho, por-revisar (solo con lo_revisa), en-marcha o pendiente; lo que no está, pendiente
  vence: { p2: '2026-12-15T13:00:00+01:00' } } // cuándo debería estar hecho el paso en marcha
```

«Qué toca ahora» los coloca en Retrasado (pasó su hora), Toca hoy (hoy o sin hora) o Próximamente. Si otra app de la persona lleva los casos, lo suyo es que sea esa app la que escriba las ejecuciones; aquí solo se ponen a mano los que diga la persona.

## Lo que no hace

- No crea las skills de los pasos: las deja `por_crear`. Crearlas es otro trabajo, una a una.
- No se inventa pasos ni activadores: lo que no sabe, lo pregunta o lo deja marcado.
- No escribe datos privados de terceros (datos de salud, cuentas, documentos de identidad). En el proceso van los pasos, no los casos de nadie; en las ejecuciones, el caso va por su referencia o por el nombre con el que lo llama la persona («Panadería Ruiz»), sin más datos suyos.
