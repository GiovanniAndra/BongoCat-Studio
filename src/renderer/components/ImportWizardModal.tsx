import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FileArchive,
  Film,
  FolderSearch,
  Grid,
  Image as ImageIcon,
  Layers,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  CharacterProject,
  DecodedAnimatedFramePayload,
  Live2DValidationResult,
  SpritesheetGridConfig,
} from '../../shared/types';

export type ImportTab =
  | 'png'
  | 'gif'
  | 'apng_webp'
  | 'spritesheet'
  | 'sequence'
  | 'live2d'
  | 'package';

interface ImportWizardModalProps {
  open: boolean;
  initialTab?: ImportTab;
  onClose: () => void;
  onImported: (project: CharacterProject) => void;
}

async function decodeWithImageDecoder(
  file: File,
  format: 'apng' | 'webp'
): Promise<DecodedAnimatedFramePayload[]> {
  const ImageDecoderCtor = (
    window as unknown as {
      ImageDecoder?: new (init: {
        data: ArrayBuffer;
        type: string;
      }) => {
        tracks: { selectedTrack?: { frameCount: number }; ready: Promise<void> };
        decode(opts: { frameIndex: number }): Promise<{
          image: {
            displayWidth: number;
            displayHeight: number;
            duration?: number;
            close(): void;
          };
        }>;
        close(): void;
      };
    }
  ).ImageDecoder;

  if (!ImageDecoderCtor) {
    throw new Error('Decodificador ImageDecoder indisponível neste runtime Chromium.');
  }

  const buffer = await file.arrayBuffer();
  const mime = format === 'apng' ? 'image/png' : 'image/webp';
  const decoder = new ImageDecoderCtor({ data: buffer, type: mime });
  await decoder.tracks.ready;

  const frameCount = Math.max(1, decoder.tracks.selectedTrack?.frameCount ?? 1);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexto 2D indisponível para extração de frames.');

  const frames: DecodedAnimatedFramePayload[] = [];
  try {
    for (let i = 0; i < frameCount; i++) {
      const result = await decoder.decode({ frameIndex: i });
      const vf = result.image;
      canvas.width = vf.displayWidth;
      canvas.height = vf.displayHeight;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(vf as unknown as CanvasImageSource, 0, 0);
      const dataUrl = canvas.toDataURL('image/png');
      const pngBase64 = dataUrl.split(',')[1] ?? '';
      const durationMs =
        typeof vf.duration === 'number' && vf.duration > 0
          ? Math.max(20, Math.round(vf.duration / 1000))
          : 100;
      frames.push({
        pngBase64,
        durationMs,
        width: vf.displayWidth,
        height: vf.displayHeight,
      });
      vf.close();
    }
  } finally {
    decoder.close();
  }
  return frames;
}

export const ImportWizardModal: React.FC<ImportWizardModalProps> = ({
  open,
  initialTab = 'png',
  onClose,
  onImported,
}) => {
  const [tab, setTab] = useState<ImportTab>(initialTab);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detectBanner, setDetectBanner] = useState<string | null>(null);

  // PNG / JPG state
  const [pngPath, setPngPath] = useState<string | null>(null);
  const [pngPreviewUrl, setPngPreviewUrl] = useState<string | null>(null);
  const [pngScale, setPngScale] = useState(1);
  const [pngOffsetX, setPngOffsetX] = useState(0);
  const [pngOffsetY, setPngOffsetY] = useState(0);
  const [pngOriginX, setPngOriginX] = useState(0.5);
  const [pngOriginY, setPngOriginY] = useState(0.5);
  const [pngCropEnabled, setPngCropEnabled] = useState(false);
  const [pngCropX, setPngCropX] = useState(0);
  const [pngCropY, setPngCropY] = useState(0);
  const [pngCropW, setPngCropW] = useState(256);
  const [pngCropH, setPngCropH] = useState(256);

  // GIF state
  const [gifPath, setGifPath] = useState<string | null>(null);

  // APNG / WebP state
  const [animFile, setAnimFile] = useState<File | null>(null);
  const [animFormat, setAnimFormat] = useState<'apng' | 'webp'>('webp');
  const [animLoop, setAnimLoop] = useState(true);

  // Spritesheet state
  const [sheetPath, setSheetPath] = useState<string | null>(null);
  const [sheetImageEl, setSheetImageEl] = useState<HTMLImageElement | null>(null);
  const [grid, setGrid] = useState<SpritesheetGridConfig>({
    columns: 4,
    rows: 1,
    frameWidth: 128,
    frameHeight: 128,
    spacingX: 0,
    spacingY: 0,
    marginX: 0,
    marginY: 0,
    reverseOrder: false,
    loop: true,
  });
  const [sheetFrameMs, setSheetFrameMs] = useState(120);
  const sheetCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sheetPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [previewFrameIdx, setPreviewFrameIdx] = useState(0);

  // Sequence state
  const [sequenceItems, setSequenceItems] = useState<Array<{ path: string; durationMs: number }>>([]);
  const [seqFrameMs, setSeqFrameMs] = useState(120);

  // Live2D state
  const [live2dPath, setLive2dPath] = useState<string | null>(null);
  const [live2dFallbackPath, setLive2dFallbackPath] = useState<string | null>(null);
  const [live2dValidation, setLive2dValidation] = useState<Live2DValidationResult | null>(null);

  // Package state
  const [packagePath, setPackagePath] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
    setError(null);
    setDetectBanner(null);
  }, [initialTab, open]);

  useEffect(() => {
    if (tab !== 'spritesheet' || !open) return;
    const total = Math.max(1, grid.columns * grid.rows);
    const timer = setInterval(() => {
      setPreviewFrameIdx((prev) => (prev + 1) % total);
    }, Math.max(40, sheetFrameMs));
    return () => clearInterval(timer);
  }, [tab, open, grid.columns, grid.rows, sheetFrameMs]);

  useEffect(() => {
    const canvas = sheetCanvasRef.current;
    if (!canvas || tab !== 'spritesheet') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#080B14';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const imgW = sheetImageEl?.naturalWidth ?? grid.marginX + grid.columns * (grid.frameWidth + grid.spacingX);
    const imgH = sheetImageEl?.naturalHeight ?? grid.marginY + grid.rows * (grid.frameHeight + grid.spacingY);

    const scaleX = canvas.width / Math.max(1, imgW);
    const scaleY = canvas.height / Math.max(1, imgH);
    const scale = Math.min(scaleX, scaleY, 1);

    if (sheetImageEl) {
      ctx.drawImage(sheetImageEl, 0, 0, imgW * scale, imgH * scale);
    }

    const total = grid.columns * grid.rows;
    let index = 0;
    let activeRect: { sx: number; sy: number; sw: number; sh: number } | null = null;
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.columns; c++) {
        const orderIndex = grid.reverseOrder ? total - 1 - index : index;
        const sx = grid.marginX + c * (grid.frameWidth + grid.spacingX);
        const sy = grid.marginY + r * (grid.frameHeight + grid.spacingY);
        const x = sx * scale;
        const y = sy * scale;
        const w = grid.frameWidth * scale;
        const h = grid.frameHeight * scale;
        const isCurrent = orderIndex === previewFrameIdx;
        if (isCurrent) {
          activeRect = { sx, sy, sw: grid.frameWidth, sh: grid.frameHeight };
        }
        ctx.fillStyle = isCurrent ? 'rgba(34, 211, 238, 0.22)' : 'rgba(124, 58, 237, 0.08)';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = isCurrent ? '#22D3EE' : '#7C3AED';
        ctx.lineWidth = isCurrent ? 2 : 1;
        ctx.strokeRect(x, y, w, h);
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '11px monospace';
        ctx.fillText(`#${orderIndex + 1}`, x + 4, y + 14);
        index++;
      }
    }

    const animCanvas = sheetPreviewCanvasRef.current;
    if (animCanvas) {
      const actx = animCanvas.getContext('2d');
      if (actx) {
        actx.clearRect(0, 0, animCanvas.width, animCanvas.height);
        actx.fillStyle = '#080B14';
        actx.fillRect(0, 0, animCanvas.width, animCanvas.height);
        if (sheetImageEl && activeRect) {
          const fit = Math.min(
            (animCanvas.width - 12) / Math.max(1, activeRect.sw),
            (animCanvas.height - 12) / Math.max(1, activeRect.sh)
          );
          const dw = activeRect.sw * fit;
          const dh = activeRect.sh * fit;
          actx.drawImage(
            sheetImageEl,
            activeRect.sx,
            activeRect.sy,
            activeRect.sw,
            activeRect.sh,
            (animCanvas.width - dw) / 2,
            (animCanvas.height - dh) / 2,
            dw,
            dh
          );
        }
      }
    }
  }, [tab, grid, previewFrameIdx, sheetImageEl]);

  if (!open) return null;

  const pickFile = async (extensions: string[], label: string): Promise<string | null> => {
    return window.bongoApi.openFileDialog({
      filters: [{ name: label, extensions }],
    });
  };

  const applyInspectedPath = async (targetPath: string) => {
    setError(null);
    const inspected = await window.bongoApi.inspectImportPath(targetPath);
    setDetectBanner(inspected.summary);
    if (!name.trim() && inspected.suggestedName) {
      setName(inspected.suggestedName);
    }

    if (inspected.detectedKind === 'png' || inspected.detectedKind === 'jpg') {
      setTab('png');
      setPngPath(inspected.primaryPath);
      setPngPreviewUrl(inspected.previewDataUrl ?? null);
    } else if (inspected.detectedKind === 'gif') {
      setTab('gif');
      setGifPath(inspected.primaryPath);
    } else if (inspected.detectedKind === 'apng' || inspected.detectedKind === 'webp') {
      setTab('apng_webp');
      setAnimFormat(inspected.detectedKind);
    } else if (inspected.detectedKind === 'sequence') {
      setTab('sequence');
      setSequenceItems(inspected.filePaths.map((p) => ({ path: p, durationMs: seqFrameMs })));
    } else if (inspected.detectedKind === 'live2d') {
      setTab('live2d');
      setLive2dPath(inspected.primaryPath);
      const val = await window.bongoApi.validateLive2D(inspected.primaryPath);
      setLive2dValidation(val);
    } else if (inspected.detectedKind === 'package') {
      setTab('package');
      setPackagePath(inspected.primaryPath);
    } else {
      setError(inspected.summary);
    }
  };

  const loadSpritesheetPreview = async (filePath: string) => {
    setSheetPath(filePath);
    const inspected = await window.bongoApi.inspectImportPath(filePath);
    if (inspected.previewDataUrl) {
      const img = new Image();
      img.onload = () => {
        setSheetImageEl(img);
        setGrid((prev) => ({
          ...prev,
          frameWidth: Math.max(16, Math.floor(img.naturalWidth / Math.max(1, prev.columns))),
          frameHeight: Math.max(16, Math.floor(img.naturalHeight / Math.max(1, prev.rows))),
        }));
      };
      img.src = inspected.previewDataUrl;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);

    try {
      let project: CharacterProject | null = null;
      const resolvedName = name.trim() || 'Personagem Importado';

      if (tab === 'png') {
        if (!pngPath) throw new Error('Selecione um arquivo PNG ou JPG/JPEG.');
        project = await window.bongoApi.importPng({
          name: resolvedName,
          description,
          filePath: pngPath,
          renderConfig: {
            scale: pngScale,
            offsetX: pngOffsetX,
            offsetY: pngOffsetY,
            originX: pngOriginX,
            originY: pngOriginY,
            crop: pngCropEnabled
              ? { x: pngCropX, y: pngCropY, width: pngCropW, height: pngCropH }
              : null,
          },
        });
      } else if (tab === 'gif') {
        if (!gifPath) throw new Error('Selecione um arquivo GIF animado.');
        project = await window.bongoApi.importGif({
          name: resolvedName,
          description,
          filePath: gifPath,
        });
      } else if (tab === 'apng_webp') {
        if (!animFile) throw new Error('Selecione um arquivo APNG (.png/.apng) ou WebP animado.');
        const frames = await decodeWithImageDecoder(animFile, animFormat);
        project = await window.bongoApi.importAnimatedFrames({
          name: resolvedName,
          description,
          format: animFormat,
          frames,
          loop: animLoop,
        });
      } else if (tab === 'spritesheet') {
        if (!sheetPath) throw new Error('Selecione uma imagem PNG/JPG de spritesheet.');
        project = await window.bongoApi.importSpritesheet({
          name: resolvedName,
          description,
          filePath: sheetPath,
          grid,
          frameDurationMs: sheetFrameMs,
        });
      } else if (tab === 'sequence') {
        if (sequenceItems.length === 0) throw new Error('Selecione ao menos uma imagem PNG ou JPG.');
        project = await window.bongoApi.importSequence({
          name: resolvedName,
          description,
          filePaths: sequenceItems.map((i) => i.path),
          frameDurationMs: seqFrameMs,
          frameDurations: sequenceItems.map((i) => i.durationMs),
        });
      } else if (tab === 'live2d') {
        if (!live2dPath) throw new Error('Selecione o arquivo .model3.json do modelo Live2D.');
        project = await window.bongoApi.importLive2D({
          name: resolvedName,
          description,
          modelJsonPath: live2dPath,
          fallbackSpritePath: live2dFallbackPath ?? undefined,
        });
      } else if (tab === 'package') {
        if (!packagePath) throw new Error('Selecione um arquivo .bcatpkg.');
        const res = await window.bongoApi.importPackage(packagePath);
        project = res.project;
      }

      if (project) {
        onImported(project);
        onClose();
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const moveSequenceItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sequenceItems.length) return;
    const copy = [...sequenceItems];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    setSequenceItems(copy);
  };

  const tabs: Array<{ id: ImportTab; label: string; icon: React.ReactNode }> = [
    { id: 'png', label: 'PNG / JPG', icon: <ImageIcon size={15} /> },
    { id: 'gif', label: 'GIF Animado', icon: <Film size={15} /> },
    { id: 'apng_webp', label: 'APNG / WebP', icon: <Film size={15} /> },
    { id: 'spritesheet', label: 'Spritesheet', icon: <Grid size={15} /> },
    { id: 'sequence', label: 'Sequência', icon: <Layers size={15} /> },
    { id: 'live2d', label: 'Live2D Cubism', icon: <Sparkles size={15} /> },
    { id: 'package', label: 'Pacote .bcatpkg', icon: <FileArchive size={15} /> },
  ];

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Importar Personagem">
      <form className="modal-card" onSubmit={handleSubmit}>
        <div className="page-header">
          <div>
            <h2 style={{ margin: 0, fontSize: 19 }}>Central de Importação de Personagens</h2>
            <p className="page-subtitle">
              Detecção automática de formato (PNG, JPG, GIF, APNG, WebP, Spritesheet, Sequência, Live2D e .bcatpkg).
            </p>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Fechar">
            <X size={15} />
          </button>
        </div>

        <div
          className="alert-box"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
            borderColor: 'rgba(34, 211, 238, 0.35)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Wand2 size={16} color="#22D3EE" />
            <span>
              {detectBanner ?? 'Selecione um arquivo ou pasta para identificar o formato automaticamente:'}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn btn-sm btn-cyan"
              onClick={() =>
                void window.bongoApi
                  .openFileDialog()
                  .then((p) => (p ? applyInspectedPath(p) : undefined))
              }
            >
              Auto-Detectar Arquivo
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() =>
                void window.bongoApi
                  .openDirectoryDialog()
                  .then((p) => (p ? applyInspectedPath(p) : undefined))
              }
            >
              <FolderSearch size={14} />
              <span>Selecionar Pasta</span>
            </button>
          </div>
        </div>

        <div className="tab-row">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`btn btn-sm ${tab === t.id ? 'btn-primary' : ''}`}
              onClick={() => {
                setTab(t.id);
                setError(null);
              }}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {tab !== 'package' && (
          <div className="field-grid">
            <div className="field">
              <label htmlFor="imp-name">Nome do personagem</label>
              <input
                id="imp-name"
                className="input"
                placeholder="Ex: Neko Cyber, Chibi Mage..."
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="imp-desc">Descrição</label>
              <input
                id="imp-desc"
                className="input"
                placeholder="Notas sobre o mascote"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>
        )}

        {tab === 'png' && (
          <div className="panel-stack">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  void pickFile(['png', 'jpg', 'jpeg'], 'Imagem PNG ou JPG').then(async (p) => {
                    if (p) {
                      setPngPath(p);
                      const info = await window.bongoApi.inspectImportPath(p);
                      setPngPreviewUrl(info.previewDataUrl ?? null);
                    }
                  })
                }
              >
                Selecionar PNG / JPG
              </button>
              <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                {pngPath ?? 'Nenhum arquivo selecionado'}
              </span>
            </div>

            {pngPreviewUrl && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: 10,
                  background: '#080B14',
                  borderRadius: 8,
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <img
                  src={pngPreviewUrl}
                  alt="Prévia"
                  style={{ width: 72, height: 72, objectFit: 'contain' }}
                />
                <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Prévia carregada sem alterar o arquivo original do usuário.
                </span>
              </div>
            )}

            <div className="field-grid">
              <div className="field">
                <label>Escala ({pngScale.toFixed(2)}x)</label>
                <input
                  type="range"
                  min={0.25}
                  max={3}
                  step={0.05}
                  value={pngScale}
                  onChange={(e) => setPngScale(Number(e.target.value))}
                />
              </div>
              <div className="field">
                <label>Origem (X / Y normalizado)</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    className="input"
                    type="number"
                    step={0.05}
                    min={0}
                    max={1}
                    value={pngOriginX}
                    onChange={(e) => setPngOriginX(Number(e.target.value))}
                  />
                  <input
                    className="input"
                    type="number"
                    step={0.05}
                    min={0}
                    max={1}
                    value={pngOriginY}
                    onChange={(e) => setPngOriginY(Number(e.target.value))}
                  />
                </div>
              </div>
              <div className="field">
                <label>Deslocamento X (px)</label>
                <input
                  className="input"
                  type="number"
                  value={pngOffsetX}
                  onChange={(e) => setPngOffsetX(Number(e.target.value))}
                />
              </div>
              <div className="field">
                <label>Deslocamento Y (px)</label>
                <input
                  className="input"
                  type="number"
                  value={pngOffsetY}
                  onChange={(e) => setPngOffsetY(Number(e.target.value))}
                />
              </div>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={pngCropEnabled}
                onChange={(e) => setPngCropEnabled(e.target.checked)}
              />
              Definir área de recorte manual (Crop)
            </label>

            {pngCropEnabled && (
              <div className="field-grid">
                <div className="field">
                  <label>Recorte X / Y</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      className="input"
                      type="number"
                      min={0}
                      value={pngCropX}
                      onChange={(e) => setPngCropX(Number(e.target.value))}
                    />
                    <input
                      className="input"
                      type="number"
                      min={0}
                      value={pngCropY}
                      onChange={(e) => setPngCropY(Number(e.target.value))}
                    />
                  </div>
                </div>
                <div className="field">
                  <label>Largura / Altura</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      className="input"
                      type="number"
                      min={1}
                      value={pngCropW}
                      onChange={(e) => setPngCropW(Number(e.target.value))}
                    />
                    <input
                      className="input"
                      type="number"
                      min={1}
                      value={pngCropH}
                      onChange={(e) => setPngCropH(Number(e.target.value))}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'gif' && (
          <div className="panel-stack">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  void pickFile(['gif'], 'GIF Animado').then((p) => {
                    if (p) setGifPath(p);
                  })
                }
              >
                Selecionar GIF
              </button>
              <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                {gifPath ?? 'Nenhum arquivo selecionado'}
              </span>
            </div>
            <div className="alert-box">
              O decodificador extrai cada frame em PNG RGBA preservando transparência, ordem original e
              duração individual (ms) de cada quadro.
            </div>
          </div>
        )}

        {tab === 'apng_webp' && (
          <div className="panel-stack">
            <div className="field-grid">
              <div className="field">
                <label>Formato animado</label>
                <select
                  className="select"
                  value={animFormat}
                  onChange={(e) => setAnimFormat(e.target.value as 'apng' | 'webp')}
                >
                  <option value="webp">WebP Animado (.webp)</option>
                  <option value="apng">APNG Animado (.png / .apng)</option>
                </select>
              </div>
              <div className="field">
                <label>Arquivo</label>
                <input
                  className="input"
                  type="file"
                  accept=".webp,.png,.apng"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    setAnimFile(f);
                    if (f?.name.toLowerCase().endsWith('.webp')) setAnimFormat('webp');
                    else if (f) setAnimFormat('apng');
                  }}
                />
              </div>
            </div>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                type="checkbox"
                checked={animLoop}
                onChange={(e) => setAnimLoop(e.target.checked)}
              />
              <span>Reproduzir animação em loop contínuo</span>
            </label>
            <div className="alert-box">
              Utiliza o decodificador WebCodecs nativo do Chromium para extrair cada frame RGBA
              transparente com sua duração exata.
            </div>
          </div>
        )}

        {tab === 'spritesheet' && (
          <div className="panel-stack">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  void pickFile(['png', 'jpg', 'jpeg'], 'Spritesheet PNG/JPG').then((p) => {
                    if (p) void loadSpritesheetPreview(p);
                  })
                }
              >
                Selecionar Spritesheet
              </button>
              <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                {sheetPath ?? 'Nenhum arquivo selecionado'}
              </span>
            </div>

            <div className="field-grid">
              <div className="field">
                <label>Colunas / Linhas</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    className="input"
                    type="number"
                    min={1}
                    value={grid.columns}
                    onChange={(e) =>
                      setGrid({ ...grid, columns: Math.max(1, Number(e.target.value)) })
                    }
                  />
                  <input
                    className="input"
                    type="number"
                    min={1}
                    value={grid.rows}
                    onChange={(e) =>
                      setGrid({ ...grid, rows: Math.max(1, Number(e.target.value)) })
                    }
                  />
                </div>
              </div>
              <div className="field">
                <label>Largura / Altura do Frame (px)</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    className="input"
                    type="number"
                    min={1}
                    value={grid.frameWidth}
                    onChange={(e) =>
                      setGrid({ ...grid, frameWidth: Math.max(1, Number(e.target.value)) })
                    }
                  />
                  <input
                    className="input"
                    type="number"
                    min={1}
                    value={grid.frameHeight}
                    onChange={(e) =>
                      setGrid({ ...grid, frameHeight: Math.max(1, Number(e.target.value)) })
                    }
                  />
                </div>
              </div>
              <div className="field">
                <label>Espaçamento (X / Y px)</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    value={grid.spacingX}
                    onChange={(e) =>
                      setGrid({ ...grid, spacingX: Math.max(0, Number(e.target.value)) })
                    }
                  />
                  <input
                    className="input"
                    type="number"
                    min={0}
                    value={grid.spacingY}
                    onChange={(e) =>
                      setGrid({ ...grid, spacingY: Math.max(0, Number(e.target.value)) })
                    }
                  />
                </div>
              </div>
              <div className="field">
                <label>Margem (X / Y px) e Duração/Frame (ms)</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    value={grid.marginX}
                    onChange={(e) =>
                      setGrid({ ...grid, marginX: Math.max(0, Number(e.target.value)) })
                    }
                  />
                  <input
                    className="input"
                    type="number"
                    min={0}
                    value={grid.marginY}
                    onChange={(e) =>
                      setGrid({ ...grid, marginY: Math.max(0, Number(e.target.value)) })
                    }
                  />
                  <input
                    className="input"
                    type="number"
                    min={24}
                    value={sheetFrameMs}
                    onChange={(e) => setSheetFrameMs(Math.max(24, Number(e.target.value)))}
                  />
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={Boolean(grid.reverseOrder)}
                  onChange={(e) => setGrid({ ...grid, reverseOrder: e.target.checked })}
                />
                <span>Inverter ordem dos frames</span>
              </label>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={grid.loop !== false}
                  onChange={(e) => setGrid({ ...grid, loop: e.target.checked })}
                />
                <span>Loop contínuo</span>
              </label>
              <span style={{ fontSize: 12, color: 'var(--accent-cyan)' }}>
                FPS estimado: {Math.round(1000 / Math.max(24, sheetFrameMs))} FPS
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 160px', gap: 12 }}>
              <div className="field">
                <label>
                  Grade de Recorte ({grid.columns * grid.rows} frames — ativo #{previewFrameIdx + 1})
                </label>
                <canvas
                  ref={sheetCanvasRef}
                  width={540}
                  height={170}
                  style={{
                    width: '100%',
                    borderRadius: 8,
                    border: '1px solid var(--border-subtle)',
                  }}
                />
              </div>
              <div className="field">
                <label>Prévia Animada</label>
                <canvas
                  ref={sheetPreviewCanvasRef}
                  width={160}
                  height={170}
                  style={{
                    width: '100%',
                    borderRadius: 8,
                    border: '1px solid var(--border-subtle)',
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {tab === 'sequence' && (
          <div className="panel-stack">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  void window.bongoApi
                    .openMultipleFilesDialog({
                      filters: [{ name: 'Imagens PNG / JPG', extensions: ['png', 'jpg', 'jpeg'] }],
                    })
                    .then((paths) => {
                      if (paths.length > 0) {
                        setSequenceItems((prev) => [
                          ...prev,
                          ...paths.map((p) => ({ path: p, durationMs: seqFrameMs })),
                        ]);
                      }
                    })
                }
              >
                Adicionar Imagens PNG / JPG
              </button>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Padrão ms/frame:</label>
                <input
                  className="input"
                  style={{ width: 90 }}
                  type="number"
                  min={24}
                  value={seqFrameMs}
                  onChange={(e) => setSeqFrameMs(Math.max(24, Number(e.target.value)))}
                />
              </div>
            </div>

            {sequenceItems.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  maxHeight: 200,
                  overflowY: 'auto',
                }}
              >
                {sequenceItems.map((item, idx) => (
                  <div
                    key={`${item.path}-${idx}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '6px 10px',
                      background: 'var(--bg-card)',
                      borderRadius: 6,
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <span style={{ fontSize: 12, flex: 1 }}>
                      #{idx + 1} · {item.path.split(/[\\/]/).pop()}
                    </span>
                    <input
                      className="input"
                      style={{ width: 82 }}
                      type="number"
                      min={16}
                      title="Duração do frame (ms)"
                      value={item.durationMs}
                      onChange={(e) => {
                        const val = Math.max(16, Number(e.target.value));
                        setSequenceItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, durationMs: val } : x))
                        );
                      }}
                    />
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => moveSequenceItem(idx, -1)}
                        disabled={idx === 0}
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => moveSequenceItem(idx, 1)}
                        disabled={idx === sequenceItems.length - 1}
                      >
                        <ArrowDown size={13} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        onClick={() =>
                          setSequenceItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'live2d' && (
          <div className="panel-stack">
            <div className="alert-box warn">
              <strong>Live2D Cubism SDK:</strong> modelos <code>.model3.json</code> copiam integralmente{' '}
              <code>.moc3</code>, texturas, física, expressões (<code>.exp3.json</code>), movimentos (
              <code>.motion3.json</code>) e áudios associados. Se o <code>live2dcubismcore.min.js</code>{' '}
              ainda não estiver instalado, o fallback por sprites permanece funcional.
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  void pickFile(['json'], 'Live2D Model (.model3.json)').then(async (p) => {
                    if (!p) return;
                    setLive2dPath(p);
                    const result = await window.bongoApi.validateLive2D(p);
                    setLive2dValidation(result);
                  })
                }
              >
                Selecionar .model3.json
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  void pickFile(['png', 'jpg', 'jpeg'], 'Sprite Fallback (opcional)').then((p) => {
                    if (p) setLive2dFallbackPath(p);
                  })
                }
              >
                Sprite Fallback (Opcional)
              </button>
            </div>

            {live2dValidation && (
              <div className={`alert-box ${live2dValidation.valid ? 'success' : 'error'}`}>
                <div>
                  <strong>Modelo:</strong> {live2dValidation.modelName} ·{' '}
                  <strong>Status SDK:</strong> {live2dValidation.sdkStatus}
                </div>
                <div>
                  MOC3: {live2dValidation.mocFile ?? 'Ausente'} · Texturas:{' '}
                  {live2dValidation.textures.length} · Expressões:{' '}
                  {live2dValidation.expressionsCount} · Movimentos: {live2dValidation.motionsCount} ·
                  Física: {live2dValidation.physicsFile ? 'Sim' : 'Não'}
                </div>
                {live2dValidation.errors.length > 0 && (
                  <div style={{ marginTop: 6 }}>{live2dValidation.errors.join(' | ')}</div>
                )}
                {live2dValidation.warnings.length > 0 && (
                  <div style={{ marginTop: 6, opacity: 0.9 }}>
                    {live2dValidation.warnings.join(' | ')}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {tab === 'package' && (
          <div className="panel-stack">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  void pickFile(['bcatpkg', 'zip'], 'Pacote BongoCat Studio').then((p) => {
                    if (p) setPackagePath(p);
                  })
                }
              >
                Selecionar Pacote .bcatpkg
              </button>
              <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                {packagePath ?? 'Nenhum arquivo selecionado'}
              </span>
            </div>
            <div className="alert-box">
              A importação verifica assinatura SHA-256 dos arquivos, compatibilidade de versão do esquema e
              bloqueia caminhos maliciosos ou scripts executáveis.
            </div>
          </div>
        )}

        {error && <div className="alert-box error">{error}</div>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Processando...' : 'Importar e Salvar'}
          </button>
        </div>
      </form>
    </div>
  );
};
