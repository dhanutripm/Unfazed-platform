
import express from 'express';
import cors from 'cors';

import authRoutes from './routes/authRoutes.js';
import therapistRoutes from './routes/therapistRoutes.js';
import coreRoutes from './routes/coreRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import errorHandler from './middleware/errorHandler.js';

const app = express();

app.use(cors({
  origin: [
    'http://localhost:5173',
    'http://172.16.24.116:5173'
  ],
  credentials: true
}));

app.use(express.json({ limit: '2mb' }));

// Protect private chat and invitation responses from browser caching.
app.use('/api/chat', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Unfazed API'
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/therapists', therapistRoutes);
app.use('/api', coreRoutes);
app.use('/api/chat', chatRoutes);

app.use(errorHandler);

export default app;
