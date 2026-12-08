const express = require('express');
const { query, getClient } = require('../config/db');
const { upload, isCloudinaryEnabled, getUploadedImageUrl } = require('../config/upload');
const { verifyAdminPassword, requireAdmin } = require('../middleware/auth');
const { loadSettings } = require('./storefront');

const router = express.Router();

const ALLOWED_CATEGORIES = ['homme', 'femme', 'unisexe', 'oriental'];
const ALLOWED_ORDER_STATUSES = ['pending', 'confirmed', 'delivered', 'cancelled'];

function wantsJson(req) {
  return Boolean(
    req.xhr || (req.headers.accept && req.headers.accept.includes('application/json'))
  );
}

function fallbackAr(arVal, frVal) {
  return String(arVal || '').trim() || String(frVal || '').trim();
}

function parseVariantsFromBody(body) {
  if (body.variants_json && String(body.variants_json).trim() !== '') {
    const parsed = JSON.parse(body.variants_json);
    if (Array.isArray(parsed)) {
      return parsed
        .map((v) => ({
          id: v.id ? Number.parseInt(v.id, 10) : null,
          volume_label: String(v.volume_label || '').trim(),
          price: Number.parseFloat(v.price),
          in_stock: Boolean(v.in_stock),
        }))
        .filter((v) => v.volume_label && Number.isFinite(v.price) && v.price >= 0);
    }
  }

  const volumes = Array.isArray(body['variant_volume[]'])
    ? body['variant_volume[]']
    : body['variant_volume[]']
    ? [body['variant_volume[]']]
    : Array.isArray(body.variant_volume)
    ? body.variant_volume
    : body.variant_volume
    ? [body.variant_volume]
    : [];

  const prices = Array.isArray(body['variant_price[]'])
    ? body['variant_price[]']
    : body['variant_price[]']
    ? [body['variant_price[]']]
    : Array.isArray(body.variant_price)
    ? body.variant_price
    : body.variant_price
    ? [body.variant_price]
    : [];

  const out = [];
  for (let i = 0; i < volumes.length; i++) {
    const label = String(volumes[i] || '').trim();
    const price = Number.parseFloat(prices[i]);
    if (label && Number.isFinite(price) && price >= 0) {
      out.push({ id: null, volume_label: label, price, in_stock: true });
    }
  }
  return out;
}

// Public Admin Auth Routes
router.get('/login', async (req, res, next) => {
  try {
    if (req.session && req.session.isAdmin === true) {
      return res.redirect('/admin');
    }
    const settings = await loadSettings();
    return res.render('admin/login', {
      settings,
      error: req.query.error ? res.locals.t.invalidPassword : null,
      pageTitle: res.locals.t.adminLoginTitle,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const password = String((req.body && req.body.password) || '');
    if (!verifyAdminPassword(password)) {
      const settings = await loadSettings();
      return res.status(401).render('admin/login', {
        settings,
        error: res.locals.t.invalidPassword,
        pageTitle: res.locals.t.adminLoginTitle,
      });
    }

    return req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.isAdmin = true;
      return req.session.save((saveErr) => {
        if (saveErr) return next(saveErr);
        return res.redirect('/admin');
      });
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/admin/login');
  });
});

// Protect all routes below
router.use(requireAdmin);

router.use(async (req, res, next) => {
  try {
    res.locals.settings = await loadSettings();
    res.locals.isCloudinaryEnabled = isCloudinaryEnabled;
    res.locals.flash = req.query.msg || null;
    res.locals.flashError = req.query.err || null;
    next();
  } catch (err) {
    next(err);
  }
});

// Dashboard Overview
router.get('/', async (_req, res, next) => {
  try {
    const [kpiRes, recentOrdersRes] = await Promise.all([
      query(`
        SELECT
          (SELECT COUNT(*)::int FROM orders) AS total_orders,
          (SELECT COUNT(*)::int FROM orders WHERE status = 'pending') AS pending_orders,
          (SELECT COALESCE(SUM(total), 0)::float8 FROM orders WHERE status IN ('confirmed', 'delivered')) AS total_revenue,
          (SELECT COUNT(*)::int FROM products WHERE active = TRUE) AS active_products,
          (SELECT COUNT(*)::int FROM cities WHERE active = TRUE) AS active_cities
      `),
      query('SELECT * FROM orders ORDER BY created_at DESC LIMIT 8'),
    ]);

    res.render('admin/dashboard', {
      kpis: kpiRes.rows[0],
      recentOrders: recentOrdersRes.rows,
      activeNav: 'dashboard',
      pageTitle: res.locals.t.navDashboard,
    });
  } catch (err) {
    next(err);
  }
});

// Products List
router.get('/products', async (_req, res, next) => {
  try {
    const [productsRes, variantsRes] = await Promise.all([
      query('SELECT * FROM products ORDER BY created_at DESC, id DESC'),
      query('SELECT * FROM product_variants ORDER BY price ASC, id ASC'),
    ]);

    const variantsMap = new Map();
    for (const v of variantsRes.rows) {
      if (!variantsMap.has(v.product_id)) variantsMap.set(v.product_id, []);
      variantsMap.get(v.product_id).push(v);
    }

    const products = productsRes.rows.map((p) => ({
      ...p,
      variants: variantsMap.get(p.id) || [],
    }));

    res.render('admin/products', {
      products,
      activeNav: 'products',
      pageTitle: res.locals.t.navProducts,
    });
  } catch (err) {
    next(err);
  }
});

// New Product Form
router.get('/products/new', (_req, res) => {
  res.render('admin/product-form', {
    product: null,
    variants: [
      { id: null, volume_label: '30ml', price: 300, in_stock: true },
      { id: null, volume_label: '50ml', price: 450, in_stock: true },
      { id: null, volume_label: '100ml', price: 700, in_stock: true },
    ],
    activeNav: 'products',
    pageTitle: res.locals.t.newProduct,
  });
});

// Create Product + Variants
router.post('/products', upload.single('image'), async (req, res, next) => {
  const client = await getClient();
  try {
    const {
      name_fr,
      name_ar,
      description_fr,
      description_ar,
      notes_fr,
      notes_ar,
      category,
      image_url_existing,
      featured,
      active,
    } = req.body;

    const cleanNameFr = String(name_fr || '').trim();
    const cleanNameAr = fallbackAr(name_ar, cleanNameFr);
    const cleanDescFr = String(description_fr || '').trim();
    const cleanDescAr = fallbackAr(description_ar, cleanDescFr);
    const cleanNotesFr = String(notes_fr || '').trim();
    const cleanNotesAr = fallbackAr(notes_ar, cleanNotesFr);
    const cleanCategory = ALLOWED_CATEGORIES.includes(category) ? category : 'unisexe';
    const uploadedUrl = getUploadedImageUrl(req.file);
    const finalImageUrl =
      uploadedUrl || String(image_url_existing || '').trim() || '/images/perfume-oud.svg';

    const variants = parseVariantsFromBody(req.body);
    if (!cleanNameFr) {
      if (wantsJson(req)) {
        return res.status(400).json({ ok: false, error: 'Product Name (FR) is required.' });
      }
      return res.redirect('/admin/products/new?err=Product+Name+(FR)+is+required');
    }
    if (variants.length === 0) {
      if (wantsJson(req)) {
        return res
          .status(400)
          .json({ ok: false, error: 'At least one valid bottle volume variant is required.' });
      }
      return res.redirect('/admin/products/new?err=At+least+one+volume+variant+is+required');
    }

    await client.query('BEGIN');
    const prodRes = await client.query(
      `INSERT INTO products (
        name_fr, name_ar, description_fr, description_ar,
        notes_fr, notes_ar, category, image_url, featured, active
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *`,
      [
        cleanNameFr,
        cleanNameAr,
        cleanDescFr,
        cleanDescAr,
        cleanNotesFr,
        cleanNotesAr,
        cleanCategory,
        finalImageUrl,
        featured === 'on' || featured === 'true',
        active === 'on' || active === 'true',
      ]
    );

    const savedProduct = prodRes.rows[0];
    const savedVariants = [];
    for (const v of variants) {
      const insVar = await client.query(
        'INSERT INTO product_variants (product_id, volume_label, price, in_stock) VALUES ($1, $2, $3, $4) RETURNING id, volume_label, price::float8 AS price, in_stock',
        [savedProduct.id, v.volume_label, v.price, v.in_stock]
      );
      savedVariants.push(insVar.rows[0]);
    }

    await client.query('COMMIT');
    if (wantsJson(req)) {
      return res.status(201).json({
        ok: true,
        product: savedProduct,
        variants: savedVariants,
        message: 'Product created and saved.',
      });
    }
    return res.redirect('/admin/products?msg=Product+created');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    return next(err);
  } finally {
    client.release();
  }
});

// Edit Product Form
router.get('/products/:id/edit', async (req, res, next) => {
  try {
    const productId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(productId)) return res.redirect('/admin/products');

    const [prodRes, varRes] = await Promise.all([
      query('SELECT * FROM products WHERE id = $1', [productId]),
      query(
        'SELECT id, volume_label, price::float8 AS price, in_stock FROM product_variants WHERE product_id = $1 ORDER BY price ASC, id ASC',
        [productId]
      ),
    ]);

    if (!prodRes.rows[0]) {
      return res.redirect('/admin/products?err=Product+not+found');
    }

    return res.render('admin/product-form', {
      product: prodRes.rows[0],
      variants: varRes.rows,
      activeNav: 'products',
      pageTitle: res.locals.t.editProduct,
    });
  } catch (err) {
    return next(err);
  }
});

// Update Product + Sync Variants
router.post('/products/:id', upload.single('image'), async (req, res, next) => {
  const client = await getClient();
  try {
    const productId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(productId)) {
      if (wantsJson(req)) return res.status(400).json({ ok: false, error: 'Invalid product ID.' });
      return res.redirect('/admin/products');
    }

    const existingRes = await client.query('SELECT * FROM products WHERE id = $1', [productId]);
    if (!existingRes.rows[0]) {
      if (wantsJson(req)) return res.status(404).json({ ok: false, error: 'Product not found.' });
      return res.redirect('/admin/products?err=Product+not+found');
    }

    const {
      name_fr,
      name_ar,
      description_fr,
      description_ar,
      notes_fr,
      notes_ar,
      category,
      image_url_existing,
      featured,
      active,
    } = req.body;

    const cleanNameFr = String(name_fr || '').trim();
    const cleanNameAr = fallbackAr(name_ar, cleanNameFr);
    const cleanDescFr = String(description_fr || '').trim();
    const cleanDescAr = fallbackAr(description_ar, cleanDescFr);
    const cleanNotesFr = String(notes_fr || '').trim();
    const cleanNotesAr = fallbackAr(notes_ar, cleanNotesFr);
    const cleanCategory = ALLOWED_CATEGORIES.includes(category) ? category : 'unisexe';
    const uploadedUrl = getUploadedImageUrl(req.file);
    const finalImageUrl =
      uploadedUrl ||
      String(image_url_existing || '').trim() ||
      existingRes.rows[0].image_url;

    const variants = parseVariantsFromBody(req.body);
    if (!cleanNameFr) {
      if (wantsJson(req)) {
        return res.status(400).json({ ok: false, error: 'Product Name (FR) is required.' });
      }
      return res.redirect(`/admin/products/${productId}/edit?err=Product+Name+(FR)+is+required`);
    }
    if (variants.length === 0) {
      if (wantsJson(req)) {
        return res
          .status(400)
          .json({ ok: false, error: 'At least one valid bottle volume variant is required.' });
      }
      return res.redirect(`/admin/products/${productId}/edit?err=At+least+one+variant+is+required`);
    }

    await client.query('BEGIN');
    const updatedRes = await client.query(
      `UPDATE products SET
        name_fr = $1,
        name_ar = $2,
        description_fr = $3,
        description_ar = $4,
        notes_fr = $5,
        notes_ar = $6,
        category = $7,
        image_url = $8,
        featured = $9,
        active = $10
      WHERE id = $11
      RETURNING *`,
      [
        cleanNameFr,
        cleanNameAr,
        cleanDescFr,
        cleanDescAr,
        cleanNotesFr,
        cleanNotesAr,
        cleanCategory,
        finalImageUrl,
        featured === 'on' || featured === 'true',
        active === 'on' || active === 'true',
        productId,
      ]
    );

    const keepIds = [];
    const savedVariants = [];
    for (const v of variants) {
      if (v.id && Number.isInteger(v.id)) {
        const upd = await client.query(
          'UPDATE product_variants SET volume_label = $1, price = $2, in_stock = $3 WHERE id = $4 AND product_id = $5 RETURNING id, volume_label, price::float8 AS price, in_stock',
          [v.volume_label, v.price, v.in_stock, v.id, productId]
        );
        if (upd.rows[0]) {
          keepIds.push(upd.rows[0].id);
          savedVariants.push(upd.rows[0]);
          continue;
        }
      }
      const ins = await client.query(
        'INSERT INTO product_variants (product_id, volume_label, price, in_stock) VALUES ($1, $2, $3, $4) RETURNING id, volume_label, price::float8 AS price, in_stock',
        [productId, v.volume_label, v.price, v.in_stock]
      );
      keepIds.push(ins.rows[0].id);
      savedVariants.push(ins.rows[0]);
    }

    if (keepIds.length > 0) {
      await client.query(
        'DELETE FROM product_variants WHERE product_id = $1 AND NOT (id = ANY($2::int[]))',
        [productId, keepIds]
      );
    }

    await client.query('COMMIT');
    if (wantsJson(req)) {
      return res.status(200).json({
        ok: true,
        product: updatedRes.rows[0],
        variants: savedVariants,
        message: 'Product changes saved.',
      });
    }
    return res.redirect('/admin/products?msg=Product+updated');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    return next(err);
  } finally {
    client.release();
  }
});

// Delete Product
router.post('/products/:id/delete', async (req, res, next) => {
  try {
    const productId = Number.parseInt(req.params.id, 10);
    if (Number.isInteger(productId)) {
      await query('DELETE FROM products WHERE id = $1', [productId]);
    }
    res.redirect('/admin/products?msg=Product+deleted');
  } catch (err) {
    next(err);
  }
});

// Orders Management (filterable)
router.get('/orders', async (req, res, next) => {
  try {
    const statusFilter = ALLOWED_ORDER_STATUSES.includes(req.query.status)
      ? req.query.status
      : '';
    const searchQuery = String(req.query.q || '').trim();

    const conditions = [];
    const params = [];

    if (statusFilter) {
      params.push(statusFilter);
      conditions.push(`status = $${params.length}`);
    }

    if (searchQuery) {
      params.push(`%${searchQuery}%`);
      const idx = params.length;
      conditions.push(
        `(order_code ILIKE $${idx} OR customer_name ILIKE $${idx} OR customer_phone ILIKE $${idx})`
      );
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const ordersRes = await query(
      `SELECT * FROM orders ${whereClause} ORDER BY created_at DESC LIMIT 200`,
      params
    );

    res.render('admin/orders', {
      orders: ordersRes.rows,
      statusFilter,
      searchQuery,
      allowedStatuses: ALLOWED_ORDER_STATUSES,
      activeNav: 'orders',
      pageTitle: res.locals.t.navOrders,
    });
  } catch (err) {
    next(err);
  }
});

// Update Order Status
router.post('/orders/:id/status', async (req, res, next) => {
  try {
    const orderId = Number.parseInt(req.params.id, 10);
    const nextStatus = String((req.body && req.body.status) || '').trim();

    if (!Number.isInteger(orderId) || !ALLOWED_ORDER_STATUSES.includes(nextStatus)) {
      if (req.xhr || (req.headers.accept && req.headers.accept.includes('application/json'))) {
        return res.status(400).json({ ok: false, error: 'Invalid status' });
      }
      return res.redirect('/admin/orders?err=Invalid+status');
    }

    await query('UPDATE orders SET status = $1 WHERE id = $2', [nextStatus, orderId]);

    if (req.xhr || (req.headers.accept && req.headers.accept.includes('application/json'))) {
      return res.json({
        ok: true,
        status: nextStatus,
        label: res.locals.t.statusLabels[nextStatus] || nextStatus,
      });
    }

    return res.redirect('/admin/orders?msg=Status+updated');
  } catch (err) {
    return next(err);
  }
});

// Settings & Cities Management
router.get('/settings', async (_req, res, next) => {
  try {
    const citiesRes = await query(
      'SELECT id, name_fr, name_ar, delivery_fee::float8 AS delivery_fee, active FROM cities ORDER BY name_fr ASC'
    );
    res.render('admin/settings', {
      cities: citiesRes.rows,
      activeNav: 'settings',
      pageTitle: res.locals.t.navSettings,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/settings', upload.single('logo'), async (req, res, next) => {
  try {
    const current = await loadSettings();
    const {
      store_name_fr,
      store_name_ar,
      whatsapp_number,
      currency,
      hero_title_fr,
      hero_title_ar,
      hero_subtitle_fr,
      hero_subtitle_ar,
      footer_text_fr,
      footer_text_ar,
      remove_logo,
    } = req.body;

    const uploadedLogo = getUploadedImageUrl(req.file);
    let finalLogoUrl = current.logo_url || '';
    if (remove_logo === 'on' || remove_logo === 'true') {
      finalLogoUrl = '';
    }
    if (uploadedLogo) {
      finalLogoUrl = uploadedLogo;
    }

    const sanitizedWhatsapp = String(whatsapp_number || '').replace(/[^\d]/g, '') || '212600000000';

    const storeNameFr = String(store_name_fr || '').trim();
    const heroTitleFr = String(hero_title_fr || '').trim();
    const heroSubFr = String(hero_subtitle_fr || '').trim();
    const footerFr = String(footer_text_fr || '').trim();

    if (current && current.id) {
      await query(
        `UPDATE settings SET
          store_name_fr = $1,
          store_name_ar = $2,
          logo_url = $3,
          whatsapp_number = $4,
          currency = $5,
          hero_title_fr = $6,
          hero_title_ar = $7,
          hero_subtitle_fr = $8,
          hero_subtitle_ar = $9,
          footer_text_fr = $10,
          footer_text_ar = $11
        WHERE id = $12`,
        [
          storeNameFr,
          fallbackAr(store_name_ar, storeNameFr),
          finalLogoUrl,
          sanitizedWhatsapp,
          String(currency || 'MAD').trim() || 'MAD',
          heroTitleFr,
          fallbackAr(hero_title_ar, heroTitleFr),
          heroSubFr,
          fallbackAr(hero_subtitle_ar, heroSubFr),
          footerFr,
          fallbackAr(footer_text_ar, footerFr),
          current.id,
        ]
      );
    }

    res.redirect('/admin/settings?msg=Settings+saved');
  } catch (err) {
    next(err);
  }
});

router.post('/cities', async (req, res, next) => {
  try {
    const { name_fr, name_ar, delivery_fee, active } = req.body;
    const fee = Math.max(0, Number.parseFloat(delivery_fee) || 0);
    const cityNameFr = String(name_fr || '').trim();
    await query(
      'INSERT INTO cities (name_fr, name_ar, delivery_fee, active) VALUES ($1, $2, $3, $4)',
      [
        cityNameFr,
        fallbackAr(name_ar, cityNameFr),
        fee,
        active === 'on' || active === 'true',
      ]
    );
    res.redirect('/admin/settings?msg=City+added');
  } catch (err) {
    next(err);
  }
});

router.post('/cities/:id/edit', async (req, res, next) => {
  try {
    const cityId = Number.parseInt(req.params.id, 10);
    const { name_fr, name_ar, delivery_fee, active } = req.body;
    const fee = Math.max(0, Number.parseFloat(delivery_fee) || 0);
    const cityNameFr = String(name_fr || '').trim();
    if (Number.isInteger(cityId)) {
      await query(
        'UPDATE cities SET name_fr = $1, name_ar = $2, delivery_fee = $3, active = $4 WHERE id = $5',
        [
          cityNameFr,
          fallbackAr(name_ar, cityNameFr),
          fee,
          active === 'on' || active === 'true',
          cityId,
        ]
      );
    }
    res.redirect('/admin/settings?msg=City+updated');
  } catch (err) {
    next(err);
  }
});

router.post('/cities/:id/delete', async (req, res, next) => {
  try {
    const cityId = Number.parseInt(req.params.id, 10);
    if (Number.isInteger(cityId)) {
      await query('DELETE FROM cities WHERE id = $1', [cityId]);
    }
    res.redirect('/admin/settings?msg=City+deleted');
  } catch (err) {
    next(err);
  }
});

module.exports = router;
