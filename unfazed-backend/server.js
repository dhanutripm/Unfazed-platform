
import dotenv from 'dotenv';

dotenv.config();

const isProduction = process.env.NODE_ENV === 'production';

const clientOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map(url => url.trim().replace(/\/+$/, ''))
  .filter(Boolean);

if (isProduction && clientOrigins.length === 0) {
  throw new Error('CLIENT_URL must be configured in production.');
}

const allowedOrigins = isProduction
  ? clientOrigins
  : [
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'http://172.16.24.116:5173',
      ...clientOrigins
    ];

const { default: http } = await import('http');
const { Server } = await import('socket.io');
const { default: app } = await import('./src/app.js');
const { default: connectDB } = await import('./src/config/db.js');
const { registerChatSocket } = await import('./src/sockets/chatSocket.js');

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    credentials: true
  }
});

registerChatSocket(io);
app.set('io', io);

const PORT = process.env.PORT || 5000;

connectDB()
  .then(() => {
    server.listen(PORT, () => {
      console.log(`Unfazed API running on ${PORT}`);
    });
  })
  .catch(error => {
    console.error('Database connection failed:', error);
    process.exit(1);
  });
