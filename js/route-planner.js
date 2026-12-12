const RoutePlanner = {
  calculate(criteria = 'fastest') {
    const N = CONFIG.GRID_SIZE;
    const start = MazeManager.start;
    const walls = MazeManager.actualWalls;

    // Dijkstra berbasis state (x, y, dir) agar bisa menghitung biaya belokan 90° & 180°
    const dist = Array.from({ length: N }, () =>
      Array.from({ length: N }, () => [Infinity, Infinity, Infinity, Infinity])
    );
    const parent = Array.from({ length: N }, () =>
      Array.from({ length: N }, () => [null, null, null, null])
    );

    const turnPenalty = criteria === 'fastest' ? 1.8 : 0.05;
    dist[start.y][start.x][start.dir] = 0;
    const pq = [{ x: start.x, y: start.y, dir: start.dir, cost: 0 }];

    const dirBits = [1, 2, 4, 8];
    let bestGoalState = null;

    while (pq.length > 0) {
      pq.sort((a, b) => a.cost - b.cost);
      const curr = pq.shift();
      if (curr.cost > dist[curr.y][curr.x][curr.dir]) continue;

      if (MazeManager.isGoalCell(curr.x, curr.y)) {
        bestGoalState = curr;
        break;
      }

      for (let nextDir = 0; nextDir < 4; nextDir++) {
        if ((walls[curr.y][curr.x] & dirBits[nextDir]) !== 0) continue;

        const vec = CONFIG.DIR_VECTORS[nextDir];
        const nx = curr.x + vec.dx;
        const ny = curr.y + vec.dy;
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;

        const diff = Math.abs(nextDir - curr.dir);
        const turns = diff === 3 ? 1 : diff; // 0 = lurus, 1 = 90°, 2 = 180°
        const stepCost = 1 + turns * turnPenalty;

        if (curr.cost + stepCost < dist[ny][nx][nextDir]) {
          dist[ny][nx][nextDir] = curr.cost + stepCost;
          parent[ny][nx][nextDir] = curr;
          pq.push({ x: nx, y: ny, dir: nextDir, cost: curr.cost + stepCost });
        }
      }
    }

    if (!bestGoalState) {
      AppState.calculatedRoute = { reachable: false };
      return AppState.calculatedRoute;
    }

    // Rekonstruksi jalur
    const cells = [];
    let node = bestGoalState;
    while (node) {
      cells.unshift({ x: node.x, y: node.y, dir: node.dir });
      node = parent[node.y][node.x][node.dir];
    }

    // Hitung jumlah belokan & instruksi Turn-by-Turn
    let turns90 = 0;
    let turns180 = 0;
    const instructions = [];
    for (let i = 1; i < cells.length; i++) {
      const prevDir = cells[i - 1].dir;
      const curDir = cells[i].dir;
      const delta = (curDir - prevDir + 4) % 4;
      if (delta === 0) instructions.push('Lurus');
      else if (delta === 1) { turns90++; instructions.push('Kanan 90°'); }
      else if (delta === 3) { turns90++; instructions.push('Kiri 90°'); }
      else if (delta === 2) { turns180++; instructions.push('U-Turn 180°'); }
    }

    const stepCount = cells.length - 1;
    const distanceMm = stepCount * CONFIG.CELL_MM;
    const estTimeSec = this.estimatePhysicsTime(distanceMm, turns90, turns180);

    AppState.calculatedRoute = {
      reachable: true,
      cells,
      stepCount,
      distanceMm,
      turns90,
      turns180,
      estTimeSec,
      instructions
    };
    return AppState.calculatedRoute;
  },

  estimatePhysicsTime(distanceMm, turns90, turns180) {
    const { payloadG, targetSpeed, accel, turnMode } = AppState.params;
    const massFactor = (CONFIG.BASE_MASS_G + payloadG) / CONFIG.BASE_MASS_G;
    const effectiveAccel = accel / massFactor;

    // Waktu tempuh gerak lurus dengan profil trapesium kecepatan
    const accelTime = targetSpeed / effectiveAccel;
    const accelDist = 0.5 * effectiveAccel * accelTime * accelTime;
    let straightTime = 0;

    if (distanceMm < 2 * accelDist) {
      straightTime = 2 * Math.sqrt(distanceMm / effectiveAccel);
    } else {
      straightTime = 2 * accelTime + (distanceMm - 2 * accelDist) / targetSpeed;
    }

    // Penalti waktu belok berdasarkan mode belok & inersia beban
    const singleTurnPenalty = turnMode === 'pivot'
      ? (0.28 * Math.sqrt(massFactor))
      : (0.11 * Math.sqrt(massFactor));

    return straightTime + turns90 * singleTurnPenalty + turns180 * (singleTurnPenalty * 1.85);
  }
};
