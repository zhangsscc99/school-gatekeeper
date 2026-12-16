import {
  CLASS_BEHAVED_DURATION_MS,
  CLASS_DURATION_MS,
  CLASS_LOOKBACK_DURATION_MS,
  CLASS_MAX_LOOKBACKS,
  CLASS_PHONE_WINDOW_MS,
  CLASS_REPEAT_OFFENDER_BONUS,
  CLASS_REPEAT_OFFENDER_THRESHOLD,
  CLASS_SEAT_COUNT,
  CLASS_STATES,
  DISCIPLINE_ACTIONS,
} from './constants.js';
import { STUDENT_ROSTER } from './days.js';
import { createRng } from './rng.js';
import { clamp } from './scoring.js';

export function createClassroomEngine(config = {}) {
  const rng = createRng(config.seed ?? 54321);
  const maxScore = config.maxScore ?? 30;
  const durationMs = config.durationMs ?? CLASS_DURATION_MS;
  const difficulty = config.difficulty ?? 1.0;
  const caughtAtGateSet = new Set(config.caughtAtGateIds || []);

  // Writing rate per second (% of 100):
  // Calm (~2.15%/s => 46.5s), mild chaos (~1.92%/s => 52.1s), severe chaos (~1.52%/s => 65.8s -> fails 60s)
  const calmWriteRate = config.calmWriteRate ?? 2.15;
  const mildWriteRate = config.mildWriteRate ?? 1.92;
  const severeWriteRate = config.severeWriteRate ?? 1.52;

  function computeEscalationMs(student, seatChaos = 0) {
    const baseMin = 5500 / difficulty;
    const baseMax = 10500 / difficulty;
    let ms = baseMin + rng.next() * (baseMax - baseMin);
    // Morning strictness reward: students caught at gate are much calmer in class
    if (student.caughtAtGate) {
      ms *= 1.65;
    }
    // Chaos spreads from neighboring desks
    if (seatChaos > 0) {
      ms *= Math.max(0.68, 1 - seatChaos * 0.07);
    }
    return Math.round(ms);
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
      phoneWindowActive: false,
      phoneWindowRemainingMs: 0,
      phoneHidden: false,
      feigningGood: false,
      catchCount: 0,
      isRepeatOffender: false,
      nextEscalationMs: 0,
      lastAction: null,
    };
    s.nextEscalationMs =
      base.initialEscalationMs !== undefined
        ? base.initialEscalationMs
        : Math.round((2400 + idx * 900 + rng.next() * 2500) * (s.caughtAtGate ? 1.65 : 1));
    return s;
  });

  const state = {
    id: config.id || 'classroom_phase',
    label: config.label || '课堂回头抓',
    maxScore,
    durationMs,
    remainingMs: durationMs,
    progress: 0,
    completedLesson: false,
    maxLookbacks: CLASS_MAX_LOOKBACKS,
    lookbacksLeft: CLASS_MAX_LOOKBACKS,
    lookbacksUsed: 0,
    isLookingBack: false,
    lookbackRemainingMs: 0,
    timeSinceLastLookbackMs: 99_999,
    students,
    catchesTotal: 0,
    phoneCatches: 0,
    phoneMisses: 0,
    chaosPenaltyPoints: 0,
    chaosTickAccumMs: 0,
    bonusPoints: 0,
    repeatOffendersCount: 0,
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
    // 18 base points for finishing blackboard progress (proportional if unfinished)
    const progressPoints = state.completedLesson
      ? 18
      : Math.round((state.progress / 100) * 12);
    const repeatBonus = state.repeatOffendersCount * CLASS_REPEAT_OFFENDER_BONUS;
    const raw =
      progressPoints + state.bonusPoints + repeatBonus - state.chaosPenaltyPoints;
    return clamp(Math.round(raw), 0, state.maxScore);
  }

  function triggerPhoneWindow(student) {
    student.phoneWindowActive = true;
    student.phoneWindowRemainingMs = CLASS_PHONE_WINDOW_MS;
    student.phoneHidden = false;
  }

  function lookBack() {
    if (state.finished) return { ok: false, reason: 'finished' };
    if (state.isLookingBack) return { ok: false, reason: 'already_looking_back' };
    if (state.lookbacksLeft <= 0) return { ok: false, reason: 'no_lookbacks_left' };

    state.lookbacksLeft -= 1;
    state.lookbacksUsed += 1;
    state.isLookingBack = true;
    state.lookbackRemainingMs = CLASS_LOOKBACK_DURATION_MS;

    const rapidLookback =
      state.lookbacksUsed >= 2 && state.timeSinceLastLookbackMs < 5500;

    const phoneAlerts = [];
    let feignedCount = 0;

    for (const s of state.students) {
      s.feigningGood = false;
      s.phoneHidden = false;

      if (s.stateIndex === 4) {
        // Student is on phone -> open exact 0.5s catch window!
        triggerPhoneWindow(s);
        phoneAlerts.push(s.id);
      } else if (rapidLookback && s.stateIndex >= 1 && s.stateIndex <= 3) {
        // Students learn to feign good behavior if teacher spams look-backs
        if (rng.next() < 0.6) {
          s.feigningGood = true;
          feignedCount += 1;
        }
      }
    }

    return {
      ok: true,
      lookbacksLeft: state.lookbacksLeft,
      lookbackDurationMs: CLASS_LOOKBACK_DURATION_MS,
      phoneAlerts,
      feignedCount,
    };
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

    if (student.stateIndex === 0) {
      return { ok: false, reason: 'not_misbehaving', student };
    }

    if (student.stateIndex === 4) {
      if (!student.phoneWindowActive || student.phoneWindowRemainingMs <= 0) {
        return { ok: false, reason: 'phone_window_missed', student };
      }
    }

    const action = DISCIPLINE_ACTIONS[actionId] || DISCIPLINE_ACTIONS.call_out;
    const caughtState = CLASS_STATES[student.stateIndex];
    const wasPhone = student.stateIndex === 4;

    // Apply catch & 10-second behaved cooldown
    student.stateIndex = 0;
    student.behavedRemainingMs = CLASS_BEHAVED_DURATION_MS;
    student.phoneWindowActive = false;
    student.phoneWindowRemainingMs = 0;
    student.phoneHidden = false;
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
    if (wasPhone) state.phoneCatches += 1;

    // Discipline synergy bonus
    let earned = action.basePoints;
    if (wasPhone) earned += 3;
    if (action.id === 'confiscate' && (caughtState === 'novel' || wasPhone)) {
      earned += 1;
    }
    if (action.id === 'stand') {
      // Making a student stand slightly intimidates neighboring desks
      for (const other of state.students) {
        if (
          other.id !== student.id &&
          Math.abs(other.seatIndex - student.seatIndex) === 1 &&
          other.behavedRemainingMs <= 0
        ) {
          other.nextEscalationMs += 2000;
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
      catchCount: student.catchCount,
      becameRepeatOffender,
      behavedDurationMs: CLASS_BEHAVED_DURATION_MS,
      score: computeScore(),
    };
  }

  /**
   * Helper for deterministic testing / scripted tutorial phone event.
   */
  function setStudentState(studentId, stateIndex) {
    const student = state.students.find((s) => s.id === studentId);
    if (!student) return false;
    student.stateIndex = clamp(stateIndex, 0, CLASS_STATES.length - 1);
    student.behavedRemainingMs = 0;
    student.phoneHidden = false;
    if (student.stateIndex === 4 && state.isLookingBack) {
      triggerPhoneWindow(student);
    } else if (student.stateIndex !== 4) {
      student.phoneWindowActive = false;
      student.phoneWindowRemainingMs = 0;
    }
    return true;
  }

  function tick(dtMs) {
    if (state.finished || dtMs <= 0) return { events: [] };
    const events = [];

    state.remainingMs = Math.max(0, state.remainingMs - dtMs);

    if (state.isLookingBack) {
      // Blackboard progress PAUSED during lookback!
      state.lookbackRemainingMs = Math.max(0, state.lookbackRemainingMs - dtMs);

      for (const s of state.students) {
        if (s.phoneWindowActive) {
          s.phoneWindowRemainingMs = Math.max(0, s.phoneWindowRemainingMs - dtMs);
          if (s.phoneWindowRemainingMs <= 0) {
            s.phoneWindowActive = false;
            s.phoneHidden = true;
            s.stateIndex = 0;
            state.phoneMisses += 1;
            s.nextEscalationMs = computeEscalationMs(s, 0);
            events.push({ type: 'phone_missed', studentId: s.id, studentName: s.name });
          }
        }
      }

      if (state.lookbackRemainingMs <= 0) {
        state.isLookingBack = false;
        state.timeSinceLastLookbackMs = 0;
        for (const s of state.students) {
          s.feigningGood = false;
          s.phoneWindowActive = false;
          s.phoneWindowRemainingMs = 0;
        }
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
        if (state.chaosTickAccumMs >= 5000) {
          state.chaosTickAccumMs -= 5000;
          state.chaosPenaltyPoints += 1;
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
    return {
      ...state,
      score: computeScore(),
      writeRate: getCurrentWriteRate(),
      students: state.students.map((s) => ({
        ...s,
        state: CLASS_STATES[s.stateIndex],
      })),
    };
  }

  function getSummary() {
    return {
      id: state.id,
      type: 'classroom',
      label: state.label,
      score: computeScore(),
      maxScore: state.maxScore,
      progress: Math.round(state.progress),
      completedLesson: state.completedLesson,
      lookbacksUsed: state.lookbacksUsed,
      lookbacksLeft: state.lookbacksLeft,
      catchesTotal: state.catchesTotal,
      phoneCatches: state.phoneCatches,
      phoneMisses: state.phoneMisses,
      chaosPenaltyPoints: state.chaosPenaltyPoints,
      repeatOffendersCount: state.repeatOffendersCount,
      finishReason: state.finishReason,
    };
  }

  return {
    lookBack,
    catchStudent,
    setStudentState,
    tick,
    getSnapshot,
    getSummary,
  };
}
