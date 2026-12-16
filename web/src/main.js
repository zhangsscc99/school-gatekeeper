import { createSfxEngine } from './audio/sfx.js';
import { CONTRABAND_INFO, STORAGE_PREFIX } from './core/constants.js';
import { createClassroomEngine } from './core/classroomEngine.js';
import { DAYS, getDayConfig } from './core/days.js';
import { createGateEngine } from './core/gateEngine.js';
import { calculateDaySettlement } from './core/scoring.js';
import { createTutorialEngine } from './core/tutorialEngine.js';
import { createClassroomView } from './ui/classroomView.js';
import { createGateView } from './ui/gateView.js';
import { renderSettlementView } from './ui/settlementView.js';
import { createTutorialOverlay } from './ui/tutorialOverlay.js';

const UNLOCKED_DAY_KEY = `${STORAGE_PREFIX}progress.maxDay`;

function readUnlockedDay() {
  try {
    const val = Number(localStorage.getItem(UNLOCKED_DAY_KEY) || '1');
    return Number.isFinite(val) && val >= 1 ? Math.min(val, DAYS.length) : 1;
  } catch {
    return 1;
  }
}

function saveUnlockedDay(dayNum) {
  try {
    const current = readUnlockedDay();
    if (dayNum > current) {
      localStorage.setItem(UNLOCKED_DAY_KEY, String(Math.min(dayNum, DAYS.length)));
    }
  } catch {
    // ignore storage errors
  }
}

const appRoot = document.getElementById('app-stage');
const topTitleEl = document.getElementById('top-title');
const topDayEl = document.getElementById('top-day-pill');
const muteBtn = document.getElementById('btn-mute');
const tutorialRoot = document.getElementById('tutorial-layer');

const sfx = createSfxEngine();
const tutorial = createTutorialEngine();

let lastBeatStepId = null;

function syncMuteButton() {
  const muted = sfx.isMuted();
  muteBtn.textContent = muted ? '静音' : '音效';
  muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  muteBtn.classList.toggle('is-muted', muted);
}

muteBtn.addEventListener('click', () => {
  sfx.toggleMute();
  syncMuteButton();
});
syncMuteButton();

const app = {
  screen: 'home', // 'home' | 'gate' | 'classroom' | 'transition' | 'settlement'
  dayConfig: DAYS[0],
  phaseIndex: 0,
  phaseResults: [],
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
  tutorial.enterStage(null);
  renderTutorial();

  topTitleEl.textContent = '值日老师';
  topDayEl.textContent = '校园值日';

  const unlockedDay = readUnlockedDay();
  const dayCards = DAYS.map((day) => {
    const isRecommended = day.dayNumber === 1;
    return `
      <button
        type="button"
        class="day-card ${isRecommended ? 'is-featured' : ''}"
        data-day="${day.dayNumber}"
        data-testid="start-day-${day.dayNumber}"
      >
        <div class="day-card-top">
          <span class="day-badge">第 ${day.dayNumber} 天 · ${day.weekday}</span>
          ${day.dayNumber <= unlockedDay ? '<span class="day-tag">可游玩</span>' : '<span class="day-tag tag-open">试玩</span>'}
        </div>
        <div class="day-card-title">${day.title}</div>
        <div class="day-card-sub">${day.subtitle}</div>
      </button>
    `;
  }).join('');

  appRoot.innerHTML = `
    <div class="home-screen" data-testid="home-screen">
      <div class="home-hero">
        <div class="armband-badge">值 日 老 师</div>
        <h1 class="home-title">《值日老师》</h1>
        <p class="home-subtitle">校门口晨检押注搜包 × 课堂四次回头抓现行</p>
        <div class="home-pills">
          <span>60 分过关</span>
          <span>搜包 4 次</span>
          <span>回头 4 次</span>
          <span>0.5s 抓手机</span>
        </div>
      </div>

      <button type="button" class="action-btn btn-start-main" data-testid="btn-start-game">
        <span class="btn-main">开始值日（第一天）</span>
        <span class="btn-sub">边玩边学 · 无弹窗规则书</span>
      </button>

      <div class="day-list">
        <div class="day-list-title">选择值日日程（3 天全部开放体验）</div>
        ${dayCards}
      </div>
    </div>
  `;

  appRoot
    .querySelector('[data-testid="btn-start-game"]')
    .addEventListener('click', () => startDay(1));

  appRoot.querySelectorAll('.day-card').forEach((card) => {
    card.addEventListener('click', () => {
      startDay(Number(card.dataset.day));
    });
  });
}

function startDay(dayNumber) {
  app.dayConfig = getDayConfig(dayNumber);
  app.phaseIndex = 0;
  app.phaseResults = [];
  app.caughtAtGateIds = new Set();
  startPhase(0);
}

function startPhase(phaseIdx) {
  const phase = app.dayConfig.phases[phaseIdx];
  if (!phase) {
    finishDay();
    return;
  }

  app.phaseIndex = phaseIdx;
  topTitleEl.textContent = phase.label;
  topDayEl.textContent = `D${app.dayConfig.dayNumber} · ${app.dayConfig.weekday}`;

  if (phase.type === 'gate') {
    startGatePhase(phase);
  } else {
    startClassroomPhase(phase);
  }
}

function playStudentClueSfx(student) {
  if (!student || !student.contraband || student.disguised) return;
  const info = CONTRABAND_INFO[student.contraband];
  if (info?.sfxType) {
    sfx.play(info.sfxType);
  }
}

function startGatePhase(phase) {
  app.screen = 'gate';
  app.lastGateStudentIndex = -1;

  const engine = createGateEngine({
    ...phase,
    seed: app.dayConfig.seed + app.phaseIndex * 97,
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
      completeCurrentPhase(engine.getSummary());
    }
  }

  tutorial.enterStage(phase.tutorialStage || null);
  syncGateAndCheckEnd();
}

function handleGateJudgeFeedback(res, view) {
  if (res.correct) {
    sfx.play('correct');
    const verb = res.decision === 'block' ? '拦下正确' : '放行正确';
    const comboSuffix = res.combo >= 2 ? ` · ${res.combo}连击!` : '';
    view.showFeedback(`${verb} +${res.deltaScore}${comboSuffix}`, 'good');
  } else {
    sfx.play('wrong');
    if (res.outcome === 'wrong_block') {
      view.showFeedback(`错拦好学生！重扣 ${Math.abs(res.deltaScore)} 分（连击清零）`, 'bad');
    } else if (res.outcome === 'timeout_missed') {
      view.showFeedback(`学生溜进校门了！漏放 ${res.deltaScore} 分`, 'bad');
    } else {
      view.showFeedback(`漏放违规学生！${res.deltaScore} 分（连击清零）`, 'bad');
    }
  }
}

function startClassroomPhase(phase) {
  app.screen = 'classroom';
  app.classProgressNotified = false;
  app.classProgressAccumMs = 0;

  const engine = createClassroomEngine({
    ...phase,
    seed: app.dayConfig.seed + app.phaseIndex * 131,
    caughtAtGateIds: [...app.caughtAtGateIds],
  });

  const view = createClassroomView(appRoot, {
    onLookBack() {
      const res = engine.lookBack();
      if (!res.ok) return;
      sfx.play('lookback');
      if (res.phoneAlerts.length > 0) {
        sfx.play('phoneAlert');
        view.showFeedback('有人玩手机！0.5 秒内快点抓现行！', 'urgent');
      } else if (res.feignedCount > 0) {
        view.showFeedback('回头太勤，有同学装乖了！', 'warn');
      } else {
        view.showFeedback(`回头巡查（剩 ${res.lookbacksLeft} 次）`, 'neutral');
      }
      tutorial.notifyGameplayAction('class_lookback');
      view.render(engine.getSnapshot());
      renderTutorial();
    },
    onCatchStudent(studentId, actionId) {
      const res = engine.catchStudent(studentId, actionId);
      if (!res.ok) {
        if (res.reason === 'phone_window_missed') {
          sfx.play('wrong');
          view.showFeedback('慢了一步！手机已经收进抽屉了', 'bad');
        } else if (res.reason === 'feigning_good') {
          view.showFeedback('他在装认真，抓不到现行！', 'warn');
        } else if (res.reason === 'not_looking_back') {
          view.showFeedback('先点「回头巡查」再点学生！', 'neutral');
        }
        return;
      }

      sfx.play('catch');
      if (res.becameRepeatOffender) {
        view.showFeedback(`锁定惯犯 ${res.student.name}！${res.actionLabel}成功 +${res.earnedPoints}（老实10s）`, 'good');
      } else if (res.wasPhone) {
        view.showFeedback(`0.5s 抓包手机成功！${res.actionLabel} +${res.earnedPoints}`, 'good');
      } else {
        view.showFeedback(`${res.actionLabel} ${res.student.name} +${res.earnedPoints}（老实10s）`, 'good');
      }
      tutorial.notifyGameplayAction('class_catch');
      view.render(engine.getSnapshot());
      renderTutorial();
    },
  });

  app.activeEngine = engine;
  app.activeView = view;

  tutorial.enterStage(phase.tutorialStage || null);
  view.render(engine.getSnapshot());
  renderTutorial();
}

function completeCurrentPhase(summary) {
  sfx.play('bell');
  app.phaseResults.push(summary);
  if (summary.type === 'gate' && Array.isArray(summary.caughtStudentIds)) {
    for (const id of summary.caughtStudentIds) {
      app.caughtAtGateIds.add(id);
    }
  }

  const nextPhase = app.dayConfig.phases[app.phaseIndex + 1];
  if (!nextPhase) {
    finishDay();
    return;
  }

  app.screen = 'transition';
  app.activeEngine = null;
  app.activeView = null;
  // Clear stage bubble while showing transition card (keep any active beat playing smoothly)
  tutorial.enterStage(null);
  renderTutorial();

  const detailText =
    summary.type === 'gate'
      ? `本轮校门得分 ${summary.score}/${summary.maxScore} · 正确 ${summary.correctCount} · 最高连击 ${summary.maxCombo}`
      : `本课得分 ${summary.score}/${summary.maxScore} · 板书进度 ${summary.progress}% · 抓捕 ${summary.catchesTotal} 次`;

  appRoot.innerHTML = `
    <div class="transition-screen" data-testid="phase-transition">
      <div class="transition-card">
        <div class="transition-tag">环节结束</div>
        <h2 class="transition-title">${summary.label}</h2>
        <p class="transition-detail" data-testid="transition-detail">${detailText}</p>
        <div class="transition-next-box">
          <div class="transition-next-label">下一环节</div>
          <div class="transition-next-name">${nextPhase.label}</div>
        </div>
        <button type="button" class="action-btn btn-primary" data-testid="btn-continue-phase">
          进入下一环节
        </button>
      </div>
    </div>
  `;

  appRoot
    .querySelector('[data-testid="btn-continue-phase"]')
    .addEventListener('click', () => startPhase(app.phaseIndex + 1));
}

function finishDay() {
  const settlement = calculateDaySettlement({
    dayNumber: app.dayConfig.dayNumber,
    weekday: app.dayConfig.weekday,
    phaseResults: app.phaseResults,
  });

  if (app.dayConfig.dayNumber === 1) {
    tutorial.markFirstRunDone();
  }
  if (settlement.passed) {
    saveUnlockedDay(app.dayConfig.dayNumber + 1);
  }

  showSettlementScreen(settlement);
}

function showSettlementScreen(settlement) {
  app.screen = 'settlement';
  app.activeEngine = null;
  app.activeView = null;
  tutorial.enterStage(null);
  renderTutorial();

  topTitleEl.textContent = `第 ${settlement.dayNumber} 天结算`;
  topDayEl.textContent = settlement.passed ? '已过关' : '未过关';

  const hasNextDay = settlement.dayNumber < DAYS.length;
  renderSettlementView(appRoot, settlement, {
    hasNextDay,
    onNextDay: () => startDay(settlement.dayNumber + 1),
    onReplayDay: () => startDay(settlement.dayNumber),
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
    app.activeView.render(snap);
    if (snap.currentStudent && snap.currentIndex !== app.lastGateStudentIndex) {
      app.lastGateStudentIndex = snap.currentIndex;
      playStudentClueSfx(snap.currentStudent);
    }
    if (snap.finished) {
      completeCurrentPhase(app.activeEngine.getSummary());
      return;
    }
  } else if (app.screen === 'classroom' && app.activeEngine && app.activeView) {
    const { events } = app.activeEngine.tick(dtMs);
    for (const ev of events) {
      if (ev.type === 'phone_missed') {
        sfx.play('wrong');
        app.activeView.showFeedback(`${ev.studentName} 把手机藏进抽屉了！`, 'bad');
      }
    }
    const snap = app.activeEngine.getSnapshot();
    if (!snap.isLookingBack && !app.classProgressNotified) {
      const tutSnap = tutorial.getSnapshot();
      if (tutSnap.activeStep?.id === 'class_progress') {
        app.classProgressAccumMs += dtMs;
        if (app.classProgressAccumMs >= 3200) {
          app.classProgressNotified = true;
          tutorial.notifyGameplayAction('class_progress_tick');
        }
      }
    }
    app.activeView.render(snap);
    if (snap.finished) {
      completeCurrentPhase(app.activeEngine.getSummary());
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
      dayNumber: app.dayConfig?.dayNumber ?? 1,
      phaseIndex: app.phaseIndex,
      phaseId: app.dayConfig?.phases?.[app.phaseIndex]?.id ?? null,
      engine: app.activeEngine?.getSnapshot?.() ?? null,
      tutorial: tutorial.getSnapshot(),
    };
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
  showSettlement({ dayNumber = 1, weekday = '周一', totalScore, allClassesCompleted = true, phaseResults = [] }) {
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
