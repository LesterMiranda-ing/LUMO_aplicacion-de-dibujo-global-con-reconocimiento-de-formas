// Empaqueta el renderer (sin nodeIntegration) y copia HTML/CSS a dist/renderer.
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const root = path.join(__dirname, '..');
const out = path.join(root, 'dist', 'renderer');
fs.mkdirSync(out, { recursive: true });

esbuild.buildSync({
  entryPoints: {
    app: path.join(root, 'src/renderer/app.ts'),
    settings: path.join(root, 'src/renderer/settings-entry.ts'),
  },
  bundle: true, format: 'iife', platform: 'browser', target: 'chrome120',
  outdir: out, sourcemap: true, logLevel: 'info',
});

for (const f of fs.readdirSync(path.join(root, 'src/renderer'))) {
  if (/\.(html|css)$/i.test(f)) fs.copyFileSync(path.join(root, 'src/renderer', f), path.join(out, f));
}
fs.copyFileSync(path.join(root, 'src/ui/ui.css'), path.join(out, 'ui.css'));
console.log('renderer empaquetado en', out);
