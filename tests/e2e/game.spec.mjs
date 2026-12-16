import { expect, test } from '@playwright/test';

async function clearSgkStorage(page) {
  await page.evaluate(() => {
    localStorage.clear();
  });
}

async function playCurrentGatePerfectly(page, { searchFirstContraband = false } = {}) {
  let searchedOnce = false;
  for (let guard = 0; guard < 20; guard++) {
    const state = await page.evaluate(() => window.__SGK__.getState());
    if (state.screen !== 'gate') break;

    const evalRes = await page.evaluate(() => window.__SGK__.evaluateCurrentGateStudent());
    if (!evalRes) break;

    if (searchFirstContraband && !searchedOnce && evalRes.hasContraband) {
      const searchBtn = page.getByTestId('btn-search');
      if (await searchBtn.isEnabled()) {
        await searchBtn.tap();
        searchedOnce = true;
      }
    }

    if (evalRes.shouldBlock) {
      await page.getByTestId('btn-block').tap();
    } else {
      await page.getByTestId('btn-pass').tap();
    }
  }
}

async function playCurrentClassroomToCompletion(page, { catchPhoneDemo = false } = {}) {
  if (catchPhoneDemo) {
    // Put stu_1 into phone state, tap lookback, then catch within 0.5s window!
    await page.evaluate(() => window.__SGK__.setClassStudentState('stu_1', 4));
    await page.getByTestId('btn-lookback').tap();
    const phoneBar = page.getByTestId('seat-stu_1').locator('[data-role="phone-bar"]');
    await expect(phoneBar).toBeVisible();
    await page.getByTestId('seat-stu_1').tap();
    // Finish the 2s lookback cleanly
    await page.evaluate(() => window.__SGK__.advanceTime(2100));
  }

  // Play the lesson actively: write blackboard, look back when multiple students misbehave, catch them!
  for (let i = 0; i < 30; i++) {
    const state = await page.evaluate(() => window.__SGK__.getState());
    if (state.screen !== 'classroom') break;

    const misbehaving = (state.engine?.students || []).filter((s) => s.stateIndex >= 2);
    if (
      misbehaving.length >= 2 &&
      state.engine.lookbacksLeft > 0 &&
      !state.engine.isLookingBack
    ) {
      await page.getByTestId('btn-lookback').tap();
      const afterLb = await page.evaluate(() => window.__SGK__.getState());
      const catchable = (afterLb.engine?.students || []).filter(
        (s) => s.stateIndex > 0 && !s.feigningGood
      );
      for (const stu of catchable) {
        await page.getByTestId(`seat-${stu.id}`).tap();
      }
      await page.evaluate(() => window.__SGK__.advanceTime(2100));
    } else {
      await page.evaluate(() => window.__SGK__.advanceTime(3000));
    }
  }
}

test.describe('《值日老师》原型 v1 E2E (390×844 竖屏触控)', () => {
  test('1. 静态服务零外网请求、零 console error、390×844 无溢出', async ({ page }) => {
    const externalRequests = [];
    const consoleErrors = [];
    const pageErrors = [];

    page.on('request', (req) => {
      const url = req.url();
      if (!url.startsWith('http://127.0.0.1') && !url.startsWith('data:')) {
        externalRequests.push(url);
      }
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      pageErrors.push(String(err));
    });

    await page.goto('/index.html');
    await expect(page.getByTestId('home-screen')).toBeVisible();

    const metrics = await page.evaluate(() => ({
      w: window.innerWidth,
      h: window.innerHeight,
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    }));
    expect(metrics.w).toBe(390);
    expect(metrics.h).toBe(844);
    expect(metrics.overflowX).toBe(false);

    // Mute toggle works and stores under sgk.*
    const muteBtn = page.getByTestId('btn-mute');
    await muteBtn.tap();
    await expect(muteBtn).toHaveText('静音');
    const mutedVal = await page.evaluate(() => localStorage.getItem('sgk.audio.muted'));
    expect(mutedVal).toBe('1');

    expect(externalRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('2. 教学完整流程：首局 3-5 气泡逐步推进、气泡期点击命中+让位回场、beat 可跳过、热区不变、reload 后 0 气泡', async ({
    page,
  }) => {
    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/index.html');
    await clearSgkStorage(page);
    await page.reload();

    // Start Day 1
    await page.getByTestId('btn-start-game').tap();
    await expect(page.getByTestId('gate-screen')).toBeVisible();

    const bubble = page.getByTestId('tutorial-bubble');
    await expect(bubble).toBeVisible();
    await expect(bubble).toHaveAttribute('data-step-id', 'gate_scarf');
    await expect(bubble).toHaveAttribute('data-state', 'active');

    // Verify tutorial layer does not eat pointer events
    const layerPointerEvents = await page
      .getByTestId('tutorial-layer')
      .evaluate((el) => getComputedStyle(el).pointerEvents);
    expect(layerPointerEvents).toBe('none');

    // Record button geometry while tutorial is active
    const blockBoxWithTutorial = await page.getByTestId('btn-block').boundingBox();
    expect(blockBoxWithTutorial).not.toBeNull();

    // Tap gameplay button WHILE bubble is displayed -> hit registers immediately & bubble yields!
    const evalFirst = await page.evaluate(() => window.__SGK__.evaluateCurrentGateStudent());
    await page.getByTestId(evalFirst.shouldBlock ? 'btn-block' : 'btn-pass').tap();

    const afterTapState = await page.evaluate(() => window.__SGK__.getState());
    expect(afterTapState.engine.currentIndex).toBe(1);
    expect(afterTapState.engine.correctCount).toBe(1);
    await expect(bubble).toHaveAttribute('data-state', 'yielding');

    // After 2.3s bubble returns ("让位与回场")
    await page.evaluate(() => window.__SGK__.advanceTime(2300));
    await expect(bubble).toHaveAttribute('data-state', 'active');

    // Second gameplay tap completes teaching point -> triggers teaching beat!
    const evalSecond = await page.evaluate(() => window.__SGK__.evaluateCurrentGateStudent());
    await page.getByTestId(evalSecond.shouldBlock ? 'btn-block' : 'btn-pass').tap();

    const beat = page.getByTestId('tutorial-beat');
    await expect(beat).toBeVisible();
    // Skip beat immediately
    await page.getByTestId('tutorial-beat-skip').tap();
    await expect(beat).toBeHidden();

    // Verify button geometry is 100% unchanged after tutorial disappears
    const blockBoxWithoutTutorial = await page.getByTestId('btn-block').boundingBox();
    expect(blockBoxWithoutTutorial).toEqual(blockBoxWithTutorial);

    // Finish D1 Morning Gate -> enter D1 Class 1 (first classroom: 3 bubbles)
    await playCurrentGatePerfectly(page);
    await expect(page.getByTestId('phase-transition')).toBeVisible();
    await page.getByTestId('btn-continue-phase').tap();
    await expect(page.getByTestId('classroom-screen')).toBeVisible();

    // Bubble #2: class_lookback
    await expect(bubble).toBeVisible();
    await expect(bubble).toHaveAttribute('data-step-id', 'class_lookback');
    await page.getByTestId('tutorial-next').tap();

    // Bubble #3: class_progress
    await expect(bubble).toBeVisible();
    await expect(bubble).toHaveAttribute('data-step-id', 'class_progress');
    await page.getByTestId('tutorial-next').tap();

    // Bubble #4: class_phone
    await expect(bubble).toBeVisible();
    await expect(bubble).toHaveAttribute('data-step-id', 'class_phone');
    await page.getByTestId('tutorial-next').tap();

    // Completing classroom 3rd step triggers teaching beat -> skippable
    await expect(beat).toBeVisible();
    await page.getByTestId('tutorial-beat-skip').tap();
    await expect(beat).toBeHidden();

    // Complete Class 1 -> enter D1 Afternoon Gate -> Bubble #5: gate_hair
    await playCurrentClassroomToCompletion(page);
    await expect(page.getByTestId('phase-transition')).toBeVisible();
    await page.getByTestId('btn-continue-phase').tap();
    await expect(page.getByTestId('gate-screen')).toBeVisible();

    await expect(bubble).toBeVisible();
    await expect(bubble).toHaveAttribute('data-step-id', 'gate_hair');
    await page.getByTestId('tutorial-next').tap();
    await expect(beat).toBeVisible();

    // Total bubbles shown in Day 1 must be 3-5 (exactly 5)
    const tutStats = await page.evaluate(() => window.__SGK__.getState().tutorial);
    expect(tutStats.bubblesShownCount).toBeGreaterThanOrEqual(3);
    expect(tutStats.bubblesShownCount).toBeLessThanOrEqual(5);
    expect(tutStats.firstRunDone).toBe(true);

    // Reload -> restart Day 1 -> 0 bubbles!
    await page.reload();
    await page.getByTestId('btn-start-game').tap();
    await expect(page.getByTestId('gate-screen')).toBeVisible();
    await expect(page.getByTestId('tutorial-bubble')).toBeHidden();
    const reloadTut = await page.evaluate(() => window.__SGK__.getState().tutorial);
    expect(reloadTut.bubblesShownCount).toBe(0);
    expect(consoleErrors).toEqual([]);
  });

  test('3. 教学「跳过全部」生效且 reload 后 0 气泡（sgk.* 持久化）', async ({ page }) => {
    await page.goto('/index.html');
    await clearSgkStorage(page);
    await page.reload();

    await page.getByTestId('btn-start-game').tap();
    const bubble = page.getByTestId('tutorial-bubble');
    await expect(bubble).toBeVisible();

    await page.getByTestId('tutorial-skip-all').tap();
    await expect(bubble).toBeHidden();

    const skippedFlag = await page.evaluate(() => localStorage.getItem('sgk.tutorial.skipped'));
    expect(skippedFlag).toBe('1');

    // Reload -> Day 1 and Day 2 both show 0 bubbles
    await page.reload();
    await page.getByTestId('start-day-1').tap();
    await expect(page.getByTestId('gate-screen')).toBeVisible();
    await expect(bubble).toBeHidden();

    await page.reload();
    await page.getByTestId('start-day-2').tap();
    await expect(page.getByTestId('gate-screen')).toBeVisible();
    await expect(bubble).toBeHidden();
  });

  test('4. 两玩法 Day 1 + Day 2 完整通关（含搜包、今日校规、0.5s 抓手机）', async ({ page }) => {
    await page.goto('/index.html');
    await clearSgkStorage(page);
    await page.evaluate(() => {
      localStorage.setItem('sgk.tutorial.skipped', '1');
    });
    await page.reload();

    // --- Day 1 ---
    await page.getByTestId('start-day-1').tap();
    await expect(page.getByTestId('gate-screen')).toBeVisible();
    await playCurrentGatePerfectly(page);

    await page.getByTestId('btn-continue-phase').tap();
    await expect(page.getByTestId('classroom-screen')).toBeVisible();
    await playCurrentClassroomToCompletion(page, { catchPhoneDemo: true });

    await page.getByTestId('btn-continue-phase').tap();
    await expect(page.getByTestId('gate-screen')).toBeVisible();
    await playCurrentGatePerfectly(page);

    await page.getByTestId('btn-continue-phase').tap();
    await expect(page.getByTestId('classroom-screen')).toBeVisible();
    await playCurrentClassroomToCompletion(page);

    // Day 1 Settlement -> Passed!
    const settlement = page.getByTestId('settlement-screen');
    await expect(settlement).toBeVisible();
    await expect(settlement).toHaveAttribute('data-passed', 'true');
    const d1Score = Number(await settlement.getAttribute('data-score'));
    expect(d1Score).toBeGreaterThanOrEqual(60);

    // --- Day 2 (Wednesday: hair rule, exempt scarf, bag search unlocked!) ---
    await page.getByTestId('btn-next-day').tap();
    await expect(page.getByTestId('gate-screen')).toBeVisible();
    await expect(page.getByTestId('gate-rule-title')).toContainText('头发过肩');
    await expect(page.getByTestId('search-count-label')).toContainText('4/4');

    await playCurrentGatePerfectly(page, { searchFirstContraband: true });

    // Class 1
    await page.getByTestId('btn-continue-phase').tap();
    await expect(page.getByTestId('classroom-screen')).toBeVisible();
    await playCurrentClassroomToCompletion(page, { catchPhoneDemo: true });

    // Class 2
    await page.getByTestId('btn-continue-phase').tap();
    await expect(page.getByTestId('classroom-screen')).toBeVisible();
    await playCurrentClassroomToCompletion(page);

    // Day 2 Settlement -> Passed!
    await expect(settlement).toBeVisible();
    await expect(settlement).toHaveAttribute('data-passed', 'true');
    const d2Score = Number(await settlement.getAttribute('data-score'));
    expect(d2Score).toBeGreaterThanOrEqual(60);
  });

  test('5. 过关线可复现：60 分过关 (★) vs 59 分不过关 (0★)', async ({ page }) => {
    await page.goto('/index.html');

    // Construct 60 -> Pass (1 star)
    await page.evaluate(() => {
      window.__SGK__.showSettlement({
        dayNumber: 1,
        weekday: '周一',
        totalScore: 60,
        allClassesCompleted: true,
      });
    });

    const settlement = page.getByTestId('settlement-screen');
    await expect(settlement).toBeVisible();
    await expect(settlement).toHaveAttribute('data-passed', 'true');
    await expect(settlement).toHaveAttribute('data-score', '60');
    await expect(settlement).toHaveAttribute('data-stars', '1');
    await expect(page.getByTestId('settlement-result')).toHaveText('过关');
    await expect(page.getByTestId('settlement-stars')).toHaveText('★☆☆');

    // Construct 59 -> Fail (0 stars)
    await page.evaluate(() => {
      window.__SGK__.showSettlement({
        dayNumber: 1,
        weekday: '周一',
        totalScore: 59,
        allClassesCompleted: true,
      });
    });

    await expect(settlement).toHaveAttribute('data-passed', 'false');
    await expect(settlement).toHaveAttribute('data-score', '59');
    await expect(settlement).toHaveAttribute('data-stars', '0');
    await expect(page.getByTestId('settlement-result')).toHaveText('未过关');
    await expect(page.getByTestId('settlement-stars')).toHaveText('☆☆☆');
  });
});
