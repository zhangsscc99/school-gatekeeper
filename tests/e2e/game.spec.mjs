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

/**
 * Simulates a slow-reacting first-time beginner playing a classroom level:
 * - Waits until a visible desk clue appears, then pauses ~1.1s before tapping Look Back
 * - After looking back, pauses ~1.0s before tapping at most 1 glowing cheater
 * - Never uses early turn-back or rush-write sprint
 */
async function playClassroomAsSlowBeginner(page) {
  let clueWaitMs = 0;
  let tapWaitMs = 0;
  let tappedThisLookback = false;

  for (let guard = 0; guard < 800; guard++) {
    const state = await page.evaluate(() => window.__SGK__.getState());
    if (state.screen !== 'classroom') break;

    const eng = state.engine;
    if (!eng.isLookingBack) {
      tappedThisLookback = false;
      tapWaitMs = 0;
      const hasClue = eng.students.some((s) => s.stateIndex >= 1);
      if (hasClue && eng.lookbacksLeft > 0) {
        clueWaitMs += 200;
        if (clueWaitMs >= 1100) {
          await page.getByTestId('btn-lookback').tap();
          clueWaitMs = 0;
          continue;
        }
      } else {
        clueWaitMs = 0;
      }
    } else if (!tappedThisLookback) {
      tapWaitMs += 200;
      if (tapWaitMs >= 1000) {
        const target = eng.students.find((s) => s.catchWindowActive && s.stateIndex > 0);
        if (target) {
          await page.getByTestId(`seat-${target.id}`).tap();
        }
        tappedThisLookback = true;
        continue;
      }
    }

    await page.evaluate(() => window.__SGK__.advanceTime(200));
  }
}

test.describe('《值日老师》v3 E2E (390×844 竖屏触控)', () => {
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

  test('2. 课堂排第一 + 首局手把手非阻塞教学：气泡期点击命中+让位回场、热区 0px 偏移、beat 可跳过、学会后 reload 0 气泡', async ({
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
    // v3: Lv1 has 6 lookbacks (was 4 in v2), so 1st lookback leaves 5
    await page.getByTestId('btn-lookback').tap();
    const afterTap = await page.evaluate(() => window.__SGK__.getState());
    expect(afterTap.engine.isLookingBack).toBe(true);
    expect(afterTap.engine.lookbacksLeft).toBe(5);
    await expect(bubble).toHaveAttribute('data-state', 'yielding');

    // After 2.3s bubble returns ("让位与回场")
    await page.evaluate(() => window.__SGK__.advanceTime(2300));
    await expect(bubble).toHaveAttribute('data-state', 'active');

    // Advance sequentially through all 4 v3 hand-holding classroom tutorial steps
    const expectedIds = [
      'class_goal_score',
      'class_lookback_timing',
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

    // Perform a real lookBack -> timed catch to prove mastery!
    await page.evaluate(() => {
      window.__SGK__.advanceTime(900); // finish lookback #1
      window.__SGK__.setClassStudentState('stu_1', 2); // sleeping
    });
    await page.getByTestId('btn-lookback').tap();
    await page.getByTestId('seat-stu_1').tap();
    await expect(beat).toBeVisible();

    // Reload AFTER real mastery -> restart Level 1 -> 0 bubbles!
    await page.reload();
    await page.getByTestId('start-level-1').tap();
    await expect(page.getByTestId('classroom-screen')).toBeVisible();
    await expect(bubble).toBeHidden();
    const reloadTut = await page.evaluate(() => window.__SGK__.getState().tutorial);
    expect(reloadTut.classMastered).toBe(true);
    expect(reloadTut.bubblesShownCount).toBe(0);
    expect(consoleErrors).toEqual([]);
  });

  test('3. 教学「跳过」隐藏本轮且持久化校门跳过（sgk.*），但未学会前重进第 1 关仍弹教学', async ({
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

    const flags = await page.evaluate(() => ({
      skipped: localStorage.getItem('sgk.tutorial.skipped'),
      version: localStorage.getItem('sgk.tutorial.version'),
      mastered: localStorage.getItem('sgk.tutorial.classMastered'),
    }));
    expect(flags).toEqual({ skipped: '1', version: 'v3', mastered: null });

    // Reload -> Level 1 STILL shows tutorial because player hasn't mastered it yet!
    await page.reload();
    await page.getByTestId('start-level-1').tap();
    await expect(page.getByTestId('classroom-screen')).toBeVisible();
    await expect(bubble).toBeVisible();

    // Level 3 (Gate) & Level 5 (Search Gate) honor skipAll (0 bubbles)
    await page.reload();
    await page.getByTestId('start-level-3').tap();
    await expect(page.getByTestId('gate-screen')).toBeVisible();
    await expect(bubble).toBeHidden();

    await page.reload();
    await page.getByTestId('start-level-5').tap();
    await expect(page.getByTestId('gate-screen')).toBeVisible();
    await expect(bubble).toBeHidden();
  });

  test('4. 课堂核心双难点（窗口内点中=抓到 / 超时=藏桌脱逃）+ 回头耗尽仍可冲刺板书 + 每节课独立过关结算', async ({
    page,
  }) => {
    await page.goto('/index.html');
    await clearSgkStorage(page);
    await page.evaluate(() => {
      localStorage.setItem('sgk.tutorial.version', 'v3');
      localStorage.setItem('sgk.tutorial.classMastered', '1');
      localStorage.setItem('sgk.tutorial.skipped', '1');
    });
    await page.reload();

    await page.getByTestId('start-level-1').tap();
    await expect(page.getByTestId('classroom-screen')).toBeVisible();

    // Put stu_1 on phone (1.4s on Lv1), stu_2 on novel (~2.5s on Lv1), stu_3 on novel (will let escape!)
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

    // Let stu_3's Lv1 novel catch window (~2524ms; was 1100ms in v2) expire -> hides in desk & escapes!
    await page.evaluate(() => window.__SGK__.advanceTime(2600));
    await expect(page.getByTestId('seat-stu_3')).toHaveAttribute('data-escaped', 'true');

    // Tapping escaped stu_3 cannot catch them
    await page.getByTestId('seat-stu_3').tap();
    const afterEscapeTap = await page.evaluate(() => window.__SGK__.getState().engine);
    expect(afterEscapeTap.catchesTotal).toBe(2);
    expect(afterEscapeTap.escapesTotal).toBeGreaterThanOrEqual(1);

    // Finish lookback #1 (3000ms on Lv1), then exhaust remaining 5 lookbacks (was 3 in v2) to verify zero dead time!
    await page.evaluate(() => window.__SGK__.advanceTime(500));
    for (let i = 0; i < 5; i++) {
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
      localStorage.setItem('sgk.tutorial.version', 'v3');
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

  test('7. v3 教学硬规则：老存档/点过跳过/未完成 reload 进第 1 关教学必现；真实回头+限时点中后重进不再出现', async ({
    page,
  }) => {
    await page.goto('/index.html');
    await clearSgkStorage(page);

    // ① Pre-populate v1/v2 legacy keys (skipped + firstRunDone + seenSteps, NO v3 version!)
    await page.evaluate(() => {
      localStorage.setItem('sgk.tutorial.skipped', '1');
      localStorage.setItem('sgk.tutorial.firstRunDone', '1');
      localStorage.setItem(
        'sgk.tutorial.seenSteps',
        JSON.stringify(['class_goal_score', 'class_lookback_timing', 'gate_goal_score'])
      );
    });
    await page.reload();

    // Enter Level 1 -> v3 version migration MUST show tutorial immediately!
    await page.getByTestId('start-level-1').tap();
    await expect(page.getByTestId('classroom-screen')).toBeVisible();
    const bubble = page.getByTestId('tutorial-bubble');
    await expect(bubble).toBeVisible();
    await expect(bubble).toHaveAttribute('data-step-id', 'class_goal_score');

    const migratedVer = await page.evaluate(() => localStorage.getItem('sgk.tutorial.version'));
    expect(migratedVer).toBe('v3');

    // Click skip (本次跳过) -> hidden for current attempt only
    await page.getByTestId('tutorial-skip-all').tap();
    await expect(bubble).toBeHidden();

    // Reload & re-enter Level 1 after skipping -> tutorial MUST STILL APPEAR!
    await page.reload();
    await page.getByTestId('start-level-1').tap();
    await expect(page.getByTestId('classroom-screen')).toBeVisible();
    await expect(bubble).toBeVisible();
    await expect(bubble).toHaveAttribute('data-step-id', 'class_goal_score');

    // ③ Unfinished mid-level reload (without real catch) -> tutorial MUST STILL APPEAR!
    await page.evaluate(() => window.__SGK__.advanceTime(3200));
    await expect(bubble).toHaveAttribute('data-step-id', 'class_lookback_timing');
    await page.reload();
    await page.getByTestId('start-level-1').tap();
    await expect(page.getByTestId('classroom-screen')).toBeVisible();
    await expect(bubble).toBeVisible();

    // ② Complete real hand-holding loop: wait for clue -> lookBack -> timed tap on real cheater!
    for (let i = 0; i < 30; i++) {
      const s = await page.evaluate(() => window.__SGK__.getState().engine);
      if (s.students.some((st) => st.stateIndex >= 1)) break;
      await page.evaluate(() => window.__SGK__.advanceTime(250));
    }
    await expect(bubble).toHaveAttribute('data-step-id', 'class_lookback_timing');

    await page.getByTestId('btn-lookback').tap();
    await expect(bubble).toHaveAttribute('data-step-id', 'class_timed_catch');

    // Tap the glowing catchable student inside timed window
    const catchableId = await page.evaluate(() => {
      const s = window.__SGK__.getState().engine;
      const target = s.students.find((st) => st.catchWindowActive && st.stateIndex > 0);
      return target ? target.id : null;
    });
    expect(catchableId).not.toBeNull();
    await page.getByTestId(`seat-${catchableId}`).tap();

    // Mastery beat appears & classMastered is persisted
    await expect(page.getByTestId('tutorial-beat')).toBeVisible();
    await expect(bubble).toBeHidden();
    const masteredFlag = await page.evaluate(() =>
      localStorage.getItem('sgk.tutorial.classMastered')
    );
    expect(masteredFlag).toBe('1');

    // Reload & re-enter Level 1 -> tutorial does NOT appear anymore (0 bubbles)!
    await page.reload();
    await page.getByTestId('start-level-1').tap();
    await expect(page.getByTestId('classroom-screen')).toBeVisible();
    await expect(bubble).toBeHidden();
    const afterReloadTut = await page.evaluate(() => window.__SGK__.getState().tutorial);
    expect(afterReloadTut.classMastered).toBe(true);
    expect(afterReloadTut.bubblesShownCount).toBe(0);
  });

  test('8. 新手慢节奏脚本：第 1 关稳过（≥60 且有明显余量），同一脚本在第 4 关与第 6 关过不了（难度阶梯上升）', async ({
    page,
  }) => {
    await page.goto('/index.html');
    await clearSgkStorage(page);
    await page.reload();

    // Run slow beginner on Level 1 WITH default hand-holding tutorial active (proving tutorial never blocks!)
    await page.getByTestId('start-level-1').tap();
    await expect(page.getByTestId('classroom-screen')).toBeVisible();
    await expect(page.getByTestId('tutorial-bubble')).toBeVisible();

    await playClassroomAsSlowBeginner(page);

    const settlement = page.getByTestId('settlement-screen');
    await expect(settlement).toBeVisible();
    await expect(settlement).toHaveAttribute('data-level-id', 'lv1_class_cn');
    await expect(settlement).toHaveAttribute('data-passed', 'true');
    const lv1Score = Number(await settlement.getAttribute('data-score'));
    expect(lv1Score).toBeGreaterThanOrEqual(75); // >= 60 with >= +15 margin!

    // Same slow beginner on Level 4 (tightened 20s / 4 lookbacks / 0.5s phone window) -> MUST FAIL!
    await page.getByTestId('btn-go-home').tap();
    await expect(page.getByTestId('home-screen')).toBeVisible();
    await page.getByTestId('start-level-4').tap();
    await expect(page.getByTestId('classroom-screen')).toBeVisible();

    await playClassroomAsSlowBeginner(page);

    await expect(settlement).toBeVisible();
    await expect(settlement).toHaveAttribute('data-level-id', 'lv4_class_en');
    await expect(settlement).toHaveAttribute('data-passed', 'false');

    // Same slow beginner on Level 6 (high-pressure final class) -> MUST FAIL!
    await page.getByTestId('btn-go-home').tap();
    await expect(page.getByTestId('home-screen')).toBeVisible();
    await page.getByTestId('start-level-6').tap();
    await expect(page.getByTestId('classroom-screen')).toBeVisible();

    await playClassroomAsSlowBeginner(page);

    await expect(settlement).toBeVisible();
    await expect(settlement).toHaveAttribute('data-level-id', 'lv6_class_final');
    await expect(settlement).toHaveAttribute('data-passed', 'false');
  });
});
