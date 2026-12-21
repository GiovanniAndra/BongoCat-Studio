import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateLive2DModelBundle } from '../src/integrations/live2d';

describe('Live2D Model Validator', () => {
  it('validates a complete .model3.json bundle and accurately reports missing external Cubism SDK', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'bcat-l2d-'));
    try {
      await fs.writeFile(path.join(tmp, 'model.moc3'), Buffer.from('MOC3'));
      await fs.writeFile(path.join(tmp, 'tex_00.png'), Buffer.from('PNG'));
      await fs.writeFile(path.join(tmp, 'model.physics3.json'), '{}');
      await fs.writeFile(path.join(tmp, 'happy.exp3.json'), '{}');
      await fs.writeFile(path.join(tmp, 'idle.motion3.json'), '{}');
      const modelPath = path.join(tmp, 'sample.model3.json');
      await fs.writeFile(
        modelPath,
        JSON.stringify({
          Version: 3,
          FileReferences: {
            Moc: 'model.moc3',
            Textures: ['tex_00.png'],
            Physics: 'model.physics3.json',
            Expressions: [{ Name: 'Happy', File: 'happy.exp3.json' }],
            Motions: { Idle: [{ File: 'idle.motion3.json' }] },
          },
        })
      );

      const res = await validateLive2DModelBundle(modelPath, path.join(tmp, 'no-sdk'));
      expect(res.valid).toBe(true);
      expect(res.sdkDetected).toBe(false);
      expect(res.sdkStatus).toBe('sdk-missing');
      expect(res.textures).toEqual(['tex_00.png']);
      expect(res.physicsFile).toBe('model.physics3.json');
      expect(res.expressionsCount).toBe(1);
      expect(res.motionsCount).toBe(1);
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });

  it('reports missing .moc3 or textures clearly', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'bcat-l2d-bad-'));
    try {
      const modelPath = path.join(tmp, 'broken.model3.json');
      await fs.writeFile(
        modelPath,
        JSON.stringify({
          Version: 3,
          FileReferences: {
            Moc: 'missing.moc3',
            Textures: ['missing.png'],
          },
        })
      );

      const res = await validateLive2DModelBundle(modelPath, path.join(tmp, 'no-sdk'));
      expect(res.valid).toBe(false);
      expect(res.sdkStatus).toBe('invalid-model');
      expect(res.missingFiles).toContain('missing.moc3');
      expect(res.missingFiles).toContain('missing.png');
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });
});
