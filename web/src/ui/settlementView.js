export function renderSettlementView(
  container,
  settlement,
  { hasNextDay, onNextDay, onReplayDay, onHome }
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
              <div class="report-row-sub">正确 ${p.correctCount} · 漏放 ${p.missedCount} · 错拦 ${p.wrongBlockCount} · 最高连击 ${p.maxCombo}</div>
            </div>
            <div class="report-row-score">${p.score}/${p.maxScore}</div>
          </div>
        `;
      }
      return `
        <div class="report-row">
          <div>
            <div class="report-row-title">${p.label}</div>
            <div class="report-row-sub">进度 ${p.progress}%${p.completedLesson ? ' ✓' : ' (未完)'} · 抓捕 ${p.catchesTotal} · 惯犯 ${p.repeatOffendersCount}</div>
          </div>
          <div class="report-row-score">${p.score}/${p.maxScore}</div>
        </div>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="settlement-screen" data-testid="settlement-screen" data-passed="${settlement.passed ? 'true' : 'false'}" data-score="${settlement.totalScore}" data-stars="${settlement.stars}">
      <div class="report-card">
        <div class="report-header">
          <div class="report-day">第 ${settlement.dayNumber} 天（${settlement.weekday}）值日总结</div>
          <div class="report-badge ${settlement.passed ? 'badge-pass' : 'badge-fail'}" data-testid="settlement-result">
            ${settlement.passed ? '过关' : '未过关'}
          </div>
        </div>

        <div class="report-score-block">
          <div class="report-score" data-testid="settlement-score">${settlement.totalScore}<span>/${settlement.maxScore}</span></div>
          <div class="report-stars" data-testid="settlement-stars">${starStr}</div>
          <div class="report-grade" data-testid="settlement-grade">${settlement.gradeLabel}</div>
          <div class="report-passline">过关线：${settlement.passLine} 分（★60 / ★★80 / ★★★95）</div>
          ${
            settlement.failReason
              ? `<div class="report-fail-reason" data-testid="settlement-fail-reason">${settlement.failReason}</div>`
              : ''
          }
        </div>

        <div class="report-breakdown">
          ${breakdownRows || '<div class="report-row-sub">已完成今日值日评定</div>'}
        </div>

        <div class="report-actions">
          ${
            settlement.passed && hasNextDay
              ? `<button type="button" class="action-btn btn-primary" data-testid="btn-next-day">进入第 ${settlement.dayNumber + 1} 天</button>`
              : ''
          }
          <button type="button" class="action-btn btn-secondary" data-testid="btn-replay-day">重玩今天</button>
          <button type="button" class="action-btn btn-ghost" data-testid="btn-go-home">返回主页</button>
        </div>
      </div>
    </div>
  `;

  container.querySelector('[data-testid="btn-next-day"]')?.addEventListener('click', onNextDay);
  container.querySelector('[data-testid="btn-replay-day"]')?.addEventListener('click', onReplayDay);
  container.querySelector('[data-testid="btn-go-home"]')?.addEventListener('click', onHome);
}
