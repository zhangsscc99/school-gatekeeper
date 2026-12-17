import { CONTRABAND_INFO, VISIBLE_VIOLATION_LABELS } from '../core/constants.js';
import { renderGateStudentSvg, renderGateSceneSvg } from './svgArt.js';

export function createGateView(container, { onPass, onBlock, onSearch }) {
  container.innerHTML = `
    <div class="gate-screen" data-testid="gate-screen">
      <!-- Blackboard Daily Rule Banner -->
      <div class="blackboard-banner" data-tutorial-target="gate-rule" data-testid="gate-rule">
        <div class="blackboard-title" data-testid="gate-rule-title"></div>
        <div class="blackboard-note" data-testid="gate-rule-note"></div>
      </div>

      <!-- Status strip -->
      <div class="gate-status-row">
        <div class="stat-pill" data-testid="gate-timer">60s</div>
        <div class="stat-pill" data-testid="gate-queue-count">剩余 5 人</div>
        <div class="stat-pill combo-pill" data-tutorial-target="gate-hud-combo" data-testid="gate-combo">连击 0</div>
        <div class="stat-pill score-pill" data-testid="gate-score">10 分</div>
      </div>

      <!-- Campus gate stage -->
      <div class="gate-stage">
        <div class="gate-fence" aria-hidden="true">${renderGateSceneSvg()}</div>
        <div class="gate-student-card" data-testid="gate-student-card">
          <div class="student-header">
            <span class="student-name" data-testid="gate-student-name"></span>
            <span class="student-dwell-wrap">
              <span class="student-dwell-bar" data-testid="gate-dwell-bar"></span>
            </span>
          </div>
          <div class="student-art-wrap" data-testid="gate-student-art"></div>
          <div class="student-clue-strip" data-testid="gate-clue-strip"></div>
        </div>
        <div class="feedback-toast" data-testid="gate-feedback" hidden></div>
      </div>

      <!-- Bottom touch controls (fixed geometry, never shifted by tutorial) -->
      <div class="gate-controls">
        <button
          type="button"
          class="action-btn btn-search"
          data-tutorial-target="gate-search"
          data-testid="btn-search"
        >
          <span class="btn-main">搜包检查</span>
          <span class="btn-sub" data-testid="search-count-label">剩余 4/4</span>
        </button>

        <div class="gate-decision-row" data-tutorial-target="gate-actions">
          <button type="button" class="action-btn btn-block" data-testid="btn-block">
            <span class="btn-main">拦下</span>
            <span class="btn-sub">有违规</span>
          </button>
          <button type="button" class="action-btn btn-pass" data-testid="btn-pass">
            <span class="btn-main">放行</span>
            <span class="btn-sub">无问题</span>
          </button>
        </div>
      </div>
    </div>
  `;

  const ruleTitleEl = container.querySelector('[data-testid="gate-rule-title"]');
  const ruleNoteEl = container.querySelector('[data-testid="gate-rule-note"]');
  const timerEl = container.querySelector('[data-testid="gate-timer"]');
  const queueCountEl = container.querySelector('[data-testid="gate-queue-count"]');
  const comboEl = container.querySelector('[data-testid="gate-combo"]');
  const scoreEl = container.querySelector('[data-testid="gate-score"]');
  const nameEl = container.querySelector('[data-testid="gate-student-name"]');
  const dwellBarEl = container.querySelector('[data-testid="gate-dwell-bar"]');
  const artEl = container.querySelector('[data-testid="gate-student-art"]');
  const clueStripEl = container.querySelector('[data-testid="gate-clue-strip"]');
  const feedbackEl = container.querySelector('[data-testid="gate-feedback"]');
  const searchBtn = container.querySelector('[data-testid="btn-search"]');
  const searchLabelEl = container.querySelector('[data-testid="search-count-label"]');
  const blockBtn = container.querySelector('[data-testid="btn-block"]');
  const passBtn = container.querySelector('[data-testid="btn-pass"]');

  blockBtn.addEventListener('click', () => onBlock());
  passBtn.addEventListener('click', () => onPass());
  searchBtn.addEventListener('click', () => onSearch());

  let lastRenderedStudentKey = null;
  let feedbackTimer = null;

  function showFeedback(text, tone = 'neutral') {
    feedbackEl.textContent = text;
    feedbackEl.className = `feedback-toast tone-${tone}`;
    feedbackEl.hidden = false;
    if (feedbackTimer) clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => {
      feedbackEl.hidden = true;
    }, 1150);
  }

  function render(snapshot) {
    ruleTitleEl.textContent = snapshot.rule.blackboardTitle;
    ruleNoteEl.textContent = snapshot.rule.blackboardNote;

    timerEl.textContent = `${Math.ceil(snapshot.remainingMs / 1000)}s`;
    queueCountEl.textContent = `队列 ${snapshot.remainingCount}/${snapshot.queue.length}`;
    comboEl.textContent =
      snapshot.combo > 0
        ? `连击 ${snapshot.combo} (×${snapshot.comboMultiplier})`
        : '连击 0';
    comboEl.classList.toggle('combo-hot', snapshot.combo >= 2);
    scoreEl.textContent = `${Math.round(snapshot.score)}/${snapshot.maxScore} 分`;

    const student = snapshot.currentStudent;

    // Search button state
    if (!snapshot.allowSearch) {
      searchBtn.disabled = true;
      searchBtn.classList.add('is-locked');
      searchLabelEl.textContent = 'D2 解锁';
    } else {
      searchBtn.classList.remove('is-locked');
      searchBtn.disabled =
        snapshot.finished ||
        !student ||
        student.searched ||
        snapshot.searchesLeft <= 0;
      searchLabelEl.textContent = `剩余 ${snapshot.searchesLeft}/${snapshot.maxSearches}`;
    }

    blockBtn.disabled = snapshot.finished || !student;
    passBtn.disabled = snapshot.finished || !student;

    if (!student) {
      nameEl.textContent = '本轮队列已检查完毕';
      dwellBarEl.style.width = '0%';
      artEl.innerHTML = `<div class="gate-done-note">铃声即将响起…</div>`;
      clueStripEl.innerHTML = '';
      return;
    }

    const dwellPct = Math.max(
      0,
      Math.min(100, (snapshot.dwellRemainingMs / snapshot.dwellDurationMs) * 100)
    );
    dwellBarEl.style.width = `${dwellPct.toFixed(1)}%`;
    dwellBarEl.classList.toggle('is-urgent', dwellPct < 30);

    const renderKey = `${student.id}_${student.queueIndex}_${student.searched}_${student.contrabandRevealed}`;
    if (renderKey !== lastRenderedStudentKey) {
      lastRenderedStudentKey = renderKey;
      nameEl.textContent = `${student.name}（第 ${student.queueIndex + 1} 位）`;
      artEl.innerHTML = renderGateStudentSvg(student);

      // Build readable observation hints (sensory cues for contraband, e.g., smell/sound, plus visible cue tags only after search)
      const chips = [];
      if (student.contrabandRevealed && student.contraband) {
        const info = CONTRABAND_INFO[student.contraband];
        chips.push(`<span class="clue-chip chip-danger">已搜出：${info.label}</span>`);
      } else if (student.searched) {
        chips.push(`<span class="clue-chip chip-clean">书包清白</span>`);
      } else if (student.contraband && !student.disguised) {
        const info = CONTRABAND_INFO[student.contraband];
        chips.push(`<span class="clue-chip chip-clue">线索：${info.clueText}</span>`);
      } else if (student.disguised && student.contraband) {
        chips.push(`<span class="clue-chip chip-subtle">神色略显紧张…</span>`);
      } else {
        chips.push(`<span class="clue-chip chip-neutral">仔细观察仪表与书包</span>`);
      }

      // Show a subtle exempt reminder badge if student has an exempt trait today (helps teach "昨日不查")
      const exemptTraits = (student.visibleTraits || []).filter((t) =>
        (snapshot.rule.exemptVisible || []).includes(t)
      );
      if (exemptTraits.length > 0 && !student.searched) {
        const traitName = VISIBLE_VIOLATION_LABELS[exemptTraits[0]] || exemptTraits[0];
        chips.push(`<span class="clue-chip chip-exempt">观察到：${traitName}（看今日校规）</span>`);
      }

      clueStripEl.innerHTML = chips.join('');
    }
  }

  return { render, showFeedback };
}
