#!/bin/bash
# instalar.sh — desvío: la plataforma vive desde el 12-dic-2026 en https://github.com/6grados-es/plataforma
# Los prompts ya enviados siguen llamando a esta dirección; aquí solo se lanza el instalador nuevo.
# PLATAFORMA_ACTUALIZAR y PLATAFORMA_DESTINO se respetan (llegan tal cual al instalador nuevo).
set -euo pipefail
NUEVO="https://raw.githubusercontent.com/6grados-es/plataforma/main/instalar.sh"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
# Si la dirección directa falla (a veces tarda en responder), el mismo instalador sale del zip del repositorio.
if ! curl -fsSL "$NUEVO" -o "$TMP/instalar.sh" 2>/dev/null; then
  curl -fsSL "https://github.com/6grados-es/plataforma/archive/refs/heads/main.zip" -o "$TMP/p.zip" && unzip -qo "$TMP/p.zip" "plataforma-main/instalar.sh" -d "$TMP" && mv "$TMP/plataforma-main/instalar.sh" "$TMP/instalar.sh" \
    || { echo "  ✘ No puedo bajar la plataforma de GitHub. Mira la conexión y prueba otra vez." >&2; exit 1; }
fi
export PLATAFORMA_ACTUALIZAR="${PLATAFORMA_ACTUALIZAR:-}" PLATAFORMA_DESTINO="${PLATAFORMA_DESTINO:-}"
bash "$TMP/instalar.sh"
