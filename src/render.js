import { PALETTE, RECIPES, RESOURCE_META } from './config.js';
import { LightingLayer } from './lighting.js';
import { canPlaceStructure } from './structures.js';

export class WorldRenderer {
  constructor() {
    this.lighting = new LightingLayer();
    this.groundCache = null;
    this.cachedSeed = null;
  }

  ensureGroundCache(terrain, seed) {
    if (this.groundCache && this.cachedSeed === seed) return;
    this.cachedSeed = seed;
    const canvas = document.createElement('canvas');
    canvas.width = terrain.width;
    canvas.height = terrain.height;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = PALETTE.grassBase;
    ctx.fillRect(0, 0, terrain.width, terrain.height);

    // Painterly organic moss & fenland elevation patches
    for (let i = 0; i < 160; i += 1) {
      const px = ((i * 733 + seed * 19) % terrain.width);
      const py = ((i * 521 + seed * 37) % terrain.height);
      const rx = 55 + (i % 7) * 26;
      const ry = 42 + ((i * 3) % 6) * 20;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(78, 112, 68, 0.28)' : i % 3 === 1 ? 'rgba(34, 56, 40, 0.34)' : 'rgba(92, 108, 66, 0.2)';
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, (i % 9) * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }

    // Warm compacted earth clearings
    for (const c of terrain.clearings) {
      const grad = ctx.createRadialGradient(c.x, c.y, c.r * 0.15, c.x, c.y, c.r);
      grad.addColorStop(0, 'rgba(116, 98, 72, 0.52)');
      grad.addColorStop(0.65, 'rgba(92, 82, 58, 0.28)');
      grad.addColorStop(1, 'rgba(92, 82, 58, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mire ponds with mossy banks, shallow shelf, dark depth & lily pads
    for (const p of terrain.ponds) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);

      ctx.fillStyle = 'rgba(54, 70, 48, 0.72)';
      ctx.beginPath();
      ctx.ellipse(0, 0, p.rx + 14, p.ry + 12, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = PALETTE.mireShallow;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = PALETTE.mireWater;
      ctx.beginPath();
      ctx.ellipse(4, 3, p.rx * 0.78, p.ry * 0.76, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(130, 194, 200, 0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(-8, -6, p.rx * 0.52, p.ry * 0.45, 0, 0.4, 2.3);
      ctx.stroke();

      for (const l of p.lilies) {
        const lx = l.ox * p.rx;
        const ly = l.oy * p.ry;
        ctx.fillStyle = '#3c7a57';
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.arc(lx, ly, l.r, l.notch + 0.25, l.notch + Math.PI * 2 - 0.25);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Ground flora details
    for (const prop of terrain.props) {
      if (prop.kind === 'tuft') {
        ctx.strokeStyle = 'rgba(116, 152, 92, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(prop.x, prop.y);
        ctx.lineTo(prop.x - 3, prop.y - prop.size * 0.85);
        ctx.moveTo(prop.x, prop.y);
        ctx.lineTo(prop.x + 1, prop.y - prop.size);
        ctx.moveTo(prop.x, prop.y);
        ctx.lineTo(prop.x + 4, prop.y - prop.size * 0.75);
        ctx.stroke();
      } else if (prop.kind === 'flower') {
        ctx.fillStyle = prop.color;
        ctx.beginPath();
        ctx.arc(prop.x, prop.y, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff5d1';
        ctx.beginPath();
        ctx.arc(prop.x, prop.y, 0.9, 0, Math.PI * 2);
        ctx.fill();
      } else if (prop.kind === 'pebble') {
        ctx.fillStyle = 'rgba(130, 140, 138, 0.55)';
        ctx.beginPath();
        ctx.ellipse(prop.x, prop.y, prop.size * 0.55, prop.size * 0.36, prop.angle, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(92, 134, 78, 0.36)';
        ctx.beginPath();
        ctx.ellipse(prop.x, prop.y, prop.size * 1.1, prop.size * 0.65, prop.angle, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // World boundary treeline border cue
    ctx.strokeStyle = 'rgba(20, 34, 26, 0.7)';
    ctx.lineWidth = 24;
    ctx.strokeRect(12, 12, terrain.width - 24, terrain.height - 24);

    this.groundCache = canvas;
  }

  renderWorld(ctx, world, camera, viewW, viewH) {
    this.ensureGroundCache(world.terrain, world.seed);

    const shakeX = world.shake > 0.1 ? (Math.random() - 0.5) * world.shake * 2 : 0;
    const shakeY = world.shake > 0.1 ? (Math.random() - 0.5) * world.shake * 2 : 0;
    const camX = camera.x + shakeX;
    const camY = camera.y + shakeY;

    ctx.save();
    ctx.translate(-Math.round(camX), -Math.round(camY));

    // Cached ground slice
    const sx = Math.max(0, Math.floor(camX) - 2);
    const sy = Math.max(0, Math.floor(camY) - 2);
    const sw = Math.min(world.terrain.width - sx, Math.ceil(viewW) + 4);
    const sh = Math.min(world.terrain.height - sy, Math.ceil(viewH) + 4);
    if (sw > 0 && sh > 0) {
      ctx.drawImage(this.groundCache, sx, sy, sw, sh, sx, sy, sw, sh);
    }

    // Subtle ground ripples on ponds
    for (const p of world.terrain.ponds) {
      if (p.x + p.rx < camX - 40 || p.x - p.rx > camX + viewW + 40) continue;
      if (p.y + p.ry < camY - 40 || p.y - p.ry > camY + viewH + 40) continue;
      const rShift = (world.elapsed * 0.45) % 1;
      ctx.strokeStyle = `rgba(165, 224, 224, ${(0.18 * (1 - rShift)).toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(p.x - 10, p.y + 4, 14 + rShift * 26, 8 + rShift * 14, p.rot, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Campfire & Lantern warmth/safe-zone rings on the ground
    for (const s of world.structures) {
      if (s.kind === 'campfire' && s.fuel > 0) {
        const pulse = 1 + Math.sin(s.pulse) * 0.03;
        ctx.strokeStyle = 'rgba(255, 184, 92, 0.25)';
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 7]);
        ctx.beginPath();
        ctx.arc(s.x, s.y, 175 * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (s.kind === 'lantern' && s.fuel > 0) {
        ctx.strokeStyle = 'rgba(255, 212, 118, 0.2)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 7]);
        ctx.beginPath();
        ctx.arc(s.x, s.y, 130, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Thorn snares & build ghost sit flat on ground before depth-sorted actors
    for (const s of world.structures) {
      if (s.kind === 'snare') this.drawSnare(ctx, s);
    }
    this.drawBuildGhost(ctx, world);

    // Collect Y-sorted drawable items in viewport
    const drawList = [];
    const pad = 110;
    for (const node of world.terrain.nodes) {
      if (node.x < camX - pad || node.x > camX + viewW + pad || node.y < camY - pad || node.y > camY + viewH + pad) continue;
      drawList.push({ y: node.y, draw: () => this.drawResourceNode(ctx, node, world) });
    }
    for (const s of world.structures) {
      if (s.kind === 'snare') continue;
      if (s.x < camX - pad || s.x > camX + viewW + pad || s.y < camY - pad || s.y > camY + viewH + pad) continue;
      drawList.push({ y: s.y, draw: () => this.drawStructure(ctx, s, world) });
    }
    for (const d of world.drops) {
      drawList.push({ y: d.y, draw: () => this.drawDrop(ctx, d) });
    }
    for (const t of world.threats) {
      drawList.push({ y: t.y, draw: () => this.drawThreat(ctx, t, world) });
    }
    drawList.push({ y: world.player.y, draw: () => this.drawPlayer(ctx, world) });

    drawList.sort((a, b) => a.y - b.y);
    for (let i = 0; i < drawList.length; i += 1) {
      drawList[i].draw();
    }

    // Spectral bolts & world particles
    this.drawBolts(ctx, world.bolts);
    this.drawParticles(ctx, world.particles, false);

    ctx.restore();

    // Dynamic twilight/night darkness + flickering firelight blooms
    this.lighting.render(ctx, world, { x: camX, y: camY }, viewW, viewH);

    // Post-lighting pass: glowing particles, glowing bolts, creature eyes, floating text
    ctx.save();
    ctx.translate(-Math.round(camX), -Math.round(camY));
    this.drawBolts(ctx, world.bolts);
    this.drawParticles(ctx, world.particles, true);
    this.drawThreatEyesAndTelegraphs(ctx, world);
    this.drawFloatingTexts(ctx, world.floatingTexts);
    ctx.restore();

    this.drawWeatherAtmosphere(ctx, world, viewW, viewH);
  }

  drawShadow(ctx, x, y, rx, ry, weather) {
    const alpha = Math.max(0.14, 0.36 * (1 - weather.darkness * 0.55));
    ctx.fillStyle = `rgba(9, 16, 15, ${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(x + weather.shadowDx * rx * 0.45, y + weather.shadowDy * ry * 0.4 + 4, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawResourceNode(ctx, node, world) {
    const jitter = node.shake > 0 ? Math.sin(node.shake * 38) * 3.5 * node.shake : 0;
    const x = node.x + jitter;
    const y = node.y;

    if (node.depleted) {
      if (node.kind === 'berries') {
        ctx.fillStyle = '#2d4930';
        ctx.beginPath();
        ctx.arc(x, y - 3, 12, 0, Math.PI * 2);
        ctx.fill();
      } else if (node.kind !== 'flint') {
        // Distinct carved timber stump + root flare + wood chips
        ctx.fillStyle = 'rgba(12, 18, 16, 0.35)';
        ctx.beginPath();
        ctx.ellipse(x + 2, y + 3, 15, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#5a3a24';
        ctx.strokeStyle = '#2f1e12';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x - 13, y + 4);
        ctx.lineTo(x - 9, y - 5);
        ctx.lineTo(x + 9, y - 5);
        ctx.lineTo(x + 13, y + 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#cfa06b';
        ctx.beginPath();
        ctx.ellipse(x, y - 5, 9.5, 5.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#825a38';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(x, y - 5, 5.2, 2.8, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#4e585f';
        ctx.beginPath();
        ctx.ellipse(x, y + 2, 11, 6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    const sway = Math.sin(world.elapsed * 1.45 + node.swayPhase) * (2.2 + world.weather.rainIntensity * 2.4);
    const sc = node.scale;

    if (node.kind === 'spruce' || node.kind === 'resin_pine') {
      this.drawShadow(ctx, x, y + 4, 24 * sc, 13 * sc, world.weather);
      ctx.fillStyle = node.kind === 'resin_pine' ? '#6b4324' : '#583b27';
      ctx.fillRect(x - 5 * sc, y - 16 * sc, 10 * sc, 18 * sc);

      const tiers = [
        { dy: -16, w: 28, h: 24, c: node.kind === 'resin_pine' ? '#234a39' : '#1e4234' },
        { dy: -31, w: 23, h: 22, c: node.kind === 'resin_pine' ? '#2e6146' : '#285641' },
        { dy: -44, w: 16, h: 19, c: node.kind === 'resin_pine' ? '#3d7754' : '#356b4f' },
      ];
      for (const tier of tiers) {
        const tx = x + sway * (Math.abs(tier.dy) / 40);
        const ty = y + tier.dy * sc;
        ctx.fillStyle = tier.c;
        ctx.beginPath();
        ctx.moveTo(tx, ty - tier.h * sc);
        ctx.lineTo(tx + tier.w * sc, ty + 4 * sc);
        ctx.quadraticCurveTo(tx, ty + 10 * sc, tx - tier.w * sc, ty + 4 * sc);
        ctx.closePath();
        ctx.fill();

        // Sunlit edge highlight
        ctx.fillStyle = 'rgba(182, 224, 165, 0.14)';
        ctx.beginPath();
        ctx.moveTo(tx, ty - tier.h * sc);
        ctx.lineTo(tx + tier.w * 0.45 * sc, ty + 4 * sc);
        ctx.lineTo(tx - 2, ty + 4 * sc);
        ctx.closePath();
        ctx.fill();
      }

      if (node.kind === 'resin_pine') {
        // Amber glowing resin sap droplets on trunk
        ctx.fillStyle = '#f5a623';
        ctx.beginPath();
        ctx.ellipse(x + 4 * sc, y - 8 * sc, 3.6, 5.2, 0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffe588';
        ctx.beginPath();
        ctx.arc(x + 3 * sc, y - 9.5 * sc, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (node.kind === 'birch') {
      this.drawShadow(ctx, x, y + 3, 21 * sc, 11 * sc, world.weather);
      ctx.fillStyle = '#ddd7c5';
      ctx.fillRect(x - 4 * sc, y - 22 * sc, 8 * sc, 24 * sc);
      ctx.fillStyle = '#383834';
      ctx.fillRect(x - 3 * sc, y - 16 * sc, 4 * sc, 2);
      ctx.fillRect(x, y - 9 * sc, 4 * sc, 2);

      const cx = x + sway;
      ctx.fillStyle = '#5c8747';
      ctx.beginPath();
      ctx.arc(cx - 10 * sc, y - 28 * sc, 14 * sc, 0, Math.PI * 2);
      ctx.arc(cx + 10 * sc, y - 27 * sc, 13 * sc, 0, Math.PI * 2);
      ctx.arc(cx, y - 38 * sc, 16 * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#89ad54';
      ctx.beginPath();
      ctx.arc(cx - 4 * sc, y - 39 * sc, 9 * sc, 0, Math.PI * 2);
      ctx.fill();
    } else if (node.kind === 'flint') {
      this.drawShadow(ctx, x, y + 4, 22 * sc, 12 * sc, world.weather);
      ctx.fillStyle = '#5e6b74';
      ctx.beginPath();
      ctx.moveTo(x - 20 * sc, y + 4);
      ctx.lineTo(x - 14 * sc, y - 15 * sc);
      ctx.lineTo(x + 3 * sc, y - 20 * sc);
      ctx.lineTo(x + 20 * sc, y - 8 * sc);
      ctx.lineTo(x + 17 * sc, y + 6);
      ctx.closePath();
      ctx.fill();

      // Faceted highlights & flint glint
      ctx.fillStyle = '#8c9ca8';
      ctx.beginPath();
      ctx.moveTo(x - 14 * sc, y - 15 * sc);
      ctx.lineTo(x + 3 * sc, y - 20 * sc);
      ctx.lineTo(x + 6 * sc, y - 5 * sc);
      ctx.lineTo(x - 9 * sc, y - 3 * sc);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#d3e1eb';
      ctx.beginPath();
      ctx.moveTo(x - 3 * sc, y - 16 * sc);
      ctx.lineTo(x + 2 * sc, y - 18 * sc);
      ctx.lineTo(x + 1 * sc, y - 9 * sc);
      ctx.closePath();
      ctx.fill();
    } else if (node.kind === 'berries') {
      this.drawShadow(ctx, x, y + 3, 17 * sc, 9 * sc, world.weather);
      ctx.fillStyle = '#2b5936';
      ctx.beginPath();
      ctx.arc(x - 7 * sc, y - 4, 10 * sc, 0, Math.PI * 2);
      ctx.arc(x + 7 * sc, y - 4, 10 * sc, 0, Math.PI * 2);
      ctx.arc(x, y - 11 * sc, 11 * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3f7848';
      ctx.beginPath();
      ctx.arc(x - 2, y - 12 * sc, 7 * sc, 0, Math.PI * 2);
      ctx.fill();

      const berrySpots = [
        [-6, -9],
        [4, -13],
        [8, -5],
        [-2, -4],
        [1, -9],
      ];
      for (const [bx, by] of berrySpots) {
        ctx.fillStyle = '#d93860';
        ctx.beginPath();
        ctx.arc(x + bx * sc, y + by * sc, 3.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff9bb3';
        ctx.beginPath();
        ctx.arc(x + bx * sc - 0.8, y + by * sc - 0.9, 1.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (node.hp < node.maxHp) {
      this.drawMiniBar(ctx, x, y - 46 * sc, 30, node.hp / node.maxHp, '#e5c16c');
    }
  }

  drawSnare(ctx, s) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.fillStyle = 'rgba(18, 16, 14, 0.65)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 22, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = s.armed ? '#b98650' : '#736252';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 12, 0, 0, Math.PI * 2);
    ctx.stroke();

    const spikeCount = 8;
    for (let i = 0; i < spikeCount; i += 1) {
      const a = (Math.PI * 2 * i) / spikeCount;
      const sx = Math.cos(a) * 12;
      const sy = Math.sin(a) * 8;
      ctx.fillStyle = s.armed ? '#eef4f7' : '#a2aeb5';
      ctx.strokeStyle = '#252b30';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx - 3.4, sy + 2.5);
      ctx.lineTo(sx, sy - (s.armed ? 10.5 : 5));
      ctx.lineTo(sx + 3.4, sy + 2.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  drawStructure(ctx, s, world) {
    const x = s.x;
    const y = s.y;
    const flash = s.hitFlash > 0.2;

    if (s.kind === 'campfire') {
      this.drawShadow(ctx, x, y + 3, 24, 14, world.weather);
      // Stone hearth ring
      for (let i = 0; i < 8; i += 1) {
        const a = (Math.PI * 2 * i) / 8;
        ctx.fillStyle = i % 2 === 0 ? '#76828a' : '#5b666e';
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(a) * 16, y + Math.sin(a) * 11, 6.5, 4.8, a, 0, Math.PI * 2);
        ctx.fill();
      }
      // Crossed charred logs
      ctx.strokeStyle = '#4e311d';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 11, y - 4);
      ctx.lineTo(x + 11, y + 5);
      ctx.moveTo(x + 11, y - 4);
      ctx.lineTo(x - 11, y + 5);
      ctx.stroke();

      if (s.fuel > 0) {
        const f = 0.65 + 0.35 * (s.fuel / s.maxFuel);
        const sway = Math.sin(world.elapsed * 16 + s.id) * 3;
        ctx.fillStyle = '#ff6a26';
        ctx.beginPath();
        ctx.moveTo(x - 11 * f, y + 2);
        ctx.quadraticCurveTo(x - 8 * f, y - 16 * f, x + sway, y - 28 * f);
        ctx.quadraticCurveTo(x + 10 * f, y - 15 * f, x + 11 * f, y + 2);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffbf3b';
        ctx.beginPath();
        ctx.moveTo(x - 6.5 * f, y + 1);
        ctx.quadraticCurveTo(x - 4 * f, y - 11 * f, x + sway * 0.6, y - 19 * f);
        ctx.quadraticCurveTo(x + 6 * f, y - 10 * f, x + 6.5 * f, y + 1);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fff3b8';
        ctx.beginPath();
        ctx.arc(x, y - 4 * f, 4 * f, 0, Math.PI * 2);
        ctx.fill();
      }
      this.drawMiniBar(ctx, x, y + 18, 32, s.fuel / s.maxFuel, '#ffad42');
    } else if (s.kind === 'barricade') {
      this.drawShadow(ctx, x, y + 5, 27, 13, world.weather);
      ctx.fillStyle = flash ? '#f0d8be' : '#7b5333';
      ctx.strokeStyle = '#3d2717';
      ctx.lineWidth = 2;
      for (const offset of [-15, 0, 15]) {
        ctx.beginPath();
        ctx.moveTo(x + offset - 5, y + 7);
        ctx.lineTo(x + offset - 5, y - 17);
        ctx.lineTo(x + offset, y - 24);
        ctx.lineTo(x + offset + 5, y - 17);
        ctx.lineTo(x + offset + 5, y + 7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      // Horizontal lash beam & rope bindings
      ctx.fillStyle = '#9c6e44';
      ctx.fillRect(x - 23, y - 12, 46, 7);
      ctx.strokeRect(x - 23, y - 12, 46, 7);
      ctx.fillStyle = '#d4bd8c';
      ctx.fillRect(x - 16, y - 13, 3, 9);
      ctx.fillRect(x + 13, y - 13, 3, 9);
    } else if (s.kind === 'lantern') {
      this.drawShadow(ctx, x, y + 3, 14, 8, world.weather);
      ctx.fillStyle = '#5c3f28';
      ctx.fillRect(x - 3.5, y - 38, 7, 40);
      ctx.fillRect(x - 3, y - 38, 17, 4.5);
      // Hanging brass lantern
      const lx = x + 11;
      const ly = y - 26;
      ctx.strokeStyle = '#c89b52';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(lx, y - 34);
      ctx.lineTo(lx, ly - 5);
      ctx.stroke();

      ctx.fillStyle = s.fuel > 0 ? '#ffd76b' : '#4a5256';
      ctx.fillRect(lx - 5, ly - 4, 10, 12);
      ctx.strokeStyle = '#3c3022';
      ctx.strokeRect(lx - 5, ly - 4, 10, 12);
      ctx.fillStyle = '#3d2f24';
      ctx.beginPath();
      ctx.moveTo(lx - 7, ly - 4);
      ctx.lineTo(lx, ly - 10);
      ctx.lineTo(lx + 7, ly - 4);
      ctx.closePath();
      ctx.fill();
    } else if (s.kind === 'shelter') {
      this.drawShadow(ctx, x, y + 10, 48, 22, world.weather);
      // Timber walls
      ctx.fillStyle = flash ? '#f5dfc4' : '#69472c';
      ctx.fillRect(x - 34, y - 18, 68, 28);
      ctx.strokeStyle = '#362314';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 34, y - 18, 68, 28);
      // Warm doorway glow
      ctx.fillStyle = '#241812';
      ctx.fillRect(x - 10, y - 10, 20, 20);
      ctx.fillStyle = 'rgba(255, 190, 86, 0.72)';
      ctx.fillRect(x - 7, y - 7, 14, 15);
      // A-frame thatched & bark shingled roof
      ctx.fillStyle = '#8b643b';
      ctx.beginPath();
      ctx.moveTo(x - 42, y - 14);
      ctx.lineTo(x, y - 50);
      ctx.lineTo(x + 42, y - 14);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#3d2817';
      ctx.stroke();

      ctx.strokeStyle = '#b9935a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 28, y - 26);
      ctx.lineTo(x + 28, y - 26);
      ctx.moveTo(x - 18, y - 35);
      ctx.lineTo(x + 18, y - 35);
      ctx.stroke();
    }

    if (s.hp < s.maxHp) {
      this.drawMiniBar(ctx, x, y - (s.kind === 'shelter' ? 56 : 36), 34, s.hp / s.maxHp, '#8fe08b');
    }
  }

  drawDrop(ctx, drop) {
    const bob = Math.sin(drop.bob) * 3;
    const x = drop.x;
    const y = drop.y - 3 + bob;
    ctx.fillStyle = 'rgba(10, 14, 16, 0.42)';
    ctx.beginPath();
    ctx.ellipse(drop.x, drop.y + 6, 8, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    if (drop.resource === 'timber') {
      ctx.fillStyle = '#a86e3b';
      ctx.strokeStyle = '#3a2210';
      ctx.lineWidth = 1.4;
      ctx.fillRect(x - 7, y - 4, 14, 6);
      ctx.strokeRect(x - 7, y - 4, 14, 6);
      ctx.fillStyle = '#e5b87e';
      ctx.beginPath();
      ctx.arc(x + 7, y - 1, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (drop.resource === 'flint') {
      ctx.fillStyle = '#9aaab6';
      ctx.strokeStyle = '#253138';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y - 8);
      ctx.lineTo(x + 7, y - 1);
      ctx.lineTo(x + 4, y + 6);
      ctx.lineTo(x - 6, y + 4);
      ctx.lineTo(x - 7, y - 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e0eef7';
      ctx.beginPath();
      ctx.moveTo(x, y - 7);
      ctx.lineTo(x + 3, y - 1);
      ctx.lineTo(x - 2, y - 1);
      ctx.closePath();
      ctx.fill();
    } else if (drop.resource === 'berries') {
      ctx.fillStyle = '#4e914e';
      ctx.beginPath();
      ctx.ellipse(x, y - 6, 5, 2.5, -0.4, 0, Math.PI * 2);
      ctx.fill();
      for (const [bx, by] of [[-3.5, 0], [3.5, 0], [0, -3.5]]) {
        ctx.fillStyle = '#de4368';
        ctx.strokeStyle = '#4a1221';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x + bx, y + by, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (drop.resource === 'resin') {
      ctx.fillStyle = '#f2a124';
      ctx.strokeStyle = '#fff0a6';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y - 8);
      ctx.quadraticCurveTo(x + 7, y + 1, x, y + 7);
      ctx.quadraticCurveTo(x - 7, y + 1, x, y - 8);
      ctx.fill();
      ctx.stroke();
    } else {
      const meta = RESOURCE_META[drop.resource] ?? { color: '#d8c29d', accent: '#ffffff' };
      ctx.fillStyle = meta.color;
      ctx.strokeStyle = meta.accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, 6.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  drawPlayer(ctx, world) {
    const p = world.player;
    this.drawShadow(ctx, p.x, p.y + 5, 16, 9, world.weather);

    // Trailing ochre scarf
    ctx.strokeStyle = '#d98c3f';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < p.scarfPoints.length; i += 1) {
      const pt = p.scarfPoints[i];
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();

    const bob = Math.abs(Math.sin(p.walkCycle)) * 2.5;
    // Boots
    ctx.fillStyle = '#2d211b';
    ctx.beginPath();
    ctx.ellipse(p.x - 5, p.y + 5, 4, 2.8, 0, 0, Math.PI * 2);
    ctx.ellipse(p.x + 5, p.y + 5, 4, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Backpack
    const bx = p.x - Math.cos(p.facing) * 8;
    const by = p.y - Math.sin(p.facing) * 8 - 8 - bob;
    ctx.fillStyle = '#7c5330';
    ctx.beginPath();
    ctx.arc(bx, by, 7, 0, Math.PI * 2);
    ctx.fill();

    // Moss-teal hooded cloak body
    ctx.fillStyle = p.hurtFlash > 0.25 ? '#f2726b' : '#2f6563';
    ctx.strokeStyle = '#e5d8bc';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(p.x - 12, p.y + 3 - bob);
    ctx.quadraticCurveTo(p.x - 13, p.y - 12 - bob, p.x, p.y - 18 - bob);
    ctx.quadraticCurveTo(p.x + 13, p.y - 12 - bob, p.x + 12, p.y + 3 - bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hood & face
    ctx.fillStyle = '#224a4a';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 14 - bob, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2d3b1';
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(p.facing) * 3.5, p.y - 14 - bob + Math.sin(p.facing) * 2.5, 4.4, 0, Math.PI * 2);
    ctx.fill();

    // Held tool (Torch, Flint Spear, or Flint Axe)
    const swingOffset = p.swingTimer > 0 ? Math.sin((p.swingTimer / p.swingDuration) * Math.PI) * 1.15 - 0.55 : 0;
    const handAngle = p.facing + swingOffset;
    const hx = p.x + Math.cos(handAngle) * 14;
    const hy = p.y - 8 - bob + Math.sin(handAngle) * 14;

    if (p.holdingTorch && p.torchFuel > 0) {
      ctx.strokeStyle = '#6e472b';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(handAngle) * 7, p.y - 6 - bob + Math.sin(handAngle) * 7);
      ctx.lineTo(hx + Math.cos(handAngle) * 10, hy + Math.sin(handAngle) * 10);
      ctx.stroke();
      ctx.fillStyle = '#ff9d2e';
      ctx.beginPath();
      ctx.arc(hx + Math.cos(handAngle) * 11, hy + Math.sin(handAngle) * 11 - 2, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff2a6';
      ctx.beginPath();
      ctx.arc(hx + Math.cos(handAngle) * 11, hy + Math.sin(handAngle) * 11 - 3, 2.7, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.hasSpear) {
      const tipX = p.x + Math.cos(handAngle) * 34;
      const tipY = p.y - 8 - bob + Math.sin(handAngle) * 34;
      ctx.strokeStyle = '#996a3f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x - Math.cos(handAngle) * 6, p.y - 8 - bob - Math.sin(handAngle) * 6);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      ctx.fillStyle = '#d7e3eb';
      ctx.beginPath();
      ctx.moveTo(tipX + Math.cos(handAngle) * 9, tipY + Math.sin(handAngle) * 9);
      ctx.lineTo(tipX + Math.cos(handAngle + 2.5) * 6, tipY + Math.sin(handAngle + 2.5) * 6);
      ctx.lineTo(tipX + Math.cos(handAngle - 2.5) * 6, tipY + Math.sin(handAngle - 2.5) * 6);
      ctx.closePath();
      ctx.fill();
    } else {
      const tipX = p.x + Math.cos(handAngle) * 24;
      const tipY = p.y - 8 - bob + Math.sin(handAngle) * 24;
      ctx.strokeStyle = '#8b5e36';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(handAngle) * 5, p.y - 8 - bob + Math.sin(handAngle) * 5);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      ctx.fillStyle = '#c4d2dc';
      ctx.beginPath();
      ctx.arc(tipX, tipY, 5.5, handAngle - 0.7, handAngle + 1.2);
      ctx.fill();
    }

    // Crisp weapon slash arc VFX
    if (p.swingTimer > 0) {
      const progress = 1 - p.swingTimer / p.swingDuration;
      const arcRadius = p.hasSpear ? 56 : 40;
      ctx.strokeStyle = p.hasSpear
        ? `rgba(245, 224, 152, ${(0.85 * (1 - progress)).toFixed(2)})`
        : `rgba(225, 236, 240, ${(0.75 * (1 - progress)).toFixed(2)})`;
      ctx.lineWidth = p.hasSpear ? 5 : 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 8, arcRadius, p.swingAngle - 0.85, p.swingAngle + 0.85);
      ctx.stroke();
    }
  }

  drawThreat(ctx, t, world) {
    const bob = Math.sin(t.walkPhase) * 2.5;
    this.drawShadow(ctx, t.x, t.y + 6, t.radius * 1.05, t.radius * 0.56, world.weather);

    if (t.kind === 'stalker') {
      // Bramble Stalker: dark thorny hunched figure + antler crown + bone mask + crisp rim
      ctx.fillStyle = t.hitFlash > 0.2 ? '#ffaa96' : '#2c202a';
      ctx.strokeStyle = '#946d7a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(t.x - 18, t.y + 5 - bob);
      ctx.quadraticCurveTo(t.x - 21, t.y - 17 - bob, t.x, t.y - 26 - bob);
      ctx.quadraticCurveTo(t.x + 21, t.y - 17 - bob, t.x + 18, t.y + 5 - bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Jagged antlers
      ctx.strokeStyle = '#bfb09c';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(t.x - 6, t.y - 24 - bob);
      ctx.lineTo(t.x - 19, t.y - 37 - bob);
      ctx.moveTo(t.x - 13, t.y - 30 - bob);
      ctx.lineTo(t.x - 10, t.y - 40 - bob);
      ctx.moveTo(t.x + 6, t.y - 24 - bob);
      ctx.lineTo(t.x + 19, t.y - 37 - bob);
      ctx.moveTo(t.x + 13, t.y - 30 - bob);
      ctx.lineTo(t.x + 10, t.y - 40 - bob);
      ctx.stroke();

      // Pale bone mask
      ctx.fillStyle = '#efe7d4';
      ctx.strokeStyle = '#3a2b2e';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(t.x + Math.cos(t.facing) * 4, t.y - 17 - bob, 8.2, 9.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (t.kind === 'wisp') {
      // Mire Wisp: floating spectral teal-violet orb with wispy tail and orbiting motes
      const floatY = t.y - 14 + Math.sin(world.elapsed * 3.8 + t.id) * 5;
      ctx.fillStyle = 'rgba(54, 212, 204, 0.32)';
      ctx.beginPath();
      ctx.moveTo(t.x - 11, floatY);
      ctx.quadraticCurveTo(t.x, floatY + 24, t.x + 11, floatY);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = t.hitFlash > 0.2 ? '#ffffff' : 'rgba(66, 224, 214, 0.85)';
      ctx.strokeStyle = '#affff8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(t.x, floatY, 13.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dcfffc';
      ctx.beginPath();
      ctx.arc(t.x, floatY, 6.4, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 3; i += 1) {
        const oa = world.elapsed * 3.1 + (Math.PI * 2 * i) / 3 + t.id;
        ctx.fillStyle = i % 2 === 0 ? '#79fff4' : '#c29eff';
        ctx.beginPath();
        ctx.arc(t.x + Math.cos(oa) * 20, floatY + Math.sin(oa) * 11, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Tusker Boar: broad stocky rust-brown silhouette, legs, ears, angry eyes & ivory tusks
      const dirX = Math.cos(t.facing);
      const dirY = Math.sin(t.facing);
      // Short legs
      ctx.fillStyle = '#361e12';
      ctx.fillRect(t.x - 13, t.y - 2 - bob * 0.4, 5, 7);
      ctx.fillRect(t.x + 8, t.y - 2 - bob * 0.4, 5, 7);

      ctx.fillStyle = t.hitFlash > 0.2 ? '#ffd2b3' : '#7a4930';
      ctx.strokeStyle = '#24130b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(t.x, t.y - 9 - bob * 0.6, 20, 13.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Bristle mane & ears
      ctx.fillStyle = '#472a1c';
      ctx.beginPath();
      ctx.ellipse(t.x - dirX * 3, t.y - 15 - bob * 0.6, 11.5, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#633824';
      ctx.beginPath();
      ctx.arc(t.x + dirX * 7 - dirY * 8, t.y - 17 + dirY * 4, 4.2, 0, Math.PI * 2);
      ctx.arc(t.x + dirX * 7 + dirY * 8, t.y - 17 + dirY * 4, 4.2, 0, Math.PI * 2);
      ctx.fill();

      // Snout, tusks & bright amber eye
      const sx = t.x + dirX * 16;
      const sy = t.y - 8 + dirY * 8 - bob * 0.6;
      ctx.fillStyle = '#a36b4e';
      ctx.strokeStyle = '#2a160d';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(sx, sy, 6.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffcb47';
      ctx.beginPath();
      ctx.arc(t.x + dirX * 10 - dirY * 4, t.y - 12 + dirY * 5, 2.2, 0, Math.PI * 2);
      ctx.arc(t.x + dirX * 10 + dirY * 4, t.y - 12 + dirY * 5, 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#faf3e0';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(sx - dirY * 4, sy + dirX * 4);
      ctx.lineTo(sx + dirX * 9 - dirY * 8, sy + dirY * 7 + dirX * 8 - 5);
      ctx.moveTo(sx + dirY * 4, sy - dirX * 4);
      ctx.lineTo(sx + dirX * 9 + dirY * 8, sy + dirY * 7 - dirX * 8 - 5);
      ctx.stroke();
    }

    if (t.hp < t.maxHp || t.provoked) {
      this.drawMiniBar(ctx, t.x, t.y - 52, 36, t.hp / t.maxHp, '#ff4d4d');
    }
  }

  drawThreatEyesAndTelegraphs(ctx, world) {
    for (const t of world.threats) {
      const bob = Math.sin(t.walkPhase) * 2.5;
      const fx = Math.cos(t.facing) * 4;

      if (t.state === 'windup') {
        const progress = 1 - t.stateTimer / t.windupDuration;
        ctx.strokeStyle = `rgba(255, 92, 66, ${(0.55 + progress * 0.45).toFixed(2)})`;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(t.x, t.y - 6, t.radius + 10 + (1 - progress) * 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (t.kind === 'stalker') {
        ctx.fillStyle = '#ff4b33';
        ctx.beginPath();
        ctx.arc(t.x + fx - 3, t.y - 17 - bob, 2.3, 0, Math.PI * 2);
        ctx.arc(t.x + fx + 3, t.y - 17 - bob, 2.3, 0, Math.PI * 2);
        ctx.fill();
      } else if (t.kind === 'wisp') {
        const floatY = t.y - 14 + Math.sin(world.elapsed * 3.8 + t.id) * 5;
        ctx.fillStyle = '#e8ffff';
        ctx.beginPath();
        ctx.arc(t.x - 3, floatY - 1, 1.9, 0, Math.PI * 2);
        ctx.arc(t.x + 3, floatY - 1, 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawBuildGhost(ctx, world) {
    const mode = world.player.buildMode;
    if (!mode) return;
    const recipe = RECIPES[mode];
    if (!recipe) return;

    let gx = world.pointerWorld.x;
    let gy = world.pointerWorld.y;
    const dist = Math.hypot(gx - world.player.x, gy - world.player.y);
    if (dist > 118) {
      const ratio = 118 / dist;
      gx = world.player.x + (gx - world.player.x) * ratio;
      gy = world.player.y + (gy - world.player.y) * ratio;
    }

    const valid = canPlaceStructure(world, mode, gx, gy);
    ctx.save();
    ctx.strokeStyle = valid ? 'rgba(130, 238, 152, 0.85)' : 'rgba(245, 98, 90, 0.85)';
    ctx.fillStyle = valid ? 'rgba(130, 238, 152, 0.22)' : 'rgba(245, 98, 90, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(gx, gy, recipe.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (recipe.lightRadius > 0) {
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = 'rgba(255, 200, 102, 0.45)';
      ctx.beginPath();
      ctx.arc(gx, gy, recipe.lightRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  drawBolts(ctx, bolts) {
    for (const b of bolts) {
      const speed = Math.hypot(b.vx, b.vy) || 1;
      const tx = b.x - (b.vx / speed) * 26;
      const ty = b.y - (b.vy / speed) * 26;
      ctx.strokeStyle = 'rgba(110, 255, 245, 0.55)';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      ctx.fillStyle = 'rgba(92, 248, 240, 0.45)';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ecffff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 5.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawParticles(ctx, particles, glowingOnly) {
    for (const p of particles) {
      if (Boolean(p.glow) !== glowingOnly) continue;
      const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawFloatingTexts(ctx, texts) {
    ctx.save();
    ctx.font = 'bold 14.5px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    for (const ft of texts) {
      const alpha = Math.max(0, Math.min(1, ft.life / ft.maxLife));
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(10, 14, 18, 0.92)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }

  drawWeatherAtmosphere(ctx, world, viewW, viewH) {
    const w = world.weather;
    // Soft seamless drifting fen mist puffs (zero hard rectangle clipping)
    if (w.fogIntensity > 0.14) {
      ctx.save();
      for (let i = 0; i < 4; i += 1) {
        const y = ((i * 210 + 130) % viewH);
        const shift = ((world.elapsed * (16 + i * 5) + i * 310) % (viewW + 520)) - 260;
        const grad = ctx.createRadialGradient(shift, y, 20, shift, y, 240);
        grad.addColorStop(0, `rgba(176, 206, 204, ${(w.fogIntensity * 0.16).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(176, 206, 204, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(shift, y, 240, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Diagonal rain streaks during drizzle
    if (w.rainIntensity > 0.08) {
      ctx.save();
      ctx.strokeStyle = `rgba(182, 214, 232, ${(0.38 * w.rainIntensity).toFixed(2)})`;
      ctx.lineWidth = 1.4;
      const count = Math.floor(85 * w.rainIntensity);
      for (let i = 0; i < count; i += 1) {
        const rx = ((i * 157 + world.elapsed * 320) % (viewW + 80)) - 40;
        const ry = ((i * 97 + world.elapsed * 580) % (viewH + 60)) - 30;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 8, ry + 18);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Fireflies at dusk & night
    if (w.phase.id === 'dusk' || w.phase.id === 'night') {
      ctx.save();
      for (let i = 0; i < 16; i += 1) {
        const fx = ((i * 211 + Math.sin(world.elapsed * 0.6 + i) * 70) % viewW + viewW) % viewW;
        const fy = ((i * 139 + Math.cos(world.elapsed * 0.8 + i * 1.4) * 55) % viewH + viewH) % viewH;
        const glow = 0.35 + 0.65 * Math.abs(Math.sin(world.elapsed * 2.2 + i * 1.7));
        ctx.fillStyle = `rgba(220, 242, 130, ${(glow * 0.72).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  drawMiniBar(ctx, x, y, width, ratio, fill) {
    const clamped = Math.max(0, Math.min(1, ratio));
    ctx.fillStyle = 'rgba(10, 14, 18, 0.86)';
    ctx.fillRect(x - width / 2, y, width, 6);
    ctx.strokeStyle = 'rgba(240, 224, 190, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - width / 2, y, width, 6);
    ctx.fillStyle = fill;
    ctx.fillRect(x - width / 2 + 1, y + 1, (width - 2) * clamped, 4);
  }
}
