require('dotenv').config();

const path = require('path');
const express = require('express');
const compression = require('compression');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const pgSession = require('connect-pg-simple')(session);

const { pool } = require('./config/db');
const { initDatabase } = require('./db/init');
const { i18nMiddleware } = require('./middleware/i18n');
const storefrontRoutes = require('./routes/storefront');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = Number.parseInt(process.env.PORT, 10) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Required behind Heroku's TLS terminating reverse proxy for secure session cookies
app.set('trust proxy', 1);
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Enforce HTTPS behind Heroku's router in production (allows ACME HTTP-01 challenges)
if (isProduction && process.env.FORCE_HTTPS !== 'false') {
  app.use((req, res, next) => {
    const proto = req.headers['x-forwarded-proto'];
    if (proto && proto !== 'https' && !req.path.startsWith('/.well-known/')) {
      return res.redirect(301, `https://${req.headers.host}${req.originalUrl}`);
    }
    return next();
  });
}

app.use(
  helmet({
    contentSecurityPolicy: false,
  })
);
app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

app.use(
  session({
    store: new pgSession({
      pool,
      tableName: 'user_sessions',
      createTableIfMissing: true,
    }),
    secret: process.env.SESSION_SECRET || 'dev-session-secret-change-in-heroku',
    resave: false,
    saveUninitialized: false,
    proxy: true,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProduction,
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    },
  })
);

app.use(i18nMiddleware);

app.use('/', storefrontRoutes);
app.use('/admin', adminRoutes);

// 404 Handler
app.use(async (req, res, next) => {
  try {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ ok: false, error: 'Endpoint not found' });
    }
    const [settings, cities] = await Promise.all([
      storefrontRoutes.loadSettings(),
      storefrontRoutes.loadActiveCities(),
    ]);
    return res.status(404).render('storefront/not-found', {
      settings,
      cities,
      citiesJson: JSON.stringify(cities).replace(/</g, '\\u003c'),
      settingsJson: JSON.stringify(settings).replace(/</g, '\\u003c'),
      pageTitle: '404',
    });
  } catch (err) {
    return next(err);
  }
});

// Global Error Handler (including Multer upload errors)
app.use((err, req, res, _next) => {
  console.error('[App Error]', err);

  const wantsJson = Boolean(
    req.xhr || (req.headers.accept && req.headers.accept.includes('application/json'))
  );

  if (err && (err.name === 'MulterError' || err.code === 'INVALID_FILE_TYPE')) {
    if (wantsJson || (req.originalUrl && req.originalUrl.startsWith('/api/'))) {
      return res.status(400).json({ ok: false, error: err.message || 'Image upload failed' });
    }
    const message = encodeURIComponent(err.message || 'Image upload failed');
    if (req.originalUrl && req.originalUrl.startsWith('/admin')) {
      return res.redirect(`/admin/products?err=${message}`);
    }
    return res.status(400).json({ ok: false, error: err.message });
  }

  if (wantsJson || (req.originalUrl && req.originalUrl.startsWith('/api/'))) {
    return res
      .status(err && err.http_code >= 400 && err.http_code < 600 ? err.http_code : 500)
      .json({ ok: false, error: (err && err.message) || 'Internal server error' });
  }

  return res.status(500).send('Internal Server Error');
});

let server;

async function start() {
  if (!process.env.DATABASE_URL) {
    console.warn('[Startup] DATABASE_URL is not set. Waiting for Neon Postgres configuration...');
  }

  await initDatabase();

  server = app.listen(PORT, () => {
    console.log(`[Server] Listening on port ${PORT} (${process.env.NODE_ENV || 'development'})`);
  });
}

function shutdown(signal) {
  console.log(`[Server] Received ${signal}, shutting down gracefully...`);
  if (server) {
    server.close(async () => {
      await pool.end().catch(() => {});
      process.exit(0);
    });
  } else {
    pool.end().catch(() => {}).finally(() => process.exit(0));
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

start().catch((err) => {
  console.error('[Startup] Failed to start application:', err);
  process.exit(1);
});
