import { CLASS_STATE_LABELS, DISCIPLINE_ACTIONS } from '../core/constants.js';
import { renderSeatStudentSvg, renderClassSceneSvg } from './svgArt.js';

export function createClassroomView(container, { onLookBack, onCatchStudent }) {
  container.innerHTML = `
    <div class="class-screen" data-testid="classroom-screen">
      <!-- Blackboard & Teaching Progress -->
      <div class="classroom-board" data-tutorial-target="class-progress">
        <div class="board-top">
          <span class="board-label" data-testid="class-label">语文课 · 板书进度</span>
          <span class="board-timer" data-testid="class-timer">60s</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" data-testid="class-progress-fill" style="width: 0%"></div>
        </div>
        <div class="board-meta">
          <span data-testid="class-progress-text">0%</span>
          <span data-testid="class-status-pill" class="class-status-pill">正在写板书…</span>
          <span data-testid="class-score">0/30 分</span>
        </div>
      </div>

      <!-- Discipline mode selector (quick 1-tap style during lookback) -->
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
      </div>

      <div class="art-room-layer" aria-hidden="true">${renderClassSceneSvg()}</div>
      <!-- 6 Student Desks (3×2 mobile-friendly grid) -->
      <div class="seats-grid" data-tutorial-target="class-seats" data-testid="class-seats"></div>

      <div class="feedback-toast class-feedback" data-testid="class-feedback" hidden></div>

      <!-- Bottom Look-Back Control -->
      <div class="class-controls">
        <button
          type="button"
          class="action-btn btn-lookback"
          data-tutorial-target="class-lookback"
          data-testid="btn-lookback"
        >
          <span class="btn-main" data-testid="lookback-main-text">回头巡查</span>
          <span class="btn-sub" data-testid="lookback-sub-text">剩余 4/4 次 · 耗时 2 秒</span>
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

  discBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedAction = btn.dataset.action;
      discBtns.forEach((b) => b.classList.toggle('is-selected', b === btn));
    });
  });

  lookbackBtn.addEventListener('click', () => onLookBack());

  function showFeedback(text, tone = 'neutral') {
    feedbackEl.textContent = text;
    feedbackEl.className = `feedback-toast class-feedback tone-${tone}`;
    feedbackEl.hidden = false;
    if (feedbackTimer) clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => {
      feedbackEl.hidden = true;
    }, 1250);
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
        <div class="phone-window-bar" data-role="phone-bar" hidden>
          <div class="phone-window-fill" data-role="phone-fill"></div>
          <span class="phone-window-label">0.5s 抓包!</span>
        </div>
      </button>
    `
      )
      .join('');

    seatsGridEl.querySelectorAll('.seat-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        onCatchStudent(btn.dataset.studentId, selectedAction);
      });
    });
  }

  function render(snapshot) {
    ensureSeatDom(snapshot.students);

    labelEl.textContent = snapshot.label;
    timerEl.textContent = `${Math.ceil(snapshot.remainingMs / 1000)}s`;
    const pct = Math.min(100, Math.max(0, snapshot.progress));
    progressFillEl.style.width = `${pct.toFixed(1)}%`;
    progressTextEl.textContent = `${Math.floor(pct)}%`;
    scoreEl.textContent = `${snapshot.score}/${snapshot.maxScore} 分`;

    if (snapshot.isLookingBack) {
      statusPillEl.textContent = `回头巡查中 (${(snapshot.lookbackRemainingMs / 1000).toFixed(1)}s) · 板书暂停`;
      statusPillEl.classList.add('is-paused');
      lookbackBtn.disabled = true;
      lookbackBtn.classList.add('is-active-lookback');
      lookbackMainEl.textContent = `巡查中 ${(snapshot.lookbackRemainingMs / 1000).toFixed(1)}s`;
      lookbackSubEl.textContent = '点击违规同学抓现行！';
    } else {
      statusPillEl.textContent = '背对写板书 · 进度推进中';
      statusPillEl.classList.remove('is-paused');
      lookbackBtn.disabled = snapshot.finished || snapshot.lookbacksLeft <= 0;
      lookbackBtn.classList.remove('is-active-lookback');
      lookbackMainEl.textContent = '回头巡查';
      lookbackSubEl.textContent = `剩余 ${snapshot.lookbacksLeft}/${snapshot.maxLookbacks} 次 · 耗时 2 秒`;
    }

    snapshot.students.forEach((student, idx) => {
      const card = seatsGridEl.querySelector(`[data-student-id="${student.id}"]`);
      if (!card) return;

      const displayState = student.feigningGood ? 'attentive' : student.state;
      const isCatchable =
        snapshot.isLookingBack &&
        !student.feigningGood &&
        student.stateIndex > 0 &&
        (student.stateIndex < 4 || student.phoneWindowActive);

      card.classList.toggle('is-looking-back', snapshot.isLookingBack);
      card.classList.toggle('is-catchable', isCatchable);
      card.classList.toggle('is-phone-urgent', Boolean(student.phoneWindowActive));
      card.classList.toggle('is-behaved', student.behavedRemainingMs > 0);
      card.dataset.state = displayState;

      // Update badges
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

      // Update SVG only when visual key changes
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
        stateEl.textContent =
          student.state === 'phone'
            ? '桌下微光…'
            : student.stateIndex >= 2
            ? '似乎有动静…'
            : '背影正常';
      } else if (student.feigningGood) {
        stateEl.textContent = '装作认真';
      } else if (student.phoneHidden) {
        stateEl.textContent = '收进抽屉了!';
      } else {
        stateEl.textContent = CLASS_STATE_LABELS[displayState] || displayState;
      }

      // 0.5s phone window bar
      const phoneBar = card.querySelector('[data-role="phone-bar"]');
      const phoneFill = card.querySelector('[data-role="phone-fill"]');
      if (student.phoneWindowActive) {
        phoneBar.hidden = false;
        const wPct = Math.max(0, Math.min(100, (student.phoneWindowRemainingMs / 500) * 100));
        phoneFill.style.width = `${wPct.toFixed(1)}%`;
      } else {
        phoneBar.hidden = true;
      }
    });
  }

  return { render, showFeedback };
}
