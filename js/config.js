const CONFIG = {
  GRID_SIZE: 15,         // Arena 15x15 sel
  CELL_MM: 180,          // 1 sel = 180 mm
  WALL_THICK_MM: 12,
  BASE_MASS_G: 150,      // Massa dasar robot tanpa beban (gram)
  ROBOT_WIDTH_MM: 82,
  ROBOT_LENGTH_MM: 96,
  SENSOR_MAX_MM: 320,    // Jarak baca maksimal 4 sensor
  DIR_VECTORS: [
    { dx: 0, dy: -1, angle: -Math.PI / 2, name: 'U' }, // 0: Utara
    { dx: 1, dy: 0,  angle: 0,            name: 'T' }, // 1: Timur
    { dx: 0, dy: 1,  angle: Math.PI / 2,  name: 'S' }, // 2: Selatan
    { dx: -1, dy: 0, angle: Math.PI,      name: 'B' }  // 3: Barat
  ]
};

// State Terpusat Aplikasi
const AppState = {
  editorTool: 'wall',    // 'wall' | 'start' | 'finish'
  showFlood: true,
  showRoute: true,
  isRunning: false,
  isPaused: false,
  runMode: 'explore',    // 'explore' | 'fastrun'
  simTime: 0,
  maxOvershootDeg: 0,

  // Parameter Fisika & PID
  params: {
    payloadG: 0,
    targetSpeed: 450,
    accel: 1200,
    turnMode: 'pivot',   // 'pivot' | 'smooth'
    kp: 3.2,
    ki: 0.05,
    kd: 0.45
  },

  // Data Riwayat & Telemetri
  telemetry: [],
  runHistory: [],
  calculatedRoute: null
};
