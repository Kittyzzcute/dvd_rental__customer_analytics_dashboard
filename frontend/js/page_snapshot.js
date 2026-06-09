// ═══════════════════════════════════════════════════════
// PAGE_SNAPSHOT.JS — Halaman Business Snapshot
// KPI position dikontrol via DOM order (top/bottom/center)
// ═══════════════════════════════════════════════════════

const PageSnapshot = {
  _data: null,

  async render(container) {
    container.innerHTML = `
      <div class="page-header">
        <div class="page-title">📊 Business Snapshot</div>
        <div class="page-sub">Top-level KPIs and trends — start here untuk memahami kondisi bisnis.</div>
      </div>
      <div id="snapshot-content"><div class="loader-spinner" style="margin:60px auto"></div></div>
    `;

    try {
      this._data = await API.snapshot();
      this.renderContent();
    } catch (e) {
      document.getElementById('snapshot-content').innerHTML = `
        <div class="callout danger">❌ Gagal load data: ${e.message}</div>`;
    }
  },

  /** Render dengan structure yang support KPI repositioning */
  renderContent() {
    if (!this._data) return;
    const data = this._data;
    const k = data.kpis;
    const overrides = k.overrides || [];
    const kpiPos = State.kpi_position || 'top';

    const kpiHtml = `
      <div class="kpi-grid kpi-section position-${kpiPos}" data-widget-id="section_kpis" id="snapshot-kpis">
        <div class="kpi-card ${overrides.includes('total_revenue') ? 'overridden' : ''}" data-widget-id="kpi_revenue">
          <div class="kpi-label">Total Revenue</div>
          <div class="kpi-value">$${this.fmt(k.total_revenue)}</div>
        </div>
        <div class="kpi-card ${overrides.includes('total_rentals') ? 'overridden' : ''}" data-widget-id="kpi_rentals">
          <div class="kpi-label">Total Rentals</div>
          <div class="kpi-value">${this.fmt(k.total_rentals)}</div>
        </div>
        <div class="kpi-card" data-widget-id="kpi_customers">
          <div class="kpi-label">Total Customers</div>
          <div class="kpi-value">${this.fmt(k.total_customers)}</div>
        </div>
        <div class="kpi-card" data-widget-id="kpi_avg_revenue">
          <div class="kpi-label">Avg / Customer</div>
          <div class="kpi-value">$${k.avg_revenue.toFixed(2)}</div>
        </div>
        <div class="kpi-card" data-widget-id="kpi_late_rate">
          <div class="kpi-label">Late Return Rate</div>
          <div class="kpi-value">${k.late_pct}%</div>
        </div>
      </div>
    `;

    const overrideNotice = overrides.length > 0
      ? `<div class="callout warning">⚙️ AI Override aktif pada: ${overrides.join(', ')}</div>` : '';

    const chartsHtml = `
      <div id="snapshot-charts">
        <span class="section-label">RENTAL VOLUME & REVENUE TREND</span>
        <div class="chart-card" data-widget-id="chart_trend">
          <div class="chart-title">Monthly Rental Activity</div>
          <div class="chart-sub">Rentals, revenue, and unique customers over time.</div>
          <div id="chart-monthly-trend" class="plotly-container"></div>
        </div>

        <div class="chart-row two-col" style="margin-top:14px">
          <div class="chart-card" data-widget-id="chart_dayofweek">
            <div class="chart-card-header">
              <div>
                <div class="chart-title">Rentals by Day of Week</div>
                <div class="chart-sub">When do customers rent most?</div>
              </div>
              <div id="dow-selector-mount"></div>
            </div>
            <div id="chart-dow" class="plotly-container"></div>
          </div>
          <div class="chart-card" data-widget-id="chart_category">
            <div class="chart-card-header">
              <div>
                <div class="chart-title">Revenue by Film Category</div>
                <div class="chart-sub">Top revenue genres.</div>
              </div>
              <div id="cat-selector-mount"></div>
            </div>
            <div id="chart-cat" class="plotly-container"></div>
          </div>
        </div>

        <div class="callout info" style="margin-top:16px">
          💡 <b>Next →</b> Buka halaman <b>Customers & Segments</b> untuk explore pelanggan di balik angka ini.
        </div>
      </div>
    `;

    // Render order based on KPI position
    let layoutHtml;
    if (kpiPos === 'bottom') {
      layoutHtml = `${overrideNotice}${chartsHtml}${kpiHtml}`;
    } else if (kpiPos === 'center') {
      // Center = di tengah charts
      layoutHtml = `
        ${overrideNotice}
        <span class="section-label">RENTAL VOLUME & REVENUE TREND</span>
        <div class="chart-card" data-widget-id="chart_trend">
          <div class="chart-title">Monthly Rental Activity</div>
          <div id="chart-monthly-trend" class="plotly-container"></div>
        </div>
        ${kpiHtml}
        <div class="chart-row two-col" style="margin-top:14px">
          <div class="chart-card" data-widget-id="chart_dayofweek">
            <div class="chart-card-header">
              <div><div class="chart-title">Rentals by Day of Week</div></div>
              <div id="dow-selector-mount"></div>
            </div>
            <div id="chart-dow" class="plotly-container"></div>
          </div>
          <div class="chart-card" data-widget-id="chart_category">
            <div class="chart-card-header">
              <div><div class="chart-title">Revenue by Film Category</div></div>
              <div id="cat-selector-mount"></div>
            </div>
            <div id="chart-cat" class="plotly-container"></div>
          </div>
        </div>`;
    } else {
      // Default: top
      layoutHtml = `${kpiHtml}${overrideNotice}${chartsHtml}`;
    }

    document.getElementById('snapshot-content').innerHTML = layoutHtml;

    // Show toast confirmation kalau KPI dipindah
    if (kpiPos !== 'top' && typeof Toast !== 'undefined') {
      console.log(`📍 KPI rendered di posisi: ${kpiPos}`);
    }

    Theme.applyVisibility();

    // Render charts
    if (data.monthly_trend?.length) {
      Charts.monthlyTrend('chart-monthly-trend', data.monthly_trend);
    }
    if (data.dayofweek?.length) {
      const dayOrder = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      const sorted = dayOrder
        .map(d => data.dayofweek.find(x => (x.day_label || '').trim() === d))
        .filter(Boolean);
      if (sorted.length) {
        if (typeof ChartTypes !== 'undefined') {
          ChartTypes.render('chart-dow', 'chart_dayofweek', sorted, 'day_label', 'rentals', 'bar');
          const mount = document.getElementById('dow-selector-mount');
          if (mount) ChartTypes.injectSelector('chart_dayofweek', mount, ['bar', 'pie', 'donut', 'line']);
        } else {
          Charts.barChartV('chart-dow', sorted, 'day_label', 'rentals');
        }
      }
    }
    if (data.categories?.length) {
      const sorted = [...data.categories].sort((a, b) => a.revenue - b.revenue);
      if (typeof ChartTypes !== 'undefined') {
        // Default ke horizontal_bar untuk category (best fit)
        const userType = ChartTypes.getType('chart_category', 'horizontal_bar');
        if (['pie', 'donut'].includes(userType)) {
          ChartTypes.render('chart-cat', 'chart_category', sorted, 'category', 'revenue', userType);
        } else if (userType === 'line') {
          ChartTypes.render('chart-cat', 'chart_category', sorted, 'category', 'revenue', 'line');
        } else {
          Charts.barChartH('chart-cat', sorted, 'revenue', 'category');
        }
        const mount = document.getElementById('cat-selector-mount');
        if (mount) ChartTypes.injectSelector('chart_category', mount, ['horizontal_bar', 'pie', 'donut', 'line']);
      } else {
        Charts.barChartH('chart-cat', sorted, 'revenue', 'category');
      }
    }

    // Enable drag-and-drop untuk semua widget di page ini
    if (typeof WidgetDnD !== 'undefined') {
      const content = document.getElementById('snapshot-content');
      if (content) {
        // Apply saved order dulu sebelum enable DnD
        WidgetDnD.applyOrder(content, 'snapshot');
        WidgetDnD.enableForContainer(content, 'snapshot');
      }
    }
  },

  fmt(n) {
    if (n == null) return '0';
    if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
    return Math.round(n).toLocaleString();
  },
};
