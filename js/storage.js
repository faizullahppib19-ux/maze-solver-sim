const StorageManager = {
  STORAGE_KEY: 'micromouse_15x15_maps_v1',
  savedMaps: [],

  init() {
    const raw = localStorage.getItem(this.STORAGE_KEY);
    if (raw) {
      try {
        this.savedMaps = JSON.parse(raw);
      } catch {
        this.savedMaps = [];
      }
    }
  },

  persistMaps() {
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.savedMaps));
  },

  saveCurrentMap(name) {
    const cleanName = (name || '').trim() || `Peta 15x15 #${this.savedMaps.length + 1}`;
    const route = RoutePlanner.calculate('fastest');

    const mapEntry = {
      id: Date.now().toString(),
      name: cleanName,
      createdAt: new Date().toLocaleDateString('id-ID'),
      walls: MazeManager.actualWalls.map(r => [...r]),
      start: { ...MazeManager.start },
      finish: { ...MazeManager.finish },
      steps: route.reachable ? route.stepCount : -1
    };

    this.savedMaps.unshift(mapEntry);
    this.persistMaps();
    return mapEntry;
  },

  loadMapById(id) {
    const item = this.savedMaps.find(m => m.id === id);
    if (!item) return false;
    MazeManager.actualWalls = item.walls.map(r => [...r]);
    MazeManager.start = { ...item.start };
    MazeManager.finish = { ...item.finish };
    MazeManager.resetKnownWalls();
    RobotPhysics.resetToStart();
    return true;
  },

  deleteMapById(id) {
    this.savedMaps = this.savedMaps.filter(m => m.id !== id);
    this.persistMaps();
  },

  exportBackupJson() {
    const payload = {
      app: 'Micromouse-15x15-Simulator',
      exportedAt: new Date().toISOString(),
      currentMaze: {
        walls: MazeManager.actualWalls,
        start: MazeManager.start,
        finish: MazeManager.finish
      },
      params: AppState.params,
      savedMaps: this.savedMaps,
      runHistory: AppState.runHistory
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    this.triggerDownload(blob, `micromouse_backup_${Date.now()}.json`);
  },

  importBackupJson(file, onComplete) {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result);
        if (data.currentMaze?.walls) {
          MazeManager.actualWalls = data.currentMaze.walls;
          MazeManager.start = data.currentMaze.start || MazeManager.start;
          MazeManager.finish = data.currentMaze.finish || MazeManager.finish;
          MazeManager.resetKnownWalls();
        }
        if (data.params) Object.assign(AppState.params, data.params);
        if (Array.isArray(data.savedMaps)) {
          this.savedMaps = data.savedMaps;
          this.persistMaps();
        }
        if (Array.isArray(data.runHistory)) {
          AppState.runHistory = data.runHistory;
        }
        RobotPhysics.resetToStart();
        onComplete(true);
      } catch {
        onComplete(false);
      }
    };
    reader.readAsText(file);
  },

  exportHistoryCsv() {
    const header = 'Run,Waktu_Detik,Beban_Gram,Kecepatan_Target,Mode_Belok,Kp,Ki,Kd,Max_Overshoot_Deg\n';
    const rows = AppState.runHistory.map((r, i) =>
      `${i + 1},${r.time},${r.payload},${r.speed},${r.turnMode},${r.kp},${r.ki},${r.kd},${r.overshoot}`
    ).join('\n');

    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    this.triggerDownload(blob, `micromouse_hasil_uji_${Date.now()}.csv`);
  },

  triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }
};
