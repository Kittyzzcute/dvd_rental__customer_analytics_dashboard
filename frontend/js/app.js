// ═══════════════════════════════════════════════════════
// APP.JS — Bootstrap aplikasi (entry point)
// Dipanggil terakhir, setelah semua module loaded.
// ═══════════════════════════════════════════════════════

// ── Toast utility ──
const Toast = {
  show(msg, type = 'info', duration = 3000) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    t.textContent = msg;
    container.appendChild(t);
    setTimeout(() => {
      t.style.opacity = '0';
      setTimeout(() => t.remove(), 300);
    }, duration);
  },
};

(async function bootstrap() {
  console.log('🚀 DVD Rental AI Dashboard booting up...');

  // 1. Init UI controllers
  Theme.init();
  Router.init();
  Chatbot.init();
  if (typeof Voice !== 'undefined') Voice.init();
  if (typeof ChartTypes !== 'undefined') ChartTypes.init();
  if (typeof WidgetDnD !== 'undefined') WidgetDnD.init();

  // 2. Load saved state dari backend (theme, layout, chat history, dll)
  await State.loadFromBackend();

  // 3. Health check + sidebar stats
  try {
    const h = await API.health();
    State.health = h;
    const statusEl = document.getElementById('db-status');
    if (h.db_connected) {
      statusEl.classList.add('connected');
      statusEl.querySelector('.status-text').textContent = 'Database Connected';
    } else {
      statusEl.classList.add('error');
      statusEl.querySelector('.status-text').textContent = 'Database Error';
    }
    document.getElementById('stat-customers').textContent = h.stats.customers.toLocaleString();
    document.getElementById('stat-films').textContent = h.stats.films.toLocaleString();
    document.getElementById('stat-rentals').textContent = h.stats.rentals.toLocaleString();

    if (!h.api_key_set) {
      Toast.show('⚠️ ANTHROPIC_API_KEY belum diset di .env — chatbot tidak akan jalan', 'warning', 6000);
    }
  } catch (e) {
    Toast.show('Backend tidak terhubung: ' + e.message, 'danger', 6000);
    document.getElementById('db-status').classList.add('error');
    document.getElementById('db-status').querySelector('.status-text').textContent = 'Backend Error';
  }

  // 4. Init idle detector
  IdleDetector.init(30); // 30 detik

  // Wire up reset button
  const resetBtn = document.getElementById('reset-state-btn');
  if (resetBtn) {
    resetBtn.addEventListener('click', async () => {
      if (!confirm('Reset semua customisasi (theme, layout, KPI override, chat history)?')) return;
      try {
        await API.resetState();
        Toast.show('✅ Dashboard direset, reload...', 'success');
        setTimeout(() => location.reload(), 800);
      } catch (e) {
        Toast.show('Reset failed: ' + e.message, 'danger');
      }
    });
  }

  // 5. Render initial page
  await Router.navigate('snapshot');

  console.log('✅ Dashboard ready!');
})();
