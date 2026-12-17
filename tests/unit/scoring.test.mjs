import assert from 'node:assert/strict';
import test from 'node:test';
import { LEVELS } from '../../web/src/core/days.js';
import {
  calculateDaySettlement,
  calculateLevelSettlement,
  getStarsForScore,
} from '../../web/src/core/scoring.js';

test('Levels: Classroom is placed first and every level has independent 60-pt pass line', () => {
  assert.ok(LEVELS.length >= 6);
  assert.equal(LEVELS[0].type, 'classroom', 'Level 1 must be Classroom per user feedback');
  for (const lv of LEVELS) {
    assert.equal(lv.maxScore, 100);
    assert.equal(lv.passScore, 60);
  }
});

test('Scoring: 60 passes with 1 star, 59 fails with 0 stars (both level & day settlement)', () => {
  const lvPass60 = calculateLevelSettlement({
    levelId: 'lv1_class_cn',
    levelNumber: 1,
    type: 'classroom',
    overrideScore: 60,
    overrideCompletedLesson: true,
  });
  assert.equal(lvPass60.passed, true);
  assert.equal(lvPass60.stars, 1);
  assert.equal(lvPass60.totalScore, 60);

  const lvFail59 = calculateLevelSettlement({
    levelId: 'lv1_class_cn',
    levelNumber: 1,
    type: 'classroom',
    overrideScore: 59,
    overrideCompletedLesson: true,
  });
  assert.equal(lvFail59.passed, false);
  assert.equal(lvFail59.stars, 0);
  assert.equal(lvFail59.totalScore, 59);

  const dayPass60 = calculateDaySettlement({
    dayNumber: 1,
    overrideTotalScore: 60,
    overrideClassesCompleted: true,
  });
  assert.equal(dayPass60.passed, true);
  assert.equal(dayPass60.stars, 1);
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
  const low29 = calculateLevelSettlement({
    levelId: 'lv1_class_cn',
    type: 'classroom',
    overrideScore: 29,
    overrideCompletedLesson: true,
  });
  assert.equal(low29.passed, false);
  assert.equal(low29.criticalFail, true);
  assert.equal(low29.stars, 0);

  const unfinishedClass = calculateLevelSettlement({
    levelId: 'lv1_class_cn',
    type: 'classroom',
    overrideScore: 78,
    overrideCompletedLesson: false,
  });
  assert.equal(unfinishedClass.totalScore, 78);
  assert.equal(unfinishedClass.completedLesson, false);
  assert.equal(unfinishedClass.passed, false);
  assert.equal(unfinishedClass.stars, 0);
});
