import { RECIPES } from './config.js';

let structureUid = 1;

export function createStructure(kind, x, y, options = {}) {
  const recipe = RECIPES[kind];
  if (!recipe || recipe.kind !== 'build') return null;
  return {
    id: structureUid++,
    kind,
    x,
    y,
    radius: recipe.radius,
    hp: options.hp ?? recipe.maxHp,
    maxHp: recipe.maxHp,
    fuel: options.fuel ?? recipe.maxFuel,
    maxFuel: recipe.maxFuel,
    lightRadius: recipe.lightRadius,
    pulse: Math.random() * Math.PI * 2,
    hitFlash: 0,
    armed: true,
    rearmTimer: 0,
  };
}

export function canPlaceStructure(world, kind, x, y) {
  const recipe = RECIPES[kind];
  if (!recipe || recipe.kind !== 'build') return false;
  const r = recipe.radius;
  if (x < 70 || y < 70 || x > world.terrain.width - 70 || y > world.terrain.height - 70) return false;
  if (world.terrain.isWater(x, y, r + 6)) return false;

  for (let i = 0; i < world.terrain.nodes.length; i += 1) {
    const n = world.terrain.nodes[i];
    if (n.depleted) continue;
    const minD = n.radius + r + 4;
    if (Math.hypot(n.x - x, n.y - y) < minD) return false;
  }

  for (let i = 0; i < world.structures.length; i += 1) {
    const s = world.structures[i];
    if (Math.hypot(s.x - x, s.y - y) < s.radius + r + 4) return false;
  }
  return true;
}

export function findNearestLitFire(structures, x, y, maxDist = 220) {
  let best = null;
  let bestDist = maxDist;
  for (let i = 0; i < structures.length; i += 1) {
    const s = structures[i];
    if (s.kind !== 'campfire' && s.kind !== 'lantern' && s.kind !== 'shelter') continue;
    if ((s.kind === 'campfire' || s.kind === 'lantern') && s.fuel <= 0) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}

export function findNearestCampfire(structures, x, y, maxDist = 155) {
  let best = null;
  let bestDist = maxDist;
  for (let i = 0; i < structures.length; i += 1) {
    const s = structures[i];
    if (s.kind !== 'campfire' && s.kind !== 'lantern') continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}

export function updateStructures(world, dt) {
  const surviving = [];
  for (let i = 0; i < world.structures.length; i += 1) {
    const s = world.structures[i];
    s.pulse += dt * 4.5;
    if (s.hitFlash > 0) s.hitFlash = Math.max(0, s.hitFlash - dt * 4.2);

    if (s.kind === 'campfire' && s.fuel > 0) {
      const burnRate = world.weather.mode === 'drizzle' ? 1.55 : 1.05;
      s.fuel = Math.max(0, s.fuel - burnRate * dt);
      if (Math.random() < dt * 9.5) {
        world.spawnParticle({
          x: s.x + (Math.random() - 0.5) * 14,
          y: s.y - 6 + (Math.random() - 0.5) * 6,
          vx: (Math.random() - 0.5) * 16 + world.weather.windX * 0.15,
          vy: -32 - Math.random() * 28,
          life: 0.75 + Math.random() * 0.45,
          size: 2.2 + Math.random() * 2.2,
          color: Math.random() < 0.5 ? '#ffbe4f' : '#ff6f33',
          glow: true,
        });
      }
    } else if (s.kind === 'lantern' && s.fuel > 0) {
      s.fuel = Math.max(0, s.fuel - 0.35 * dt);
    } else if (s.kind === 'snare' && !s.armed) {
      s.rearmTimer -= dt;
      if (s.rearmTimer <= 0) {
        s.armed = true;
      }
    }

    if (s.hp > 0) surviving.push(s);
  }
  world.structures = surviving;
}
