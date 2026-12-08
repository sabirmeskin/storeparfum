(function () {
  const data = window.__STORE_DATA__ || {
    lang: 'fr',
    currency: 'MAD',
    settings: {},
    cities: [],
    products: [],
    i18n: {},
  };

  const CART_KEY = 'maison_atlas_cart_v1';
  const LANG_KEY = 'maison_atlas_lang';
  const CITY_KEY = 'maison_atlas_city_id';

  const lang = data.lang === 'ar' ? 'ar' : 'fr';
  const t = data.i18n || {};
  const currency = data.currency || 'MAD';
  const products = Array.isArray(data.products) ? data.products : [];
  const cities = Array.isArray(data.cities) ? data.cities : [];

  // Persist active language in localStorage + cookie sync
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch (_) {}

  document.querySelectorAll('[data-set-lang]').forEach((el) => {
    el.addEventListener('click', () => {
      const next = el.getAttribute('data-set-lang');
      try {
        localStorage.setItem(LANG_KEY, next);
      } catch (_) {}
      document.cookie = `lang=${next}; path=/; max-age=31536000; SameSite=Lax`;
    });
  });

  function pick(obj, field) {
    if (!obj) return '';
    return obj[`${field}_${lang}`] || obj[`${field}_fr`] || '';
  }

  function formatMoney(amount) {
    return `${Number(amount || 0).toFixed(0)} ${currency}`;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function loadCart() {
    try {
      const raw = localStorage.getItem(CART_KEY);
      const parsed = JSON.parse(raw || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveCart(cart) {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch (_) {}
  }

  let cart = loadCart();

  // Toast helper
  const toastEl = document.getElementById('toast');
  let toastTimer = null;
  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('show');
    }, 2400);
  }

  // Cart Drawer Open / Close
  const drawer = document.getElementById('cart-drawer');
  const overlay = document.getElementById('drawer-overlay');
  const openCartBtn = document.getElementById('open-cart-btn');
  const closeCartBtn = document.getElementById('close-cart-btn');

  function openCart() {
    if (!drawer || !overlay) return;
    drawer.classList.add('open');
    overlay.classList.add('open');
  }

  function closeCart() {
    if (!drawer || !overlay) return;
    drawer.classList.remove('open');
    overlay.classList.remove('open');
  }

  if (openCartBtn) openCartBtn.addEventListener('click', openCart);
  if (closeCartBtn) closeCartBtn.addEventListener('click', closeCart);
  if (overlay) overlay.addEventListener('click', closeCart);

  // Catalog Filtering (Category tabs + Live Search)
  const productGrid = document.getElementById('product-grid');
  const searchInput = document.getElementById('catalog-search');
  const emptyBox = document.getElementById('catalog-empty');
  const resetFiltersBtn = document.getElementById('reset-filters-btn');
  let activeCategory = 'all';

  function applyCatalogFilter() {
    if (!productGrid) return;
    const term = (searchInput ? searchInput.value : '').trim().toLowerCase();
    const cards = productGrid.querySelectorAll('.product-card');
    let visibleCount = 0;

    cards.forEach((card) => {
      const cat = card.getAttribute('data-category');
      const blob = card.getAttribute('data-search') || '';
      const catMatch = activeCategory === 'all' || cat === activeCategory;
      const searchMatch = !term || blob.includes(term);

      if (catMatch && searchMatch) {
        card.style.display = '';
        visibleCount++;
      } else {
        card.style.display = 'none';
      }
    });

    if (emptyBox) {
      emptyBox.style.display = visibleCount === 0 ? 'block' : 'none';
    }
  }

  document.querySelectorAll('.cat-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.cat-tab').forEach((btn) => btn.classList.remove('active'));
      tab.classList.add('active');
      activeCategory = tab.getAttribute('data-category') || 'all';
      applyCatalogFilter();
    });
  });

  if (searchInput) {
    searchInput.addEventListener('input', applyCatalogFilter);
  }

  if (resetFiltersBtn) {
    resetFiltersBtn.addEventListener('click', () => {
      activeCategory = 'all';
      if (searchInput) searchInput.value = '';
      document.querySelectorAll('.cat-tab').forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-category') === 'all');
      });
      applyCatalogFilter();
    });
  }

  // Variant Pill Selection inside any container (.product-card, .detail-grid, #quick-view-content)
  function bindVariantSelector(container) {
    const pills = container.querySelectorAll('.variant-pill');
    const priceEl = container.querySelector('[data-card-price]');
    const stockEl = container.querySelector('[data-card-stock]');
    const addBtn = container.querySelector('[data-add-to-cart]');

    pills.forEach((pill) => {
      pill.addEventListener('click', () => {
        pills.forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');

        const variantId = pill.getAttribute('data-variant-id');
        const price = Number(pill.getAttribute('data-price') || 0);
        const inStock = pill.getAttribute('data-in-stock') === 'true';

        if (priceEl) priceEl.textContent = formatMoney(price);
        if (stockEl) {
          stockEl.textContent = inStock ? t.inStock : t.outOfStock;
          stockEl.classList.toggle('in', inStock);
          stockEl.classList.toggle('out', !inStock);
        }
        if (addBtn) {
          addBtn.setAttribute('data-variant-id', variantId);
          addBtn.disabled = !inStock;
        }
      });
    });

    if (addBtn) {
      addBtn.addEventListener('click', () => {
        const productId = Number(addBtn.getAttribute('data-product-id'));
        const variantId = Number(addBtn.getAttribute('data-variant-id'));
        addToCart(productId, variantId);
      });
    }
  }

  document.querySelectorAll('.product-card, .detail-grid').forEach(bindVariantSelector);

  // Quick View Modal
  const quickViewModal = document.getElementById('quick-view-modal');
  const quickViewContent = document.getElementById('quick-view-content');
  const closeQuickViewBtn = document.getElementById('close-quick-view');

  function openQuickView(productId) {
    const product = products.find((p) => Number(p.id) === Number(productId));
    if (!product || !quickViewModal || !quickViewContent) return;

    const defaultVariant = product.variants.find((v) => v.in_stock) || product.variants[0];
    const variantHtml = (product.variants || [])
      .map((v) => {
        const isActive = defaultVariant && v.id === defaultVariant.id;
        return `<button type="button" class="variant-pill ${isActive ? 'active' : ''} ${
          !v.in_stock ? 'out-of-stock' : ''
        }" data-variant-id="${v.id}" data-price="${v.price}" data-volume="${escapeHtml(
          v.volume_label
        )}" data-in-stock="${v.in_stock ? 'true' : 'false'}">${escapeHtml(v.volume_label)}</button>`;
      })
      .join('');

    quickViewContent.innerHTML = `
      <div class="quick-view-media">
        <img src="${escapeHtml(product.image_url || '/images/perfume-oud.svg')}" alt="${escapeHtml(
          pick(product, 'name')
        )}">
      </div>
      <div style="display:flex; flex-direction:column; gap:0.85rem;">
        <h2 style="margin:0; font-size:1.75rem;">${escapeHtml(pick(product, 'name'))}</h2>
        <p style="margin:0; color:var(--ink-muted); font-size:0.94rem;">${escapeHtml(
          pick(product, 'description')
        )}</p>
        <div class="detail-notes-box">
          <strong>${escapeHtml(t.olfactoryNotes)}</strong>
          <span>${escapeHtml(pick(product, 'notes'))}</span>
        </div>
        <div class="variant-row">${variantHtml}</div>
        <div class="price-row">
          <span class="current-price" data-card-price>${formatMoney(
            defaultVariant ? defaultVariant.price : 0
          )}</span>
          <span class="stock-badge ${defaultVariant && defaultVariant.in_stock ? 'in' : 'out'}" data-card-stock>
            ${defaultVariant && defaultVariant.in_stock ? escapeHtml(t.inStock) : escapeHtml(t.outOfStock)}
          </span>
        </div>
        <div style="display:flex; gap:0.5rem; margin-top:0.35rem;">
          <button type="button" class="btn btn-primary" style="flex:1;" data-add-to-cart data-product-id="${
            product.id
          }" data-variant-id="${defaultVariant ? defaultVariant.id : ''}" ${
            !defaultVariant || !defaultVariant.in_stock ? 'disabled' : ''
          }>${escapeHtml(t.addToCart)}</button>
          <a href="/product/${product.id}" class="btn btn-outline">${escapeHtml(t.viewDetails)}</a>
        </div>
      </div>
    `;

    bindVariantSelector(quickViewContent);
    quickViewModal.classList.add('open');
  }

  document.querySelectorAll('[data-quick-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openQuickView(btn.getAttribute('data-quick-view'));
    });
  });

  if (closeQuickViewBtn && quickViewModal) {
    closeQuickViewBtn.addEventListener('click', () => quickViewModal.classList.remove('open'));
    quickViewModal.addEventListener('click', (e) => {
      if (e.target === quickViewModal) quickViewModal.classList.remove('open');
    });
  }

  // Cart Operations
  function addToCart(productId, variantId) {
    const product = products.find((p) => Number(p.id) === Number(productId));
    if (!product) return;
    const variant = (product.variants || []).find((v) => Number(v.id) === Number(variantId));
    if (!variant || !variant.in_stock) return;

    const existing = cart.find((item) => Number(item.variant_id) === Number(variant.id));
    if (existing) {
      existing.quantity = Math.min(50, Number(existing.quantity) + 1);
    } else {
      cart.push({
        product_id: product.id,
        variant_id: variant.id,
        name_fr: product.name_fr,
        name_ar: product.name_ar,
        volume_label: variant.volume_label,
        price: Number(variant.price),
        image_url: product.image_url || '/images/perfume-oud.svg',
        quantity: 1,
      });
    }

    saveCart(cart);
    renderCart();
    showToast(`${t.addedToCart}: ${pick(product, 'name')} (${variant.volume_label})`);
    if (quickViewModal) quickViewModal.classList.remove('open');
    openCart();
  }

  const cartItemsList = document.getElementById('cart-items-list');
  const cartEmptyState = document.getElementById('cart-empty-state');
  const cartCountBadge = document.getElementById('cart-count-badge');
  const citySelect = document.getElementById('checkout-city');
  const subtotalEl = document.getElementById('cart-subtotal');
  const deliveryEl = document.getElementById('cart-delivery');
  const totalEl = document.getElementById('cart-total');
  const checkoutErrorEl = document.getElementById('checkout-error');

  // Restore saved city selection
  if (citySelect) {
    try {
      const savedCity = localStorage.getItem(CITY_KEY);
      if (savedCity) citySelect.value = savedCity;
    } catch (_) {}

    citySelect.addEventListener('change', () => {
      try {
        localStorage.setItem(CITY_KEY, citySelect.value);
      } catch (_) {}
      updateTotals();
    });
  }

  function getSelectedCity() {
    if (!citySelect || !citySelect.value) return null;
    const id = Number(citySelect.value);
    return cities.find((c) => Number(c.id) === id) || null;
  }

  function computeTotals() {
    const subtotal = cart.reduce((sum, item) => sum + Number(item.price) * Number(item.quantity), 0);
    const selectedCity = getSelectedCity();
    const deliveryFee = selectedCity ? Number(selectedCity.delivery_fee || 0) : 0;
    const total = subtotal + deliveryFee;
    return { subtotal, deliveryFee, total, selectedCity };
  }

  function updateTotals() {
    const { subtotal, deliveryFee, total, selectedCity } = computeTotals();
    if (subtotalEl) subtotalEl.textContent = formatMoney(subtotal);
    if (deliveryEl) {
      if (!selectedCity) {
        deliveryEl.textContent = `0 ${currency}`;
      } else if (deliveryFee === 0) {
        deliveryEl.textContent = t.freeDelivery || 'Gratuit';
      } else {
        deliveryEl.textContent = formatMoney(deliveryFee);
      }
    }
    if (totalEl) totalEl.textContent = formatMoney(total);
  }

  function renderCart() {
    const totalCount = cart.reduce((sum, item) => sum + Number(item.quantity), 0);
    if (cartCountBadge) cartCountBadge.textContent = String(totalCount);

    if (!cartItemsList || !cartEmptyState) return;

    if (cart.length === 0) {
      cartEmptyState.style.display = 'block';
      cartItemsList.innerHTML = '';
      updateTotals();
      return;
    }

    cartEmptyState.style.display = 'none';
    cartItemsList.innerHTML = cart
      .map((item) => {
        const title = lang === 'ar' ? item.name_ar || item.name_fr : item.name_fr;
        const lineTotal = Number(item.price) * Number(item.quantity);
        return `
          <div class="cart-item" data-cart-variant="${item.variant_id}">
            <img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(title)}" class="cart-item-img">
            <div class="cart-item-meta">
              <div class="cart-item-top">
                <span>${escapeHtml(title)} (${escapeHtml(item.volume_label)})</span>
                <span>${formatMoney(lineTotal)}</span>
              </div>
              <div style="font-size:0.78rem; color:var(--ink-muted);">
                ${formatMoney(item.price)} &times; ${item.quantity}
              </div>
              <div class="cart-item-controls">
                <div class="qty-box">
                  <button type="button" class="qty-btn" data-qty-dec="${item.variant_id}" aria-label="-">-</button>
                  <span class="qty-val">${item.quantity}</span>
                  <button type="button" class="qty-btn" data-qty-inc="${item.variant_id}" aria-label="+">+</button>
                </div>
                <button type="button" class="remove-link" data-remove-item="${item.variant_id}">
                  ${escapeHtml(t.remove)}
                </button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    cartItemsList.querySelectorAll('[data-qty-dec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const vid = Number(btn.getAttribute('data-qty-dec'));
        const item = cart.find((i) => Number(i.variant_id) === vid);
        if (!item) return;
        if (item.quantity > 1) {
          item.quantity -= 1;
        } else {
          cart = cart.filter((i) => Number(i.variant_id) !== vid);
        }
        saveCart(cart);
        renderCart();
      });
    });

    cartItemsList.querySelectorAll('[data-qty-inc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const vid = Number(btn.getAttribute('data-qty-inc'));
        const item = cart.find((i) => Number(i.variant_id) === vid);
        if (!item) return;
        item.quantity = Math.min(50, Number(item.quantity) + 1);
        saveCart(cart);
        renderCart();
      });
    });

    cartItemsList.querySelectorAll('[data-remove-item]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const vid = Number(btn.getAttribute('data-remove-item'));
        cart = cart.filter((i) => Number(i.variant_id) !== vid);
        saveCart(cart);
        renderCart();
      });
    });

    updateTotals();
  }

  renderCart();

  // Checkout Validation + WhatsApp Receipt Builder
  function showCheckoutError(msg) {
    if (!checkoutErrorEl) return;
    if (!msg) {
      checkoutErrorEl.classList.remove('show');
      checkoutErrorEl.textContent = '';
      return;
    }
    checkoutErrorEl.textContent = msg;
    checkoutErrorEl.classList.add('show');
  }

  function getCustomerInputs() {
    const name = (document.getElementById('checkout-name')?.value || '').trim();
    const phone = (document.getElementById('checkout-phone')?.value || '').trim();
    const address = (document.getElementById('checkout-address')?.value || '').trim();
    const notes = (document.getElementById('checkout-notes')?.value || '').trim();
    const cityId = citySelect ? Number(citySelect.value) : 0;
    return { name, phone, address, notes, cityId };
  }

  function buildWhatsappUrl(itemsSnapshot, customer, totals, orderCode) {
    const storeName = pick(data.settings, 'store_name') || 'Maison Atlas';
    const waNumber = String((data.settings && data.settings.whatsapp_number) || '212600000000').replace(/[^\d]/g, '');
    const cityName = totals.selectedCity ? pick(totals.selectedCity, 'name') : '';

    const lines = [];
    lines.push(`${t.waGreeting} *${storeName}*`);
    if (orderCode) {
      lines.push(`${t.waOrderCode}: *${orderCode}*`);
    }
    lines.push('');
    lines.push(`*${t.waItemsHeader}:*`);

    itemsSnapshot.forEach((item) => {
      const name = lang === 'ar' ? item.name_ar || item.name_fr : item.name_fr;
      const lineTotal = Number(item.price || item.unit_price) * Number(item.quantity);
      lines.push(
        `- ${name} (${item.volume_label}) x${item.quantity} — ${formatMoney(item.price || item.unit_price)} = ${formatMoney(lineTotal)}`
      );
    });

    lines.push('');
    lines.push(`${t.waSubtotal}: ${formatMoney(totals.subtotal)}`);
    lines.push(
      `${t.waCity}: ${cityName} (${t.waDelivery}: ${
        totals.deliveryFee === 0 ? t.freeDelivery : formatMoney(totals.deliveryFee)
      })`
    );
    lines.push(`*${t.waTotal}: ${formatMoney(totals.total)}*`);
    lines.push('');
    lines.push(`*${t.waCustomerHeader}:*`);
    lines.push(`${t.waName}: ${customer.name}`);
    lines.push(`${t.waPhone}: ${customer.phone}`);
    lines.push(`${t.waAddress}: ${customer.address}`);
    if (customer.notes) {
      lines.push(`${t.waNotes}: ${customer.notes}`);
    }

    return `https://wa.me/${waNumber}?text=${encodeURIComponent(lines.join('\n'))}`;
  }

  function validateCheckoutForm() {
    showCheckoutError('');
    if (cart.length === 0) {
      showCheckoutError(t.validationCartEmpty);
      return null;
    }
    const customer = getCustomerInputs();
    const { selectedCity } = computeTotals();
    if (!customer.name || !customer.phone || !customer.address || !selectedCity) {
      showCheckoutError(t.validationMissingFields);
      return null;
    }
    return customer;
  }

  // Action 1: Submit Order Form to Neon Postgres
  const submitOrderBtn = document.getElementById('submit-order-btn');
  const successModal = document.getElementById('order-success-modal');
  const closeSuccessBtn = document.getElementById('close-order-success');
  const continueShoppingBtn = document.getElementById('continue-shopping-btn');
  const confirmedOrderCodeEl = document.getElementById('confirmed-order-code');
  const confirmedSummaryEl = document.getElementById('confirmed-order-summary');
  const confirmedWaLinkEl = document.getElementById('confirmed-whatsapp-link');

  if (submitOrderBtn) {
    submitOrderBtn.addEventListener('click', async () => {
      const customer = validateCheckoutForm();
      if (!customer) return;

      const snapshotItems = cart.map((i) => ({ ...i }));
      const totalsSnapshot = computeTotals();

      submitOrderBtn.disabled = true;
      const originalText = submitOrderBtn.textContent;
      submitOrderBtn.textContent = t.submittingOrder || '...';

      try {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customer_name: customer.name,
            customer_phone: customer.phone,
            city_id: customer.cityId,
            delivery_address: customer.address,
            notes: customer.notes,
            items: cart.map((i) => ({
              variant_id: i.variant_id,
              quantity: i.quantity,
            })),
          }),
        });

        const payload = await res.json();
        if (!res.ok || !payload.ok) {
          showCheckoutError(payload.error || t.validationOrderError);
          return;
        }

        const order = payload.order;
        if (confirmedOrderCodeEl) confirmedOrderCodeEl.textContent = order.order_code;
        if (confirmedSummaryEl) {
          confirmedSummaryEl.textContent = `${t.grandTotal}: ${formatMoney(order.total)} — ${
            totalsSnapshot.selectedCity ? pick(totalsSnapshot.selectedCity, 'name') : ''
          }`;
        }
        if (confirmedWaLinkEl) {
          confirmedWaLinkEl.href = buildWhatsappUrl(
            snapshotItems,
            customer,
            {
              subtotal: order.subtotal,
              deliveryFee: order.delivery_fee,
              total: order.total,
              selectedCity: totalsSnapshot.selectedCity,
            },
            order.order_code
          );
        }

        cart = [];
        saveCart(cart);
        renderCart();
        closeCart();
        if (successModal) successModal.classList.add('open');
      } catch (_) {
        showCheckoutError(t.validationOrderError);
      } finally {
        submitOrderBtn.disabled = false;
        submitOrderBtn.textContent = originalText;
      }
    });
  }

  // Action 2: Order directly via WhatsApp
  const whatsappBtn = document.getElementById('whatsapp-order-btn');
  if (whatsappBtn) {
    whatsappBtn.addEventListener('click', () => {
      const customer = validateCheckoutForm();
      if (!customer) return;

      const totals = computeTotals();
      const waUrl = buildWhatsappUrl(cart, customer, totals, null);
      window.open(waUrl, '_blank', 'noopener,noreferrer');
    });
  }

  [closeSuccessBtn, continueShoppingBtn].forEach((btn) => {
    if (btn && successModal) {
      btn.addEventListener('click', () => successModal.classList.remove('open'));
    }
  });
})();
