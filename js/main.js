document.addEventListener('DOMContentLoaded', () => {
  MazeManager.init();
  StorageManager.init();
  Renderer.init();
  RobotPhysics.resetToStart();

  const updateRoutePanel = () => {
    const criteria = document.getElementById('routeCriteriaSelect').value;
    const res = RoutePlanner.calculate(criteria);
    const badge = document.getElementById('routeStatusBadge');

    if (!res.reachable) {
      badge.textContent = 'TERBLOKIR';
      badge.classList.add('blocked');
      document.getElementById('routeSteps').textContent = '∞';
      document.getElementById('routeDist').textContent = '--';
      document.getElementById('routeTurns').textContent = '--';
      document.getElementById('routeEstTime').textContent = '--';
      document.getElementById('routeSequenceBox').textContent = 'Tidak ada jalur dari Start menuju Finish.';
      return;
    }

    badge.textContent = 'TERHUBUNG';
    badge.classList.remove('blocked');
    document.getElementById('routeSteps').textContent = `${res.stepCount} sel`;
    document.getElementById('routeDist').textContent = `${(res.distanceMm / 1000).toFixed(2)} m`;
    document.getElementById('routeTurns').textContent = `${res.turns90}×90° | ${res.turns180}×180°`;
    document.getElementById('routeEstTime').textContent = `${res.estTimeSec.toFixed(2)} s`;
    document.getElementById('routeSequenceBox').textContent = res.instructions.join(' → ') || 'Sudah di Finish';
  };

  const renderMapLibrary = () => {
    const list = document.getElementById('mapLibraryList');
    document.getElementById('savedMapCount').textContent = `${StorageManager.savedMaps.length} peta`;
    list.innerHTML = '';

    if (StorageManager.savedMaps.length === 0) {
      list.innerHTML = '<div class="empty-row" style="padding:10px;">Belum ada peta tersimpan.</div>';
      return;
    }

    StorageManager.savedMaps.forEach((m) => {
      const row = document.createElement('div');
      row.className = 'map-item';
      const thumb = Renderer.renderMapThumbnail(m.walls, m.start, m.finish);

      const info = document.createElement('div');
      info.className = 'map-item-info';
      info.innerHTML = `<strong>${m.name}</strong><span>${m.steps >= 0 ? m.steps + ' langkah' : 'Terblokir'} • ${m.createdAt}</span>`;

      const actions = document.createElement('div');
      actions.className = 'map-item-actions';

      const btnLoad = document.createElement('button');
      btnLoad.className = 'btn small';
      btnLoad.textContent = 'Muat';
      btnLoad.onclick = () => {
        StorageManager.loadMapById(m.id);
        updateRoutePanel();
      };

      const btnDel = document.createElement('button');
      btnDel.className = 'btn small';
      btnDel.textContent = 'Hapus';
      btnDel.onclick = () => {
        StorageManager.deleteMapById(m.id);
        renderMapLibrary();
      };

      actions.append(btnLoad, btnDel);
      row.append(thumb, info, actions);
      list.appendChild(row);
    });
  };

  const renderHistoryTable = () => {
    const tbody = document.getElementById('historyTableBody');
    if (AppState.runHistory.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="empty-row">Belum ada riwayat selesai.</td></tr>';
      return;
    }
    tbody.innerHTML = AppState.runHistory.map((r, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>${r.time}s</td>
        <td>${r.payload}g</td>
        <td>${r.turnMode === 'pivot' ? 'Pivot' : 'U-Turn'}</td>
        <td>${r.overshoot}°</td>
      </tr>
    `).join('');
  };

  // Interaksi Klik Editor pada Canvas 15x15
  const canvas = document.getElementById('mazeCanvas');
  canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const px = (e.clientX - rect.left) * scaleX;
    const py = (e.clientY - rect.top) * scaleY;

    const cellPx = canvas.width / CONFIG.GRID_SIZE;
    const cx = Math.floor(px / cellPx);
    const cy = Math.floor(py / cellPx);
    if (cx < 0 || cy < 0 || cx >= CONFIG.GRID_SIZE || cy >= CONFIG.GRID_SIZE) return;

    if (AppState.editorTool === 'start') {
      MazeManager.start.x = cx;
      MazeManager.start.y = cy;
      RobotPhysics.resetToStart();
    } else if (AppState.editorTool === 'finish') {
      MazeManager.finish.x = cx;
      MazeManager.finish.y = cy;
      MazeManager.computeFloodFill(MazeManager.knownWalls);
    } else {
      // Deteksi sisi dinding terdekat dalam sel
      const lx = (px % cellPx) / cellPx;
      const ly = (py % cellPx) / cellPx;
      const dists = [
        { bit: 1, d: ly },
        { bit: 2, d: 1 - lx },
        { bit: 4, d: 1 - ly },
        { bit: 8, d: lx }
      ];
      dists.sort((a, b) => a.d - b.d);
      MazeManager.toggleWall(cx, cy, dists[0].bit);
    }
    updateRoutePanel();
  });

  // Toolbar Editor & Preset
  document.querySelectorAll('.tool-btn').forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      AppState.editorTool = btn.dataset.tool;
    };
  });

  document.getElementById('startDirSelect').onchange = (e) => {
    MazeManager.start.dir = Number(e.target.value);
    RobotPhysics.resetToStart();
  };

  document.getElementById('goalSizeSelect').onchange = (e) => {
    MazeManager.finish.size = Number(e.target.value);
    MazeManager.computeFloodFill(MazeManager.knownWalls);
    updateRoutePanel();
  };

  document.getElementById('presetSelect').onchange = (e) => {
    MazeManager.loadPreset(e.target.value);
    RobotPhysics.resetToStart();
    updateRoutePanel();
  };

  // Simpan Peta & Hitung Rute
  document.getElementById('btnSaveMapTop').onclick = () => {
    const name = document.getElementById('mapNameInput').value;
    StorageManager.saveCurrentMap(name);
    renderMapLibrary();
  };

  document.getElementById('btnCalcRoute').onclick = updateRoutePanel;
  document.getElementById('routeCriteriaSelect').onchange = updateRoutePanel;

  document.getElementById('chkShowFlood').onchange = (e) => { AppState.showFlood = e.target.checked; };
  document.getElementById('chkShowRoute').onchange = (e) => { AppState.showRoute = e.target.checked; };

  // Kontrol Simulasi
document.getElementById('btnStart').onclick = () => {
    AppState.runMode = document.getElementById('runModeSelect').value;
    MazeManager.syncKnownWallsIfFastRun();
    SensorSystem.update(RobotPhysics.state); // <-- Tambahkan baris ini
    AppState.isRunning = true;
    AppState.isPaused = false;
    document.getElementById('simStatus').textContent = 'BERJALAN';
  };
  
  document.getElementById('btnPause').onclick = () => {
    AppState.isPaused = !AppState.isPaused;
    document.getElementById('simStatus').textContent = AppState.isPaused ? 'JEDA' : 'BERJALAN';
  };

  document.getElementById('btnResetRobot').onclick = () => {
    AppState.isRunning = false;
    AppState.isPaused = false;
    MazeManager.resetKnownWalls();
    RobotPhysics.resetToStart();
    document.getElementById('simStatus').textContent = 'SIAP';
  };

  // Kontrol Beban, Kecepatan, Mode Belok & PID
  const bindSlider = (id, labelId, key, formatFn) => {
    document.getElementById(id).oninput = (e) => {
      const val = parseFloat(e.target.value);
      AppState.params[key] = val;
      document.getElementById(labelId).textContent = formatFn(val);
      if (key === 'payloadG') {
        document.getElementById('totalMassLabel').textContent = `Total: ${CONFIG.BASE_MASS_G + val} g`;
      }
      updateRoutePanel();
    };
  };

  bindSlider('rngPayload', 'lblPayload', 'payloadG', v => `${v} g`);
  bindSlider('rngSpeed', 'lblSpeed', 'targetSpeed', v => `${v} mm/s`);
  bindSlider('rngAccel', 'lblAccel', 'accel', v => `${v} mm/s²`);
  bindSlider('rngKp', 'lblKp', 'kp', v => v.toFixed(2));
  bindSlider('rngKi', 'lblKi', 'ki', v => v.toFixed(2));
  bindSlider('rngKd', 'lblKd', 'kd', v => v.toFixed(2));

  document.querySelectorAll('.seg-btn').forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      AppState.params.turnMode = btn.dataset.turn;
      updateRoutePanel();
    };
  });

  // Auto-Tune Kd sesuai penambahan beban untuk meredam inersia
  document.getElementById('btnAutoTune').onclick = () => {
    const ratio = (CONFIG.BASE_MASS_G + AppState.params.payloadG) / CONFIG.BASE_MASS_G;
    AppState.params.kp = +(3.2 * Math.sqrt(ratio)).toFixed(2);
    AppState.params.kd = +(0.45 * ratio).toFixed(2);
    document.getElementById('rngKp').value = AppState.params.kp;
    document.getElementById('rngKd').value = AppState.params.kd;
    document.getElementById('lblKp').textContent = AppState.params.kp.toFixed(2);
    document.getElementById('lblKd').textContent = AppState.params.kd.toFixed(2);
  };

  // Backup, Restore & Export CSV
  document.getElementById('btnBackupJson').onclick = () => StorageManager.exportBackupJson();
  document.getElementById('btnExportCsv').onclick = () => StorageManager.exportHistoryCsv();
  document.getElementById('btnRestoreJson').onclick = () => document.getElementById('fileRestoreInput').click();
  document.getElementById('fileRestoreInput').onchange = (e) => {
    if (e.target.files[0]) {
      StorageManager.importBackupJson(e.target.files[0], (ok) => {
        if (ok) {
          renderMapLibrary();
          renderHistoryTable();
          updateRoutePanel();
        }
      });
    }
  };

  // Update Tampilan 4 Sensor & Telemetri
  const updateTelemetryUI = () => {
    const s = SensorSystem.readings;
    const setSensor = (idVal, idBar, val) => {
      document.getElementById(idVal).textContent = `${val} mm`;
      document.getElementById(idBar).style.width = `${Math.min(100, (val / CONFIG.SENSOR_MAX_MM) * 100)}%`;
    };
    setSensor('valSensorL', 'barSensorL', s.L);
    setSensor('valSensorFL', 'barSensorFL', s.FL);
    setSensor('valSensorFR', 'barSensorFR', s.FR);
    setSensor('valSensorR', 'barSensorR', s.R);
    document.getElementById('sensorDiff').textContent = `FL−FR: ${s.FL - s.FR} mm`;

    document.getElementById('statTime').textContent = `${AppState.simTime.toFixed(2)} s`;
    document.getElementById('statVel').textContent = `${Math.round(RobotPhysics.state.speed)} mm/s`;
    document.getElementById('statOvershoot').textContent = `${AppState.maxOvershootDeg.toFixed(1)}°`;
  };

  // Main Animation Loop (60 FPS)
  let lastTimestamp = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.033, (now - lastTimestamp) / 1000);
    lastTimestamp = now;

    if (AppState.isRunning && !AppState.isPaused) {
      const result = RobotPhysics.step(dt);
      if (result.finished) {
        AppState.isRunning = false;
        document.getElementById('simStatus').textContent = 'FINISH!';
        AppState.runHistory.unshift({
          time: AppState.simTime.toFixed(2),
          payload: AppState.params.payloadG,
          speed: AppState.params.targetSpeed,
          turnMode: AppState.params.turnMode,
          kp: AppState.params.kp,
          ki: AppState.params.ki,
          kd: AppState.params.kd,
          overshoot: AppState.maxOvershootDeg.toFixed(1)
        });
        renderHistoryTable();
      }
    }

    updateTelemetryUI();
    Renderer.drawMaze();
    Renderer.drawScope();
    requestAnimationFrame(loop);
  };

  updateRoutePanel();
  renderMapLibrary();
  requestAnimationFrame(loop);
});
