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

test('Tutorial: Classroom-first order, teaches scoring & both difficulties, <= 1 concise sentence each', () => {
  const ids = TUTORIAL_STEPS.map((s) => s.id);
  assert.deepEqual(ids, [
    'class_goal_score',
    'class_lookback_timing',
    'class_progress',
    'class_escalation',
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

  // 2nd player action -> advances to Difficulty #1 step
  const act2 = tut.notifyGameplayAction('class_lookback');
  assert.equal(act2.completed, true);
  assert.equal(tut.getSnapshot().activeStep.id, 'class_lookback_timing');

  // Advance remaining steps in first_class via nextStep -> final step triggers beat
  tut.nextStep(); // class_lookback_timing -> class_progress
  tut.nextStep(); // class_progress -> class_escalation
  tut.nextStep(); // class_escalation -> class_timed_catch
  tut.nextStep(); // class_timed_catch -> class_phone_window
  const finalRes = tut.nextStep(); // completes class_phone_window -> triggers beat!
  assert.equal(finalRes.beatTriggered, true);
  assert.ok(tut.getSnapshot().activeBeat);
  assert.equal(tut.getSnapshot().activeBeat.totalMs, TUTORIAL_BEAT_DURATION_MS);
  assert.equal(tut.getSnapshot().firstRunDone, true);

  // Beat can be skipped immediately
  assert.equal(tut.skipBeat(), true);
  assert.equal(tut.getSnapshot().activeBeat, null);
});

test('Tutorial: skipAll persists under sgk.* prefix and shows 0 bubbles after reload', () => {
  const storage = createMockStorage();
  const tut1 = createTutorialEngine({ storage });

  assert.ok(tut1.enterStage('first_class'));
  tut1.skipAll();
  assert.equal(tut1.getSnapshot().activeStep, null);

  for (const key of Object.keys(storage.dump())) {
    assert.ok(key.startsWith('sgk.'), `Key ${key} must start with sgk.`);
  }
  assert.equal(storage.getItem(TUTORIAL_KEYS.SKIPPED), '1');

  // Simulated reload with same storage -> 0 bubbles on every stage
  const tut2 = createTutorialEngine({ storage });
  assert.equal(tut2.enterStage('first_class'), null);
  assert.equal(tut2.enterStage('first_gate'), null);
  assert.equal(tut2.enterStage('gate_search_stage'), null);
  assert.equal(tut2.getSnapshot().bubblesShownCount, 0);
});
