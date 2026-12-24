#!/bin/bash
# instalar-mac.sh - instala (o pone al día) la app de edición de vídeo de 6 Grados en este Mac.
#
#   curl -fsSL https://raw.githubusercontent.com/6grados-es/6g-skills/main/edicion/instalar-mac.sh | bash
#   bash instalar-mac.sh --sin-abrir        instala sin abrir la app (para pruebas)
#   EDICION_DESTINO=<carpeta> bash instalar-mac.sh   en otra carpeta (por defecto ~/6g-edicion)
#
# La app es privada: hace falta una cuenta de GitHub a la que 6 Grados haya dado acceso. Este instalador lo comprueba
# antes de bajar nada y, si falta, dice qué pedir. Al poner al día cambia solo la app: tus vídeos (datos/), tu cerebro
# (cerebro/) y lo que hayas añadido a la biblioteca (biblioteca/) no se tocan.
set -e
REPO="6grados-es/6g-edicion"
DEST="${EDICION_DESTINO:-$HOME/6g-edicion}"
ok()   { printf '  ✔ %s\n' "$1"; }
mal()  { printf '  ✘ %s\n' "$1"; exit 1; }

# Todo va dentro de una función: con «curl … | bash», bash lee el guion entero antes de empezar y nada se come el resto.
principal() {
  echo "==> App de edición de 6 Grados - instalador de Mac"
  [ "$(uname)" = "Darwin" ] || mal "Este instalador es para Mac. En Windows abre PowerShell y pega:
       irm https://raw.githubusercontent.com/6grados-es/6g-skills/main/edicion/instalar-windows.ps1 | iex"

  # 1. Homebrew (pone node, ffmpeg, whisper-cpp y gh). Si falta, lo instala la persona: pide la contraseña del Mac.
  if ! command -v brew >/dev/null 2>&1; then
    for b in /opt/homebrew/bin/brew /usr/local/bin/brew; do [ -x "$b" ] && eval "$("$b" shellenv)" && break; done
  fi
  command -v brew >/dev/null 2>&1 || mal "Falta Homebrew. Abre la app Terminal, pega esto y escribe la contraseña de tu Mac cuando te la pida:
       /bin/bash -c \"\$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)\"
       Cuando termine, vuelve a lanzar este instalador."
  ok "Homebrew"

  # 2. GitHub: la app es privada y se baja con tu cuenta.
  if ! command -v gh >/dev/null 2>&1; then echo "  … instalando gh (GitHub)"; brew install gh >/dev/null || mal "No se ha podido instalar gh"; fi
  if ! gh auth status >/dev/null 2>&1; then
    mal "Falta entrar en GitHub con tu cuenta. En la app Terminal escribe:  gh auth login
       (elige GitHub.com, HTTPS y «Login with a web browser»; el código y la contraseña los pones tú). Luego repite este instalador."
  fi
  USUARIO="$(gh api user --jq .login 2>/dev/null || true)"
  gh api "repos/$REPO" --jq .name >/dev/null 2>&1 || mal "Tu cuenta de GitHub ($USUARIO) todavía no tiene acceso a la app.
       Pide a 6 Grados (hola@6grados.es) que te den acceso con tu usuario «${USUARIO}», acepta la invitación que te llega
       por correo y repite este instalador."
  ok "GitHub ($USUARIO) con acceso a la app"

  # 3. La app: se baja entera y se copia encima; lo tuyo (datos, cerebro, biblioteca) no viene en ella y no se toca.
  tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
  gh api "repos/$REPO/tarball/main" > "$tmp/app.tar.gz" || mal "No he podido bajar la app. Mira si tienes internet y repite."
  mkdir -p "$tmp/app" && tar -xzf "$tmp/app.tar.gz" --strip-components 1 -C "$tmp/app"
  [ -f "$tmp/app/servidor.mjs" ] && [ -f "$tmp/app/instalar.sh" ] || mal "La descarga no trae la app. Avisa a 6 Grados (hola@6grados.es)."
  [ -d "$DEST" ] && ACTUALIZA=1
  mkdir -p "$DEST"
  rsync -a --exclude datos --exclude cerebro --exclude biblioteca "$tmp/app/" "$DEST/"
  [ -n "$ACTUALIZA" ] && ok "app puesta al día en $DEST (tus vídeos y tu cerebro, intactos)" || ok "app en $DEST"

  # 4. Lo demás (node, ffmpeg, whisper, el modelo de transcripción, cerebro y biblioteca) lo hace el instalador de la app.
  cd "$DEST"
  bash instalar.sh "$@" </dev/null

  echo ""
  echo "Siguientes pasos:"
  echo "  1. En la app de Claude, pestaña Code, abre la carpeta $DEST como carpeta de trabajo."
  echo "  2. Pídele: «Lee CLAUDE.md y dime cómo empiezo un vídeo»."
  echo "  3. La próxima vez, la app se abre con doble clic en «Abrir edición.command», dentro de esa carpeta."
}
principal "$@"
