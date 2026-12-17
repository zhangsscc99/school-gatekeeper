# 《值日老师》v3 验收与数值变更报告（VERIFY-v3）

## 1. 核心修复摘要

1. **教学版本号迁移 + 第 1 关默认强制教学（学会才关闭）**：
   - 新增版本键 `sgk.tutorial.version = 'v3'` 与掌握键 `sgk.tutorial.classMastered = '1'`。
   - 老玩家即使浏览器 `localStorage` 残留 v1/v2 的 `sgk.tutorial.skipped='1'`、`sgk.tutorial.firstRunDone='1'`、`sgk.tutorial.seenSteps`，初始化检测到版本不匹配会自动迁移清理旧教学标记并写入 `'v3'`，无需清缓存即可强制弹出本版教学。
   - **第 1 关掌握门槛**：仅当玩家在第 1 关真正完成一次「**回头（`lookBack`）→ 限时窗口内点中正在作弊的同学（`catchStudent` 命中 `ok === true`）**」后，才触发庆祝 beat 并持久化 `sgk.tutorial.classMastered = '1'`；在此之前，无论点过「本次跳过（跳过全部）」、点完「下一步」或中途 reload，下次进第 1 关教学都会再次出现。
2. **第 1 关手把手动态引导（4 步实时状态机）**：
   - `第 1/4 步 · 写板书等线索` → 座位出现小动作线索（视觉琥珀标签 + 听觉桌下声响 `classClue`）后自动切到 `第 2/4 步 · 看线索点回头`（高亮底部回头按钮）→ 回头后自动切到 `第 3/4 步 · 限时点中作弊生`（气泡顶置让开 6 个座位，金框精准高亮当前可抓作弊座位）→ 真抓中后触发学会 beat 并持久化；若本次回头未抓到，自动回退继续手把手引导直至抓中。
   - 完整保留非阻塞原则（无遮罩、不暂停、`pointer-events: none`、点击命中+让位回场、热区 0px 偏移、可跳过）。
3. **第 1–7 关新手难度曲线重定（第 1 关慢节奏稳过 → 第 2 关过渡 → 第 4/6 关正式收紧）**：

### 每关数值对比（v2 旧值 → v3 新值）

| 关卡 | 类型 | 时长 (旧→新) | 回头次数 (旧→新) | 回头耗时 (旧→新) | 抓包窗倍率 / 手机窗 (旧→新) | 首次作弊延迟 | 板书速率 calm/mild/severe | 脱逃/误点扣分 | 新手期望 |
|---|---|---|---|---|---|---|---|---|---|
| **第 1 关 · 语文课** | 课堂 | 20s → **30s** | 4 → **6 次** | 2.0s → **3.0s** | 1.0× / 0.5s → **1.85× / 1.4s** | **2.2s+**（慢错开） | **8.5 / 7.2 / 5.8 %/s** | **-1 / -2**（无连回装乖） | 新手慢节奏稳过（实测 **90/100**，余量 **+30**；超慢含误点也能 62+ 过） |
| **第 2 关 · 数学课** | 课堂 | 20s → **25s** | 4 → **5 次** | 2.0s → **2.4s** | 1.0× / 0.5s → **1.35× / 0.9s** | 1.5s+ | 8.2 / 6.6 / 4.8 %/s | -2 / -3 | 过渡适应关：稍提速/提前转回即可过（纯慢吞吞 68 分但板书差 1% 未过） |
| **第 3 关 · 周一校门** | 校门 | 45s（不变） | 仪表检查 | — | 6人 / 0违禁 / 0伪装 | — | — | — | 校门新手教学关，按清单红绿灯稳过 |
| **第 4 关 · 英语课** | 课堂 | 22s → **20s** | **4 次** | **2.0s** | **0.95× / 0.5s** | 0.9s+ | **7.6 / 5.8 / 3.8 %/s** | -3 / -4 | **正式收紧关**：慢节奏新手脚本实测 **36/100 未过**；需看时机+快点+提前转回 |
| **第 5 关 · 周三校门** | 校门 | 50s（不变） | 4 次搜包 | — | 7人 / 2违禁 / 1伪装 / 红领巾免查 | — | — | — | 校门收紧关：需看免查规则与线索押注搜包 |
| **第 6 关 · 班会大考** | 课堂 | 22s → **20s** | **4 次** | **2.0s** | **0.88× / 0.5s** | 0.75s+ | **7.4 / 5.4 / 3.4 %/s** | **-4 / -5** | 高压终极课堂：慢节奏脚本实测 **5/100 未过**；熟练操作（连击+提前转回+冲刺）可拿 100 |
| **第 7 关 · 周五校门** | 校门 | 55s（不变） | 4 次搜包 | — | 8人 / 3违禁 / 2伪装 / 头发免查 | — | — | — | 高压终极校门（1.15× 步速） |

> 注：所有 7 关仍严格保留独立 0–100 分制、**60 分过关线**与星级（★60 / ★★80 / ★★★95）。未改动 `web/src/ui/svgArt.js` 与任何按钮/热区几何。

---

## 2. 已有测试断言同步说明（旧值 → 新值，零删除）

| 文件 | 测试项 | 旧断言期望（v2） | 新断言期望（v3） | 理由 |
|---|---|---|---|---|
| `tests/unit/tutorial.test.mjs` | Test 1 步骤列表 | 6 步静态课堂气泡 + 4 步校门 | 4 步实时手把手课堂气泡 + 4 步校门 | 第 1 关改为实时状态机手把手引导，聚焦核心 4 步闭环 |
| `tests/unit/tutorial.test.mjs` | Test 2 & 3 跳过与完成 | 点完下一步设 `firstRunDone=true`；`skipAll` 后 reload 第 1 关 0 气泡 | 点完下一步或 `skipAll` 不设 `classMastered`，reload 第 1 关仍弹教学；校门仍尊重跳过；真抓中调用 `markClassMastered()` 后 reload 0 气泡 | 对齐硬要求：未真正学会前每次进第 1 关必带教学 |
| `tests/e2e/game.spec.mjs` | Test 2 回头剩余数与步数 | 首次回头后剩 `3` 次；6 步气泡；点完 reload 0 气泡 | 首次回头后剩 `5` 次（第 1 关 6 次回头）；4 步气泡；完成真实回头+抓捕后 reload 0 气泡 | 同步第 1 关新数值与掌握门槛 |
| `tests/e2e/game.spec.mjs` | Test 3 跳过全部 | reload 第 1/3/5 关均 0 气泡 | 第 3/5 关 0 气泡；第 1 关未学会前 reload 仍可见气泡 | 同步硬要求：跳过仅对本轮第 1 关有效 |
| `tests/e2e/game.spec.mjs` | Test 4 脱逃等待与耗尽循环 | 预置 `skipped='1'`；小说脱逃等 `1250ms`；循环 `3` 次耗尽剩余回头 | 预置 v3 版本+已掌握；第 1 关小说窗约 2.52s 故等 `2600ms`；循环 `5` 次耗尽剩余回头 | 同步第 1 关 6 次回头与 1.85× 宽容抓包窗 |
| `tests/e2e/game.spec.mjs` | Test 5 校门预置 | 仅预置 `sgk.tutorial.skipped='1'` | 补充 `sgk.tutorial.version='v3'` | 防止触发无版本号的 v1→v3 自动迁移重置 |

### 新增测试用例
- **单测新增 3 项**（总数 24 → **27**）：
  - `Tutorial v3: legacy v1/v2 skipped & firstRunDone storage migrates and MUST show v3 tutorial`
  - `Tutorial v3: persisting classMastered via real catch disables Level 1 tutorial on reload`
  - `Classroom v3 curve: slow beginner passes Lv1 with comfortable margin, but fails tightened Lv4 & Lv6`
- **E2E 新增 2 项**（总数 6 → **8**，`--repeat-each=3` 共 **24** 次运行）：
  - `7. v3 教学硬规则：老存档/点过跳过/未完成 reload 进第 1 关教学必现；真实回头+限时点中后重进不再出现`
  - `8. 新手慢节奏脚本：第 1 关稳过（≥60 且有明显余量），同一脚本在第 4 关与第 6 关过不了（难度阶梯上升）`

---

## 3. 新手慢节奏脚本实测数据（真实浏览器 390×844）

脚本策略：等座位出现动静后延迟 `1.1s` 再点「回头抓现行」→ 回头后延迟 `1.0s` 再点 1 名作弊生 → **从不提前转回写板书、从不使用冲刺写板书**：
- **第 1 关（语文课）**：**90 / 100 分**（过关 `true`，★★☆，超出 60 分过关线 **+30 分余量**）
- **第 2 关（数学课）**：**68 / 100 分**（板书 99%，未过关 `false`，轻度提速/提前转回即可过）
- **第 4 关（英语课）**：**36 / 100 分**（未过关 `false`，证明第 4 关起正式收紧）
- **第 6 关（班会大考）**：**5 / 100 分**（未过关 `false`，高压终极关）

---

## 4. `bash scripts/verify.sh` 真实输出

```text
=== [1/2] Running Unit Tests (node --test) ===
✔ Classroom: compact duration (<30s), max 4 lookbacks, 2s duration, pauses progress during lookback (0.904042ms)
✔ Classroom: zero dead time when 4 lookbacks are exhausted (rushWrite & blindWarn remain interactive) (0.21625ms)
✔ Classroom: student state escalates strictly attentive -> distracted -> sleeping -> novel -> phone (0.33125ms)
✔ Classroom Difficulty #2: timed catch window catches in-time cheaters and lets slow taps escape into desk (0.172875ms)
✔ Classroom: 0.5s phone catch window succeeds within 500ms and misses after 500ms (0.088542ms)
✔ Classroom: per-lesson pass line (60/100) distinguishes passed vs failed lessons (0.346167ms)
✔ Classroom: catching same student 3 times marks repeat offender and adds settlement bonus (0.144083ms)
✔ Classroom: students caught at morning gate escalate slower in class (0.065625ms)
✔ Classroom v3 curve: slow beginner passes Lv1 with comfortable margin, but fails tightened Lv4 & Lv6 (2.978833ms)
✔ Gate: pass/block judgment & wrong-block penalty is heavier than missed-violation (0.532125ms)
✔ Gate: max 4 searches, hit rewards score, empty search deducts score and cannot exceed 4 (0.208125ms)
✔ Gate: combo grows multiplier and resets to 0 on mistake (0.118292ms)
✔ Gate: daily rule switching exempts yesterday focus rule & checklist surfaces clear statuses (0.067708ms)
✔ Levels: Classroom is placed first and every level has independent 60-pt pass line (0.583834ms)
✔ Scoring: 60 passes with 1 star, 59 fails with 0 stars (both level & day settlement) (0.15075ms)
✔ Scoring: star thresholds ★60 / ★★80 / ★★★95 (0.0705ms)
✔ Scoring: <30 is critical fail, and unfinished classroom progress fails even if score >= 60 (0.047333ms)
✔ Art: both everyday cuts and shoulder-length locks have distinct paths for each student (1.353291ms)
✔ Art: uniform, late and nail details can be checked independently (0.177791ms)
✔ Art: each contraband clue has its own cues and stays hidden under disguise until search (0.608ms)
✔ Art: seat poses, props, feigned attention and caught pose in both views (0.350875ms)
✔ Art: scenes render landmarks inline (0.333084ms)
✔ Tutorial: v3 Classroom-first hand-holding order, teaches scoring & catch loop, <= 1 concise sentence each (0.4985ms)
✔ Tutorial: yields on player action, returns after timer, triggers skippable 3-5s beat (0.380917ms)
✔ Tutorial: skipAll hides current Lv1 run & persists for gate stages, while Lv1 reappears on reload until mastered (0.147875ms)
✔ Tutorial v3: legacy v1/v2 skipped & firstRunDone storage migrates and MUST show v3 tutorial (0.067125ms)
✔ Tutorial v3: persisting classMastered via real catch disables Level 1 tutorial on reload (0.12575ms)
ℹ tests 27
ℹ suites 0
ℹ pass 27
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 47.237167

=== [2/2] Running Playwright E2E (390x844 touch, --repeat-each=3) ===
Running 24 tests using 1 worker
  ✓  1..24 全部 8 项 E2E × 3 轮连续通过 (21.2s)

  24 passed (21.2s)

=== ALL VERIFICATION CHECKS PASSED ===
```
