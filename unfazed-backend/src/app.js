
import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

import authRoutes from './routes/authRoutes.js';
import therapistRoutes from './routes/therapistRoutes.js';
import coreRoutes from './routes/coreRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import Therapist from './models/Therapist.js';
import errorHandler from './middleware/errorHandler.js';
import { handleRazorpayWebhook } from './controllers/paymentWebhookController.js';

const app = express();

// Trust the Render reverse proxy for client IP detection.
app.set('trust proxy', 1);

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));

const frontendDist = path.resolve(
  currentDirectory,
  '../../unfazed-frontend/dist'
);

const frontendIndex = path.join(frontendDist, 'index.html');

// Configure allowed frontend origins.
const isProduction = process.env.NODE_ENV === 'production';

const clientOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map(url => url.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const allowedOrigins = isProduction
  ? clientOrigins
  : [
      'http://localhost:5173',
      'http://localhost:5174',
      'http://127.0.0.1:5173',
      'http://127.0.0.1:5174',
      'http://10.152.0.199:5173',
      'http://10.152.0.199:5174',
      ...clientOrigins
    ];

if (isProduction && allowedOrigins.length === 0) {
  throw new Error('CLIENT_URL must be configured in production.');
}

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin.replace(/\/+$/, ''))) {
      return callback(null, true);
    }

    return callback(new Error('Origin not allowed by CORS.'));
  },
  credentials: true
}));

// Preserve the raw request body for Razorpay signature verification.
app.post(
  '/api/payments/razorpay/webhook',
  express.raw({ type: 'application/json', limit: '2mb' }),
  handleRazorpayWebhook
);

app.use(express.json({ limit: '2mb' }));

// Escape database values before inserting them into HTML.
const escapeHtml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

// Only allow absolute HTTP and HTTPS image URLs.
const getValidImageUrl = (value) => {
  try {
    const url = new URL(value);

    return ['http:', 'https:'].includes(url.protocol)
      ? url.href
      : '';
  } catch {
    return '';
  }
};

// Prevent private chat and invitation responses from being cached.
app.use('/api/chat', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Referrer-Policy', 'no-referrer');

  next();
});

// API health check.
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Unfazed API'
  });
});

// Generate server-side social metadata for published therapist profiles.
app.get('/t/:slug', async (req, res, next) => {
  try {
    if (!fs.existsSync(frontendIndex)) {
      return res.status(503).send(
        'The frontend production build is not available.'
      );
    }

    const therapist = await Therapist.findOne({
      slug: req.params.slug,
      isPublished: true
    })
      .select('name headline bio avatar slug')
      .lean();

    if (!therapist) {
      return res.status(404).send(
        'Therapist profile not found.'
      );
    }

    const baseUrl = (
      process.env.PUBLIC_APP_URL ||
      `${req.protocol}://${req.get('host')}`
    ).replace(/\/+$/, '');

    const canonicalUrl =
      `${baseUrl}/t/${encodeURIComponent(therapist.slug)}`;

    const title = `${therapist.name} | Unfazed`;

    const description = (
      therapist.bio ||
      therapist.headline ||
      `Explore ${therapist.name}'s therapist profile on Unfazed.`
    )
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 200);

    const imageUrl = getValidImageUrl(therapist.avatar);

    let html = fs.readFileSync(frontendIndex, 'utf8');

    const replacements = {
      '__PAGE_TITLE__': escapeHtml(title),
      '__META_DESCRIPTION__': escapeHtml(description),

      '__OG_TITLE__': escapeHtml(title),
      '__OG_DESCRIPTION__': escapeHtml(description),
      '__OG_URL__': escapeHtml(canonicalUrl),
      '__OG_IMAGE__': escapeHtml(imageUrl),
      '__OG_IMAGE_ALT__': escapeHtml(
        `${therapist.name} profile photo`
      ),

      '__TWITTER_TITLE__': escapeHtml(title),
      '__TWITTER_DESCRIPTION__': escapeHtml(description),
      '__TWITTER_IMAGE__': escapeHtml(imageUrl),
      '__TWITTER_CARD__': imageUrl
        ? 'summary_large_image'
        : 'summary'
    };

    for (const [placeholder, value] of Object.entries(replacements)) {
      html = html.replaceAll(placeholder, value);
    }

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    return res.send(html);
  } catch (error) {
    next(error);
  }
});

// API routes.
app.use('/api/auth', authRoutes);
app.use('/api/therapists', therapistRoutes);
app.use('/api', coreRoutes);
app.use('/api/chat', chatRoutes);

// Unknown API routes should return JSON 404 responses.
app.use((req, res, next) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({
      message: 'The requested API endpoint was not found.'
    });
  }

  next();
});

// Serve the production React build when available.
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist, {
    index: false
  }));

  // Generic metadata for homepage and other React pages.
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      return next();
    }

    try {
      let html = fs.readFileSync(frontendIndex, 'utf8');

      const baseUrl = (
        process.env.PUBLIC_APP_URL ||
        `${req.protocol}://${req.get('host')}`
      ).replace(/\/+$/, '');

      const isSharedNotesPage =
        /^\/shared-notes\/[a-f0-9]{64}$/i.test(req.path);

      // Keep bearer tokens out of generated page metadata.
      const pageUrl = isSharedNotesPage
        ? `${baseUrl}/shared-notes`
        : `${baseUrl}${req.path === '/' ? '' : req.path}`;

      const title = 'Unfazed | Break the cycle';

      const description =
        'Thoughtful therapy, meaningful connections, and lasting personal growth.';

      const replacements = {
        '__PAGE_TITLE__': escapeHtml(title),
        '__META_DESCRIPTION__': escapeHtml(description),

        '__OG_TITLE__': escapeHtml(title),
        '__OG_DESCRIPTION__': escapeHtml(description),
        '__OG_URL__': escapeHtml(pageUrl),
        '__OG_IMAGE__': '',
        '__OG_IMAGE_ALT__': 'Unfazed',

        '__TWITTER_TITLE__': escapeHtml(title),
        '__TWITTER_DESCRIPTION__': escapeHtml(description),
        '__TWITTER_IMAGE__': '',
        '__TWITTER_CARD__': 'summary'
      };

      for (const [placeholder, value] of Object.entries(replacements)) {
        html = html.replaceAll(placeholder, value);
      }

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      if (isSharedNotesPage) {
        res.setHeader('Cache-Control', 'no-store, private');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Referrer-Policy', 'no-referrer');
      }

      return res.send(html);
    } catch (error) {
      next(error);
    }
  });
}

// Central error handler must remain last.
app.use(errorHandler);

export default app;
