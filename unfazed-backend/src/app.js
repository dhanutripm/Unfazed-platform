
import express from 'express';
import cors from 'cors';

import authRoutes from './routes/authRoutes.js';
import therapistRoutes from './routes/therapistRoutes.js';
import coreRoutes from './routes/coreRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import errorHandler from './middleware/errorHandler.js';

const app = express();

// Allow configured frontend URLs and local development URLs.
const allowedOrigins = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://172.16.24.116:5173',
  ...(process.env.CLIENT_URL || '')
    .split(',')
    .map((url) => url.trim())
    .filter(Boolean)
    .map((url) => url.replace(/\/+$/, ''))
];

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests without an Origin header.
    if (!origin) {
      return callback(null, true);
    }

    const normalizedOrigin = origin.replace(/\/+$/, '');

    if (allowedOrigins.includes(normalizedOrigin)) {
      return callback(null, true);
    }

    // Block requests from unapproved origins.
    return callback(null, false);
  },
  credentials: true
}));

// Parse incoming JSON requests.
app.use(express.json({ limit: '2mb' }));

// Protect private chat and invitation responses from browser caching.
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

// API routes.
app.use('/api/auth', authRoutes);
app.use('/api/therapists', therapistRoutes);
app.use('/api', coreRoutes);
app.use('/api/chat', chatRoutes);

// Handle unknown routes.
app.use((req, res, next) => {
  res.status(404).json({
    message: 'The requested API endpoint was not found.'
  });
});

// Central error handler must remain last.
app.use(errorHandler);

export default app;
