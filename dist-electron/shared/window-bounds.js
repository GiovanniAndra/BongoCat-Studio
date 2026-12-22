"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.clampBoundsToWorkArea = clampBoundsToWorkArea;
exports.centerBoundsInWorkArea = centerBoundsInWorkArea;
function fitDimension(value, available) {
    return Math.min(available, Math.max(140, Math.min(900, Math.round(value))));
}
function clampBoundsToWorkArea(bounds, workArea) {
    const width = fitDimension(bounds.width, workArea.width);
    const height = fitDimension(bounds.height, workArea.height);
    return {
        x: Math.max(workArea.x, Math.min(workArea.x + workArea.width - width, bounds.x)),
        y: Math.max(workArea.y, Math.min(workArea.y + workArea.height - height, bounds.y)),
        width,
        height,
    };
}
function centerBoundsInWorkArea(workArea, width, height) {
    const fittedWidth = fitDimension(width, workArea.width);
    const fittedHeight = fitDimension(height, workArea.height);
    return {
        x: workArea.x + Math.round((workArea.width - fittedWidth) / 2),
        y: workArea.y + Math.round((workArea.height - fittedHeight) / 2),
        width: fittedWidth,
        height: fittedHeight,
    };
}
//# sourceMappingURL=window-bounds.js.map