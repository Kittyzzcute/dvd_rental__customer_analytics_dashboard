// ═══════════════════════════════════════════════════════
// WIDGET_DND.JS — Drag and drop untuk widgets di Snapshot page
// User bisa reorder widgets, posisi disimpan di State
// ═══════════════════════════════════════════════════════

const WidgetDnD = {
  // Daftar widget order yang user customize (per-page)
  orders: {},
  draggedEl: null,

  init() {
    // Load saved orders dari state
    this.orders = (State.widget_positions || {}).orders || {};
  },

  /**
   * Make a container draggable — semua direct children jadi draggable cards
   */
  enableForContainer(container, pageId) {
    if (!container) return;
    const widgets = container.querySelectorAll('[data-widget-id]');
    
    widgets.forEach(w => {
      // Skip kalau widget ini di-nested di dalam widget lain (avoid drag conflict)
      const parentWidget = w.parentElement.closest('[data-widget-id]');
      if (parentWidget) {
        // Tetap kasih hover handle tapi cuma untuk hide, bukan drag
        if (w.dataset.dndEnabled === '1') return;
        w.dataset.dndEnabled = '1';
        const hideBtn = document.createElement('button');
        hideBtn.className = 'widget-hide-btn';
        hideBtn.innerHTML = '✕';
        hideBtn.title = 'Sembunyikan';
        hideBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const wid = w.getAttribute('data-widget-id');
          const hidden = [...(State.hidden_widgets || [])];
          if (!hidden.includes(wid)) hidden.push(wid);
          await State.set('hidden_widgets', hidden);
          Theme.applyVisibility();
          if (typeof Toast !== 'undefined') Toast.show(`Widget disembunyikan`, 'success');
        });
        w.style.position = 'relative';
        w.appendChild(hideBtn);
        return;  // skip drag setup
      }

      // Skip kalau sudah dipasang
      if (w.dataset.dndEnabled === '1') return;
      w.dataset.dndEnabled = '1';
      
      // Tambah drag handle indicator
      const handle = document.createElement('div');
      handle.className = 'widget-drag-handle';
      handle.innerHTML = '⋮⋮';
      handle.title = 'Drag to reorder · Click ✕ to hide';
      
      // Tambah hide button
      const hideBtn = document.createElement('button');
      hideBtn.className = 'widget-hide-btn';
      hideBtn.innerHTML = '✕';
      hideBtn.title = 'Sembunyikan widget';
      hideBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const wid = w.getAttribute('data-widget-id');
        const hidden = [...(State.hidden_widgets || [])];
        if (!hidden.includes(wid)) hidden.push(wid);
        await State.set('hidden_widgets', hidden);
        Theme.applyVisibility();
        if (typeof Toast !== 'undefined') {
          Toast.show(`Widget "${wid}" disembunyikan`, 'success');
        }
      });
      
      w.style.position = 'relative';
      w.appendChild(handle);
      w.appendChild(hideBtn);

      // Make draggable
      w.draggable = true;
      w.addEventListener('dragstart', (e) => {
        this.draggedEl = w;
        w.classList.add('dragging-widget');
        e.dataTransfer.effectAllowed = 'move';
      });
      w.addEventListener('dragend', () => {
        w.classList.remove('dragging-widget');
        this.draggedEl = null;
        // Hapus semua drop indicators
        document.querySelectorAll('.drop-indicator').forEach(el => el.classList.remove('drop-indicator'));
      });
      w.addEventListener('dragover', (e) => {
        e.preventDefault();
        if (this.draggedEl && this.draggedEl !== w) {
          w.classList.add('drop-indicator');
        }
      });
      w.addEventListener('dragleave', () => {
        w.classList.remove('drop-indicator');
      });
      w.addEventListener('drop', async (e) => {
        e.preventDefault();
        w.classList.remove('drop-indicator');
        if (!this.draggedEl || this.draggedEl === w) return;

        // Insert dragged before this widget
        const parent = w.parentNode;
        const allChildren = [...parent.children];
        const draggedIdx = allChildren.indexOf(this.draggedEl);
        const targetIdx = allChildren.indexOf(w);
        if (draggedIdx < targetIdx) {
          parent.insertBefore(this.draggedEl, w.nextSibling);
        } else {
          parent.insertBefore(this.draggedEl, w);
        }

        // Save new order
        const newOrder = [...parent.querySelectorAll('[data-widget-id]')]
          .map(el => el.getAttribute('data-widget-id'));
        await this.saveOrder(pageId, newOrder);
      });
    });
  },

  async saveOrder(pageId, order) {
    this.orders[pageId] = order;
    const positions = { ...(State.widget_positions || {}) };
    positions.orders = this.orders;
    await State.set('widget_positions', positions);
    if (typeof Toast !== 'undefined') {
      Toast.show('✅ Layout saved', 'success', 1500);
    }
  },

  /**
   * Apply saved order untuk page tertentu
   */
  applyOrder(container, pageId) {
    if (!container || !this.orders[pageId]) return;
    const order = this.orders[pageId];
    const widgets = {};
    container.querySelectorAll('[data-widget-id]').forEach(el => {
      widgets[el.getAttribute('data-widget-id')] = el;
    });
    
    // Re-append in saved order
    order.forEach(wid => {
      if (widgets[wid]) container.appendChild(widgets[wid]);
    });
  },
};
