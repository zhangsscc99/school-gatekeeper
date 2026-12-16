import assert from 'node:assert/strict';
import test from 'node:test';
import {
  TUTORIAL_BEAT_DURATION_MS,
  TUTORIAL_YIELD_RETURN_MS,
} from '../../web/src/core/constants.js';
import {
  createTutorialEngine,
  TUTORIAL_KEYS,
  TUTORIAL_STEPS,
} from '../../web/src/core/tutorialEngine.js';

function createMockStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    dump: () => Object.fromEntries(store.entries()),
  };
}

test('Tutorial: unlocks strictly in SPEC §4 order, 5 bubbles in Day 1, <= 1 sentence each', () => {
  const ids = TUTORIAL_STEPS.map((s) => s.id);
  assert.deepEqual(ids, [
    'gate_scarf',
    'class_lookback',
    'class_progress',
    'class_phone',
    'gate_hair',
    'gate_search',
    'gate_combo_mistake',
    'gate_daily_rule',
  ]);

  for (const step of TUTORIAL_STEPS) {
    assert.ok(step.text.length <= 36, `Bubble text should be concise <= 1 sentence: ${step.text}`);
  }

  const d1Count = TUTORIAL_STEPS.filter((s) =>
    ['d1_gate_am', 'first_class', 'd1_gate_pm'].includes(s.stage)
  ).length;
  assert.ok(d1Count >= 3 && d1Count <= 5, `Day 1 bubble count (${d1Count}) must be within 3-5`);
});

test('Tutorial: yields on player action, returns after timer, triggers skippable 3-5s beat', () => {
  assert.ok(TUTORIAL_BEAT_DURATION_MS >= 3000 && TUTORIAL_BEAT_DURATION_MS <= 5000);
  const storage = createMockStorage();
  const tut = createTutorialEngine({ storage });

  const step1 = tut.enterStage('d1_gate_am');
  assert.equal(step1.id, 'gate_scarf');

  // 1st player action: yields bubble without blocking
  const act1 = tut.notifyGameplayAction('gate_judge');
  assert.equal(act1.yielded, true);
  assert.equal(tut.getSnapshot().yielding, true);

  // After TUTORIAL_YIELD_RETURN_MS -> bubble returns
  tut.tick(TUTORIAL_YIELD_RETURN_MS);
  assert.equal(tut.getSnapshot().yielding, false);

  // 2nd player action -> completes step and triggers beat
  const act2 = tut.notifyGameplayAction('gate_judge');
  assert.equal(act2.completed, true);
  assert.equal(act2.beatTriggered, true);
  assert.ok(tut.getSnapshot().activeBeat);
  assert.equal(tut.getSnapshot().activeBeat.totalMs, TUTORIAL_BEAT_DURATION_MS);

  // Beat can be skipped immediately
  assert.equal(tut.skipBeat(), true);
  assert.equal(tut.getSnapshot().activeBeat, null);
});

test('Tutorial: skipAll persists under sgk.* prefix and shows 0 bubbles after reload', () => {
  const storage = createMockStorage();
  const tut1 = createTutorialEngine({ storage });

  assert.ok(tut1.enterStage('d1_gate_am'));
  tut1.skipAll();
  assert.equal(tut1.getSnapshot().activeStep, null);

  // All storage keys must use sgk. prefix
  for (const key of Object.keys(storage.dump())) {
    assert.ok(key.startsWith('sgk.'), `Key ${key} must start with sgk.`);
  }
  assert.equal(storage.getItem(TUTORIAL_KEYS.SKIPPED), '1');

  // Simulated reload with same storage -> 0 bubbles on every stage
  const tut2 = createTutorialEngine({ storage });
  assert.equal(tut2.enterStage('d1_gate_am'), null);
  assert.equal(tut2.enterStage('first_class'), null);
  assert.equal(tut2.enterStage('d1_gate_pm'), null);
  assert.equal(tut2.enterStage('d2_gate_am'), null);
  assert.equal(tut2.getSnapshot().bubblesShownCount, 0);
});
