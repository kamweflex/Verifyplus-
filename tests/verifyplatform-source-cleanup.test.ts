import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const retiredProviderName = ['zain', 'verify'].join('');
const retiredProviderHost = ['zainverify', 'com', 'ng'].join('.');

function collectSourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return collectSourceFiles(path);
    return /\.(?:ts|tsx|js|jsx)$/i.test(entry.name) ? [path] : [];
  });
}

describe('VerifyPlatform-only active source', () => {
  it('contains no retired provider name or host in application and Worker source', () => {
    for (const root of ['../src', '../cloudflare']) {
      const directory = fileURLToPath(new URL(root, import.meta.url));
      for (const path of collectSourceFiles(directory)) {
        const source = readFileSync(path, 'utf8').toLowerCase();
        assert.ok(!source.includes(retiredProviderName), 'Retired provider label remains in active source: ' + path);
        assert.ok(!source.includes(retiredProviderHost), 'Retired provider host remains in active source: ' + path);
      }
    }
  });
});
