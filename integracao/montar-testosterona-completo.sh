#!/bin/sh
# Junta as regras e o script do Google num só arquivo para colar no Apps Script (uma única colagem).
cd "$(dirname "$0")/.." && { echo "// ARQUIVO GERADO por integracao/montar-testosterona-completo.sh: não editar aqui."; echo "// Fontes: testosterona-regras.js + integracao/testosterona.gs"; cat testosterona-regras.js; echo; cat integracao/testosterona.gs; } > integracao/testosterona-completo.gs
