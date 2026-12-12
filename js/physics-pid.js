const RobotPhysics = {
  state: {
    x: 90,
    y: 2610,
    angle: -Math.PI / 2,
    dir: 0,
    speed: 0,
    angularVel: 0,
    integralErr: 0,
    prevErr: 0,
    targetCell: null,
    phase: 'move' // 'move' | 'pivot_turn'
  },

  resetToStart() {
    const s = MazeManager.start;
    const C = CONFIG.CELL_MM;
    this.state = {
      x: (s.x + 0.5) * C,
      y: (s.y + 0.5) * C,
      angle: CONFIG.DIR_VECTORS[s.dir].angle,
      dir: s.dir,
      speed: 0,
      angularVel: 0,
      integralErr: 0,
      prevErr: 0,
      targetCell: { x: s.x, y: s.y },
      phase: 'move'
    };
    AppState.simTime = 0;
    AppState.maxOvershootDeg = 0;
    AppState.telemetry = [];
    SensorSystem.update(this.state);
  },

  normalizeAngle(a) {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  },

  chooseNextCell(cx, cy) {
    const walls = MazeManager.knownWalls[cy][cx];
    const flood = MazeManager.floodValues;
    const dirBits = [1, 2, 4, 8];
    let bestDir = this.state.dir;
    let bestScore = Infinity;

    for (let d = 0; d < 4; d++) {
      if ((walls & dirBits[d]) !== 0) continue;
      const nx = cx + CONFIG.DIR_VECTORS[d].dx;
      const ny = cy + CONFIG.DIR_VECTORS[d].dy;
      if (nx < 0 || ny < 0 || nx >= CONFIG.GRID_SIZE || ny >= CONFIG.GRID_SIZE) continue;

      // Prioritaskan lurus jika nilai flood-fill sama
      const turnBias = d === this.state.dir ? 0 : 0.15;
      const score = flood[ny][nx] + turnBias;
      if (score < bestScore) {
        bestScore = score;
        bestDir = d;
      }
    }

    const vec = CONFIG.DIR_VECTORS[bestDir];
    return {
      x: cx + vec.dx,
      y: cy + vec.dy,
      dir: bestDir
    };
  },

  step(dt) {
    const s = this.state;
    const { payloadG, targetSpeed, accel, turnMode, kp, ki, kd } = AppState.params;

    // Faktor inersia & massa akibat beban tambahan (Payload)
    const massRatio = (CONFIG.BASE_MASS_G + payloadG) / CONFIG.BASE_MASS_G;
    const effAccel = accel / massRatio;
    const inertiaDamping = 1 / Math.sqrt(massRatio);

    const cx = Math.floor(s.x / CONFIG.CELL_MM);
    const cy = Math.floor(s.y / CONFIG.CELL_MM);

    // Cek apakah sudah sampai Finish
    if (MazeManager.isGoalCell(cx, cy)) {
      const centerDist = Math.hypot(
        s.x - (cx + 0.5) * CONFIG.CELL_MM,
        s.y - (cy + 0.5) * CONFIG.CELL_MM
      );
      if (centerDist < 24) {
        return { finished: true };
      }
    }

    if (!s.targetCell) s.targetCell = { x: cx, y: cy };

    const targetX = (s.targetCell.x + 0.5) * CONFIG.CELL_MM;
    const targetY = (s.targetCell.y + 0.5) * CONFIG.CELL_MM;
    const distToTarget = Math.hypot(targetX - s.x, targetY - s.y);

    // Pilih sel berikutnya saat mendekati pusat sel target
    if (distToTarget < 16 && s.phase === 'move') {
      const next = this.chooseNextCell(s.targetCell.x, s.targetCell.y);
      const isTurn = next.dir !== s.dir;
      s.targetCell = { x: next.x, y: next.y };
      s.dir = next.dir;
      if (isTurn && turnMode === 'pivot') {
        s.phase = 'pivot_turn';
      }
    }

    const desiredAngle = s.phase === 'pivot_turn'
      ? CONFIG.DIR_VECTORS[s.dir].angle
      : Math.atan2(
          (s.targetCell.y + 0.5) * CONFIG.CELL_MM - s.y,
          (s.targetCell.x + 0.5) * CONFIG.CELL_MM - s.x
        );

    // Koreksi Wall-Centering menggunakan Sensor Kiri (L) & Kanan (R)
    let wallCenterOffset = 0;
    if (s.phase === 'move' && SensorSystem.readings.L < 105 && SensorSystem.readings.R < 105) {
      wallCenterOffset = (SensorSystem.readings.R - SensorSystem.readings.L) * 0.0025;
    }

    // Perhitungan PID Sudut + Efek Inersia Beban
    const angleErr = this.normalizeAngle(desiredAngle + wallCenterOffset - s.angle);
    s.integralErr = Math.max(-1.5, Math.min(1.5, s.integralErr + angleErr * dt));
    const derivativeErr = (angleErr - s.prevErr) / dt;
    s.prevErr = angleErr;

    const pidTorque = (kp * angleErr + ki * s.integralErr + kd * derivativeErr) * inertiaDamping;

    // Inersia sudut menyebabkan overshoot saat beban berat & Kd rendah
    const angularInertia = 0.82 + 0.12 * (massRatio - 1);
    s.angularVel = s.angularVel * angularInertia + pidTorque * (1 - angularInertia) * 14;
    s.angle = this.normalizeAngle(s.angle + s.angularVel * dt);

    // Catat Max Overshoot (derajat)
    const overshootDeg = Math.abs((angleErr * 180) / Math.PI);
    if (overshootDeg > AppState.maxOvershootDeg && Math.abs(s.angularVel) > 0.3) {
      AppState.maxOvershootDeg = overshootDeg;
    }

    // Kontrol Kecepatan Linear berdasarkan Mode Belok
    let desiredVel = targetSpeed;
    if (s.phase === 'pivot_turn') {
      desiredVel = 0;
      if (Math.abs(angleErr) < 0.05 && Math.abs(s.angularVel) < 0.4) {
        s.phase = 'move';
      }
    } else if (turnMode === 'smooth') {
      // U-Turn / Melengkung mempertahankan kecepatan 65% saat berbelok
      desiredVel = targetSpeed * Math.max(0.65, 1 - Math.abs(angleErr) * 0.35);
    }

    if (s.speed < desiredVel) {
      s.speed = Math.min(desiredVel, s.speed + effAccel * dt);
    } else {
      s.speed = Math.max(desiredVel, s.speed - effAccel * 1.35 * dt);
    }

    s.x += Math.cos(s.angle) * s.speed * dt;
    s.y += Math.sin(s.angle) * s.speed * dt;

    SensorSystem.update(s);
    AppState.simTime += dt;

    // Simpan buffer grafik telemetri
    AppState.telemetry.push({
      t: AppState.simTime,
      speedRatio: s.speed / 1000,
      errNorm: Math.max(-1, Math.min(1, angleErr / (Math.PI / 2)))
    });
    if (AppState.telemetry.length > 180) AppState.telemetry.shift();

    return { finished: false };
  }
};
