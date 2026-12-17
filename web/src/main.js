import { createSfxEngine } from './audio/sfx.js';
import { CONTRABAND_INFO, PASS_SCORE, STORAGE_PREFIX } from './core/constants.js';
import { createClassroomEngine } from './core/classroomEngine.js';
import { getDayConfig, getLevelConfig, getNextLevelConfig, LEVELS } from './core/days.js';
import { createGateEngine } from './core/gateEngine.js';
import { calculateDaySettlement, calculateLevelSettlement } from './core/scoring.js';
import { createTutorialEngine } from './core/tutorialEngine.js';
import { createClassroomView } from './ui/classroomView.js';
import { createGateView } from './ui/gateView.js';
import { renderSettlementView } from './ui/settlementView.js';
import { createTutorialOverlay } from './ui/tutorialOverlay.js';

const LEVEL_PROGRESS_KEY = `${STORAGE_PREFIX}levels.progress`;

function readLevelProgress() {
  try {
    const raw = localStorage.getItem(LEVEL_PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveLevelResult(levelId, { score, stars, passed }) {
  try {
    const progress = readLevelProgress();
    const prev = progress[levelId] || { bestScore: 0, bestStars: 0, passed: false };
    progress[levelId] = {
      bestScore: Math.max(prev.bestScore || 0, Math.round(score || 0)),
      bestStars: Math.max(prev.bestStars || 0, stars || 0),
      passed: Boolean(prev.passed || passed),
    };
    localStorage.setItem(LEVEL_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage errors
  }
}

const appRoot = document.getElementById('app-stage');
const topTitleEl = document.getElementById('top-title');
const topDayEl = document.getElementById('top-day-pill');
const muteBtn = document.getElementById('btn-mute');
const bgmBtn = document.getElementById('btn-bgm-toggle');
const tutorialRoot = document.getElementById('tutorial-layer');

const sfx = createSfxEngine();
const tutorial = createTutorialEngine();

let lastBeatStepId = null;

function syncAudioButtons() {
  const sfxMuted = sfx.isMuted();
  muteBtn.textContent = sfxMuted ? '音效 关' : '音效 开';
  muteBtn.setAttribute('aria-pressed', sfxMuted ? 'true' : 'false');
  muteBtn.classList.toggle('is-muted', sfxMuted);

  const bgmMuted = sfx.isBgmMuted();
  bgmBtn.textContent = bgmMuted ? '音乐 关' : '音乐 开';
  bgmBtn.setAttribute('aria-pressed', bgmMuted ? 'true' : 'false');
  bgmBtn.classList.toggle('is-muted', bgmMuted);
}

muteBtn.addEventListener('click', () => {
  sfx.toggleMute();
  syncAudioButtons();
  if (!sfx.isMuted()) {
    sfx.play('tap');
  }
});

bgmBtn.addEventListener('click', () => {
  sfx.toggleBgmMute();
  syncAudioButtons();
});

syncAudioButtons();

const app = {
  screen: 'home', // 'home' | 'classroom' | 'gate' | 'settlement'
  currentLevel: LEVELS[0],
  caughtAtGateIds: new Set(),
  activeEngine: null,
  activeView: null,
  lastGateStudentIndex: -1,
  classProgressNotified: false,
  classProgressAccumMs: 0,
  lastFrameTime: 0,
};

const tutorialOverlay = createTutorialOverlay(tutorialRoot, {
  onNext() {
    const res = tutorial.nextStep();
    if (res?.beatTriggered) {
      sfx.play('beat');
    }
    renderTutorial();
  },
  onSkipAll() {
    tutorial.skipAll();
    renderTutorial();
  },
  onDismiss() {
    tutorial.dismissCurrent();
    renderTutorial();
  },
  onSkipBeat() {
    tutorial.skipBeat();
    renderTutorial();
  },
});

function renderTutorial() {
  const snap = tutorial.getSnapshot();
  if (snap.activeBeat && snap.activeBeat.stepId !== lastBeatStepId) {
    lastBeatStepId = snap.activeBeat.stepId;
    sfx.play('beat');
  } else if (!snap.activeBeat) {
    lastBeatStepId = null;
  }
  tutorialOverlay.render(snap);
}

function renderHome() {
  app.screen = 'home';
  app.activeEngine = null;
  app.activeView = null;
  sfx.setBgmMode('none');
  tutorial.enterStage(null);
  renderTutorial();

  topTitleEl.textContent = '值日老师';
  topDayEl.textContent = `共 ${LEVELS.length} 关`;

  const progress = readLevelProgress();
  let recommendedLevel = LEVELS[0];
  for (const lv of LEVELS) {
    if (!progress[lv.id]?.passed) {
      recommendedLevel = lv;
      break;
    }
  }

  const levelCards = LEVELS.map((lv) => {
    const rec = progress[lv.id];
    const stars = rec?.bestStars || 0;
    const starText = rec?.passed
      ? '★'.repeat(stars) + '☆'.repeat(3 - stars)
      : '未过关';
    const bestText =
      rec && rec.bestScore > 0
        ? `最高 ${rec.bestScore}/100 分`
        : `过关线 ${lv.passScore} 分`;
    const isRecommended = lv.id === recommendedLevel.id;
    const durationSec = Math.round(lv.durationMs / 1000);

    return `
      <button
        type="button"
        class="level-card ${isRecommended ? 'is-featured' : ''} ${rec?.passed ? 'is-passed' : ''}"
        data-level-id="${lv.id}"
        data-level-num="${lv.levelNumber}"
        data-testid="start-level-${lv.levelNumber}"
      >
        <div class="level-card-top">
          <span class="level-type-pill type-${lv.type}">${lv.typeLabel} · ${lv.weekday}</span>
          <span class="level-stars-badge">${starText}</span>
        </div>
        <div class="day-card-title">${lv.title}</div>
        <div class="day-card-sub">${lv.subtitle}</div>
        <div class="level-card-bottom">
          <span>时长 ${durationSec}s · ${lv.type === 'classroom' ? `${lv.maxLookbacks ?? 4} 次回头` : lv.allowSearch ? '4 次搜包' : '仪表检查'}</span>
          <span class="level-best-score">${bestText}</span>
        </div>
      </button>
    `;
  }).join('');

  appRoot.innerHTML = `
    <div class="home-screen" data-testid="home-screen">
      <div class="home-hero">
        <div class="armband-badge">值 日 老 师</div>
        <h1 class="home-title">《值日老师》</h1>
        <p class="home-subtitle">课堂回头抓现行 × 校门晨检押注搜包</p>
        <div class="home-pills">
          <span>每节课=独立关卡</span>
          <span>60 分过关</span>
          <span>新手慢节奏起步</span>
          <span>回头+限时快点</span>
        </div>
      </div>

      <div class="home-score-guide" data-testid="home-score-guide">
        <strong>怎么得分（满 100 分，${PASS_SCORE} 分过关）：</strong>
        课堂写满板书 +45 分，抓作弊 +8~18 分/人（连击加分、慢点脱逃扣分）；
        校门照校规清单判对 +10×连击，错拦重扣 -15 分。
      </div>

      <button type="button" class="action-btn btn-start-main" data-testid="btn-start-game">
        <span class="btn-main">开始上课：${recommendedLevel.title}</span>
        <span class="btn-sub">先玩课堂回头抓 · 边玩边学怎么拿高分</span>
      </button>

      <div class="day-list" data-testid="level-list">
        <div class="day-list-title">关卡列表（每关独立过关分与星级，均可随时重玩）</div>
        ${levelCards}
      </div>
    </div>
  `;

  appRoot
    .querySelector('[data-testid="btn-start-game"]')
    .addEventListener('click', () => startLevel(recommendedLevel.id));

  appRoot.querySelectorAll('.level-card').forEach((card) => {
    card.addEventListener('click', () => {
      startLevel(card.dataset.levelId);
    });
  });
}

function startLevel(idOrNumber) {
  const level = getLevelConfig(idOrNumber);
  app.currentLevel = level;
  topTitleEl.textContent = level.title;
  topDayEl.textContent = `第${level.levelNumber}关 · ${level.weekday}`;
  sfx.play('start');

  if (level.type === 'classroom') {
    startClassroomLevel(level);
  } else {
    startGateLevel(level);
  }
}

function startDay(dayNumber) {
  const day = getDayConfig(dayNumber);
  const firstPhase = day.phases[0] || LEVELS[0];
  startLevel(firstPhase.id);
}

function playStudentClueSfx(student) {
  if (!student || !student.contraband || student.disguised) return;
  const info = CONTRABAND_INFO[student.contraband];
  if (info?.sfxType) {
    sfx.play(info.sfxType);
  }
}

function startGateLevel(level) {
  app.screen = 'gate';
  app.lastGateStudentIndex = -1;
  sfx.setBgmMode('gate');
  sfx.setBgmIntensity({ chaos: 0, urgent: false, lookingBack: false });

  const engine = createGateEngine({
    ...level,
    seed: level.seed,
  });

  const view = createGateView(appRoot, {
    onPass() {
      const res = engine.judge('pass');
      if (!res.ok) return;
      handleGateJudgeFeedback(res, view);
      tutorial.notifyGameplayAction('gate_judge');
      syncGateAndCheckEnd();
    },
    onBlock() {
      const res = engine.judge('block');
      if (!res.ok) return;
      handleGateJudgeFeedback(res, view);
      tutorial.notifyGameplayAction('gate_judge');
      syncGateAndCheckEnd();
    },
    onSearch() {
      const res = engine.searchCurrent();
      if (!res.ok) return;
      if (res.hit) {
        sfx.play('searchHit');
        view.showFeedback(`搜出${res.contrabandLabel}！+${res.deltaScore} 分，快点拦下！`, 'good');
      } else {
        sfx.play('searchMiss');
        view.showFeedback(`书包是空的！搜空扣 ${Math.abs(res.deltaScore)} 分`, 'bad');
      }
      tutorial.notifyGameplayAction('gate_search');
      view.render(engine.getSnapshot());
      renderTutorial();
    },
  });

  app.activeEngine = engine;
  app.activeView = view;

  function syncGateAndCheckEnd() {
    const snap = engine.getSnapshot();
    view.render(snap);
    renderTutorial();

    if (snap.currentStudent && snap.currentIndex !== app.lastGateStudentIndex) {
      app.lastGateStudentIndex = snap.currentIndex;
      playStudentClueSfx(snap.currentStudent);
    }

    if (snap.finished) {
      completeLevel(engine.getSummary());
    }
  }

  tutorial.enterStage(level.tutorialStage || null);
  syncGateAndCheckEnd();
}

function handleGateJudgeFeedback(res, view) {
  if (res.correct) {
    sfx.play('correct', res.combo);
    const verb = res.decision === 'block' ? '拦下正确' : '放行正确';
    const comboSuffix = res.combo >= 2 ? ` · ${res.combo}连击!` : '';
    view.showFeedback(`${verb} +${res.deltaScore} 分${comboSuffix}`, 'good');
  } else {
    sfx.play('wrong');
    if (res.outcome === 'wrong_block') {
      view.showFeedback(`错拦好学生！重扣 ${Math.abs(res.deltaScore)} 分（连击清零）`, 'bad');
    } else if (res.outcome === 'timeout_missed') {
      view.showFeedback(`超时学生溜进去了！漏放 ${res.deltaScore} 分`, 'bad');
    } else {
      view.showFeedback(`漏放违规学生！${res.deltaScore} 分（连击清零）`, 'bad');
    }
  }
}

function syncClassroomTutorialGuidance(snap) {
  if (!snap || app.currentLevel?.id !== 'lv1_class_cn') return;
  const tut = tutorial.getSnapshot();
  if (tut.classMastered || tut.sessionSkippedFirstClass || !tut.activeStep) return;

  const hasCatchable =
    snap.isLookingBack &&
    snap.students.some(
      (s) => !s.feigningGood && !s.escapedThisLookback && s.catchWindowActive && s.stateIndex > 0
    );
  const hasBackClue =
    !snap.isLookingBack &&
    snap.students.some((s) => s.behavedRemainingMs <= 0 && s.stateIndex >= 1);

  if (hasCatchable) {
    if (tut.activeStep.id !== 'class_timed_catch') {
      tutorial.focusStep('class_timed_catch', { unyield: true });
    }
    return;
  }

  if (!snap.isLookingBack && !tut.yielding) {
    if (tut.activeStep.id === 'class_goal_score' && hasBackClue) {
      tutorial.focusStep('class_lookback_timing', { unyield: true });
    } else if (tut.activeStep.id === 'class_timed_catch') {
      if (hasBackClue) {
        tutorial.focusStep('class_lookback_timing', {
          unyield: true,
          customHint: '刚才没抓到没关系！座位还有动静，再点下方「回头抓现行」试试',
        });
      } else {
        tutorial.focusStep('class_goal_score', {
          unyield: true,
          customHint: '刚才没抓到没关系！等座位再冒出动静提示，再点回头抓现行',
        });
      }
    }
  }
}

function startClassroomLevel(level) {
  app.screen = 'classroom';
  app.classProgressNotified = false;
  app.classProgressAccumMs = 0;
  sfx.setBgmMode('classroom');
  sfx.setBgmIntensity({ chaos: 0, urgent: false, lookingBack: false });

  const engine = createClassroomEngine({
    ...level,
    seed: level.seed,
    caughtAtGateIds: [...app.caughtAtGateIds],
  });

  const view = createClassroomView(appRoot, {
    onLookBack() {
      const res = engine.lookBack();
      if (!res.ok) return;
      sfx.play('lookback');
      const snap = engine.getSnapshot();
      const phoneSec = ((snap.phoneWindowMs || 500) / 1000).toFixed(1);
      if (res.phoneAlerts.length > 0) {
        sfx.play('phoneAlert');
        view.showFeedback(`有人玩手机！${phoneSec} 秒内快点抓现行！`, 'urgent');
      } else if (res.activeTargets.length > 0) {
        view.showFeedback(
          `发现 ${res.activeTargets.length} 人作弊！快点他们，慢了要藏桌！`,
          'urgent'
        );
      } else if (res.feignedCount > 0) {
        view.showFeedback('回头太勤，有同学提前装乖了！', 'warn');
      } else {
        view.showFeedback(`回头扑空（剩 ${res.lookbacksLeft} 次）可提前转回`, 'neutral');
      }
      const tutBefore = tutorial.getSnapshot();
      if (
        level.id === 'lv1_class_cn' &&
        !tutBefore.classMastered &&
        !tutBefore.sessionSkippedFirstClass &&
        res.activeTargets.length > 0
      ) {
        tutorial.focusStep('class_timed_catch', { unyield: true });
      } else {
        tutorial.notifyGameplayAction('class_lookback');
      }
      sfx.setBgmIntensity({
        chaos: snap.chaosRatio,
        urgent: snap.remainingMs <= 7000,
        lookingBack: true,
      });
      view.render(snap);
      renderTutorial();
    },
    onTurnBackEarly() {
      const res = engine.turnBackEarly();
      if (!res.ok) return;
      sfx.play('turnBack');
      view.showFeedback('提前转回写板书，抢回宝贵进度！', 'neutral');
      const snap = engine.getSnapshot();
      sfx.setBgmIntensity({
        chaos: snap.chaosRatio,
        urgent: snap.remainingMs <= 7000,
        lookingBack: false,
      });
      view.render(snap);
      renderTutorial();
    },
    onRushWrite() {
      const res = engine.rushWrite();
      if (!res.ok) return;
      sfx.play('chalk');
      const snap = engine.getSnapshot();
      view.render(snap);
      if (snap.finished) {
        completeLevel(engine.getSummary());
      }
    },
    onBlindWarn(studentId) {
      const res = engine.blindWarn(studentId);
      if (!res.ok) {
        if (res.reason === 'cooldown') {
          view.showFeedback('背身盲警冷却中，先连点加速板书！', 'neutral');
        }
        return;
      }
      if (res.hit) {
        sfx.playScoreThrill(res.combo);
        view.showFeedback(`背身盲警命中 ${res.student.name}！+${res.earnedPoints} 分`, 'good');
      } else {
        sfx.play('wrong');
        view.showFeedback(`盲警冤枉了 ${res.student.name}！-${res.penalty} 分`, 'bad');
      }
      view.render(engine.getSnapshot());
    },
    onCatchStudent(studentId, actionId) {
      const res = engine.catchStudent(studentId, actionId);
      if (!res.ok) {
        if (res.reason === 'phone_window_missed') {
          sfx.play('escape');
          view.showFeedback('慢了一步！手机已经藏进抽屉抓不到了！', 'bad');
        } else if (res.reason === 'escaped_in_desk') {
          sfx.play('escape');
          view.showFeedback('点慢了！他已经藏进抽屉/装认真了！', 'bad');
        } else if (res.reason === 'feigning_good') {
          view.showFeedback('他在装认真，抓不到现行！', 'warn');
        } else if (res.reason === 'not_misbehaving') {
          sfx.play('wrong');
          view.showFeedback(`点错认真听讲的 ${res.student.name}！-${res.penalty} 分`, 'bad');
        } else if (res.reason === 'not_looking_back') {
          view.showFeedback('先点下方「回头抓现行」再点作弊同学！', 'neutral');
        }
        view.render(engine.getSnapshot());
        return;
      }

      const snapAfterCatch = engine.getSnapshot();
      const phoneSec = ((snapAfterCatch.phoneWindowMs || 500) / 1000).toFixed(1);
      sfx.play('catch', res.combo);
      const comboText = res.combo >= 2 ? ` · ${res.combo}连击!` : '';
      if (res.becameRepeatOffender) {
        view.showFeedback(
          `锁定惯犯 ${res.student.name}！+${res.earnedPoints} 分${comboText}`,
          'good'
        );
      } else if (res.wasPhone) {
        view.showFeedback(
          `${phoneSec}s 抓手机成功！+${res.earnedPoints} 分${comboText}`,
          'good'
        );
      } else {
        view.showFeedback(
          `${res.actionLabel} ${res.student.name} +${res.earnedPoints} 分${comboText}`,
          'good'
        );
      }
      if (level.id === 'lv1_class_cn') {
        // Real lookBack -> timed catch hit proves mastery of Level 1 core loop!
        tutorial.markClassMastered({ triggerBeat: true });
      } else {
        tutorial.notifyGameplayAction('class_catch');
      }
      view.render(snapAfterCatch);
      renderTutorial();
    },
  });

  app.activeEngine = engine;
  app.activeView = view;

  tutorial.enterStage(level.tutorialStage || null);
  view.render(engine.getSnapshot());
  renderTutorial();
}

function completeLevel(summary) {
  sfx.setBgmMode('none');
  if (summary.type === 'gate' && Array.isArray(summary.caughtStudentIds)) {
    for (const id of summary.caughtStudentIds) {
      app.caughtAtGateIds.add(id);
    }
  }

  const level = app.currentLevel;
  const settlement = calculateLevelSettlement({
    levelId: level.id,
    levelNumber: level.levelNumber,
    label: level.title,
    weekday: level.weekday,
    type: level.type,
    summary,
  });

  // Note (v3): Level 1 tutorial is ONLY permanently dismissed once the player genuinely
  // completes a real lookBack -> timed catch (markClassMastered), NOT merely on level end.

  saveLevelResult(level.id, {
    score: settlement.totalScore,
    stars: settlement.stars,
    passed: settlement.passed,
  });

  if (settlement.passed) {
    sfx.play('pass');
  } else {
    sfx.play('fail');
  }

  showSettlementScreen(settlement);
}

function showSettlementScreen(settlement) {
  app.screen = 'settlement';
  app.activeEngine = null;
  app.activeView = null;
  sfx.setBgmMode('none');
  tutorial.enterStage(null);
  renderTutorial();

  topTitleEl.textContent = `${settlement.label || '本关'} 结算`;
  topDayEl.textContent = settlement.passed ? '已过关' : '未过关';

  const nextLevel = getNextLevelConfig(settlement.levelId);
  renderSettlementView(appRoot, settlement, {
    hasNextLevel: Boolean(nextLevel),
    nextLevelLabel: nextLevel?.title || '',
    onNextLevel: () => {
      if (nextLevel) startLevel(nextLevel.id);
    },
    onReplayLevel: () => startLevel(settlement.levelId || app.currentLevel.id),
    onHome: () => renderHome(),
  });
}

function stepSimulation(dtMs) {
  tutorial.tick(dtMs);

  if (app.screen === 'gate' && app.activeEngine && app.activeView) {
    const { events } = app.activeEngine.tick(dtMs);
    for (const ev of events) {
      if (ev.type === 'auto_pass' && ev.result?.ok) {
        handleGateJudgeFeedback(ev.result, app.activeView);
      }
    }
    const snap = app.activeEngine.getSnapshot();
    const dwellRatio = snap.dwellDurationMs > 0 ? snap.dwellRemainingMs / snap.dwellDurationMs : 1;
    sfx.setBgmIntensity({ urgent: dwellRatio < 0.35 });
    app.activeView.render(snap);
    if (snap.currentStudent && snap.currentIndex !== app.lastGateStudentIndex) {
      app.lastGateStudentIndex = snap.currentIndex;
      playStudentClueSfx(snap.currentStudent);
    }
    if (snap.finished) {
      completeLevel(app.activeEngine.getSummary());
      return;
    }
  } else if (app.screen === 'classroom' && app.activeEngine && app.activeView) {
    const { events } = app.activeEngine.tick(dtMs);
    let playedClueThisTick = false;
    for (const ev of events) {
      if (ev.type === 'phone_missed' || ev.type === 'cheater_escaped') {
        sfx.play('escape');
        app.activeView.showFeedback(
          `${ev.studentName} ${ev.label} (-${ev.penalty ?? 3}分)`,
          'bad'
        );
      } else if (ev.type === 'student_escalated' && !playedClueThisTick) {
        playedClueThisTick = true;
        sfx.play('classClue', ev.stateIndex);
      }
    }
    const snap = app.activeEngine.getSnapshot();
    sfx.setBgmIntensity({
      chaos: snap.chaosRatio,
      urgent: snap.remainingMs <= 7000,
      lookingBack: snap.isLookingBack,
    });
    syncClassroomTutorialGuidance(snap);
    app.activeView.render(snap);
    if (snap.finished) {
      completeLevel(app.activeEngine.getSummary());
      return;
    }
  }

  renderTutorial();
}

function frameLoop(now) {
  if (!app.lastFrameTime) {
    app.lastFrameTime = now;
  }
  const dtMs = Math.min(100, Math.max(0, now - app.lastFrameTime));
  app.lastFrameTime = now;
  stepSimulation(dtMs);
  requestAnimationFrame(frameLoop);
}

// Clean inspection & deterministic verification hook for automated tests
window.__SGK__ = {
  getState() {
    return {
      screen: app.screen,
      levelId: app.currentLevel?.id ?? null,
      levelNumber: app.currentLevel?.levelNumber ?? 1,
      dayNumber: app.currentLevel?.dayNumber ?? 1,
      engine: app.activeEngine?.getSnapshot?.() ?? null,
      tutorial: tutorial.getSnapshot(),
      levelProgress: readLevelProgress(),
    };
  },
  startLevel(idOrNum) {
    startLevel(idOrNum);
  },
  startDay(dayNumber) {
    startDay(dayNumber);
  },
  advanceTime(totalMs) {
    const step = 50;
    let remaining = Math.max(0, Number(totalMs) || 0);
    while (remaining > 0) {
      const slice = Math.min(step, remaining);
      stepSimulation(slice);
      remaining -= slice;
    }
    return this.getState();
  },
  evaluateCurrentGateStudent() {
    return app.activeEngine?.evaluateCurrent?.() ?? null;
  },
  setClassStudentState(studentId, stateIndex) {
    if (app.screen !== 'classroom' || !app.activeEngine?.setStudentState) return false;
    const ok = app.activeEngine.setStudentState(studentId, stateIndex);
    app.activeView?.render(app.activeEngine.getSnapshot());
    return ok;
  },
  showLevelSettlement({
    levelId = 'lv1_class_cn',
    levelNumber = 1,
    label = '第 1 关 · 语文课',
    weekday = '周一',
    type = 'classroom',
    totalScore,
    completedLesson = true,
    summary = null,
  }) {
    const settlement = calculateLevelSettlement({
      levelId,
      levelNumber,
      label,
      weekday,
      type,
      summary,
      overrideScore: totalScore,
      overrideCompletedLesson: completedLesson,
    });
    showSettlementScreen(settlement);
    return settlement;
  },
  showSettlement({
    dayNumber = 1,
    weekday = '周一',
    totalScore,
    allClassesCompleted = true,
    phaseResults = [],
  }) {
    const settlement = calculateDaySettlement({
      dayNumber,
      weekday,
      phaseResults,
      overrideTotalScore: totalScore,
      overrideClassesCompleted: allClassesCompleted,
    });
    showSettlementScreen(settlement);
    return settlement;
  },
};

renderHome();
requestAnimationFrame(frameLoop);
