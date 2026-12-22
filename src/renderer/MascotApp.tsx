import React, { useEffect, useRef, useState } from 'react';
import { EyeOff, Lock, Unlock } from 'lucide-react';
import {
  AudioLipSyncService,
  FaceTrackingService,
  GamepadInputService,
} from '../core/input-engine';
import { MascotStage } from '../integrations/pixi';
import type { AppSettings, CharacterProject } from '../shared/types';
import { DEFAULT_APP_SETTINGS } from '../shared/schemas';

export const MascotApp: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<MascotStage | null>(null);
  const activeCharIdRef = useRef<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [overlayStatus, setOverlayStatus] = useState('Inicializando renderizador...');

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    console.info('[overlay] React mounted');
    const stage = new MascotStage({
      container: el,
      transparent: true,
    });
    stageRef.current = stage;
    let disposed = false;

    const gamepadService = new GamepadInputService({
      onSignal: (sig) => {
        stage.handleInputSignal(sig);
      },
    });

    const lipSync = new AudioLipSyncService({
      onLevel: (mouthOpen) => {
        stage.setAudioMouthOpen(mouthOpen);
      },
    });

    const faceTracker = new FaceTrackingService({
      onSample: (sample) => {
        stage.setFaceTrackingSample(sample);
      },
    });

    const syncInputServices = (s: AppSettings) => {
      gamepadService.configure({
        enabled: s.gamepadEnabled,
        deadzone: s.gamepadDeadzone,
        sensitivity: s.gamepadSensitivity,
      });
      lipSync.configure({
        enabled: s.audioLipSyncEnabled,
        deviceId: s.audioLipSyncDeviceId,
        sensitivity: s.audioLipSyncSensitivity,
        smoothing: s.audioLipSyncSmoothing,
        threshold: s.audioLipSyncThreshold,
      });
      faceTracker.configure({
        enabled: s.faceTrackingEnabled,
        cameraId: s.faceTrackingCameraId,
        sensitivity: s.faceTrackingSensitivity,
        smoothing: s.faceTrackingSmoothing,
      });
    };

    let rendererReady = false;
    let pendingProject: CharacterProject | null | undefined;
    let loadGeneration = 0;
    let readyReported = false;

    const reportRendererReady = async () => {
      if (readyReported || disposed) return;
      try {
        await window.bongoApi.reportMascotReady();
        readyReported = true;
        console.info('[overlay] Renderer and initial character state ready');
      } catch (error) {
        console.error('[overlay] Failed to report renderer readiness:', error);
      }
    };

    const loadCharacter = async (proj: CharacterProject | null) => {
      if (disposed) return;
      pendingProject = proj;
      if (!rendererReady) return;
      const generation = ++loadGeneration;
      if (!proj) {
        activeCharIdRef.current = null;
        stage.clearProject();
        setOverlayStatus('Nenhum personagem ativo. Selecione um personagem no BongoCat Studio.');
        console.info('[overlay] No active character; showing empty state');
        return;
      }

      setOverlayStatus(`Carregando ${proj.name}...`);
      activeCharIdRef.current = proj.id;
      try {
        console.info('[overlay] Loading active character', { characterId: proj.id });
        await stage.loadProject(
          proj,
          (id, rel) => window.bongoApi.resolveAssetDataUrl(id, rel),
          (id) => window.bongoApi.loadLive2DBundle(id)
        );
        if (disposed || generation !== loadGeneration) return;
        stage.renderInitialFrame();
        setOverlayStatus('');
      } catch (error) {
        if (disposed || generation !== loadGeneration) return;
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[overlay] Character load failed: ${message}`);
        setOverlayStatus(`Não foi possível carregar o personagem: ${message}`);
      }
    };

    void stage
      .init()
      .then(async () => {
        if (disposed || stageRef.current !== stage) return;
        rendererReady = true;
        console.info('[overlay] Renderer ready; loading settings and active character');
        const s = await window.bongoApi.getSettings();
        if (disposed || stageRef.current !== stage) return;
        setSettings(s);
        stage.applyAppSettings(s);
        gamepadService.start();
        syncInputServices(s);
        const active = s.activeCharacterId
          ? await window.bongoApi.getCharacter(s.activeCharacterId)
          : null;
        if (disposed || stageRef.current !== stage) return;
        await loadCharacter(pendingProject === undefined ? active : pendingProject);
        await reportRendererReady();
      })
      .catch((error: unknown) => {
        if (disposed) return;
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[overlay] Renderer initialization failed: ${message}`);
        setOverlayStatus(`Falha ao iniciar o renderizador: ${message}`);
        void reportRendererReady();
      });

    const unsubInput = window.bongoApi.onInputSignal((sig) => {
      stage.handleInputSignal(sig);
    });
    const unsubChar = window.bongoApi.onActiveCharacterChanged((proj) => {
      void loadCharacter(proj);
    });
    const unsubSettings = window.bongoApi.onSettingsChanged((next) => {
      setSettings(next);
      stage.applyAppSettings(next);
      syncInputServices(next);
    });
    const unsubContextMenu = window.bongoApi.onShowMascotContextMenu(() => {
      void window.bongoApi.showMascotContextMenu();
    });
    const unsubLive2D = window.bongoApi.onLive2DAction((action) => {
      if (activeCharIdRef.current && action.characterId !== activeCharIdRef.current) return;
      if (action.actionType === 'expression') {
        stage.triggerExpression(action.targetId || null);
      } else if (action.actionType === 'motion') {
        stage.triggerMotion(action.targetId);
      } else if (action.actionType === 'state') {
        stage.triggerState(action.targetId);
      }
    });
    const onWindowError = (event: ErrorEvent) => {
      console.error('[overlay] Uncaught frontend error:', event.message);
    };
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      console.error('[overlay] Unhandled frontend rejection:', event.reason);
    };
    window.addEventListener('error', onWindowError);
    window.addEventListener('unhandledrejection', onUnhandledRejection);

    return () => {
      disposed = true;
      console.info('[overlay] React unmounted');
      window.removeEventListener('error', onWindowError);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
      unsubInput();
      unsubChar();
      unsubSettings();
      unsubContextMenu();
      unsubLive2D();
      gamepadService.stop();
      lipSync.stop();
      faceTracker.stop();
      stage.destroy();
      stageRef.current = null;
    };
  }, []);

  const canDrag =
    !settings.mascotPassThrough &&
    settings.allowMascotDragging &&
    !settings.lockMascotPosition;

  return (
    <div
      className="mascot-overlay-shell"
      onContextMenu={(e) => {
        e.preventDefault();
        void window.bongoApi.showMascotContextMenu();
      }}
    >
      <div
        className="mascot-drag-handle"
        style={
          !canDrag ? ({ WebkitAppRegion: 'no-drag' } as React.CSSProperties) : undefined
        }
      />
      <div ref={containerRef} className="mascot-render-surface" />
      {overlayStatus && (
        <div
          className="mascot-overlay-status"
          style={{
            pointerEvents:
              overlayStatus.startsWith('Falha') ||
              overlayStatus.startsWith('Não foi possível')
                ? 'auto'
                : 'none',
          }}
        >
          {overlayStatus}
          {(overlayStatus.startsWith('Falha') ||
            overlayStatus.startsWith('Não foi possível')) && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{ display: 'block', margin: '8px auto 0' }}
            >
              Tentar novamente
            </button>
          )}
        </div>
      )}

      {!settings.mascotPassThrough && (
        <div className="mascot-hover-controls">
          <button
            type="button"
            className="btn btn-sm"
            title="Ativar modo Pass-Through (Ctrl+Shift+B)"
            onClick={() => void window.bongoApi.toggleMascotPassThrough(true)}
          >
            {settings.mascotPassThrough ? <Lock size={13} /> : <Unlock size={13} />}
          </button>
          <button
            type="button"
            className="btn btn-sm btn-danger"
            title="Ocultar mascote"
            onClick={() => void window.bongoApi.closeMascotWindow()}
          >
            <EyeOff size={13} />
          </button>
        </div>
      )}
    </div>
  );
};
