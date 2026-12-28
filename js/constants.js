/* ============================================================================
   APEX RUSH — Constants & Content Catalog
   Cars, Upgrades, Tracks, Modes, Weather, Paint, Spoilers, Achievements
   ============================================================================ */

const APEX = window.APEX = window.APEX || {};

APEX.CONSTANTS = {
  SEGMENT_LENGTH: 200,
  RUMBLE_LENGTH: 3,
  ROAD_WIDTH: 2200,
  LANES: 3,
  FOV: 100,
  CAMERA_HEIGHT: 1050,
  DRAW_DISTANCE_HIGH: 280,
  DRAW_DISTANCE_MED: 210,
  DRAW_DISTANCE_LOW: 150,
  FPS: 60,
  STEP: 1 / 60,
};

APEX.GAME_MODES = [
  {
    id: 'quick',
    name: 'Quick Race',
    icon: '01',
    desc: 'Pack race against 7 AI rivals with drafting and nitro.',
    meta: '3 LAPS / 8 CARS',
  },
  {
    id: 'championship',
    name: 'Championship',
    icon: '02',
    desc: '5-round Grand Prix series with championship points.',
    meta: '5 ROUNDS / CUP',
  },
  {
    id: 'timetrial',
    name: 'Time Trial',
    icon: '03',
    desc: 'Solo hotlap against your best Ghost Car for track medals.',
    meta: 'GHOST / MEDALS',
  },
  {
    id: 'elimination',
    name: 'Elimination',
    icon: '04',
    desc: 'Last-place driver is knocked out every 18 seconds.',
    meta: 'KNOCKOUT',
  },
  {
    id: 'drift',
    name: 'Drift Attack',
    icon: '05',
    desc: 'Chain slides, near-misses, and jumps for combo scores.',
    meta: 'SCORE TARGET',
  },
  {
    id: 'endless',
    name: 'Endless Highway',
    icon: '06',
    desc: 'Checkpoint endurance run through dense highway traffic.',
    meta: 'CHECKPOINTS',
  },
  {
    id: 'split',
    name: '2P Split-Screen',
    icon: '07',
    desc: 'Local 2-player 3D race. P1: WASD, P2: Arrows.',
    meta: '2 PLAYERS',
  },
  {
    id: 'police',
    name: 'Police Chase',
    icon: '08',
    desc: 'Evade Police Interceptors, dodge roadblocks, avoid arrest.',
    meta: 'PURSUIT',
  },
];

APEX.CARS = [
  {
    id: 'solaris',
    name: 'Rosso Corsa V8',
    class: 'FERRARI-STYLE',
    style: 'coupe',
    price: 0,
    defaultPaint: '#e01122',
    defaultGlow: '#ff2b3d',
    desc: 'Italian mid-engine V8 exotic with twin round LED tails, sculpted intakes & glass engine bay.',
    stats: { speed: 78, accel: 80, handling: 82, nitro: 76 },
  },
  {
    id: 'kuro',
    name: 'Carrera GT3-RS',
    class: 'PORSCHE-STYLE',
    style: 'tuner',
    price: 1800,
    defaultPaint: '#00b8e6',
    defaultGlow: '#00e5ff',
    desc: 'Precision rear-engine track weapon with fastback arches, swan-neck wing & razor grip.',
    stats: { speed: 82, accel: 85, handling: 94, nitro: 82 },
  },
  {
    id: 'viperion',
    name: 'Aventador SVJ',
    class: 'LAMBO-STYLE',
    style: 'muscle',
    price: 3600,
    defaultPaint: '#ffae00',
    defaultGlow: '#ffcb47',
    desc: 'Razor-edged V12 wedge monster with Y-shaped LEDs, center quad exhausts & brutal acceleration.',
    stats: { speed: 91, accel: 89, handling: 79, nitro: 88 },
  },
  {
    id: 'nyx',
    name: 'Chiron W16',
    class: 'BUGATTI-STYLE',
    style: 'hyper',
    price: 7500,
    defaultPaint: '#1b4dff',
    defaultGlow: '#00f5ff',
    desc: 'Grand touring quad-turbo hypercar with iconic C-curve blade, full LED bar & extreme top speed.',
    stats: { speed: 97, accel: 94, handling: 89, nitro: 94 },
  },
  {
    id: 'apexf1',
    name: 'Apex P1-R Evo',
    class: 'MCLAREN-STYLE',
    style: 'formula',
    price: 14000,
    defaultPaint: '#ff5e14',
    defaultGlow: '#ff9038',
    desc: 'Teardrop active-aero hypercar engineered for maximum downforce, cornering & lap records.',
    stats: { speed: 100, accel: 98, handling: 99, nitro: 96 },
  },
];

APEX.UPGRADES = [
  { id: 'engine', name: 'Twin-Turbo Engine', desc: '+Top Speed & Redline', max: 5, baseCost: 450, step: 4.5, stat: 'speed' },
  { id: 'gearbox', name: 'Carbon Gearbox', desc: '+Acceleration & Shifts', max: 5, baseCost: 400, step: 4.5, stat: 'accel' },
  { id: 'tires', name: 'Racing Slicks & Aero', desc: '+Corner Grip & Drift', max: 5, baseCost: 420, step: 4.5, stat: 'handling' },
  { id: 'nitro', name: 'Dual Nitro Tank', desc: '+Boost Power & Capacity', max: 5, baseCost: 480, step: 5.0, stat: 'nitro' },
];

APEX.PAINTS = [
  { name: 'Rosso Corsa', hex: '#e01122' },
  { name: 'Giallo Orion', hex: '#ffae00' },
  { name: 'French Blue', hex: '#1b4dff' },
  { name: 'Papaya Spark', hex: '#ff5e14' },
  { name: 'Miami Cyan', hex: '#00b8e6' },
  { name: 'British Green', hex: '#0c5e3a' },
  { name: 'Pearl White', hex: '#f2f5fa' },
  { name: 'Nero Obsidian', hex: '#1e2330' },
  { name: 'Viola SE', hex: '#7a2be2' },
  { name: 'Verde Mantis', hex: '#39d353' },
];

APEX.STRIPES = [
  { id: 'none', name: 'None' },
  { id: 'center', name: 'Center Twin' },
  { id: 'side', name: 'Side Flash' },
  { id: 'apex', name: 'Apex V-Line' },
];

APEX.SPOILERS = [
  { id: 'none', name: 'Stock' },
  { id: 'lip', name: 'Street Lip' },
  { id: 'gt', name: 'GT Wing' },
  { id: 'mega', name: 'Time Attack' },
];

APEX.GLOWS = [
  { name: 'Off', hex: 'none' },
  { name: 'Cyan', hex: '#00e5ff' },
  { name: 'Magenta', hex: '#ff3bd4' },
  { name: 'Lime', hex: '#39ff88' },
  { name: 'Gold', hex: '#ffcb47' },
  { name: 'Red', hex: '#ff3855' },
  { name: 'Violet', hex: '#9b5cff' },
];

APEX.WEATHER_TYPES = {
  clear:  { id: 'clear',  label: 'CLEAR',  grip: 1.00, driftBonus: 1.0, fog: 4.5, rain: 0,   snow: 0,   lightning: false, nightShift: 0.0 },
  sunset: { id: 'sunset', label: 'SUNSET', grip: 0.99, driftBonus: 1.05, fog: 5.5, rain: 0,  snow: 0,   lightning: false, nightShift: 0.2 },
  rain:   { id: 'rain',   label: 'RAIN',   grip: 0.92, driftBonus: 1.35, fog: 8.5, rain: 1.0, snow: 0,  lightning: false, nightShift: 0.35 },
  storm:  { id: 'storm',  label: 'STORM',  grip: 0.88, driftBonus: 1.5, fog: 10.5, rain: 1.5, snow: 0,  lightning: true,  nightShift: 0.55 },
  snow:   { id: 'snow',   label: 'SNOW',   grip: 0.86, driftBonus: 1.45, fog: 8.0, rain: 0,  snow: 1.0, lightning: false, nightShift: 0.15 },
  fog:    { id: 'fog',    label: 'FOG',    grip: 0.96, driftBonus: 1.1, fog: 13.5, rain: 0,  snow: 0,   lightning: false, nightShift: 0.25 },
};

APEX.DIFFICULTY = {
  easy:   { label: 'Easy',   aiSpeed: 0.82, aggression: 0.25, rubberStrength: 0.08, rewardMult: 0.85 },
  medium: { label: 'Medium', aiSpeed: 0.94, aggression: 0.50, rubberStrength: 0.14, rewardMult: 1.00 },
  hard:   { label: 'Hard',   aiSpeed: 1.03, aggression: 0.72, rubberStrength: 0.18, rewardMult: 1.30 },
  expert: { label: 'Expert', aiSpeed: 1.11, aggression: 0.92, rubberStrength: 0.22, rewardMult: 1.75 },
};

APEX.TRACK_CATALOG = [
  {
    id: 'coastal',
    name: 'Coastal Sunset',
    biome: 'coastal',
    diff: 'EASY',
    defaultWeather: 'sunset',
    goldLap: 80.0,
    banner: 'linear-gradient(135deg, #ff7b29 0%, #ff3b6b 55%, #1d2d6b 100%)',
    desc: 'Golden beaches, sweeping ocean corners, palm silhouettes & high-speed crests.',
    isNight: false,
    palette: {
      skyTop: '#1b2663', skyMid: '#c44675', skyBot: '#ffae52',
      sun: '#ffe999', fog: '#d9786b',
      roadDark: '#363a47', roadLight: '#3f4454',
      grassDark: '#1b7a5d', grassLight: '#218f6d',
      rumbleDark: '#ff3b6b', rumbleLight: '#f4f7ff',
      lane: '#ffd98a',
      mountainFar: '#46356b', mountainNear: '#274d69',
      water: '#0f6c91',
    },
  },
  {
    id: 'neotokyo',
    name: 'Neo Tokyo',
    biome: 'city',
    diff: 'MEDIUM',
    defaultWeather: 'rain',
    goldLap: 90.0,
    banner: 'linear-gradient(135deg, #0b1029 0%, #5b189a 55%, #00e5ff 100%)',
    desc: 'Rain-slick neon expressways, glowing skyscrapers, cyber arches & tight chicanes.',
    isNight: true,
    palette: {
      skyTop: '#050714', skyMid: '#151238', skyBot: '#301a5e',
      sun: '#ff3bd4', fog: '#1b1640',
      roadDark: '#1b2030', roadLight: '#232a3e',
      grassDark: '#14172b', grassLight: '#1c213d',
      rumbleDark: '#00e5ff', rumbleLight: '#ff3bd4',
      lane: '#00e5ff',
      mountainFar: '#12102c', mountainNear: '#1c1842',
      water: null,
    },
  },
  {
    id: 'alpine',
    name: 'Alpine Pass',
    biome: 'alpine',
    diff: 'HARD',
    defaultWeather: 'snow',
    goldLap: 95.0,
    banner: 'linear-gradient(135deg, #274472 0%, #6096ba 55%, #e6f2ff 100%)',
    desc: 'Snow-capped peaks, pine valleys, steep roller-coaster jumps & icy drift hairpins.',
    isNight: false,
    palette: {
      skyTop: '#1f4172', skyMid: '#5a8bbd', skyBot: '#d3e8f8',
      sun: '#ffffff', fog: '#b9d4ea',
      roadDark: '#3c4654', roadLight: '#495463',
      grassDark: '#cfe0ee', grassLight: '#e3eff8',
      rumbleDark: '#2b7cff', rumbleLight: '#ffffff',
      lane: '#ffcb47',
      mountainFar: '#52739a', mountainNear: '#395575',
      water: null,
    },
  },
  {
    id: 'canyon',
    name: 'Red Canyon',
    biome: 'desert',
    diff: 'MEDIUM',
    defaultWeather: 'clear',
    goldLap: 86.0,
    banner: 'linear-gradient(135deg, #4b1d14 0%, #c84b31 55%, #f5b971 100%)',
    desc: 'Scorching sandstone mesas, massive desert jumps, blazing straights & dust storms.',
    isNight: false,
    palette: {
      skyTop: '#2f5aa8', skyMid: '#c47b52', skyBot: '#ffd28e',
      sun: '#fff4c4', fog: '#dfa270',
      roadDark: '#473c38', roadLight: '#524640',
      grassDark: '#b35c37', grassLight: '#c96f45',
      rumbleDark: '#ffcb47', rumbleLight: '#f4ece3',
      lane: '#ffda79',
      mountainFar: '#8e3d28', mountainNear: '#6e2e1d',
      water: null,
    },
  },
  {
    id: 'thunder',
    name: 'Thunder Circuit',
    biome: 'gp',
    diff: 'EXPERT',
    defaultWeather: 'storm',
    goldLap: 96.0,
    banner: 'linear-gradient(135deg, #0d1321 0%, #243b55 55%, #39ff88 100%)',
    desc: 'Grand Prix stadium under floodlights, high-speed sweepers & torrential thunder.',
    isNight: true,
    palette: {
      skyTop: '#060c18', skyMid: '#122238', skyBot: '#213a54',
      sun: '#c8e9ff', fog: '#1a2c40',
      roadDark: '#232830', roadLight: '#2c323d',
      grassDark: '#123828', grassLight: '#174733',
      rumbleDark: '#39ff88', rumbleLight: '#eef4ff',
      lane: '#eef4ff',
      mountainFar: '#0f1c2e', mountainNear: '#15273d',
      water: null,
    },
  },
];

APEX.AI_NAMES = [
  { name: 'VEX',   color: '#ff3b6b', persona: 'aggressive' },
  { name: 'KIRA',  color: '#00e5ff', persona: 'apex' },
  { name: 'ORION', color: '#ffcb47', persona: 'drafter' },
  { name: 'NYX',   color: '#9b5cff', persona: 'blocker' },
  { name: 'BLAZE', color: '#ff7b29', persona: 'aggressive' },
  { name: 'ZERO',  color: '#39ff88', persona: 'apex' },
  { name: 'SABLE', color: '#eef4ff', persona: 'drafter' },
];

APEX.ACHIEVEMENTS = [
  { id: 'first_win',  icon: '01', name: 'First Victory', desc: 'Win your first race' },
  { id: 'drift_king', icon: '02', name: 'Drift King',    desc: 'Score 2,500+ in a single race' },
  { id: 'speed_demon',icon: '03', name: 'Speed Demon',   desc: 'Hit 320+ KM/H with Nitro' },
  { id: 'near_miss',  icon: '04', name: 'Close Shave',   desc: 'Pull off 5 near misses in one race' },
  { id: 'air_ace',    icon: '05', name: 'Hang Time',     desc: 'Catch airtime over a steep crest' },
  { id: 'tuner',      icon: '06', name: 'Master Tuner',  desc: 'Purchase your first car upgrade' },
  { id: 'collector',  icon: '07', name: 'Car Collector', desc: 'Own 3 or more cars' },
  { id: 'champion',   icon: '08', name: 'Apex Champion', desc: 'Win a 5-round Championship cup' },
];

APEX.LEVELS = [
  // TIER 1: ROOKIE LEAGUE
  { id: 1,  tier: 'ROOKIE LEAGUE',  name: 'Sunset Debut',      track: 'coastal',  mode: 'quick',       weather: 'clear',   difficulty: 'easy',   laps: 2, traffic: 'off',   reward: 600,  goalText: '3★ Finish 1st' },
  { id: 2,  tier: 'ROOKIE LEAGUE',  name: 'Neon Slide',        track: 'neotokyo', mode: 'drift',       weather: 'clear',   difficulty: 'easy',   laps: 2, traffic: 'off',   reward: 750,  goalText: '3★ Score 1,200+ Drift', targetDrift: 1200 },
  { id: 3,  tier: 'ROOKIE LEAGUE',  name: 'Canyon Run',        track: 'canyon',   mode: 'quick',       weather: 'sunset',  difficulty: 'easy',   laps: 2, traffic: 'light', reward: 900,  goalText: '3★ Finish 1st' },

  // TIER 2: STREET SERIES
  { id: 4,  tier: 'STREET SERIES',  name: 'Alpine Sprint',     track: 'alpine',   mode: 'timetrial',   weather: 'clear',   difficulty: 'medium', laps: 2, traffic: 'off',   reward: 1100, goalText: '3★ Under 190s', targetTime: 190 },
  { id: 5,  tier: 'STREET SERIES',  name: 'Rainy Midnight',    track: 'neotokyo', mode: 'quick',       weather: 'rain',    difficulty: 'medium', laps: 3, traffic: 'light', reward: 1300, goalText: '3★ Finish 1st' },
  { id: 6,  tier: 'STREET SERIES',  name: 'Coast Knockout',    track: 'coastal',  mode: 'elimination', weather: 'sunset',  difficulty: 'medium', laps: 3, traffic: 'off',   reward: 1500, goalText: '3★ Last Survivor' },

  // TIER 3: PRO CIRCUIT
  { id: 7,  tier: 'PRO CIRCUIT',    name: 'Snowstorm Pass',    track: 'alpine',   mode: 'quick',       weather: 'snow',    difficulty: 'medium', laps: 3, traffic: 'light', reward: 1800, goalText: '3★ Finish 1st' },
  { id: 8,  tier: 'PRO CIRCUIT',    name: 'Desert Dash',       track: 'canyon',   mode: 'endless',     weather: 'clear',   difficulty: 'hard',   laps: 2, traffic: 'heavy', reward: 2000, goalText: '3★ 3+ Checkpoints', targetCp: 3 },
  { id: 9,  tier: 'PRO CIRCUIT',    name: 'Tokyo Drift King',  track: 'neotokyo', mode: 'drift',       weather: 'rain',    difficulty: 'hard',   laps: 2, traffic: 'light', reward: 2300, goalText: '3★ Score 2,600+ Drift', targetDrift: 2600 },

  // TIER 4: ELITE DIVISION
  { id: 10, tier: 'ELITE DIVISION', name: 'Thunder Qualifier', track: 'thunder',  mode: 'timetrial',   weather: 'storm',   difficulty: 'hard',   laps: 2, traffic: 'off',   reward: 2600, goalText: '3★ Under 205s', targetTime: 205 },
  { id: 11, tier: 'ELITE DIVISION', name: 'Canyon Survival',   track: 'canyon',   mode: 'elimination', weather: 'fog',     difficulty: 'hard',   laps: 3, traffic: 'heavy', reward: 2900, goalText: '3★ Last Survivor' },
  { id: 12, tier: 'ELITE DIVISION', name: 'Monsoon Grand Prix',track: 'thunder',  mode: 'quick',       weather: 'storm',   difficulty: 'hard',   laps: 3, traffic: 'off',   reward: 3300, goalText: '3★ Finish 1st' },

  // TIER 5: APEX LEGEND
  { id: 13, tier: 'APEX LEGEND',    name: 'Zero Visibility',   track: 'alpine',   mode: 'elimination', weather: 'fog',     difficulty: 'expert', laps: 3, traffic: 'light', reward: 3800, goalText: '3★ Last Survivor' },
  { id: 14, tier: 'APEX LEGEND',    name: 'Midnight Fury',     track: 'neotokyo', mode: 'quick',       weather: 'dynamic', difficulty: 'expert', laps: 5, traffic: 'heavy', reward: 4400, goalText: '3★ Finish 1st' },
  { id: 15, tier: 'APEX LEGEND',    name: 'Apex Grand Finale', track: 'thunder',  mode: 'quick',       weather: 'storm',   difficulty: 'expert', laps: 5, traffic: 'off',   reward: 6500, goalText: '3★ Win The Finale' },
];
