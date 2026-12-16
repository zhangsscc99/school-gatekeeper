import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GATE_MAX_SEARCHES,
  GATE_SCORE_MISSED_VIOLATION,
  GATE_SCORE_SEARCH_MISS,
  GATE_SCORE_WRONG_BLOCK,
} from '../../web/src/core/constants.js';
import { DAILY_RULES } from '../../web/src/core/days.js';
import {
  createGateEngine,
  evaluateStudentAgainstRule,
  getComboMultiplier,
} from '../../web/src/core/gateEngine.js';

test('Gate: pass/block judgment & wrong-block penalty is heavier than missed-violation', () => {
  const engine = createGateEngine({
    rule: DAILY_RULES.monday,
    baseScore: 20,
    maxScore: 40,
    students: [
      { id: 's1', name: '甲', visibleTraits: ['no_scarf'] }, // should block
      { id: 's2', name: '乙', visibleTraits: [] },           // should pass
      { id: 's3', name: '丙', visibleTraits: ['no_scarf'] }, // miss it
      { id: 's4', name: '丁', visibleTraits: [] },           // wrongly block
    ],
  });

  // 1. Correctly block violation
  const r1 = engine.judge('block');
  assert.equal(r1.correct, true);
  assert.equal(r1.combo, 1);
  assert.ok(r1.deltaScore > 0);
  assert.ok(engine.getSnapshot().caughtStudentIds.includes('s1'));

  // 2. Correctly pass clean student
  const r2 = engine.judge('pass');
  assert.equal(r2.correct, true);
  assert.equal(r2.combo, 2);

  // 3. Missed violation -> penalty & combo reset
  const r3 = engine.judge('pass');
  assert.equal(r3.correct, false);
  assert.equal(r3.outcome, 'missed_violation');
  assert.equal(r3.deltaScore, GATE_SCORE_MISSED_VIOLATION);
  assert.equal(r3.combo, 0);

  // 4. Wrongly block clean student -> strictly heavier penalty
  const r4 = engine.judge('block');
  assert.equal(r4.correct, false);
  assert.equal(r4.outcome, 'wrong_block');
  assert.equal(r4.deltaScore, GATE_SCORE_WRONG_BLOCK);
  assert.ok(
    Math.abs(r4.deltaScore) > Math.abs(r3.deltaScore),
    'Wrongly blocking an innocent student must hurt more than missing a violation'
  );
});

test('Gate: max 4 searches, hit rewards score, empty search deducts score and cannot exceed 4', () => {
  const engine = createGateEngine({
    rule: DAILY_RULES.wednesday,
    baseScore: 20,
    maxScore: 40,
    allowSearch: true,
    students: [
      { id: 's1', name: '藏手机', visibleTraits: [], contraband: 'phone' },
      { id: 's2', name: '清白1', visibleTraits: [], contraband: null },
      { id: 's3', name: '清白2', visibleTraits: [], contraband: null },
      { id: 's4', name: '藏烟', visibleTraits: [], contraband: 'cigarette' },
      { id: 's5', name: '第5人', visibleTraits: [], contraband: 'console' },
    ],
  });

  assert.equal(engine.getSnapshot().searchesLeft, GATE_MAX_SEARCHES);
  assert.equal(GATE_MAX_SEARCHES, 4);

  // Search 1: Hit contraband
  const beforeHit = engine.getSnapshot().score;
  const s1 = engine.searchCurrent();
  assert.equal(s1.ok, true);
  assert.equal(s1.hit, true);
  assert.equal(s1.contraband, 'phone');
  assert.equal(s1.searchesLeft, 3);
  assert.ok(engine.getSnapshot().score > beforeHit);

  // Cannot re-search same student
  const dup = engine.searchCurrent();
  assert.equal(dup.ok, false);
  assert.equal(dup.reason, 'already_searched');
  assert.equal(engine.getSnapshot().searchesLeft, 3);

  engine.judge('block');

  // Search 2: Empty bag -> penalty
  const beforeMiss = engine.getSnapshot().score;
  const s2 = engine.searchCurrent();
  assert.equal(s2.ok, true);
  assert.equal(s2.hit, false);
  assert.equal(s2.deltaScore, GATE_SCORE_SEARCH_MISS);
  assert.ok(s2.deltaScore < 0);
  assert.equal(engine.getSnapshot().score, beforeMiss + GATE_SCORE_SEARCH_MISS);
  assert.equal(s2.searchesLeft, 2);
  engine.judge('pass');

  // Search 3: Empty bag
  const s3 = engine.searchCurrent();
  assert.equal(s3.ok, true);
  assert.equal(s3.searchesLeft, 1);
  engine.judge('pass');

  // Search 4: Hit cigarette
  const s4 = engine.searchCurrent();
  assert.equal(s4.ok, true);
  assert.equal(s4.hit, true);
  assert.equal(s4.searchesLeft, 0);
  engine.judge('block');

  // Search 5: Blocked (0 left)
  const s5 = engine.searchCurrent();
  assert.equal(s5.ok, false);
  assert.equal(s5.reason, 'no_searches_left');
});

test('Gate: combo grows multiplier and resets to 0 on mistake', () => {
  assert.equal(getComboMultiplier(1), 1.0);
  assert.ok(getComboMultiplier(2) > 1.0);
  assert.ok(getComboMultiplier(4) > getComboMultiplier(2));
  assert.ok(getComboMultiplier(6) > getComboMultiplier(4));

  const engine = createGateEngine({
    rule: DAILY_RULES.monday,
    baseScore: 10,
    maxScore: 40,
    students: [
      { id: 's1', name: '1', visibleTraits: [] },
      { id: 's2', name: '2', visibleTraits: [] },
      { id: 's3', name: '3', visibleTraits: [] },
      { id: 's4', name: '4', visibleTraits: ['no_scarf'] },
    ],
  });

  engine.judge('pass');
  engine.judge('pass');
  const r3 = engine.judge('pass');
  assert.equal(r3.combo, 3);
  assert.ok(r3.multiplier > 1.0);

  // Mistake resets combo to 0
  const r4 = engine.judge('pass');
  assert.equal(r4.correct, false);
  assert.equal(r4.combo, 0);
  assert.equal(engine.getSnapshot().maxCombo, 3);
});

test('Gate: daily rule switching exempts yesterday focus rule', () => {
  const noScarfStudent = { id: 'a', visibleTraits: ['no_scarf'], contraband: null };
  const longHairStudent = { id: 'b', visibleTraits: ['long_hair'], contraband: null };
  const longNailsStudent = { id: 'c', visibleTraits: ['long_nails'], contraband: null };

  // Monday checks scarf
  assert.equal(evaluateStudentAgainstRule(noScarfStudent, DAILY_RULES.monday).shouldBlock, true);
  assert.equal(evaluateStudentAgainstRule(longHairStudent, DAILY_RULES.monday).shouldBlock, false);

  // Wednesday checks hair & exempts scarf ("昨日规则今日不查")
  assert.equal(evaluateStudentAgainstRule(noScarfStudent, DAILY_RULES.wednesday).shouldBlock, false);
  assert.equal(evaluateStudentAgainstRule(longHairStudent, DAILY_RULES.wednesday).shouldBlock, true);

  // Friday checks nails & exempts hair ("昨日规则今日不查")
  assert.equal(evaluateStudentAgainstRule(longHairStudent, DAILY_RULES.friday).shouldBlock, false);
  assert.equal(evaluateStudentAgainstRule(longNailsStudent, DAILY_RULES.friday).shouldBlock, true);
});
