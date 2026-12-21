"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sliceSpritesheetGrid = sliceSpritesheetGrid;
function sliceSpritesheetGrid(imageWidth, imageHeight, grid, selectedIndices) {
    const errors = [];
    if (imageWidth <= 0 || imageHeight <= 0) {
        errors.push('Dimensões da imagem da spritesheet devem ser maiores que zero.');
    }
    if (grid.columns < 1 || grid.rows < 1) {
        errors.push('Número de colunas e linhas deve ser pelo menos 1.');
    }
    if (grid.frameWidth < 1 || grid.frameHeight < 1) {
        errors.push('Largura e altura dos frames devem ser maiores que zero.');
    }
    if (grid.spacingX < 0 || grid.spacingY < 0 || grid.marginX < 0 || grid.marginY < 0) {
        errors.push('Espaçamento e margens não podem ser negativos.');
    }
    const requiredWidth = grid.marginX +
        grid.columns * grid.frameWidth +
        Math.max(0, grid.columns - 1) * grid.spacingX;
    const requiredHeight = grid.marginY +
        grid.rows * grid.frameHeight +
        Math.max(0, grid.rows - 1) * grid.spacingY;
    if (requiredWidth > imageWidth) {
        errors.push(`Grade horizontal (${requiredWidth}px) excede a largura da imagem (${imageWidth}px).`);
    }
    if (requiredHeight > imageHeight) {
        errors.push(`Grade vertical (${requiredHeight}px) excede a altura da imagem (${imageHeight}px).`);
    }
    if (errors.length > 0) {
        return { valid: false, errors, frames: [] };
    }
    const allFrames = [];
    for (let row = 0; row < grid.rows; row++) {
        for (let col = 0; col < grid.columns; col++) {
            const x = grid.marginX + col * (grid.frameWidth + grid.spacingX);
            const y = grid.marginY + row * (grid.frameHeight + grid.spacingY);
            allFrames.push({
                x,
                y,
                width: grid.frameWidth,
                height: grid.frameHeight,
            });
        }
    }
    let output = allFrames;
    if (selectedIndices && selectedIndices.length > 0) {
        const filtered = [];
        for (const idx of selectedIndices) {
            if (idx >= 0 && idx < allFrames.length) {
                filtered.push(allFrames[idx]);
            }
            else {
                errors.push(`Índice de frame selecionado fora do intervalo: ${idx}.`);
            }
        }
        output = filtered;
    }
    if (grid.reverseOrder) {
        output = [...output].reverse();
    }
    return { valid: errors.length === 0, errors, frames: output };
}
//# sourceMappingURL=spritesheet.js.map