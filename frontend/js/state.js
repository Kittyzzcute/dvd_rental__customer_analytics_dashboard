// ═══════════════════════════════════════════════════════
// STATE.JS — Global app state + persistence ke backend
// State yang persistent (theme, layout, dll) di-sync ke backend.
// State sementara (cache data) hanya di memory.
// ═══════════════════════════════════════════════════════

const State = {
  // Persistent (akan di-sync ke backend)
  theme: 'default',
  layout_mode: 'default',
  kpi_position: 'top',
  kpi_overrides: {},
  hidden_widgets: [],
  widget_positions: {},
  chat_history: [],
  chatbot_position: { x: null, y: null },
  chatbot_open: false,

  // Non-persistent (memory only)
  current_page: 'snapshot',
  cached_data: {},  // data hasil API call, di-cache di memory
  health: null,

  // Subscribers untuk UI updates
  _subscribers: {},

  /**
   * Subscribe ke state change.
   * Usage: State.subscribe('theme', (newVal) => updateUI(newVal))
   */
  subscribe(key, callback) {
    if (!this._subscribers[key]) this._subscribers[key] = [];
    this._subscribers[key].push(callback);
  },

  /** Update state + notify subscribers + sync to backend */
  async set(key, value, syncToBackend = true) {
    this[key] = value;
    (this._subscribers[key] || []).forEach(cb => {
      try { cb(value); } catch (e) { console.error(e); }
    });
    if (syncToBackend && this._isPersistent(key)) {
      try { await API.setDashboardState(key, value); }
      catch (e) { console.warn('Failed to sync state:', e); }
    }
  },

  /** Apakah key ini perlu di-persist ke backend? */
  _isPersistent(key) {
    return [
      'theme', 'layout_mode', 'kpi_position', 'kpi_overrides',
      'hidden_widgets', 'widget_positions', 'chatbot_position',
    ].includes(key);
  },

  /** Load saved state dari backend saat startup */
  async loadFromBackend() {
    try {
      const saved = await API.getDashboardState();
      Object.assign(this, saved);
      console.log('✅ State loaded from backend');
      // Trigger semua subscriber
      Object.keys(saved).forEach(key => {
        (this._subscribers[key] || []).forEach(cb => {
          try { cb(saved[key]); } catch (e) {}
        });
      });
    } catch (e) {
      console.warn('Failed to load state:', e);
    }
  },
};
