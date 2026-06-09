// ═══════════════════════════════════════════════════════
// PAGE_OPPORTUNITIES.JS — Halaman Growth Opportunities
// ═══════════════════════════════════════════════════════

const PageOpportunities = {
  async render(container) {
    container.innerHTML = `
      <div class="page-header">
        <div class="page-title">💡 Growth Opportunities</div>
        <div class="page-sub">Strategi actionable untuk grow revenue, retain customers, dan re-engage lost users.</div>
      </div>
      <div id="opp-content"><div class="loader-spinner" style="margin:60px auto"></div></div>
    `;

    try {
      const data = await API.opportunities();
      this.renderContent(data);
    } catch (e) {
      document.getElementById('opp-content').innerHTML = `
        <div class="callout danger">❌ Error: ${e.message}</div>`;
    }
  },

  renderContent(data) {
    const top5 = (data.top_bundles || []).slice(0, 5);
    const c = Charts.getColors();

    const bundleHtml = top5.map((p, idx) => `
      <div class="kpi-card" data-widget-id="opp_bundle_${idx}" style="text-align:center">
        <div style="font-size:1.05rem">📦</div>
        <div style="font-weight:600;font-size:0.78rem;color:var(--accent);margin-top:4px;line-height:1.3">
          ${p.g1}<br>+<br>${p.g2}
        </div>
        <div style="font-size:1.1rem;font-weight:800;color:var(--accent);margin-top:6px">
          ${p.n.toLocaleString()}
        </div>
        <div style="font-size:0.7rem;color:var(--text-muted)">customers share both</div>
      </div>
    `).join('');

    const top1 = top5[0] || { g1: '—', g2: '—', n: 0 };

    document.getElementById('opp-content').innerHTML = `
      <span class="section-label">OPPORTUNITY 1 — BUNDLE PROMOTIONS</span>
      <div class="chart-title">Top 5 Bundle Pairs</div>
      <div class="chart-sub">Genre yang sering disewa bersamaan oleh customer yang sama.</div>
      <div class="kpi-grid" data-widget-id="opp_bundles_grid" style="margin-top:8px">${bundleHtml}</div>
      <div class="callout success">
        <b>Action:</b> Launch 2+1 combo deal untuk <b>${top1.g1} + ${top1.g2}</b>
        (${top1.n.toLocaleString()} customer share both genres).
      </div>

      <span class="section-label">OPPORTUNITY 2 — RE-ENGAGEMENT</span>
      <div class="chart-row two-col">
        <div class="chart-card" data-widget-id="opp_chart_recency">
          <div class="chart-title">Avg Days Since Last Rental per Segment</div>
          <div class="chart-sub">Lebih lama = lebih urgent untuk re-engage.</div>
          <div id="chart-recency" class="plotly-container"></div>
        </div>
        <div class="chart-card" data-widget-id="opp_chart_spending">
          <div class="chart-title">Avg Spending per Segment</div>
          <div class="chart-sub">Revenue potential per customer.</div>
          <div id="chart-spending" class="plotly-container"></div>
        </div>
      </div>

      <span class="section-label">ACTION RECOMMENDATIONS</span>
      <div class="kpi-grid" data-widget-id="opp_actions_grid">
        <div class="kpi-card" data-widget-id="opp_action_champions">
          <div style="font-size:1.05rem">🏆</div>
          <div style="font-weight:700;margin-top:3px">Reward Champions</div>
          <div style="font-size:0.78rem;color:var(--text-muted);margin-top:4px">
            VIP early access, loyalty card, exclusive previews.
          </div>
        </div>
        <div class="kpi-card" data-widget-id="opp_action_atrisk">
          <div style="font-size:1.05rem">⚠️</div>
          <div style="font-weight:700;margin-top:3px">Re-engage At-Risk</div>
          <div style="font-size:0.78rem;color:var(--text-muted);margin-top:4px">
            "We miss you — 15% off next rental." Personalisasi by genre.
          </div>
        </div>
        <div class="kpi-card" data-widget-id="opp_action_lost">
          <div style="font-size:1.05rem">💤</div>
          <div style="font-weight:700;margin-top:3px">Win Back Lost</div>
          <div style="font-size:0.78rem;color:var(--text-muted);margin-top:4px">
            Bold offer: 1 free rental. Fokus past high-spenders dulu.
          </div>
        </div>
      </div>

      <div class="callout info" style="margin-top:14px">
        💡 <b>Next →</b> Buka <b>Predictions & Risk</b> untuk forecast individual customer behavior.
      </div>
    `;

    // Render charts
    const segColors = {
      Champions: '#f59e0b',
      Loyal:     '#3b82f6',
      'At Risk': '#ef4444',
      Lost:      '#94a3b8',
    };

    if (data.segment_recency?.length) {
      const sorted = [...data.segment_recency].sort((a, b) => b.avg_days - a.avg_days);
      Plotly.newPlot('chart-recency', [{
        x: sorted.map(d => d.rfm_segment),
        y: sorted.map(d => d.avg_days),
        type: 'bar',
        marker: { color: sorted.map(d => segColors[d.rfm_segment] || c.accent) },
        text: sorted.map(d => Math.round(d.avg_days) + 'd'),
        textposition: 'outside',
      }], { ...Charts.baseLayout(), height: 280 }, Charts.config());
    }

    if (data.segment_spending?.length) {
      const sorted = [...data.segment_spending].sort((a, b) => b.avg_spending - a.avg_spending);
      Plotly.newPlot('chart-spending', [{
        x: sorted.map(d => d.rfm_segment),
        y: sorted.map(d => d.avg_spending),
        type: 'bar',
        marker: { color: sorted.map(d => segColors[d.rfm_segment] || c.accent) },
        text: sorted.map(d => '$' + d.avg_spending.toFixed(0)),
        textposition: 'outside',
      }], { ...Charts.baseLayout(), height: 280 }, Charts.config());
    }
  },
};
