// ═══════════════════════════════════════════════════════
// THEME.JS — Apply theme + layout mode + widget visibility ke DOM
// ═══════════════════════════════════════════════════════

const Theme = {
  init() {
    // Subscribe ke state changes
    State.subscribe('theme', (theme) => this.applyTheme(theme));
    State.subscribe('layout_mode', (mode) => this.applyLayoutMode(mode));
    State.subscribe('hidden_widgets', () => this.applyVisibility());
    State.subscribe('kpi_position', (pos) => this.applyKpiPosition(pos));
    State.subscribe('kpi_overrides', () => {
      // Re-render current page kalau KPI berubah
      if (typeof Router !== 'undefined') Router.render(State.current_page);
    });
  },

  applyTheme(theme) {
    document.body.setAttribute('data-theme', theme || 'default');
  },

  applyLayoutMode(mode) {
    // Hapus semua layout-* class
    document.body.className = document.body.className
      .split(' ')
      .filter(c => !c.startsWith('layout-'))
      .join(' ');
    if (mode && mode !== 'default') {
      document.body.classList.add('layout-' + mode);
    }
  },

  applyKpiPosition(pos) {
    document.querySelectorAll('.kpi-grid').forEach(grid => {
      grid.classList.remove('position-top', 'position-bottom', 'position-center');
      grid.classList.add('position-' + (pos || 'top'));
    });
  },

  applyVisibility() {
    // Cari semua widget dengan data-widget-id, hide/show sesuai state
    const hidden = State.hidden_widgets || [];
    document.querySelectorAll('[data-widget-id]').forEach(el => {
      const id = el.getAttribute('data-widget-id');
      el.classList.toggle('hidden', hidden.includes(id));
    });
  },
};
