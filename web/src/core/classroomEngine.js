import {
  CLASS_BEHAVED_DURATION_MS,
  CLASS_BLIND_WARN_COOLDOWN_MS,
  CLASS_CATCH_WINDOWS_MS,
  CLASS_DURATION_MS,
  CLASS_ESCAPE_LABELS,
  CLASS_ESCAPE_PENALTY,
  CLASS_LOOKBACK_DURATION_MS,
  CLASS_MAX_LOOKBACKS,
  CLASS_PHONE_WINDOW_MS,
  CLASS_PROGRESS_MAX_POINTS,
  CLASS_REPEAT_OFFENDER_BONUS,
  CLASS_REPEAT_OFFENDER_THRESHOLD,
  CLASS_RUSH_WRITE_BOOST,
  CLASS_SEAT_COUNT,
  CLASS_STATE_POINTS,
  CLASS_STATES,
  CLASS_WRONG_TAP_PENALTY,
  DISCIPLINE_ACTIONS,
  MAX_SCORE,
  PASS_SCORE,
} from './constants.js';
import { STUDENT_ROSTER } from './days.js';
import { createRng } from './rng.js';
import { clamp, getStarsForScore } from './scoring.js';

export function createClassroomEngine(config = {}) {
  const rng = createRng(config.seed ?? 54321);
  const maxScore = config.maxScore ?? MAX_SCORE;
  const passScore = config.passScore ?? PASS_SCORE;
  const durationMs = config.durationMs ?? CLASS_DURATION_MS;
  const difficulty = config.difficulty ?? 1.0;
  const maxLookbacks = config.maxLookbacks ?? CLASS_MAX_LOOKBACKS;
  const lookbackDurationMs = config.lookbackDurationMs ?? CLASS_LOOKBACK_DURATION_MS;
  const catchWindowScale = config.catchWindowScale ?? 1.0;
  const phoneWindowMs = config.phoneWindowMs ?? CLASS_PHONE_WINDOW_MS;
  const escapePenalty = config.escapePenalty ?? CLASS_ESCAPE_PENALTY;
  const wrongTapPenalty = config.wrongTapPenalty ?? CLASS_WRONG_TAP_PENALTY;
  const rapidLookbackPenalty = config.rapidLookbackPenalty ?? true;
  const initialEscalationDelayMs = config.initialEscalationDelayMs ?? 900;
  const initialEscalationSpreadMs = config.initialEscalationSpreadMs ?? 420;
  const caughtAtGateSet = new Set(config.caughtAtGateIds || []);

  // Writing rates (% per second), tunable per level for smooth v3 beginner-to-expert curve
  const calmWriteRate = config.calmWriteRate ?? 8.2;
  const mildWriteRate = config.mildWriteRate ?? 6.6;
  const severeWriteRate = config.severeWriteRate ?? 4.6;

  function computeEscalationMs(student, seatChaos = 0) {
    const baseMin = 1900 / difficulty;
    const baseMax = 3500 / difficulty;
    let ms = baseMin + rng.next() * (baseMax - baseMin);
    // Gate strictness reward: students caught at gate escalate slower in class
    if (student.caughtAtGate) {
      ms *= 1.65;
    }
    // Chaos spreads from neighboring desks
    if (seatChaos > 0) {
      ms *= Math.max(0.68, 1 - seatChaos * 0.07);
    }
    return Math.round(ms);
  }

  function computeCatchWindowMs(stateIndex) {
    const key = CLASS_STATES[stateIndex];
    if (key === 'phone') return phoneWindowMs;
    const base = CLASS_CATCH_WINDOWS_MS[key] ?? 1200;
    const scaled = Math.round((base / Math.sqrt(difficulty)) * catchWindowScale);
    return Math.max(700, Math.min(lookbackDurationMs - 150, scaled));
  }

  const baseRoster = config.students || STUDENT_ROSTER.slice(0, CLASS_SEAT_COUNT);
  const students = baseRoster.slice(0, CLASS_SEAT_COUNT).map((base, idx) => {
    const s = {
      id: base.id || `stu_${idx + 1}`,
      name: base.name || `同学${idx + 1}`,
      gender: base.gender || (idx % 2 === 0 ? 'm' : 'f'),
      skinTone: base.skinTone || '#f8d5b8',
      seatIndex: idx,
      caughtAtGate: caughtAtGateSet.has(base.id),
      stateIndex: base.initialStateIndex ?? 0,
      behavedRemainingMs: 0,
      catchWindowActive: false,
      catchWindowTotalMs: 0,
      catchWindowRemainingMs: 0,
      phoneWindowActive: false,
      phoneWindowRemainingMs: 0,
      phoneHidden: false,
      escapedThisLookback: false,
      escapeReason: null,
      escapedFromState: null,
      feigningGood: false,
      catchCount: 0,
      isRepeatOffender: false,
      nextEscalationMs: 0,
      lastAction: null,
    };
    s.nextEscalationMs =
      base.initialEscalationMs !== undefined
        ? base.initialEscalationMs
        : Math.round(
            (initialEscalationDelayMs + idx * initialEscalationSpreadMs + rng.next() * 900) *
              (s.caughtAtGate ? 1.65 : 1)
          );
    return s;
  });

  const state = {
    id: config.id || 'classroom_phase',
    label: config.label || '课堂回头抓',
    maxScore,
    passScore,
    durationMs,
    remainingMs: durationMs,
    progress: 0,
    completedLesson: false,
    maxLookbacks,
    lookbacksLeft: maxLookbacks,
    lookbacksUsed: 0,
    lookbackDurationMs,
    phoneWindowMs,
    isLookingBack: false,
    lookbackRemainingMs: 0,
    timeSinceLastLookbackMs: 99_999,
    students,
    catchesTotal: 0,
    catchCombo: 0,
    maxCatchCombo: 0,
    phoneCatches: 0,
    phoneMisses: 0,
    escapesTotal: 0,
    chaosPenaltyPoints: 0,
    escapePenaltyPoints: 0,
    wrongTapPenaltyPoints: 0,
    chaosTickAccumMs: 0,
    bonusPoints: 0,
    repeatOffendersCount: 0,
    rushWritesCount: 0,
    blindWarnCooldownMs: 0,
    blindWarnHits: 0,
    blindWarnMisses: 0,
    finished: false,
    finishReason: null,
  };

  function getChaosLevel() {
    let severe = 0;
    let total = 0;
    for (const s of state.students) {
      if (s.stateIndex >= 2) severe += 1;
      total += s.stateIndex;
    }
    return { severe, total };
  }

  function getCurrentWriteRate() {
    const { severe, total } = getChaosLevel();
    if (severe >= 3 || state.students.some((s) => s.stateIndex === 4)) {
      return severeWriteRate;
    }
    if (severe >= 1 || total >= 3) {
      return mildWriteRate;
    }
    return calmWriteRate;
  }

  function computeScore() {
    const progressPoints = state.completedLesson
      ? CLASS_PROGRESS_MAX_POINTS
      : Math.round((state.progress / 100) * (CLASS_PROGRESS_MAX_POINTS - 10));
    const repeatBonus = state.repeatOffendersCount * CLASS_REPEAT_OFFENDER_BONUS;
    const raw =
      progressPoints +
      state.bonusPoints +
      repeatBonus -
      state.chaosPenaltyPoints -
      state.escapePenaltyPoints -
      state.wrongTapPenaltyPoints;
    return clamp(Math.round(raw), 0, state.maxScore);
  }

  function openCatchWindow(student) {
    const winMs = computeCatchWindowMs(student.stateIndex);
    student.catchWindowActive = true;
    student.catchWindowTotalMs = winMs;
    student.catchWindowRemainingMs = winMs;
    student.escapedThisLookback = false;
    student.escapeReason = null;
    student.escapedFromState = null;
    if (student.stateIndex === 4) {
      student.phoneWindowActive = true;
      student.phoneWindowRemainingMs = phoneWindowMs;
      student.phoneHidden = false;
    } else {
      student.phoneWindowActive = false;
      student.phoneWindowRemainingMs = 0;
    }
  }

  function clearLookbackStudentFlags() {
    for (const s of state.students) {
      s.feigningGood = false;
      s.catchWindowActive = false;
      s.catchWindowTotalMs = 0;
      s.catchWindowRemainingMs = 0;
      s.phoneWindowActive = false;
      s.phoneWindowRemainingMs = 0;
    }
  }

  function lookBack() {
    if (state.finished) return { ok: false, reason: 'finished' };
    if (state.isLookingBack) return { ok: false, reason: 'already_looking_back' };
    if (state.lookbacksLeft <= 0) return { ok: false, reason: 'no_lookbacks_left' };

    state.lookbacksLeft -= 1;
    state.lookbacksUsed += 1;
    state.isLookingBack = true;
    state.lookbackRemainingMs = lookbackDurationMs;

    const rapidLookback =
      rapidLookbackPenalty &&
      state.lookbacksUsed >= 2 &&
      state.timeSinceLastLookbackMs < 2400;

    const phoneAlerts = [];
    const activeTargets = [];
    let feignedCount = 0;

    for (const s of state.students) {
      s.feigningGood = false;
      s.phoneHidden = false;
      s.escapedThisLookback = false;
      s.escapeReason = null;
      s.escapedFromState = null;

      if (s.stateIndex === 4) {
        openCatchWindow(s);
        phoneAlerts.push(s.id);
        activeTargets.push({ id: s.id, state: 'phone', windowMs: s.catchWindowTotalMs });
      } else if (rapidLookback && s.stateIndex >= 1 && s.stateIndex <= 2 && rng.next() < 0.5) {
        // Spamming lookback makes light offenders alert & pretend immediately
        s.feigningGood = true;
        feignedCount += 1;
      } else if (s.stateIndex >= 1) {
        // Core Difficulty #2: EVERY misbehaving student opens a finite escape window!
        openCatchWindow(s);
        activeTargets.push({
          id: s.id,
          state: CLASS_STATES[s.stateIndex],
          windowMs: s.catchWindowTotalMs,
        });
      }
    }

    return {
      ok: true,
      lookbacksLeft: state.lookbacksLeft,
      lookbackDurationMs,
      phoneAlerts,
      activeTargets,
      feignedCount,
    };
  }

  /**
   * Allows skilled players to turn back to the blackboard early after catching cheaters,
   * preserving valuable blackboard writing time.
   */
  function turnBackEarly() {
    if (state.finished || !state.isLookingBack) {
      return { ok: false, reason: 'not_looking_back' };
    }
    state.isLookingBack = false;
    state.lookbackRemainingMs = 0;
    state.timeSinceLastLookbackMs = 0;
    clearLookbackStudentFlags();
    return { ok: true };
  }

  function catchStudent(studentId, actionId = 'call_out') {
    if (state.finished) return { ok: false, reason: 'finished' };
    if (!state.isLookingBack) return { ok: false, reason: 'not_looking_back' };

    const student = state.students.find((s) => s.id === studentId);
    if (!student) return { ok: false, reason: 'student_not_found' };

    if (student.feigningGood) {
      return { ok: false, reason: 'feigning_good', student };
    }

    if (student.phoneHidden) {
      return { ok: false, reason: 'phone_window_missed', student };
    }

    if (student.escapedThisLookback) {
      return {
        ok: false,
        reason: 'escaped_in_desk',
        escapeReason: student.escapeReason,
        student,
      };
    }

    if (student.stateIndex === 0) {
      state.wrongTapPenaltyPoints += wrongTapPenalty;
      state.catchCombo = 0;
      return {
        ok: false,
        reason: 'not_misbehaving',
        penalty: wrongTapPenalty,
        score: computeScore(),
        student,
      };
    }

    if (student.stateIndex === 4) {
      if (!student.phoneWindowActive || student.phoneWindowRemainingMs <= 0) {
        return { ok: false, reason: 'phone_window_missed', student };
      }
    } else if (!student.catchWindowActive || student.catchWindowRemainingMs <= 0) {
      return { ok: false, reason: 'escaped_in_desk', student };
    }

    const action = DISCIPLINE_ACTIONS[actionId] || DISCIPLINE_ACTIONS.call_out;
    const caughtState = CLASS_STATES[student.stateIndex];
    const wasPhone = student.stateIndex === 4;

    // Apply catch & behaved cooldown
    student.stateIndex = 0;
    student.behavedRemainingMs = CLASS_BEHAVED_DURATION_MS;
    student.catchWindowActive = false;
    student.catchWindowTotalMs = 0;
    student.catchWindowRemainingMs = 0;
    student.phoneWindowActive = false;
    student.phoneWindowRemainingMs = 0;
    student.phoneHidden = false;
    student.escapedThisLookback = false;
    student.lastAction = action.id;
    student.catchCount += 1;
    student.nextEscalationMs = computeEscalationMs(student, 0);

    let becameRepeatOffender = false;
    if (
      student.catchCount >= CLASS_REPEAT_OFFENDER_THRESHOLD &&
      !student.isRepeatOffender
    ) {
      student.isRepeatOffender = true;
      state.repeatOffendersCount += 1;
      becameRepeatOffender = true;
    }

    state.catchesTotal += 1;
    state.catchCombo += 1;
    state.maxCatchCombo = Math.max(state.maxCatchCombo, state.catchCombo);
    if (wasPhone) state.phoneCatches += 1;

    // Transparent points by severity + combo + discipline synergy
    let earned = (CLASS_STATE_POINTS[caughtState] ?? 8) + action.basePoints;
    if (action.id === 'confiscate' && (caughtState === 'novel' || wasPhone)) {
      earned += 2;
    }
    if (state.catchCombo >= 2) {
      earned += (state.catchCombo - 1) * 3;
    }
    if (action.id === 'stand') {
      for (const other of state.students) {
        if (
          other.id !== student.id &&
          Math.abs(other.seatIndex - student.seatIndex) === 1 &&
          other.behavedRemainingMs <= 0
        ) {
          other.nextEscalationMs += 1500;
        }
      }
    }

    state.bonusPoints += earned;

    return {
      ok: true,
      student,
      caughtState,
      wasPhone,
      action: action.id,
      actionLabel: action.label,
      earnedPoints: earned,
      combo: state.catchCombo,
      catchCount: student.catchCount,
      becameRepeatOffender,
      behavedDurationMs: CLASS_BEHAVED_DURATION_MS,
      score: computeScore(),
    };
  }

  /**
   * Anti-dead-time mechanic #1 (when 4 lookbacks are exhausted):
   * Teacher rapidly writes chalk on blackboard to sprint toward 100% progress,
   * at the trade-off of slight chalk noise emboldening rowdy students.
   */
  function rushWrite() {
    if (state.finished) return { ok: false, reason: 'finished' };
    if (state.isLookingBack) return { ok: false, reason: 'looking_back' };
    if (state.lookbacksLeft > 0) return { ok: false, reason: 'lookbacks_still_available' };

    state.rushWritesCount += 1;
    state.progress = Math.min(100, state.progress + CLASS_RUSH_WRITE_BOOST);

    // Risk-reward trade-off: loud chalk tapping slightly accelerates misbehavior
    for (const s of state.students) {
      if (s.behavedRemainingMs <= 0 && s.stateIndex < CLASS_STATES.length - 1) {
        s.nextEscalationMs = Math.max(250, s.nextEscalationMs - 220);
      }
    }

    if (state.progress >= 100) {
      state.progress = 100;
      state.completedLesson = true;
      state.finished = true;
      state.finishReason = 'lesson_completed';
    }

    return {
      ok: true,
      progress: state.progress,
      boost: CLASS_RUSH_WRITE_BOOST,
      completedLesson: state.completedLesson,
      score: computeScore(),
    };
  }

  /**
   * Anti-dead-time mechanic #2 (when 4 lookbacks are exhausted):
   * Teacher calls out a suspicious desk without turning around based on desk cues.
   * Hit (stateIndex >= 2) quiets them & awards +4 pts; miss (innocent) penalizes -5 pts!
   */
  function blindWarn(studentId) {
    if (state.finished) return { ok: false, reason: 'finished' };
    if (state.isLookingBack) return { ok: false, reason: 'looking_back' };
    if (state.lookbacksLeft > 0) return { ok: false, reason: 'lookbacks_still_available' };
    if (state.blindWarnCooldownMs > 0) return { ok: false, reason: 'cooldown' };

    const student = state.students.find((s) => s.id === studentId);
    if (!student) return { ok: false, reason: 'student_not_found' };

    state.blindWarnCooldownMs = CLASS_BLIND_WARN_COOLDOWN_MS;

    if (student.stateIndex >= 2) {
      const prevState = CLASS_STATES[student.stateIndex];
      student.stateIndex = Math.max(0, student.stateIndex - 2);
      student.behavedRemainingMs = 4_000;
      student.nextEscalationMs = computeEscalationMs(student, 0);
      state.blindWarnHits += 1;
      state.catchCombo += 1;
      state.maxCatchCombo = Math.max(state.maxCatchCombo, state.catchCombo);
      const earned = 4;
      state.bonusPoints += earned;
      return {
        ok: true,
        hit: true,
        student,
        prevState,
        earnedPoints: earned,
        combo: state.catchCombo,
        score: computeScore(),
      };
    }

    const penalty = 5;
    state.blindWarnMisses += 1;
    state.wrongTapPenaltyPoints += penalty;
    state.catchCombo = 0;
    return {
      ok: true,
      hit: false,
      student,
      penalty,
      score: computeScore(),
    };
  }

  /**
   * Helper for deterministic testing / scripted tutorial events.
   */
  function setStudentState(studentId, stateIndex) {
    const student = state.students.find((s) => s.id === studentId);
    if (!student) return false;
    student.stateIndex = clamp(stateIndex, 0, CLASS_STATES.length - 1);
    student.behavedRemainingMs = 0;
    student.phoneHidden = false;
    student.escapedThisLookback = false;
    student.escapeReason = null;
    if (student.stateIndex >= 1 && state.isLookingBack) {
      openCatchWindow(student);
    } else if (student.stateIndex === 0) {
      student.catchWindowActive = false;
      student.catchWindowRemainingMs = 0;
      student.phoneWindowActive = false;
      student.phoneWindowRemainingMs = 0;
    }
    return true;
  }

  function tick(dtMs) {
    if (state.finished || dtMs <= 0) return { events: [] };
    const events = [];

    state.remainingMs = Math.max(0, state.remainingMs - dtMs);
    if (state.blindWarnCooldownMs > 0) {
      state.blindWarnCooldownMs = Math.max(0, state.blindWarnCooldownMs - dtMs);
    }

    if (state.isLookingBack) {
      // Blackboard progress PAUSED during lookback!
      state.lookbackRemainingMs = Math.max(0, state.lookbackRemainingMs - dtMs);

      for (const s of state.students) {
        if (s.catchWindowActive) {
          s.catchWindowRemainingMs = Math.max(0, s.catchWindowRemainingMs - dtMs);
          if (s.phoneWindowActive) {
            s.phoneWindowRemainingMs = Math.max(0, s.phoneWindowRemainingMs - dtMs);
          }

          if (s.catchWindowRemainingMs <= 0) {
            const fromState = CLASS_STATES[s.stateIndex];
            const wasPhone = s.stateIndex === 4;
            s.catchWindowActive = false;
            s.catchWindowRemainingMs = 0;
            s.phoneWindowActive = false;
            s.phoneWindowRemainingMs = 0;
            s.escapedThisLookback = true;
            s.escapedFromState = fromState;
            s.escapeReason =
              wasPhone || fromState === 'novel' ? 'hid_in_desk' : 'feigned_normal';
            if (wasPhone) {
              s.phoneHidden = true;
              state.phoneMisses += 1;
            }
            s.stateIndex = 0;
            s.nextEscalationMs = computeEscalationMs(s, 0);
            state.escapesTotal += 1;
            state.escapePenaltyPoints += escapePenalty;
            state.catchCombo = 0;
            events.push({
              type: wasPhone ? 'phone_missed' : 'cheater_escaped',
              studentId: s.id,
              studentName: s.name,
              fromState,
              escapeReason: s.escapeReason,
              penalty: escapePenalty,
              label: CLASS_ESCAPE_LABELS[fromState] || '藏进抽屉抓不到了！',
            });
          }
        }
      }

      if (state.lookbackRemainingMs <= 0) {
        state.isLookingBack = false;
        state.timeSinceLastLookbackMs = 0;
        clearLookbackStudentFlags();
        events.push({ type: 'lookback_ended' });
      }
    } else {
      // Teacher writing on blackboard -> progress advances!
      state.timeSinceLastLookbackMs += dtMs;
      const writeRate = getCurrentWriteRate();
      state.progress = Math.min(100, state.progress + (writeRate * dtMs) / 1000);

      if (state.progress >= 100) {
        state.progress = 100;
        state.completedLesson = true;
        state.finished = true;
        state.finishReason = 'lesson_completed';
        events.push({ type: 'lesson_completed' });
        return { events };
      }

      const { severe } = getChaosLevel();

      // Update student escalation
      for (const s of state.students) {
        s.phoneHidden = false;
        s.escapedThisLookback = false;
        if (s.behavedRemainingMs > 0) {
          s.behavedRemainingMs = Math.max(0, s.behavedRemainingMs - dtMs);
          continue;
        }
        if (s.stateIndex < CLASS_STATES.length - 1) {
          s.nextEscalationMs -= dtMs;
          if (s.nextEscalationMs <= 0) {
            s.stateIndex += 1;
            s.nextEscalationMs = computeEscalationMs(s, severe);
            events.push({
              type: 'student_escalated',
              studentId: s.id,
              state: CLASS_STATES[s.stateIndex],
              stateIndex: s.stateIndex,
            });
          }
        }
      }

      // Chaos spreading penalty when teacher ignores classroom too long
      const chaosScore = state.students.reduce(
        (sum, s) => sum + Math.max(0, s.stateIndex - 1),
        0
      );
      if (chaosScore >= 4) {
        state.chaosTickAccumMs += dtMs;
        if (state.chaosTickAccumMs >= 3000) {
          state.chaosTickAccumMs -= 3000;
          state.chaosPenaltyPoints += 2;
          events.push({ type: 'chaos_penalty', totalPenalty: state.chaosPenaltyPoints });
        }
      }
    }

    if (state.remainingMs <= 0 && !state.finished) {
      state.finished = true;
      state.completedLesson = state.progress >= 100;
      state.finishReason = state.completedLesson ? 'lesson_completed' : 'time_up';
      events.push({ type: 'time_up', completedLesson: state.completedLesson });
    }

    return { events };
  }

  function getSnapshot() {
    const score = computeScore();
    const { total: chaosTotal } = getChaosLevel();
    return {
      ...state,
      score,
      passLine: state.passScore,
      passedNow: score >= state.passScore && state.completedLesson,
      writeRate: getCurrentWriteRate(),
      chaosRatio: clamp(chaosTotal / 12, 0, 1),
      canInteractWhenExhausted:
        !state.finished && !state.isLookingBack && state.lookbacksLeft === 0,
      students: state.students.map((s) => ({
        ...s,
        state: CLASS_STATES[s.stateIndex],
      })),
    };
  }

  function getSummary() {
    const score = computeScore();
    const passed = score >= state.passScore && state.completedLesson;
    return {
      id: state.id,
      type: 'classroom',
      label: state.label,
      score,
      maxScore: state.maxScore,
      passLine: state.passScore,
      passed,
      stars: getStarsForScore(score, state.completedLesson),
      progress: Math.round(state.progress),
      completedLesson: state.completedLesson,
      lookbacksUsed: state.lookbacksUsed,
      lookbacksLeft: state.lookbacksLeft,
      catchesTotal: state.catchesTotal,
      maxCatchCombo: state.maxCatchCombo,
      phoneCatches: state.phoneCatches,
      phoneMisses: state.phoneMisses,
      escapesTotal: state.escapesTotal,
      rushWritesCount: state.rushWritesCount,
      blindWarnHits: state.blindWarnHits,
      blindWarnMisses: state.blindWarnMisses,
      chaosPenaltyPoints: state.chaosPenaltyPoints,
      escapePenaltyPoints: state.escapePenaltyPoints,
      wrongTapPenaltyPoints: state.wrongTapPenaltyPoints,
      repeatOffendersCount: state.repeatOffendersCount,
      finishReason: state.finishReason,
    };
  }

  return {
    lookBack,
    turnBackEarly,
    catchStudent,
    rushWrite,
    blindWarn,
    setStudentState,
    tick,
    getSnapshot,
    getSummary,
  };
}
