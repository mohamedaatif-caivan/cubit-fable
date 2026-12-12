import { defineConfig, type Plugin } from 'vitest/config';
import preact from '@preact/preset-vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

/**
 * Writes dist/sw.js after the build: a small service worker that precaches
 * every built file, so the app works offline. The cache name is a hash of the
 * files, so any change produces a new worker that installs in the background.
 */
function serviceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'cubit-service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      const files: string[] = [];
      const walk = (dir: string) => {
        for (const name of readdirSync(dir)) {
          const full = join(dir, name);
          if (statSync(full).isDirectory()) walk(full);
          else if (name !== 'sw.js') files.push(relative(outDir, full).split('\\').join('/'));
        }
      };
      walk(outDir);
      files.sort();
      const hash = createHash('sha256');
      for (const f of files) hash.update(f).update(readFileSync(join(outDir, f)));
      const version = hash.digest('hex').slice(0, 12);
      const template = readFileSync(new URL('./src/sw.template.js', import.meta.url), 'utf8');
      const urls = ['./', ...files.map((f) => './' + f)];
      writeFileSync(
        join(outDir, 'sw.js'),
        template.replace('__VERSION__', version).replace("'__FILES__'", JSON.stringify(urls, null, 2)),
      );
    },
  };
}

export default defineConfig({
  // Relative paths, so the build works under any GitHub Pages repository name.
  base: './',
  plugins: [preact(), serviceWorker()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: { target: 'es2020', sourcemap: false },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
