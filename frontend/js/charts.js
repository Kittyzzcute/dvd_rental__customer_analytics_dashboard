// ═══════════════════════════════════════════════════════
// CHARTS.JS — Plotly chart factories
// Semua chart pakai theme variables (auto-update saat tema ganti)
// ═══════════════════════════════════════════════════════

const Charts = {
  /** Get warna dari CSS variables (theme-aware) */
  getColors() {
    const styles = getComputedStyle(document.documentElement);
    return {
      accent:  styles.getPropertyValue('--accent').trim()  || '#2563eb',
      accent2: styles.getPropertyValue('--accent-2').trim() || '#3b82f6',
      success: styles.getPropertyValue('--success').trim() || '#22c55e',
      warning: styles.getPropertyValue('--warning').trim() || '#f59e0b',
      danger:  styles.getPropertyValue('--danger').trim()  || '#ef4444',
      text:    styles.getPropertyValue('--text-main').trim() || '#111827',
      muted:   styles.getPropertyValue('--text-muted').trim() || '#6b7280',
      border:  styles.getPropertyValue('--border').trim() || '#e5e7eb',
      bg:      styles.getPropertyValue('--card-bg').trim() || '#ffffff',
    };
  },

  baseLayout() {
    const c = this.getColors();
    return {
      plot_bgcolor: c.bg,
      paper_bgcolor: c.bg,
      font: { family: 'Inter', size: 12, color: c.text },
      margin: { l: 50, r: 20, t: 30, b: 40 },
      legend: { orientation: 'h', y: 1.1, x: 0, font: { size: 11 } },
      xaxis: { gridcolor: c.border, linecolor: c.border, zeroline: false, color: c.muted },
      yaxis: { gridcolor: c.border, linecolor: c.border, zeroline: false, color: c.muted },
    };
  },

  config() {
    return { displayModeBar: false, responsive: true };
  },

  /** Convert hex to rgba dengan alpha */
  hexToRgba(hex, alpha = 1) {
    if (!hex || !hex.startsWith('#')) return `rgba(37,99,235,${alpha})`;
    const h = hex.replace('#', '');
    const r = parseInt(h.substring(0, 2), 16);
    const g = parseInt(h.substring(2, 4), 16);
    const b = parseInt(h.substring(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  },

  /** Trend line chart dengan multiple Y axis */
  monthlyTrend(elId, data) {
    const c = this.getColors();
    const traces = [
      {
        x: data.map(d => d.month),
        y: data.map(d => d.rentals),
        name: 'Rentals',
        type: 'scatter',
        mode: 'lines+markers',
        line: { color: c.accent, width: 2.5 },
        marker: { size: 6 },
      },
      {
        x: data.map(d => d.month),
        y: data.map(d => d.revenue),
        name: 'Revenue ($)',
        type: 'scatter',
        mode: 'lines+markers',
        line: { color: c.success, width: 2.5, dash: 'dot' },
        marker: { size: 6 },
        yaxis: 'y2',
      },
    ];
    const layout = {
      ...this.baseLayout(),
      yaxis:  { ...this.baseLayout().yaxis, title: 'Rentals' },
      yaxis2: {
        title: 'Revenue ($)',
        overlaying: 'y',
        side: 'right',
        gridcolor: 'transparent',
        color: c.muted,
      },
      height: 320,
    };
    Plotly.newPlot(elId, traces, layout, this.config());
  },

  /** Bar chart horizontal */
  barChartH(elId, data, xKey, yKey, color = null) {
    const c = this.getColors();
    color = color || c.accent;
    const trace = {
      x: data.map(d => d[xKey]),
      y: data.map(d => d[yKey]),
      type: 'bar',
      orientation: 'h',
      marker: { color },
      text: data.map(d => Math.round(d[xKey]).toLocaleString()),
      textposition: 'outside',
    };
    const layout = { ...this.baseLayout(), height: 280 };
    Plotly.newPlot(elId, [trace], layout, this.config());
  },

  /** Bar chart vertical */
  barChartV(elId, data, xKey, yKey, color = null) {
    const c = this.getColors();
    color = color || c.accent;
    const trace = {
      x: data.map(d => d[xKey]),
      y: data.map(d => d[yKey]),
      type: 'bar',
      marker: { color },
      text: data.map(d => Math.round(d[yKey]).toLocaleString()),
      textposition: 'outside',
    };
    const layout = { ...this.baseLayout(), height: 280 };
    Plotly.newPlot(elId, [trace], layout, this.config());
  },

  /** Donut chart */
  donut(elId, labels, values, colors = null) {
    const c = this.getColors();
    colors = colors || [c.danger, c.success];
    const trace = {
      labels, values,
      type: 'pie',
      hole: 0.6,
      marker: { colors },
      textinfo: 'label+percent',
    };
    const layout = {
      ...this.baseLayout(),
      height: 260,
      showlegend: false,
    };
    Plotly.newPlot(elId, [trace], layout, this.config());
  },

  /** Forecast chart: history + prediction + confidence band */
  forecast(elId, history, forecast, color = null) {
    const c = this.getColors();
    color = color || c.accent;
    const fillColor = this.hexToRgba(color, 0.15);

    const lastDate = history.dates[history.dates.length - 1];
    const lastVal = history.values[history.values.length - 1];
    const bridgeDates = [lastDate, ...forecast.dates];
    const bridgeMean  = [lastVal, ...forecast.mean];
    const bridgeUpper = [lastVal, ...forecast.upper];
    const bridgeLower = [lastVal, ...forecast.lower];

    const traces = [
      // Historical
      {
        x: history.dates,
        y: history.values,
        name: 'Historical',
        type: 'scatter',
        mode: 'lines+markers',
        line: { color, width: 2.5 },
        marker: { size: 6 },
      },
      // Confidence band (filled)
      {
        x: [...bridgeDates, ...bridgeDates.slice().reverse()],
        y: [...bridgeUpper, ...bridgeLower.slice().reverse()],
        fill: 'toself',
        fillcolor: fillColor,
        line: { color: 'rgba(0,0,0,0)' },
        name: '80% confidence',
        hoverinfo: 'skip',
      },
      // Forecast (dashed)
      {
        x: bridgeDates,
        y: bridgeMean,
        name: 'Forecast (Attention)',
        type: 'scatter',
        mode: 'lines+markers',
        line: { color, width: 2.5, dash: 'dash' },
        marker: { size: 7, symbol: 'diamond' },
      },
    ];

    const layout = {
      ...this.baseLayout(),
      height: 320,
      shapes: [{
        type: 'line',
        x0: lastDate, x1: lastDate,
        y0: 0, y1: 1, yref: 'paper',
        line: { color: c.muted, width: 1, dash: 'dot' },
      }],
      annotations: [{
        x: lastDate, y: 1, yref: 'paper',
        text: 'sekarang',
        showarrow: false,
        font: { size: 11, color: c.muted },
        xshift: 30,
      }],
    };
    Plotly.newPlot(elId, traces, layout, this.config());
  },

  /** Re-render semua chart yang ada di page (saat tema ganti) */
  rerenderAll() {
    document.querySelectorAll('.plotly-container').forEach(el => {
      // Trigger relayout dengan colors baru
      const newColors = this.getColors();
      try {
        Plotly.relayout(el, {
          'plot_bgcolor': newColors.bg,
          'paper_bgcolor': newColors.bg,
          'font.color': newColors.text,
          'xaxis.gridcolor': newColors.border,
          'yaxis.gridcolor': newColors.border,
          'xaxis.linecolor': newColors.border,
          'yaxis.linecolor': newColors.border,
        });
      } catch (e) {}
    });
  },
};
