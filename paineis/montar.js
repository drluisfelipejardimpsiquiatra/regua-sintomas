#!/usr/bin/env node
// Monta paineis/pressao-glicemia.html (página publicada como artefato "Pressão e Glicemia") a partir do fonte,
// colando o motor de busca (../busca-vsaude.js) e as regras clínicas (../vitais-regras.js), que são a fonte única.
// Uso: node paineis/montar.js
const fs = require("fs"), path = require("path");
const raiz = path.join(__dirname, "..");
const ler = (f) => fs.readFileSync(path.join(raiz, f), "utf8").replace(/\nif \(typeof module !== "undefined"\) module\.exports = \w+;\s*$/, "\n");
let src = fs.readFileSync(path.join(__dirname, "pressao-glicemia.src.html"), "utf8");
src = src.replace("/*@@BUSCAVS@@*/", () => ler("busca-vsaude.js")).replace("/*@@VITAIS@@*/", () => "/* VitaisRegras início */\n" + ler("vitais-regras.js") + "/* VitaisRegras fim */");
if (/@@\w+@@/.test(src)) throw new Error("marcador não substituído");
fs.writeFileSync(path.join(__dirname, "pressao-glicemia.html"), src);
console.log("paineis/pressao-glicemia.html:", src.length, "bytes");
