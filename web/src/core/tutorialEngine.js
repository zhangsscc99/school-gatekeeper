import {
  STORAGE_PREFIX,
  TUTORIAL_BEAT_DURATION_MS,
  TUTORIAL_VERSION,
  TUTORIAL_YIELD_RETURN_MS,
} from './constants.js';

export const TUTORIAL_KEYS = Object.freeze({
  VERSION: `${STORAGE_PREFIX}tutorial.version`,
  CLASS_MASTERED: `${STORAGE_PREFIX}tutorial.classMastered`,
  SKIPPED: `${STORAGE_PREFIX}tutorial.skipped`,
  SEEN_STEPS: `${STORAGE_PREFIX}tutorial.seenSteps`,
  FIRST_RUN_DONE: `${STORAGE_PREFIX}tutorial.firstRunDone`,
});

export const CLASS_MASTERY_BEAT_TEXT =
  '太棒了！你已学会「等线索→回头→限时抓包」，继续稳过60分！';

/**
 * v3 Hand-Holding Tutorial Steps (Classroom FIRST -> Gate SECOND):
 * 1. First Classroom (first_class):
 *    - Step 1: Write blackboard & wait for desk clues + 60-pt pass line
 *    - Step 2: Clue spotted -> tap Look Back button now
 *    - Step 3: While looking back -> tap glowing cheater before bar runs out
 *    - Step 4: Advanced tip (early turn-back & 0.5s phone window on harder levels)
 *    NOTE: Level 1 tutorial ALWAYS shows on every fresh entry until the player genuinely
 *    masters the core loop (real lookBack -> timed catchStudent hit in Level 1).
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
    stepBadge: '第 1/4 步 · 写板书等线索',
    target: 'class-progress',
    text: '60分过关：先背身写板书(+45)，等座位出动静！',
    hint: '进度自动推进 · 看到座位冒出提示或听到声响再回头',
    requiredActions: 2,
    actionEvent: 'class_lookback',
    beatText: null,
  },
  {
    id: 'class_lookback_timing',
    stage: 'first_class',
    stepBadge: '第 2/4 步 · 看线索点回头',
    target: 'class-lookback',
    text: '有人搞小动作了！快点下方「回头抓现行」！',
    hint: '第1关有6次回头 · 趁同学在搞小动作时果断回头',
    requiredActions: 1,
    actionEvent: 'class_lookback',
    beatText: null,
  },
  {
    id: 'class_timed_catch',
    stage: 'first_class',
    stepBadge: '第 3/4 步 · 限时点中作弊生',
    target: 'class-catchable-seat',
    fallbackTarget: 'class-seats',
    text: '趁黄色进度条消失前，快点发光的作弊同学！',
    hint: '点中立刻加分！慢了会藏进桌兜抓不到',
    requiredActions: 1,
    actionEvent: 'class_catch',
    beatText: null,
  },
  {
    id: 'class_phone_window',
    stage: 'first_class',
    stepBadge: '第 4/4 步 · 巩固与高分技巧',
    target: 'class-seats',
    text: '高难关手机仅0.5秒窗，抓完可提前转回写板书！',
    hint: '真实回头抓中1名作弊同学后，第1关即算学会不再弹教学',
    requiredActions: 1,
    actionEvent: 'class_catch',
    beatText: '课堂引导已浏览：实战回头抓中1名作弊生即算学会！',
  },
  {
    id: 'gate_goal_score',
    stage: 'first_gate',
    stepBadge: '校门指引 1/2',
    target: 'gate-rule',
    text: '校门60分过关：判对+10分连击翻倍，错拦-15！',
    hint: '照学生卡片上方的校规清单一眼辨真伪',
    requiredActions: 1,
    actionEvent: 'gate_judge',
    beatText: null,
  },
  {
    id: 'gate_actions',
    stage: 'first_gate',
    stepBadge: '校门指引 2/2',
    target: 'gate-actions',
    text: '看清红标违规点「拦下」，全绿正常点「放行」！',
    hint: '错拦好学生扣分比漏放更重，看准再点',
    requiredActions: 1,
    actionEvent: 'gate_judge',
    beatText: '校门晨检已上手：照校规清单快判，别错拦好学生！',
  },
  {
    id: 'gate_search',
    stage: 'gate_search_stage',
    stepBadge: '搜包指引 1/2',
    target: 'gate-search',
    text: '看见可疑图标再点「搜包」，4次机会搜空-8分！',
    hint: '耳机线、烟味、按键声、红唇都是藏违禁品的线索',
    requiredActions: 1,
    actionEvent: 'gate_search',
    beatText: '搜包押注已解锁，看准线索再出手！',
  },
  {
    id: 'gate_daily_rule',
    stage: 'gate_search_stage',
    stepBadge: '搜包指引 2/2',
    target: 'gate-rule',
    text: '看今日校规：周三查头发，昨日红领巾免查！',
    hint: '黄色虚线标注的「今日免查」不算违规',
    requiredActions: 1,
    actionEvent: 'gate_judge',
    beatText: '全套值日规则已解锁，老师正式独当一面！',
  },
]);

const FIRST_CLASS_STEP_IDS = Object.freeze(
  TUTORIAL_STEPS.filter((s) => s.stage === 'first_class').map((s) => s.id)
);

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

  // Version migration: if stored version != TUTORIAL_VERSION (e.g. old v1/v2 players who
  // skipped or completed an earlier tutorial), reset old flags so v3 tutorial ALWAYS shows!
  let migratedFromVersion = null;
  const storedVersion = store.getItem(TUTORIAL_KEYS.VERSION);
  if (storedVersion !== TUTORIAL_VERSION) {
    migratedFromVersion = storedVersion || 'legacy';
    store.removeItem(TUTORIAL_KEYS.SKIPPED);
    store.removeItem(TUTORIAL_KEYS.SEEN_STEPS);
    store.removeItem(TUTORIAL_KEYS.FIRST_RUN_DONE);
    store.removeItem(TUTORIAL_KEYS.CLASS_MASTERED);
    store.setItem(TUTORIAL_KEYS.VERSION, TUTORIAL_VERSION);
  }

  function readSkipped() {
    return store.getItem(TUTORIAL_KEYS.SKIPPED) === '1';
  }

  function readClassMastered() {
    return store.getItem(TUTORIAL_KEYS.CLASS_MASTERED) === '1';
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
    store.setItem(TUTORIAL_KEYS.VERSION, TUTORIAL_VERSION);
    store.setItem(TUTORIAL_KEYS.SEEN_STEPS, JSON.stringify([...set]));
  }

  const state = {
    version: TUTORIAL_VERSION,
    migratedFromVersion,
    skipped: readSkipped(),
    classMastered: readClassMastered(),
    firstRunDone: readFirstRunDone(),
    seenSteps: readSeenSteps(),
    sessionSkippedFirstClass: false,
    sessionCompletedFirstClassSteps: false,
    currentStage: null,
    activeStep: null,
    customHint: null,
    actionProgress: 0,
    yielding: false,
    yieldTimerMs: 0,
    activeBeat: null,
    bubblesShownCount: 0,
    beatsShownCount: 0,
  };

  function isDisabledForStage(stage) {
    if (!stage) return true;
    // Hard rule: Level 1 (first_class) ALWAYS shows tutorial until genuinely mastered!
    // Skipping only suppresses the CURRENT attempt; next entry/reload shows it again.
    if (stage === 'first_class') {
      return state.classMastered || state.sessionSkippedFirstClass;
    }
    return state.skipped;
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
    state.customHint = null;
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
    if (stage === 'first_class' && !state.classMastered) {
      // Every fresh Level 1 entry restores full hand-holding guidance until mastered
      state.sessionSkippedFirstClass = false;
      state.sessionCompletedFirstClassSteps = false;
      for (const id of FIRST_CLASS_STEP_IDS) {
        state.seenSteps.delete(id);
      }
      writeSeenSteps(state.seenSteps);
    }
    return activateNextInStage();
  }

  function focusStep(stepId, { unyield = true, customHint = null } = {}) {
    if (state.currentStage !== 'first_class') return null;
    if (isDisabledForStage('first_class') || state.sessionCompletedFirstClassSteps) {
      return null;
    }
    const targetStep = TUTORIAL_STEPS.find(
      (s) => s.id === stepId && s.stage === 'first_class'
    );
    if (!targetStep) return null;

    const changed = state.activeStep?.id !== targetStep.id;
    state.activeStep = targetStep;
    state.customHint = customHint;
    if (changed) {
      state.actionProgress = 0;
      state.bubblesShownCount += 1;
    }
    if (unyield) {
      state.yielding = false;
      state.yieldTimerMs = 0;
    }
    return targetStep;
  }

  function triggerBeat(stepId, text) {
    if (!text) return false;
    state.activeBeat = {
      stepId,
      text,
      remainingMs: TUTORIAL_BEAT_DURATION_MS,
      totalMs: TUTORIAL_BEAT_DURATION_MS,
    };
    state.beatsShownCount += 1;
    return true;
  }

  function completeCurrentStep({ triggerBeat: shouldTriggerBeat = true } = {}) {
    const step = state.activeStep;
    if (!step) return null;

    state.seenSteps.add(step.id);
    writeSeenSteps(state.seenSteps);

    const beatTriggered = Boolean(
      shouldTriggerBeat && step.beatText && triggerBeat(step.id, step.beatText)
    );

    if (
      step.stage === 'first_class' &&
      FIRST_CLASS_STEP_IDS.every((id) => state.seenSteps.has(id))
    ) {
      // Stepping through bubbles only hides them for THIS attempt;
      // classMastered stays false until a real lookBack -> timed catch happens!
      state.sessionCompletedFirstClassSteps = true;
    }

    const next = activateNextInStage();
    return {
      completedStep: step,
      nextStep: next,
      beatTriggered,
    };
  }

  /**
   * Persists Level 1 mastery ONLY after the player genuinely performs a real
   * classroom catch (lookBack -> timed catchStudent hit in Level 1).
   */
  function markClassMastered({ triggerBeat: shouldTriggerBeat = true } = {}) {
    const wasMastered = state.classMastered;
    state.classMastered = true;
    state.firstRunDone = true;
    for (const id of FIRST_CLASS_STEP_IDS) {
      state.seenSteps.add(id);
    }
    store.setItem(TUTORIAL_KEYS.VERSION, TUTORIAL_VERSION);
    store.setItem(TUTORIAL_KEYS.CLASS_MASTERED, '1');
    store.setItem(TUTORIAL_KEYS.FIRST_RUN_DONE, '1');
    writeSeenSteps(state.seenSteps);

    if (state.currentStage === 'first_class') {
      state.activeStep = null;
      state.customHint = null;
      state.yielding = false;
      state.yieldTimerMs = 0;
    }

    const beatTriggered = Boolean(
      !wasMastered &&
        shouldTriggerBeat &&
        triggerBeat('class_mastered', CLASS_MASTERY_BEAT_TEXT)
    );

    return { newlyMastered: !wasMastered, beatTriggered };
  }

  function nextStep() {
    return completeCurrentStep({ triggerBeat: true });
  }

  function dismissCurrent() {
    return completeCurrentStep({ triggerBeat: false });
  }

  function skipAll() {
    state.skipped = true;
    state.sessionSkippedFirstClass = true;
    state.activeStep = null;
    state.customHint = null;
    state.activeBeat = null;
    state.yielding = false;
    state.yieldTimerMs = 0;
    store.setItem(TUTORIAL_KEYS.VERSION, TUTORIAL_VERSION);
    store.setItem(TUTORIAL_KEYS.SKIPPED, '1');
    // Note: Intentionally do NOT set CLASS_MASTERED here!
    // Skipping Level 1 only hides guidance for this current attempt.
  }

  function skipBeat() {
    if (!state.activeBeat) return false;
    state.activeBeat = null;
    return true;
  }

  function markFirstRunDone() {
    state.firstRunDone = true;
    store.setItem(TUTORIAL_KEYS.VERSION, TUTORIAL_VERSION);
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
    store.removeItem(TUTORIAL_KEYS.CLASS_MASTERED);
    store.setItem(TUTORIAL_KEYS.VERSION, TUTORIAL_VERSION);
    state.skipped = false;
    state.classMastered = false;
    state.firstRunDone = false;
    state.sessionSkippedFirstClass = false;
    state.sessionCompletedFirstClassSteps = false;
    state.seenSteps = new Set();
    state.activeStep = null;
    state.customHint = null;
    state.activeBeat = null;
    state.yielding = false;
    state.yieldTimerMs = 0;
    state.bubblesShownCount = 0;
    state.beatsShownCount = 0;
  }

  function getSnapshot() {
    return {
      version: state.version,
      migratedFromVersion: state.migratedFromVersion,
      skipped: state.skipped,
      classMastered: state.classMastered,
      firstRunDone: state.firstRunDone,
      sessionSkippedFirstClass: state.sessionSkippedFirstClass,
      seenSteps: [...state.seenSteps],
      currentStage: state.currentStage,
      activeStep: state.activeStep
        ? {
            ...state.activeStep,
            hint: state.customHint || state.activeStep.hint || '',
          }
        : null,
      yielding: state.yielding,
      yieldTimerMs: state.yieldTimerMs,
      activeBeat: state.activeBeat ? { ...state.activeBeat } : null,
      bubblesShownCount: state.bubblesShownCount,
      beatsShownCount: state.beatsShownCount,
    };
  }

  return {
    enterStage,
    focusStep,
    nextStep,
    dismissCurrent,
    skipAll,
    skipBeat,
    markClassMastered,
    markFirstRunDone,
    notifyGameplayAction,
    tick,
    resetAll,
    getSnapshot,
  };
}
