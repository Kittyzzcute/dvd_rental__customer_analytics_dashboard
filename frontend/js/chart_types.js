// ═══════════════════════════════════════════════════════
// CHART_TYPES.JS — Chart type switcher
// User bisa ganti chart type via dropdown atau via AI command
// ═══════════════════════════════════════════════════════

const ChartTypes = {
  // Mapping chart_id → current type (loaded dari State.widget_positions)
  preferences: {},

  init() {
    // Load preferences dari state
    this.preferences = (State.widget_positions || {}).chart_types || {};
  },

  /**
   * Get current type untuk chart tertentu (default kalau belum di-set)
   */
  getType(chartId, defaultType = 'bar') {
    return this.preferences[chartId] || defaultType;
  },

  /**
   * Set chart type, persist ke state, lalu re-render page
   */
  async setType(chartId, newType) {
    this.preferences[chartId] = newType;
    const positions = { ...(State.widget_positions || {}) };
    positions.chart_types = this.preferences;
    await State.set('widget_positions', positions);

    // Re-render current page supaya chart pakai type baru
    if (typeof Router !== 'undefined') {
      await Router.render(State.current_page);
    }

    if (typeof Toast !== 'undefined') {
      Toast.show(`Chart "${chartId}" → ${newType}`, 'success');
    }
  },

  /**
   * Inject dropdown ke chart card
   */
  injectSelector(chartId, container, allowedTypes = ['bar', 'pie', 'donut', 'line']) {
    const current = this.getType(chartId);
    const select = document.createElement('select');
    select.className = 'chart-type-selector';
    select.title = 'Ganti tipe chart';

    const labels = {
      'bar': '📊 Bar',
      'pie': '🥧 Pie',
      'donut': '🍩 Donut',
      'line': '📈 Line',
      'horizontal_bar': '📊 H-Bar',
    };

    allowedTypes.forEach(t => {
      const opt = document.createElement('option');
      opt.value = t;
      opt.textContent = labels[t] || t;
      if (t === current) opt.selected = true;
      select.appendChild(opt);
    });

    select.addEventListener('change', (e) => {
      this.setType(chartId, e.target.value);
    });

    container.appendChild(select);
  },

  /**
   * Universal renderer — pilih chart type berdasarkan preference
   */
  render(elId, chartId, data, xKey, yKey, defaultType = 'bar', color = null) {
    const type = this.getType(chartId, defaultType);
    const c = Charts.getColors();
    color = color || c.accent;

    if (type === 'pie' || type === 'donut') {
      const labels = data.map(d => d[xKey]);
      const values = data.map(d => d[yKey]);
      const trace = {
        labels, values,
        type: 'pie',
        hole: type === 'donut' ? 0.5 : 0,
        marker: {
          colors: [c.accent, c.success, c.warning, c.danger,
                   c.accent2, '#a78bfa', '#06b6d4', '#f97316', '#ec4899'],
        },
        textinfo: 'label+percent',
      };
      Plotly.newPlot(elId, [trace], {
        ...Charts.baseLayout(),
        height: 280, showlegend: false,
      }, Charts.config());
    }
    else if (type === 'line') {
      const trace = {
        x: data.map(d => d[xKey]),
        y: data.map(d => d[yKey]),
        type: 'scatter',
        mode: 'lines+markers',
        line: { color, width: 2.5 },
        marker: { size: 7 },
      };
      Plotly.newPlot(elId, [trace], {
        ...Charts.baseLayout(), height: 280,
      }, Charts.config());
    }
    else if (type === 'horizontal_bar') {
      Charts.barChartH(elId, data, yKey, xKey, color);
    }
    else {
      // default: bar
      Charts.barChartV(elId, data, xKey, yKey, color);
    }
  },

  /**
   * Apply chart type command from AI
   */
  applyCommand(chartId, newType) {
    const valid = ['bar', 'pie', 'donut', 'line', 'horizontal_bar'];
    const t = newType.toLowerCase().trim();
    
    // Fuzzy match
    let match = valid.find(v => t.includes(v));
    if (!match && t.includes('donut')) match = 'donut';
    if (!match && t.includes('horizontal')) match = 'horizontal_bar';
    if (!match) match = 'bar';
    
    this.setType(chartId, match);
  },
};
