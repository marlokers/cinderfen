import { PALETTE, PLAYER_CONFIG, RECIPES, RESOURCE_META } from './config.js';
import { hasResources } from './survival.js';

export class FenHud {
  constructor() {
    this.hitRegions = [];
  }

  render(ctx, world, camera, viewW, viewH) {
    this.hitRegions = [];

    this.drawThreatEdgeIndicators(ctx, world, camera, viewW, viewH);
    this.drawVitalsPlaque(ctx, world);
    this.drawSkyDial(ctx, world, viewW);
    this.drawCompassMinimap(ctx, world, viewW);
    this.drawBottomDock(ctx, world, viewW, viewH);

    if (world.craftDrawerOpen) {
      this.drawCraftDrawer(ctx, world, viewW, viewH);
    }

    if (world.banner && world.banner.timer > 0) {
      this.drawBanner(ctx, world.banner, viewW);
    }

    if (world.screen === 'title') {
      this.drawTitleOverlay(ctx, world, viewW, viewH);
    } else if (world.screen === 'gameover') {
      this.drawGameOverOverlay(ctx, world, viewW, viewH);
    }
  }

  handleClick(x, y) {
    for (let i = this.hitRegions.length - 1; i >= 0; i -= 1) {
      const r = this.hitRegions[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        return r.action;
      }
    }
    return null;
  }

  drawPlaque(ctx, x, y, w, h, radius = 8) {
    ctx.save();
    ctx.fillStyle = PALETTE.hudBg;
    this.roundRectPath(ctx, x, y, w, h, radius);
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Inner filigree highlight line
    ctx.strokeStyle = PALETTE.hudBorderDim;
    ctx.lineWidth = 1;
    this.roundRectPath(ctx, x + 3, y + 3, w - 6, h - 6, Math.max(3, radius - 2));
    ctx.stroke();
    ctx.restore();
  }

  drawVitalsPlaque(ctx, world) {
    const p = world.player;
    const x = 16;
    const y = 14;
    const w = 238;
    const h = 112;
    this.drawPlaque(ctx, x, y, w, h, 9);

    const bars = [
      { label: 'HEALTH', value: p.health, max: PLAYER_CONFIG.maxHealth, color: PALETTE.health, icon: 'heart' },
      { label: 'HUNGER', value: p.hunger, max: PLAYER_CONFIG.maxHunger, color: PALETTE.hunger, icon: 'berry' },
      {
        label: 'WARMTH',
        value: p.warmth,
        max: PLAYER_CONFIG.maxWarmth,
        color: p.nearFire || p.warmth > 55 ? PALETTE.warmthHot : PALETTE.warmth,
        icon: 'flame',
      },
    ];

    for (let i = 0; i < bars.length; i += 1) {
      const b = bars[i];
      const by = y + 15 + i * 26;
      this.drawMiniIcon(ctx, b.icon, x + 20, by + 7, b.color);

      ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
      ctx.fillStyle = PALETTE.hudText;
      ctx.textAlign = 'left';
      ctx.fillText(b.label, x + 33, by + 11);

      const barX = x + 95;
      const barW = 94;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      this.roundRectPath(ctx, barX, by + 2, barW, 11, 4);
      ctx.fill();

      const ratio = Math.max(0, Math.min(1, b.value / b.max));
      ctx.fillStyle = b.color;
      this.roundRectPath(ctx, barX, by + 2, Math.max(4, barW * ratio), 11, 4);
      ctx.fill();

      ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
      ctx.fillStyle = PALETTE.hudText;
      ctx.textAlign = 'right';
      ctx.fillText(`${Math.ceil(b.value)}`, x + w - 14, by + 11);
    }

    // Status pills along bottom of plaque
    const statusText = p.nearShelter
      ? 'SHELTERED · HEALING'
      : p.nearFire
        ? 'BY FIRELIGHT · [R] ROAST'
        : p.warmth < 32
          ? 'CHILLED — KINDLE FIRE!'
          : p.hasSpear
            ? 'FLINT SPEAR EQUIPPED'
            : 'ROAMING THE FEN';
    ctx.font = 'bold 10.5px "Trebuchet MS", sans-serif';
    ctx.fillStyle = p.warmth < 32 ? '#7ad7ff' : p.nearFire || p.nearShelter ? '#ffd074' : PALETTE.hudMuted;
    ctx.textAlign = 'left';
    ctx.fillText(statusText, x + 15, y + h - 10);
  }

  drawSkyDial(ctx, world, viewW) {
    const w = 236;
    const h = 64;
    const x = Math.round(viewW / 2 - w / 2);
    const y = 14;
    this.drawPlaque(ctx, x, y, w, h, 10);

    // Mini sun/moon cycle arc
    const cx = x + 38;
    const cy = y + 40;
    const r = 19;
    ctx.save();
    ctx.strokeStyle = 'rgba(222, 190, 122, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI, Math.PI * 2);
    ctx.stroke();

    const angle = Math.PI + world.weather.timeOfDay * Math.PI;
    const ox = cx + Math.cos(angle) * r;
    const oy = cy + Math.sin(angle) * r;
    const isNight = world.weather.phase.id === 'night';
    ctx.fillStyle = isNight ? '#b5d6ff' : world.weather.phase.id === 'dusk' ? '#ff8b4d' : '#ffd866';
    ctx.beginPath();
    ctx.arc(ox, oy, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.textAlign = 'left';
    ctx.font = 'bold 15px Georgia, serif';
    ctx.fillStyle = PALETTE.hudText;
    ctx.fillText(`DAY ${world.weather.day} · ${world.weather.phase.label}`, x + 70, y + 29);

    ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText(`${world.weather.modeLabel}   ·   SCORE ${world.score}`, x + 70, y + 48);
  }

  drawCompassMinimap(ctx, world, viewW) {
    const radius = 50;
    const cx = viewW - radius - 20;
    const cy = radius + 16;

    ctx.save();
    ctx.fillStyle = PALETTE.hudBg;
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#1b2b25';
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

    const scale = radius / 580;
    const px = world.player.x;
    const py = world.player.y;

    for (const pond of world.terrain.ponds) {
      const mx = cx + (pond.x - px) * scale;
      const my = cy + (pond.y - py) * scale;
      ctx.fillStyle = '#254f5b';
      ctx.beginPath();
      ctx.ellipse(mx, my, pond.rx * scale, pond.ry * scale, pond.rot, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const s of world.structures) {
      const mx = cx + (s.x - px) * scale;
      const my = cy + (s.y - py) * scale;
      ctx.fillStyle = s.kind === 'campfire' || s.kind === 'lantern' ? '#ffb84d' : s.kind === 'shelter' ? '#9be88d' : '#c89b6c';
      ctx.beginPath();
      ctx.arc(mx, my, s.kind === 'shelter' ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const t of world.threats) {
      const mx = cx + (t.x - px) * scale;
      const my = cy + (t.y - py) * scale;
      ctx.fillStyle = t.kind === 'wisp' ? '#5ef2ea' : t.kind === 'boar' ? '#e8a258' : '#ff5142';
      ctx.beginPath();
      ctx.arc(mx, my, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player beacon in center
    ctx.fillStyle = '#fff5dc';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Quick utility pills under minimap
    const pillY = cy + radius + 12;
    const craftBtn = { x: viewW - 134, y: pillY, w: 60, h: 24 };
    const muteBtn = { x: viewW - 70, y: pillY, w: 56, h: 24 };
    this.drawPillButton(ctx, craftBtn, '[C] CRAFT', world.craftDrawerOpen);
    this.drawPillButton(ctx, muteBtn, world.audio.muted ? '[M] OFF' : '[M] SFX', !world.audio.muted);
    this.hitRegions.push({ ...craftBtn, action: { type: 'toggleCraft' } });
    this.hitRegions.push({ ...muteBtn, action: { type: 'toggleMute' } });
  }

  drawPillButton(ctx, rect, label, active) {
    ctx.save();
    ctx.fillStyle = active ? 'rgba(182, 134, 62, 0.34)' : PALETTE.hudBg;
    this.roundRectPath(ctx, rect.x, rect.y, rect.w, rect.h, 6);
    ctx.fill();
    ctx.strokeStyle = active ? '#f0c473' : PALETTE.hudBorderDim;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.font = 'bold 10px "Trebuchet MS", sans-serif';
    ctx.fillStyle = PALETTE.hudText;
    ctx.textAlign = 'center';
    ctx.fillText(label, rect.x + rect.w / 2, rect.y + 15.5);
    ctx.restore();
  }

  drawBottomDock(ctx, world, viewW, viewH) {
    const p = world.player;
    const inv = p.inventory;

    // 1) Compact pack inventory strip right above the action bar
    const invKeys = ['timber', 'flint', 'berries', 'resin', 'meat', 'ration'];
    const stripW = 556;
    const stripH = 34;
    const stripX = Math.round(viewW / 2 - stripW / 2);
    const stripY = viewH - 110;
    this.drawPlaque(ctx, stripX, stripY, stripW, stripH, 7);

    const cellW = stripW / invKeys.length;
    for (let i = 0; i < invKeys.length; i += 1) {
      const key = invKeys[i];
      const meta = RESOURCE_META[key];
      const cx = stripX + i * cellW + 14;
      const cy = stripY + 17;
      ctx.fillStyle = meta.color;
      ctx.strokeStyle = meta.accent;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.font = 'bold 11.5px "Trebuchet MS", sans-serif';
      ctx.fillStyle = PALETTE.hudText;
      ctx.fillText(`${meta.label}`, cx + 11, cy + 4);

      ctx.textAlign = 'right';
      ctx.fillStyle = (inv[key] ?? 0) > 0 ? '#ffe399' : '#6c7a74';
      ctx.fillText(`${inv[key] ?? 0}`, stripX + (i + 1) * cellW - 10, cy + 4);
    }

    // 2) Action & Build Hotbar
    const slots = [
      { id: 'weapon', key: '1', label: p.hasSpear ? 'Spear' : 'Axe', sub: p.hasSpear ? '30 DMG' : 'Gather', active: !p.buildMode && !p.holdingTorch, can: true, action: { type: 'equipWeapon' } },
      { id: 'torch', key: '2', label: 'Torch', sub: p.torchFuel > 0 ? `${Math.ceil(p.torchFuel)}%` : '1T 1R', active: !p.buildMode && p.holdingTorch, can: p.torchFuel > 0 || hasResources(inv, RECIPES.torch.cost), action: { type: 'toggleTorch' } },
      { id: 'eat', key: '3', label: 'Eat', sub: inv.ration > 0 ? 'Ration' : inv.berries > 0 ? 'Berry' : 'Empty', active: false, can: inv.ration > 0 || inv.berries > 0, action: { type: 'eat' } },
      { id: 'campfire', key: '4', label: 'Campfire', sub: '3T 2F', active: p.buildMode === 'campfire', can: hasResources(inv, RECIPES.campfire.cost), action: { type: 'build', kind: 'campfire' } },
      { id: 'barricade', key: '5', label: 'Barricade', sub: '3T', active: p.buildMode === 'barricade', can: hasResources(inv, RECIPES.barricade.cost), action: { type: 'build', kind: 'barricade' } },
      { id: 'snare', key: '6', label: 'Snare', sub: '2T 2F', active: p.buildMode === 'snare', can: hasResources(inv, RECIPES.snare.cost), action: { type: 'build', kind: 'snare' } },
      { id: 'lantern', key: '7', label: 'Lantern', sub: '2T 1F 2R', active: p.buildMode === 'lantern', can: hasResources(inv, RECIPES.lantern.cost), action: { type: 'build', kind: 'lantern' } },
      { id: 'shelter', key: '8', label: 'Shelter', sub: '6T 3F 2R', active: p.buildMode === 'shelter', can: hasResources(inv, RECIPES.shelter.cost), action: { type: 'build', kind: 'shelter' } },
    ];

    const slotW = 74;
    const slotH = 56;
    const gap = 6;
    const dockW = slots.length * slotW + (slots.length - 1) * gap + 18;
    const dockX = Math.round(viewW / 2 - dockW / 2);
    const dockY = viewH - 70;
    this.drawPlaque(ctx, dockX, dockY, dockW, slotH + 10, 9);

    for (let i = 0; i < slots.length; i += 1) {
      const s = slots[i];
      const sx = dockX + 9 + i * (slotW + gap);
      const sy = dockY + 5;

      ctx.save();
      ctx.fillStyle = s.active ? 'rgba(218, 162, 74, 0.34)' : s.can ? 'rgba(30, 42, 46, 0.88)' : 'rgba(18, 24, 28, 0.72)';
      this.roundRectPath(ctx, sx, sy, slotW, slotH, 6);
      ctx.fill();
      ctx.strokeStyle = s.active ? '#ffd67d' : s.can ? 'rgba(201, 155, 82, 0.58)' : 'rgba(110, 120, 122, 0.3)';
      ctx.lineWidth = s.active ? 2 : 1.1;
      ctx.stroke();

      ctx.font = 'bold 10px "Trebuchet MS", sans-serif';
      ctx.fillStyle = '#d4aa62';
      ctx.textAlign = 'left';
      ctx.fillText(s.key, sx + 6, sy + 13);

      this.drawSlotGlyph(ctx, s.id, sx + slotW / 2, sy + 21, s.can ? '#f2e4c4' : '#6c7775');

      ctx.textAlign = 'center';
      ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
      ctx.fillStyle = s.can ? PALETTE.hudText : '#7a8480';
      ctx.fillText(s.label, sx + slotW / 2, sy + 41);

      ctx.font = '10px "Trebuchet MS", sans-serif';
      ctx.fillStyle = s.can ? '#c9b78f' : '#5e6664';
      ctx.fillText(s.sub, sx + slotW / 2, sy + 52);
      ctx.restore();

      this.hitRegions.push({ x: sx, y: sy, w: slotW, h: slotH, action: s.action });
    }
  }

  drawCraftDrawer(ctx, world, viewW, viewH) {
    const w = 282;
    const h = 232;
    const x = 16;
    const y = Math.min(viewH - h - 124, 140);
    this.drawPlaque(ctx, x, y, w, h, 9);

    ctx.textAlign = 'left';
    ctx.font = 'bold 13px Georgia, serif';
    ctx.fillStyle = '#f5d996';
    ctx.fillText('FIELD CRAFTING & HEARTH', x + 14, y + 24);

    const actions = [
      { id: 'spear', label: '[F] Craft Flint Spear', cost: '2 Timber · 3 Flint', desc: 'Longer reach & 30 DMG', can: !world.player.hasSpear && hasResources(world.player.inventory, RECIPES.spear.cost), action: { type: 'craft', kind: 'spear' } },
      { id: 'torch', label: '[T] Craft Ember Torch', cost: '1 Timber · 1 Resin', desc: 'Portable warmth & light', can: hasResources(world.player.inventory, RECIPES.torch.cost), action: { type: 'craft', kind: 'torch' } },
      { id: 'ration', label: '[R] Roast Ration (Fire)', cost: '1 Venison or 2 Berries', desc: '+38 Hunger · +18 Health', can: world.player.nearFire && (hasResources(world.player.inventory, RECIPES.ration.altCost) || hasResources(world.player.inventory, RECIPES.ration.cost)), action: { type: 'craft', kind: 'ration' } },
      { id: 'stoke', label: '[E] Stoke Nearby Fire', cost: '1 Resin or 1 Timber', desc: 'Refuels & repairs hearth', can: world.player.inventory.resin > 0 || world.player.inventory.timber > 0, action: { type: 'stoke' } },
    ];

    for (let i = 0; i < actions.length; i += 1) {
      const a = actions[i];
      const rx = x + 12;
      const ry = y + 36 + i * 46;
      const rw = w - 24;
      const rh = 40;

      ctx.fillStyle = a.can ? 'rgba(54, 72, 62, 0.72)' : 'rgba(26, 32, 36, 0.7)';
      this.roundRectPath(ctx, rx, ry, rw, rh, 6);
      ctx.fill();
      ctx.strokeStyle = a.can ? '#d4a657' : 'rgba(130, 140, 140, 0.25)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.font = 'bold 11.5px "Trebuchet MS", sans-serif';
      ctx.fillStyle = a.can ? PALETTE.hudText : '#86928d';
      ctx.fillText(a.label, rx + 9, ry + 16);

      ctx.font = '10px "Trebuchet MS", sans-serif';
      ctx.fillStyle = a.can ? '#e6c584' : '#65706c';
      ctx.fillText(`${a.cost} — ${a.desc}`, rx + 9, ry + 31);

      this.hitRegions.push({ x: rx, y: ry, w: rw, h: rh, action: a.action });
    }
  }

  drawThreatEdgeIndicators(ctx, world, camera, viewW, viewH) {
    const margin = 34;
    const zoom = 1.18;
    for (const t of world.threats) {
      const sx = (t.x - camera.x) * zoom;
      const sy = (t.y - camera.y) * zoom;
      if (sx > 24 && sx < viewW - 24 && sy > 24 && sy < viewH - 24) continue;
      const dist = Math.hypot(t.x - world.player.x, t.y - world.player.y);
      if (dist > 640) continue;

      const angle = Math.atan2(sy - viewH / 2, sx - viewW / 2);
      const ex = Math.max(margin, Math.min(viewW - margin, viewW / 2 + Math.cos(angle) * (viewW / 2 - margin)));
      const ey = Math.max(margin + 54, Math.min(viewH - 125, viewH / 2 + Math.sin(angle) * (viewH / 2 - margin)));

      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(angle);
      ctx.fillStyle = t.kind === 'wisp' ? 'rgba(92, 245, 236, 0.85)' : 'rgba(255, 86, 68, 0.9)';
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-7, -6);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-7, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  drawBanner(ctx, banner, viewW) {
    const alpha = Math.min(1, banner.timer * 1.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = 'bold 13px Georgia, serif';
    const textW = ctx.measureText(banner.text).width;
    const bw = Math.max(280, textW + 40);
    const bx = Math.round(viewW / 2 - bw / 2);
    const by = 88;
    this.drawPlaque(ctx, bx, by, bw, 30, 8);
    ctx.textAlign = 'center';
    ctx.fillStyle = banner.color || '#f5d27b';
    ctx.fillText(banner.text, viewW / 2, by + 20);
    ctx.restore();
  }

  drawTitleOverlay(ctx, world, viewW, viewH) {
    const w = 440;
    const h = 236;
    const x = Math.round(viewW / 2 - w / 2);
    const y = Math.round(viewH / 2 - h / 2 - 22);

    ctx.save();
    ctx.fillStyle = 'rgba(8, 13, 16, 0.42)';
    ctx.fillRect(0, 0, viewW, viewH);
    this.drawPlaque(ctx, x, y, w, h, 14);

    ctx.textAlign = 'center';
    ctx.font = 'bold 38px Georgia, serif';
    ctx.fillStyle = '#f5dc9f';
    ctx.fillText('CINDERFEN', viewW / 2, y + 60);

    ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#c99b52';
    ctx.fillText('TWILIGHT FENLAND SURVIVAL', viewW / 2, y + 84);

    ctx.font = '13px "Trebuchet MS", sans-serif';
    ctx.fillStyle = PALETTE.hudText;
    ctx.fillText('Gather timber, flint & resin by day. Kindle firelight before dusk.', viewW / 2, y + 114);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText('WASD Move · Click Gather/Fight · 4–8 Build · R Roast · F Spear', viewW / 2, y + 138);

    const btn = { x: Math.round(viewW / 2 - 110), y: y + 162, w: 220, h: 46 };
    ctx.fillStyle = '#c48335';
    this.roundRectPath(ctx, btn.x, btn.y, btn.w, btn.h, 9);
    ctx.fill();
    ctx.strokeStyle = '#ffe2a3';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = 'bold 16px Georgia, serif';
    ctx.fillStyle = '#18120c';
    ctx.fillText('ENTER THE FEN', viewW / 2, btn.y + 29);
    ctx.restore();

    this.hitRegions.push({ ...btn, action: { type: 'startGame' } });
  }

  drawGameOverOverlay(ctx, world, viewW, viewH) {
    const w = 400;
    const h = 224;
    const x = Math.round(viewW / 2 - w / 2);
    const y = Math.round(viewH / 2 - h / 2 - 16);

    ctx.save();
    ctx.fillStyle = 'rgba(10, 8, 12, 0.56)';
    ctx.fillRect(0, 0, viewW, viewH);
    this.drawPlaque(ctx, x, y, w, h, 14);

    ctx.textAlign = 'center';
    ctx.font = 'bold 30px Georgia, serif';
    ctx.fillStyle = '#f07c6b';
    ctx.fillText('CLAIMED BY THE FEN', viewW / 2, y + 54);

    ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
    ctx.fillStyle = PALETTE.hudText;
    ctx.fillText(`Survived to Day ${world.weather.day} · Score ${world.score}`, viewW / 2, y + 92);

    ctx.font = '13px "Trebuchet MS", sans-serif';
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText(
      `Gathered ${world.gatheredCount} · Built ${world.builtCount} · Repelled ${world.defeatedCount}`,
      viewW / 2,
      y + 120,
    );

    const btn = { x: Math.round(viewW / 2 - 102), y: y + 148, w: 204, h: 44 };
    ctx.fillStyle = '#c48335';
    this.roundRectPath(ctx, btn.x, btn.y, btn.w, btn.h, 9);
    ctx.fill();
    ctx.strokeStyle = '#ffe2a3';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = 'bold 15px Georgia, serif';
    ctx.fillStyle = '#18120c';
    ctx.fillText('KINDLE ANEW', viewW / 2, btn.y + 28);
    ctx.restore();

    this.hitRegions.push({ ...btn, action: { type: 'restartGame' } });
  }

  drawMiniIcon(ctx, kind, cx, cy, color) {
    ctx.save();
    ctx.fillStyle = color;
    if (kind === 'heart') {
      ctx.beginPath();
      ctx.arc(cx - 2.6, cy - 1.5, 3.2, 0, Math.PI * 2);
      ctx.arc(cx + 2.6, cy - 1.5, 3.2, 0, Math.PI * 2);
      ctx.lineTo(cx, cy + 5.5);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'berry') {
      ctx.beginPath();
      ctx.arc(cx - 2.4, cy + 1, 3.1, 0, Math.PI * 2);
      ctx.arc(cx + 2.6, cy + 1, 3.1, 0, Math.PI * 2);
      ctx.arc(cx, cy - 2.4, 3.1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 6);
      ctx.quadraticCurveTo(cx + 5.5, cy + 1, cx, cy + 6);
      ctx.quadraticCurveTo(cx - 5.5, cy + 1, cx, cy - 6);
      ctx.fill();
    }
    ctx.restore();
  }

  drawSlotGlyph(ctx, id, cx, cy, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    if (id === 'weapon') {
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy + 6);
      ctx.lineTo(cx + 8, cy - 7);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + 10, cy - 9);
      ctx.lineTo(cx + 3, cy - 7);
      ctx.lineTo(cx + 8, cy - 2);
      ctx.closePath();
      ctx.fill();
    } else if (id === 'torch') {
      ctx.beginPath();
      ctx.moveTo(cx - 3, cy + 7);
      ctx.lineTo(cx + 2, cy - 2);
      ctx.stroke();
      ctx.fillStyle = '#ffad3d';
      ctx.beginPath();
      ctx.arc(cx + 3, cy - 5, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === 'eat') {
      ctx.fillStyle = '#e59a42';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 1, 7.5, 5.2, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff0be';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = '#d93860';
      ctx.beginPath();
      ctx.arc(cx - 2, cy - 1, 2.1, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === 'campfire') {
      ctx.fillStyle = '#ff8833';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 9);
      ctx.lineTo(cx + 6, cy + 5);
      ctx.lineTo(cx - 6, cy + 5);
      ctx.closePath();
      ctx.fill();
    } else if (id === 'barricade') {
      ctx.fillRect(cx - 9, cy - 6, 4, 13);
      ctx.fillRect(cx - 2, cy - 7, 4, 14);
      ctx.fillRect(cx + 5, cy - 6, 4, 13);
    } else if (id === 'snare') {
      ctx.beginPath();
      ctx.arc(cx, cy, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy);
      ctx.lineTo(cx + 5, cy);
      ctx.stroke();
    } else if (id === 'lantern') {
      ctx.fillStyle = '#ffd973';
      ctx.fillRect(cx - 4, cy - 5, 8, 10);
      ctx.strokeRect(cx - 4, cy - 5, 8, 10);
    } else if (id === 'shelter') {
      ctx.beginPath();
      ctx.moveTo(cx - 9, cy + 2);
      ctx.lineTo(cx, cy - 8);
      ctx.lineTo(cx + 9, cy + 2);
      ctx.closePath();
      ctx.stroke();
      ctx.fillRect(cx - 6, cy + 2, 12, 5);
    }
    ctx.restore();
  }

  roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}
