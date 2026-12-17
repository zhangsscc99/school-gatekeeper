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

test.describe('《值日老师》v2A E2E (390×844 竖屏触控)', () => {
  test('1. 静态零外网请求、零报错、390×844 无溢出、首触解锁 AudioContext=running 且创建 oscillator、双音开关持久化', async ({
    page,
  }) => {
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
    await clearSgkStorage(page);
    await page.reload();
    await expect(page.getByTestId('home-screen')).toBeVisible();
    await expect(page.getByTestId('home-score-guide')).toContainText('60 分过关');

    const metrics = await page.evaluate(() => ({
      w: window.innerWidth,
      h: window.innerHeight,
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    }));
    expect(metrics.w).toBe(390);
    expect(metrics.h).toBe(844);
    expect(metrics.overflowX).toBe(false);

    // Top bar shows clear "音乐 开" and "音效 开"
    const sfxBtn = page.getByTestId('btn-mute');
    const bgmBtn = page.getByTestId('btn-bgm-toggle');
    await expect(sfxBtn).toHaveText('音效 开');
    await expect(bgmBtn).toHaveText('音乐 开');

    // First user click unlocks WebAudio synchronously & creates oscillators
    await page.getByTestId('btn-start-game').tap();
    await expect(page.getByTestId('classroom-screen')).toBeVisible();

    // Wait briefly so AudioContext resumes & BGM schedules notes
    await page.waitForTimeout(220);
    const audioDebug = await page.evaluate(() => ({
      state: window.__sgkAudioDebug?.state,
      unlocked: window.__sgkAudioDebug?.unlocked,
      oscillatorsCreated: window.__sgkAudioDebug?.oscillatorsCreated,
      bgmMode: window.__sgkAudioDebug?.bgmMode,
      bgmNotesScheduled: window.__sgkAudioDebug?.bgmNotesScheduled,
    }));
    expect(audioDebug.state).toBe('running');
    expect(audioDebug.unlocked).toBe(true);
    expect(audioDebug.oscillatorsCreated).toBeGreaterThan(0);
    expect(audioDebug.bgmMode).toBe('classroom');
    expect(audioDebug.bgmNotesScheduled).toBeGreaterThan(0);

    // Toggle SFX & BGM off and verify sgk.* persistence across reload
    await sfxBtn.tap();
    await expect(sfxBtn).toHaveText('音效 关');
    await bgmBtn.tap();
    await expect(bgmBtn).toHaveText('音乐 关');

    const persisted = await page.evaluate(() => ({
      sfx: localStorage.getItem('sgk.audio.muted'),
      bgm: localStorage.getItem('sgk.audio.bgmMuted'),
    }));
    expect(persisted).toEqual({ sfx: '1', bgm: '1' });

    await page.reload();
    await expect(page.getByTestId('btn-mute')).toHaveText('音效 关');
    await expect(page.getByTestId('btn-bgm-toggle')).toHaveText('音乐 关');

    expect(externalRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('2. 课堂排第一 + 首局课堂完整非阻塞教学：逐步推进、气泡期点击命中+让位回场、热区 0px 偏移、beat 可跳过、reload 后 0 气泡', async ({
    page,
  }) => {
    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/index.html');
    await clearSgkStorage(page);
    await page.reload();

    // Level 1 is Classroom!
    await page.getByTestId('btn-start-game').tap();
    await expect(page.getByTestId('classroom-screen')).toBeVisible();

    const bubble = page.getByTestId('tutorial-bubble');
    await expect(bubble).toBeVisible();
    await expect(bubble).toHaveAttribute('data-step-id', 'class_goal_score');
    await expect(bubble).toHaveAttribute('data-state', 'active');
    await expect(page.getByTestId('tutorial-text')).toContainText('60分过关');

    // Verify tutorial layer does not eat pointer events
    const layerPointerEvents = await page
      .getByTestId('tutorial-layer')
      .evaluate((el) => getComputedStyle(el).pointerEvents);
    expect(layerPointerEvents).toBe('none');

    // Record btn-lookback geometry while tutorial is active
    const lookbackBoxWithTutorial = await page.getByTestId('btn-lookback').boundingBox();
    expect(lookbackBoxWithTutorial).not.toBeNull();

    // Tap gameplay button WHILE bubble is displayed -> hit registers immediately & bubble yields!
    await page.getByTestId('btn-lookback').tap();
    const afterTap = await page.evaluate(() => window.__SGK__.getState());
    expect(afterTap.engine.isLookingBack).toBe(true);
    expect(afterTap.engine.lookbacksLeft).toBe(3);
    await expect(bubble).toHaveAttribute('data-state', 'yielding');

    // After 2.3s bubble returns ("让位与回场")
    await page.evaluate(() => window.__SGK__.advanceTime(2300));
    await expect(bubble).toHaveAttribute('data-state', 'active');

    // Advance sequentially through all 6 classroom tutorial steps
    const expectedIds = [
      'class_goal_score',
      'class_lookback_timing',
      'class_progress',
      'class_escalation',
      'class_timed_catch',
      'class_phone_window',
    ];
    for (const stepId of expectedIds) {
      await expect(bubble).toHaveAttribute('data-step-id', stepId);
      await page.getByTestId('tutorial-next').tap();
    }

    // Final classroom step triggers teaching beat -> skippable
    const beat = page.getByTestId('tutorial-beat');
    await expect(beat).toBeVisible();
    await page.getByTestId('tutorial-beat-skip').tap();
    await expect(beat).toBeHidden();
    await expect(bubble).toBeHidden();

    // Wait briefly for any active transform transition to settle, verify 0px hotzone shift
    await page.waitForTimeout(140);
    const lookbackBoxWithoutTutorial = await page.getByTestId('btn-lookback').boundingBox();
    expect(lookbackBoxWithoutTutorial).toEqual(lookbackBoxWithTutorial);

    // Reload -> restart Level 1 -> 0 bubbles!
    await page.reload();
    await page.getByTestId('start-level-1').tap();
    await expect(page.getByTestId('classroom-screen')).toBeVisible();
    await expect(bubble).toBeHidden();
    const reloadTut = await page.evaluate(() => window.__SGK__.getState().tutorial);
    expect(reloadTut.bubblesShownCount).toBe(0);
    expect(consoleErrors).toEqual([]);
  });

  test('3. 教学「跳过全部」生效且 reload 后课堂与校门均 0 气泡（sgk.* 持久化）', async ({
    page,
  }) => {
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

    // Reload -> Level 1 (Classroom) & Level 3 (Gate) & Level 5 (Search Gate) show 0 bubbles
    await page.reload();
    await page.getByTestId('start-level-1').tap();
    await expect(page.getByTestId('classroom-screen')).toBeVisible();
    await expect(bubble).toBeHidden();

    await page.reload();
    await page.getByTestId('start-level-3').tap();
    await expect(page.getByTestId('gate-screen')).toBeVisible();
    await expect(bubble).toBeHidden();

    await page.reload();
    await page.getByTestId('start-level-5').tap();
    await expect(page.getByTestId('gate-screen')).toBeVisible();
    await expect(bubble).toBeHidden();
  });

  test('4. 课堂核心双难点（窗口内点中=抓到 / 超时=藏桌脱逃）+ 四次回头耗尽仍可冲刺板书 + 每节课独立过关结算', async ({
    page,
  }) => {
    await page.goto('/index.html');
    await clearSgkStorage(page);
    await page.evaluate(() => {
      localStorage.setItem('sgk.tutorial.skipped', '1');
    });
    await page.reload();

    await page.getByTestId('start-level-1').tap();
    await expect(page.getByTestId('classroom-screen')).toBeVisible();

    // Put stu_1 on phone (0.5s window), stu_2 on novel (1.1s window), stu_3 on novel (will let escape!)
    await page.evaluate(() => {
      window.__SGK__.setClassStudentState('stu_1', 4);
      window.__SGK__.setClassStudentState('stu_2', 3);
      window.__SGK__.setClassStudentState('stu_3', 3);
    });

    // Difficulty #1: Turn around
    await page.getByTestId('btn-lookback').tap();

    // Difficulty #2: Catch countdown bars visible on cheating seats
    await expect(page.getByTestId('seat-stu_1').locator('[data-role="phone-bar"]')).toBeVisible();
    await expect(page.getByTestId('seat-stu_2').locator('[data-role="phone-bar"]')).toBeVisible();
    await expect(page.getByTestId('seat-stu_3').locator('[data-role="phone-bar"]')).toBeVisible();

    // Tap stu_1 & stu_2 WITHIN window -> both caught!
    await page.getByTestId('seat-stu_1').tap();
    await page.getByTestId('seat-stu_2').tap();

    const afterCatch = await page.evaluate(() => window.__SGK__.getState().engine);
    expect(afterCatch.catchesTotal).toBe(2);
    expect(afterCatch.phoneCatches).toBe(1);

    // Let stu_3's catch window expire (1250ms) -> cheater hides in desk & escapes!
    await page.evaluate(() => window.__SGK__.advanceTime(1250));
    await expect(page.getByTestId('seat-stu_3')).toHaveAttribute('data-escaped', 'true');

    // Tapping escaped stu_3 cannot catch them
    await page.getByTestId('seat-stu_3').tap();
    const afterEscapeTap = await page.evaluate(() => window.__SGK__.getState().engine);
    expect(afterEscapeTap.catchesTotal).toBe(2);
    expect(afterEscapeTap.escapesTotal).toBeGreaterThanOrEqual(1);

    // Finish lookback #1, then exhaust remaining 3 lookbacks to verify zero dead time!
    await page.evaluate(() => window.__SGK__.advanceTime(900));
    for (let i = 0; i < 3; i++) {
      const s = await page.evaluate(() => window.__SGK__.getState());
      if (s.screen !== 'classroom') break;
      await page.getByTestId('btn-lookback').tap(); // lookback
      await page.getByTestId('btn-lookback').tap(); // early turn-back
    }

    // With 0 lookbacks left, button stays interactive in rush-write mode!
    const rushBtn = page.getByTestId('btn-lookback');
    await expect(rushBtn).toBeEnabled();
    await expect(rushBtn).toHaveAttribute('data-mode', 'rush-write');

    const beforeRush = await page.evaluate(() => window.__SGK__.getState().engine.progress);
    await rushBtn.tap();
    const afterRush = await page.evaluate(() => window.__SGK__.getState().engine.progress);
    expect(afterRush).toBeGreaterThan(beforeRush);

    // Sprint chalk & finish blackboard progress to reach Level 1 independent settlement
    for (let i = 0; i < 20; i++) {
      const s = await page.evaluate(() => window.__SGK__.getState());
      if (s.screen !== 'classroom') break;
      await rushBtn.tap();
      await page.evaluate(() => window.__SGK__.advanceTime(700));
    }

    const settlement = page.getByTestId('settlement-screen');
    await expect(settlement).toBeVisible();
    await expect(settlement).toHaveAttribute('data-level-id', 'lv1_class_cn');
    await expect(settlement).toHaveAttribute('data-passed', 'true');
    const lv1Score = Number(await settlement.getAttribute('data-score'));
    expect(lv1Score).toBeGreaterThanOrEqual(60);
    await expect(page.getByTestId('settlement-result')).toHaveText('过关');
  });

  test('5. 校门提示明确（逐项清单 + 违规标签 + 环形倒计时 + 按钮结果预览）且周三搜包+免查校规独立过关', async ({
    page,
  }) => {
    await page.goto('/index.html');
    await clearSgkStorage(page);
    await page.evaluate(() => {
      localStorage.setItem('sgk.tutorial.skipped', '1');
    });
    await page.reload();

    // Level 3: Monday Gate
    await page.getByTestId('start-level-3').tap();
    await expect(page.getByTestId('gate-screen')).toBeVisible();

    // First Monday student has no_scarf -> checklist & callout & countdown ring & button previews must be crystal clear
    await expect(page.getByTestId('gate-checklist')).toContainText('没戴红领巾');
    await expect(page.getByTestId('gate-callouts')).toContainText('没戴红领巾');
    await expect(page.getByTestId('gate-dwell-ring')).toBeVisible();
    await expect(page.getByTestId('btn-block')).toContainText('拦下 = 违规');
    await expect(page.getByTestId('btn-pass')).toContainText('放行 = 无问题');

    await playCurrentGatePerfectly(page);
    const settlement = page.getByTestId('settlement-screen');
    await expect(settlement).toBeVisible();
    await expect(settlement).toHaveAttribute('data-level-id', 'lv3_gate_mon');
    await expect(settlement).toHaveAttribute('data-passed', 'true');

    // Return home -> Start Level 5 (Wednesday Search Gate)
    await page.getByTestId('btn-go-home').tap();
    await expect(page.getByTestId('home-screen')).toBeVisible();
    await page.getByTestId('start-level-5').tap();
    await expect(page.getByTestId('gate-screen')).toBeVisible();
    await expect(page.getByTestId('gate-rule-title')).toContainText('头发过肩');
    await expect(page.getByTestId('search-main-label')).toContainText('4/4');
    await expect(page.getByTestId('search-count-label')).toContainText('搜空扣 8 分');

    await playCurrentGatePerfectly(page, { searchFirstContraband: true });
    await expect(settlement).toBeVisible();
    await expect(settlement).toHaveAttribute('data-level-id', 'lv5_gate_wed');
    await expect(settlement).toHaveAttribute('data-passed', 'true');
  });

  test('6. 过关线可复现：60 分过关 (★☆☆) vs 59 分未过关 (☆☆☆)', async ({ page }) => {
    await page.goto('/index.html');
    await expect(page.getByTestId('home-screen')).toBeVisible();

    await page.evaluate(() => {
      window.__SGK__.showLevelSettlement({
        levelId: 'lv1_class_cn',
        levelNumber: 1,
        label: '第 1 关 · 语文课',
        type: 'classroom',
        totalScore: 60,
        completedLesson: true,
      });
    });

    const settlement = page.getByTestId('settlement-screen');
    await expect(settlement).toBeVisible();
    await expect(settlement).toHaveAttribute('data-passed', 'true');
    await expect(settlement).toHaveAttribute('data-score', '60');
    await expect(settlement).toHaveAttribute('data-stars', '1');
    await expect(page.getByTestId('settlement-result')).toHaveText('过关');
    await expect(page.getByTestId('settlement-stars')).toHaveText('★☆☆');

    await page.evaluate(() => {
      window.__SGK__.showLevelSettlement({
        levelId: 'lv1_class_cn',
        levelNumber: 1,
        label: '第 1 关 · 语文课',
        type: 'classroom',
        totalScore: 59,
        completedLesson: true,
      });
    });

    await expect(settlement).toHaveAttribute('data-passed', 'false');
    await expect(settlement).toHaveAttribute('data-score', '59');
    await expect(settlement).toHaveAttribute('data-stars', '0');
    await expect(page.getByTestId('settlement-result')).toHaveText('未过关');
    await expect(page.getByTestId('settlement-stars')).toHaveText('☆☆☆');
  });
});
