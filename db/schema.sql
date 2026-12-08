-- Bilingual Perfume Store Schema (Neon Serverless PostgreSQL)

CREATE TABLE IF NOT EXISTS settings (
  id SERIAL PRIMARY KEY,
  store_name_fr VARCHAR(150) NOT NULL,
  store_name_ar VARCHAR(150) NOT NULL,
  logo_url TEXT DEFAULT '',
  whatsapp_number VARCHAR(30) NOT NULL DEFAULT '212600000000',
  currency VARCHAR(16) NOT NULL DEFAULT 'MAD',
  hero_title_fr TEXT NOT NULL,
  hero_title_ar TEXT NOT NULL,
  hero_subtitle_fr TEXT NOT NULL,
  hero_subtitle_ar TEXT NOT NULL,
  footer_text_fr TEXT NOT NULL,
  footer_text_ar TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cities (
  id SERIAL PRIMARY KEY,
  name_fr VARCHAR(120) NOT NULL,
  name_ar VARCHAR(120) NOT NULL,
  delivery_fee NUMERIC(10, 2) NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  name_fr VARCHAR(180) NOT NULL,
  name_ar VARCHAR(180) NOT NULL,
  description_fr TEXT NOT NULL DEFAULT '',
  description_ar TEXT NOT NULL DEFAULT '',
  notes_fr TEXT NOT NULL DEFAULT '',
  notes_ar TEXT NOT NULL DEFAULT '',
  category VARCHAR(30) NOT NULL CHECK (category IN ('homme', 'femme', 'unisexe', 'oriental')),
  image_url TEXT NOT NULL DEFAULT '',
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS product_variants (
  id SERIAL PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  volume_label VARCHAR(50) NOT NULL,
  price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  in_stock BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS orders (
  id SERIAL PRIMARY KEY,
  order_code VARCHAR(30) UNIQUE NOT NULL,
  customer_name VARCHAR(150) NOT NULL,
  customer_phone VARCHAR(40) NOT NULL,
  city_id INTEGER REFERENCES cities(id) ON DELETE SET NULL,
  city_name_snapshot VARCHAR(150) NOT NULL,
  delivery_address TEXT NOT NULL,
  notes TEXT DEFAULT '',
  items_json JSONB NOT NULL,
  subtotal NUMERIC(10, 2) NOT NULL,
  delivery_fee NUMERIC(10, 2) NOT NULL,
  total NUMERIC(10, 2) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'delivered', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Persistent session store for connect-pg-simple
CREATE TABLE IF NOT EXISTS user_sessions (
  sid VARCHAR NOT NULL COLLATE "default" PRIMARY KEY,
  sess JSON NOT NULL,
  expire TIMESTAMP(6) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_expire ON user_sessions (expire);
CREATE INDEX IF NOT EXISTS idx_product_variants_product_id ON product_variants (product_id);
CREATE INDEX IF NOT EXISTS idx_products_category_active ON products (category, active);
CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders (status, created_at DESC);
