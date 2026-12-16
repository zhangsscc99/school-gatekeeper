import {
  CRITICAL_FAIL_SCORE,
  MAX_SCORE,
  PASS_SCORE,
  STAR_THRESHOLDS,
} from './constants.js';

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function getStarsForScore(score, allClassesCompleted = true) {
  if (!allClassesCompleted || score < PASS_SCORE) return 0;
  if (score >= STAR_THRESHOLDS.three) return 3;
  if (score >= STAR_THRESHOLDS.two) return 2;
  return 1;
}

export function calculateDaySettlement({
  dayNumber = 1,
  weekday = '周一',
  phaseResults = [],
  overrideTotalScore = null,
  overrideClassesCompleted = null,
}) {
  const classPhases = phaseResults.filter((p) => p.type === 'classroom');
  const allClassesCompleted =
    overrideClassesCompleted !== null
      ? Boolean(overrideClassesCompleted)
      : classPhases.every((p) => p.completedLesson !== false);

  const rawTotal =
    overrideTotalScore !== null
      ? overrideTotalScore
      : phaseResults.reduce((acc, p) => acc + (Number(p.score) || 0), 0);

  const totalScore = Math.round(clamp(rawTotal, 0, MAX_SCORE));
  const passed = totalScore >= PASS_SCORE && allClassesCompleted;
  const criticalFail = totalScore < CRITICAL_FAIL_SCORE || !allClassesCompleted;
  const stars = getStarsForScore(totalScore, allClassesCompleted);

  let gradeLabel = '合格值日';
  let failReason = null;

  if (!allClassesCompleted) {
    gradeLabel = '课程未讲完';
    failReason = '课堂板书进度未达 100%，教学任务未完成';
  } else if (totalScore < CRITICAL_FAIL_SCORE) {
    gradeLabel = '严重失职';
    failReason = `综合评分低于 ${CRITICAL_FAIL_SCORE} 分`;
  } else if (totalScore < PASS_SCORE) {
    gradeLabel = '未达标';
    failReason = `距离 ${PASS_SCORE} 分过关线还差 ${PASS_SCORE - totalScore} 分`;
  } else if (stars === 3) {
    gradeLabel = '模范值日老师';
  } else if (stars === 2) {
    gradeLabel = '优秀值日老师';
  }

  const repeatOffendersTotal = classPhases.reduce(
    (sum, p) => sum + (p.repeatOffendersCount || 0),
    0
  );

  return {
    dayNumber,
    weekday,
    totalScore,
    maxScore: MAX_SCORE,
    passLine: PASS_SCORE,
    passed,
    criticalFail,
    allClassesCompleted,
    stars,
    gradeLabel,
    failReason,
    repeatOffendersTotal,
    phaseResults,
  };
}
