// maze.js — seeded procedural maze generation and grid pathfinding.
// Recursive-backtracker carving, extra loops punched through walls so a
// wrong turn can be recovered from, and breadth-first search for routes.

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state ^= state << 13; state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
}

export const DIRS = [
  { x: 0, y: -1, name: "north" },
  { x: 1, y: 0, name: "east" },
  { x: 0, y: 1, name: "south" },
  { x: -1, y: 0, name: "west" },
];

export function generateMaze(cols, rows, seed, loopChance) {
  const rand = makeRng(seed);
  // walls[y][x] = [north, east, south, west] booleans
  const walls = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => [true, true, true, true]));
  const visited = Array.from({ length: rows }, () => new Array(cols).fill(false));
  const stack = [{ x: 0, y: rows - 1 }];
  visited[rows - 1][0] = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (let d = 0; d < 4; d++) {
      const nx = cur.x + DIRS[d].x, ny = cur.y + DIRS[d].y;
      if (nx >= 0 && ny >= 0 && nx < cols && ny < rows && !visited[ny][nx]) options.push(d);
    }
    if (!options.length) { stack.pop(); continue; }
    const d = options[Math.floor(rand() * options.length)];
    const nx = cur.x + DIRS[d].x, ny = cur.y + DIRS[d].y;
    walls[cur.y][cur.x][d] = false;
    walls[ny][nx][(d + 2) % 4] = false;
    visited[ny][nx] = true;
    stack.push({ x: nx, y: ny });
  }
  // Punch loops: a maze with cycles rewards route choice, not memory alone.
  let loops = 0;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    for (const d of [1, 2]) {
      const nx = x + DIRS[d].x, ny = y + DIRS[d].y;
      if (nx >= cols || ny >= rows) continue;
      if (walls[y][x][d] && rand() < loopChance) {
        walls[y][x][d] = false;
        walls[ny][nx][(d + 2) % 4] = false;
        loops++;
      }
    }
  }
  return { cols, rows, walls, loops, seed };
}

export function openNeighbours(maze, x, y) {
  const out = [];
  for (let d = 0; d < 4; d++) {
    if (maze.walls[y][x][d]) continue;
    const nx = x + DIRS[d].x, ny = y + DIRS[d].y;
    if (nx >= 0 && ny >= 0 && nx < maze.cols && ny < maze.rows) out.push({ x: nx, y: ny, dir: d });
  }
  return out;
}

export function bfsDistances(maze, sx, sy) {
  const dist = Array.from({ length: maze.rows }, () => new Array(maze.cols).fill(-1));
  const queue = [{ x: sx, y: sy }];
  dist[sy][sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const n of openNeighbours(maze, cur.x, cur.y)) {
      if (dist[n.y][n.x] === -1) { dist[n.y][n.x] = dist[cur.y][cur.x] + 1; queue.push(n); }
    }
  }
  return dist;
}

export function findPath(maze, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [];
  const prev = new Map();
  const key = (x, y) => y * maze.cols + x;
  const queue = [{ x: sx, y: sy }];
  prev.set(key(sx, sy), null);
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur.x === tx && cur.y === ty) break;
    for (const n of openNeighbours(maze, cur.x, cur.y)) {
      if (!prev.has(key(n.x, n.y))) { prev.set(key(n.x, n.y), cur); queue.push(n); }
    }
  }
  if (!prev.has(key(tx, ty))) return null;
  const path = [];
  let cur = { x: tx, y: ty };
  while (cur && !(cur.x === sx && cur.y === sy)) { path.push(cur); cur = prev.get(key(cur.x, cur.y)); }
  return path.reverse();
}

export function farthestCell(maze, sx, sy) {
  const dist = bfsDistances(maze, sx, sy);
  let best = { x: sx, y: sy, d: 0 };
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++)
    if (dist[y][x] > best.d) best = { x, y, d: dist[y][x] };
  return best;
}

export function shuffledCells(maze, rand) {
  const cells = [];
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) cells.push({ x, y });
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  return cells;
}

export function deadEnds(maze) {
  const ends = [];
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++)
    if (openNeighbours(maze, x, y).length === 1) ends.push({ x, y });
  return ends;
}
