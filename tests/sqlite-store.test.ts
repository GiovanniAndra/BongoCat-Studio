import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SqliteStudioStore } from '../src/main/storage/sqlite-store';
import { DEMO_CHARACTER_ID, ensureDemoCharacterSeeded } from '../src/main/storage/demo-seed';

describe('SqliteStudioStore Persistence', () => {
  it('seeds demo character, persists settings, duplicates, and reopens cleanly from SQLite', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'bcat-db-'));
    const dbFilePath = path.join(tmp, 'studio.sqlite');
    const charactersRootDir = path.join(tmp, 'characters');

    try {
      const store1 = new SqliteStudioStore({ dbFilePath, charactersRootDir });
      await store1.init();
      const demo = await ensureDemoCharacterSeeded(store1);
      expect(demo.id).toBe(DEMO_CHARACTER_ID);
      expect(demo.assets.length).toBeGreaterThanOrEqual(4);
      expect(store1.getSettings().globalShortcuts.showMascotContextMenu).toBe(
        'CommandOrControl+Shift+K'
      );

      await store1.updateSettings({
        activeCharacterId: demo.id,
        mascotOpacity: 0.85,
        fpsMode: '30',
        autoBehaviorEnabled: true,
        globalShortcuts: {
          ...store1.getSettings().globalShortcuts,
          showMascotContextMenu: 'CommandOrControl+Alt+K',
        },
      });
      const backupPath = path.join(tmp, 'settings-backup.json');
      await store1.exportSettingsBackup(backupPath);
      const copy = await store1.duplicateCharacter(demo.id);
      expect(copy.name).toContain('(Cópia)');
      store1.close();

      // Reopen DB from disk to verify persistence and backup restore
      const store2 = new SqliteStudioStore({ dbFilePath, charactersRootDir });
      await store2.init();
      const list = await store2.listCharacters();
      expect(list.length).toBe(2);
      const settings = store2.getSettings();
      expect(settings.activeCharacterId).toBe(demo.id);
      expect(settings.mascotOpacity).toBe(0.85);
      expect(settings.fpsMode).toBe('30');
      expect(settings.autoBehaviorEnabled).toBe(true);
      expect(settings.globalShortcuts.showMascotContextMenu).toBe('CommandOrControl+Alt+K');

      await store2.resetSettingsToDefault(true);
      expect(store2.getSettings().mascotOpacity).toBe(1);
      const restored = await store2.importSettingsBackup(backupPath);
      expect(restored.mascotOpacity).toBe(0.85);

      await store2.deleteCharacter(copy.id);
      const afterDelete = await store2.listCharacters();
      expect(afterDelete.length).toBe(1);
      store2.close();
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });
});
