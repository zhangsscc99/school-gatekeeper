# TASK v2B：人物与场景美术重做（学生立绘 + 学校场景）

你在 worktree 内工作，分支 `lane/v2-art`（基于 main c7cc0bc）。必读 `docs/SPEC.md` 与 `web/src/ui/svgArt.js`、`web/src/ui/gateView.js`、`web/src/ui/classroomView.js`、`web/styles.css`。

## 用户反馈（2026-12-16 原话）
「人物图像做的也不好」

现状：学生是圆头+圆眼+纽扣的几何小人，所有学生长得一样，违规特征（红领巾/长发/少扣子/迟到）和违禁品线索（耳机线/口袋蓝光/袖口发黄/烟/按键声/唇色/眼线）几乎看不出，画面像程序员 demo。

## 要做的事（造型与画风归你，写清设计理由）
1. 重做 `renderGateStudentSvg` 与 `renderSeatStudentSvg`（`web/src/ui/svgArt.js`）：从扁平几何小人换成**精致、有辨识度的卡通插画风**学生立绘（内联 SVG，零外链）：
   - 每个学生至少 3 种发型（其中包含「过肩长发」违规态）、2–3 种表情、衣服细节（水手领/校服、扣子、红领巾、书包/背带）；同屏不同学生可区分。
   - 违规特征要**一眼可读**：没戴红领巾（配红领巾正确态对照）、少扣子、迟到（汗/手表/喘气）、过长头发、过长指甲。
   - 违禁品线索要**一眼可读**（不是细线）：手机（耳机线+口袋蓝光）、烟（袖口发黄+烟味涟漪）、游戏机（背包震动+按键波纹+竖拇指）、化妆品（唇色/眼线/闪粉）。
   - 课堂座位状态（走神/睡/看小说/玩手机/被抓老实）要有明显不同的姿态与表情，不能全靠「背影正常」文字。
2. 学校场景更有场景感：校门口（校门、路牌、值日台、时间/晨光）与教室（黑板、课桌、窗外、讲台视角）的背景 SVG 一并提升。
3. 硬约束：
   - **不改任何按钮/热区的几何**（坐标、尺寸、位置 0 像素变化），不改玩法/计分/教学逻辑；只改 `web/src/ui/svgArt.js` + 追加 CSS 到 `web/styles.css` 末尾（不要重排已有玩法样式；如需新类名统一 `art-` 前缀）。不要改 `web/src/core/*`、`web/src/main.js`、`web/src/ui/tutorialOverlay.js`、`web/src/audio/sfx.js`。
   - 保持 390×844 竖屏无溢出、零外部请求、零 console error。
4. 为了可测：给学生 SVG 根元素加 `data-*`（如 `data-hair="long|short|bun"`, `data-clue="phone|smoke|console|cosmetics|none"`, `data-state="..."`），并在 `tests/unit/` 加一个单测断言：不同线索/违规状态输出的 SVG 中含对应特征元素（marker 类名或 data 属性），不同发型输出不同。

## 验收（真跑，不转述）
- 写 `docs/DESIGN-NOTES-art.md`（造型/配色/可读性理由）与 `docs/SELF-REVIEW-art.md`（自己截图逐项自查：校门 3 个不同学生、违规态、线索态、课堂 4 种状态；截图别提交，放 /tmp）。
- `bash scripts/verify.sh`：单测 + Playwright E2E `--repeat-each=3` 全绿。
- 只提交并推送 `lane/v2-art`（`git push -u origin lane/v2-art`），**不要合 main**；作者 `Yuting Wang <yw4554@nyu.edu>`；工作树干净。
- 最后三行汇报：分支+sha；单测 n/n、E2E n×3 结果；美术改了什么（每点一行）。
