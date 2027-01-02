import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.cwd(), 'cloud/worker/public/assets');

await Promise.all([
  build({
    entryPoints: [path.join(root, 'portfolio.js')],
    outfile: path.join(root, 'portfolio.min.js'),
    minify: true,
    legalComments: 'none',
    target: ['es2020'],
  }),
  build({
    entryPoints: [path.join(root, 'portfolio.css')],
    outfile: path.join(root, 'portfolio.min.css'),
    minify: true,
    legalComments: 'none',
  }),
]);

for (const name of ['portfolio.js', 'portfolio.min.js', 'portfolio.css', 'portfolio.min.css']) {
  const size = fs.statSync(path.join(root, name)).size;
  console.log(`${name}: ${(size / 1024).toFixed(1)} KB`);
}
