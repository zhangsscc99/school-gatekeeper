import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateDaySettlement, getStarsForScore } from '../../web/src/core/scoring.js';

test('Scoring: 60 passes with 1 star, 59 fails with 0 stars', () => {
  const pass60 = calculateDaySettlement({
    dayNumber: 1,
    overrideTotalScore: 60,
    overrideClassesCompleted: true,
  });
  assert.equal(pass60.passed, true);
  assert.equal(pass60.stars, 1);
  assert.equal(pass60.totalScore, 60);

  const fail59 = calculateDaySettlement({
    dayNumber: 1,
    overrideTotalScore: 59,
    overrideClassesCompleted: true,
  });
  assert.equal(fail59.passed, false);
  assert.equal(fail59.stars, 0);
  assert.equal(fail59.totalScore, 59);
});

test('Scoring: star thresholds ★60 / ★★80 / ★★★95', () => {
  assert.equal(getStarsForScore(59, true), 0);
  assert.equal(getStarsForScore(60, true), 1);
  assert.equal(getStarsForScore(79, true), 1);
  assert.equal(getStarsForScore(80, true), 2);
  assert.equal(getStarsForScore(94, true), 2);
  assert.equal(getStarsForScore(95, true), 3);
  assert.equal(getStarsForScore(100, true), 3);
});

test('Scoring: <30 is critical fail, and unfinished classroom progress fails even if score >= 60', () => {
  const low29 = calculateDaySettlement({
    dayNumber: 1,
    overrideTotalScore: 29,
    overrideClassesCompleted: true,
  });
  assert.equal(low29.passed, false);
  assert.equal(low29.criticalFail, true);
  assert.equal(low29.stars, 0);

  const unfinishedClass = calculateDaySettlement({
    dayNumber: 2,
    phaseResults: [
      { type: 'gate', score: 38, maxScore: 40 },
      { type: 'classroom', score: 25, maxScore: 30, completedLesson: true },
      { type: 'classroom', score: 15, maxScore: 30, completedLesson: false },
    ],
  });
  assert.equal(unfinishedClass.totalScore, 78);
  assert.equal(unfinishedClass.allClassesCompleted, false);
  assert.equal(unfinishedClass.passed, false);
  assert.equal(unfinishedClass.stars, 0);
});
