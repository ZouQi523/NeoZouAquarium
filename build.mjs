import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const [html, css, license] = await Promise.all(
  ['index.html', 'style.css', 'node_modules/three/LICENSE'].map((f) => readFile(f, 'utf8')),
);
const bundle = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'iife',
  target: 'es2020',
  minify: true,
  write: false,
  legalComments: 'inline',
});
const js = bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const terms = await readFile('LICENSE', 'utf8');
const result = html
  .replace('<link rel="stylesheet" href="./style.css">', () => '<style>' + css + '</style>')
  .replace(/<script type="importmap">.*?<\/script>/, '')
  .replace(
    '<script type="module" src="./src/main.js"></script>',
    () => '<script>\n/*! ' + terms + '\nThree.js\n' + license + '*/\n' + js + '\n</script>',
  );
await writeFile('Reef.html', result);
console.log('Built standalone Reef.html');
