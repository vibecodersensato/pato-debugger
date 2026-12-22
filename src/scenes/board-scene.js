import Phaser from 'phaser';
import { DEMO_BOARDS } from '../data/demo-boards.js';
import {
  DEFAULT_MAX_PULL,
  adjustAimByKeyboard,
  computeAimFromPull,
  raycastFirstHit,
  speedForForceLevel,
} from '../logic/aim.js';
import { boardToScreen, computeBoardLayout, depthOf, screenToBoard } from '../logic/iso.js';
import {
  createSimulation,
  launchDuck,
  resetSimulation,
  stepSimulation,
} from '../logic/simulation.js';

const COLORS = {
  workbenchTeal: 0x0d3b49,
  workbenchLine: 0x164a5b,
  pcbTop: 0x14533d,
  pcbTileAlt: 0x124b37,
  pcbSideLeft: 0x0d3b2b,
  pcbSideRight: 0x092c20,
  pcbBorder: 0x082319,
  traceGold: 0xd49b1a,
  traceGoldBright: 0xf6c84c,
  duckYellow: 0xffd500,
  duckShade: 0xe6b800,
  duckBeak: 0xff6b1a,
  helmetGreen: 0x14533d,
  componentBlack: 0x181c1a,
  metalLight: 0xe2e8f0,
  metalMid: 0xb6c2cf,
  metalDark: 0x64748b,
  white: 0xffffff,
};

export class BoardScene extends Phaser.Scene {
  constructor() {
    super('BoardScene');
    this.boardKey = '10x10';
    this.sim = createSimulation(DEMO_BOARDS[this.boardKey]);
    this.layout = computeBoardLayout(this.sim.board.cols, this.sim.board.rows, 1024, 640);
    this.isDragging = false;
    this.dragPull = { x: 0, y: 0 };
    this.aim = {
      valid: true,
      angle: -0.18,
      forceLevel: 12,
      speed: speedForForceLevel(12),
    };
    this.showGuide = true;
    this.lastEventLabel = '';
    this.onStateChange = null;
  }

  create() {
    this.bgGraphics = this.add.graphics();
    this.boardGraphics = this.add.graphics();
    this.guideGraphics = this.add.graphics();
    this.entityGraphics = this.add.graphics();

    this.recomputeLayout();
    this.redrawStatic();

    this.scale.on('resize', () => {
      this.recomputeLayout();
      this.redrawStatic();
    });

    this.input.on('pointerdown', (pointer) => {
      if (this.sim.phase !== 'aiming') return;
      this.isDragging = true;
      this.updateDrag(pointer);
    });

    this.input.on('pointermove', (pointer) => {
      if (!this.isDragging || this.sim.phase !== 'aiming') return;
      this.updateDrag(pointer);
    });

    this.input.on('pointerup', () => {
      if (!this.isDragging) return;
      this.isDragging = false;
      const pullAim = computeAimFromPull(this.dragPull.x, this.dragPull.y, DEFAULT_MAX_PULL);
      this.dragPull.x = 0;
      this.dragPull.y = 0;

      if (pullAim.valid) {
        this.aim = pullAim;
        this.triggerLaunch(pullAim.angle, pullAim.forceLevel);
      } else {
        this.lastEventLabel = 'Força abaixo do mínimo — pato voltou';
        this.emitState();
      }
    });

    this.emitState();
  }

  recomputeLayout() {
    const w = this.scale.width || window.innerWidth;
    const h = this.scale.height || window.innerHeight;
    const isMobile = w < 768;
    this.layout = computeBoardLayout(this.sim.board.cols, this.sim.board.rows, w, h, {
      top: isMobile ? 96 : 84,
      bottom: isMobile ? 88 : 76,
      horizontal: isMobile ? 16 : 32,
    });
  }

  setBoardKey(key) {
    if (!DEMO_BOARDS[key]) return;
    this.boardKey = key;
    resetSimulation(this.sim, DEMO_BOARDS[key]);
    this.isDragging = false;
    this.lastEventLabel = `Placa ${DEMO_BOARDS[key].label}`;
    this.recomputeLayout();
    this.redrawStatic();
    this.emitState();
  }

  resetBoard() {
    resetSimulation(this.sim, DEMO_BOARDS[this.boardKey]);
    this.isDragging = false;
    this.lastEventLabel = 'Placa reiniciada';
    this.emitState();
  }

  adjustKeyboard(angleStep, forceStep, fine) {
    if (this.sim.phase !== 'aiming') return;
    this.aim = adjustAimByKeyboard(this.aim, { angleStep, forceStep, fine });
    this.showGuide = true;
    this.lastEventLabel = '';
    this.emitState();
  }

  launchFromKeyboard() {
    if (this.sim.phase !== 'aiming') return;
    this.triggerLaunch(this.aim.angle, this.aim.forceLevel);
  }

  triggerLaunch(angle, forceLevel) {
    if (launchDuck(this.sim, angle, forceLevel)) {
      this.lastEventLabel = `Lançado! Força ${forceLevel}/20`;
      this.emitState();
    }
  }

  updateDrag(pointer) {
    const boardPt = screenToBoard(pointer.x, pointer.y, this.layout);
    const dx = boardPt.bx - this.sim.board.usbPort.x;
    const dy = boardPt.by - this.sim.board.usbPort.y;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(DEFAULT_MAX_PULL, dist);
    if (dist > 1e-6) {
      this.dragPull.x = (dx / dist) * clampedDist;
      this.dragPull.y = (dy / dist) * clampedDist;
    } else {
      this.dragPull.x = 0;
      this.dragPull.y = 0;
    }

    const pullAim = computeAimFromPull(this.dragPull.x, this.dragPull.y, DEFAULT_MAX_PULL);
    if (pullAim.valid) {
      this.aim = pullAim;
      this.showGuide = true;
    }
    this.emitState();
  }

  emitState() {
    if (typeof this.onStateChange !== 'function') return;
    const pullAim = this.isDragging
      ? computeAimFromPull(this.dragPull.x, this.dragPull.y, DEFAULT_MAX_PULL)
      : this.aim;

    this.onStateChange({
      boardKey: this.boardKey,
      ducksRemaining: this.sim.ducksRemaining,
      phase: this.sim.phase,
      forceLevel: pullAim.valid ? pullAim.forceLevel : 0,
      isDragging: this.isDragging,
      hasLastAim: Boolean(this.sim.lastAim),
      lastEventLabel: this.lastEventLabel,
      flightTime: this.sim.flightTime,
      bounces: this.sim.bounces,
    });
  }

  update(_time, delta) {
    if (this.sim.phase === 'flying') {
      const result = stepSimulation(this.sim, delta / 1000);
      if (result.ended) {
        if (result.reason === 'timeout') {
          this.lastEventLabel = 'Tempo limite (10 s) encerrado';
        } else if (this.sim.ducksRemaining === 0) {
          this.lastEventLabel = 'Sem patos — toque em Recomeçar';
        } else {
          this.lastEventLabel = '';
        }
        this.emitState();
      }
    }

    this.redrawDynamic();
  }

  redrawStatic() {
    const w = this.scale.width || window.innerWidth;
    const h = this.scale.height || window.innerHeight;
    const { cols, rows, scale } = this.layout;
    const thickness = 18 * scale;

    // Workbench background
    this.bgGraphics.clear();
    this.bgGraphics.fillStyle(COLORS.workbenchTeal, 1);
    this.bgGraphics.fillRect(0, 0, w, h);

    this.bgGraphics.lineStyle(1, COLORS.workbenchLine, 0.35);
    const step = 48;
    for (let x = -h; x < w + h; x += step) {
      this.bgGraphics.lineBetween(x, 0, x + h * 0.5, h);
    }

    // PCB Slab
    const g = this.boardGraphics;
    g.clear();

    const p00 = boardToScreen(0, 0, this.layout);
    const p10 = boardToScreen(cols, 0, this.layout);
    const p11 = boardToScreen(cols, rows, this.layout);
    const p01 = boardToScreen(0, rows, this.layout);

    // Drop shadow under slab
    g.fillStyle(0x051820, 0.5);
    g.beginPath();
    g.moveTo(p01.x, p01.y + thickness + 10 * scale);
    g.lineTo(p11.x, p11.y + thickness + 12 * scale);
    g.lineTo(p10.x, p10.y + thickness + 10 * scale);
    g.lineTo(p00.x, p00.y + thickness + 8 * scale);
    g.closePath();
    g.fillPath();

    // Left vertical face
    g.fillStyle(COLORS.pcbSideLeft, 1);
    g.beginPath();
    g.moveTo(p01.x, p01.y);
    g.lineTo(p11.x, p11.y);
    g.lineTo(p11.x, p11.y + thickness);
    g.lineTo(p01.x, p01.y + thickness);
    g.closePath();
    g.fillPath();

    // Right vertical face
    g.fillStyle(COLORS.pcbSideRight, 1);
    g.beginPath();
    g.moveTo(p11.x, p11.y);
    g.lineTo(p10.x, p10.y);
    g.lineTo(p10.x, p10.y + thickness);
    g.lineTo(p11.x, p11.y + thickness);
    g.closePath();
    g.fillPath();

    // Top tiles checkerboard subtle
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const a = boardToScreen(x, y, this.layout);
        const b = boardToScreen(x + 1, y, this.layout);
        const c = boardToScreen(x + 1, y + 1, this.layout);
        const d = boardToScreen(x, y + 1, this.layout);
        const color = (x + y) % 2 === 0 ? COLORS.pcbTop : COLORS.pcbTileAlt;
        g.fillStyle(color, 1);
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
        g.lineTo(c.x, c.y);
        g.lineTo(d.x, d.y);
        g.closePath();
        g.fillPath();
      }
    }

    // Decorative PCB golden traces
    g.lineStyle(Math.max(1, 2 * scale), COLORS.traceGold, 0.45);
    const traceLines = [
      [
        [1, 1],
        [cols - 2, 1],
        [cols - 2, 3],
      ],
      [
        [1, rows - 2],
        [3, rows - 2],
        [4, rows - 3],
      ],
      [
        [cols - 1, Math.floor(rows / 2)],
        [cols - 3, Math.floor(rows / 2)],
      ],
    ];
    for (const poly of traceLines) {
      g.beginPath();
      poly.forEach(([tx, ty], idx) => {
        const pt = boardToScreen(tx + 0.5, ty + 0.5, this.layout);
        if (idx === 0) g.moveTo(pt.x, pt.y);
        else g.lineTo(pt.x, pt.y);
      });
      g.strokePath();
    }

    // Crisp board edge highlight
    g.lineStyle(Math.max(1.5, 2.5 * scale), COLORS.traceGold, 0.85);
    g.beginPath();
    g.moveTo(p00.x, p00.y);
    g.lineTo(p10.x, p10.y);
    g.lineTo(p11.x, p11.y);
    g.lineTo(p01.x, p01.y);
    g.closePath();
    g.strokePath();
  }

  redrawDynamic() {
    const gg = this.guideGraphics;
    const eg = this.entityGraphics;
    gg.clear();
    eg.clear();

    const { cols, rows, scale } = this.layout;
    const usb = this.sim.board.usbPort;

    // Last aim ghost mark
    if (this.sim.lastAim && this.sim.phase === 'aiming') {
      const hitPrev = raycastFirstHit(
        usb,
        this.sim.lastAim.angle,
        cols,
        rows,
        this.sim.board.heatsinks
      );
      const startPt = boardToScreen(usb.x, usb.y, this.layout);
      const endPt = boardToScreen(hitPrev.x, hitPrev.y, this.layout);
      this.drawDashedLine(gg, startPt.x, startPt.y, endPt.x, endPt.y, COLORS.white, 0.32, 6 * scale);
      gg.lineStyle(Math.max(1, 2 * scale), COLORS.white, 0.38);
      gg.strokeCircle(endPt.x, endPt.y, 6 * scale);
    }

    // Active aim guide line
    if (this.sim.phase === 'aiming' && this.showGuide) {
      const activeAim = this.isDragging
        ? computeAimFromPull(this.dragPull.x, this.dragPull.y, DEFAULT_MAX_PULL)
        : this.aim;

      const startPt = boardToScreen(usb.x, usb.y, this.layout);
      if (this.isDragging) {
        const pullPt = boardToScreen(
          usb.x + this.dragPull.x,
          usb.y + this.dragPull.y,
          this.layout
        );
        gg.lineStyle(
          Math.max(2, 3 * scale),
          activeAim.valid ? COLORS.duckYellow : COLORS.metalMid,
          0.9
        );
        gg.lineBetween(startPt.x, startPt.y, pullPt.x, pullPt.y);
      }

      if (activeAim.valid) {
        const hit = raycastFirstHit(usb, activeAim.angle, cols, rows, this.sim.board.heatsinks);
        const endPt = boardToScreen(hit.x, hit.y, this.layout);
        this.drawDashedLine(
          gg,
          startPt.x,
          startPt.y,
          endPt.x,
          endPt.y,
          COLORS.duckYellow,
          0.95,
          9 * scale
        );
        gg.fillStyle(COLORS.duckYellow, 0.9);
        gg.fillCircle(endPt.x, endPt.y, 4.5 * scale);
        gg.lineStyle(Math.max(1.5, 2 * scale), COLORS.componentBlack, 0.85);
        gg.strokeCircle(endPt.x, endPt.y, 4.5 * scale);
      }
    }

    // Depth-sorted entities: USB port, heatsinks, duck
    const drawList = [];

    drawList.push({
      depth: depthOf(usb.x, usb.y) - 0.1,
      draw: () => this.drawUsbPort(eg, usb.x, usb.y, scale),
    });

    for (const hs of this.sim.board.heatsinks) {
      drawList.push({
        depth: depthOf(hs.x + hs.w, hs.y + hs.h),
        draw: () => this.drawHeatsink(eg, hs, scale),
      });
    }

    if (this.sim.phase !== 'empty') {
      const duckDrawX = this.isDragging ? usb.x + this.dragPull.x * 0.35 : this.sim.duck.x;
      const duckDrawY = this.isDragging ? usb.y + this.dragPull.y * 0.35 : this.sim.duck.y;
      drawList.push({
        depth: depthOf(duckDrawX + 0.3, duckDrawY + 0.3),
        draw: () => this.drawDuck(eg, duckDrawX, duckDrawY, scale),
      });
    }

    drawList.sort((a, b) => a.depth - b.depth);
    for (const item of drawList) {
      item.draw();
    }
  }

  drawDashedLine(g, x1, y1, x2, y2, color, alpha, dash) {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    if (dist < 1) return;
    const steps = Math.floor(dist / (dash * 1.6));
    const ux = (x2 - x1) / dist;
    const uy = (y2 - y1) / dist;
    g.lineStyle(Math.max(2, dash * 0.3), color, alpha);
    for (let i = 0; i <= steps; i++) {
      const s = i * dash * 1.6;
      const e = Math.min(dist, s + dash);
      g.lineBetween(x1 + ux * s, y1 + uy * s, x1 + ux * e, y1 + uy * e);
    }
  }

  drawUsbPort(g, bx, by, scale) {
    const p = boardToScreen(bx, by, this.layout);
    const w = 22 * scale;
    const h = 11 * scale;
    g.fillStyle(COLORS.metalLight, 1);
    g.lineStyle(Math.max(1, 1.5 * scale), COLORS.componentBlack, 1);
    g.fillEllipse(p.x, p.y, w * 1.9, h * 1.9);
    g.strokeEllipse(p.x, p.y, w * 1.9, h * 1.9);

    g.fillStyle(COLORS.componentBlack, 1);
    g.fillEllipse(p.x, p.y, w * 1.15, h * 1.15);

    g.fillStyle(COLORS.traceGoldBright, 1);
    g.fillCircle(p.x - 4 * scale, p.y, 2 * scale);
    g.fillCircle(p.x + 4 * scale, p.y, 2 * scale);
  }

  drawHeatsink(g, hs, scale) {
    const height = 22 * scale;
    const p00 = boardToScreen(hs.x, hs.y, this.layout);
    const p10 = boardToScreen(hs.x + hs.w, hs.y, this.layout);
    const p11 = boardToScreen(hs.x + hs.w, hs.y + hs.h, this.layout);
    const p01 = boardToScreen(hs.x, hs.y + hs.h, this.layout);

    // Shadow
    g.fillStyle(0x051820, 0.35);
    g.beginPath();
    g.moveTo(p00.x + 4 * scale, p00.y + 4 * scale);
    g.lineTo(p10.x + 4 * scale, p10.y + 4 * scale);
    g.lineTo(p11.x + 4 * scale, p11.y + 4 * scale);
    g.lineTo(p01.x + 4 * scale, p01.y + 4 * scale);
    g.closePath();
    g.fillPath();

    // Left face
    g.fillStyle(COLORS.metalMid, 1);
    g.beginPath();
    g.moveTo(p01.x, p01.y - height);
    g.lineTo(p11.x, p11.y - height);
    g.lineTo(p11.x, p11.y);
    g.lineTo(p01.x, p01.y);
    g.closePath();
    g.fillPath();

    // Right face
    g.fillStyle(COLORS.metalDark, 1);
    g.beginPath();
    g.moveTo(p11.x, p11.y - height);
    g.lineTo(p10.x, p10.y - height);
    g.lineTo(p10.x, p10.y);
    g.lineTo(p11.x, p11.y);
    g.closePath();
    g.fillPath();

    // Top face
    g.fillStyle(COLORS.metalLight, 1);
    g.beginPath();
    g.moveTo(p00.x, p00.y - height);
    g.lineTo(p10.x, p10.y - height);
    g.lineTo(p11.x, p11.y - height);
    g.lineTo(p01.x, p01.y - height);
    g.closePath();
    g.fillPath();

    // Outline
    g.lineStyle(Math.max(1, 1.5 * scale), COLORS.componentBlack, 0.85);
    g.beginPath();
    g.moveTo(p00.x, p00.y - height);
    g.lineTo(p10.x, p10.y - height);
    g.lineTo(p11.x, p11.y - height);
    g.lineTo(p01.x, p01.y - height);
    g.closePath();
    g.strokePath();
  }

  drawDuck(g, bx, by, scale) {
    const p = boardToScreen(bx, by, this.layout);
    const r = 13 * scale;

    // Ground shadow
    g.fillStyle(0x051820, 0.45);
    g.fillEllipse(p.x, p.y + 3 * scale, r * 2.1, r * 1.15);

    // Body (exclusive duck-yellow)
    g.fillStyle(COLORS.duckYellow, 1);
    g.lineStyle(Math.max(1.5, 2 * scale), COLORS.componentBlack, 1);
    g.fillEllipse(p.x, p.y - 6 * scale, r * 1.9, r * 1.55);
    g.strokeEllipse(p.x, p.y - 6 * scale, r * 1.9, r * 1.55);

    // Head
    g.fillStyle(COLORS.duckYellow, 1);
    g.fillCircle(p.x + 2 * scale, p.y - 16 * scale, r * 0.92);
    g.strokeCircle(p.x + 2 * scale, p.y - 16 * scale, r * 0.92);

    // Aviator helmet dome
    g.fillStyle(COLORS.helmetGreen, 1);
    g.beginPath();
    g.arc(p.x + 2 * scale, p.y - 18 * scale, r * 0.94, Math.PI, 0, false);
    g.closePath();
    g.fillPath();
    g.strokePath();

    // Gold stripe
    g.fillStyle(COLORS.traceGoldBright, 1);
    g.fillRect(p.x - 1 * scale, p.y - 18 * scale - r * 0.92, 5 * scale, r * 0.78);

    // Beak
    g.fillStyle(COLORS.duckBeak, 1);
    g.fillEllipse(p.x + 11 * scale, p.y - 14 * scale, r * 0.85, r * 0.45);
    g.strokeEllipse(p.x + 11 * scale, p.y - 14 * scale, r * 0.85, r * 0.45);

    // Determined eye
    g.fillStyle(COLORS.componentBlack, 1);
    g.fillCircle(p.x + 6 * scale, p.y - 16 * scale, 2.2 * scale);
  }
}
