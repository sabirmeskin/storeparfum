(function () {
  // 1. Live Image / Logo Preview on file selection
  document.querySelectorAll('input[type="file"][data-preview-target]').forEach((input) => {
    input.addEventListener('change', () => {
      const targetSelector = input.getAttribute('data-preview-target');
      const imgEl = document.querySelector(targetSelector);
      const file = input.files && input.files[0];
      if (!imgEl || !file) return;

      const reader = new FileReader();
      reader.onload = (e) => {
        imgEl.src = e.target.result;
        imgEl.style.opacity = '1';
      };
      reader.readAsDataURL(file);
    });
  });

  // 2. Dynamic Product Variants Builder
  const builder = document.getElementById('variants-builder');
  const addVariantBtn = document.getElementById('add-variant-btn');
  const productForm = document.getElementById('product-form');
  const variantsJsonInput = document.getElementById('variants_json');

  function createVariantRow() {
    const row = document.createElement('div');
    row.className = 'variant-builder-row';
    row.setAttribute('data-variant-row', '');
    row.innerHTML = `
      <input type="hidden" data-v-id value="">
      <input type="text" class="form-control" data-v-volume placeholder="50ml" required>
      <input type="number" step="0.01" min="0" class="form-control" data-v-price placeholder="Price" required>
      <label style="display:inline-flex; align-items:center; gap:0.35rem; font-size:0.84rem; white-space:nowrap;">
        <input type="checkbox" data-v-stock checked>
        In Stock
      </label>
      <button type="button" class="btn btn-danger btn-sm" data-remove-variant>&times;</button>
    `;
    return row;
  }

  if (builder && addVariantBtn) {
    addVariantBtn.addEventListener('click', () => {
      builder.appendChild(createVariantRow());
    });

    builder.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-remove-variant]');
      if (!btn) return;
      const rows = builder.querySelectorAll('[data-variant-row]');
      if (rows.length <= 1) {
        alert('At least one volume variant is required.');
        return;
      }
      btn.closest('[data-variant-row]').remove();
    });
  }

  if (productForm && builder && variantsJsonInput) {
    productForm.addEventListener('submit', () => {
      const rows = builder.querySelectorAll('[data-variant-row]');
      const payload = [];
      rows.forEach((row) => {
        const idRaw = row.querySelector('[data-v-id]')?.value;
        const volume = (row.querySelector('[data-v-volume]')?.value || '').trim();
        const price = Number.parseFloat(row.querySelector('[data-v-price]')?.value || '0');
        const inStock = Boolean(row.querySelector('[data-v-stock]')?.checked);
        if (volume && Number.isFinite(price)) {
          payload.push({
            id: idRaw ? Number.parseInt(idRaw, 10) : null,
            volume_label: volume,
            price,
            in_stock: inStock,
          });
        }
      });
      variantsJsonInput.value = JSON.stringify(payload);
    });
  }

  // 3. One-click AJAX Order Status Update
  document.querySelectorAll('[data-order-status-select]').forEach((select) => {
    select.addEventListener('change', async () => {
      const orderId = select.getAttribute('data-order-status-select');
      const nextStatus = select.value;
      const badge = document.querySelector(`[data-status-badge="${orderId}"]`);

      try {
        const res = await fetch(`/admin/orders/${orderId}/status`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({ status: nextStatus }),
        });

        const data = await res.json();
        if (res.ok && data.ok && badge) {
          badge.className = `badge badge-${data.status}`;
          badge.textContent = data.label || data.status;
        } else {
          select.form.submit();
        }
      } catch (_) {
        select.form.submit();
      }
    });
  });
})();
