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
    const directWaBtn = container.querySelector('[data-direct-whatsapp]');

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
        [addBtn, directWaBtn].forEach((btn) => {
          if (btn) {
            btn.setAttribute('data-variant-id', variantId);
            btn.disabled = !inStock;
          }
        });
      });
    });

    if (addBtn) {
      addBtn.addEventListener('click', () => {
        const productId = Number(addBtn.getAttribute('data-product-id'));
        const variantId = Number(addBtn.getAttribute('data-variant-id'));
        addToCart(productId, variantId);
      });
    }

    if (directWaBtn) {
      directWaBtn.addEventListener('click', () => {
        const productId = Number(directWaBtn.getAttribute('data-product-id'));
        const variantId = Number(directWaBtn.getAttribute('data-variant-id'));
        openDirectOrderModal(productId, variantId);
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
        <div style="display:flex; flex-direction:column; gap:0.5rem; margin-top:0.35rem;">
          <button type="button" class="btn btn-whatsapp" data-direct-whatsapp data-product-id="${
            product.id
          }" data-variant-id="${defaultVariant ? defaultVariant.id : ''}" ${
            !defaultVariant || !defaultVariant.in_stock ? 'disabled' : ''
          }>${escapeHtml(t.orderWhatsappDirect)}</button>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.5rem;">
            <button type="button" class="btn btn-outline btn-secondary-action" data-add-to-cart data-product-id="${
              product.id
            }" data-variant-id="${defaultVariant ? defaultVariant.id : ''}" ${
              !defaultVariant || !defaultVariant.in_stock ? 'disabled' : ''
            }>${escapeHtml(t.addToCartShort)}</button>
            <a href="/product/${product.id}" class="btn btn-outline btn-secondary-action">${escapeHtml(
              t.viewDetails
            )}</a>
          </div>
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

  const submitOrderBtn = document.getElementById('submit-order-btn');
  const whatsappBtn = document.getElementById('whatsapp-order-btn');
  const successModal = document.getElementById('order-success-modal');
  const closeSuccessBtn = document.getElementById('close-order-success');
  const continueShoppingBtn = document.getElementById('continue-shopping-btn');
  const confirmedOrderCodeEl = document.getElementById('confirmed-order-code');
  const confirmedSummaryEl = document.getElementById('confirmed-order-summary');
  const confirmedWaLinkEl = document.getElementById('confirmed-whatsapp-link');

  // Shared server order registration + optional WhatsApp launch
  async function registerOrderOnServer(customer, items) {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_name: customer.name,
        customer_phone: customer.phone,
        city_id: customer.cityId,
        delivery_address: customer.address,
        notes: customer.notes,
        items: items.map((i) => ({
          variant_id: i.variant_id,
          quantity: i.quantity,
        })),
      }),
    });
    const payload = await res.json().catch(() => null);
    if (!res.ok || !payload || !payload.ok) {
      return {
        ok: false,
        error: (payload && payload.error) || t.validationOrderError,
      };
    }
    return { ok: true, order: payload.order };
  }

  function showOrderSuccessModal(order, waUrl, selectedCity) {
    if (confirmedOrderCodeEl) confirmedOrderCodeEl.textContent = order.order_code;
    if (confirmedSummaryEl) {
      confirmedSummaryEl.textContent = `${t.grandTotal}: ${formatMoney(order.total)}${
        selectedCity ? ' — ' + pick(selectedCity, 'name') : ''
      }`;
    }
    if (confirmedWaLinkEl) {
      confirmedWaLinkEl.href = waUrl;
    }
    if (successModal) successModal.classList.add('open');
  }

  async function completeOrderAndMaybeOpenWhatsapp({
    customer,
    itemsSnapshot,
    selectedCity,
    triggerBtn,
    showError,
    onSuccess,
    openWhatsapp,
  }) {
    // Open tab synchronously inside user click gesture so popup blockers allow WhatsApp after fetch
    const waTab = openWhatsapp ? window.open('about:blank', '_blank') : null;

    const originalHtml = triggerBtn ? triggerBtn.innerHTML : '';
    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.textContent = t.submittingOrder || '...';
    }

    try {
      const result = await registerOrderOnServer(customer, itemsSnapshot);
      if (!result.ok) {
        if (waTab && !waTab.closed) waTab.close();
        showError(result.error);
        return;
      }

      const order = result.order;
      const waUrl = buildWhatsappUrl(
        itemsSnapshot,
        customer,
        {
          subtotal: order.subtotal,
          deliveryFee: order.delivery_fee,
          total: order.total,
          selectedCity,
        },
        order.order_code
      );

      if (openWhatsapp) {
        if (waTab && !waTab.closed) {
          waTab.location.href = waUrl;
        } else {
          window.open(waUrl, '_blank', 'noopener,noreferrer');
        }
      }

      if (typeof onSuccess === 'function') {
        onSuccess(order, waUrl);
      }
      showOrderSuccessModal(order, waUrl, selectedCity);
    } catch (_) {
      if (waTab && !waTab.closed) waTab.close();
      showError(t.validationOrderError);
    } finally {
      if (triggerBtn) {
        triggerBtn.disabled = false;
        triggerBtn.innerHTML = originalHtml;
      }
    }
  }

  // Cart Drawer Primary Action: Order via WhatsApp (registers order in Neon DB + opens WhatsApp)
  if (whatsappBtn) {
    whatsappBtn.addEventListener('click', () => {
      const customer = validateCheckoutForm();
      if (!customer) return;

      const snapshotItems = cart.map((i) => ({ ...i }));
      const totalsSnapshot = computeTotals();

      completeOrderAndMaybeOpenWhatsapp({
        customer,
        itemsSnapshot: snapshotItems,
        selectedCity: totalsSnapshot.selectedCity,
        triggerBtn: whatsappBtn,
        showError: showCheckoutError,
        openWhatsapp: true,
        onSuccess: () => {
          cart = [];
          saveCart(cart);
          renderCart();
          closeCart();
        },
      });
    });
  }

  // Cart Drawer Secondary Action: Submit Order without WhatsApp
  if (submitOrderBtn) {
    submitOrderBtn.addEventListener('click', () => {
      const customer = validateCheckoutForm();
      if (!customer) return;

      const snapshotItems = cart.map((i) => ({ ...i }));
      const totalsSnapshot = computeTotals();

      completeOrderAndMaybeOpenWhatsapp({
        customer,
        itemsSnapshot: snapshotItems,
        selectedCity: totalsSnapshot.selectedCity,
        triggerBtn: submitOrderBtn,
        showError: showCheckoutError,
        openWhatsapp: false,
        onSuccess: () => {
          cart = [];
          saveCart(cart);
          renderCart();
          closeCart();
        },
      });
    });
  }

  // Direct Single-Product WhatsApp Order Modal
  const directModal = document.getElementById('direct-order-modal');
  const closeDirectBtn = document.getElementById('close-direct-order');
  const directImg = document.getElementById('direct-prod-img');
  const directName = document.getElementById('direct-prod-name');
  const directMeta = document.getElementById('direct-prod-meta');
  const directQtyDec = document.getElementById('direct-qty-dec');
  const directQtyInc = document.getElementById('direct-qty-inc');
  const directQtyVal = document.getElementById('direct-qty-val');
  const directCitySelect = document.getElementById('direct-city');
  const directSubtotalEl = document.getElementById('direct-subtotal');
  const directDeliveryEl = document.getElementById('direct-delivery');
  const directTotalEl = document.getElementById('direct-total');
  const directErrorEl = document.getElementById('direct-error');
  const directSubmitBtn = document.getElementById('direct-whatsapp-submit');

  let directState = {
    product: null,
    variant: null,
    quantity: 1,
  };

  function showDirectError(msg) {
    if (!directErrorEl) return;
    if (!msg) {
      directErrorEl.classList.remove('show');
      directErrorEl.textContent = '';
      return;
    }
    directErrorEl.textContent = msg;
    directErrorEl.classList.add('show');
  }

  function getDirectSelectedCity() {
    if (!directCitySelect || !directCitySelect.value) return null;
    const id = Number(directCitySelect.value);
    return cities.find((c) => Number(c.id) === id) || null;
  }

  function updateDirectTotals() {
    if (!directState.variant) return;
    const subtotal = Number(directState.variant.price) * Number(directState.quantity);
    const selectedCity = getDirectSelectedCity();
    const deliveryFee = selectedCity ? Number(selectedCity.delivery_fee || 0) : 0;
    const total = subtotal + deliveryFee;

    if (directQtyVal) directQtyVal.textContent = String(directState.quantity);
    if (directSubtotalEl) directSubtotalEl.textContent = formatMoney(subtotal);
    if (directDeliveryEl) {
      if (!selectedCity) {
        directDeliveryEl.textContent = `0 ${currency}`;
      } else if (deliveryFee === 0) {
        directDeliveryEl.textContent = t.freeDelivery || 'Gratuit';
      } else {
        directDeliveryEl.textContent = formatMoney(deliveryFee);
      }
    }
    if (directTotalEl) directTotalEl.textContent = formatMoney(total);
  }

  function openDirectOrderModal(productId, variantId) {
    const product = products.find((p) => Number(p.id) === Number(productId));
    if (!product || !directModal) return;
    const variant =
      (product.variants || []).find((v) => Number(v.id) === Number(variantId)) ||
      (product.variants || []).find((v) => v.in_stock);
    if (!variant || !variant.in_stock) return;

    directState = { product, variant, quantity: 1 };
    showDirectError('');

    if (directImg) {
      directImg.src = product.image_url || '/images/perfume-oud.svg';
      directImg.alt = pick(product, 'name');
    }
    if (directName) directName.textContent = pick(product, 'name');
    if (directMeta) {
      directMeta.textContent = `${variant.volume_label} · ${formatMoney(variant.price)}`;
    }

    if (directCitySelect) {
      try {
        const savedCity = localStorage.getItem(CITY_KEY);
        if (savedCity) directCitySelect.value = savedCity;
      } catch (_) {}
    }

    updateDirectTotals();
    if (quickViewModal) quickViewModal.classList.remove('open');
    directModal.classList.add('open');
  }

  if (directCitySelect) {
    directCitySelect.addEventListener('change', () => {
      try {
        localStorage.setItem(CITY_KEY, directCitySelect.value);
      } catch (_) {}
      if (citySelect) {
        citySelect.value = directCitySelect.value;
        updateTotals();
      }
      updateDirectTotals();
    });
  }

  if (directQtyDec) {
    directQtyDec.addEventListener('click', () => {
      if (directState.quantity > 1) {
        directState.quantity -= 1;
        updateDirectTotals();
      }
    });
  }

  if (directQtyInc) {
    directQtyInc.addEventListener('click', () => {
      directState.quantity = Math.min(50, directState.quantity + 1);
      updateDirectTotals();
    });
  }

  if (closeDirectBtn && directModal) {
    closeDirectBtn.addEventListener('click', () => directModal.classList.remove('open'));
    directModal.addEventListener('click', (e) => {
      if (e.target === directModal) directModal.classList.remove('open');
    });
  }

  if (directSubmitBtn) {
    directSubmitBtn.addEventListener('click', () => {
      showDirectError('');
      if (!directState.product || !directState.variant) return;

      const name = (document.getElementById('direct-name')?.value || '').trim();
      const phone = (document.getElementById('direct-phone')?.value || '').trim();
      const address = (document.getElementById('direct-address')?.value || '').trim();
      const notes = (document.getElementById('direct-notes')?.value || '').trim();
      const selectedCity = getDirectSelectedCity();

      if (!name || !phone || !address || !selectedCity) {
        showDirectError(t.validationMissingFields);
        return;
      }

      const customer = {
        name,
        phone,
        address,
        notes,
        cityId: Number(selectedCity.id),
      };

      const itemSnapshot = [
        {
          product_id: directState.product.id,
          variant_id: directState.variant.id,
          name_fr: directState.product.name_fr,
          name_ar: directState.product.name_ar,
          volume_label: directState.variant.volume_label,
          price: Number(directState.variant.price),
          image_url: directState.product.image_url || '/images/perfume-oud.svg',
          quantity: directState.quantity,
        },
      ];

      completeOrderAndMaybeOpenWhatsapp({
        customer,
        itemsSnapshot: itemSnapshot,
        selectedCity,
        triggerBtn: directSubmitBtn,
        showError: showDirectError,
        openWhatsapp: true,
        onSuccess: () => {
          if (directModal) directModal.classList.remove('open');
        },
      });
    });
  }

  [closeSuccessBtn, continueShoppingBtn].forEach((btn) => {
    if (btn && successModal) {
      btn.addEventListener('click', () => successModal.classList.remove('open'));
    }
  });
})();
