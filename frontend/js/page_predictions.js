// ═══════════════════════════════════════════════════════
// PAGE_PREDICTIONS.JS — Halaman Predictions & Risk
// ═══════════════════════════════════════════════════════

const PagePredictions = {
  async render(container) {
    container.innerHTML = `
      <div class="page-header">
        <div class="page-title">🔮 Predictions & Risk</div>
        <div class="page-sub">Forecast customer behavior with ML models · 3 prediction types.</div>
      </div>
      <div id="pred-content"><div class="loader-spinner" style="margin:60px auto"></div></div>
    `;

    try {
      const data = await API.predictions();
      this.renderContent(data);
    } catch (e) {
      document.getElementById('pred-content').innerHTML = `
        <div class="callout danger">❌ Error: ${e.message}</div>`;
    }
  },

  renderContent(data) {
    const s = data.summary;

    const topRiskRows = data.top_risk.map(c => `
      <tr>
        <td>#${c.customer_id}</td>
        <td><b>${c.full_name}</b></td>
        <td>${c.country}</td>
        <td>${c.total_rentals}</td>
        <td>${c.late_return_count}</td>
        <td>${(c.late_return_rate * 100).toFixed(1)}%</td>
        <td>$${Number(c.total_spending).toFixed(0)}</td>
        <td><span class="badge badge-${c.rfm_segment.replace(' ', '')}">${c.rfm_segment}</span></td>
        <td><b style="color:var(--danger)">${Number(c.risk_score).toFixed(3)}</b></td>
      </tr>`).join('');

    const topChurnRows = data.top_churn.map(c => `
      <tr>
        <td>#${c.customer_id}</td>
        <td><b>${c.full_name}</b></td>
        <td>${c.country}</td>
        <td><span class="badge badge-${c.rfm_segment.replace(' ', '')}">${c.rfm_segment}</span></td>
        <td>${c.days_since_last_rental}d</td>
        <td>$${Number(c.total_spending).toFixed(0)}</td>
        <td><b style="color:var(--danger)">${Number(c.churn_score).toFixed(3)}</b></td>
      </tr>`).join('');

    const modelRows = data.models.map(m => `
      <tr>
        <td><b>${m.name}</b></td>
        <td>${m.features}</td>
        <td>${(m.accuracy * 100).toFixed(1)}%</td>
        <td>${m.auc.toFixed(3)}</td>
        <td>${m.f1.toFixed(3)}</td>
      </tr>`).join('');

    document.getElementById('pred-content').innerHTML = `
      <div class="callout warning">
        <b>${s.high_risk_count.toLocaleString()}</b> customers (${s.high_risk_pct}%) saat ini high-risk.
        Overall late return rate: <b>${s.late_pct}%</b>.
      </div>

      <span class="section-label">RISK SPLIT</span>
      <div class="chart-row two-col">
        <div class="chart-card" data-widget-id="pred_chart_risk_pie">
          <div class="chart-title">High Risk vs Low Risk</div>
          <div id="chart-risk-pie" class="plotly-container"></div>
        </div>
        <div class="chart-card" data-widget-id="pred_predict_form">
          <div class="chart-title">Predict Risk for Customer</div>
          <div class="chart-sub">Pilih customer untuk dapatkan ML prediction.</div>
          <div style="display:flex;gap:8px;margin-top:8px">
            <input type="number" id="predict-cid" placeholder="Customer ID (e.g. 5)" style="flex:1">
            <button class="btn" onclick="PagePredictions.predict()">⚠️ Assess</button>
          </div>
          <div id="predict-result" style="margin-top:12px"></div>
        </div>
      </div>

      <span class="section-label">TOP 10 HIGHEST-RISK CUSTOMERS</span>
      <div class="table-wrap" data-widget-id="pred_table_top_risk">
        <table class="dtable">
          <thead><tr>
            <th>ID</th><th>Name</th><th>Country</th><th>Rentals</th><th>Late</th>
            <th>Late %</th><th>Spending</th><th>Segment</th><th>Risk Score</th>
          </tr></thead>
          <tbody>${topRiskRows}</tbody>
        </table>
      </div>

      <span class="section-label">TOP 10 CHURN CANDIDATES</span>
      <div class="table-wrap" data-widget-id="pred_table_churn">
        <table class="dtable">
          <thead><tr>
            <th>ID</th><th>Name</th><th>Country</th><th>Segment</th>
            <th>Days Inactive</th><th>Spending</th><th>Churn Score</th>
          </tr></thead>
          <tbody>${topChurnRows}</tbody>
        </table>
      </div>

      <span class="section-label">ML MODEL PERFORMANCE</span>
      <div class="table-wrap" data-widget-id="pred_table_models">
        <table class="dtable">
          <thead><tr><th>Model</th><th>Features</th><th>Accuracy</th><th>AUC</th><th>F1</th></tr></thead>
          <tbody>${modelRows}</tbody>
        </table>
      </div>
    `;

    // Donut chart
    Charts.donut('chart-risk-pie',
      ['High Risk', 'Low Risk'],
      [s.high_risk_count, s.low_risk_count],
      ['#ef4444', '#22c55e']);
  },

  async predict() {
    const cid = parseInt(document.getElementById('predict-cid').value);
    const resEl = document.getElementById('predict-result');
    if (!cid) {
      resEl.innerHTML = '<div class="callout danger">Masukkan customer ID</div>';
      return;
    }
    resEl.innerHTML = '<div class="loader-spinner" style="margin:20px auto"></div>';

    try {
      const r = await API.predictRisk(cid);
      const color = r.predicted_risk ? '#ef4444' : '#22c55e';
      const icon = r.predicted_risk ? '⚠️' : '✅';
      const label = r.predicted_risk ? 'High Risk' : 'Low Risk';

      const contribsHtml = Object.entries(r.contributions)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([k, v]) => `
          <div style="display:flex;justify-content:space-between;font-size:0.78rem;margin:3px 0">
            <span>${k}</span><b>${v}%</b>
          </div>`).join('');

      resEl.innerHTML = `
        <div style="border:2px solid ${color};border-radius:10px;padding:14px;background:${color}15">
          <div style="text-align:center;margin-bottom:10px">
            <div style="font-size:1.8rem">${icon}</div>
            <div style="font-weight:700;color:${color};font-size:1rem">${label}</div>
            <div style="font-size:1.6rem;font-weight:800;color:${color}">${r.probability}%</div>
            <div style="font-size:0.74rem;color:var(--text-muted)">probability · ${r.customer_name}</div>
          </div>
          <div style="border-top:1px solid var(--border);padding-top:8px">
            <div style="font-size:0.72rem;color:var(--text-muted);font-weight:600;margin-bottom:4px">
              TOP CONTRIBUTING FACTORS
            </div>
            ${contribsHtml}
          </div>
        </div>
      `;
    } catch (e) {
      resEl.innerHTML = `<div class="callout danger">${e.message}</div>`;
    }
  },
};
