const MazeManager = {
  // Bitmask dinding tiap sel: 1=Utara, 2=Timur, 4=Selatan, 8=Barat
  actualWalls: [],
  knownWalls: [],
  floodValues: [],
  start: { x: 0, y: 14, dir: 0 },
  finish: { x: 7, y: 7, size: 2 }, // Default tengah 2x2: (7,7),(8,7),(7,8),(8,8)

  init() {
    this.loadPreset('classic');
  },

  createEmptyGrid(fillValue = 0) {
    return Array.from({ length: CONFIG.GRID_SIZE }, () =>
      Array(CONFIG.GRID_SIZE).fill(fillValue)
    );
  },

  applyOuterBorder(grid) {
    const N = CONFIG.GRID_SIZE;
    for (let i = 0; i < N; i++) {
      grid[0][i] |= 1;       // Tembok Utara
      grid[N - 1][i] |= 4;   // Tembok Selatan
      grid[i][0] |= 8;       // Tembok Barat
      grid[i][N - 1] |= 2;   // Tembok Timur
    }
  },

  setWall(grid, x, y, dirBit, hasWall) {
    const N = CONFIG.GRID_SIZE;
    if (x < 0 || y < 0 || x >= N || y >= N) return;

    const opposite = { 1: [0, -1, 4], 2: [1, 0, 8], 4: [0, 1, 1], 8: [-1, 0, 2] };
    const [dx, dy, oppBit] = opposite[dirBit];
    const nx = x + dx;
    const ny = y + dy;

    if (hasWall) {
      grid[y][x] |= dirBit;
      if (nx >= 0 && ny >= 0 && nx < N && ny < N) grid[ny][nx] |= oppBit;
    } else {
      // Cegah menghapus tembok keliling luar arena
      if ((y === 0 && dirBit === 1) || (y === N - 1 && dirBit === 4) ||
          (x === 0 && dirBit === 8) || (x === N - 1 && dirBit === 2)) return;
      grid[y][x] &= ~dirBit;
      if (nx >= 0 && ny >= 0 && nx < N && ny < N) grid[ny][nx] &= ~oppBit;
    }
  },

  toggleWall(x, y, dirBit) {
    const currentlyHas = (this.actualWalls[y][x] & dirBit) !== 0;
    this.setWall(this.actualWalls, x, y, dirBit, !currentlyHas);
    this.syncKnownWallsIfFastRun();
  },

  resetKnownWalls() {
    this.knownWalls = this.createEmptyGrid(0);
    this.applyOuterBorder(this.knownWalls);
    if (AppState.runMode === 'fastrun') {
      this.knownWalls = this.actualWalls.map(row => [...row]);
    }
    this.computeFloodFill(this.knownWalls);
  },

  syncKnownWallsIfFastRun() {
    if (AppState.runMode === 'fastrun') {
      this.knownWalls = this.actualWalls.map(row => [...row]);
    }
    this.computeFloodFill(this.knownWalls);
  },

  getGoalCells() {
    const cells = [];
    for (let dy = 0; dy < this.finish.size; dy++) {
      for (let dx = 0; dx < this.finish.size; dx++) {
        const gx = Math.min(CONFIG.GRID_SIZE - 1, this.finish.x + dx);
        const gy = Math.min(CONFIG.GRID_SIZE - 1, this.finish.y + dy);
        cells.push({ x: gx, y: gy });
      }
    }
    return cells;
  },

  isGoalCell(x, y) {
    return this.getGoalCells().some(c => c.x === x && c.y === y);
  },

  computeFloodFill(wallGrid) {
    const N = CONFIG.GRID_SIZE;
    const dist = this.createEmptyGrid(999);
    const queue = [];

    for (const g of this.getGoalCells()) {
      dist[g.y][g.x] = 0;
      queue.push(g);
    }

    const dirs = [
      { bit: 1, dx: 0, dy: -1 },
      { bit: 2, dx: 1, dy: 0 },
      { bit: 4, dx: 0, dy: 1 },
      { bit: 8, dx: -1, dy: 0 }
    ];

    while (queue.length > 0) {
      const { x, y } = queue.shift();
      const d = dist[y][x];
      for (const dir of dirs) {
        if ((wallGrid[y][x] & dir.bit) === 0) {
          const nx = x + dir.dx;
          const ny = y + dir.dy;
          if (nx >= 0 && ny >= 0 && nx < N && ny < N && dist[ny][nx] > d + 1) {
            dist[ny][nx] = d + 1;
            queue.push({ x: nx, y: ny });
          }
        }
      }
    }
    this.floodValues = dist;
    return dist;
  },

  loadPreset(name) {
    const N = CONFIG.GRID_SIZE;
    this.actualWalls = this.createEmptyGrid(0);
    this.applyOuterBorder(this.actualWalls);
    this.start = { x: 0, y: 14, dir: 0 };
    this.finish = { x: 7, y: 7, size: 2 };

    if (name === 'classic') {
      // Lorong klasik dengan beberapa jebakan buntu
      this.setWall(this.actualWalls, 0, 14, 2, true);
      for (let y = 3; y < 14; y++) this.setWall(this.actualWalls, 1, y, 2, true);
      for (let x = 2; x < 12; x++) this.setWall(this.actualWalls, x, 2, 4, true);
      for (let y = 3; y < 12; y++) this.setWall(this.actualWalls, 12, y, 2, true);
      for (let x = 4; x < 12; x++) this.setWall(this.actualWalls, x, 12, 4, true);
      for (let y = 5; y < 11; y++) this.setWall(this.actualWalls, 3, y, 2, true);
      for (let x = 5; x < 10; x++) this.setWall(this.actualWalls, x, 5, 1, true);
      this.setWall(this.actualWalls, 6, 7, 8, true);
      this.setWall(this.actualWalls, 6, 8, 8, true);
    } else if (name === 'zigzag') {
      for (let y = 1; y < N - 1; y++) {
        if (y % 2 === 1) {
          for (let x = 0; x < N - 2; x++) this.setWall(this.actualWalls, x, y, 4, true);
        } else {
          for (let x = 2; x < N; x++) this.setWall(this.actualWalls, x, y, 4, true);
        }
      }
    } else if (name === 'open') {
      this.setWall(this.actualWalls, 6, 7, 8, true);
      this.setWall(this.actualWalls, 8, 8, 2, true);
    }
    this.resetKnownWalls();
  }
};
