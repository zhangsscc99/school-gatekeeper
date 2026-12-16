export const STORAGE_PREFIX = 'sgk.';

// Settlement & Stars (SPEC §0, §3)
export const MAX_SCORE = 100;
export const PASS_SCORE = 60;
export const CRITICAL_FAIL_SCORE = 30;
export const STAR_THRESHOLDS = Object.freeze({
  one: 60,
  two: 80,
  three: 95,
});

// Gate Check (SPEC §1)
export const GATE_SHIFT_DURATION_MS = 60_000;
export const GATE_MAX_SEARCHES = 4;
export const GATE_BASE_DWELL_MS = 3_500;
export const GATE_SEARCH_EXTRA_DWELL_MS = 2_000;
export const GATE_SCORE_CORRECT = 4;
export const GATE_SCORE_SEARCH_HIT = 4;
export const GATE_SCORE_SEARCH_MISS = -5;
export const GATE_SCORE_MISSED_VIOLATION = -6;
export const GATE_SCORE_WRONG_BLOCK = -10; // Strictly heavier than missed violation

// Classroom (SPEC §2)
export const CLASS_DURATION_MS = 60_000;
export const CLASS_MAX_LOOKBACKS = 4;
export const CLASS_LOOKBACK_DURATION_MS = 2_000;
export const CLASS_PHONE_WINDOW_MS = 500;
export const CLASS_BEHAVED_DURATION_MS = 10_000;
export const CLASS_REPEAT_OFFENDER_THRESHOLD = 3;
export const CLASS_REPEAT_OFFENDER_BONUS = 5;
export const CLASS_SEAT_COUNT = 6;

export const CLASS_STATES = Object.freeze([
  'attentive',  // 0 认真听讲
  'distracted', // 1 走神
  'sleeping',   // 2 趴桌睡
  'novel',      // 3 看小说
  'phone',      // 4 玩手机
]);

export const CLASS_STATE_LABELS = Object.freeze({
  attentive: '认真听讲',
  distracted: '走神发呆',
  sleeping: '趴桌睡觉',
  novel: '偷看小说',
  phone: '偷玩手机',
});

export const DISCIPLINE_ACTIONS = Object.freeze({
  call_out: { id: 'call_out', label: '点名', basePoints: 3 },
  confiscate: { id: 'confiscate', label: '没收', basePoints: 5 },
  stand: { id: 'stand', label: '罚站', basePoints: 4 },
});

export const VISIBLE_VIOLATION_LABELS = Object.freeze({
  no_scarf: '没戴红领巾',
  long_hair: '头发过肩',
  missing_button: '校服少扣子',
  late: '迟到',
  long_nails: '指甲过长',
});

export const CONTRABAND_INFO = Object.freeze({
  phone: {
    id: 'phone',
    label: '手机',
    clueText: '耳机线垂落 / 口袋微亮 / 低头缩肩',
    sfxType: 'cluePhone',
  },
  cigarette: {
    id: 'cigarette',
    label: '香烟',
    clueText: '袖口发黄 / 指尖烟渍 / 淡淡烟味',
    sfxType: 'clueSmoke',
  },
  console: {
    id: 'console',
    label: '游戏机',
    clueText: '书包按键轻响 / 拇指不停微动',
    sfxType: 'clueConsole',
  },
  cosmetics: {
    id: 'cosmetics',
    label: '化妆品',
    clueText: '唇色偏红 / 眼线明显 / 香水味',
    sfxType: 'clueCosmetics',
  },
});

// Tutorial (SPEC §4)
export const TUTORIAL_BEAT_DURATION_MS = 3_800; // Within 3–5 seconds
export const TUTORIAL_YIELD_RETURN_MS = 2_200;
