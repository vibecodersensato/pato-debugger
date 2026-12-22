export const TILE_WIDTH = 64;
export const TILE_HEIGHT = 32;
export const HALF_TILE_WIDTH = TILE_WIDTH / 2;
export const HALF_TILE_HEIGHT = TILE_HEIGHT / 2;

export function boardToScreen(bx, by, layout = {}) {
  const originX = layout.originX ?? 0;
  const originY = layout.originY ?? 0;
  const scale = layout.scale ?? 1;

  return {
    x: originX + (bx - by) * HALF_TILE_WIDTH * scale,
    y: originY + (bx + by) * HALF_TILE_HEIGHT * scale,
  };
}

export function screenToBoard(sx, sy, layout = {}) {
  const originX = layout.originX ?? 0;
  const originY = layout.originY ?? 0;
  const scale = layout.scale ?? 1;

  const dx = (sx - originX) / (HALF_TILE_WIDTH * scale);
  const dy = (sy - originY) / (HALF_TILE_HEIGHT * scale);

  return {
    bx: (dx + dy) / 2,
    by: (dy - dx) / 2,
  };
}

export function depthOf(bx, by) {
  return bx + by;
}

export function computeBoardLayout(cols, rows, viewWidth, viewHeight, padding = {}) {
  const padTop = padding.top ?? 84;
  const padBottom = padding.bottom ?? 72;
  const padHorizontal = padding.horizontal ?? 24;
  const boardThickness = 22;

  const isoWidth = (cols + rows) * HALF_TILE_WIDTH;
  const isoHeight = (cols + rows) * HALF_TILE_HEIGHT + boardThickness;

  const availW = Math.max(120, viewWidth - padHorizontal * 2);
  const availH = Math.max(120, viewHeight - padTop - padBottom);

  const rawScale = Math.min(availW / isoWidth, availH / isoHeight);
  const scale = Math.max(0.28, Math.min(1.45, rawScale));

  const renderedHeight = (cols + rows) * HALF_TILE_HEIGHT * scale;
  const originX = viewWidth / 2 + ((rows - cols) * HALF_TILE_WIDTH * scale) / 2;
  const originY = padTop + (availH - renderedHeight - boardThickness * scale) / 2;

  return {
    cols,
    rows,
    scale,
    originX,
    originY,
    tileWidth: TILE_WIDTH * scale,
    tileHeight: TILE_HEIGHT * scale,
  };
}
