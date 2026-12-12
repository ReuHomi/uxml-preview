import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import isolated from './script-heights-r4.json';
import historical from './text.json';
import { afterAll, describe, expect, it } from 'vitest';

const versionDir = resolve(process.cwd(), 'tests/layout/unity/6000.7.0f1');
const tempRoots: string[] = [];
const expectedDumpSha256 = '8d71e4d8c5145cd728857a565f3e69cfcad7e20df6a498c3f58ad3f431ef32ae';

function run(script: string, cwd: string) {
  return spawnSync(process.execPath, [script], { cwd, encoding: 'utf8' });
}

function cloneFixture() {
  const temp = mkdtempSync(join(tmpdir(), 'unity-text-verify-'));
  tempRoots.push(temp);
  const clone = join(temp, '6000.7.0f1');
  cpSync(join(versionDir, 'text'), join(clone, 'text'), { recursive: true });
  for (const name of ['text.uxml', 'text.json', 'controls.json']) {
    cpSync(join(versionDir, name), join(clone, name));
  }
  return clone;
}

function snapshot(dir: string): Record<string, Buffer> {
  const files: Record<string, Buffer> = {};
  const walk = (path: string, relative: string) => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const entryPath = join(path, entry.name);
      const key = join(relative, entry.name);
      if (entry.isDirectory()) walk(entryPath, key);
      else files[key] = readFileSync(entryPath);
    }
  };
  walk(join(dir, 'text'), 'text');
  for (const name of ['text.uxml', 'text.json', 'controls.json']) files[name] = readFileSync(join(dir, name));
  return files;
}

function dumpFingerprint(dir: string): string {
  const dumpDir = join(dir, 'text');
  const names = readdirSync(dumpDir).filter(name => name.endsWith('.json')).sort();
  const contents = names.map(name => [name, readFileSync(join(dumpDir, name), 'utf8').replaceAll('\r\n', '\n')]);
  return createHash('sha256').update(JSON.stringify(contents)).digest('hex');
}

afterAll(() => {
  for (const temp of tempRoots) rmSync(temp, { recursive: true, force: true });
});

describe('Unity 6000.7.0f1 text dumps', () => {
  it('verifies solo and summary dumps without writing files', () => {
    expect(dumpFingerprint(versionDir)).toBe(expectedDumpSha256);
    const before = snapshot(versionDir);
    const solo = run(join(versionDir, 'text', 'solo.mjs'), versionDir);
    expect(solo.status, solo.stderr).toBe(0);
    expect(solo.stdout).toContain('probes checked');

    const summary = run(join(versionDir, 'text', 'summarize.mjs'), versionDir);
    expect(summary.status, summary.stderr).toBe(0);
    expect(summary.stdout).toContain('text.json matches');
    expect(summary.stdout).toContain('controls.json matches');
    expect(snapshot(versionDir)).toEqual(before);
  });

  it('rejects a repeated source string and a changed committed dump in isolated copies', () => {
    const soloCopy = cloneFixture();
    const uxmlPath = join(soloCopy, 'text.uxml');
    const source = readFileSync(uxmlPath, 'utf8');
    const repeated = source.replace('text="   alpha"', 'text="a b c"');
    expect(repeated).not.toBe(source);
    writeFileSync(uxmlPath, repeated);
    const repeatedResult = run(join(soloCopy, 'text', 'solo.mjs'), soloCopy);
    expect(repeatedResult.status).not.toBe(0);
    expect(repeatedResult.stderr + repeatedResult.stdout).toMatch(/repeats a text string/);

    const summaryCopy = cloneFixture();
    const dumpPath = join(summaryCopy, 'text', 'plain.json');
    const dump = JSON.parse(readFileSync(dumpPath, 'utf8')) as { elements: Array<{ depth: number; w: number }> };
    const row = dump.elements.find(element => element.depth === 1);
    if (!row) throw new Error('plain.json has no root row');
    row.w += 1;
    writeFileSync(dumpPath, JSON.stringify(dump));
    expect(dumpFingerprint(summaryCopy)).not.toBe(expectedDumpSha256);
    const changedResult = run(join(summaryCopy, 'text', 'summarize.mjs'), summaryCopy);
    expect(changedResult.status).not.toBe(0);
  });
});

it('matches all isolated script heights from script-heights-r4.json', () => {
  expect(isolated.sizes).toEqual(historical.sizes);
  expect(isolated.scripts).toEqual(historical.scripts);
});
