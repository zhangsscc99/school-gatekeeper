import {
  STORAGE_PREFIX,
  TUTORIAL_BEAT_DURATION_MS,
  TUTORIAL_YIELD_RETURN_MS,
} from './constants.js';

export const TUTORIAL_KEYS = Object.freeze({
  SKIPPED: `${STORAGE_PREFIX}tutorial.skipped`,
  SEEN_STEPS: `${STORAGE_PREFIX}tutorial.seenSteps`,
  FIRST_RUN_DONE: `${STORAGE_PREFIX}tutorial.firstRunDone`,
});

/**
 * Strictly ordered v2 tutorial steps matching the new level order (Classroom FIRST -> Gate SECOND):
 * 1. First Classroom (first_class):
 *    - How to score & 60-pt pass line
 *    - Difficulty #1: Lookback timing & 4-use limit (don't spam)
 *    - Blackboard progress bar (must hit 100%)
 *    - Student misbehavior escalation (distracted -> sleeping -> novel -> phone)
 *    - Difficulty #2: Fast timed tap after turning around (or they hide in desk/feign)
 *    - 0.5s phone catch window & big score reward
 * 2. First Gate (first_gate):
 *    - Gate scoring & 60-pt pass line
 *    - Rule checklist & Block/Pass actions
 * 3. Search Gate (gate_search_stage):
 *    - Bag search clues & 4-search risk/reward
 *    - Daily rule switching (exempt yesterday's focus)
 */
export const TUTORIAL_STEPS = Object.freeze([
  {
    id: 'class_goal_score',
    stage: 'first_class',
    target: 'class-score-hud',
    text: '60分过关：写满板书+45分，抓作弊狂加分！',
    requiredActions: 2,
    actionEvent: 'class_lookback',
    beatText: null,
  },
  {
    id: 'class_lookback_timing',
    stage: 'first_class',
    target: 'class-lookback',
    text: '难点①看时机：仅4次回头，有动静再点别乱回！',
    requiredActions: 1,
    actionEvent: 'class_lookback',
    beatText: null,
  },
  {
    id: 'class_progress',
    stage: 'first_class',
    target: 'class-progress',
    text: '回头会暂停板书，写满100%进度才算完课！',
    requiredActions: 1,
    actionEvent: 'class_progress_tick',
    beatText: null,
  },
  {
    id: 'class_escalation',
    stage: 'first_class',
    target: 'class-seats',
    text: '学生从走神升级到玩手机，越乱扣分越狠！',
    requiredActions: 1,
    actionEvent: 'class_lookback',
    beatText: null,
  },
  {
    id: 'class_timed_catch',
    stage: 'first_class',
    target: 'class-seats',
    text: '难点②快点抓：回头后快点作弊生，慢了藏桌！',
    requiredActions: 1,
    actionEvent: 'class_catch',
    beatText: null,
  },
  {
    id: 'class_phone_window',
    stage: 'first_class',
    target: 'class-seats',
    text: '玩手机仅0.5秒抓包窗，抓住直接+18分！',
    requiredActions: 1,
    actionEvent: 'class_catch',
    beatText: '课堂双难点已掌握：挑准时机回头，快手点抓作弊生！',
  },
  {
    id: 'gate_goal_score',
    stage: 'first_gate',
    target: 'gate-rule',
    text: '校门60分过关：判对+10分连击翻倍，错拦-15！',
    requiredActions: 1,
    actionEvent: 'gate_judge',
    beatText: null,
  },
  {
    id: 'gate_actions',
    stage: 'first_gate',
    target: 'gate-actions',
    text: '看清红标违规点「拦下」，全绿正常点「放行」！',
    requiredActions: 1,
    actionEvent: 'gate_judge',
    beatText: '校门晨检已上手：照校规清单快判，别错拦好学生！',
  },
  {
    id: 'gate_search',
    stage: 'gate_search_stage',
    target: 'gate-search',
    text: '看见可疑图标再点「搜包」，4次机会搜空-8分！',
    requiredActions: 1,
    actionEvent: 'gate_search',
    beatText: '搜包押注已解锁，看准线索再出手！',
  },
  {
    id: 'gate_daily_rule',
    stage: 'gate_search_stage',
    target: 'gate-rule',
    text: '看今日校规：周三查头发，昨日红领巾免查！',
    requiredActions: 1,
    actionEvent: 'gate_judge',
    beatText: '全套值日规则已解锁，老师正式独当一面！',
  },
]);

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

export function createTutorialEngine({ storage } = {}) {
  const store =
    storage ||
    (typeof globalThis !== 'undefined' && globalThis.localStorage
      ? globalThis.localStorage
      : createMemoryStorage());

  function readSkipped() {
    return store.getItem(TUTORIAL_KEYS.SKIPPED) === '1';
  }

  function readFirstRunDone() {
    return store.getItem(TUTORIAL_KEYS.FIRST_RUN_DONE) === '1';
  }

  function readSeenSteps() {
    try {
      const raw = store.getItem(TUTORIAL_KEYS.SEEN_STEPS);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set();
    }
  }

  function writeSeenSteps(set) {
    store.setItem(TUTORIAL_KEYS.SEEN_STEPS, JSON.stringify([...set]));
  }

  const state = {
    skipped: readSkipped(),
    firstRunDone: readFirstRunDone(),
    seenSteps: readSeenSteps(),
    currentStage: null,
    activeStep: null,
    actionProgress: 0,
    yielding: false,
    yieldTimerMs: 0,
    activeBeat: null,
    bubblesShownCount: 0,
    beatsShownCount: 0,
  };

  function isDisabledForStage(stage) {
    if (state.skipped) return true;
    if (state.firstRunDone && stage === 'first_class') {
      return true;
    }
    return false;
  }

  function findNextStepForStage(stage) {
    if (!stage || isDisabledForStage(stage)) return null;
    for (const step of TUTORIAL_STEPS) {
      if (step.stage === stage && !state.seenSteps.has(step.id)) {
        return step;
      }
    }
    return null;
  }

  function activateNextInStage() {
    const next = findNextStepForStage(state.currentStage);
    state.activeStep = next;
    state.actionProgress = 0;
    state.yielding = false;
    state.yieldTimerMs = 0;
    if (next) {
      state.bubblesShownCount += 1;
    }
    return next;
  }

  function enterStage(stage) {
    state.currentStage = stage;
    return activateNextInStage();
  }

  function completeCurrentStep({ triggerBeat = true } = {}) {
    const step = state.activeStep;
    if (!step) return null;

    state.seenSteps.add(step.id);
    writeSeenSteps(state.seenSteps);

    if (triggerBeat && step.beatText) {
      state.activeBeat = {
        stepId: step.id,
        text: step.beatText,
        remainingMs: TUTORIAL_BEAT_DURATION_MS,
        totalMs: TUTORIAL_BEAT_DURATION_MS,
      };
      state.beatsShownCount += 1;
    }

    // Mark first run classroom tutorial done once all first_class steps are seen
    const firstClassIds = TUTORIAL_STEPS.filter((s) => s.stage === 'first_class').map(
      (s) => s.id
    );
    if (firstClassIds.every((id) => state.seenSteps.has(id))) {
      state.firstRunDone = true;
      store.setItem(TUTORIAL_KEYS.FIRST_RUN_DONE, '1');
    }

    const next = activateNextInStage();
    return {
      completedStep: step,
      nextStep: next,
      beatTriggered: Boolean(triggerBeat && step.beatText),
    };
  }

  function nextStep() {
    return completeCurrentStep({ triggerBeat: true });
  }

  function dismissCurrent() {
    return completeCurrentStep({ triggerBeat: false });
  }

  function skipAll() {
    state.skipped = true;
    state.firstRunDone = true;
    state.activeStep = null;
    state.activeBeat = null;
    state.yielding = false;
    state.yieldTimerMs = 0;
    store.setItem(TUTORIAL_KEYS.SKIPPED, '1');
    store.setItem(TUTORIAL_KEYS.FIRST_RUN_DONE, '1');
  }

  function skipBeat() {
    if (!state.activeBeat) return false;
    state.activeBeat = null;
    return true;
  }

  function markFirstRunDone() {
    state.firstRunDone = true;
    store.setItem(TUTORIAL_KEYS.FIRST_RUN_DONE, '1');
  }

  function notifyGameplayAction(eventType) {
    const step = state.activeStep;
    if (!step) return { yielded: false, completed: false };

    if (step.actionEvent === eventType) {
      state.actionProgress += 1;
      if (state.actionProgress >= step.requiredActions) {
        const res = completeCurrentStep({ triggerBeat: true });
        return { yielded: false, completed: true, ...res };
      }
    }

    state.yielding = true;
    state.yieldTimerMs = TUTORIAL_YIELD_RETURN_MS;
    return { yielded: true, completed: false };
  }

  function tick(dtMs) {
    if (dtMs <= 0) return;

    if (state.yielding && state.activeStep) {
      state.yieldTimerMs = Math.max(0, state.yieldTimerMs - dtMs);
      if (state.yieldTimerMs <= 0) {
        state.yielding = false;
      }
    }

    if (state.activeBeat) {
      state.activeBeat.remainingMs = Math.max(
        0,
        state.activeBeat.remainingMs - dtMs
      );
      if (state.activeBeat.remainingMs <= 0) {
        state.activeBeat = null;
      }
    }
  }

  function resetAll() {
    store.removeItem(TUTORIAL_KEYS.SKIPPED);
    store.removeItem(TUTORIAL_KEYS.SEEN_STEPS);
    store.removeItem(TUTORIAL_KEYS.FIRST_RUN_DONE);
    state.skipped = false;
    state.firstRunDone = false;
    state.seenSteps = new Set();
    state.activeStep = null;
    state.activeBeat = null;
    state.yielding = false;
    state.yieldTimerMs = 0;
    state.bubblesShownCount = 0;
    state.beatsShownCount = 0;
  }

  function getSnapshot() {
    return {
      skipped: state.skipped,
      firstRunDone: state.firstRunDone,
      seenSteps: [...state.seenSteps],
      currentStage: state.currentStage,
      activeStep: state.activeStep,
      yielding: state.yielding,
      yieldTimerMs: state.yieldTimerMs,
      activeBeat: state.activeBeat ? { ...state.activeBeat } : null,
      bubblesShownCount: state.bubblesShownCount,
      beatsShownCount: state.beatsShownCount,
    };
  }

  return {
    enterStage,
    nextStep,
    dismissCurrent,
    skipAll,
    skipBeat,
    markFirstRunDone,
    notifyGameplayAction,
    tick,
    resetAll,
    getSnapshot,
  };
}
