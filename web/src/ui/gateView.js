import {
  CONTRABAND_INFO,
  GATE_SCORE_CORRECT,
  GATE_SCORE_MISSED_VIOLATION,
  GATE_SCORE_SEARCH_HIT,
  GATE_SCORE_SEARCH_MISS,
  GATE_SCORE_WRONG_BLOCK,
  VISIBLE_VIOLATION_LABELS,
} from '../core/constants.js';
import { renderGateStudentSvg, renderGateSceneSvg } from './svgArt.js';

const RING_RADIUS = 17;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const CALLOUT_POSITIONS = Object.freeze({
  no_scarf: 'callout-neck',
  long_hair: 'callout-hair',
  missing_button: 'callout-chest',
  late: 'callout-late',
  long_nails: 'callout-hand',
});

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
        <div class="stat-pill" data-testid="gate-timer">45s</div>
        <div class="stat-pill" data-testid="gate-queue-count">队列 6/6</div>
        <div class="stat-pill combo-pill" data-tutorial-target="gate-hud-combo" data-testid="gate-combo">连击 0</div>
        <div class="stat-pill score-pill" data-testid="gate-score">40/100 (过关60)</div>
      </div>

      <!-- Campus gate stage -->
      <div class="gate-stage">
        <div class="gate-fence" aria-hidden="true">${renderGateSceneSvg()}</div>
        <div class="gate-student-card" data-testid="gate-student-card">
          <div class="student-header">
            <div class="student-name-group">
              <span class="student-name" data-testid="gate-student-name"></span>
              <span class="student-verdict-hint" data-testid="gate-verdict-hint"></span>
            </div>
            <!-- Circular countdown ring (color-coded by urgency) -->
            <div class="dwell-ring-wrap" data-testid="gate-dwell-ring">
              <svg class="dwell-ring-svg" viewBox="0 0 42 42" aria-hidden="true">
                <circle class="dwell-ring-bg" cx="21" cy="21" r="${RING_RADIUS}" />
                <circle
                  class="dwell-ring-fg"
                  data-testid="gate-dwell-ring-fg"
                  cx="21"
                  cy="21"
                  r="${RING_RADIUS}"
                  stroke-dasharray="${RING_CIRCUMFERENCE.toFixed(1)}"
                  stroke-dashoffset="0"
                />
              </svg>
              <span class="dwell-ring-text" data-testid="gate-dwell-seconds">5.0s</span>
            </div>
          </div>

          <!-- Per-student Daily Rule Checklist (已查 / 未查 / 异常) -->
          <div class="gate-checklist" data-testid="gate-checklist"></div>

          <!-- Student Portrait + Non-intrusive Violation & Clue Callout Overlay -->
          <div class="student-art-wrap gate-art-compact">
            <div class="student-art-inner" data-testid="gate-student-art"></div>
            <div class="student-callout-layer" data-testid="gate-callouts"></div>
          </div>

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
          <span class="btn-main" data-testid="search-main-label">搜包检查</span>
          <span class="btn-sub" data-testid="search-count-label">剩 4/4 · 搜中+${GATE_SCORE_SEARCH_HIT} / 搜空${GATE_SCORE_SEARCH_MISS}</span>
        </button>

        <div class="gate-decision-row" data-tutorial-target="gate-actions">
          <button type="button" class="action-btn btn-block" data-testid="btn-block">
            <span class="btn-main">拦下 = 违规</span>
            <span class="btn-sub">对+${GATE_SCORE_CORRECT} · 错拦${GATE_SCORE_WRONG_BLOCK}</span>
          </button>
          <button type="button" class="action-btn btn-pass" data-testid="btn-pass">
            <span class="btn-main">放行 = 无问题</span>
            <span class="btn-sub">对+${GATE_SCORE_CORRECT} · 漏放${GATE_SCORE_MISSED_VIOLATION}</span>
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
  const verdictHintEl = container.querySelector('[data-testid="gate-verdict-hint"]');
  const dwellRingWrapEl = container.querySelector('[data-testid="gate-dwell-ring"]');
  const dwellRingFgEl = container.querySelector('[data-testid="gate-dwell-ring-fg"]');
  const dwellSecEl = container.querySelector('[data-testid="gate-dwell-seconds"]');
  const checklistEl = container.querySelector('[data-testid="gate-checklist"]');
  const artEl = container.querySelector('[data-testid="gate-student-art"]');
  const calloutsEl = container.querySelector('[data-testid="gate-callouts"]');
  const clueStripEl = container.querySelector('[data-testid="gate-clue-strip"]');
  const feedbackEl = container.querySelector('[data-testid="gate-feedback"]');
  const searchBtn = container.querySelector('[data-testid="btn-search"]');
  const searchMainEl = container.querySelector('[data-testid="search-main-label"]');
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
    }, 1200);
  }

  function renderChecklist(items) {
    return items
      .map((item) => {
        const icon =
          item.status === 'violation'
            ? '✕'
            : item.status === 'ok'
            ? '✓'
            : item.status === 'suspicious'
            ? '!'
            : item.status === 'exempt'
            ? '—'
            : '○';
        return `
          <div class="check-pill status-${item.status}" data-check-key="${item.key}" data-status="${item.status}">
            <span class="check-icon">${icon}</span>
            <span class="check-label">${item.label}</span>
            <span class="check-val">${item.statusText}</span>
          </div>
        `;
      })
      .join('');
  }

  function renderCallouts(student, snapshot) {
    const pins = [];
    const activeSet = new Set(snapshot.rule.activeVisible || []);
    const exemptSet = new Set(snapshot.rule.exemptVisible || []);
    const traits = student.visibleTraits || [];

    for (const trait of traits) {
      const label = VISIBLE_VIOLATION_LABELS[trait] || trait;
      const posClass = CALLOUT_POSITIONS[trait] || 'callout-chest';
      if (activeSet.has(trait) && !exemptSet.has(trait)) {
        pins.push(
          `<span class="violation-callout is-danger ${posClass}" data-callout="${trait}">⚠ ${label}</span>`
        );
      } else if (exemptSet.has(trait)) {
        pins.push(
          `<span class="violation-callout is-exempt ${posClass}" data-callout="${trait}">免查·${label}</span>`
        );
      }
    }

    if (student.contrabandRevealed && student.contraband) {
      const info = CONTRABAND_INFO[student.contraband];
      pins.push(
        `<span class="violation-callout is-danger callout-bag" data-callout="contraband_found">🚨 搜出${info.icon}${info.label}</span>`
      );
    } else if (
      snapshot.allowSearch &&
      student.contraband &&
      !student.disguised &&
      !student.searched
    ) {
      const info = CONTRABAND_INFO[student.contraband];
      pins.push(
        `<span class="violation-callout is-clue callout-bag" data-callout="contraband_clue">${info.icon} ${info.shortClue}</span>`
      );
    } else if (
      snapshot.allowSearch &&
      student.contraband &&
      student.disguised &&
      !student.searched
    ) {
      pins.push(
        `<span class="violation-callout is-subtle callout-bag" data-callout="contraband_disguised">❓ 神色紧张</span>`
      );
    }

    return pins.join('');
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
    scoreEl.textContent = `${Math.round(snapshot.score)}分/过关${snapshot.passLine}`;
    scoreEl.classList.toggle('score-passing', snapshot.score >= snapshot.passLine);

    const student = snapshot.currentStudent;

    // Search button state with explicit remaining count + hit/miss stakes
    if (!snapshot.allowSearch) {
      searchBtn.disabled = true;
      searchBtn.classList.add('is-locked');
      searchMainEl.textContent = '搜包检查（未解锁）';
      searchLabelEl.textContent = '第 5 关解锁 · 发现线索再搜';
    } else {
      searchBtn.classList.remove('is-locked');
      searchBtn.disabled =
        snapshot.finished ||
        !student ||
        student.searched ||
        snapshot.searchesLeft <= 0;
      searchMainEl.textContent = `搜包检查（剩 ${snapshot.searchesLeft}/${snapshot.maxSearches} 次）`;
      searchLabelEl.textContent = `搜中 +${GATE_SCORE_SEARCH_HIT} 分 · 搜空扣 ${Math.abs(GATE_SCORE_SEARCH_MISS)} 分`;
    }

    blockBtn.disabled = snapshot.finished || !student;
    passBtn.disabled = snapshot.finished || !student;

    if (!student) {
      nameEl.textContent = '本轮队列已检查完毕';
      verdictHintEl.textContent = '';
      dwellSecEl.textContent = '0.0s';
      dwellRingFgEl.style.strokeDashoffset = String(RING_CIRCUMFERENCE);
      checklistEl.innerHTML = '';
      artEl.innerHTML = `<div class="gate-done-note">铃声即将响起…</div>`;
      calloutsEl.innerHTML = '';
      clueStripEl.innerHTML = '';
      return;
    }

    // Update circular dwell countdown ring
    const ratio = Math.max(
      0,
      Math.min(1, snapshot.dwellRemainingMs / snapshot.dwellDurationMs)
    );
    const offset = RING_CIRCUMFERENCE * (1 - ratio);
    dwellRingFgEl.style.strokeDashoffset = offset.toFixed(2);
    dwellSecEl.textContent = `${(snapshot.dwellRemainingMs / 1000).toFixed(1)}s`;
    dwellRingWrapEl.classList.toggle('is-warn', ratio <= 0.5 && ratio > 0.3);
    dwellRingWrapEl.classList.toggle('is-urgent', ratio <= 0.3);

    const renderKey = `${student.id}_${student.queueIndex}_${student.searched}_${student.contrabandRevealed}`;
    if (renderKey !== lastRenderedStudentKey) {
      lastRenderedStudentKey = renderKey;
      nameEl.textContent = `${student.name}（第 ${student.queueIndex + 1}/${snapshot.queue.length} 位）`;
      artEl.innerHTML = renderGateStudentSvg(student);
      checklistEl.innerHTML = renderChecklist(snapshot.checklist || []);
      calloutsEl.innerHTML = renderCallouts(student, snapshot);

      const hasVisibleRed = (snapshot.checklist || []).some((c) => c.status === 'violation');
      const hasSuspicious = (snapshot.checklist || []).some((c) => c.status === 'suspicious');
      if (hasVisibleRed) {
        verdictHintEl.textContent = '发现异常 → 建议拦下';
        verdictHintEl.className = 'student-verdict-hint hint-danger';
      } else if (hasSuspicious) {
        verdictHintEl.textContent = '有暗藏线索 → 先搜包确认';
        verdictHintEl.className = 'student-verdict-hint hint-warn';
      } else {
        verdictHintEl.textContent = '仪表已核对';
        verdictHintEl.className = 'student-verdict-hint hint-clean';
      }

      const chips = [];
      if (student.contrabandRevealed && student.contraband) {
        const info = CONTRABAND_INFO[student.contraband];
        chips.push(
          `<span class="clue-chip chip-danger">${info.icon} 证据确凿：搜出${info.label}，立即拦下！</span>`
        );
      } else if (student.searched) {
        chips.push(`<span class="clue-chip chip-clean">✓ 书包已查清白</span>`);
      } else if (snapshot.allowSearch && student.contraband && !student.disguised) {
        const info = CONTRABAND_INFO[student.contraband];
        chips.push(
          `<span class="clue-chip chip-clue">${info.icon} 可疑线索：${info.clueText}</span>`
        );
      } else if (snapshot.allowSearch && student.disguised && student.contraband) {
        chips.push(`<span class="clue-chip chip-subtle">❓ 神色紧张，像在刻意遮掩…</span>`);
      } else {
        chips.push(`<span class="clue-chip chip-neutral">核对上方校规清单后做决定</span>`);
      }

      clueStripEl.innerHTML = chips.join('');
    }
  }

  return { render, showFeedback };
}
