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
 * Strictly ordered tutorial steps matching SPEC §4:
 * - D1 上午：只教红领巾（放行 / 拦下）
 * - 第一次进课堂：回头按钮 → 进度条 → 手机 0.5 秒窗口（分 3 步）
 * - D1 下午：加头发长度
 * - D2 上午：搜包 + 线索 + 代价 → 连击/误判 → 今日校规
 */
export const TUTORIAL_STEPS = Object.freeze([
  {
    id: 'gate_scarf',
    stage: 'd1_gate_am',
    target: 'gate-actions',
    text: '没戴红领巾就点「拦下」，戴好就点「放行」。',
    requiredActions: 2,
    actionEvent: 'gate_judge',
    beatText: '红领巾检查已上手，保持手感继续值日！',
  },
  {
    id: 'class_lookback',
    stage: 'first_class',
    target: 'class-lookback',
    text: '点「回头」巡查全班，每节课只有 4 次机会。',
    requiredActions: 1,
    actionEvent: 'class_lookback',
    beatText: null,
  },
  {
    id: 'class_progress',
    stage: 'first_class',
    target: 'class-progress',
    text: '写板书推进上方进度条，到 100% 才算讲完课。',
    requiredActions: 1,
    actionEvent: 'class_progress_tick',
    beatText: null,
  },
  {
    id: 'class_phone',
    stage: 'first_class',
    target: 'class-seats',
    text: '回头看见学生玩手机立刻点他，抓包窗口仅 0.5 秒！',
    requiredActions: 1,
    actionEvent: 'class_catch',
    beatText: '课堂三招已掌握：看准时机回头，别误了板书进度！',
  },
  {
    id: 'gate_hair',
    stage: 'd1_gate_pm',
    target: 'gate-rule',
    text: '下午新增校规：头发过肩的同学也要点「拦下」。',
    requiredActions: 2,
    actionEvent: 'gate_judge',
    beatText: '头发检查记牢了，第一天节奏稳稳拿下！',
  },
  {
    id: 'gate_search',
    stage: 'd2_gate_am',
    target: 'gate-search',
    text: '发现藏东西线索再点「搜包」，全场仅 4 次、搜空扣分。',
    requiredActions: 1,
    actionEvent: 'gate_search',
    beatText: '搜包押注已解锁，看准线索再出手！',
  },
  {
    id: 'gate_combo_mistake',
    stage: 'd2_gate_am',
    target: 'gate-hud-combo',
    text: '连对叠加连击倍率，但错拦好学生比漏放扣分更重。',
    requiredActions: 1,
    actionEvent: 'gate_judge',
    beatText: null,
  },
  {
    id: 'gate_daily_rule',
    stage: 'd2_gate_am',
    target: 'gate-rule',
    text: '看黑板「今日校规」：周三查头发，昨天的红领巾不查！',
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
    // After first run completes, Day 1 stages show 0 bubbles on replay
    if (
      state.firstRunDone &&
      (stage === 'd1_gate_am' || stage === 'first_class' || stage === 'd1_gate_pm')
    ) {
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

    // If all Day 1 steps are now seen, mark first run tutorial done
    const d1StepIds = TUTORIAL_STEPS.filter((s) =>
      ['d1_gate_am', 'first_class', 'd1_gate_pm'].includes(s.stage)
    ).map((s) => s.id);
    if (d1StepIds.every((id) => state.seenSteps.has(id))) {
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

  /**
   * Called whenever the player interacts with gameplay controls.
   * - Never blocks or pauses the action.
   * - Yields (moves bubble aside) if the step still needs more actions, returning after 2.2s.
   * - Completes step & fires beat once requiredActions reached.
   */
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

    // Yield out of the player's way and return after TUTORIAL_YIELD_RETURN_MS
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
