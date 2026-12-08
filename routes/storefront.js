const crypto = require('crypto');
const express = require('express');
const { query } = require('../config/db');

const router = express.Router();

const DEFAULT_SETTINGS = {
  store_name_fr: 'Maison Atlas',
  store_name_ar: 'دار أطلس للعطور',
  logo_url: '',
  whatsapp_number: '212600000000',
  currency: 'MAD',
  hero_title_fr: "L'Art de la Haute Parfumerie",
  hero_title_ar: 'فن العطور الفاخرة',
  hero_subtitle_fr: 'Des extraits rares livrés partout au Maroc.',
  hero_subtitle_ar: 'خلاصات عطرية نادرة مع التوصيل لجميع المدن.',
  footer_text_fr: 'Maison Atlas — Haute Parfumerie',
  footer_text_ar: 'دار أطلس للعطور الفاخرة',
};

async function loadSettings() {
  const result = await query('SELECT * FROM settings ORDER BY id ASC LIMIT 1');
  return result.rows[0] || DEFAULT_SETTINGS;
}

async function loadActiveCities() {
  const result = await query(
    'SELECT id, name_fr, name_ar, delivery_fee::float8 AS delivery_fee, active FROM cities WHERE active = TRUE ORDER BY name_fr ASC'
  );
  return result.rows;
}

async function loadCatalogProducts(onlyActive = true) {
  const productSql = onlyActive
    ? 'SELECT * FROM products WHERE active = TRUE ORDER BY featured DESC, created_at DESC, id ASC'
    : 'SELECT * FROM products ORDER BY featured DESC, created_at DESC, id ASC';

  const [productsRes, variantsRes] = await Promise.all([
    query(productSql),
    query(
      'SELECT id, product_id, volume_label, price::float8 AS price, in_stock FROM product_variants ORDER BY price ASC, id ASC'
    ),
  ]);

  const variantsByProduct = new Map();
  for (const v of variantsRes.rows) {
    if (!variantsByProduct.has(v.product_id)) {
      variantsByProduct.set(v.product_id, []);
    }
    variantsByProduct.get(v.product_id).push(v);
  }

  return productsRes.rows.map((p) => {
    const variants = variantsByProduct.get(p.id) || [];
    const startingPrice =
      variants.length > 0 ? Math.min(...variants.map((v) => Number(v.price))) : 0;
    return {
      ...p,
      variants,
      starting_price: startingPrice,
    };
  });
}

function safeJsonForHtml(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

function generateOrderCode() {
  const num = crypto.randomInt(1000, 99999);
  return `ORD-${num}`;
}

router.get('/health', async (_req, res) => {
  try {
    await query('SELECT 1');
    res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(503).json({ status: 'error', error: err.message });
  }
});

router.get('/', async (req, res, next) => {
  try {
    const [settings, cities, products] = await Promise.all([
      loadSettings(),
      loadActiveCities(),
      loadCatalogProducts(true),
    ]);

    res.render('storefront/index', {
      settings,
      cities,
      products,
      catalogJson: safeJsonForHtml(products),
      citiesJson: safeJsonForHtml(cities),
      settingsJson: safeJsonForHtml(settings),
      pageTitle: res.locals.pick(settings, 'store_name'),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/product/:id', async (req, res, next) => {
  try {
    const productId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(404).render('storefront/not-found', {
        settings: await loadSettings(),
        cities: await loadActiveCities(),
        citiesJson: safeJsonForHtml([]),
        settingsJson: safeJsonForHtml({}),
      });
    }

    const [settings, cities, products] = await Promise.all([
      loadSettings(),
      loadActiveCities(),
      loadCatalogProducts(true),
    ]);

    const product = products.find((p) => p.id === productId);
    if (!product) {
      return res.status(404).render('storefront/not-found', {
        settings,
        cities,
        citiesJson: safeJsonForHtml(cities),
        settingsJson: safeJsonForHtml(settings),
        pageTitle: '404',
      });
    }

    const related = products
      .filter((p) => p.id !== product.id && p.category === product.category)
      .slice(0, 3);

    return res.render('storefront/product', {
      settings,
      cities,
      product,
      related,
      catalogJson: safeJsonForHtml(products),
      citiesJson: safeJsonForHtml(cities),
      settingsJson: safeJsonForHtml(settings),
      pageTitle: `${res.locals.pick(product, 'name')} — ${res.locals.pick(settings, 'store_name')}`,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/api/catalog', async (_req, res, next) => {
  try {
    const [settings, cities, products] = await Promise.all([
      loadSettings(),
      loadActiveCities(),
      loadCatalogProducts(true),
    ]);
    res.json({ ok: true, settings, cities, products });
  } catch (err) {
    next(err);
  }
});

router.post('/api/orders', async (req, res, next) => {
  try {
    const {
      customer_name,
      customer_phone,
      city_id,
      delivery_address,
      notes,
      items,
    } = req.body || {};

    const cleanName = String(customer_name || '').trim();
    const cleanPhone = String(customer_phone || '').trim();
    const cleanAddress = String(delivery_address || '').trim();
    const cleanNotes = String(notes || '').trim();
    const parsedCityId = Number.parseInt(city_id, 10);

    if (!cleanName || !cleanPhone || !cleanAddress || !Number.isInteger(parsedCityId)) {
      return res.status(400).json({
        ok: false,
        error: res.locals.t.validationMissingFields,
      });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        ok: false,
        error: res.locals.t.validationCartEmpty,
      });
    }

    // Merge duplicate variant_ids cleanly
    const qtyByVariant = new Map();
    for (const rawItem of items) {
      const variantId = Number.parseInt(rawItem && rawItem.variant_id, 10);
      const quantity = Number.parseInt(rawItem && rawItem.quantity, 10);
      if (!Number.isInteger(variantId) || variantId <= 0 || !Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
        return res.status(400).json({
          ok: false,
          error: 'Invalid cart item or quantity.',
        });
      }
      qtyByVariant.set(variantId, (qtyByVariant.get(variantId) || 0) + quantity);
    }

    // Authoritative lookup of city
    const cityRes = await query(
      'SELECT id, name_fr, name_ar, delivery_fee::float8 AS delivery_fee FROM cities WHERE id = $1 AND active = TRUE',
      [parsedCityId]
    );
    const city = cityRes.rows[0];
    if (!city) {
      return res.status(400).json({
        ok: false,
        error: 'Selected delivery city is invalid or unavailable.',
      });
    }

    // Authoritative lookup of variants & active products
    const variantIds = Array.from(qtyByVariant.keys());
    const variantsRes = await query(
      `SELECT
        pv.id AS variant_id,
        pv.volume_label,
        pv.price::float8 AS price,
        pv.in_stock,
        p.id AS product_id,
        p.name_fr,
        p.name_ar,
        p.image_url,
        p.active AS product_active
      FROM product_variants pv
      JOIN products p ON p.id = pv.product_id
      WHERE pv.id = ANY($1::int[])`,
      [variantIds]
    );

    if (variantsRes.rows.length !== variantIds.length) {
      return res.status(400).json({
        ok: false,
        error: 'One or more selected perfume variants no longer exist.',
      });
    }

    const itemsSnapshot = [];
    let subtotal = 0;

    for (const row of variantsRes.rows) {
      if (!row.product_active || !row.in_stock) {
        return res.status(400).json({
          ok: false,
          error: `${row.name_fr} (${row.volume_label}) is currently out of stock.`,
        });
      }
      const quantity = qtyByVariant.get(row.variant_id);
      const unitPrice = Number(row.price);
      const lineTotal = Math.round(unitPrice * quantity * 100) / 100;
      subtotal += lineTotal;

      itemsSnapshot.push({
        product_id: row.product_id,
        variant_id: row.variant_id,
        name_fr: row.name_fr,
        name_ar: row.name_ar,
        volume_label: row.volume_label,
        unit_price: unitPrice,
        quantity,
        line_total: lineTotal,
        image_url: row.image_url,
      });
    }

    subtotal = Math.round(subtotal * 100) / 100;
    const deliveryFee = Math.round(Number(city.delivery_fee) * 100) / 100;
    const total = Math.round((subtotal + deliveryFee) * 100) / 100;
    const citySnapshot =
      city.name_ar && city.name_ar !== city.name_fr
        ? `${city.name_fr} / ${city.name_ar}`
        : city.name_fr;

    let insertedOrder = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const orderCode = generateOrderCode();
      try {
        const insertRes = await query(
          `INSERT INTO orders (
            order_code,
            customer_name,
            customer_phone,
            city_id,
            city_name_snapshot,
            delivery_address,
            notes,
            items_json,
            subtotal,
            delivery_fee,
            total,
            status
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, 'pending')
          RETURNING id, order_code, customer_name, customer_phone, city_name_snapshot, subtotal::float8, delivery_fee::float8, total::float8, status, created_at`,
          [
            orderCode,
            cleanName,
            cleanPhone,
            city.id,
            citySnapshot,
            cleanAddress,
            cleanNotes,
            JSON.stringify(itemsSnapshot),
            subtotal,
            deliveryFee,
            total,
          ]
        );
        insertedOrder = insertRes.rows[0];
        break;
      } catch (err) {
        if (err.code === '23505' && attempt < 4) {
          continue;
        }
        throw err;
      }
    }

    return res.status(201).json({
      ok: true,
      order: insertedOrder,
      items: itemsSnapshot,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
module.exports.loadSettings = loadSettings;
module.exports.loadActiveCities = loadActiveCities;
module.exports.loadCatalogProducts = loadCatalogProducts;
