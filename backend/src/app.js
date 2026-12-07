const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const { env } = require('./config/env');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/error');

function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, contentSecurityPolicy: false }));
  // Allowed: no Origin header, a CLIENT_ORIGIN entry, or the API's own host
  // (frontend and API served from one domain, as on Vercel).
  const sameHost = (origin, host) => {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  };
  app.use(
    cors((req, cb) => {
      const origin = req.headers.origin;
      if (!origin || env.clientOrigins.includes(origin) || sameHost(origin, req.headers['x-forwarded-host'] || req.headers.host)) return cb(null, { origin: true });
      cb(new Error('Not allowed by CORS'));
    })
  );
  app.use(compression());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  if (env.nodeEnv !== 'test') app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));

  app.use('/uploads', express.static(env.uploadDir, { maxAge: '7d' }));
  app.use('/api', routes);
  app.use('/api', notFound);

  // Optional: serve the built React app (single-server deployment).
  if (env.serveClient && fs.existsSync(env.clientDist)) {
    app.use(express.static(env.clientDist));
    app.get('*', (_req, res) => res.sendFile(path.join(env.clientDist, 'index.html')));
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
