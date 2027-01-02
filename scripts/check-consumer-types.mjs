// Type-checks the built declarations as a consumer with `moduleResolution: NodeNext` sees them.
// Run after `pnpm build`. Astra's 0.9.0 review found 30 TS2834 errors there (relative imports
// without an extension), also in the published 0.8.0; the Bundler check could not see them.
// Effects: writes a throwaway consumer project under os.tmpdir() and removes it.
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const dir = mkdtempSync(join(tmpdir(), 'uxml-consumer-'));
try {
  mkdirSync(join(dir, 'node_modules'));
  symlinkSync(root, join(dir, 'node_modules', 'uxml-preview'), 'junction');
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'consumer', private: true, type: 'module' }));
  writeFileSync(join(dir, 'a.ts'), [
    "import { parse, readFontAsset, render, type ImageAsset, type ResolvedImport } from 'uxml-preview';",
    "import { prepareSvg } from 'uxml-preview/svg';",
    "import { buildGuidIndex, readFontAsset as nodeReadFontAsset } from 'uxml-preview/unity-project';",
    'export const used: unknown[] = [parse, render, prepareSvg, buildGuidIndex, readFontAsset, nodeReadFontAsset];',
    'export type Used = ImageAsset | ResolvedImport;',
    "parse('', undefined, { resolveImport: (url: string): string | null => url });",
    "parse('', undefined, { resolveImport: (url, from) => ({ text: '', id: `${from}/${url}` }) });",
  ].join('\n'));
  let failed = false;
  for (const resolution of ['NodeNext', 'Bundler']) {
    const config = {
      compilerOptions: {
        module: resolution === 'NodeNext' ? 'NodeNext' : 'ESNext', moduleResolution: resolution,
        strict: true, noEmit: true, skipLibCheck: false, target: 'ES2022', lib: ['ES2022', 'DOM'],
        types: [],
      },
      files: ['a.ts'],
    };
    writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify(config));
    const run = spawnSync(process.execPath, [join(root, 'node_modules/typescript/bin/tsc'), '-p', dir], { encoding: 'utf8' });
    const errors = (run.stdout.match(/error TS\d+/g) ?? []).length;
    console.log(`consumer types (${resolution}): ${errors === 0 && run.status === 0 ? 'ok' : `${errors} errors`}`);
    if (run.status !== 0) { failed = true; console.error(run.stdout.split('\n').slice(0, 8).join('\n')); }
  }
  if (failed) process.exitCode = 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
