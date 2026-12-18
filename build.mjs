import { build, transform } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';

const result = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  write: false,
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  minify: true,
  charset: 'utf8',
  legalComments: 'inline'
});

const cssResult = await transform(await readFile('src/style.css', 'utf8'), {
  loader: 'css',
  minify: true,
  charset: 'utf8'
});

let javascript = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const template = await readFile('src/template.html', 'utf8');
const license = await readFile('node_modules/three/LICENSE', 'utf8');
const html = template
  .replace('/*__STYLE__*/', () => cssResult.code)
  .replace('/*__BUNDLE__*/', () => javascript)
  .replace('<!--__LICENSE__-->', () => `<!--\nВбудовано Three.js r170 та OrbitControls. Ліцензія Three.js:\n\n${license.replace(/--/g, '—')}\n-->`);

await writeFile('index.html', html);
console.log(`Готово: index.html (${(Buffer.byteLength(html) / 1024).toFixed(0)} КБ). Усі залежності вбудовано.`);
