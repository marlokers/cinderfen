import { PLAYER_CONFIG, RECIPES, RESOURCE_META, WORLD_CONFIG } from './config.js';
import { canPlaceStructure, createStructure, findNearestCampfire, findNearestLitFire } from './structures.js';

export function createPlayerState() {
  return {
    x: WORLD_CONFIG.centerX,
    y: WORLD_CONFIG.centerY,
    vx: 0,
    vy: 0,
    facing: 0,
    walkCycle: 0,
    radius: PLAYER_CONFIG.radius,
    health: PLAYER_CONFIG.maxHealth,
    hunger: PLAYER_CONFIG.maxHunger,
    warmth: PLAYER_CONFIG.maxWarmth,
    stamina: PLAYER_CONFIG.maxStamina,
    hasSpear: false,
    torchFuel: 0,
    holdingTorch: false,
    activeTool: 'weapon',
    buildMode: null,
    swingTimer: 0,
    swingDuration: 0.22,
    swingAngle: 0,
    attackCooldown: 0,
    hurtFlash: 0,
    nearFire: false,
    nearShelter: false,
    scarfPoints: Array.from({ length: 5 }, () => ({
      x: WORLD_CONFIG.centerX,
      y: WORLD_CONFIG.centerY,
    })),
    inventory: {
      timber: 4,
      flint: 3,
      berries: 3,
      resin: 1,
      meat: 0,
      ration: 1,
    },
  };
}

export function hasResources(inventory, cost) {
  for (const [key, amount] of Object.entries(cost)) {
    if ((inventory[key] ?? 0) < amount) return false;
  }
  return true;
}

export function spendResources(inventory, cost) {
  for (const [key, amount] of Object.entries(cost)) {
    inventory[key] = Math.max(0, (inventory[key] ?? 0) - amount);
  }
}

export function craftItem(world, recipeId) {
  const player = world.player;
  const recipe = RECIPES[recipeId];
  if (!recipe) return false;

  if (recipeId === 'spear') {
    if (player.hasSpear) {
      world.addFloatingText(player.x, player.y - 26, 'Spear equipped', '#d4c39a');
      return false;
    }
    if (!hasResources(player.inventory, recipe.cost)) {
      world.addFloatingText(player.x, player.y - 26, 'Need 2 Timber, 3 Flint', '#f08b75');
      return false;
    }
    spendResources(player.inventory, recipe.cost);
    player.hasSpear = true;
    player.activeTool = 'weapon';
    player.holdingTorch = false;
    player.buildMode = null;
    world.score += 75;
    world.audio.playBuild();
    world.addFloatingText(player.x, player.y - 30, 'Crafted Flint Spear!', '#f5d27b');
    return true;
  }

  if (recipeId === 'torch') {
    if (!hasResources(player.inventory, recipe.cost)) {
      world.addFloatingText(player.x, player.y - 26, 'Need 1 Timber, 1 Resin', '#f08b75');
      return false;
    }
    spendResources(player.inventory, recipe.cost);
    player.torchFuel = 100;
    player.holdingTorch = true;
    player.activeTool = 'torch';
    player.buildMode = null;
    world.score += 45;
    world.audio.playIgnite();
    world.addFloatingText(player.x, player.y - 30, 'Lit Ember Torch!', '#ffbe55');
    return true;
  }

  if (recipeId === 'ration') {
    const fire = findNearestLitFire(world.structures, player.x, player.y, 175);
    if (!fire || fire.kind !== 'campfire') {
      world.addFloatingText(player.x, player.y - 26, 'Stand near lit Campfire to roast', '#f0a275');
      return false;
    }
    const useMeat = hasResources(player.inventory, recipe.altCost);
    const useBerries = !useMeat && hasResources(player.inventory, recipe.cost);
    if (!useMeat && !useBerries) {
      world.addFloatingText(player.x, player.y - 26, 'Need 1 Venison or 2 Berries', '#f08b75');
      return false;
    }
    spendResources(player.inventory, useMeat ? recipe.altCost : recipe.cost);
    player.inventory.ration += 1;
    world.score += 40;
    world.audio.playIgnite();
    world.addFloatingText(player.x, player.y - 30, '+1 Roasted Ration', '#ffe194');
    return true;
  }

  return false;
}

export function eatFood(world) {
  const player = world.player;
  if (player.inventory.ration > 0) {
    player.inventory.ration -= 1;
    player.hunger = Math.min(PLAYER_CONFIG.maxHunger, player.hunger + 38);
    player.health = Math.min(PLAYER_CONFIG.maxHealth, player.health + 18);
    player.warmth = Math.min(PLAYER_CONFIG.maxWarmth, player.warmth + 14);
    world.audio.playEat();
    world.addFloatingText(player.x, player.y - 28, '+38 Hunger +18 HP', '#98e68c');
    return true;
  }
  if (player.inventory.berries > 0) {
    player.inventory.berries -= 1;
    player.hunger = Math.min(PLAYER_CONFIG.maxHunger, player.hunger + 16);
    player.health = Math.min(PLAYER_CONFIG.maxHealth, player.health + 5);
    world.audio.playEat();
    world.addFloatingText(player.x, player.y - 28, '+16 Hunger', '#f295a8');
    return true;
  }
  world.addFloatingText(player.x, player.y - 26, 'No food in pack', '#f08b75');
  return false;
}

export function fuelNearbyFire(world) {
  const player = world.player;
  const fire = findNearestCampfire(world.structures, player.x, player.y, 140);
  if (!fire) {
    world.addFloatingText(player.x, player.y - 26, 'No fire nearby to stoke', '#d0c8b4');
    return false;
  }
  if (player.inventory.resin > 0) {
    player.inventory.resin -= 1;
    fire.fuel = Math.min(fire.maxFuel, fire.fuel + 62);
    fire.hp = Math.min(fire.maxHp, fire.hp + 25);
    world.audio.playIgnite();
    world.addFloatingText(fire.x, fire.y - 26, 'Stoked with Resin!', '#ffc857');
    return true;
  }
  if (player.inventory.timber > 0) {
    player.inventory.timber -= 1;
    fire.fuel = Math.min(fire.maxFuel, fire.fuel + 38);
    fire.hp = Math.min(fire.maxHp, fire.hp + 18);
    world.audio.playIgnite();
    world.addFloatingText(fire.x, fire.y - 26, 'Stoked Fire (+Fuel)', '#ffab4c');
    return true;
  }
  world.addFloatingText(player.x, player.y - 26, 'Need Timber or Resin', '#f08b75');
  return false;
}

export function tryPlaceBuilding(world, kind, targetX, targetY) {
  const player = world.player;
  const recipe = RECIPES[kind];
  if (!recipe || recipe.kind !== 'build') return false;

  const dist = Math.hypot(targetX - player.x, targetY - player.y);
  let px = targetX;
  let py = targetY;
  if (dist > PLAYER_CONFIG.buildRange) {
    const ratio = PLAYER_CONFIG.buildRange / dist;
    px = player.x + (targetX - player.x) * ratio;
    py = player.y + (targetY - player.y) * ratio;
  }

  if (!hasResources(player.inventory, recipe.cost)) {
    world.addFloatingText(player.x, player.y - 28, `Not enough for ${recipe.label}`, '#f08b75');
    return false;
  }
  if (!canPlaceStructure(world, kind, px, py)) {
    world.addFloatingText(px, py - 24, 'Blocked ground', '#f08b75');
    return false;
  }

  spendResources(player.inventory, recipe.cost);
  const structure = createStructure(kind, px, py);
  world.structures.push(structure);
  world.builtCount += 1;
  world.score += kind === 'shelter' ? 160 : kind === 'campfire' ? 85 : 55;
  if (kind === 'campfire' || kind === 'lantern') {
    world.audio.playIgnite();
  } else {
    world.audio.playBuild();
  }

  for (let i = 0; i < 12; i += 1) {
    const a = (Math.PI * 2 * i) / 12 + Math.random() * 0.3;
    world.spawnParticle({
      x: px,
      y: py,
      vx: Math.cos(a) * (40 + Math.random() * 55),
      vy: Math.sin(a) * (40 + Math.random() * 55),
      life: 0.45 + Math.random() * 0.25,
      size: 3 + Math.random() * 2.5,
      color: kind === 'campfire' ? '#ffae42' : '#d6b078',
      glow: kind === 'campfire' || kind === 'lantern',
    });
  }
  world.addFloatingText(px, py - 28, `Built ${recipe.label}!`, '#f5d27b');
  if (!hasResources(player.inventory, recipe.cost)) {
    player.buildMode = null;
  }
  return true;
}

export function performPlayerAction(world, targetX, targetY) {
  const player = world.player;
  if (player.buildMode) {
    return tryPlaceBuilding(world, player.buildMode, targetX, targetY);
  }
  if (player.attackCooldown > 0) return false;

  const angle = Math.atan2(targetY - player.y, targetX - player.x);
  player.facing = angle;
  player.swingAngle = angle;
  player.swingTimer = player.swingDuration;
  player.attackCooldown = PLAYER_CONFIG.attackCooldown;

  const reach = player.hasSpear ? PLAYER_CONFIG.spearRange : PLAYER_CONFIG.axeRange;
  const dmg = player.hasSpear ? PLAYER_CONFIG.spearDamage : PLAYER_CONFIG.axeDamage;
  let hitThreat = false;

  for (let i = 0; i < world.threats.length; i += 1) {
    const t = world.threats[i];
    const dx = t.x - player.x;
    const dy = t.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > reach + t.radius) continue;
    const diff = Math.abs(normalizeAngle(Math.atan2(dy, dx) - angle));
    if (diff > 1.05 && dist > 30) continue;

    hitThreat = true;
    t.hp -= dmg;
    t.hitFlash = 1;
    t.stunTimer = 0.16;
    const push = player.hasSpear ? 230 : 175;
    t.vx += (dx / Math.max(1, dist)) * push;
    t.vy += (dy / Math.max(1, dist)) * push;
    t.provoked = true;
    world.shake = Math.max(world.shake, 5.5);
    world.audio.playHit();
    world.addFloatingText(t.x, t.y - 24, `-${dmg}`, '#ff946b');

    for (let k = 0; k < 8; k += 1) {
      const pa = angle + (Math.random() - 0.5) * 1.1;
      world.spawnParticle({
        x: t.x,
        y: t.y,
        vx: Math.cos(pa) * (70 + Math.random() * 90),
        vy: Math.sin(pa) * (70 + Math.random() * 90),
        life: 0.35 + Math.random() * 0.2,
        size: 3 + Math.random() * 2,
        color: t.kind === 'wisp' ? '#70fff4' : '#f2c17d',
        glow: t.kind === 'wisp',
      });
    }
  }

  if (hitThreat) return true;

  // Otherwise gather from the closest resource node in front of the player.
  let bestNode = null;
  let bestDist = PLAYER_CONFIG.gatherRange + 24;
  for (let i = 0; i < world.terrain.nodes.length; i += 1) {
    const n = world.terrain.nodes[i];
    if (n.depleted) continue;
    const dx = n.x - player.x;
    const dy = n.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > bestDist + n.radius) continue;
    const diff = Math.abs(normalizeAngle(Math.atan2(dy, dx) - angle));
    if (diff > 1.15 && dist > 36) continue;
    bestDist = dist;
    bestNode = n;
  }

  if (bestNode) {
    const gatherPower = player.hasSpear ? 18 : 24;
    bestNode.hp -= gatherPower;
    bestNode.shake = 1;
    world.shake = Math.max(world.shake, 2.8);

    if (bestNode.kind === 'flint') world.audio.playMine();
    else if (bestNode.kind === 'berries') world.audio.playForage();
    else world.audio.playChop();

    const chipColor =
      bestNode.kind === 'flint'
        ? '#cbd8e2'
        : bestNode.kind === 'berries'
          ? '#e85d7e'
          : bestNode.kind === 'resin_pine'
            ? '#f0b23a'
            : '#c68a52';

    for (let k = 0; k < 7; k += 1) {
      const pa = Math.random() * Math.PI * 2;
      world.spawnParticle({
        x: bestNode.x,
        y: bestNode.y - 6,
        vx: Math.cos(pa) * (45 + Math.random() * 65),
        vy: Math.sin(pa) * (45 + Math.random() * 65) - 18,
        life: 0.4 + Math.random() * 0.25,
        size: 2.5 + Math.random() * 2.5,
        color: chipColor,
      });
    }

    if (bestNode.hp <= 0) {
      bestNode.depleted = true;
      bestNode.regrowTimer = bestNode.kind === 'berries' ? 55 : 130;
      for (const [resource, amount] of Object.entries(bestNode.yields)) {
        spawnDrop(world, resource, amount, bestNode.x, bestNode.y);
      }
      world.gatheredCount += 1;
      world.score += 20;
    }
    return true;
  }

  world.audio.playSwing(player.hasSpear);
  return true;
}

export function spawnDrop(world, resource, amount, x, y) {
  for (let i = 0; i < amount; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const speed = 42 + Math.random() * 48;
    world.drops.push({
      resource,
      amount: 1,
      x: x + Math.cos(a) * 10,
      y: y + Math.sin(a) * 10,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      bob: Math.random() * Math.PI * 2,
      life: 90,
    });
  }
}

export function updatePlayerSurvival(world, input, dt) {
  const player = world.player;
  if (player.swingTimer > 0) player.swingTimer = Math.max(0, player.swingTimer - dt);
  if (player.attackCooldown > 0) player.attackCooldown = Math.max(0, player.attackCooldown - dt);
  if (player.hurtFlash > 0) player.hurtFlash = Math.max(0, player.hurtFlash - dt * 3.2);

  let mx = 0;
  let my = 0;
  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) my -= 1;
  if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) my += 1;
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) mx -= 1;
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) mx += 1;

  const moving = mx !== 0 || my !== 0;
  const wantsSprint = (input.keys.has('ShiftLeft') || input.keys.has('ShiftRight')) && player.stamina > 8;
  const speed = wantsSprint && moving ? PLAYER_CONFIG.sprintSpeed : PLAYER_CONFIG.baseSpeed;

  if (moving) {
    const len = Math.hypot(mx, my);
    mx /= len;
    my /= len;
    player.vx = mx * speed;
    player.vy = my * speed;
    player.walkCycle += dt * (wantsSprint ? 13 : 9);
    if (wantsSprint) {
      player.stamina = Math.max(0, player.stamina - 22 * dt);
    } else {
      player.stamina = Math.min(PLAYER_CONFIG.maxStamina, player.stamina + 12 * dt);
    }
  } else {
    player.vx *= Math.max(0, 1 - dt * 14);
    player.vy *= Math.max(0, 1 - dt * 14);
    player.stamina = Math.min(PLAYER_CONFIG.maxStamina, player.stamina + 20 * dt);
  }

  const nextX = clamp(player.x + player.vx * dt, 44, world.terrain.width - 44);
  const nextY = clamp(player.y + player.vy * dt, 44, world.terrain.height - 44);
  if (!isBlockedForPlayer(world, nextX, player.y, player.radius)) player.x = nextX;
  if (!isBlockedForPlayer(world, player.x, nextY, player.radius)) player.y = nextY;

  // Update trailing scarf physics.
  player.scarfPoints[0].x = player.x - Math.cos(player.facing) * 4;
  player.scarfPoints[0].y = player.y - Math.sin(player.facing) * 4 - 4;
  for (let i = 1; i < player.scarfPoints.length; i += 1) {
    const prev = player.scarfPoints[i - 1];
    const curr = player.scarfPoints[i];
    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    const d = Math.hypot(dx, dy) || 0.001;
    const seg = 5.4;
    if (d > seg) {
      curr.x = prev.x + (dx / d) * seg;
      curr.y = prev.y + (dy / d) * seg;
    }
    curr.x += world.weather.windX * 0.015 * dt * 20;
  }

  // Torch burn
  if (player.holdingTorch && player.torchFuel > 0) {
    player.torchFuel = Math.max(0, player.torchFuel - 1.45 * dt);
    if (player.torchFuel <= 0) {
      player.holdingTorch = false;
      player.activeTool = 'weapon';
      world.addFloatingText(player.x, player.y - 26, 'Torch burned out', '#d4a373');
    } else if (Math.random() < dt * 7) {
      world.spawnParticle({
        x: player.x + Math.cos(player.facing) * 18,
        y: player.y + Math.sin(player.facing) * 18 - 6,
        vx: (Math.random() - 0.5) * 12,
        vy: -24 - Math.random() * 18,
        life: 0.45,
        size: 2.1,
        color: '#ffb74d',
        glow: true,
      });
    }
  }

  // Warmth, hunger, shelter & firelight aura
  const litFire = findNearestLitFire(world.structures, player.x, player.y, 195);
  player.nearFire = Boolean(litFire);
  player.nearShelter = world.structures.some(
    (s) => s.kind === 'shelter' && Math.hypot(s.x - player.x, s.y - player.y) < 128,
  );

  const hungerMult = wantsSprint && moving ? 1.45 : 1;
  player.hunger = Math.max(0, player.hunger - PLAYER_CONFIG.hungerDrainPerSec * hungerMult * dt);

  let warmthDelta = 0;
  if (player.nearFire || player.nearShelter) {
    warmthDelta += PLAYER_CONFIG.fireWarmRatePerSec;
  } else {
    if (player.holdingTorch && player.torchFuel > 0) warmthDelta += 2.6;
    if (world.weather.phase.id === 'night') warmthDelta -= PLAYER_CONFIG.nightColdDrainPerSec;
    else if (world.weather.phase.id === 'dusk') warmthDelta -= 0.9;
    else warmthDelta += 1.6;
    if (world.weather.rainIntensity > 0.3) {
      warmthDelta -= PLAYER_CONFIG.stormColdDrainPerSec * world.weather.rainIntensity;
    }
  }
  player.warmth = clamp(player.warmth + warmthDelta * dt, 0, PLAYER_CONFIG.maxWarmth);

  if (player.hunger <= 0) {
    player.health = Math.max(0, player.health - 2.4 * dt);
  }
  if (player.warmth <= 0) {
    player.health = Math.max(0, player.health - 3.1 * dt);
  }
  if (player.nearShelter && player.hunger > 35 && player.warmth > 40) {
    player.health = Math.min(PLAYER_CONFIG.maxHealth, player.health + PLAYER_CONFIG.shelterHealRatePerSec * dt);
  } else if (player.nearFire && player.hunger > 55 && player.warmth > 60) {
    player.health = Math.min(PLAYER_CONFIG.maxHealth, player.health + 0.85 * dt);
  }

  // Update drops & magnetic pickups
  const keptDrops = [];
  for (let i = 0; i < world.drops.length; i += 1) {
    const drop = world.drops[i];
    drop.life -= dt;
    drop.bob += dt * 4.5;
    drop.x += drop.vx * dt;
    drop.y += drop.vy * dt;
    drop.vx *= Math.max(0, 1 - dt * 6);
    drop.vy *= Math.max(0, 1 - dt * 6);

    const dx = player.x - drop.x;
    const dy = player.y - drop.y;
    const dist = Math.hypot(dx, dy);
    if (dist < PLAYER_CONFIG.pickupRadius) {
      drop.x += (dx / Math.max(1, dist)) * 270 * dt;
      drop.y += (dy / Math.max(1, dist)) * 270 * dt;
    }
    if (dist < player.radius + 14) {
      player.inventory[drop.resource] = (player.inventory[drop.resource] ?? 0) + drop.amount;
      world.audio.playPickup();
      const meta = RESOURCE_META[drop.resource];
      const itemLabel = drop.resource === 'berries' && drop.amount === 1 ? 'Berry' : meta ? meta.label : drop.resource;
      world.addFloatingText(
        player.x + (Math.random() - 0.5) * 20,
        player.y - 24,
        `+${drop.amount} ${itemLabel}`,
        meta ? meta.accent : '#ffffff',
      );
      continue;
    }
    if (drop.life > 0) keptDrops.push(drop);
  }
  world.drops = keptDrops;
}

function isBlockedForPlayer(world, x, y, r) {
  if (world.terrain.isWater(x, y, r - 3)) return true;
  for (let i = 0; i < world.terrain.nodes.length; i += 1) {
    const n = world.terrain.nodes[i];
    if (n.depleted || n.kind === 'berries') continue;
    if (Math.hypot(n.x - x, n.y - y) < n.radius * 0.72 + r) return true;
  }
  for (let i = 0; i < world.structures.length; i += 1) {
    const s = world.structures[i];
    if (s.kind === 'snare') continue;
    if (Math.hypot(s.x - x, s.y - y) < s.radius * 0.75 + r) return true;
  }
  return false;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function normalizeAngle(a) {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}
