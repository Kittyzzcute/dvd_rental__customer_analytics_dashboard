// ═══════════════════════════════════════════════════════
// PAGE_FORECASTING.JS — Halaman AI Forecasting
// ═══════════════════════════════════════════════════════

const PageForecasting = {
  currentHorizon: 3,
  
  async render(container) {
    container.innerHTML = `
      <div class="page-header">
        <div class="page-title">🔭 AI Forecasting</div>
        <div class="page-sub">Attention-based time series forecast · Prediksi 3 bulan ke depan.</div>
      </div>

      <div class="forecast-controls">
        <label class="forecast-control-label">Forecast horizon:</label>
        <div class="horizon-buttons">
          <button class="horizon-btn ${this.currentHorizon === 3 ? 'active' : ''}" data-h="3">3 bulan</button>
          <button class="horizon-btn ${this.currentHorizon === 6 ? 'active' : ''}" data-h="6">6 bulan</button>
          <button class="horizon-btn ${this.currentHorizon === 9 ? 'active' : ''}" data-h="9">9 bulan</button>
          <button class="horizon-btn ${this.currentHorizon === 12 ? 'active' : ''}" data-h="12">12 bulan</button>
        </div>
      </div>

      <details style="margin-bottom:14px;background:var(--card-bg);border:1px solid var(--border);
                      border-radius:8px;padding:10px 14px">
        <summary style="cursor:pointer;font-weight:600;font-size:0.86rem">
          ℹ️ Tentang model Attention-Trend Hybrid
        </summary>
        <div style="margin-top:10px;font-size:0.84rem;line-height:1.6;color:var(--text-main)">
          Custom forecasting model yang mengadopsi prinsip <b>self-attention</b> dari paper
          <i>"Attention Is All You Need"</i> (Vaswani et al. 2017), dikombinasikan dengan
          polynomial trend extrapolation.
          <br><br>
          <b>Arsitektur:</b><br>
          <b>1.</b> Attention Layer — Setiap titik historis jadi token. Bobotnya dihitung dari
          positional encoding (exponential decay) × pattern similarity, lalu di-softmax.<br>
          <b>2.</b> Trend Layer — Polynomial regression (degree 2) untuk capture momentum.<br>
          <b>3.</b> Adaptive Fusion — Bobot kombinasi tergantung trend R² (kalau trend kuat,
          trend dominan; kalau lemah, attention mengambil alih).<br>
          <b>4.</b> Confidence Band — 1.5 × std dari residual training.
        </div>
      </details>

      <div id="forecast-content"><div class="loader-spinner" style="margin:60px auto"></div></div>
    `;

    try {
      const data = await API.forecasting(this.currentHorizon);
      this.renderContent(data.results);
      this.wireHorizonButtons();
    } catch (e) {
      document.getElementById('forecast-content').innerHTML = `
        <div class="callout danger">❌ Error: ${e.message}</div>`;
    }
  },

  wireHorizonButtons() {
    document.querySelectorAll('.horizon-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const h = parseInt(btn.getAttribute('data-h'));
        if (h === this.currentHorizon) return;
        this.currentHorizon = h;
        // Show loading
        document.getElementById('forecast-content').innerHTML = 
          `<div class="loader-spinner" style="margin:60px auto"></div>
           <div style="text-align:center;color:var(--text-muted);margin-top:10px">
             Computing ${h}-month forecast with attention mechanism...
           </div>`;
        try {
          const data = await API.forecasting(h);
          this.renderContent(data.results);
          // Update button states
          document.querySelectorAll('.horizon-btn').forEach(b => 
            b.classList.toggle('active', parseInt(b.getAttribute('data-h')) === h));
          if (typeof Toast !== 'undefined') {
            Toast.show(`📊 Forecast extended to ${h} months`, 'success');
          }
        } catch (e) {
          document.getElementById('forecast-content').innerHTML = 
            `<div class="callout danger">❌ Error: ${e.message}</div>`;
        }
      });
    });
  },

  renderContent(results) {
    const COLORS = {
      revenue:     '#2563eb',
      n_rentals:   '#10b981',
      n_customers: '#f59e0b',
    };

    const valid = Object.entries(results).filter(([k, v]) => !v.error);
    if (valid.length === 0) {
      const errorList = Object.entries(results).map(([k, v]) =>
        v.error ? `<li>${k}: ${v.error}</li>` : '').join('');
      document.getElementById('forecast-content').innerHTML = `
        <div class="callout danger">
          <b>Forecast gagal:</b><ul style="margin:6px 0 0 20px">${errorList}</ul>
        </div>`;
      return;
    }

    // KPI cards
    const kpiHtml = valid.map(([key, r]) => {
      const fc = r.forecast;
      const last = fc.last_actual_val;
      const next = fc.mean[0];
      const change = last ? ((next - last) / last * 100) : 0;
      const arrow = change >= 0 ? '↑' : '↓';
      const isRev = r.label.includes('$');
      const fmt = v => isRev ? `$${Math.round(v).toLocaleString()}` : Math.round(v).toLocaleString();

      return `
        <div class="kpi-card" data-widget-id="fc_kpi_${key}" style="border-left:4px solid ${COLORS[key]}">
          <div class="kpi-label">${r.icon} ${r.label}</div>
          <div class="kpi-value">${fmt(next)}</div>
          <div class="kpi-delta ${change >= 0 ? 'up' : 'down'}">
            ${arrow} ${Math.abs(change).toFixed(1)}% from last month
          </div>
          <div style="font-size:0.7rem;color:var(--text-muted);margin-top:2px">
            Prediksi bulan depan · Attention-based
          </div>
        </div>`;
    }).join('');

    // Forecast charts (1 per metric)
    const chartHtml = valid.map(([key, r], i) => `
      <div class="chart-card" data-widget-id="fc_chart_${key}" style="margin-bottom:14px">
        <div class="chart-title">${r.icon} ${r.label}</div>
        <div class="chart-sub">
          Attention-Trend Hybrid · ${r.history.dates.length} bulan historis →
          prediksi ${r.forecast.dates.length} bulan
        </div>
        <div id="chart-fc-${i}" class="plotly-container"></div>
        ${r.metrics.mape !== null ? `
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:10px;
                      padding-top:10px;border-top:1px solid var(--border)">
            <div>
              <div style="font-size:0.7rem;color:var(--text-muted);font-weight:600;
                          text-transform:uppercase;letter-spacing:.04em">MAPE (error %)</div>
              <div style="font-size:1.05rem;font-weight:700;color:var(--text-main)">${r.metrics.mape}%</div>
            </div>
            <div>
              <div style="font-size:0.7rem;color:var(--text-muted);font-weight:600;
                          text-transform:uppercase;letter-spacing:.04em">RMSE</div>
              <div style="font-size:1.05rem;font-weight:700;color:var(--text-main)">${Math.round(r.metrics.rmse).toLocaleString()}</div>
            </div>
            <div>
              <div style="font-size:0.7rem;color:var(--text-muted);font-weight:600;
                          text-transform:uppercase;letter-spacing:.04em">Trend R²</div>
              <div style="font-size:1.05rem;font-weight:700;color:var(--text-main)">${r.forecast.r2 || '—'}</div>
            </div>
          </div>` : ''}
      </div>
    `).join('');

    // Forecast table
    const rows = [];
    valid.forEach(([key, r]) => {
      const fc = r.forecast;
      const isRev = r.label.includes('$');
      const fmt = v => isRev ? `$${Math.round(v).toLocaleString()}` : Math.round(v).toLocaleString();
      fc.dates.forEach((d, i) => {
        rows.push(`
          <tr>
            <td>${d}</td>
            <td>${r.icon} ${r.label}</td>
            <td><b>${fmt(fc.mean[i])}</b></td>
            <td>${fmt(fc.lower[i])}</td>
            <td>${fmt(fc.upper[i])}</td>
            <td>Attention-Trend</td>
          </tr>`);
      });
    });

    document.getElementById('forecast-content').innerHTML = `
      <span class="section-label">PREDIKSI BULAN DEPAN</span>
      <div class="kpi-grid" data-widget-id="fc_kpi_grid">${kpiHtml}</div>

      <span class="section-label" style="margin-top:18px">FORECAST CHARTS</span>
      <div class="callout info">
        Garis solid = data historis · Garis putus-putus = prediksi · Area transparan = 80% confidence band
      </div>
      ${chartHtml}

      <span class="section-label" style="margin-top:18px">FORECAST TABLE</span>
      <div class="table-wrap" data-widget-id="fc_table_detail">
        <table class="dtable">
          <thead><tr>
            <th>Bulan</th><th>Metrik</th><th>Prediksi</th>
            <th>Lower 80%</th><th>Upper 80%</th><th>Model</th>
          </tr></thead>
          <tbody>${rows.join('')}</tbody>
        </table>
      </div>

      <div class="callout info" style="margin-top:14px">
        💡 Klik bubble Aria untuk minta analisis bisnis dari hasil forecast ini!
      </div>
    `;

    // Render charts setelah DOM ready
    requestAnimationFrame(() => {
      valid.forEach(([key, r], i) => {
        Charts.forecast(`chart-fc-${i}`, r.history, r.forecast, COLORS[key]);
      });
    });
  },
};
