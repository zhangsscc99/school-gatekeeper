# 《值日老师》原型 v1 — 验证报告（VERIFY）

## 执行命令

```bash
bash scripts/verify.sh
```

脚本内容包含：
1. 单元测试：`node --test tests/unit/*.test.mjs`
2. Playwright 移动端竖屏 E2E（390×844，触控点击，`python3 -m http.server` 静态服务）：`npx playwright test --repeat-each=3`

## 结果汇总

| 类别 | 用例数 | 重复次数 | 通过 / 总计 | 耗时 | 状态 |
| --- | --- | --- | --- | --- | --- |
| 单元测试（判定 / 搜包 / 课堂 / 计分 / 教学） | 15 | 1 | **15 / 15** | ~36ms | PASS |
| Playwright E2E（390×844 竖屏触控） | 5 | 3 (`--repeat-each=3`) | **15 / 15** | ~25.9s | PASS |

## 验收覆盖核对（对照 `docs/SPEC.md` §5）

- [x] 构建产物可直接 `python3 -m http.server` 静态服务，零外部网络请求，零 `console.error` / `pageerror`
- [x] 玩法一单测：放行/拦下判定（错拦扣分更重）、搜包次数 4、搜空扣分、连击倍率与清零、今日校规切换（昨日规则不查）
- [x] 玩法二单测：回头次数 4、2s 回头暂停板书与推进、学生状态 4 级升级、0.5s 手机抓包窗口、3 次抓捕成惯犯、晨检被抓课堂降温
- [x] 教学单测 + E2E：清 `localStorage` → 首局可见 5 个气泡（3–5 范围）逐步推进、跳过全部生效、气泡显示期间触控点击直接命中且触发让位/回场、教学 beat（3.8s + 合成音效）出现且可跳过、热区几何 0 偏移、reload 后 0 气泡（`sgk.*` 键前缀）
- [x] 两玩法 Day 1 + Day 2 完整通关（含搜包、今日校规、0.5s 手机抓包）
- [x] 过关线可复现：60 分过关（★☆☆）与 59 分不过关（☆☆☆）双态断言通过
- [x] E2E `--repeat-each=3` 连续 3 轮全绿

## 真实运行输出

```text
=== [1/2] Running Unit Tests (node --test) ===
✔ Classroom: max 4 lookbacks, 2s duration, pauses blackboard progress while looking back (0.736625ms)
✔ Classroom: student state escalates strictly attentive -> distracted -> sleeping -> novel -> phone (0.348875ms)
✔ Classroom: 0.5s phone catch window succeeds within 500ms and misses after 500ms (0.156084ms)
✔ Classroom: catching same student 3 times marks repeat offender and adds settlement bonus (0.101917ms)
✔ Classroom: students caught at morning gate escalate slower in class (0.0635ms)
✔ Gate: pass/block judgment & wrong-block penalty is heavier than missed-violation (0.491167ms)
✔ Gate: max 4 searches, hit rewards score, empty search deducts score and cannot exceed 4 (0.17925ms)
✔ Gate: combo grows multiplier and resets to 0 on mistake (0.114625ms)
✔ Gate: daily rule switching exempts yesterday focus rule (0.04475ms)
✔ Scoring: 60 passes with 1 star, 59 fails with 0 stars (0.303208ms)
✔ Scoring: star thresholds ★60 / ★★80 / ★★★95 (0.072875ms)
✔ Scoring: <30 is critical fail, and unfinished classroom progress fails even if score >= 60 (0.06325ms)
✔ Tutorial: unlocks strictly in SPEC §4 order, 5 bubbles in Day 1, <= 1 sentence each (0.497833ms)
✔ Tutorial: yields on player action, returns after timer, triggers skippable 3-5s beat (0.279709ms)
✔ Tutorial: skipAll persists under sgk.* prefix and shows 0 bubbles after reload (0.383375ms)
ℹ tests 15
ℹ suites 0
ℹ pass 15
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 35.622083

=== [2/2] Running Playwright E2E (390x844 touch, --repeat-each=3) ===

Running 15 tests using 1 worker

  ✓   1 …触控) › 1. 静态服务零外网请求、零 console error、390×844 无溢出 (109ms)
  ✓   2 …气泡期点击命中+让位回场、beat 可跳过、热区不变、reload 后 0 气泡 (2.0s)
  ✓   3 …) › 3. 教学「跳过全部」生效且 reload 后 0 气泡（sgk.* 持久化） (276ms)
  ✓   4 …. 两玩法 Day 1 + Day 2 完整通关（含搜包、今日校规、0.5s 抓手机） (5.6s)
  ✓   5 …4 竖屏触控) › 5. 过关线可复现：60 分过关 (★) vs 59 分不过关 (0★) (73ms)
  ✓   6 …触控) › 1. 静态服务零外网请求、零 console error、390×844 无溢出 (124ms)
  ✓   7 …气泡期点击命中+让位回场、beat 可跳过、热区不变、reload 后 0 气泡 (1.8s)
  ✓   8 …) › 3. 教学「跳过全部」生效且 reload 后 0 气泡（sgk.* 持久化） (274ms)
  ✓   9 …. 两玩法 Day 1 + Day 2 完整通关（含搜包、今日校规、0.5s 抓手机） (6.3s)
  ✓  10 …4 竖屏触控) › 5. 过关线可复现：60 分过关 (★) vs 59 分不过关 (0★) (74ms)
  ✓  11 …触控) › 1. 静态服务零外网请求、零 console error、390×844 无溢出 (108ms)
  ✓  12 …气泡期点击命中+让位回场、beat 可跳过、热区不变、reload 后 0 气泡 (1.8s)
  ✓  13 …) › 3. 教学「跳过全部」生效且 reload 后 0 气泡（sgk.* 持久化） (315ms)
  ✓  14 …. 两玩法 Day 1 + Day 2 完整通关（含搜包、今日校规、0.5s 抓手机） (6.2s)
  ✓  15 …4 竖屏触控) › 5. 过关线可复现：60 分过关 (★) vs 59 分不过关 (0★) (72ms)

  15 passed (25.9s)

=== ALL VERIFICATION CHECKS PASSED ===
```
