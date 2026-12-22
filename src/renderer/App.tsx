import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GamepadInputService } from '../core/input-engine';
import type {
  AppSettings,
  CharacterProject,
  CharacterSummary,
  GamepadTelemetrySnapshot,
  InputTelemetrySnapshot,
} from '../shared/types';
import { DEFAULT_APP_SETTINGS } from '../shared/schemas';
import { ImportTab, ImportWizardModal } from './components/ImportWizardModal';
import { Sidebar, StudioRoute } from './components/Sidebar';
import { AboutPage } from './pages/AboutPage';
import { AudioLipSyncPage } from './pages/AudioLipSyncPage';
import { CharacterCreatorPage } from './pages/CharacterCreatorPage';
import { DashboardPage } from './pages/DashboardPage';
import { EditorPage } from './pages/EditorPage';
import { FaceTrackingPage } from './pages/FaceTrackingPage';
import { LibraryPage } from './pages/LibraryPage';
import { Live2DManagerPage } from './pages/Live2DManagerPage';
import { SettingsPage, SettingsSection } from './pages/SettingsPage';
import { SpriteManagerPage } from './pages/SpriteManagerPage';

const SETTINGS_ROUTES: SettingsSection[] = [
  'keyboard',
  'mouse',
  'gamepad',
  'display',
  'behavior',
  'performance',
  'general',
];

export const App: React.FC = () => {
  const [route, setRoute] = useState<StudioRoute>('dashboard');
  const [characters, setCharacters] = useState<CharacterSummary[]>([]);
  const [activeCharacter, setActiveCharacter] = useState<CharacterProject | null>(null);
  const [editingCharacter, setEditingCharacter] = useState<CharacterProject | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [settingsWarning, setSettingsWarning] = useState<string | null>(null);
  const [inputTelemetry, setInputTelemetry] = useState<InputTelemetrySnapshot | null>(null);
  const [gamepadTelemetry, setGamepadTelemetry] = useState<GamepadTelemetrySnapshot | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importModalTab, setImportModalTab] = useState<ImportTab>('png');
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [overlayStartupError, setOverlayStartupError] = useState<string | null>(null);

  const gamepadRef = useRef<GamepadInputService | null>(null);

  const refreshData = useCallback(async () => {
    const [list, settingsStatus, inputStatus] = await Promise.all([
      window.bongoApi.listCharacters(),
      window.bongoApi.getSettingsStatus(),
      window.bongoApi.getInputStatus(),
    ]);
    setCharacters(list);
    setSettings(settingsStatus.settings);
    setSettingsWarning(settingsStatus.warning);
    setInputTelemetry(inputStatus);

    if (settingsStatus.settings.activeCharacterId) {
      const active = await window.bongoApi.getCharacter(settingsStatus.settings.activeCharacterId);
      setActiveCharacter(active);
      setEditingCharacter((prev) => prev ?? active);
    } else {
      setActiveCharacter(null);
    }
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
    document.documentElement.lang = settings.language;
  }, [settings.theme, settings.language]);

  useEffect(() => {
    const gp = new GamepadInputService({
      onSignal: (sig) => {
        void window.bongoApi.emitTestInputSignal(sig);
      },
      onTelemetry: (snap) => {
        setGamepadTelemetry(snap);
      },
    });
    gamepadRef.current = gp;
    gp.start();

    void refreshData();

    const unsubSettings = window.bongoApi.onSettingsChanged((next) => {
      setSettings(next);
    });
    const unsubActive = window.bongoApi.onActiveCharacterChanged((proj) => {
      setActiveCharacter(proj);
      if (proj) {
        setEditingCharacter((prev) => (prev?.id === proj.id ? proj : prev));
      }
      void window.bongoApi.listCharacters().then(setCharacters);
    });
    const unsubInputStatus = window.bongoApi.onInputStatusChanged((st) => {
      setInputTelemetry(st);
    });
    const unsubOverlayError = window.bongoApi.onMascotStartupError((message) => {
      setOverlayStartupError(message);
    });
    const unsubNav = window.bongoApi.onNavigateRoute((target) => {
      setRoute(target as StudioRoute);
    });

    const telemetryInterval = setInterval(() => {
      void window.bongoApi.getInputStatus().then(setInputTelemetry);
    }, 2000);

    return () => {
      unsubSettings();
      unsubActive();
      unsubInputStatus();
      unsubOverlayError();
      unsubNav();
      clearInterval(telemetryInterval);
      gp.stop();
      gamepadRef.current = null;
    };
  }, [refreshData]);

  useEffect(() => {
    gamepadRef.current?.configure({
      enabled: settings.gamepadEnabled,
      deadzone: settings.gamepadDeadzone,
      sensitivity: settings.gamepadSensitivity,
    });
  }, [settings.gamepadEnabled, settings.gamepadDeadzone, settings.gamepadSensitivity]);

  const openImportWithTab = (tab: ImportTab) => {
    setImportModalTab(tab);
    setImportModalOpen(true);
  };

  const handleToggleMascot = async () => {
    if (settings.mascotVisible) {
      await window.bongoApi.closeMascotWindow();
    } else {
      await window.bongoApi.openMascotWindow();
    }
  };

  const handleSelectActive = async (id: string) => {
    const proj = await window.bongoApi.setActiveCharacter(id);
    setActiveCharacter(proj);
    await refreshData();
  };

  const handleOpenEditor = async (id: string) => {
    const proj = await window.bongoApi.getCharacter(id);
    if (proj) {
      setEditingCharacter(proj);
      setRoute('editor');
    }
  };

  const handleCreateBlank = async () => {
    const created = await window.bongoApi.createBlankCharacter('Novo Mascote');
    await window.bongoApi.setActiveCharacter(created.id);
    setEditingCharacter(created);
    await refreshData();
    setRoute('creator');
  };

  const handleRename = async (id: string, newName: string) => {
    const updated = await window.bongoApi.renameCharacter(id, newName);
    if (editingCharacter?.id === id) setEditingCharacter(updated);
    if (activeCharacter?.id === id) setActiveCharacter(updated);
    await refreshData();
    setStatusBanner(`Personagem renomeado para "${updated.name}".`);
  };

  const handleToggleFavorite = async (id: string) => {
    const proj = await window.bongoApi.getCharacter(id);
    if (!proj) return;
    await handleSaveProject({ ...proj, isFavorite: !proj.isFavorite });
  };

  const handleChangeCategory = async (id: string, category: string) => {
    const proj = await window.bongoApi.getCharacter(id);
    if (!proj) return;
    await handleSaveProject({ ...proj, category });
  };

  const handleDuplicate = async (id: string) => {
    await window.bongoApi.duplicateCharacter(id);
    await refreshData();
  };

  const handleDelete = async (id: string, name: string) => {
    const ok = window.confirm(`Deseja excluir permanentemente o personagem "${name}"?`);
    if (!ok) return;
    await window.bongoApi.deleteCharacter(id);
    if (editingCharacter?.id === id) {
      setEditingCharacter(null);
    }
    await refreshData();
  };

  const handleExport = async (id: string, name: string) => {
    const safeSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const outPath = await window.bongoApi.saveFileDialog({
      defaultPath: `${safeSlug || 'personagem'}.bcatpkg`,
    });
    if (!outPath) return;
    const result = await window.bongoApi.exportPackage(id, outPath);
    setStatusBanner(`Pacote exportado com ${result.fileCount} arquivos em: ${result.outputPath}`);
  };

  const handleSaveProject = async (project: CharacterProject) => {
    const saved = await window.bongoApi.saveCharacter(project);
    setEditingCharacter(saved);
    if (settings.activeCharacterId === saved.id) {
      setActiveCharacter(saved);
    }
    await refreshData();
  };

  const handleToggleAnimationMode = async (mode: 'sprite' | 'live2d') => {
    if (!activeCharacter) return;
    await handleSaveProject({ ...activeCharacter, animationMode: mode });
    setStatusBanner(`Modo de animação alterado para ${mode === 'live2d' ? 'Live2D Cubism' : 'Sprite Animation'}.`);
  };

  const activeSettingsSection = SETTINGS_ROUTES.includes(route as SettingsSection)
    ? (route as SettingsSection)
    : null;

  return (
    <div className="studio-shell">
      <Sidebar
        route={route}
        onNavigate={setRoute}
        onOpenImporter={() => openImportWithTab('png')}
        settings={settings}
        inputTelemetry={inputTelemetry}
        gamepadTelemetry={gamepadTelemetry}
        onToggleMascot={() => void handleToggleMascot()}
        onTogglePassThrough={() => void window.bongoApi.toggleMascotPassThrough()}
      />

      <main className="studio-main">
        {overlayStartupError && (
          <div
            className="alert-box error"
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
          >
            <span>Falha no Overlay: {overlayStartupError}</span>
            <button type="button" className="btn btn-sm" onClick={() => setOverlayStartupError(null)}>
              Fechar
            </button>
          </div>
        )}
        {statusBanner && (
          <div className="alert-box success" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>{statusBanner}</span>
            <button type="button" className="btn btn-sm" onClick={() => setStatusBanner(null)}>
              Fechar
            </button>
          </div>
        )}

        {route === 'dashboard' && (
          <DashboardPage
            characters={characters}
            activeCharacter={activeCharacter}
            settings={settings}
            inputTelemetry={inputTelemetry}
            gamepadTelemetry={gamepadTelemetry}
            onOpenImport={() => openImportWithTab('png')}
            onCreateBlank={() => void handleCreateBlank()}
            onOpenEditor={(id) => void handleOpenEditor(id)}
            onSelectActive={(id) => void handleSelectActive(id)}
            onToggleAnimationMode={handleToggleAnimationMode}
            onToggleMascot={() => void handleToggleMascot()}
            onGoLibrary={() => setRoute('characters')}
          />
        )}

        {route === 'characters' && (
          <LibraryPage
            characters={characters}
            activeCharacterId={settings.activeCharacterId}
            settings={settings}
            onSelectActive={(id) => void handleSelectActive(id)}
            onEdit={(id) => void handleOpenEditor(id)}
            onRename={handleRename}
            onToggleFavorite={handleToggleFavorite}
            onChangeCategory={handleChangeCategory}
            onDuplicate={(id) => void handleDuplicate(id)}
            onExport={(id, name) => void handleExport(id, name)}
            onDelete={(id, name) => void handleDelete(id, name)}
            onOpenImport={() => openImportWithTab('png')}
            onCreateBlank={() => void handleCreateBlank()}
          />
        )}

        {route === 'creator' && (
          <CharacterCreatorPage
            project={editingCharacter ?? activeCharacter}
            settings={settings}
            onSaveProject={handleSaveProject}
            onCreateBlank={handleCreateBlank}
            onOpenImport={() => openImportWithTab('png')}
          />
        )}

        {route === 'editor' && (
          <EditorPage
            project={editingCharacter ?? activeCharacter}
            settings={settings}
            onSaveProject={handleSaveProject}
            onExportProject={(id, name) => void handleExport(id, name)}
          />
        )}

        {route === 'live2d' && (
          <Live2DManagerPage
            project={activeCharacter}
            settings={settings}
            onSaveProject={handleSaveProject}
            onOpenLive2DImport={() => openImportWithTab('live2d')}
          />
        )}

        {route === 'sprite' && (
          <SpriteManagerPage
            project={editingCharacter ?? activeCharacter}
            settings={settings}
            onSaveProject={handleSaveProject}
            onOpenImportTab={openImportWithTab}
            onOpenAnimationStudio={() => setRoute('editor')}
          />
        )}

        {route === 'face-tracking' && (
          <FaceTrackingPage
            settings={settings}
            activeCharacter={activeCharacter}
            onUpdateSettings={async (partial) => {
              const next = await window.bongoApi.updateSettings(partial);
              setSettings(next);
            }}
          />
        )}

        {route === 'lip-sync' && (
          <AudioLipSyncPage
            settings={settings}
            activeCharacter={activeCharacter}
            onUpdateSettings={async (partial) => {
              const next = await window.bongoApi.updateSettings(partial);
              setSettings(next);
            }}
          />
        )}

        {activeSettingsSection && (
          <SettingsPage
            section={activeSettingsSection}
            settings={settings}
            settingsWarning={settingsWarning}
            activeCharacter={activeCharacter}
            inputTelemetry={inputTelemetry}
            gamepadTelemetry={gamepadTelemetry}
            onUpdateSettings={async (partial) => {
              const next = await window.bongoApi.updateSettings(partial);
              setSettings(next);
            }}
            onResetDefaults={async () => {
              const reset = await window.bongoApi.resetSettingsToDefault();
              setSettings(reset);
              setSettingsWarning(null);
              setStatusBanner('Configurações padrão restauradas. Seus personagens foram preservados.');
            }}
            onSaveCharacter={handleSaveProject}
            onNotify={setStatusBanner}
          />
        )}

        {route === 'about' && <AboutPage />}
      </main>

      <ImportWizardModal
        open={importModalOpen}
        initialTab={importModalTab}
        onClose={() => setImportModalOpen(false)}
        onImported={(proj) => {
          void (async () => {
            await window.bongoApi.setActiveCharacter(proj.id);
            setEditingCharacter(proj);
            await refreshData();
            setStatusBanner(`Personagem "${proj.name}" importado e salvo no Studio.`);
          })();
        }}
      />
    </div>
  );
};
