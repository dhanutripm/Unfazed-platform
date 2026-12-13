
import dotenv from 'dotenv';

// Load environment variables before loading the application
dotenv.config();

const { default: http } = await import('http');
const { Server } = await import('socket.io');
const { default: app } = await import('./src/app.js');
const { default: connectDB } = await import('./src/config/db.js');
const { registerChatSocket } = await import('./src/sockets/chatSocket.js');

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || '*'
  }
});

registerChatSocket(io);
app.set('io', io);

const PORT = process.env.PORT || 5000;

connectDB().then(() => {
  server.listen(PORT, () => {
    console.log(`Unfazed API running on ${PORT}`);
  });
}).catch(error => {
  console.error('Database connection failed:', error);
});
