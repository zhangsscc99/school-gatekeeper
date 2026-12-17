/**
 * Non-blocking Hand-Holding Tutorial Overlay (SPEC §4 & v3):
 * - At most 1 bubble at a time, concise main line + optional step progress & sub-hint
 * - 1 highlight ring (fixed overlay, 0px shift to any touch target)
 * - NO backdrop, NO pause, NO input freeze
 * - Container & bubble body are pointer-events: none; only small action buttons accept clicks
 * - Yields when player interacts, returns after 2.2s
 * - Completion beat: subtitle + chime, 3.8s, skippable, non-blocking
 */
export function createTutorialOverlay(rootEl, { onNext, onSkipAll, onDismiss, onSkipBeat }) {
  rootEl.innerHTML = `
    <div class="tutorial-highlight" data-testid="tutorial-highlight" hidden></div>
    <div class="tutorial-bubble" data-testid="tutorial-bubble" data-state="hidden" hidden>
      <div class="tutorial-bubble-head">
        <span class="tutorial-tag" data-testid="tutorial-tag">值日提示</span>
        <button type="button" class="tutorial-btn tutorial-close" data-testid="tutorial-close" aria-label="关闭提示">×</button>
      </div>
      <p class="tutorial-text" data-testid="tutorial-text"></p>
      <p class="tutorial-hint" data-testid="tutorial-hint" hidden></p>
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
  const tagEl = rootEl.querySelector('[data-testid="tutorial-tag"]');
  const textEl = rootEl.querySelector('[data-testid="tutorial-text"]');
  const hintEl = rootEl.querySelector('[data-testid="tutorial-hint"]');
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

  let lastStepRenderKey = null;

  function resolveTargetElement(step) {
    if (!step) return null;
    if (step.target) {
      const primary = document.querySelector(`[data-tutorial-target="${step.target}"]`);
      if (primary) return primary;
    }
    if (step.fallbackTarget) {
      return document.querySelector(`[data-tutorial-target="${step.fallbackTarget}"]`);
    }
    return null;
  }

  function positionHighlightAndBubble(step, yielding) {
    const target = resolveTargetElement(step);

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

    // Position bubble cleanly opposite the highlighted element so it never blocks controls or seats
    if (yielding) {
      bubbleEl.style.top = '54px';
      bubbleEl.style.bottom = 'auto';
      return;
    }

    // When guiding lookback or seat taps in classroom, dock bubble neatly at top above all 6 seats
    if (
      step?.target === 'class-catchable-seat' ||
      step?.target === 'class-seats' ||
      step?.target === 'class-lookback'
    ) {
      bubbleEl.style.top = '52px';
      bubbleEl.style.bottom = 'auto';
      return;
    }

    if (target) {
      const rect = target.getBoundingClientRect();
      const vh = window.innerHeight || 844;
      if (rect.top > vh * 0.48) {
        bubbleEl.style.top = '112px';
        bubbleEl.style.bottom = 'auto';
      } else {
        bubbleEl.style.top = 'auto';
        bubbleEl.style.bottom = '110px';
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

      const renderKey = `${step.id}|${step.text}|${step.hint || ''}|${step.stepBadge || ''}`;
      if (lastStepRenderKey !== renderKey) {
        tagEl.textContent = step.stepBadge || '值日提示';
        textEl.textContent = step.text;
        if (step.hint) {
          hintEl.textContent = step.hint;
          hintEl.hidden = false;
        } else {
          hintEl.textContent = '';
          hintEl.hidden = true;
        }
        skipBtn.textContent = step.stage === 'first_class' ? '本次跳过' : '跳过全部';
        lastStepRenderKey = renderKey;
      }
      positionHighlightAndBubble(step, snapshot.yielding);
    } else {
      bubbleEl.hidden = true;
      bubbleEl.dataset.state = 'hidden';
      delete bubbleEl.dataset.stepId;
      highlightEl.hidden = true;
      lastStepRenderKey = null;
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
