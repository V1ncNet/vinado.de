/**
 * Fails if package.json contains npm overrides that are no longer needed.
 *
 * Resolves the newest dependency tree without any overrides and audits it.
 * An override is needed as long as npm audit still reports its package, either
 * directly or through a vulnerable dependency. This assumes that every override
 * exists because of a security advisory.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function listOverrides(overrides, parents = []) {
  return Object.entries(overrides).flatMap(([key, value]) => {
    if (typeof value === 'object') return listOverrides(value, [...parents, key]);
    const path = key === '.' ? parents : [...parents, key];
    return [{ path: path.join(' > '), name: path.at(-1).replace(/(?<=.)@.*$/, '') }];
  });
}

function auditWithoutOverrides({ overrides, ...manifest }) {
  const directory = mkdtempSync(join(tmpdir(), 'check-overrides-'));
  const npm = (...args) => spawnSync('npm', args, { cwd: directory, encoding: 'utf8' });
  try {
    writeFileSync(join(directory, 'package.json'), JSON.stringify(manifest));
    const install = npm('install', '--package-lock-only', '--ignore-scripts', '--no-audit');
    if (install.status !== 0) throw new Error(`npm install failed\n${install.stderr}`);
    const audit = npm('audit', '--json');
    const { vulnerabilities } = JSON.parse(audit.stdout);
    if (!vulnerabilities) throw new Error(`npm audit failed\n${audit.stdout}`);
    return vulnerabilities;
  } finally {
    rmSync(directory, { recursive: true });
  }
}

const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
const overrides = listOverrides(manifest.overrides ?? {});
const vulnerabilities = overrides.length > 0 ? auditWithoutOverrides(manifest) : {};

for (const { path, name } of overrides) {
  if (Object.hasOwn(vulnerabilities, name)) {
    console.log(`needed    ${path}`);
  } else {
    console.log(`obsolete  ${path}`);
    process.exitCode = 1;
  }
}

if (process.exitCode) {
  console.error('\nRemove the obsolete overrides from package.json, then run "npm update" and "npm audit".');
}
