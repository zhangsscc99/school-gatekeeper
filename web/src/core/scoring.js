import {
  CRITICAL_FAIL_SCORE,
  MAX_SCORE,
  PASS_SCORE,
  STAR_THRESHOLDS,
} from './constants.js';

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function getStarsForScore(score, completedRequirement = true) {
  if (!completedRequirement || score < PASS_SCORE) return 0;
  if (score >= STAR_THRESHOLDS.three) return 3;
  if (score >= STAR_THRESHOLDS.two) return 2;
  return 1;
}

/**
 * Per-level settlement (each class or gate shift is an independent level).
 */
export function calculateLevelSettlement({
  levelId = 'lv1_class_cn',
  levelNumber = 1,
  label = '第 1 关 · 语文课',
  weekday = '周一',
  type = 'classroom',
  summary = null,
  overrideScore = null,
  overrideCompletedLesson = null,
}) {
  const maxScore = summary?.maxScore ?? MAX_SCORE;
  const passLine = summary?.passLine ?? PASS_SCORE;
  const completedLesson =
    type === 'classroom'
      ? overrideCompletedLesson !== null
        ? Boolean(overrideCompletedLesson)
        : summary?.completedLesson !== false
      : true;

  const rawScore = overrideScore !== null ? overrideScore : Number(summary?.score) || 0;
  const totalScore = Math.round(clamp(rawScore, 0, maxScore));
  const passed = totalScore >= passLine && completedLesson;
  const criticalFail = totalScore < CRITICAL_FAIL_SCORE || !completedLesson;
  const stars = getStarsForScore(totalScore, completedLesson);

  let gradeLabel = '合格值日';
  let failReason = null;

  if (!completedLesson) {
    gradeLabel = '板书未写完';
    failReason = '本节课板书进度未达 100%，教学任务未完成';
  } else if (totalScore < CRITICAL_FAIL_SCORE) {
    gradeLabel = '严重失职';
    failReason = `本关评分低于 ${CRITICAL_FAIL_SCORE} 分`;
  } else if (totalScore < passLine) {
    gradeLabel = '未达过关线';
    failReason = `距离 ${passLine} 分过关线还差 ${passLine - totalScore} 分`;
  } else if (stars === 3) {
    gradeLabel = '三星模范老师';
  } else if (stars === 2) {
    gradeLabel = '二星优秀老师';
  } else {
    gradeLabel = '一星顺利过关';
  }

  return {
    mode: 'level',
    levelId,
    levelNumber,
    dayNumber: levelNumber,
    label,
    weekday,
    type,
    totalScore,
    maxScore,
    passLine,
    passed,
    criticalFail,
    completedLesson,
    allClassesCompleted: completedLesson,
    stars,
    gradeLabel,
    failReason,
    summary,
    phaseResults: summary ? [summary] : [],
  };
}

/**
 * Legacy day settlement helper preserved for compatibility.
 */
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
    mode: 'day',
    levelId: `day_${dayNumber}`,
    levelNumber: dayNumber,
    dayNumber,
    label: `第 ${dayNumber} 天（${weekday}）值日总结`,
    weekday,
    totalScore,
    maxScore: MAX_SCORE,
    passLine: PASS_SCORE,
    passed,
    criticalFail,
    completedLesson: allClassesCompleted,
    allClassesCompleted,
    stars,
    gradeLabel,
    failReason,
    repeatOffendersTotal,
    phaseResults,
  };
}
