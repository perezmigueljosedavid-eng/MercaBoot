/**
 * Los documentos están en orden: todo enlace a un archivo del repositorio apunta a algo que existe, la portada lleva a la
 * documentación y la documentación tiene su índice.
 * Se corren con:  npm test   (Node 22.18 o más nuevo).
 * Autor: José David Pérez Miguel
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { test } from 'node:test';

function markdowns(dir) {
  return readdirSync(dir).flatMap((n) => {
    if (n === 'node_modules' || n === '.git') return [];
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return markdowns(p);
    return n.endsWith('.md') ? [p] : [];
  });
}

const docs = ['README.md', 'LEEME.md', 'AGENTS.md', ...markdowns('docs')];

test('todo enlace relativo de los documentos apunta a un archivo que existe', () => {
  const rotos = [];
  for (const archivo of docs) {
    const texto = readFileSync(archivo, 'utf8').replace(/```[\s\S]*?```/g, ''); // el código de ejemplo no cuenta
    for (const m of texto.matchAll(/\]\(([^)\s]+)\)/g)) {
      const destino = m[1].split('#')[0];
      if (!destino || /^(https?:|mailto:|tel:)/i.test(destino)) continue;
      const ruta = normalize(join(dirname(archivo), decodeURIComponent(destino)));
      if (!existsSync(ruta)) rotos.push(`${archivo} → ${m[1]}`);
    }
  }
  assert.deepEqual(rotos, [], 'enlaces rotos');
});

test('la portada lleva a la documentación, a las descargas y a la seguridad', () => {
  const r = readFileSync('README.md', 'utf8');
  assert.match(r, /\]\(docs\/README\.md\)/);
  assert.match(r, /releases\/latest/);
  assert.match(r, /\]\(docs\/SEGURIDAD\.md\)/);
  assert.match(r, /\]\(docs\/IPHONE-Y-COMPUTADORA\.md\)/);
});

test('el índice de la documentación enlaza a cada documento de la carpeta docs', () => {
  const indice = readFileSync('docs/README.md', 'utf8');
  const faltan = readdirSync('docs')
    .filter((n) => n.endsWith('.md') && n !== 'README.md')
    .filter((n) => !indice.includes(`(${n})`));
  assert.deepEqual(faltan, [], 'documentos que no salen en docs/README.md');
  assert.match(indice, /\]\(play\/LEEME\.md\)/);
});

test('en la raíz del proyecto solo quedan los archivos que tienen que estar ahí', () => {
  const permitidos = new Set([
    '.git', '.gitattributes', '.claude', '.github', '.gitignore', 'AGENTS.md', 'LEEME.md', 'LICENSE', 'README.md', 'THIRD-PARTY-LICENSES.md', 'app.config.js', 'app.json', 'assets',
    'disparador-aab.txt', 'disparador-apk.txt', 'disparador-web.txt', 'docs', 'eas.json', 'eslint.config.js', 'index.js', 'node_modules', 'package-lock.json',
    'package.json', 'plugins', 'pruebas', 'public', 'publicar-web.txt', 'scripts', 'src', 'supabase', 'tsconfig.json', 'dist', 'dist-web', '.expo',
  ]);
  const sobran = readdirSync('.').filter((n) => !permitidos.has(n));
  assert.deepEqual(sobran, [], 'archivos sueltos en la raíz: muévelos a docs/ o a la carpeta que les toque');
});

test('la versión web solo se publica en GitHub Pages cuando se pide con publicar-web.txt', () => {
  const flujo = readFileSync('.github/workflows/publicar-web.yml', 'utf8');
  assert.match(flujo, /paths:\s*\[disparador-web\.txt, publicar-web\.txt\]/);
  // Todo paso que sube a gh-pages o arma la versión de Pages depende de que se haya pedido publicar.
  for (const paso of flujo.split(/\n\s+- (?=name:)/).filter((p) => /gh-pages|dist-pages/.test(p) && /git push/.test(p))) {
    assert.match(paso, /if:\s*steps\.modo\.outputs\.publicar == 'true'/, 'subir a gh-pages sin condición');
  }
});
