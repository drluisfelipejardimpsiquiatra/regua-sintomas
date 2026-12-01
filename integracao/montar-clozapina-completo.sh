#!/bin/sh
# Junta as regras e o recebimento num só arquivo para colar no Apps Script (uma única colagem).
cd "$(dirname "$0")/.." && { echo "// ARQUIVO GERADO por integracao/montar-clozapina-completo.sh: não editar aqui."; echo "// Fontes: clozapina-regras.js + integracao/clozapina.gs"; cat clozapina-regras.js; echo; cat integracao/clozapina.gs; } > integracao/clozapina-completo.gs
