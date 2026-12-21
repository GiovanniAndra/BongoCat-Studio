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

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const stage = new MascotStage({
      container: el,
      transparent: true,
    });
    stageRef.current = stage;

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

    const loadCharacter = async (proj: CharacterProject | null) => {
      if (!proj) return;
      activeCharIdRef.current = proj.id;
      await stage.loadProject(
        proj,
        (id, rel) => window.bongoApi.resolveAssetDataUrl(id, rel),
        (id) => window.bongoApi.loadLive2DBundle(id)
      );
    };

    void stage.init().then(async () => {
      const s = await window.bongoApi.getSettings();
      setSettings(s);
      stage.applyAppSettings(s);
      gamepadService.start();
      syncInputServices(s);
      if (s.activeCharacterId) {
        const active = await window.bongoApi.getCharacter(s.activeCharacterId);
        await loadCharacter(active);
      }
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

    return () => {
      unsubInput();
      unsubChar();
      unsubSettings();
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
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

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
