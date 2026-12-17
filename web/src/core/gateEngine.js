import {
  CONTRABAND_INFO,
  GATE_BASE_DWELL_MS,
  GATE_BASE_SCORE,
  GATE_MAX_SEARCHES,
  GATE_SCORE_CORRECT,
  GATE_SCORE_MISSED_VIOLATION,
  GATE_SCORE_SEARCH_HIT,
  GATE_SCORE_SEARCH_MISS,
  GATE_SCORE_WRONG_BLOCK,
  GATE_SEARCH_EXTRA_DWELL_MS,
  GATE_SHIFT_DURATION_MS,
  MAX_SCORE,
  PASS_SCORE,
  VISIBLE_RULE_CHECK_LABELS,
  VISIBLE_VIOLATION_LABELS,
} from './constants.js';
import { STUDENT_ROSTER } from './days.js';
import { createRng } from './rng.js';
import { clamp, getStarsForScore } from './scoring.js';

export function getComboMultiplier(combo) {
  if (combo >= 6) return 1.5;
  if (combo >= 4) return 1.3;
  if (combo >= 2) return 1.15;
  return 1.0;
}

export function evaluateStudentAgainstRule(student, rule) {
  const activeSet = new Set(rule?.activeVisible || []);
  const exemptSet = new Set(rule?.exemptVisible || []);
  const traits = student?.visibleTraits || [];

  const activeVisibleViolations = traits.filter(
    (t) => activeSet.has(t) && !exemptSet.has(t)
  );
  const exemptVisibleTraits = traits.filter((t) => exemptSet.has(t));
  const hasContraband = Boolean(student?.contraband);
  const shouldBlock = activeVisibleViolations.length > 0 || hasContraband;

  return {
    activeVisibleViolations,
    exemptVisibleTraits,
    hasContraband,
    contraband: student?.contraband || null,
    shouldBlock,
  };
}

/**
 * Builds the player-facing per-student rule checklist (今日校规逐项清单)
 * so the player can read every check item's status at a glance:
 * - active visible rules -> 'violation' (异常) or 'ok' (正常)
 * - exempt rules ("昨日不查") -> 'exempt' (今日免查)
 * - bag search (when allowed) -> 'violation' (已查·搜出违禁品), 'ok' (已查·清白),
 *   'suspicious' (未查·发现线索), or 'unchecked' (未查)
 */
export function buildGateChecklist(student, rule, allowSearch = true) {
  if (!student || !rule) return [];
  const traits = new Set(student.visibleTraits || []);
  const items = [];

  for (const key of rule.activeVisible || []) {
    const violated = traits.has(key);
    items.push({
      key,
      label: VISIBLE_RULE_CHECK_LABELS[key] || key,
      status: violated ? 'violation' : 'ok',
      statusText: violated ? VISIBLE_VIOLATION_LABELS[key] || '异常' : '正常',
    });
  }

  for (const key of rule.exemptVisible || []) {
    const present = traits.has(key);
    items.push({
      key,
      label: VISIBLE_RULE_CHECK_LABELS[key] || key,
      status: 'exempt',
      statusText: present ? '今日免查(放行)' : '今日免查',
    });
  }

  if (allowSearch) {
    if (student.contrabandRevealed && student.contraband) {
      const info = CONTRABAND_INFO[student.contraband];
      items.push({
        key: 'bag_search',
        label: '书包暗查',
        status: 'violation',
        statusText: `搜出${info?.label || '违禁品'}`,
      });
    } else if (student.searched) {
      items.push({
        key: 'bag_search',
        label: '书包暗查',
        status: 'ok',
        statusText: '已查·清白',
      });
    } else if (student.contraband && !student.disguised) {
      const info = CONTRABAND_INFO[student.contraband];
      items.push({
        key: 'bag_search',
        label: '书包暗查',
        status: 'suspicious',
        statusText: `未查·${info?.icon || '⚠'}有线索`,
      });
    } else {
      items.push({
        key: 'bag_search',
        label: '书包暗查',
        status: 'unchecked',
        statusText: '未查',
      });
    }
  }

  return items;
}

const CONTRABAND_TYPES = Object.keys(CONTRABAND_INFO);

export function generateGateQueue(config, rng) {
  const count = config.studentCount ?? 6;
  const contrabandCount = Math.min(config.contrabandCount ?? 0, count);
  const disguiseCount = Math.min(config.disguiseCount ?? 0, contrabandCount);
  const rule = config.rule;
  const roster = rng.shuffle(STUDENT_ROSTER);

  const students = [];
  for (let i = 0; i < count; i++) {
    const base = roster[i % roster.length];
    students.push({
      id: base.id,
      queueIndex: i,
      name: base.name,
      gender: base.gender,
      skinTone: base.skinTone,
      shirtTone: base.shirtTone,
      visibleTraits: [],
      contraband: null,
      disguised: false,
      searched: false,
      contrabandRevealed: false,
    });
  }

  // Place hidden contraband students (clean on surface so clues & search matter!)
  const contrabandIndices = [];
  if (contrabandCount > 0) {
    const candidateIndices = rng.shuffle(
      students.map((_, idx) => idx).filter((idx) => idx > 0)
    );
    for (let i = 0; i < contrabandCount && i < candidateIndices.length; i++) {
      const idx = candidateIndices[i];
      contrabandIndices.push(idx);
      students[idx].contraband =
        CONTRABAND_TYPES[(i + (config.seed || 0)) % CONTRABAND_TYPES.length];
      students[idx].disguised = i < disguiseCount;
    }
  }

  const contrabandSet = new Set(contrabandIndices);
  const nonContrabandIndices = students
    .map((_, idx) => idx)
    .filter((idx) => !contrabandSet.has(idx));

  // Guarantee an exempt-trait decoy when rule has exemptVisible ("昨日规则今日不查")
  const exemptIndices = new Set();
  if (rule?.exemptVisible?.length > 0 && nonContrabandIndices.length >= 2) {
    const decoyIdx = nonContrabandIndices[1];
    students[decoyIdx].visibleTraits.push(rule.exemptVisible[0]);
    exemptIndices.add(decoyIdx);
  }

  const activeVisiblePool = rule?.activeVisible || ['no_scarf'];
  const eligibleForVisible = nonContrabandIndices.filter(
    (idx) => !exemptIndices.has(idx)
  );

  // First student in Monday gate always has a clear visible violation for crisp onboarding
  if ((config.id === 'lv3_gate_mon' || config.id === 'd1_gate_am') && eligibleForVisible.includes(0)) {
    students[0].visibleTraits.push('no_scarf');
  }

  let visibleAssigned = students.filter(
    (s) => s.visibleTraits.length > 0 && !exemptIndices.has(s.queueIndex)
  ).length;
  const targetVisible = Math.max(2, Math.ceil(eligibleForVisible.length * 0.55));

  for (const idx of eligibleForVisible) {
    if (students[idx].visibleTraits.length > 0) continue;
    if (visibleAssigned >= targetVisible) break;
    if (idx % 2 === 0 || visibleAssigned < 2) {
      const trait = activeVisiblePool[visibleAssigned % activeVisiblePool.length];
      students[idx].visibleTraits.push(trait);
      visibleAssigned++;
    }
  }

  if (config.id === 'lv3_gate_mon' || config.id === 'd1_gate_pm') {
    const hairCount = students.filter((s) => s.visibleTraits.includes('long_hair')).length;
    if (hairCount < 2) {
      for (const s of students) {
        if (s.visibleTraits.length === 0) {
          s.visibleTraits.push('long_hair');
          break;
        }
      }
    }
  }

  return students;
}

export function createGateEngine(config = {}) {
  const rng = createRng(config.seed ?? 12345);
  const maxScore = config.maxScore ?? MAX_SCORE;
  const passScore = config.passScore ?? PASS_SCORE;
  const baseScore =
    config.baseScore !== undefined ? config.baseScore : Math.min(GATE_BASE_SCORE, Math.round(maxScore * 0.5));
  const durationMs = config.durationMs ?? GATE_SHIFT_DURATION_MS;
  const speedMultiplier = config.speedMultiplier ?? 1.0;
  const dwellDurationMs = Math.round(GATE_BASE_DWELL_MS / speedMultiplier);
  const allowSearch = config.allowSearch !== undefined ? config.allowSearch : true;
  const rule = config.rule || {
    id: 'default_scarf',
    weekday: '周一',
    focusType: 'no_scarf',
    focusLabel: '红领巾',
    activeVisible: ['no_scarf'],
    exemptVisible: [],
    blackboardTitle: '周一校规重点：红领巾',
    blackboardNote: '没戴红领巾一律拦下',
  };

  const queue = config.students
    ? config.students.map((s, i) => ({
        queueIndex: i,
        visibleTraits: [],
        contraband: null,
        disguised: false,
        searched: false,
        contrabandRevealed: false,
        skinTone: '#f8d5b8',
        shirtTone: '#e8f0fe',
        gender: 'm',
        ...s,
      }))
    : generateGateQueue({ ...config, rule }, rng);

  const state = {
    id: config.id || 'gate_phase',
    label: config.label || '校门口晨检',
    rule,
    allowSearch,
    maxScore,
    passScore,
    score: baseScore,
    durationMs,
    remainingMs: durationMs,
    dwellDurationMs,
    dwellRemainingMs: dwellDurationMs,
    maxSearches: GATE_MAX_SEARCHES,
    searchesLeft: GATE_MAX_SEARCHES,
    queue,
    currentIndex: 0,
    combo: 0,
    maxCombo: 0,
    correctCount: 0,
    missedCount: 0,
    wrongBlockCount: 0,
    timeoutMissCount: 0,
    searchHitCount: 0,
    searchMissCount: 0,
    caughtStudentIds: new Set(),
    history: [],
    finished: queue.length === 0,
    finishReason: queue.length === 0 ? 'queue_cleared' : null,
  };

  function getCurrentStudent() {
    if (state.finished || state.currentIndex >= state.queue.length) return null;
    return state.queue[state.currentIndex];
  }

  function advanceQueue() {
    state.currentIndex += 1;
    if (state.currentIndex >= state.queue.length) {
      state.finished = true;
      state.finishReason = 'queue_cleared';
      state.dwellRemainingMs = 0;
    } else {
      state.dwellRemainingMs = state.dwellDurationMs;
    }
  }

  function searchCurrent() {
    if (state.finished) return { ok: false, reason: 'finished' };
    if (!state.allowSearch) return { ok: false, reason: 'search_locked' };
    const student = getCurrentStudent();
    if (!student) return { ok: false, reason: 'no_student' };
    if (student.searched) return { ok: false, reason: 'already_searched' };
    if (state.searchesLeft <= 0) return { ok: false, reason: 'no_searches_left' };

    state.searchesLeft -= 1;
    student.searched = true;

    if (student.contraband) {
      student.contrabandRevealed = true;
      state.searchHitCount += 1;
      const deltaScore = GATE_SCORE_SEARCH_HIT;
      state.score = clamp(state.score + deltaScore, 0, state.maxScore);
      state.dwellRemainingMs = Math.max(
        state.dwellRemainingMs,
        GATE_SEARCH_EXTRA_DWELL_MS
      );
      return {
        ok: true,
        hit: true,
        contraband: student.contraband,
        contrabandLabel: CONTRABAND_INFO[student.contraband]?.label || student.contraband,
        deltaScore,
        searchesLeft: state.searchesLeft,
        student,
      };
    }

    state.searchMissCount += 1;
    const deltaScore = GATE_SCORE_SEARCH_MISS;
    state.score = clamp(state.score + deltaScore, 0, state.maxScore);
    state.dwellRemainingMs = Math.max(state.dwellRemainingMs, 2000);
    return {
      ok: true,
      hit: false,
      contraband: null,
      contrabandLabel: null,
      deltaScore,
      searchesLeft: state.searchesLeft,
      student,
    };
  }

  function judge(decision, { isTimeout = false } = {}) {
    if (state.finished) return { ok: false, reason: 'finished' };
    const student = getCurrentStudent();
    if (!student) return { ok: false, reason: 'no_student' };

    const evaluation = evaluateStudentAgainstRule(student, state.rule);
    const correct =
      (decision === 'block' && evaluation.shouldBlock) ||
      (decision === 'pass' && !evaluation.shouldBlock);

    let deltaScore = 0;
    let outcome = 'correct';
    let multiplier = 1.0;

    if (correct) {
      state.combo += 1;
      state.maxCombo = Math.max(state.maxCombo, state.combo);
      multiplier = getComboMultiplier(state.combo);
      deltaScore = Math.round(GATE_SCORE_CORRECT * multiplier);
      state.correctCount += 1;
      if (decision === 'block') {
        state.caughtStudentIds.add(student.id);
      }
      outcome = decision === 'block' ? 'correct_block' : 'correct_pass';
    } else {
      state.combo = 0;
      if (decision === 'pass') {
        deltaScore = GATE_SCORE_MISSED_VIOLATION;
        state.missedCount += 1;
        if (isTimeout) state.timeoutMissCount += 1;
        outcome = isTimeout ? 'timeout_missed' : 'missed_violation';
      } else {
        deltaScore = GATE_SCORE_WRONG_BLOCK;
        state.wrongBlockCount += 1;
        outcome = 'wrong_block';
      }
    }

    state.score = clamp(state.score + deltaScore, 0, state.maxScore);

    const record = {
      ok: true,
      decision,
      correct,
      outcome,
      deltaScore,
      combo: state.combo,
      multiplier,
      student,
      evaluation,
      score: state.score,
    };
    state.history.push(record);
    advanceQueue();
    return record;
  }

  function tick(dtMs) {
    if (state.finished || dtMs <= 0) return { events: [] };
    const events = [];

    state.remainingMs = Math.max(0, state.remainingMs - dtMs);
    if (state.remainingMs <= 0) {
      state.finished = true;
      state.finishReason = 'time_up';
      events.push({ type: 'time_up' });
      return { events };
    }

    state.dwellRemainingMs = Math.max(0, state.dwellRemainingMs - dtMs);
    if (state.dwellRemainingMs <= 0 && !state.finished) {
      const res = judge('pass', { isTimeout: true });
      events.push({ type: 'auto_pass', result: res });
    }

    return { events };
  }

  function getSnapshot() {
    const currentStudent = getCurrentStudent();
    return {
      ...state,
      passLine: state.passScore,
      currentStudent,
      checklist: currentStudent
        ? buildGateChecklist(currentStudent, state.rule, state.allowSearch)
        : [],
      remainingCount: Math.max(0, state.queue.length - state.currentIndex),
      caughtStudentIds: [...state.caughtStudentIds],
      comboMultiplier: getComboMultiplier(state.combo),
    };
  }

  function getSummary() {
    const score = Math.round(state.score);
    const passed = score >= state.passScore;
    return {
      id: state.id,
      type: 'gate',
      label: state.label,
      score,
      maxScore: state.maxScore,
      passLine: state.passScore,
      passed,
      stars: getStarsForScore(score, true),
      correctCount: state.correctCount,
      missedCount: state.missedCount,
      wrongBlockCount: state.wrongBlockCount,
      searchHitCount: state.searchHitCount,
      searchMissCount: state.searchMissCount,
      searchesUsed: state.maxSearches - state.searchesLeft,
      maxCombo: state.maxCombo,
      caughtStudentIds: [...state.caughtStudentIds],
      finishReason: state.finishReason,
    };
  }

  return {
    getCurrentStudent,
    searchCurrent,
    judge,
    tick,
    getSnapshot,
    getSummary,
    evaluateCurrent() {
      const s = getCurrentStudent();
      return s ? evaluateStudentAgainstRule(s, state.rule) : null;
    },
  };
}
