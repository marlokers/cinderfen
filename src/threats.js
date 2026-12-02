import { THREAT_STATS } from './config.js';
import { findNearestLitFire } from './structures.js';
import { spawnDrop } from './survival.js';

let threatUid = 1;

export function createThreat(kind, x, y) {
  const stats = THREAT_STATS[kind];
  return {
    id: threatUid++,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    hp: stats.hp,
    maxHp: stats.hp,
    radius: stats.radius,
    facing: 0,
    walkPhase: Math.random() * Math.PI * 2,
    state: 'prowl',
    stateTimer: 0,
    windupDuration: 0.55,
    lungeDirX: 0,
    lungeDirY: 0,
    attackCooldown: 0.8,
    hitFlash: 0,
    stunTimer: 0,
    slowTimer: 0,
    provoked: kind !== 'boar',
    homeX: x,
    homeY: y,
  };
}

export function seedInitialWildlife(world) {
  const { centerX, centerY } = world.config;
  const boarOffsets = [
    [-310, -240],
    [355, -185],
    [-290, 290],
    [310, 270],
  ];
  for (const [dx, dy] of boarOffsets) {
    const x = centerX + dx;
    const y = centerY + dy;
    if (!world.terrain.isWater(x, y, 28)) {
      world.threats.push(createThreat('boar', x, y));
    }
  }
}

export function updateThreats(world, dt) {
  const phase = world.weather.phase.id;
  const desiredNightCount = phase === 'night' ? 4 + world.weather.day : phase === 'dusk' ? 2 + Math.min(2, world.weather.day) : 0;
  const activeNightThreats = world.threats.filter((t) => t.kind !== 'boar').length;

  world.spawnTimer -= dt;
  if (world.spawnTimer <= 0 && activeNightThreats < desiredNightCount) {
    const angle = world.rng.range(0, Math.PI * 2);
    const dist = world.rng.range(430, 560);
    const sx = Math.max(90, Math.min(world.terrain.width - 90, world.player.x + Math.cos(angle) * dist));
    const sy = Math.max(90, Math.min(world.terrain.height - 90, world.player.y + Math.sin(angle) * dist));
    if (!world.terrain.isWater(sx, sy, 22)) {
      const kind = world.rng.next() < 0.62 ? 'stalker' : 'wisp';
      world.threats.push(createThreat(kind, sx, sy));
      world.spawnTimer = phase === 'night' ? 5.2 : 8.5;
    }
  }

  // Update wisp spectral bolts
  const keptBolts = [];
  for (let i = 0; i < world.bolts.length; i += 1) {
    const bolt = world.bolts[i];
    bolt.life -= dt;
    bolt.x += bolt.vx * dt;
    bolt.y += bolt.vy * dt;

    let hitStructure = false;
    for (let j = 0; j < world.structures.length; j += 1) {
      const s = world.structures[j];
      if (s.kind === 'barricade' && Math.hypot(s.x - bolt.x, s.y - bolt.y) < s.radius + 6) {
        s.hp -= 10;
        s.hitFlash = 1;
        hitStructure = true;
        break;
      }
    }
    if (hitStructure) continue;

    if (Math.hypot(world.player.x - bolt.x, world.player.y - bolt.y) < world.player.radius + 9) {
      damagePlayer(world, THREAT_STATS.wisp.damage, THREAT_STATS.wisp.warmthDrain, bolt.x, bolt.y);
      continue;
    }
    if (bolt.life > 0) keptBolts.push(bolt);
  }
  world.bolts = keptBolts;

  const surviving = [];
  for (let i = 0; i < world.threats.length; i += 1) {
    const t = world.threats[i];
    const stats = THREAT_STATS[t.kind];
    if (t.hp <= 0) {
      world.score += stats.score;
      world.defeatedCount += 1;
      if (t.kind === 'boar') spawnDrop(world, 'meat', 2, t.x, t.y);
      else if (t.kind === 'wisp') spawnDrop(world, 'resin', 2, t.x, t.y);
      else {
        spawnDrop(world, 'meat', 1, t.x, t.y);
        spawnDrop(world, 'resin', 1, t.x, t.y);
      }
      for (let k = 0; k < 14; k += 1) {
        const a = Math.random() * Math.PI * 2;
        world.spawnParticle({
          x: t.x,
          y: t.y,
          vx: Math.cos(a) * (50 + Math.random() * 90),
          vy: Math.sin(a) * (50 + Math.random() * 90),
          life: 0.55 + Math.random() * 0.3,
          size: 3.5 + Math.random() * 2.5,
          color: t.kind === 'wisp' ? '#6ffff5' : '#e67e51',
          glow: t.kind === 'wisp',
        });
      }
      world.addFloatingText(t.x, t.y - 26, `+${stats.score}`, '#f7d682');
      continue;
    }

    t.walkPhase += dt * 7;
    if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt * 4.5);
    if (t.stunTimer > 0) t.stunTimer = Math.max(0, t.stunTimer - dt);
    if (t.slowTimer > 0) t.slowTimer = Math.max(0, t.slowTimer - dt);
    if (t.attackCooldown > 0) t.attackCooldown = Math.max(0, t.attackCooldown - dt);

    // Night creatures burn back at dawn
    if (t.kind !== 'boar' && phase === 'day') {
      t.hp -= 14 * dt;
    }

    // Mire wisps recoil from roaring campfires
    if (t.kind === 'wisp') {
      const fire = findNearestLitFire(world.structures, t.x, t.y, 128);
      if (fire) {
        const dx = t.x - fire.x;
        const dy = t.y - fire.y;
        const d = Math.hypot(dx, dy) || 1;
        t.vx += (dx / d) * 260 * dt;
        t.vy += (dy / d) * 260 * dt;
        t.hp -= 7 * dt;
      }
    }

    const dxP = world.player.x - t.x;
    const dyP = world.player.y - t.y;
    const distP = Math.hypot(dxP, dyP) || 1;
    const slowMult = t.slowTimer > 0 ? 0.45 : 1;

    if (t.stunTimer <= 0) {
      if (t.state === 'windup') {
        t.stateTimer -= dt;
        t.vx *= 0.84;
        t.vy *= 0.84;
        t.facing = Math.atan2(dyP, dxP);
        if (t.stateTimer <= 0) {
          t.state = 'lunge';
          t.stateTimer = 0.28;
          const speed = t.kind === 'boar' ? stats.chargeSpeed : stats.lungeSpeed;
          t.lungeDirX = dxP / distP;
          t.lungeDirY = dyP / distP;
          t.vx = t.lungeDirX * speed * slowMult;
          t.vy = t.lungeDirY * speed * slowMult;
        }
      } else if (t.state === 'lunge') {
        t.stateTimer -= dt;
        if (distP < t.radius + world.player.radius + 5 && t.attackCooldown <= 0) {
          damagePlayer(world, stats.damage, 0, t.x, t.y);
          t.attackCooldown = 1.05;
        }
        if (t.stateTimer <= 0) {
          t.state = 'prowl';
          t.attackCooldown = 0.95;
        }
      } else {
        const wantsChase = t.provoked || distP < stats.detectRange;
        if (wantsChase) {
          t.facing = Math.atan2(dyP, dxP);
          if (t.kind === 'wisp') {
            const desiredDist = 175;
            const dir = distP > desiredDist ? 1 : distP < 125 ? -0.8 : 0;
            const strafe = Math.sin(world.elapsed * 1.8 + t.id) * 0.65;
            const nx = dxP / distP;
            const ny = dyP / distP;
            t.vx += ((nx * dir - ny * strafe) * stats.speed * slowMult - t.vx) * Math.min(1, dt * 4);
            t.vy += ((ny * dir + nx * strafe) * stats.speed * slowMult - t.vy) * Math.min(1, dt * 4);
            if (distP < stats.castRange && t.attackCooldown <= 0) {
              world.bolts.push({
                x: t.x,
                y: t.y - 6,
                vx: nx * 215,
                vy: ny * 215,
                life: 2.1,
              });
              t.attackCooldown = 2.5;
            }
          } else {
            t.vx += ((dxP / distP) * stats.speed * slowMult - t.vx) * Math.min(1, dt * 5);
            t.vy += ((dyP / distP) * stats.speed * slowMult - t.vy) * Math.min(1, dt * 5);
            const triggerDist = t.kind === 'boar' ? stats.chargeRange : stats.lungeRange;
            if (distP < triggerDist && t.attackCooldown <= 0) {
              t.state = 'windup';
              t.stateTimer = t.windupDuration;
            }
          }
        } else {
          // Calm daylight grazing for boars
          const angle = Math.sin(world.elapsed * 0.7 + t.id * 2.1) * Math.PI;
          t.vx += (Math.cos(angle) * 28 - t.vx) * dt * 2;
          t.vy += (Math.sin(angle) * 28 - t.vy) * dt * 2;
          if (Math.hypot(t.vx, t.vy) > 6) t.facing = Math.atan2(t.vy, t.vx);
        }
      }
    } else {
      t.vx *= Math.max(0, 1 - dt * 8);
      t.vy *= Math.max(0, 1 - dt * 8);
    }

    const nx = Math.max(48, Math.min(world.terrain.width - 48, t.x + t.vx * dt));
    const ny = Math.max(48, Math.min(world.terrain.height - 48, t.y + t.vy * dt));

    // Check built barricades & thorn snares
    let blocked = false;
    for (let j = 0; j < world.structures.length; j += 1) {
      const s = world.structures[j];
      const d = Math.hypot(s.x - nx, s.y - ny);
      if (s.kind === 'snare' && s.armed && d < s.radius + t.radius) {
        s.armed = false;
        s.rearmTimer = 4.2;
        s.hp -= 12;
        t.hp -= 24;
        t.slowTimer = 3.2;
        t.hitFlash = 1;
        t.stunTimer = 0.25;
        world.audio.playHit();
        world.addFloatingText(t.x, t.y - 26, 'SNARED -24!', '#ffbe55');
        for (let k = 0; k < 10; k += 1) {
          const pa = Math.random() * Math.PI * 2;
          world.spawnParticle({
            x: s.x,
            y: s.y,
            vx: Math.cos(pa) * 75,
            vy: Math.sin(pa) * 75,
            life: 0.4,
            size: 3,
            color: '#e5d3a1',
          });
        }
      } else if ((s.kind === 'barricade' || s.kind === 'shelter') && d < s.radius + t.radius) {
        blocked = true;
        if (t.attackCooldown <= 0) {
          s.hp -= stats.damage * 0.7;
          s.hitFlash = 1;
          t.attackCooldown = 1.1;
          world.audio.playChop();
        }
      }
    }

    if (!blocked && (t.kind === 'wisp' || !world.terrain.isWater(nx, ny, t.radius - 4))) {
      t.x = nx;
      t.y = ny;
    }

    // Contact bite if touching player
    if (distP < t.radius + world.player.radius + 2 && t.attackCooldown <= 0 && t.state !== 'windup') {
      damagePlayer(world, stats.damage, t.kind === 'wisp' ? 8 : 0, t.x, t.y);
      t.attackCooldown = 1.15;
    }

    surviving.push(t);
  }

  world.threats = surviving;
}

function damagePlayer(world, dmg, warmthLoss, srcX, srcY) {
  const player = world.player;
  player.health = Math.max(0, player.health - dmg);
  if (warmthLoss > 0) {
    player.warmth = Math.max(0, player.warmth - warmthLoss);
  }
  player.hurtFlash = 1;
  world.shake = Math.max(world.shake, 7.5);
  world.audio.playHurt();
  const dx = player.x - srcX;
  const dy = player.y - srcY;
  const d = Math.hypot(dx, dy) || 1;
  player.vx += (dx / d) * 180;
  player.vy += (dy / d) * 180;
  world.addFloatingText(player.x, player.y - 30, `-${dmg} HP`, '#ff6666');
}
