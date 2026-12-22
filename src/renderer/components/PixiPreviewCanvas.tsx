import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, MousePointerClick, ZoomIn, ZoomOut } from 'lucide-react';
import { MascotStage } from '../../integrations/pixi';
import type { Live2DRuntimeParameter } from '../../integrations/live2d/Live2DCubismRenderer';
import type { FaceTrackingSample } from '../../core/input-engine';
import type { AppSettings, CharacterProject, FpsMode } from '../../shared/types';

interface PixiPreviewCanvasProps {
  project: CharacterProject | null;
  settings?: AppSettings;
  fpsMode?: FpsMode;
  globalOpacity?: number;
  globalScale?: number;
  manualStateId?: string | null;
  manualFrameIndex?: number | null;
  onionSkin?: boolean;
  audioMouthOpen?: number;
  faceSample?: FaceTrackingSample | null;
  paused?: boolean;
  height?: number;
  showTestBar?: boolean;
  onTelemetry?: (info: {
    activeStateLabel: string;
    fps: number;
    live2dActive: boolean;
    parameters: Live2DRuntimeParameter[];
  }) => void;
}

type StageBg = 'checker' | 'dark' | 'chroma';

export const PixiPreviewCanvas: React.FC<PixiPreviewCanvasProps> = ({
  project,
  settings,
  fpsMode = '60',
  globalOpacity = 1,
  globalScale = 1,
  manualStateId = null,
  manualFrameIndex = null,
  onionSkin = false,
  audioMouthOpen = 0,
  faceSample = null,
  paused = false,
  height = 300,
  showTestBar = true,
  onTelemetry,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<MascotStage | null>(null);
  const projectRef = useRef(project);
  const stageReadyRef = useRef(false);
  const [activeBadge, setActiveBadge] = useState<string>('Idle');
  const [fpsDisplay, setFpsDisplay] = useState<number>(60);
  const [live2dActive, setLive2dActive] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [bgMode, setBgMode] = useState<StageBg>('checker');
  const draggingRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  projectRef.current = project;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let disposed = false;
    let lastTelemetryPush = 0;
    const stage = new MascotStage({
      container: el,
      fpsMode: settings?.fpsMode ?? fpsMode,
      globalOpacity: settings?.mascotOpacity ?? globalOpacity,
      globalScale: settings?.mascotScale ?? globalScale,
      onLive2DStatusChanged: (active) => {
        setLive2dActive(active);
      },
      onPoseEvaluated: (pose) => {
        const activeNonIdle =
          pose.layers.expression ??
          pose.layers.rightHand ??
          pose.layers.leftHand ??
          pose.layers.secondary;
        let label = 'Idle';
        if (activeNonIdle && activeNonIdle.stateType !== 'Idle') {
          label = `${activeNonIdle.stateName} (${activeNonIdle.layer})`;
        } else if (pose.layers.body) {
          label = `${pose.layers.body.stateName}`;
        }
        setActiveBadge(label);

        const now = performance.now();
        if (now - lastTelemetryPush > 350) {
          lastTelemetryPush = now;
          const fps = stage.getCurrentFps();
          const isL2d = stage.isLive2DRendererActive();
          setFpsDisplay(fps);
          setLive2dActive(isL2d);
          onTelemetry?.({
            activeStateLabel: label,
            fps,
            live2dActive: isL2d,
            parameters: isL2d ? stage.getLive2DParameters() : [],
          });
        }
      },
    });
    stageRef.current = stage;
    stageReadyRef.current = false;
    void stage.init().then(async () => {
      if (disposed || stageRef.current !== stage) return;
      if (settings) {
        stage.applyAppSettings(settings);
      }
      stageReadyRef.current = true;
      const initialProject = projectRef.current;
      if (initialProject) {
        void stage.loadProject(
          initialProject,
          (id, rel) => window.bongoApi.resolveAssetDataUrl(id, rel),
          (id) => window.bongoApi.loadLive2DBundle(id)
        ).catch((error: unknown) => {
          if (!disposed) {
            console.error('[preview] Initial character load failed:', error);
          }
        });
      }
    }).catch((error: unknown) => {
      if (!disposed) {
        console.error('[preview] Renderer initialization failed:', error);
      }
    });

    const unsubInput = window.bongoApi.onInputSignal((sig) => {
      stage.handleInputSignal(sig);
    });
    const unsubLive2D = window.bongoApi.onLive2DAction((action) => {
      if (projectRef.current && action.characterId !== projectRef.current.id) return;
      if (action.actionType === 'expression') {
        stage.triggerExpression(action.targetId || null);
      } else if (action.actionType === 'motion') {
        stage.triggerMotion(action.targetId);
      } else if (action.actionType === 'state') {
        stage.triggerState(action.targetId);
      }
    });

    return () => {
      disposed = true;
      stageReadyRef.current = false;
      unsubInput();
      unsubLive2D();
      stage.destroy();
      if (stageRef.current === stage) {
        stageRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !stageReadyRef.current) return;
    if (!project) {
      stage.clearProject();
      return;
    }
    void stage.loadProject(
      project,
      (id, rel) => window.bongoApi.resolveAssetDataUrl(id, rel),
      (id) => window.bongoApi.loadLive2DBundle(id)
    ).catch((error: unknown) => {
      console.error('[preview] Character load failed:', error);
    });
  }, [project]);

  useEffect(() => {
    if (!stageRef.current) return;
    if (settings) {
      stageRef.current.applyAppSettings(settings);
    } else {
      stageRef.current.updateDisplaySettings({ fpsMode, globalOpacity, globalScale });
    }
  }, [settings, fpsMode, globalOpacity, globalScale]);

  useEffect(() => {
    stageRef.current?.setManualPreview(manualStateId, manualFrameIndex, paused);
    stageRef.current?.setOnionSkin(onionSkin);
  }, [manualStateId, manualFrameIndex, paused, onionSkin]);

  useEffect(() => {
    stageRef.current?.setPreviewTransform(zoom, pan.x, pan.y);
  }, [zoom, pan.x, pan.y]);

  useEffect(() => {
    stageRef.current?.setAudioMouthOpen(audioMouthOpen);
  }, [audioMouthOpen]);

  useEffect(() => {
    stageRef.current?.setFaceTrackingSample(faceSample);
  }, [faceSample]);

  const simulateKey = () => {
    void window.bongoApi.emitTestInputSignal({
      kind: 'key_down',
      handHint: Math.random() > 0.5 ? 'left' : 'right',
      keyGroup: 'alpha',
      timestamp: Date.now(),
    });
  };

  const simulateClick = () => {
    void window.bongoApi.emitTestInputSignal({
      kind: 'mouse_down',
      button: 'left',
      timestamp: Date.now(),
    });
  };

  const modeLabel =
    project?.modelType === 'live2d'
      ? live2dActive
        ? 'LIVE2D CUBISM'
        : 'LIVE2D (SPRITE FALLBACK)'
      : project?.parts && project.parts.length > 0
        ? `CAMADAS (${project.parts.length})`
        : project
          ? `${(project.animationMode ?? 'sprite').toUpperCase()} · ${project.modelType.toUpperCase()}`
          : 'SEM MODELO';

  const boxStyle: React.CSSProperties =
    bgMode === 'chroma'
      ? { height, backgroundColor: '#00FF00', backgroundImage: 'none' }
      : bgMode === 'dark'
        ? { height, backgroundColor: '#080B14', backgroundImage: 'none' }
        : { height };

  return (
    <div
      className="pixi-stage-box"
      style={boxStyle}
      onMouseDown={(e) => {
        if (e.button === 0) {
          draggingRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origX: pan.x,
            origY: pan.y,
          };
        }
      }}
      onMouseMove={(e) => {
        if (!draggingRef.current) return;
        setPan({
          x: draggingRef.current.origX + (e.clientX - draggingRef.current.startX),
          y: draggingRef.current.origY + (e.clientY - draggingRef.current.startY),
        });
      }}
      onMouseUp={() => {
        draggingRef.current = null;
      }}
      onMouseLeave={() => {
        draggingRef.current = null;
      }}
    >
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      <div className="stage-hud">
        <span className="badge badge-cyan">{activeBadge}</span>
        <div style={{ display: 'flex', gap: 6 }}>
          <span className="badge">{fpsDisplay} FPS</span>
          <span className="badge badge-purple">{modeLabel}</span>
        </div>
      </div>

      {showTestBar && (
        <div className="stage-toolbar">
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm" onClick={simulateKey}>
              <Keyboard size={14} />
              <span>Tecla</span>
            </button>
            <button type="button" className="btn btn-sm" onClick={simulateClick}>
              <MousePointerClick size={14} />
              <span>Clique</span>
            </button>
            <button
              type="button"
              className="btn btn-sm"
              title="Zoom -"
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
            >
              <ZoomOut size={13} />
            </button>
            <button
              type="button"
              className="btn btn-sm"
              title="Resetar Zoom/Pan"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              className="btn btn-sm"
              title="Zoom +"
              onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
            >
              <ZoomIn size={13} />
            </button>
          </div>
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <button
              type="button"
              className={`btn btn-sm ${bgMode === 'checker' ? 'btn-cyan' : ''}`}
              onClick={() => setBgMode('checker')}
            >
              Alfa
            </button>
            <button
              type="button"
              className={`btn btn-sm ${bgMode === 'dark' ? 'btn-cyan' : ''}`}
              onClick={() => setBgMode('dark')}
            >
              Dark
            </button>
            <button
              type="button"
              className={`btn btn-sm ${bgMode === 'chroma' ? 'btn-cyan' : ''}`}
              onClick={() => setBgMode('chroma')}
            >
              Chroma
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
