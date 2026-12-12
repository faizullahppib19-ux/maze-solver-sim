const SensorSystem = {
  readings: {
    L: 90,
    FL: 180,
    FR: 180,
    R: 90
  },

  // Raycasting jarak dari posisi sensor terhadap segmen dinding 15x15
  castRay(xMm, yMm, angleRad) {
    const N = CONFIG.GRID_SIZE;
    const C = CONFIG.CELL_MM;
    const step = 4; // resolusi 4 mm
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);

    for (let d = 0; d <= CONFIG.SENSOR_MAX_MM; d += step) {
      const px = xMm + cos * d;
      const py = yMm + sin * d;

      const cx = Math.floor(px / C);
      const cy = Math.floor(py / C);
      if (cx < 0 || cy < 0 || cx >= N || cy >= N) return d;

      const localX = px - cx * C;
      const localY = py - cy * C;
      const walls = MazeManager.actualWalls[cy][cx];
      const halfWall = CONFIG.WALL_THICK_MM / 2;

      if ((walls & 1) && localY <= halfWall) return d;
      if ((walls & 4) && localY >= C - halfWall) return d;
      if ((walls & 8) && localX <= halfWall) return d;
      if ((walls & 2) && localX >= C - halfWall) return d;
    }
    return CONFIG.SENSOR_MAX_MM;
  },

  update(robot) {
    const cos = Math.cos(robot.angle);
    const sin = Math.sin(robot.angle);
    const fwdOffset = 42;
    const sideOffset = 24;

    // 2 Sensor Depan (FL & FR)
    const flX = robot.x + cos * fwdOffset + sin * sideOffset;
    const flY = robot.y + sin * fwdOffset - cos * sideOffset;
    const frX = robot.x + cos * fwdOffset - sin * sideOffset;
    const frY = robot.y + sin * fwdOffset + cos * sideOffset;

    // 1 Sensor Kiri (L) & 1 Sensor Kanan (R)
    const lX = robot.x + sin * 34;
    const lY = robot.y - cos * 34;
    const rX = robot.x - sin * 34;
    const rY = robot.y + cos * 34;

    this.readings.FL = Math.round(this.castRay(flX, flY, robot.angle));
    this.readings.FR = Math.round(this.castRay(frX, frY, robot.angle));
    this.readings.L  = Math.round(this.castRay(lX, lY, robot.angle - Math.PI / 2));
    this.readings.R  = Math.round(this.castRay(rX, rY, robot.angle + Math.PI / 2));

    this.mapWallsFromSensors(robot);
    return this.readings;
  },

 mapWallsFromSensors(robot) {
    const C = CONFIG.CELL_MM;
    const N = CONFIG.GRID_SIZE;
    const cx = Math.floor(robot.x / C);
    const cy = Math.floor(robot.y / C);
    if (cx < 0 || cy < 0 || cx >= N || cy >= N) return;

    const dir = robot.dir;
    const vec = CONFIG.DIR_VECTORS[dir];
    const frontBit = [1, 2, 4, 8][dir];
    const leftBit  = [8, 1, 2, 4][dir];
    const rightBit = [2, 4, 8, 1][dir];

    let updated = false;

    // 1. Deteksi Tembok Depan (bisa mendeteksi di sel saat ini maupun 1-2 sel di depan)
    const frontAvg = (this.readings.FL + this.readings.FR) / 2;
    if (frontAvg < CONFIG.SENSOR_MAX_MM - 10) {
      // Hitung titik pantul tembok di depan robot
      const hitDist = frontAvg + 42; // 42mm = offset sensor dari pusat robot
      const hitX = robot.x + Math.cos(robot.angle) * hitDist;
      const hitY = robot.y + Math.sin(robot.angle) * hitDist;

      // Sel tepat sebelum tembok tersebut
      const wallCellX = Math.floor((hitX - vec.dx * 10) / C);
      const wallCellY = Math.floor((hitY - vec.dy * 10) / C);

      if (wallCellX >= 0 && wallCellY >= 0 && wallCellX < N && wallCellY < N) {
        if ((MazeManager.knownWalls[wallCellY][wallCellX] & frontBit) === 0) {
          MazeManager.setWall(MazeManager.knownWalls, wallCellX, wallCellY, frontBit, true);
          updated = true;
        }
      }
    }

    // 2. Deteksi Tembok Kiri (L) & Kanan (R) pada sel saat ini
    if (this.readings.L < 120 && (MazeManager.knownWalls[cy][cx] & leftBit) === 0) {
      MazeManager.setWall(MazeManager.knownWalls, cx, cy, leftBit, true);
      updated = true;
    }
    if (this.readings.R < 120 && (MazeManager.knownWalls[cy][cx] & rightBit) === 0) {
      MazeManager.setWall(MazeManager.knownWalls, cx, cy, rightBit, true);
      updated = true;
    }

    if (updated) {
      MazeManager.computeFloodFill(MazeManager.knownWalls);
    }
  };
