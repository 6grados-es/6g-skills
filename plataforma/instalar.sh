#!/bin/bash
# instalar.sh — desvío: la plataforma vive desde el 12-dic-2026 en https://github.com/6grados-es/plataforma
# Los prompts ya enviados siguen llamando a esta dirección; aquí solo se lanza el instalador nuevo.
# PLATAFORMA_ACTUALIZAR y PLATAFORMA_DESTINO se respetan (llegan tal cual al instalador nuevo).
set -euo pipefail
NUEVO="https://raw.githubusercontent.com/6grados-es/plataforma/main/instalar.sh"
TMP="$(mktemp)"; trap 'rm -f "$TMP"' EXIT
curl -fsSL "$NUEVO" -o "$TMP" || { echo "  ✘ No puedo bajar el instalador de $NUEVO. Prueba otra vez en un minuto." >&2; exit 1; }
export PLATAFORMA_ACTUALIZAR="${PLATAFORMA_ACTUALIZAR:-}" PLATAFORMA_DESTINO="${PLATAFORMA_DESTINO:-}"
bash "$TMP"
