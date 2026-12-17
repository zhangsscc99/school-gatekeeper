import {
  CLASS_DURATION_MS,
  GATE_BASE_SCORE,
  GATE_SHIFT_DURATION_MS,
  MAX_SCORE,
  PASS_SCORE,
} from './constants.js';

export const STUDENT_ROSTER = Object.freeze([
  { id: 'stu_1', name: '王小明', gender: 'm', skinTone: '#f8d5b8', shirtTone: '#e8f0fe' },
  { id: 'stu_2', name: '林小雨', gender: 'f', skinTone: '#fae0c8', shirtTone: '#eef5ff' },
  { id: 'stu_3', name: '张浩然', gender: 'm', skinTone: '#f0c8a4', shirtTone: '#e3ecfa' },
  { id: 'stu_4', name: '赵敏琪', gender: 'f', skinTone: '#fde4cf', shirtTone: '#edf4ff' },
  { id: 'stu_5', name: '陈子轩', gender: 'm', skinTone: '#f4cfb0', shirtTone: '#e6effc' },
  { id: 'stu_6', name: '刘思涵', gender: 'f', skinTone: '#f9dcc2', shirtTone: '#eef6ff' },
  { id: 'stu_7', name: '周宇航', gender: 'm', skinTone: '#ecc29c', shirtTone: '#e4eefb' },
  { id: 'stu_8', name: '孙悦宁', gender: 'f', skinTone: '#fbe2cb', shirtTone: '#ebf3ff' },
  { id: 'stu_9', name: '吴嘉豪', gender: 'm', skinTone: '#f2caaa', shirtTone: '#e6f0fd' },
  { id: 'stu_10', name: '郑晓彤', gender: 'f', skinTone: '#fae1ca', shirtTone: '#edf5ff' },
]);

export const DAILY_RULES = Object.freeze({
  monday: {
    id: 'monday_scarf',
    weekday: '周一',
    focusType: 'no_scarf',
    focusLabel: '红领巾',
    activeVisible: ['no_scarf'],
    exemptVisible: [],
    blackboardTitle: '周一校规重点：红领巾',
    blackboardNote: '没戴红领巾一律拦下',
  },
  monday_pm: {
    id: 'monday_pm_hair',
    weekday: '周一',
    focusType: 'no_scarf',
    focusLabel: '红领巾 + 头发过肩',
    activeVisible: ['no_scarf', 'long_hair'],
    exemptVisible: [],
    blackboardTitle: '周一校规：红领巾 + 头发过肩',
    blackboardNote: '卡片标红任意异常即拦下，全绿放行',
  },
  wednesday: {
    id: 'wednesday_hair',
    weekday: '周三',
    focusType: 'long_hair',
    focusLabel: '头发过肩',
    activeVisible: ['long_hair', 'missing_button', 'late'],
    exemptVisible: ['no_scarf'],
    blackboardTitle: '周三校规重点：头发过肩',
    blackboardNote: '昨日「红领巾」今日免查！另查少扣子/迟到 + 搜包',
  },
  friday: {
    id: 'friday_nails',
    weekday: '周五',
    focusType: 'long_nails',
    focusLabel: '指甲过长',
    activeVisible: ['long_nails', 'missing_button', 'late'],
    exemptVisible: ['long_hair'],
    blackboardTitle: '周五校规重点：指甲过长',
    blackboardNote: '昨日「头发过肩」今日免查！另查少扣子/迟到 + 搜包',
  },
});

/**
 * v2 Level List:
 * - Classroom (回头抓) placed FIRST per user feedback.
 * - Every lesson / shift is an independent level with its own 0-100 score, 60-pt pass line, and stars.
 */
export const LEVELS = Object.freeze([
  {
    id: 'lv1_class_cn',
    levelNumber: 1,
    dayNumber: 1,
    weekday: '周一',
    type: 'classroom',
    typeLabel: '课堂回头抓',
    title: '第 1 关 · 语文课',
    label: '第 1 关 · 语文课',
    subtitle: '20 秒紧凑课堂：选准时机回头 + 限时快点抓现行',
    seed: 10101,
    maxScore: MAX_SCORE,
    passScore: PASS_SCORE,
    durationMs: CLASS_DURATION_MS,
    difficulty: 1.0,
    tutorialStage: 'first_class',
  },
  {
    id: 'lv2_class_math',
    levelNumber: 2,
    dayNumber: 1,
    weekday: '周一',
    type: 'classroom',
    typeLabel: '课堂回头抓',
    title: '第 2 关 · 数学课',
    label: '第 2 关 · 数学课',
    subtitle: '作弊加速升级：连击抓现行，抓满 3 次锁惯犯',
    seed: 10202,
    maxScore: MAX_SCORE,
    passScore: PASS_SCORE,
    durationMs: CLASS_DURATION_MS,
    difficulty: 1.15,
    tutorialStage: null,
  },
  {
    id: 'lv3_gate_mon',
    levelNumber: 3,
    dayNumber: 1,
    weekday: '周一',
    type: 'gate',
    typeLabel: '校门晨检',
    title: '第 3 关 · 周一校门晨检',
    label: '第 3 关 · 周一校门晨检',
    subtitle: '按校规清单抓「没戴红领巾」「头发过肩」',
    seed: 10303,
    maxScore: MAX_SCORE,
    baseScore: GATE_BASE_SCORE,
    passScore: PASS_SCORE,
    durationMs: GATE_SHIFT_DURATION_MS,
    studentCount: 6,
    contrabandCount: 0,
    disguiseCount: 0,
    speedMultiplier: 1.0,
    allowSearch: false,
    rule: DAILY_RULES.monday_pm,
    tutorialStage: 'first_gate',
  },
  {
    id: 'lv4_class_en',
    levelNumber: 4,
    dayNumber: 2,
    weekday: '周三',
    type: 'classroom',
    typeLabel: '课堂回头抓',
    title: '第 4 关 · 英语课',
    label: '第 4 关 · 英语课',
    subtitle: '偷玩手机高发：0.5 秒极限抓包 + 防藏桌脱逃',
    seed: 20404,
    maxScore: MAX_SCORE,
    passScore: PASS_SCORE,
    durationMs: 22_000,
    difficulty: 1.25,
    tutorialStage: null,
  },
  {
    id: 'lv5_gate_wed',
    levelNumber: 5,
    dayNumber: 2,
    weekday: '周三',
    type: 'gate',
    typeLabel: '校门晨检',
    title: '第 5 关 · 周三校门晨检',
    label: '第 5 关 · 周三校门晨检',
    subtitle: '解锁搜包（4 次）· 周三查头发，昨日红领巾免查',
    seed: 20505,
    maxScore: MAX_SCORE,
    baseScore: GATE_BASE_SCORE,
    passScore: PASS_SCORE,
    durationMs: 50_000,
    studentCount: 7,
    contrabandCount: 2,
    disguiseCount: 1,
    speedMultiplier: 1.08,
    allowSearch: true,
    rule: DAILY_RULES.wednesday,
    tutorialStage: 'gate_search_stage',
  },
  {
    id: 'lv6_class_final',
    levelNumber: 6,
    dayNumber: 3,
    weekday: '周五',
    type: 'classroom',
    typeLabel: '课堂回头抓',
    title: '第 6 关 · 班会大考',
    label: '第 6 关 · 班会大考',
    subtitle: '高压课堂：4 次回头 + 用完后背身冲刺与盲点震慑',
    seed: 30606,
    maxScore: MAX_SCORE,
    passScore: PASS_SCORE,
    durationMs: 22_000,
    difficulty: 1.38,
    tutorialStage: null,
  },
  {
    id: 'lv7_gate_fri',
    levelNumber: 7,
    dayNumber: 3,
    weekday: '周五',
    type: 'gate',
    typeLabel: '校门晨检',
    title: '第 7 关 · 周五校门大考',
    label: '第 7 关 · 周五校门大考',
    subtitle: '查指甲免查头发 · 多违禁品与伪装学生挑战',
    seed: 30707,
    maxScore: MAX_SCORE,
    baseScore: GATE_BASE_SCORE,
    passScore: PASS_SCORE,
    durationMs: 55_000,
    studentCount: 8,
    contrabandCount: 3,
    disguiseCount: 2,
    speedMultiplier: 1.15,
    allowSearch: true,
    rule: DAILY_RULES.friday,
    tutorialStage: null,
  },
]);

export function getLevelConfig(idOrNumber) {
  if (typeof idOrNumber === 'number') {
    return LEVELS.find((l) => l.levelNumber === idOrNumber) || LEVELS[0];
  }
  return LEVELS.find((l) => l.id === idOrNumber) || LEVELS[0];
}

export function getNextLevelConfig(currentLevelId) {
  const idx = LEVELS.findIndex((l) => l.id === currentLevelId);
  if (idx < 0 || idx + 1 >= LEVELS.length) return null;
  return LEVELS[idx + 1];
}

// Backwards-compatible day grouping
export const DAYS = Object.freeze([
  {
    dayNumber: 1,
    weekday: '周一',
    title: '第一天 · 课堂抓现行与校门晨检',
    subtitle: '先上两节紧凑课堂，再守周一校门',
    seed: 10101,
    phases: LEVELS.filter((l) => l.dayNumber === 1),
  },
  {
    dayNumber: 2,
    weekday: '周三',
    title: '第二天 · 手机高发与搜包校规',
    subtitle: '英语课极限抓包 + 周三校门搜包与免查规则',
    seed: 20202,
    phases: LEVELS.filter((l) => l.dayNumber === 2),
  },
  {
    dayNumber: 3,
    weekday: '周五',
    title: '第三天 · 周末高压大考',
    subtitle: '班会终极课堂 + 周五多违禁品伪装晨检',
    seed: 30303,
    phases: LEVELS.filter((l) => l.dayNumber === 3),
  },
]);

export function getDayConfig(dayNumber) {
  return DAYS.find((d) => d.dayNumber === dayNumber) || DAYS[0];
}
