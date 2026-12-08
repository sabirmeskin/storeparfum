(function () {
  // 1. Live Image / Logo Preview (and validation for product image)
  const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
  const ALLOWED_IMAGE_MIME = /^image\/(jpeg|jpg|png|webp|gif)$/i;

  function setFieldError(fieldName, message) {
    const errEl = document.querySelector(`[data-error-for="${fieldName}"]`);
    if (!errEl) return;
    if (message) {
      errEl.textContent = message;
      errEl.classList.add('show');
    } else {
      errEl.textContent = '';
      errEl.classList.remove('show');
    }
  }

  function validateImageInput(input) {
    if (!input) return true;
    const file = input.files && input.files[0];
    if (!file) {
      input.classList.remove('is-invalid');
      setFieldError('image', '');
      return true;
    }
    if (!ALLOWED_IMAGE_MIME.test(file.type)) {
      input.classList.add('is-invalid');
      setFieldError('image', 'Only JPG, PNG, WEBP, or GIF images are allowed.');
      return false;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      input.classList.add('is-invalid');
      setFieldError('image', 'Image file must be 5 MB or smaller.');
      return false;
    }
    input.classList.remove('is-invalid');
    setFieldError('image', '');
    return true;
  }

  document.querySelectorAll('input[type="file"][data-preview-target]').forEach((input) => {
    input.addEventListener('change', () => {
      if (input.id === 'image' && !validateImageInput(input)) {
        return;
      }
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

  // 2. Dynamic Product Variants Builder + Instant Validation + Stay-on-Page AJAX Submit
  const builder = document.getElementById('variants-builder');
  const addVariantBtn = document.getElementById('add-variant-btn');
  const productForm = document.getElementById('product-form');
  const variantsJsonInput = document.getElementById('variants_json');
  const nameFrInput = document.getElementById('name_fr');
  const imageInput = document.getElementById('image');
  const feedbackEl = document.getElementById('product-form-feedback');
  const submitBtn = document.getElementById('product-submit-btn');

  function showFormFeedback(type, message) {
    if (!feedbackEl) return;
    if (!message) {
      feedbackEl.style.display = 'none';
      feedbackEl.textContent = '';
      feedbackEl.className = 'alert';
      return;
    }
    feedbackEl.className = `alert ${type === 'success' ? 'alert-success' : 'alert-danger'}`;
    feedbackEl.textContent = message;
    feedbackEl.style.display = 'block';
  }

  function validateNameFr() {
    if (!nameFrInput) return true;
    const valid = nameFrInput.value.trim().length > 0;
    nameFrInput.classList.toggle('is-invalid', !valid);
    setFieldError('name_fr', valid ? '' : 'Product Name (FR) is required.');
    return valid;
  }

  function validateVariants() {
    if (!builder) return true;
    const rows = builder.querySelectorAll('[data-variant-row]');
    if (rows.length === 0) {
      setFieldError('variants', 'At least one bottle volume variant is required.');
      return false;
    }

    let allValid = true;
    rows.forEach((row) => {
      const volEl = row.querySelector('[data-v-volume]');
      const priceEl = row.querySelector('[data-v-price]');
      const volOk = Boolean(volEl && volEl.value.trim().length > 0);
      const priceVal = priceEl ? Number.parseFloat(priceEl.value) : NaN;
      const priceOk = Number.isFinite(priceVal) && priceVal >= 0;

      if (volEl) volEl.classList.toggle('is-invalid', !volOk);
      if (priceEl) priceEl.classList.toggle('is-invalid', !priceOk);
      if (!volOk || !priceOk) allValid = false;
    });

    setFieldError(
      'variants',
      allValid ? '' : 'Each variant needs a volume (e.g. 50ml) and a valid price >= 0.'
    );
    return allValid;
  }

  function serializeVariants() {
    if (!builder || !variantsJsonInput) return;
    const rows = builder.querySelectorAll('[data-variant-row]');
    const payload = [];
    rows.forEach((row) => {
      const idRaw = row.querySelector('[data-v-id]')?.value;
      const volume = (row.querySelector('[data-v-volume]')?.value || '').trim();
      const price = Number.parseFloat(row.querySelector('[data-v-price]')?.value || '0');
      const inStock = Boolean(row.querySelector('[data-v-stock]')?.checked);
      if (volume && Number.isFinite(price) && price >= 0) {
        payload.push({
          id: idRaw ? Number.parseInt(idRaw, 10) : null,
          volume_label: volume,
          price,
          in_stock: inStock,
        });
      }
    });
    variantsJsonInput.value = JSON.stringify(payload);
  }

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

  if (nameFrInput) {
    nameFrInput.addEventListener('input', validateNameFr);
    nameFrInput.addEventListener('blur', validateNameFr);
  }

  if (builder && addVariantBtn) {
    addVariantBtn.addEventListener('click', () => {
      const newRow = createVariantRow();
      builder.appendChild(newRow);
      validateVariants();
      const volInput = newRow.querySelector('[data-v-volume]');
      if (volInput) volInput.focus();
    });

    builder.addEventListener('input', (e) => {
      if (e.target.matches('[data-v-volume], [data-v-price]')) {
        validateVariants();
      }
    });

    builder.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-remove-variant]');
      if (!btn) return;
      const rows = builder.querySelectorAll('[data-variant-row]');
      if (rows.length <= 1) {
        setFieldError('variants', 'At least one bottle volume variant is required.');
        return;
      }
      btn.closest('[data-variant-row]').remove();
      validateVariants();
    });
  }

  if (productForm && builder && variantsJsonInput) {
    productForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      showFormFeedback('', '');

      const okName = validateNameFr();
      const okImg = validateImageInput(imageInput);
      const okVars = validateVariants();

      if (!okName || !okImg || !okVars) {
        showFormFeedback('error', 'Please fix the highlighted fields before saving.');
        const firstInvalid = productForm.querySelector('.is-invalid');
        if (firstInvalid && typeof firstInvalid.focus === 'function') {
          firstInvalid.focus();
        }
        return;
      }

      serializeVariants();

      const originalBtnText = submitBtn ? submitBtn.textContent : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Saving...';
      }

      try {
        const formData = new FormData(productForm);
        const res = await fetch(productForm.action, {
          method: 'POST',
          headers: { Accept: 'application/json' },
          body: formData,
        });

        const data = await res.json().catch(() => null);
        if (!res.ok || !data || !data.ok) {
          showFormFeedback(
            'error',
            (data && data.error) || 'Failed to save product. Please check your inputs and try again.'
          );
          return;
        }

        // Stay on page & sync form state to the saved product
        if (data.product && data.product.id) {
          productForm.action = `/admin/products/${data.product.id}`;
          if (window.history && window.history.replaceState) {
            window.history.replaceState(null, '', `/admin/products/${data.product.id}/edit`);
          }
          const titleEl = document.getElementById('product-form-title');
          if (titleEl && titleEl.textContent) {
            titleEl.dataset.saved = 'true';
          }
          const existingImgInput = productForm.querySelector('input[name="image_url_existing"]');
          const previewEl = document.getElementById('product-image-preview');
          if (existingImgInput && data.product.image_url) {
            existingImgInput.value = data.product.image_url;
          }
          if (previewEl && data.product.image_url) {
            previewEl.src = data.product.image_url;
          }
          if (imageInput) {
            imageInput.value = '';
          }
        }

        if (Array.isArray(data.variants)) {
          const rows = builder.querySelectorAll('[data-variant-row]');
          rows.forEach((row, idx) => {
            const idInput = row.querySelector('[data-v-id]');
            if (idInput && data.variants[idx]) {
              idInput.value = data.variants[idx].id || '';
            }
          });
        }

        showFormFeedback('success', data.message || 'Product saved successfully.');
      } catch (_) {
        showFormFeedback('error', 'Network error while saving product. Please try again.');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = originalBtnText;
        }
      }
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
