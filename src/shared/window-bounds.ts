export interface WindowBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WorkArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

function fitDimension(value: number, available: number): number {
  return Math.min(available, Math.max(140, Math.min(900, Math.round(value))));
}

export function clampBoundsToWorkArea(
  bounds: WindowBounds,
  workArea: WorkArea
): WindowBounds {
  const width = fitDimension(bounds.width, workArea.width);
  const height = fitDimension(bounds.height, workArea.height);

  return {
    x: Math.max(workArea.x, Math.min(workArea.x + workArea.width - width, bounds.x)),
    y: Math.max(workArea.y, Math.min(workArea.y + workArea.height - height, bounds.y)),
    width,
    height,
  };
}

export function centerBoundsInWorkArea(
  workArea: WorkArea,
  width: number,
  height: number
): WindowBounds {
  const fittedWidth = fitDimension(width, workArea.width);
  const fittedHeight = fitDimension(height, workArea.height);

  return {
    x: workArea.x + Math.round((workArea.width - fittedWidth) / 2),
    y: workArea.y + Math.round((workArea.height - fittedHeight) / 2),
    width: fittedWidth,
    height: fittedHeight,
  };
}
