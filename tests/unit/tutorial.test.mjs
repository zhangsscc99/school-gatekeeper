import assert from 'node:assert/strict';
import test from 'node:test';
import {
  TUTORIAL_BEAT_DURATION_MS,
  TUTORIAL_VERSION,
  TUTORIAL_YIELD_RETURN_MS,
} from '../../web/src/core/constants.js';
import {
  createTutorialEngine,
  TUTORIAL_KEYS,
  TUTORIAL_STEPS,
} from '../../web/src/core/tutorialEngine.js';

function createMockStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    dump: () => Object.fromEntries(store.entries()),
  };
}

test('Tutorial: v3 Classroom-first hand-holding order, teaches scoring & catch loop, <= 1 concise sentence each', () => {
  const ids = TUTORIAL_STEPS.map((s) => s.id);
  assert.deepEqual(ids, [
    'class_goal_score',
    'class_lookback_timing',
    'class_timed_catch',
    'class_phone_window',
    'gate_goal_score',
    'gate_actions',
    'gate_search',
    'gate_daily_rule',
  ]);

  // First step in both classroom and gate must explain scoring/pass line
  assert.ok(TUTORIAL_STEPS[0].text.includes('60分过关'));
  assert.ok(TUTORIAL_STEPS.find((s) => s.stage === 'first_gate').text.includes('60分过关'));

  for (const step of TUTORIAL_STEPS) {
    assert.ok(step.text.length <= 36, `Bubble text should be concise <= 1 sentence: ${step.text}`);
  }
});

test('Tutorial: yields on player action, returns after timer, triggers skippable 3-5s beat', () => {
  assert.ok(TUTORIAL_BEAT_DURATION_MS >= 3000 && TUTORIAL_BEAT_DURATION_MS <= 5000);
  const storage = createMockStorage();
  const tut = createTutorialEngine({ storage });

  const step1 = tut.enterStage('first_class');
  assert.equal(step1.id, 'class_goal_score');

  // 1st player action: yields bubble without blocking
  const act1 = tut.notifyGameplayAction('class_lookback');
  assert.equal(act1.yielded, true);
  assert.equal(tut.getSnapshot().yielding, true);

  // After TUTORIAL_YIELD_RETURN_MS -> bubble returns
  tut.tick(TUTORIAL_YIELD_RETURN_MS);
  assert.equal(tut.getSnapshot().yielding, false);

  // 2nd player action -> advances to Step 2
  const act2 = tut.notifyGameplayAction('class_lookback');
  assert.equal(act2.completed, true);
  assert.equal(tut.getSnapshot().activeStep.id, 'class_lookback_timing');

  // Advance remaining steps in first_class via nextStep -> final step triggers beat
  tut.nextStep(); // class_lookback_timing -> class_timed_catch
  tut.nextStep(); // class_timed_catch -> class_phone_window
  const finalRes = tut.nextStep(); // completes class_phone_window -> triggers beat!
  assert.equal(finalRes.beatTriggered, true);
  assert.ok(tut.getSnapshot().activeBeat);
  assert.equal(tut.getSnapshot().activeBeat.totalMs, TUTORIAL_BEAT_DURATION_MS);

  // Clicking Next alone does NOT mark Level 1 mastered; real catch is required
  assert.equal(tut.getSnapshot().classMastered, false);

  // Beat can be skipped immediately
  assert.equal(tut.skipBeat(), true);
  assert.equal(tut.getSnapshot().activeBeat, null);
});

test('Tutorial: skipAll hides current Lv1 run & persists for gate stages, while Lv1 reappears on reload until mastered', () => {
  const storage = createMockStorage();
  const tut1 = createTutorialEngine({ storage });

  assert.ok(tut1.enterStage('first_class'));
  tut1.skipAll();
  assert.equal(tut1.getSnapshot().activeStep, null);

  for (const key of Object.keys(storage.dump())) {
    assert.ok(key.startsWith('sgk.'), `Key ${key} must start with sgk.`);
  }
  assert.equal(storage.getItem(TUTORIAL_KEYS.SKIPPED), '1');
  assert.equal(storage.getItem(TUTORIAL_KEYS.VERSION), TUTORIAL_VERSION);
  assert.equal(storage.getItem(TUTORIAL_KEYS.CLASS_MASTERED), null);

  // Simulated reload with same storage:
  // - Gate stages remain skipped (0 bubbles)
  // - Level 1 (first_class) STILL shows tutorial because player has not mastered it yet!
  const tut2 = createTutorialEngine({ storage });
  assert.equal(tut2.enterStage('first_gate'), null);
  assert.equal(tut2.enterStage('gate_search_stage'), null);
  assert.equal(tut2.getSnapshot().bubblesShownCount, 0);

  const lv1Step = tut2.enterStage('first_class');
  assert.ok(lv1Step, 'Level 1 tutorial must still appear after skipAll until mastered');
  assert.equal(lv1Step.id, 'class_goal_score');
});

test('Tutorial v3: legacy v1/v2 skipped & firstRunDone storage migrates and MUST show v3 tutorial', () => {
  const storage = createMockStorage({
    [TUTORIAL_KEYS.SKIPPED]: '1',
    [TUTORIAL_KEYS.FIRST_RUN_DONE]: '1',
    [TUTORIAL_KEYS.SEEN_STEPS]: JSON.stringify([
      'class_goal_score',
      'class_lookback_timing',
      'gate_goal_score',
    ]),
  });

  const tut = createTutorialEngine({ storage });
  assert.equal(storage.getItem(TUTORIAL_KEYS.VERSION), TUTORIAL_VERSION);
  assert.equal(tut.getSnapshot().migratedFromVersion, 'legacy');
  assert.equal(tut.getSnapshot().skipped, false);
  assert.equal(tut.getSnapshot().classMastered, false);

  const step = tut.enterStage('first_class');
  assert.ok(step, 'Migrated v1/v2 user must see v3 Level 1 tutorial');
  assert.equal(step.id, 'class_goal_score');
});

test('Tutorial v3: persisting classMastered via real catch disables Level 1 tutorial on reload', () => {
  const storage = createMockStorage();
  const tut1 = createTutorialEngine({ storage });

  assert.ok(tut1.enterStage('first_class'));
  const mRes = tut1.markClassMastered({ triggerBeat: true });
  assert.equal(mRes.newlyMastered, true);
  assert.equal(mRes.beatTriggered, true);
  assert.equal(tut1.getSnapshot().activeStep, null);
  assert.ok(tut1.getSnapshot().activeBeat);
  assert.equal(storage.getItem(TUTORIAL_KEYS.CLASS_MASTERED), '1');
  assert.equal(storage.getItem(TUTORIAL_KEYS.VERSION), TUTORIAL_VERSION);

  // Reload -> Level 1 shows 0 bubbles permanently
  const tut2 = createTutorialEngine({ storage });
  assert.equal(tut2.enterStage('first_class'), null);
  assert.equal(tut2.getSnapshot().bubblesShownCount, 0);
});
