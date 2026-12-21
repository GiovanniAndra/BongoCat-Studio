import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { encodeRgbaToPng } from '../src/core/asset-manager';
import { buildCharacterProjectFromAssets } from '../src/core/character-engine';
import { exportCharacterPackage, importCharacterPackage } from '../src/core/project-manager';
import { PROJECT_SCHEMA_VERSION } from '../src/shared/types';
import { validateAndMigrateProject } from '../src/shared/schemas';

describe('Projects & Portable Packages', () => {
  it('migrates v1 project schema to current v2 schema', () => {
    const v1 = {
      id: 'legacy-1',
      schemaVersion: 1,
      name: 'Legacy Cat',
      modelType: 'png',
      assets: [{ id: 'a1', relativePath: 'assets/cat.png', kind: 'sprite' }],
      animations: [{ id: 's1', name: 'Idle', stateType: 'Idle', frames: [{ assetId: 'a1', durationMs: 120 }] }],
    };

    const migrated = validateAndMigrateProject(v1);
    expect(migrated.schemaVersion).toBe(PROJECT_SCHEMA_VERSION);
    expect(migrated.animations[0].layer).toBe('body');
    expect(migrated.animations[0].proceduralMotion?.breatheAmpY).toBe(4);
  });

  it('exports and imports a .bcatpkg package with SHA-256 verification and rejects tampered/executable entries', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'bcat-pkg-'));
    try {
      const charDir = path.join(tmp, 'src-char');
      await fs.mkdir(path.join(charDir, 'assets'), { recursive: true });
      const png = encodeRgbaToPng(new Uint8ClampedArray(2 * 2 * 4).fill(255), 2, 2);
      await fs.writeFile(path.join(charDir, 'assets', 'sprite.png'), png);

      const project = buildCharacterProjectFromAssets({
        id: 'char-test',
        name: 'Pack Cat',
        modelType: 'png',
        assets: [
          {
            id: 'a1',
            name: 'sprite.png',
            kind: 'sprite',
            relativePath: 'assets/sprite.png',
            mimeType: 'image/png',
            width: 2,
            height: 2,
          },
        ],
        framePlan: [{ assetId: 'a1', durationMs: 150 }],
      });

      const zipOut = path.join(tmp, 'pack.bcatpkg');
      await exportCharacterPackage(project, charDir, zipOut);

      const zipBytes = await fs.readFile(zipOut);
      const importedDir = path.join(tmp, 'dst-char');
      const result = await importCharacterPackage(zipBytes, importedDir, 'char-imported');

      expect(result.project.id).toBe('char-imported');
      expect(result.project.name).toBe('Pack Cat');
      expect(result.verifiedFiles).toBe(2);

      // Tamper test: inject executable script into zip
      const tamperedZip = await JSZip.loadAsync(zipBytes);
      tamperedZip.file('evil.js', 'console.log("bad")');
      const evilBuf = await tamperedZip.generateAsync({ type: 'nodebuffer' });

      await expect(
        importCharacterPackage(evilBuf, path.join(tmp, 'evil-dst'), 'evil-id')
      ).rejects.toThrow(/executável/i);
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });
});
