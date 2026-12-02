import { WORLD_CONFIG } from './config.js';
import { createRng, valueNoise2D } from './random.js';

export function generateFenland(seed = 2026) {
  const rng = createRng(seed);
  const { width, height, centerX, centerY } = WORLD_CONFIG;

  const ponds = [];
  const pondAngles = [0.45, 2.05, 3.65, 5.15];
  for (let i = 0; i < pondAngles.length; i += 1) {
    const angle = pondAngles[i] + rng.range(-0.22, 0.22);
    const dist = rng.range(380, 640);
    ponds.push({
      x: centerX + Math.cos(angle) * dist,
      y: centerY + Math.sin(angle) * dist,
      rx: rng.range(92, 142),
      ry: rng.range(64, 98),
      rot: rng.range(-0.4, 0.4),
      lilies: Array.from({ length: rng.int(4, 7) }, () => ({
        ox: rng.range(-0.55, 0.55),
        oy: rng.range(-0.55, 0.55),
        r: rng.range(5, 9),
        notch: rng.range(0, Math.PI * 2),
      })),
    });
  }

  const clearings = [
    { x: centerX, y: centerY, r: 175 },
    { x: centerX + 340, y: centerY - 210, r: 110 },
    { x: centerX - 360, y: centerY + 190, r: 115 },
  ];

  const isWater = (x, y, pad = 0) => {
    for (let i = 0; i < ponds.length; i += 1) {
      const p = ponds[i];
      const dx = x - p.x;
      const dy = y - p.y;
      const cos = Math.cos(-p.rot);
      const sin = Math.sin(-p.rot);
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;
      const rx = p.rx + pad;
      const ry = p.ry + pad;
      if ((lx * lx) / (rx * rx) + (ly * ly) / (ry * ry) < 1) return true;
    }
    return false;
  };

  const nodes = [];
  let nextId = 1;

  const tooClose = (x, y, minDist) => {
    for (let i = 0; i < nodes.length; i += 1) {
      const n = nodes[i];
      const dx = n.x - x;
      const dy = n.y - y;
      if (dx * dx + dy * dy < (n.radius + minDist) * (n.radius + minDist)) return true;
    }
    return false;
  };

  const placeNode = (kind, x, y, extra = {}) => {
    const base = {
      id: nextId++,
      kind,
      x,
      y,
      shake: 0,
      depleted: false,
      regrowTimer: 0,
      swayPhase: rng.range(0, Math.PI * 2),
      scale: rng.range(0.88, 1.18),
      ...extra,
    };
    nodes.push(base);
    return base;
  };

  // Curated ring near the spawn clearing so the player always has immediate survival resources.
  const starterNodes = [
    { kind: 'spruce', dx: -155, dy: -98 },
    { kind: 'spruce', dx: 165, dy: -118 },
    { kind: 'resin_pine', dx: -190, dy: 96 },
    { kind: 'flint', dx: 175, dy: 82 },
    { kind: 'flint', dx: -95, dy: 168 },
    { kind: 'berries', dx: 115, dy: -145 },
    { kind: 'berries', dx: -140, dy: 12 },
    { kind: 'birch', dx: 215, dy: -18 },
  ];

  for (const s of starterNodes) {
    const x = centerX + s.dx;
    const y = centerY + s.dy;
    if (s.kind === 'spruce' || s.kind === 'birch' || s.kind === 'resin_pine') {
      placeNode(s.kind, x, y, {
        radius: 21,
        hp: 45,
        maxHp: 45,
        yields: s.kind === 'resin_pine' ? { timber: 2, resin: 2 } : { timber: 3 },
      });
    } else if (s.kind === 'flint') {
      placeNode('flint', x, y, {
        radius: 20,
        hp: 50,
        maxHp: 50,
        yields: { flint: 3 },
      });
    } else {
      placeNode('berries', x, y, {
        radius: 16,
        hp: 20,
        maxHp: 20,
        yields: { berries: 3 },
      });
    }
  }

  // Scatter procedural fenland wilderness across the map.
  const specs = [
    { kind: 'spruce', count: 84, radius: 22, hp: 45, yields: { timber: 3 } },
    { kind: 'birch', count: 38, radius: 19, hp: 40, yields: { timber: 2 } },
    { kind: 'resin_pine', count: 28, radius: 22, hp: 50, yields: { timber: 2, resin: 2 } },
    { kind: 'flint', count: 44, radius: 20, hp: 55, yields: { flint: 3 } },
    { kind: 'berries', count: 42, radius: 15, hp: 20, yields: { berries: 3 } },
  ];

  for (const spec of specs) {
    let attempts = 0;
    let placed = 0;
    while (placed < spec.count && attempts < spec.count * 12) {
      attempts += 1;
      const x = rng.range(90, width - 90);
      const y = rng.range(90, height - 90);
      if (Math.hypot(x - centerX, y - centerY) < 195) continue;
      if (isWater(x, y, spec.radius + 16)) continue;
      const n = valueNoise2D(x * 0.004, y * 0.004, seed);
      if (spec.kind === 'spruce' && n < 0.34) continue;
      if (spec.kind === 'flint' && n > 0.66) continue;
      if (tooClose(x, y, spec.radius + 26)) continue;
      placeNode(spec.kind, x, y, {
        radius: spec.radius,
        hp: spec.hp,
        maxHp: spec.hp,
        yields: { ...spec.yields },
      });
      placed += 1;
    }
  }

  // Ground details (pebbles, wildflowers, grass tufts, mossy fallen logs).
  const props = [];
  for (let i = 0; i < 420; i += 1) {
    const x = rng.range(40, width - 40);
    const y = rng.range(40, height - 40);
    if (isWater(x, y, 8)) continue;
    props.push({
      kind: rng.pick(['tuft', 'tuft', 'tuft', 'flower', 'pebble', 'moss']),
      x,
      y,
      size: rng.range(4, 11),
      color: rng.pick(['#e6d57a', '#d7e2ec', '#c58be0', '#5a8254']),
      angle: rng.range(0, Math.PI * 2),
    });
  }

  return { width, height, ponds, clearings, nodes, props, isWater };
}

export function updateResourceRegrowth(terrain, dt) {
  for (let i = 0; i < terrain.nodes.length; i += 1) {
    const node = terrain.nodes[i];
    if (node.shake > 0) {
      node.shake = Math.max(0, node.shake - dt * 5.2);
    }
    if (node.depleted) {
      node.regrowTimer -= dt;
      if (node.regrowTimer <= 0) {
        node.depleted = false;
        node.hp = node.maxHp;
      }
    }
  }
}
