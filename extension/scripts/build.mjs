import { build, context } from 'esbuild';
import { cp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const isWatch = process.argv.includes('--watch');
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');

const entryPoints = [
  path.join(root, 'src/background/service-worker.js'),
  path.join(root, 'src/content/youtube-extractor.js'),
  path.join(root, 'src/popup/popup.js'),
  path.join(root, 'src/options/options.js')
];

const common = {
  entryPoints,
  outbase: path.join(root, 'src'),
  outdir: path.join(dist, 'src'),
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['chrome114'],
  sourcemap: true
};

async function copyStaticAssets() {
  await mkdir(path.join(dist, 'src/popup'), { recursive: true });
  await mkdir(path.join(dist, 'src/options'), { recursive: true });

  await cp(path.join(root, 'manifest.json'), path.join(dist, 'manifest.json'));
  await cp(path.join(root, 'src/popup/index.html'), path.join(dist, 'src/popup/index.html'));
  await cp(path.join(root, 'src/popup/popup.css'), path.join(dist, 'src/popup/popup.css'));
  await cp(path.join(root, 'src/options/index.html'), path.join(dist, 'src/options/index.html'));
}

async function run() {
  await rm(dist, { recursive: true, force: true });
  await copyStaticAssets();

  if (isWatch) {
    const ctx = await context(common);
    await ctx.watch();
    console.log('Watching extension sources...');
    return;
  }

  await build(common);
  console.log('Build complete: extension/dist');
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
