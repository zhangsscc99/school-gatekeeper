import { CLASS_STATE_LABELS, DISCIPLINE_ACTIONS } from '../core/constants.js';
import { renderSeatStudentSvg, renderClassSceneSvg } from './svgArt.js';

export function createClassroomView(
  container,
  { onLookBack, onTurnBackEarly, onRushWrite, onCatchStudent, onBlindWarn }
) {
  container.innerHTML = `
    <div class="class-screen" data-testid="classroom-screen">
      <!-- Blackboard & Teaching Progress -->
      <div class="classroom-board" data-tutorial-target="class-progress">
        <div class="board-top">
          <span class="board-label" data-testid="class-label">语文课 · 板书进度</span>
          <span class="board-timer" data-testid="class-timer">20s</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" data-testid="class-progress-fill" style="width: 0%"></div>
        </div>
        <div class="board-meta">
          <span data-testid="class-progress-text">板书 0%</span>
          <span data-testid="class-status-pill" class="class-status-pill">背身写板书</span>
          <span
            class="class-score-pill"
            data-tutorial-target="class-score-hud"
            data-testid="class-score"
          >0/100分 (过关60)</span>
        </div>
      </div>

      <!-- Discipline mode selector + Combo strip -->
      <div class="discipline-bar" data-testid="discipline-bar">
        <span class="discipline-title">抓到处理：</span>
        ${Object.values(DISCIPLINE_ACTIONS)
          .map(
            (a, idx) => `
          <button
            type="button"
            class="disc-pill ${idx === 0 ? 'is-selected' : ''}"
            data-action="${a.id}"
            data-testid="disc-${a.id}"
          >${a.label}</button>`
          )
          .join('')}
        <span class="class-combo-badge" data-testid="class-combo" hidden>连击×2</span>
      </div>

      <div class="art-room-layer" aria-hidden="true">${renderClassSceneSvg()}</div>
      <!-- 6 Student Desks (3×2 mobile-friendly grid) -->
      <div class="seats-grid" data-tutorial-target="class-seats" data-testid="class-seats"></div>

      <div class="feedback-toast class-feedback" data-testid="class-feedback" hidden></div>

      <!-- Bottom Look-Back / Turn-Back / Rush-Write Control (fixed geometry) -->
      <div class="class-controls">
        <button
          type="button"
          class="action-btn btn-lookback"
          data-tutorial-target="class-lookback"
          data-testid="btn-lookback"
        >
          <span class="btn-main" data-testid="lookback-main-text">回头抓现行</span>
          <span class="btn-sub" data-testid="lookback-sub-text">剩余 4/4 次 · 耗时 2 秒暂停板书</span>
        </button>
      </div>
    </div>
  `;

  const labelEl = container.querySelector('[data-testid="class-label"]');
  const timerEl = container.querySelector('[data-testid="class-timer"]');
  const progressFillEl = container.querySelector('[data-testid="class-progress-fill"]');
  const progressTextEl = container.querySelector('[data-testid="class-progress-text"]');
  const statusPillEl = container.querySelector('[data-testid="class-status-pill"]');
  const scoreEl = container.querySelector('[data-testid="class-score"]');
  const comboEl = container.querySelector('[data-testid="class-combo"]');
  const seatsGridEl = container.querySelector('[data-testid="class-seats"]');
  const feedbackEl = container.querySelector('[data-testid="class-feedback"]');
  const lookbackBtn = container.querySelector('[data-testid="btn-lookback"]');
  const lookbackMainEl = container.querySelector('[data-testid="lookback-main-text"]');
  const lookbackSubEl = container.querySelector('[data-testid="lookback-sub-text"]');
  const discBtns = [...container.querySelectorAll('.disc-pill')];

  let selectedAction = 'call_out';
  let feedbackTimer = null;
  let seatButtonsInitialized = false;
  let lastSeatVisualKey = [];
  let latestSnapshot = null;

  discBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedAction = btn.dataset.action;
      discBtns.forEach((b) => b.classList.toggle('is-selected', b === btn));
    });
  });

  lookbackBtn.addEventListener('click', () => {
    if (!latestSnapshot || latestSnapshot.finished) return;
    if (latestSnapshot.isLookingBack) {
      onTurnBackEarly?.();
    } else if (latestSnapshot.lookbacksLeft > 0) {
      onLookBack?.();
    } else {
      onRushWrite?.();
    }
  });

  function showFeedback(text, tone = 'neutral') {
    feedbackEl.textContent = text;
    feedbackEl.className = `feedback-toast class-feedback tone-${tone}`;
    feedbackEl.hidden = false;
    if (feedbackTimer) clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => {
      feedbackEl.hidden = true;
    }, 1300);
  }

  function ensureSeatDom(students) {
    if (seatButtonsInitialized) return;
    seatButtonsInitialized = true;
    seatsGridEl.innerHTML = students
      .map(
        (s) => `
      <button
        type="button"
        class="seat-card"
        data-student-id="${s.id}"
        data-testid="seat-${s.id}"
      >
        <div class="seat-top-row">
          <span class="seat-name">${s.name}</span>
          <span class="seat-badges" data-role="badges"></span>
        </div>
        <div class="seat-art" data-role="art"></div>
        <div class="seat-state-tag" data-role="state">认真听讲</div>
        <div class="phone-window-bar catch-window-bar" data-role="phone-bar" hidden>
          <div class="phone-window-fill catch-window-fill" data-role="phone-fill"></div>
          <span class="phone-window-label catch-window-label" data-role="phone-label">0.5s 抓包!</span>
        </div>
      </button>
    `
      )
      .join('');

    seatsGridEl.querySelectorAll('.seat-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!latestSnapshot || latestSnapshot.finished) return;
        const sid = btn.dataset.studentId;
        if (!latestSnapshot.isLookingBack && latestSnapshot.lookbacksLeft === 0) {
          onBlindWarn?.(sid);
        } else {
          onCatchStudent?.(sid, selectedAction);
        }
      });
    });
  }

  function render(snapshot) {
    latestSnapshot = snapshot;
    ensureSeatDom(snapshot.students);

    labelEl.textContent = snapshot.label;
    const secLeft = Math.ceil(snapshot.remainingMs / 1000);
    timerEl.textContent = `${secLeft}s`;
    timerEl.classList.toggle('is-urgent-timer', secLeft <= 6);

    const pct = Math.min(100, Math.max(0, snapshot.progress));
    progressFillEl.style.width = `${pct.toFixed(1)}%`;
    progressTextEl.textContent = `板书 ${Math.floor(pct)}%`;
    scoreEl.textContent = `${snapshot.score}/${snapshot.maxScore}分 (过关${snapshot.passLine})`;
    scoreEl.classList.toggle('is-passing', snapshot.score >= snapshot.passLine);

    if (snapshot.catchCombo >= 2) {
      comboEl.hidden = false;
      comboEl.textContent = `连击×${snapshot.catchCombo}`;
    } else {
      comboEl.hidden = true;
    }

    if (snapshot.isLookingBack) {
      const lbSec = (snapshot.lookbackRemainingMs / 1000).toFixed(1);
      statusPillEl.textContent = `巡查中 ${lbSec}s · 快点作弊生!`;
      statusPillEl.classList.add('is-paused');
      statusPillEl.classList.remove('is-rush', 'is-clue-alert');
      lookbackBtn.disabled = snapshot.finished;
      lookbackBtn.classList.add('is-active-lookback');
      lookbackBtn.classList.remove('is-rush-write', 'has-clue-ready');
      lookbackBtn.dataset.mode = 'turn-back';
      lookbackMainEl.textContent = `抓完点此转回写板书 (${lbSec}s)`;
      lookbackSubEl.textContent = '上方作弊生正在藏桌，快点他们再转回！';
    } else if (snapshot.lookbacksLeft > 0) {
      const lbDurSec = Number(((snapshot.lookbackDurationMs || 2000) / 1000).toFixed(1));
      const anyClue = snapshot.students.some((s) => s.stateIndex >= 1);
      statusPillEl.textContent = anyClue ? '后排有动静！可回头抓' : '背身写板书 · 进度推进';
      statusPillEl.classList.remove('is-paused', 'is-rush');
      statusPillEl.classList.toggle('is-clue-alert', anyClue);
      lookbackBtn.disabled = snapshot.finished;
      lookbackBtn.classList.remove('is-active-lookback', 'is-rush-write');
      lookbackBtn.classList.toggle('has-clue-ready', anyClue);
      lookbackBtn.dataset.mode = 'lookback';
      lookbackMainEl.textContent = `回头抓现行（剩 ${snapshot.lookbacksLeft}/${snapshot.maxLookbacks} 次）`;
      lookbackSubEl.textContent = anyClue
        ? `发现座位动静！点此回头抓人（耗时 ${lbDurSec} 秒）`
        : `耗时 ${lbDurSec} 秒暂停板书 · 听见桌下动静再回头`;
    } else {
      statusPillEl.textContent = '回头已用完 · 冲刺板书/盲警';
      statusPillEl.classList.remove('is-paused', 'is-clue-alert');
      statusPillEl.classList.add('is-rush');
      lookbackBtn.disabled = snapshot.finished;
      lookbackBtn.classList.remove('is-active-lookback', 'has-clue-ready');
      lookbackBtn.classList.add('is-rush-write');
      lookbackBtn.dataset.mode = 'rush-write';
      lookbackMainEl.textContent = '奋力写板书（连点冲刺进度！）';
      const cdText =
        snapshot.blindWarnCooldownMs > 0
          ? `盲警冷却 ${(snapshot.blindWarnCooldownMs / 1000).toFixed(1)}s`
          : '也可点有动静座位「背身盲警」';
      lookbackSubEl.textContent = `每次+2.4%进度 · ${cdText}`;
    }

    // Pick highest-priority catchable seat for tutorial highlight while looking back
    let primaryCatchableId = null;
    if (snapshot.isLookingBack) {
      let bestSeverity = 0;
      for (const s of snapshot.students) {
        const catchable =
          !s.feigningGood && !s.escapedThisLookback && s.catchWindowActive && s.stateIndex > 0;
        if (catchable && s.stateIndex > bestSeverity) {
          bestSeverity = s.stateIndex;
          primaryCatchableId = s.id;
        }
      }
    }

    snapshot.students.forEach((student, idx) => {
      const card = seatsGridEl.querySelector(`[data-student-id="${student.id}"]`);
      if (!card) return;

      const displayState = student.feigningGood ? 'attentive' : student.state;
      const isCatchable =
        snapshot.isLookingBack &&
        !student.feigningGood &&
        !student.escapedThisLookback &&
        student.catchWindowActive &&
        student.stateIndex > 0;
      const hasBackClue =
        !snapshot.isLookingBack && student.behavedRemainingMs <= 0 && student.stateIndex >= 1;
      const isHidingSoon =
        isCatchable &&
        student.catchWindowTotalMs > 0 &&
        student.catchWindowRemainingMs / student.catchWindowTotalMs < 0.45;
      const isBlindWarnable =
        !snapshot.isLookingBack &&
        snapshot.lookbacksLeft === 0 &&
        snapshot.blindWarnCooldownMs <= 0 &&
        student.stateIndex >= 2;

      card.classList.toggle('is-looking-back', snapshot.isLookingBack);
      card.classList.toggle('is-catchable', isCatchable);
      card.classList.toggle('has-back-clue', hasBackClue);
      card.classList.toggle('is-hiding', isHidingSoon);
      card.classList.toggle('is-escaped', Boolean(student.escapedThisLookback));
      card.classList.toggle('is-phone-urgent', Boolean(student.phoneWindowActive));
      card.classList.toggle('is-behaved', student.behavedRemainingMs > 0);
      card.classList.toggle('is-blind-warnable', isBlindWarnable);
      card.dataset.state = displayState;
      card.dataset.catchable = isCatchable ? 'true' : 'false';
      card.dataset.clueActive = hasBackClue ? 'true' : 'false';
      card.dataset.escaped = student.escapedThisLookback ? 'true' : 'false';
      if (student.id === primaryCatchableId) {
        card.setAttribute('data-tutorial-target', 'class-catchable-seat');
      } else {
        card.removeAttribute('data-tutorial-target');
      }

      // Badges
      const badges = [];
      if (student.isRepeatOffender) {
        badges.push(`<span class="mini-badge badge-repeat">惯犯×${student.catchCount}</span>`);
      } else if (student.catchCount > 0) {
        badges.push(`<span class="mini-badge badge-caught">已抓${student.catchCount}</span>`);
      }
      if (student.caughtAtGate) {
        badges.push(`<span class="mini-badge badge-gate">晨检抓</span>`);
      }
      const badgeEl = card.querySelector('[data-role="badges"]');
      const badgeHtml = badges.join('');
      if (badgeEl.innerHTML !== badgeHtml) {
        badgeEl.innerHTML = badgeHtml;
      }

      // Update SVG only when visual key changes (svgArt.js untouched!)
      const visKey = `${snapshot.isLookingBack}_${student.state}_${student.feigningGood}`;
      if (lastSeatVisualKey[idx] !== visKey) {
        lastSeatVisualKey[idx] = visKey;
        card.querySelector('[data-role="art"]').innerHTML = renderSeatStudentSvg(
          student,
          snapshot.isLookingBack
        );
      }

      // State label
      const stateEl = card.querySelector('[data-role="state"]');
      if (student.behavedRemainingMs > 0) {
        stateEl.textContent = `老实中 ${Math.ceil(student.behavedRemainingMs / 1000)}s`;
      } else if (!snapshot.isLookingBack) {
        if (student.state === 'phone') {
          stateEl.textContent =
            snapshot.lookbacksLeft === 0 ? '桌下蓝光！点我盲警' : '桌下蓝光闪烁…';
        } else if (student.state === 'novel') {
          stateEl.textContent =
            snapshot.lookbacksLeft === 0 ? '翻书声！点我盲警' : '桌下翻书窸窣…';
        } else if (student.state === 'sleeping') {
          stateEl.textContent =
            snapshot.lookbacksLeft === 0 ? '鼾声！点我盲警' : '头歪下去了…';
        } else if (student.state === 'distracted') {
          stateEl.textContent = '左右张望…';
        } else {
          stateEl.textContent = '背影正常';
        }
      } else if (student.phoneHidden) {
        stateEl.textContent = '手机藏抽屉了!';
      } else if (student.escapedThisLookback) {
        stateEl.textContent =
          student.escapeReason === 'hid_in_desk' ? '藏进抽屉!抓不到' : '装认真了!抓不到';
      } else if (student.feigningGood) {
        stateEl.textContent = '装作认真';
      } else {
        stateEl.textContent = CLASS_STATE_LABELS[displayState] || displayState;
      }

      // Timed Catch Window Countdown Bar (Difficulty #2: ALL cheating states!)
      const barEl = card.querySelector('[data-role="phone-bar"]');
      const fillEl = card.querySelector('[data-role="phone-fill"]');
      const labelBarEl = card.querySelector('[data-role="phone-label"]');
      if (student.catchWindowActive && student.catchWindowTotalMs > 0) {
        barEl.hidden = false;
        const wPct = Math.max(
          0,
          Math.min(100, (student.catchWindowRemainingMs / student.catchWindowTotalMs) * 100)
        );
        fillEl.style.width = `${wPct.toFixed(1)}%`;
        barEl.classList.toggle('is-phone-bar', Boolean(student.phoneWindowActive));
        barEl.classList.toggle('is-closing-fast', wPct < 40);
        const remSec = (student.catchWindowRemainingMs / 1000).toFixed(1);
        const totalSec = (student.catchWindowTotalMs / 1000).toFixed(1);
        if (student.phoneWindowActive) {
          labelBarEl.textContent = `${totalSec}s 抓手机! (${remSec}s)`;
        } else if (student.state === 'novel') {
          labelBarEl.textContent = `快点! 要藏桌兜 ${remSec}s`;
        } else {
          labelBarEl.textContent = `快点! 要装乖 ${remSec}s`;
        }
      } else {
        barEl.hidden = true;
      }
    });
  }

  return { render, showFeedback };
}
