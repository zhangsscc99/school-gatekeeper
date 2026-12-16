/**
 * Non-blocking Tutorial Overlay (SPEC §4):
 * - At most 1 bubble at a time, <= 1 sentence, 1 highlight ring
 * - NO backdrop, NO pause, NO input freeze
 * - Container & bubble body are pointer-events: none; only small action buttons accept clicks
 * - Never alters target touch-target geometry (uses fixed overlay spotlight)
 * - Yields when player interacts, returns after 2.2s
 * - Completion beat: subtitle + chime, 3.8s, skippable, non-blocking
 */
export function createTutorialOverlay(rootEl, { onNext, onSkipAll, onDismiss, onSkipBeat }) {
  rootEl.innerHTML = `
    <div class="tutorial-highlight" data-testid="tutorial-highlight" hidden></div>
    <div class="tutorial-bubble" data-testid="tutorial-bubble" data-state="hidden" hidden>
      <div class="tutorial-bubble-head">
        <span class="tutorial-tag">值日提示</span>
        <button type="button" class="tutorial-btn tutorial-close" data-testid="tutorial-close" aria-label="关闭提示">×</button>
      </div>
      <p class="tutorial-text" data-testid="tutorial-text"></p>
      <div class="tutorial-actions">
        <button type="button" class="tutorial-btn tutorial-next" data-testid="tutorial-next">下一步</button>
        <button type="button" class="tutorial-btn tutorial-skip" data-testid="tutorial-skip-all">跳过全部</button>
      </div>
    </div>
    <div class="tutorial-beat" data-testid="tutorial-beat" hidden>
      <div class="tutorial-beat-inner">
        <span class="tutorial-beat-icon" aria-hidden="true">♪</span>
        <span class="tutorial-beat-text" data-testid="tutorial-beat-text"></span>
        <button type="button" class="tutorial-btn tutorial-beat-skip" data-testid="tutorial-beat-skip">跳过</button>
      </div>
      <div class="tutorial-beat-bar"><div class="tutorial-beat-fill" data-testid="tutorial-beat-fill"></div></div>
    </div>
  `;

  const highlightEl = rootEl.querySelector('[data-testid="tutorial-highlight"]');
  const bubbleEl = rootEl.querySelector('[data-testid="tutorial-bubble"]');
  const textEl = rootEl.querySelector('[data-testid="tutorial-text"]');
  const nextBtn = rootEl.querySelector('[data-testid="tutorial-next"]');
  const skipBtn = rootEl.querySelector('[data-testid="tutorial-skip-all"]');
  const closeBtn = rootEl.querySelector('[data-testid="tutorial-close"]');

  const beatEl = rootEl.querySelector('[data-testid="tutorial-beat"]');
  const beatTextEl = rootEl.querySelector('[data-testid="tutorial-beat-text"]');
  const beatFillEl = rootEl.querySelector('[data-testid="tutorial-beat-fill"]');
  const beatSkipBtn = rootEl.querySelector('[data-testid="tutorial-beat-skip"]');

  nextBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onNext();
  });
  skipBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onSkipAll();
  });
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onDismiss();
  });
  beatSkipBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onSkipBeat();
  });

  let lastStepId = null;

  function positionHighlightAndBubble(targetKey, yielding) {
    const target = targetKey
      ? document.querySelector(`[data-tutorial-target="${targetKey}"]`)
      : null;

    if (!target || yielding) {
      highlightEl.hidden = true;
    } else {
      const rect = target.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        highlightEl.hidden = false;
        highlightEl.style.left = `${Math.round(rect.left - 4)}px`;
        highlightEl.style.top = `${Math.round(rect.top - 4)}px`;
        highlightEl.style.width = `${Math.round(rect.width + 8)}px`;
        highlightEl.style.height = `${Math.round(rect.height + 8)}px`;
      } else {
        highlightEl.hidden = true;
      }
    }

    // Position bubble cleanly opposite the highlighted element so it never covers controls
    if (yielding) {
      bubbleEl.style.top = '54px';
      bubbleEl.style.bottom = 'auto';
      return;
    }

    if (target) {
      const rect = target.getBoundingClientRect();
      const vh = window.innerHeight || 844;
      // If target is in bottom half, float bubble in upper safe area; else float lower-mid
      if (rect.top > vh * 0.48) {
        bubbleEl.style.top = '112px';
        bubbleEl.style.bottom = 'auto';
      } else {
        bubbleEl.style.top = 'auto';
        bubbleEl.style.bottom = '136px';
      }
    } else {
      bubbleEl.style.top = '112px';
      bubbleEl.style.bottom = 'auto';
    }
  }

  function render(snapshot) {
    const step = snapshot.activeStep;
    if (step) {
      bubbleEl.hidden = false;
      bubbleEl.dataset.stepId = step.id;
      bubbleEl.dataset.state = snapshot.yielding ? 'yielding' : 'active';
      bubbleEl.classList.toggle('is-yielding', snapshot.yielding);
      if (lastStepId !== step.id) {
        textEl.textContent = step.text;
        lastStepId = step.id;
      }
      positionHighlightAndBubble(step.target, snapshot.yielding);
    } else {
      bubbleEl.hidden = true;
      bubbleEl.dataset.state = 'hidden';
      delete bubbleEl.dataset.stepId;
      highlightEl.hidden = true;
      lastStepId = null;
    }

    const beat = snapshot.activeBeat;
    if (beat) {
      beatEl.hidden = false;
      beatEl.dataset.stepId = beat.stepId;
      beatTextEl.textContent = beat.text;
      const pct = Math.max(0, Math.min(100, (beat.remainingMs / beat.totalMs) * 100));
      beatFillEl.style.width = `${pct.toFixed(1)}%`;
    } else {
      beatEl.hidden = true;
      delete beatEl.dataset.stepId;
    }
  }

  return { render };
}
