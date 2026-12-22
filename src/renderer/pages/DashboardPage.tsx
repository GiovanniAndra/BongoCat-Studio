import React, { useState } from 'react';
import { FolderOpen, Play, Plus, Sliders, Sparkles, Square, Upload } from 'lucide-react';
import type {
  AppSettings,
  CharacterProject,
  CharacterSummary,
  GamepadTelemetrySnapshot,
  InputTelemetrySnapshot,
} from '../../shared/types';
import { InputActivityVisualizer } from '../components/InputActivityVisualizer';
import { PixiPreviewCanvas } from '../components/PixiPreviewCanvas';

interface DashboardPageProps {
  characters: CharacterSummary[];
  activeCharacter: CharacterProject | null;
  settings: AppSettings;
  inputTelemetry: InputTelemetrySnapshot | null;
  gamepadTelemetry: GamepadTelemetrySnapshot | null;
  onOpenImport: () => void;
  onCreateBlank: () => void;
  onOpenEditor: (characterId: string) => void;
  onSelectActive: (characterId: string) => void;
  onToggleAnimationMode: (mode: 'sprite' | 'live2d') => Promise<void>;
  onToggleMascot: () => void;
  onGoLibrary: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  characters,
  activeCharacter,
  settings,
  inputTelemetry,
  gamepadTelemetry,
  onOpenImport,
  onCreateBlank,
  onOpenEditor,
  onSelectActive,
  onToggleAnimationMode,
  onToggleMascot,
  onGoLibrary,
}) => {
  const [liveStateLabel, setLiveStateLabel] = useState('Idle');
  const [liveFps, setLiveFps] = useState(60);
  const [live2dActive, setLive2dActive] = useState(false);

  const recent = characters.slice(0, 4);
  const lastModel =
    characters.find((c) => c.id === settings.lastUsedCharacterId)?.name ??
    activeCharacter?.name ??
    'Nenhum';
  const currentMode = activeCharacter?.animationMode ?? (activeCharacter?.modelType === 'live2d' ? 'live2d' : 'sprite');

  return (
    <div className="panel-stack" style={{ gap: 22 }}>
      <header className="page-header">
        <div>
          <h1 className="page-title">Dashboard — BongoCat Studio</h1>
          <p className="page-subtitle">
            Crie, anime e execute mascotes transparentes reagindo ao teclado, mouse e gamepad no Windows.
          </p>
        </div>

        <div className="header-actions">
          <button type="button" className="btn" onClick={onOpenImport}>
            <Upload size={16} />
            <span>Importar Personagem</span>
          </button>
          <button type="button" className="btn" onClick={onCreateBlank}>
            <Plus size={16} />
            <span>Novo Personagem</span>
          </button>
          {activeCharacter && (
            <button type="button" className="btn" onClick={() => onOpenEditor(activeCharacter.id)}>
              <Sliders size={16} />
              <span>Abrir Editor</span>
            </button>
          )}
          <button
            type="button"
            className={`btn ${settings.mascotVisible ? 'btn-danger' : 'btn-primary'}`}
            onClick={onToggleMascot}
          >
            {settings.mascotVisible ? <Square size={16} /> : <Play size={16} />}
            <span>
              {settings.mascotVisible ? 'Parar Mascote' : 'Iniciar Mascote na Área de Trabalho'}
            </span>
          </button>
        </div>
      </header>

      <section className="metrics-row">
        <div className="metric-card">
          <span className="metric-label">Personagem Ativo</span>
          <span className="metric-value" style={{ fontSize: 17 }}>
            {activeCharacter ? activeCharacter.name : 'Nenhum'}
          </span>
          <span style={{ fontSize: 11, color: 'var(--accent-cyan)' }}>
            Modo: {currentMode === 'live2d' ? 'Live2D Cubism' : 'Sprite Animation'} · Estado: {liveStateLabel}
          </span>
        </div>
        <div className="metric-card">
          <span className="metric-label">FPS em Tempo Real</span>
          <span className="metric-value">{liveFps} FPS</span>
          <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            Config: {settings.fpsMode === 'auto' ? `Auto (${settings.idleThrottleFps}-60)` : `${settings.fpsMode} FPS`}
          </span>
        </div>
        <div className="metric-card">
          <span className="metric-label">Modelos Instalados</span>
          <span className="metric-value">{characters.length}</span>
          <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            Último usado: {lastModel}
          </span>
        </div>
        <div className="metric-card">
          <span className="metric-label">Captura de Entradas</span>
          <span className="metric-value" style={{ fontSize: 16 }}>
            {inputTelemetry?.hookRunning ? 'Global Ativa' : inputTelemetry?.captureEnabled ? 'Local' : 'Pausada'}
          </span>
          <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            CPM: {inputTelemetry?.typingCpm ?? 0} · Gamepad: {gamepadTelemetry?.connected ? 'Conectado' : 'Ausente'}
          </span>
        </div>
      </section>

      <section className="dashboard-hero-grid">
        <div className="card panel-stack">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 16 }}>
                Prévia Interativa: {activeCharacter?.name ?? 'Não selecionado'}
              </h2>
              <p className="page-subtitle">
                {activeCharacter?.description || 'Selecione ou importe um personagem para testar.'}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              {activeCharacter && (
                <>
                  <button
                    type="button"
                    className={`btn btn-sm ${currentMode === 'sprite' ? 'btn-primary' : ''}`}
                    onClick={() => void onToggleAnimationMode('sprite')}
                  >
                    Modo Sprite
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${currentMode === 'live2d' ? 'btn-cyan' : ''}`}
                    disabled={activeCharacter.modelType !== 'live2d'}
                    title={
                      activeCharacter.modelType !== 'live2d'
                        ? 'Disponível para modelos .model3.json'
                        : 'Alternar para runtime Live2D Cubism'
                    }
                    onClick={() => void onToggleAnimationMode('live2d')}
                  >
                    <Sparkles size={12} />
                    <span>Modo Live2D</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <PixiPreviewCanvas
            project={activeCharacter}
            settings={settings}
            height={310}
            onTelemetry={(t) => {
              setLiveStateLabel(t.activeStateLabel);
              setLiveFps(t.fps);
              setLive2dActive(t.live2dActive);
            }}
          />

          <InputActivityVisualizer />

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 12,
              color: 'var(--text-secondary)',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <span>
              Atalhos: Menu do mascote <code>{settings.globalShortcuts.showMascotContextMenu}</code> ·
              Pass-Through <code>{settings.globalShortcuts.togglePassThrough}</code> · Mascote{' '}
              <code>{settings.globalShortcuts.toggleMascotVisibility}</code> · Expressão{' '}
              <code>{settings.globalShortcuts.triggerNextExpression}</code>
            </span>
            {activeCharacter?.modelType === 'live2d' && (
              <span>
                Runtime Live2D: {live2dActive ? 'Cubism Core WebGL' : 'Sprite Fallback'}
              </span>
            )}
          </div>
        </div>

        <div className="card panel-stack">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ margin: 0, fontSize: 16 }}>Projetos Recentes</h2>
            <button type="button" className="btn btn-sm" onClick={onGoLibrary}>
              <FolderOpen size={14} />
              <span>Ver Characters</span>
            </button>
          </div>

          <div className="panel-stack" style={{ gap: 10 }}>
            {recent.map((char) => {
              const isActive = activeCharacter?.id === char.id;
              return (
                <div
                  key={char.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: 10,
                    borderRadius: 10,
                    background: 'var(--bg-surface)',
                    border: isActive
                      ? '1px solid var(--accent-cyan)'
                      : '1px solid var(--border-subtle)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 8,
                        background: 'var(--bg-card)',
                        display: 'grid',
                        placeItems: 'center',
                        overflow: 'hidden',
                      }}
                    >
                      {char.previewDataUrl ? (
                        <img
                          src={char.previewDataUrl}
                          alt={char.name}
                          style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                        />
                      ) : (
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>IMG</span>
                      )}
                    </div>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{char.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                        {char.modelType.toUpperCase()} · {char.animationMode.toUpperCase()} ·{' '}
                        {char.animationsCount} estados
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 6 }}>
                    {!isActive && (
                      <button
                        type="button"
                        className="btn btn-sm btn-cyan"
                        onClick={() => onSelectActive(char.id)}
                      >
                        Ativar
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onOpenEditor(char.id)}
                    >
                      Editar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
