export class LightingLayer {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d');
  }

  resize(width, height) {
    const w = Math.ceil(width);
    const h = Math.ceil(height);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  render(targetCtx, world, camera, viewW, viewH) {
    const darkness = world.weather.darkness;
    if (darkness <= 0.03) {
      if (world.weather.skyTint) {
        targetCtx.fillStyle = world.weather.skyTint;
        targetCtx.fillRect(0, 0, viewW, viewH);
      }
      return;
    }

    this.resize(viewW, viewH);
    const lctx = this.ctx;
    lctx.save();
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, viewW, viewH);

    // Rich midnight-fen indigo tint rather than muddy pure black
    const isDusk = world.weather.phase.id === 'dusk';
    const isDawn = world.weather.phase.id === 'dawn';
    const baseR = isDusk ? 26 : isDawn ? 34 : 10;
    const baseG = isDusk ? 18 : isDawn ? 22 : 18;
    const baseB = isDusk ? 38 : isDawn ? 34 : 34;
    lctx.fillStyle = `rgba(${baseR}, ${baseG}, ${baseB}, ${Math.min(0.84, darkness).toFixed(3)})`;
    lctx.fillRect(0, 0, viewW, viewH);

    // Carve soft light pools using destination-out
    lctx.globalCompositeOperation = 'destination-out';

    const punchLight = (wx, wy, radius, strength = 1) => {
      const sx = wx - camera.x;
      const sy = wy - camera.y;
      if (sx + radius < 0 || sy + radius < 0 || sx - radius > viewW || sy - radius > viewH) return;
      const grad = lctx.createRadialGradient(sx, sy, radius * 0.1, sx, sy, radius);
      grad.addColorStop(0, `rgba(0,0,0,${strength})`);
      grad.addColorStop(0.55, `rgba(0,0,0,${(strength * 0.65).toFixed(2)})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = grad;
      lctx.beginPath();
      lctx.arc(sx, sy, radius, 0, Math.PI * 2);
      lctx.fill();
    };

    const player = world.player;
    const flicker = Math.sin(world.elapsed * 14) * 7 + Math.cos(world.elapsed * 23) * 4;
    const personalLight = player.holdingTorch && player.torchFuel > 0 ? 195 + flicker : 105;
    punchLight(player.x, player.y, personalLight, 0.94);

    for (let i = 0; i < world.structures.length; i += 1) {
      const s = world.structures[i];
      if (s.kind === 'campfire' && s.fuel > 0) {
        const fuelScale = 0.6 + 0.4 * (s.fuel / s.maxFuel);
        punchLight(s.x, s.y, s.lightRadius * fuelScale + flicker, 1);
      } else if (s.kind === 'lantern' && s.fuel > 0) {
        punchLight(s.x, s.y - 10, s.lightRadius + flicker * 0.4, 0.96);
      } else if (s.kind === 'shelter') {
        punchLight(s.x, s.y, s.lightRadius + flicker * 0.3, 0.85);
      }
    }

    for (let i = 0; i < world.threats.length; i += 1) {
      const t = world.threats[i];
      if (t.kind === 'wisp') {
        punchLight(t.x, t.y, 82, 0.72);
      } else if (t.kind === 'stalker') {
        punchLight(t.x, t.y, 44, 0.35);
      }
    }

    lctx.restore();
    targetCtx.drawImage(this.canvas, 0, 0);

    // Warm additive firelight bloom on top for cozy amber-vs-indigo contrast
    targetCtx.save();
    targetCtx.globalCompositeOperation = 'lighter';

    const drawBloom = (wx, wy, radius, innerColor) => {
      const sx = wx - camera.x;
      const sy = wy - camera.y;
      if (sx + radius < 0 || sy + radius < 0 || sx - radius > viewW || sy - radius > viewH) return;
      const grad = targetCtx.createRadialGradient(sx, sy, 4, sx, sy, radius);
      grad.addColorStop(0, innerColor);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      targetCtx.fillStyle = grad;
      targetCtx.beginPath();
      targetCtx.arc(sx, sy, radius, 0, Math.PI * 2);
      targetCtx.fill();
    };

    if (player.holdingTorch && player.torchFuel > 0) {
      drawBloom(
        player.x + Math.cos(player.facing) * 18,
        player.y + Math.sin(player.facing) * 18 - 6,
        135 + flicker,
        'rgba(255, 165, 62, 0.24)',
      );
    }

    for (let i = 0; i < world.structures.length; i += 1) {
      const s = world.structures[i];
      if (s.kind === 'campfire' && s.fuel > 0) {
        drawBloom(s.x, s.y - 4, 190 + flicker, 'rgba(255, 146, 54, 0.28)');
      } else if (s.kind === 'lantern' && s.fuel > 0) {
        drawBloom(s.x, s.y - 14, 155 + flicker * 0.4, 'rgba(255, 198, 92, 0.22)');
      } else if (s.kind === 'shelter') {
        drawBloom(s.x, s.y, 96, 'rgba(255, 178, 86, 0.16)');
      }
    }

    for (let i = 0; i < world.threats.length; i += 1) {
      const t = world.threats[i];
      if (t.kind === 'wisp') {
        drawBloom(t.x, t.y - 8, 72, 'rgba(72, 240, 232, 0.22)');
      }
    }

    targetCtx.restore();

    // Subtle atmospheric dusk/dawn color wash
    if (world.weather.skyTint) {
      targetCtx.fillStyle = world.weather.skyTint;
      targetCtx.fillRect(0, 0, viewW, viewH);
    }
  }
}
