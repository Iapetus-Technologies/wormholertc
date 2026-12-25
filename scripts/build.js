const { buildSync } = require('esbuild');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
fs.mkdirSync('dist', { recursive: true });
buildSync({
  entryPoints: ['index-ui.js', 'media-worker.js', 'license-reader.mjs'],
  // Render only the project's own license at build time.
  define: { LICENSE_HTML: JSON.stringify(require('marked').parse(fs.readFileSync('LICENSE.md', 'utf8'))) },
  bundle: true,
  outdir: 'dist',
  format: 'esm',
  minify: true,
  external: ['/dist/manrope.woff2', 'node:crypto', 'crypto'],
});
execFileSync(
  process.execPath,
  [
    'node_modules/tailwindcss/lib/cli.js',
    '--content',
    './index.html,./index-ui.js',
    '--minify',
    '-o',
    'dist/base.css',
  ],
  { stdio: 'inherit' },
);
const icons = 'node_modules/@fortawesome/fontawesome-free';
const font = 'node_modules/@fontsource-variable/manrope';
fs.copyFileSync(font + '/files/manrope-latin-wght-normal.woff2', 'dist/manrope.woff2');
fs.copyFileSync(icons + '/webfonts/fa-solid-900.woff2', 'dist/fa-solid-900.woff2');
fs.writeFileSync(
  'dist/icons.css',
  fs.readFileSync(icons + '/css/all.min.css', 'utf8').replaceAll('../webfonts/', ''),
);
fs.copyFileSync('LICENSE.md', 'dist/license.txt');
fs.copyFileSync(icons + '/LICENSE.txt', 'dist/icons-license.txt');
fs.copyFileSync(font + '/LICENSE', 'dist/font-license.txt');

// Preserve the notices for libraries compiled into the browser bundle.
const cryptoPackages = ['@hpke/core', '@hpke/common', '@hpke/ml-kem', 'mlkem'];
fs.writeFileSync(
  'dist/crypto-licenses.txt',
  cryptoPackages.map(name => name + '\n\n' + fs.readFileSync('node_modules/' + name + '/LICENSE', 'utf8')).join('\n'),
);
