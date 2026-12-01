# App de edición de vídeo de 6 Grados: instalador

Instala (o pone al día) la **app de edición de 6 Grados**: una web en tu ordenador para cortar y editar tus vídeos de redes con Claude. Tú grabas y dejas notas; Claude corta, monta las capas (textos, imágenes, subtítulos, música) y te enseña un borrador rápido hasta que lo apruebas y sale el final.

Hay un instalador para cada sistema. Los dos hacen lo mismo.

## Antes: acceso a la app

La app es privada. Necesitas una cuenta de GitHub (gratis, en https://github.com/signup) y que 6 Grados te dé acceso: manda tu usuario de GitHub a hola@6grados.es y acepta la invitación que te llega por correo. El instalador lo comprueba antes de bajar nada y te dice qué falta.

## Si tienes Mac

Abre la aplicación **Terminal**, pega esta línea y pulsa Intro:

```
curl -fsSL https://raw.githubusercontent.com/6grados-es/6g-skills/main/edicion/instalar-mac.sh | bash
```

## Si tienes Windows

Abre **PowerShell** (menú Inicio, escribe «PowerShell»), pega esta línea y pulsa Intro:

```
irm https://raw.githubusercontent.com/6grados-es/6g-skills/main/edicion/instalar-windows.ps1 | iex
```

## O pídeselo a Claude

En la pestaña **Code** de la app de Claude, pega el prompt «Instalar la app de edición de 6 Grados» que tienes en tu plataforma de 6 Grados, o este:

```
Instálame la app de edición de 6 Grados. Mira si este ordenador es Windows o Mac y lanza el instalador que toque de https://github.com/6grados-es/6g-skills/tree/main/edicion (instalar-mac.sh en Mac, instalar-windows.ps1 en Windows). Si dice que falta entrar en GitHub o el acceso a la app, dime exactamente qué hacer y espera. Al acabar, abre la carpeta de la app, lee su CLAUDE.md y explícame en dos líneas cómo empiezo un vídeo.
```

## Qué hace

1. Pone lo que necesita la app si no lo tienes: Node.js, ffmpeg, whisper (para transcribir) y GitHub CLI. En Mac con Homebrew (si falta, te dice cómo ponerlo; la contraseña del Mac la escribes tú); en Windows con winget.
2. Comprueba que has entrado en GitHub (`gh auth login`, lo haces tú) y que tu cuenta tiene acceso a la app.
3. Baja la app a la carpeta **6g-edicion** de tu usuario, con su cerebro de edición (fichas de cómo se corta y se edita) y su biblioteca (música, sonidos y scripts).
4. Baja el modelo de transcripción (unos 470 MB, solo la primera vez) y abre la app en el navegador: http://localhost:4710

## Poner al día

Lanza el mismo instalador otra vez. Cambia solo la app: tus vídeos (`datos`), tu cerebro (`cerebro`) y lo que hayas añadido o cambiado en la biblioteca no se tocan.

## Abrirla otra vez

- Mac: doble clic en **Abrir edición.command**, dentro de la carpeta 6g-edicion.
- Windows: doble clic en **Abrir edicion.bat**, dentro de la carpeta 6g-edicion.

Cierra la ventana que se abre para apagar la app.

## En Windows

Corte y edición funcionan igual que en Mac. Lo que necesita el entorno de visión (poner un texto detrás de la persona y el juez que mira si una capa tapa la cara) y los formatos de vídeo del equipo son, por ahora, solo de Mac: la app lo dice y sigue sin ello. El instalador de Windows está probado simulándolo desde un Mac; en un Windows de verdad, todavía no.

## Otra carpeta

- Mac: `EDICION_DESTINO="/ruta/a/la/carpeta" bash instalar-mac.sh`
- Windows: `powershell -ExecutionPolicy Bypass -File instalar-windows.ps1 -Destino "C:\ruta\a\la\carpeta"`
