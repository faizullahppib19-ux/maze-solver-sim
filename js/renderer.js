const Renderer = {
  mazeCanvas: null,
  mazeCtx: null,
  scopeCanvas: null,
  scopeCtx: null,

  init() {
    this.mazeCanvas = document.getElementById('mazeCanvas');
    this.mazeCtx = this.mazeCanvas.getContext('2d');
    this.scopeCanvas = document.getElementById('scopeCanvas');
    this.scopeCtx = this.scopeCanvas.getContext('2d');
  },

  drawMaze() {
    const ctx = this.mazeCtx;
    const N = CONFIG.GRID_SIZE;
    const cellPx = this.mazeCanvas.width / N;

    ctx.clearRect(0, 0, this.mazeCanvas.width, this.mazeCanvas.height);

    // 1. Grid tipis
    ctx.strokeStyle = '#f4f4f5';
    ctx.lineWidth = 1;
    for (let i = 0; i <= N; i++) {
      ctx.beginPath();
      ctx.moveTo(i * cellPx, 0);
      ctx.lineTo(i * cellPx, this.mazeCanvas.height);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, i * cellPx);
      ctx.lineTo(this.mazeCanvas.width, i * cellPx);
      ctx.stroke();
    }

    // 2. Area Start & Finish
    const s = MazeManager.start;
    ctx.fillStyle = '#dbeafe';
    ctx.fillRect(s.x * cellPx + 2, s.y * cellPx + 2, cellPx - 4, cellPx - 4);
    ctx.fillStyle = '#1d4ed8';
    ctx.font = 'bold 11px Inter, sans-serif';
    ctx.fillText('S', s.x * cellPx + 6, s.y * cellPx + 14);

    for (const g of MazeManager.getGoalCells()) {
      ctx.fillStyle = '#dcfce7';
      ctx.fillRect(g.x * cellPx + 2, g.y * cellPx + 2, cellPx - 4, cellPx - 4);
    }
    const g0 = MazeManager.finish;
    ctx.fillStyle = '#15803d';
    ctx.fillText('G', g0.x * cellPx + 6, g0.y * cellPx + 14);

    // 3. Nilai Flood-Fill
    if (AppState.showFlood) {
      ctx.fillStyle = '#a1a1aa';
      ctx.font = '10px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const val = MazeManager.floodValues[y][x];
          if (val < 999) {
            ctx.fillText(val, (x + 0.5) * cellPx, (y + 0.62) * cellPx);
          }
        }
      }
      ctx.textAlign = 'left';
    }

    // 4. Overlay Rute Terhitung (Hitung Rute)
    if (AppState.showRoute && AppState.calculatedRoute?.reachable) {
      const cells = AppState.calculatedRoute.cells;
      ctx.strokeStyle = 'rgba(37, 99, 235, 0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      cells.forEach((c, idx) => {
        const px = (c.x + 0.5) * cellPx;
        const py = (c.y + 0.5) * cellPx;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();

      ctx.fillStyle = '#2563eb';
      ctx.font = 'bold 9px JetBrains Mono, monospace';
      cells.forEach((c, idx) => {
        if (idx > 0 && idx < cells.length - 1) {
          ctx.fillText(idx, (c.x + 0.5) * cellPx + 3, (c.y + 0.5) * cellPx - 3);
        }
      });
    }

    // 5. Dinding Aktual (belum terpetakan = abu terang) & Dinding Terpetakan (hitam pekat)
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const x0 = x * cellPx;
        const y0 = y * cellPx;
        const x1 = x0 + cellPx;
        const y1 = y0 + cellPx;
        const act = MazeManager.actualWalls[y][x];
        const knw = MazeManager.knownWalls[y][x];

        const drawSeg = (bit, ax, ay, bx, by) => {
          if ((act & bit) === 0) return;
          ctx.strokeStyle = (knw & bit) ? '#18181b' : '#d4d4d8';
          ctx.lineWidth = (knw & bit) ? 3 : 2;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
        };

        drawSeg(1, x0, y0, x1, y0);
        drawSeg(2, x1, y0, x1, y1);
        drawSeg(4, x0, y1, x1, y1);
        drawSeg(8, x0, y0, x0, y1);
      }
    }

    // 6. Render Robot & Sinar 4 Sensor
    this.drawRobot(cellPx);
  },

  drawRobot(cellPx) {
    const ctx = this.mazeCtx;
    const r = RobotPhysics.state;
    const scale = cellPx / CONFIG.CELL_MM;
    const rx = r.x * scale;
    const ry = r.y * scale;

    // Sinar 4 Sensor (L, FL, FR, R)
    const s = SensorSystem.readings;
    const rays = [
      { angle: r.angle, dist: s.FL, offSide: 24, offFwd: 42 },
      { angle: r.angle, dist: s.FR, offSide: -24, offFwd: 42 },
      { angle: r.angle - Math.PI / 2, dist: s.L, offSide: 34, offFwd: 0 },
      { angle: r.angle + Math.PI / 2, dist: s.R, offSide: -34, offFwd: 0 }
    ];

    ctx.strokeStyle = 'rgba(220, 38, 38, 0.45)';
    ctx.lineWidth = 1.2;
    for (const ray of rays) {
      const sx = r.x + Math.cos(r.angle) * ray.offFwd + Math.sin(r.angle) * ray.offSide;
      const sy = r.y + Math.sin(r.angle) * ray.offFwd - Math.cos(r.angle) * ray.offSide;
      const ex = sx + Math.cos(ray.angle) * ray.dist;
      const ey = sy + Math.sin(ray.angle) * ray.dist;
      ctx.beginPath();
      ctx.moveTo(sx * scale, sy * scale);
      ctx.lineTo(ex * scale, ey * scale);
      ctx.stroke();
    }

    // Bodi Robot
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(r.angle);

    const w = CONFIG.ROBOT_LENGTH_MM * scale;
    const h = CONFIG.ROBOT_WIDTH_MM * scale;
    ctx.fillStyle = '#18181b';
    ctx.fillRect(-w / 2, -h / 2, w, h);

    // Indikator Beban (Payload) di atas sasis
    if (AppState.params.payloadG > 0) {
      const ratio = AppState.params.payloadG / 500;
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(-w * 0.25, -h * 0.28, w * 0.45 * Math.max(0.35, ratio), h * 0.56);
    }

    // Penunjuk arah depan robot
    ctx.fillStyle = '#3b82f6';
    ctx.fillRect(w / 2 - 4, -h / 2 + 2, 4, h - 4);
    ctx.restore();
  },

  drawScope() {
    const ctx = this.scopeCtx;
    const W = this.scopeCanvas.width;
    const H = this.scopeCanvas.height;
    ctx.clearRect(0, 0, W, H);

    // Garis tengah (0 error)
    ctx.strokeStyle = '#e4e4e7';
    ctx.beginPath();
    ctx.moveTo(0, H / 2);
    ctx.lineTo(W, H / 2);
    ctx.stroke();

    const data = AppState.telemetry;
    if (data.length < 2) return;

    // Kurva Kecepatan (Biru)
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    data.forEach((pt, i) => {
      const x = (i / 180) * W;
      const y = H - pt.speedRatio * (H - 12) - 6;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Kurva Error PID (Merah)
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    data.forEach((pt, i) => {
      const x = (i / 180) * W;
      const y = H / 2 - pt.errNorm * (H / 2 - 8);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  },

  renderMapThumbnail(wallsGrid, start, finish) {
    const c = document.createElement('canvas');
    c.width = 45;
    c.height = 45;
    const ctx = c.getContext('2d');
    const step = 3;

    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 45, 45);
    ctx.fillStyle = '#dbeafe';
    ctx.fillRect(start.x * step, start.y * step, step, step);
    ctx.fillStyle = '#dcfce7';
    ctx.fillRect(finish.x * step, finish.y * step, step * finish.size, step * finish.size);

    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 1;
    for (let y = 0; y < 15; y++) {
      for (let x = 0; x < 15; x++) {
        const w = wallsGrid[y][x];
        if (w & 1) { ctx.beginPath(); ctx.moveTo(x * step, y * step); ctx.lineTo((x + 1) * step, y * step); ctx.stroke(); }
        if (w & 2) { ctx.beginPath(); ctx.moveTo((x + 1) * step, y * step); ctx.lineTo((x + 1) * step, (y + 1) * step); ctx.stroke(); }
        if (w & 4) { ctx.beginPath(); ctx.moveTo(x * step, (y + 1) * step); ctx.lineTo((x + 1) * step, (y + 1) * step); ctx.stroke(); }
        if (w & 8) { ctx.beginPath(); ctx.moveTo(x * step, y * step); ctx.lineTo(x * step, (y + 1) * step); ctx.stroke(); }
      }
    }
    return c;
  }
};
