export function renderSettlementView(
  container,
  settlement,
  { hasNextLevel, nextLevelLabel, onNextLevel, onReplayLevel, onHome }
) {
  const starStr =
    '★'.repeat(settlement.stars) + '☆'.repeat(Math.max(0, 3 - settlement.stars));

  const breakdownRows = (settlement.phaseResults || [])
    .map((p) => {
      if (p.type === 'gate') {
        return `
          <div class="report-row">
            <div>
              <div class="report-row-title">${p.label}</div>
              <div class="report-row-sub">判对 ${p.correctCount} · 漏放 ${p.missedCount} · 错拦 ${p.wrongBlockCount} · 搜中 ${p.searchHitCount || 0} · 最高连击 ${p.maxCombo}</div>
            </div>
            <div class="report-row-score">${p.score}/${p.maxScore}</div>
          </div>
        `;
      }
      return `
        <div class="report-row">
          <div>
            <div class="report-row-title">${p.label}</div>
            <div class="report-row-sub">板书 ${p.progress}%${p.completedLesson ? ' ✓' : ' (未完)'} · 抓捕 ${p.catchesTotal} · 脱逃 ${p.escapesTotal || 0} · 惯犯 ${p.repeatOffendersCount}</div>
          </div>
          <div class="report-row-score">${p.score}/${p.maxScore}</div>
        </div>
      `;
    })
    .join('');

  const scoreTipRow =
    settlement.type === 'classroom'
      ? `<div class="report-score-tip">计分规则：写满板书 +45 分 · 抓作弊 +8~18 分/人 · 脱逃扣 1~4 分 · 满 60 分过关</div>`
      : `<div class="report-score-tip">计分规则：基础 40 分 · 判对 +10×连击 · 搜中 +10 / 搜空 -8 · 错拦 -15</div>`;

  container.innerHTML = `
    <div
      class="settlement-screen"
      data-testid="settlement-screen"
      data-level-id="${settlement.levelId || ''}"
      data-passed="${settlement.passed ? 'true' : 'false'}"
      data-score="${settlement.totalScore}"
      data-stars="${settlement.stars}"
    >
      <div class="report-card">
        <div class="report-header">
          <div class="report-day" data-testid="settlement-title">${settlement.label || `第 ${settlement.levelNumber} 关结算`}</div>
          <div class="report-badge ${settlement.passed ? 'badge-pass' : 'badge-fail'}" data-testid="settlement-result">
            ${settlement.passed ? '过关' : '未过关'}
          </div>
        </div>

        <div class="report-score-block">
          <div class="report-score" data-testid="settlement-score">${settlement.totalScore}<span>/${settlement.maxScore}</span></div>
          <div class="report-stars" data-testid="settlement-stars">${starStr}</div>
          <div class="report-grade" data-testid="settlement-grade">${settlement.gradeLabel}</div>
          <div class="report-passline">本关过关线：${settlement.passLine} 分（★60 / ★★80 / ★★★95）</div>
          ${
            settlement.failReason
              ? `<div class="report-fail-reason" data-testid="settlement-fail-reason">${settlement.failReason}</div>`
              : ''
          }
        </div>

        <div class="report-breakdown">
          ${breakdownRows || '<div class="report-row-sub">已完成本关评分评定</div>'}
          ${scoreTipRow}
        </div>

        <div class="report-actions">
          ${
            settlement.passed && hasNextLevel
              ? `<button type="button" class="action-btn btn-primary" data-testid="btn-next-level">进入下一关：${nextLevelLabel || ''}</button>`
              : ''
          }
          <button type="button" class="action-btn btn-secondary" data-testid="btn-replay-level">重玩本关</button>
          <button type="button" class="action-btn btn-ghost" data-testid="btn-go-home">返回关卡列表</button>
        </div>
      </div>
    </div>
  `;

  container.querySelector('[data-testid="btn-next-level"]')?.addEventListener('click', onNextLevel);
  container.querySelector('[data-testid="btn-replay-level"]')?.addEventListener('click', onReplayLevel);
  container.querySelector('[data-testid="btn-go-home"]')?.addEventListener('click', onHome);
}
