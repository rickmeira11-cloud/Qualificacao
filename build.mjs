// Gera js/app.js a partir de src/*.js (ordem alfabética). Rode: node build.mjs
// O app continua sendo um único arquivo estático (js/app.js); src/ é só para manutenção.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.dirname(fileURLToPath(import.meta.url));
export function montar(){
  const partes = fs.readdirSync(path.join(dir, 'src')).filter(f => f.endsWith('.js')).sort()
    .map(f => fs.readFileSync(path.join(dir, 'src', f), 'utf8').replace(/\n$/, ''));
  return '(function(){\n' + partes.join('\n') + '\n})();\n';
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { fs.writeFileSync(path.join(dir, 'js/app.js'), montar()); console.log('js/app.js gerado.'); }
