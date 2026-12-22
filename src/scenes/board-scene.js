import Phaser from 'phaser';
import { DEMO_BOARDS } from '../data/demo-boards.js';
import {
  DEFAULT_MAX_PULL,
  adjustAimByKeyboard,
  computeAimFromPull,
  raycastFirstHit,
  speedForForceLevel,
} from '../logic/aim.js';
import {
  PARTICLE_CAP_NORMAL,
  createCameraEffects,
  createParticlePool,
} from '../logic/effects.js';
import { boardToScreen, computeBoardLayout, depthOf, screenToBoard } from '../logic/iso.js';
import { createPerformanceGuard } from '../logic/performance-guard.js';
import {
  countRemainingBugs,
  createSimulation,
  getFanAirflowRect,
  isBugType,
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
  bugPurple: 0x7c3aed,
  bugPurpleDark: 0x5b21b6,
  sparkOrange: 0xff6b1a,
  smokeGray: 0xd1d5db,
  componentBlack: 0x181c1a,
  metalLight: 0xe2e8f0,
  metalMid: 0xb6c2cf,
  metalDark: 0x64748b,
  airflowTint: 0x96d3b7,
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
      angle: -0.05,
      forceLevel: 14,
      speed: speedForForceLevel(14),
    };
    this.showGuide = true;
    this.lastEventLabel = '';
    this.featureHitNotice = false;
    this.explosionRings = [];
    this.particles = createParticlePool(PARTICLE_CAP_NORMAL);
    this.perfGuard = createPerformanceGuard();
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.cameraEffects = createCameraEffects({ reducedMotion: prefersReduced });
    this.onStateChange = null;
  }

  create() {
    this.bgGraphics = this.add.graphics();
    this.boardGraphics = this.add.graphics();
    this.floorGraphics = this.add.graphics();
    this.guideGraphics = this.add.graphics();
    this.entityGraphics = this.add.graphics();
    this.effectGraphics = this.add.graphics();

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
        this.featureHitNotice = false;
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
      top: isMobile ? 104 : 88,
      bottom: isMobile ? 88 : 76,
      horizontal: isMobile ? 16 : 32,
    });
  }

  setBoardKey(key) {
    if (!DEMO_BOARDS[key]) return;
    this.boardKey = key;
    resetSimulation(this.sim, DEMO_BOARDS[key]);
    this.isDragging = false;
    this.explosionRings = [];
    this.particles.clear();
    this.cameraEffects.reset();
    this.featureHitNotice = false;
    this.lastEventLabel = `Placa ${DEMO_BOARDS[key].label}`;
    this.recomputeLayout();
    this.redrawStatic();
    this.emitState();
  }

  resetBoard() {
    resetSimulation(this.sim, DEMO_BOARDS[this.boardKey]);
    this.isDragging = false;
    this.explosionRings = [];
    this.particles.clear();
    this.cameraEffects.reset();
    this.featureHitNotice = false;
    this.lastEventLabel = 'Placa reiniciada';
    this.emitState();
  }

  adjustKeyboard(angleStep, forceStep, fine) {
    if (this.sim.phase !== 'aiming') return;
    this.aim = adjustAimByKeyboard(this.aim, { angleStep, forceStep, fine });
    this.showGuide = true;
    this.lastEventLabel = '';
    this.featureHitNotice = false;
    this.emitState();
  }

  launchFromKeyboard() {
    if (this.sim.phase !== 'aiming') return;
    this.triggerLaunch(this.aim.angle, this.aim.forceLevel);
  }

  triggerLaunch(angle, forceLevel) {
    if (launchDuck(this.sim, angle, forceLevel)) {
      this.featureHitNotice = false;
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

  getRaycastObstacles() {
    return {
      heatsinks: this.sim.board.heatsinks ?? [],
      keys: this.sim.keys,
      fans: this.sim.fans,
      capacitors: this.sim.capacitors,
      entities: this.sim.entities,
    };
  }

  emitState() {
    if (typeof this.onStateChange !== 'function') return;
    const pullAim = this.isDragging
      ? computeAimFromPull(this.dragPull.x, this.dragPull.y, DEFAULT_MAX_PULL)
      : this.aim;

    const totalBugs = this.sim.entities.filter((e) => isBugType(e.type)).length;
    const remainingBugs = countRemainingBugs(this.sim);

    this.onStateChange({
      boardKey: this.boardKey,
      ducksRemaining: this.sim.ducksRemaining,
      ducksMax: this.sim.board.ducksMax ?? 5,
      phase: this.sim.phase,
      score: this.sim.score,
      remainingBugs,
      totalBugs,
      goals: this.sim.board.goals ?? null,
      lastLaunchSummary: this.sim.lastLaunchSummary,
      boardResult: this.sim.boardResult,
      featureHitNotice: this.featureHitNotice,
      qualityMode: this.perfGuard.mode,
      forceLevel: pullAim.valid ? pullAim.forceLevel : 0,
      isDragging: this.isDragging,
      hasLastAim: Boolean(this.sim.lastAim),
      lastEventLabel: this.lastEventLabel,
      flightTime: this.sim.flightTime,
      bounces: this.sim.bounces,
    });
  }

  update(_time, delta) {
    const dtSec = delta / 1000;
    const prevMode = this.perfGuard.mode;
    const hasActiveEffects =
      this.particles.activeCount > 0 ||
      this.explosionRings.length > 0 ||
      this.sim.phase === 'flying';
    this.perfGuard.recordFrame(delta, hasActiveEffects);
    this.particles.setActiveCap(this.perfGuard.maxParticles);
    if (this.perfGuard.mode !== prevMode) {
      this.emitState();
    }

    this.cameraEffects.step(dtSec);
    this.particles.step(dtSec);

    if (this.explosionRings.length > 0) {
      for (const ring of this.explosionRings) {
        ring.age += dtSec;
      }
      this.explosionRings = this.explosionRings.filter((r) => r.age < r.duration);
    }

    const density = this.perfGuard.densityScale;
    if (this.sim.phase === 'flying') {
      const result = stepSimulation(this.sim, dtSec * this.cameraEffects.getTimeScale());

      for (const imp of result.impacts) {
        this.particles.emitImpact(imp.x, imp.y, imp.speed, imp.hitType, density);
      }
      if (result.explosions.length > 0) {
        for (const exp of result.explosions) {
          this.explosionRings.push({
            x: exp.x,
            y: exp.y,
            radius: exp.radius,
            age: 0,
            duration: 0.35,
          });
          this.particles.emitExplosion(exp.x, exp.y, density);
        }
        this.cameraEffects.triggerChain(
          result.explosions.length,
          result.explosions.length + result.bugsEliminated
        );
      }
      for (const el of result.eliminations) {
        this.particles.emitBugEliminated(el.x, el.y, density);
      }

      if (result.featureHit) {
        this.featureHitNotice = true;
        this.lastEventLabel = 'Isso não era um bug (-200 pts)';
        this.emitState();
      } else if (result.bugsEliminated > 0 || result.explosions.length > 0) {
        this.emitState();
      }

      if (result.ended) {
        if (this.sim.phase === 'won') {
          this.lastEventLabel = 'Placa limpa!';
        } else if (this.sim.phase === 'lost') {
          const left = countRemainingBugs(this.sim);
          this.lastEventLabel =
            left === 1 ? 'Faltou 1 bug — tente de novo' : `Faltaram ${left} bugs — tente de novo`;
        } else if (this.sim.lastLaunchSummary?.featureHit) {
          this.featureHitNotice = true;
          this.lastEventLabel = 'Isso não era um bug (-200 pts)';
        } else if (this.sim.lastLaunchSummary?.rawPoints > 0) {
          this.lastEventLabel = `+${this.sim.lastLaunchSummary.rawPoints} pts neste lançamento`;
        } else if (result.reason === 'timeout') {
          this.lastEventLabel = 'Tempo limite (10 s) encerrado';
        } else if (this.sim.ducksRemaining === 0) {
          this.lastEventLabel = 'Sem patos — toque em Recomeçar';
        } else {
          this.lastEventLabel = '';
        }
        this.emitState();
      }
    }

    const shake = this.cameraEffects.getShakeOffset();
    if (this.cameras?.main) {
      this.cameras.main.setScroll(-shake.x, -shake.y);
    }

    this.redrawDynamic();
  }

  redrawStatic() {
    const w = this.scale.width || window.innerWidth;
    const h = this.scale.height || window.innerHeight;
    const { cols, rows, scale } = this.layout;
    const thickness = 18 * scale;

    this.bgGraphics.clear();
    this.bgGraphics.fillStyle(COLORS.workbenchTeal, 1);
    this.bgGraphics.fillRect(0, 0, w, h);

    this.bgGraphics.lineStyle(1, COLORS.workbenchLine, 0.35);
    const step = 48;
    for (let x = -h; x < w + h; x += step) {
      this.bgGraphics.lineBetween(x, 0, x + h * 0.5, h);
    }

    const g = this.boardGraphics;
    g.clear();

    const p00 = boardToScreen(0, 0, this.layout);
    const p10 = boardToScreen(cols, 0, this.layout);
    const p11 = boardToScreen(cols, rows, this.layout);
    const p01 = boardToScreen(0, rows, this.layout);

    g.fillStyle(0x051820, 0.5);
    g.beginPath();
    g.moveTo(p01.x, p01.y + thickness + 10 * scale);
    g.lineTo(p11.x, p11.y + thickness + 12 * scale);
    g.lineTo(p10.x, p10.y + thickness + 10 * scale);
    g.lineTo(p00.x, p00.y + thickness + 8 * scale);
    g.closePath();
    g.fillPath();

    g.fillStyle(COLORS.pcbSideLeft, 1);
    g.beginPath();
    g.moveTo(p01.x, p01.y);
    g.lineTo(p11.x, p11.y);
    g.lineTo(p11.x, p11.y + thickness);
    g.lineTo(p01.x, p01.y + thickness);
    g.closePath();
    g.fillPath();

    g.fillStyle(COLORS.pcbSideRight, 1);
    g.beginPath();
    g.moveTo(p11.x, p11.y);
    g.lineTo(p10.x, p10.y);
    g.lineTo(p10.x, p10.y + thickness);
    g.lineTo(p11.x, p11.y + thickness);
    g.closePath();
    g.fillPath();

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
    const fg = this.floorGraphics;
    const gg = this.guideGraphics;
    const eg = this.entityGraphics;
    const fx = this.effectGraphics;
    fg.clear();
    gg.clear();
    eg.clear();
    fx.clear();

    const { cols, rows, scale } = this.layout;
    const usb = this.sim.board.usbPort;
    const obstacles = this.getRaycastObstacles();

    // Floor zones: thermal paste and fan airflow
    for (const paste of this.sim.thermalPastes) {
      this.drawThermalPaste(fg, paste, scale);
    }
    for (const fan of this.sim.fans) {
      this.drawFanAirflow(fg, fan, scale);
    }

    // Last aim ghost mark
    if (this.sim.lastAim && this.sim.phase === 'aiming') {
      const hitPrev = raycastFirstHit(usb, this.sim.lastAim.angle, cols, rows, obstacles);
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
        const hit = raycastFirstHit(usb, activeAim.angle, cols, rows, obstacles);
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

    // Depth-sorted vertical objects
    const drawList = [];

    drawList.push({
      depth: depthOf(usb.x, usb.y) - 0.1,
      draw: () => this.drawUsbPort(eg, usb.x, usb.y, scale),
    });

    for (const hs of this.sim.board.heatsinks ?? []) {
      drawList.push({
        depth: depthOf(hs.x + hs.w, hs.y + hs.h),
        draw: () => this.drawHeatsink(eg, hs, scale),
      });
    }

    for (const key of this.sim.keys) {
      drawList.push({
        depth: depthOf(key.x + key.w, key.y + key.h),
        draw: () => this.drawMechanicalKey(eg, key, scale),
      });
    }

    for (const fan of this.sim.fans) {
      drawList.push({
        depth: depthOf(fan.x + fan.w, fan.y + fan.h),
        draw: () => this.drawFan(eg, fan, scale),
      });
    }

    for (const cap of this.sim.capacitors) {
      if (!cap.intact) continue;
      drawList.push({
        depth: depthOf(cap.cx + 0.35, cap.cy + 0.35),
        draw: () => this.drawCapacitor(eg, cap, scale),
      });
    }

    for (const ent of this.sim.entities) {
      if (!ent.alive) continue;
      drawList.push({
        depth: depthOf(ent.x + 0.3, ent.y + 0.3),
        draw: () => this.drawEntity(eg, ent, scale),
      });
    }

    if (this.sim.phase === 'aiming' || this.sim.phase === 'flying') {
      const duckDrawX = this.isDragging ? usb.x + this.dragPull.x * 0.35 : this.sim.duck.x;
      const duckDrawY = this.isDragging ? usb.y + this.dragPull.y * 0.35 : this.sim.duck.y;
      drawList.push({
        depth: depthOf(duckDrawX + 0.32, duckDrawY + 0.32),
        draw: () => this.drawDuck(eg, duckDrawX, duckDrawY, scale),
      });
    }

    drawList.sort((a, b) => a.depth - b.depth);
    for (const item of drawList) {
      item.draw();
    }

    // Purely visual explosion rings
    for (const ring of this.explosionRings) {
      const progress = Math.min(1, ring.age / ring.duration);
      const p = boardToScreen(ring.x, ring.y, this.layout);
      const rx = ring.radius * 32 * scale * (0.35 + 0.65 * progress);
      const ry = ring.radius * 16 * scale * (0.35 + 0.65 * progress);
      const alpha = (1 - progress) * 0.85;
      fx.lineStyle(Math.max(2, 4 * scale * (1 - progress * 0.5)), COLORS.sparkOrange, alpha);
      fx.strokeEllipse(p.x, p.y, rx * 2, ry * 2);
    }

    // Purely visual thematic particles (sparks, smoke, bolts, duck feathers)
    this.particles.forEachActive((p) => {
      const ratio = 1 - p.life / p.maxLife;
      const scr = boardToScreen(p.x, p.y, this.layout);
      const py = scr.y - p.z * 26 * scale;
      const sz = p.size * scale;

      if (p.kind === 'smoke') {
        const radius = sz * (0.7 + (1 - ratio) * 0.8);
        fx.fillStyle(COLORS.smokeGray, ratio * 0.65);
        fx.fillCircle(scr.x, py, radius);
      } else if (p.kind === 'spark') {
        fx.fillStyle(COLORS.sparkOrange, Math.min(1, ratio * 1.15));
        fx.fillCircle(scr.x, py, Math.max(1.5, sz * 0.65));
      } else if (p.kind === 'feather') {
        fx.fillStyle(COLORS.duckYellow, ratio * 0.95);
        fx.lineStyle(Math.max(1, 1.2 * scale), COLORS.componentBlack, ratio * 0.7);
        fx.fillEllipse(scr.x, py, sz * 1.6, sz * 0.8);
        fx.strokeEllipse(scr.x, py, sz * 1.6, sz * 0.8);
      } else {
        // Metallic bolt
        fx.fillStyle(COLORS.metalLight, ratio * 0.95);
        fx.lineStyle(Math.max(1, 1.2 * scale), COLORS.componentBlack, ratio * 0.85);
        fx.fillRect(scr.x - sz * 0.5, py - sz * 0.5, sz, sz * 0.85);
        fx.strokeRect(scr.x - sz * 0.5, py - sz * 0.5, sz, sz * 0.85);
      }
    });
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

  drawThermalPaste(g, paste, scale) {
    const a = boardToScreen(paste.x + 0.08, paste.y + 0.08, this.layout);
    const b = boardToScreen(paste.x + paste.w - 0.08, paste.y + 0.08, this.layout);
    const c = boardToScreen(paste.x + paste.w - 0.08, paste.y + paste.h - 0.08, this.layout);
    const d = boardToScreen(paste.x + 0.08, paste.y + paste.h - 0.08, this.layout);

    g.fillStyle(COLORS.smokeGray, 0.78);
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.lineTo(c.x, c.y);
    g.lineTo(d.x, d.y);
    g.closePath();
    g.fillPath();

    const center = boardToScreen(paste.x + paste.w / 2, paste.y + paste.h / 2, this.layout);
    g.fillStyle(COLORS.metalLight, 0.85);
    g.fillEllipse(center.x, center.y, 26 * scale, 12 * scale);
    g.lineStyle(Math.max(1, 1.5 * scale), COLORS.metalDark, 0.7);
    g.strokeEllipse(center.x, center.y, 26 * scale, 12 * scale);
  }

  drawFanAirflow(g, fan, scale) {
    const rect = getFanAirflowRect(fan);
    const a = boardToScreen(rect.x, rect.y, this.layout);
    const b = boardToScreen(rect.x + rect.w, rect.y, this.layout);
    const c = boardToScreen(rect.x + rect.w, rect.y + rect.h, this.layout);
    const d = boardToScreen(rect.x, rect.y + rect.h, this.layout);

    g.fillStyle(COLORS.airflowTint, 0.16);
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.lineTo(c.x, c.y);
    g.lineTo(d.x, d.y);
    g.closePath();
    g.fillPath();

    // Directional flow arrows across the 3 tiles
    g.lineStyle(Math.max(1.5, 2 * scale), COLORS.airflowTint, 0.6);
    for (let i = 0; i < 3; i++) {
      const cx =
        fan.dir === 'E'
          ? fan.x + 1.5 + i
          : fan.dir === 'W'
            ? fan.x - 0.5 - i
            : fan.x + 0.5;
      const cy =
        fan.dir === 'S'
          ? fan.y + 1.5 + i
          : fan.dir === 'N'
            ? fan.y - 0.5 - i
            : fan.y + 0.5;
      const dx = fan.dir === 'E' ? 0.25 : fan.dir === 'W' ? -0.25 : 0;
      const dy = fan.dir === 'S' ? 0.25 : fan.dir === 'N' ? -0.25 : 0;
      const p1 = boardToScreen(cx - dx, cy - dy, this.layout);
      const p2 = boardToScreen(cx + dx, cy + dy, this.layout);
      g.lineBetween(p1.x, p1.y, p2.x, p2.y);
      g.fillStyle(COLORS.airflowTint, 0.75);
      g.fillCircle(p2.x, p2.y, 2.5 * scale);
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

  drawIsoBox(g, box, height, colors, scale) {
    const p00 = boardToScreen(box.x, box.y, this.layout);
    const p10 = boardToScreen(box.x + box.w, box.y, this.layout);
    const p11 = boardToScreen(box.x + box.w, box.y + box.h, this.layout);
    const p01 = boardToScreen(box.x, box.y + box.h, this.layout);

    g.fillStyle(0x051820, 0.35);
    g.beginPath();
    g.moveTo(p00.x + 4 * scale, p00.y + 4 * scale);
    g.lineTo(p10.x + 4 * scale, p10.y + 4 * scale);
    g.lineTo(p11.x + 4 * scale, p11.y + 4 * scale);
    g.lineTo(p01.x + 4 * scale, p01.y + 4 * scale);
    g.closePath();
    g.fillPath();

    g.fillStyle(colors.left, 1);
    g.beginPath();
    g.moveTo(p01.x, p01.y - height);
    g.lineTo(p11.x, p11.y - height);
    g.lineTo(p11.x, p11.y);
    g.lineTo(p01.x, p01.y);
    g.closePath();
    g.fillPath();

    g.fillStyle(colors.right, 1);
    g.beginPath();
    g.moveTo(p11.x, p11.y - height);
    g.lineTo(p10.x, p10.y - height);
    g.lineTo(p10.x, p10.y);
    g.lineTo(p11.x, p11.y);
    g.closePath();
    g.fillPath();

    g.fillStyle(colors.top, 1);
    g.beginPath();
    g.moveTo(p00.x, p00.y - height);
    g.lineTo(p10.x, p10.y - height);
    g.lineTo(p11.x, p11.y - height);
    g.lineTo(p01.x, p01.y - height);
    g.closePath();
    g.fillPath();

    g.lineStyle(Math.max(1, 1.5 * scale), COLORS.componentBlack, 0.85);
    g.beginPath();
    g.moveTo(p00.x, p00.y - height);
    g.lineTo(p10.x, p10.y - height);
    g.lineTo(p11.x, p11.y - height);
    g.lineTo(p01.x, p01.y - height);
    g.closePath();
    g.strokePath();
  }

  drawHeatsink(g, hs, scale) {
    this.drawIsoBox(
      g,
      hs,
      22 * scale,
      { top: COLORS.metalLight, left: COLORS.metalMid, right: COLORS.metalDark },
      scale
    );
  }

  drawMechanicalKey(g, key, scale) {
    // Orange switch stem base + light keycap
    this.drawIsoBox(
      g,
      { x: key.x + 0.14, y: key.y + 0.14, w: key.w - 0.28, h: key.h - 0.28 },
      9 * scale,
      { top: COLORS.sparkOrange, left: 0xc2410c, right: 0x9a3412 },
      scale
    );
    this.drawIsoBox(
      g,
      { x: key.x + 0.08, y: key.y + 0.08, w: key.w - 0.16, h: key.h - 0.16 },
      20 * scale,
      { top: COLORS.white, left: COLORS.metalLight, right: COLORS.metalMid },
      scale
    );
    const c = boardToScreen(key.x + 0.5, key.y + 0.5, this.layout);
    g.lineStyle(Math.max(1.5, 2 * scale), COLORS.sparkOrange, 0.9);
    g.strokeCircle(c.x, c.y - 20 * scale, 5 * scale);
  }

  drawFan(g, fan, scale) {
    this.drawIsoBox(
      g,
      fan,
      18 * scale,
      { top: COLORS.componentBlack, left: 0x263238, right: 0x10181b },
      scale
    );
    const c = boardToScreen(fan.x + 0.5, fan.y + 0.5, this.layout);
    const topY = c.y - 18 * scale;
    g.fillStyle(COLORS.metalMid, 0.9);
    g.fillEllipse(c.x, topY, 24 * scale, 12 * scale);
    g.lineStyle(Math.max(1.5, 2 * scale), COLORS.airflowTint, 1);
    g.lineBetween(c.x - 7 * scale, topY, c.x + 7 * scale, topY);
    g.lineBetween(c.x, topY - 4 * scale, c.x, topY + 4 * scale);
  }

  drawCapacitor(g, cap, scale) {
    const p = boardToScreen(cap.cx, cap.cy, this.layout);
    const w = 22 * scale;
    const h = 11 * scale;
    const cylH = 26 * scale;

    g.fillStyle(0x051820, 0.4);
    g.fillEllipse(p.x + 3 * scale, p.y + 3 * scale, w * 1.25, h * 1.25);

    g.fillStyle(COLORS.componentBlack, 1);
    g.fillRect(p.x - w * 0.5, p.y - cylH, w, cylH);
    g.fillEllipse(p.x, p.y, w, h);

    // Polarity / charge stripe
    g.fillStyle(COLORS.sparkOrange, 1);
    g.fillRect(p.x + w * 0.14, p.y - cylH + 3 * scale, 4 * scale, cylH - 4 * scale);

    // Metallic top with cross vent
    g.fillStyle(COLORS.metalLight, 1);
    g.fillEllipse(p.x, p.y - cylH, w, h);
    g.lineStyle(Math.max(1, 1.5 * scale), COLORS.componentBlack, 0.9);
    g.strokeEllipse(p.x, p.y - cylH, w, h);
    g.lineBetween(p.x - 5 * scale, p.y - cylH, p.x + 5 * scale, p.y - cylH);
    g.lineBetween(p.x, p.y - cylH - 3 * scale, p.x, p.y - cylH + 3 * scale);
  }

  drawEntity(g, ent, scale) {
    const p = boardToScreen(ent.x, ent.y, this.layout);
    const r = 13 * scale;
    const isGhost = ent.type === 'intermittent' && !ent.visible;
    const alpha = isGhost ? 0.25 : 1;

    // Ground shadow
    g.fillStyle(0x051820, isGhost ? 0.14 : 0.42);
    g.fillEllipse(p.x, p.y + 3 * scale, r * 2.0, r * 1.1);

    // Body (bug-purple family, differentiated by silhouette)
    g.fillStyle(COLORS.bugPurple, alpha);
    g.lineStyle(Math.max(1.5, 2 * scale), COLORS.componentBlack, alpha);
    g.fillEllipse(p.x, p.y - 8 * scale, r * 1.85, r * 1.55);
    if (ent.type === 'intermittent') {
      // Dashed-look ring cue
      g.lineStyle(Math.max(1.5, 2 * scale), COLORS.white, isGhost ? 0.75 : 0.9);
      g.strokeEllipse(p.x, p.y - 8 * scale, r * 2.15, r * 1.8);
    } else {
      g.strokeEllipse(p.x, p.y - 8 * scale, r * 1.85, r * 1.55);
    }

    // Eyes
    g.fillStyle(COLORS.white, alpha);
    g.fillCircle(p.x - 4 * scale, p.y - 10 * scale, 2.8 * scale);
    g.fillCircle(p.x + 4 * scale, p.y - 10 * scale, 2.8 * scale);
    g.fillStyle(COLORS.componentBlack, alpha);
    g.fillCircle(p.x - 3.5 * scale, p.y - 10 * scale, 1.3 * scale);
    g.fillCircle(p.x + 4.5 * scale, p.y - 10 * scale, 1.3 * scale);

    if (ent.type === 'common') {
      // Distinct antennae
      g.lineStyle(Math.max(1.5, 2 * scale), COLORS.componentBlack, 1);
      g.lineBetween(p.x - 4 * scale, p.y - 17 * scale, p.x - 9 * scale, p.y - 24 * scale);
      g.lineBetween(p.x + 4 * scale, p.y - 17 * scale, p.x + 9 * scale, p.y - 24 * scale);
      g.fillStyle(COLORS.bugPurple, 1);
      g.fillCircle(p.x - 9 * scale, p.y - 24 * scale, 2.5 * scale);
      g.fillCircle(p.x + 9 * scale, p.y - 24 * scale, 2.5 * scale);
    } else if (ent.type === 'stubborn') {
      // Metallic helmet (+ crack/orange dent when damaged)
      g.fillStyle(ent.damaged ? COLORS.metalDark : COLORS.metalLight, 1);
      g.lineStyle(Math.max(1.5, 2 * scale), COLORS.componentBlack, 1);
      g.beginPath();
      g.arc(p.x, p.y - 12 * scale, r * 1.0, Math.PI, 0, false);
      g.closePath();
      g.fillPath();
      g.strokePath();

      if (ent.damaged) {
        g.lineStyle(Math.max(1.5, 2.2 * scale), COLORS.sparkOrange, 1);
        g.lineBetween(p.x - 2 * scale, p.y - 22 * scale, p.x + 3 * scale, p.y - 16 * scale);
        g.lineBetween(p.x + 3 * scale, p.y - 16 * scale, p.x - 1 * scale, p.y - 12 * scale);
      }
    } else if (ent.type === 'feature') {
      // Crisp ID badge (cracha) with gold header
      const bx = p.x + 5 * scale;
      const by = p.y - 12 * scale;
      g.fillStyle(COLORS.white, 1);
      g.lineStyle(Math.max(1.2, 1.8 * scale), COLORS.componentBlack, 1);
      g.fillRoundedRect(bx, by, 13 * scale, 15 * scale, 2 * scale);
      g.strokeRoundedRect(bx, by, 13 * scale, 15 * scale, 2 * scale);
      g.fillStyle(COLORS.traceGoldBright, 1);
      g.fillRect(bx + 1 * scale, by + 1 * scale, 11 * scale, 4 * scale);
      g.fillStyle(COLORS.pcbTop, 1);
      g.fillRect(bx + 2.5 * scale, by + 7 * scale, 8 * scale, 2 * scale);
      g.fillRect(bx + 2.5 * scale, by + 10.5 * scale, 6 * scale, 2 * scale);
    }
  }

  drawDuck(g, bx, by, scale) {
    const p = boardToScreen(bx, by, this.layout);
    const r = 13 * scale;

    g.fillStyle(0x051820, 0.45);
    g.fillEllipse(p.x, p.y + 3 * scale, r * 2.1, r * 1.15);

    g.fillStyle(COLORS.duckYellow, 1);
    g.lineStyle(Math.max(1.5, 2 * scale), COLORS.componentBlack, 1);
    g.fillEllipse(p.x, p.y - 6 * scale, r * 1.9, r * 1.55);
    g.strokeEllipse(p.x, p.y - 6 * scale, r * 1.9, r * 1.55);

    g.fillStyle(COLORS.duckYellow, 1);
    g.fillCircle(p.x + 2 * scale, p.y - 16 * scale, r * 0.92);
    g.strokeCircle(p.x + 2 * scale, p.y - 16 * scale, r * 0.92);

    g.fillStyle(COLORS.helmetGreen, 1);
    g.beginPath();
    g.arc(p.x + 2 * scale, p.y - 18 * scale, r * 0.94, Math.PI, 0, false);
    g.closePath();
    g.fillPath();
    g.strokePath();

    g.fillStyle(COLORS.traceGoldBright, 1);
    g.fillRect(p.x - 1 * scale, p.y - 18 * scale - r * 0.92, 5 * scale, r * 0.78);

    g.fillStyle(COLORS.duckBeak, 1);
    g.fillEllipse(p.x + 11 * scale, p.y - 14 * scale, r * 0.85, r * 0.45);
    g.strokeEllipse(p.x + 11 * scale, p.y - 14 * scale, r * 0.85, r * 0.45);

    g.fillStyle(COLORS.componentBlack, 1);
    g.fillCircle(p.x + 6 * scale, p.y - 16 * scale, 2.2 * scale);
  }
}
