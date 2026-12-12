const express = require('express');
const http = require('http');
const cors = require('cors');
const path = require('path');
const dotenv = require('dotenv');
const { Server } = require('socket.io');

dotenv.config({ path: path.join(__dirname, '.env') });

if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be configured before starting Peervo.');
}
if (process.env.JWT_SECRET.length < 32) {
  console.warn('JWT_SECRET should be at least 32 characters; rotate it to a longer random value.');
}

const connectDB = require('./config/db');
const socketHandler = require('./socket/socketHandler');

// Route imports
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const projectRoutes = require('./routes/projectRoutes');
const noteRoutes = require('./routes/noteRoutes');
const bookmarkRoutes = require('./routes/bookmarkRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const chatRoutes = require('./routes/chatRoutes');
const adminRoutes = require('./routes/adminRoutes');

const app = express();
const server = http.createServer(app);
app.set('trust proxy', 1);

// Connect Database
connectDB().then(async () => {
  // One-time admin setup — promote the owner account, then remove this block
  try {
    const User = require('./models/User');
    const result = await User.updateOne(
      { email: 'mohankhandagale200711@gmail.com' },
      { $set: { isAdmin: true, role: 'admin' } }
    );
    console.log('[ADMIN SETUP] Promote owner account:', result.modifiedCount ? 'DONE ✅' : 'already admin or not found');
  } catch (err) {
    console.error('[ADMIN SETUP] Error:', err.message);
  }
});

// CORS is an allow-list. Configure CLIENT_URL as comma-separated exact origins.
const configuredOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map((origin) => {
    try {
      return new URL(origin.trim()).origin;
    } catch {
      return null;
    }
  })
  .filter(Boolean);
const allowedOrigins = [
  ...(process.env.NODE_ENV === 'production' ? [] : ['http://localhost:5173', 'http://localhost:5174', 'http://127.0.0.1:5173', 'http://127.0.0.1:5174']),
  'https://peervo-c51g.vercel.app',
  'https://peervo-1.vercel.app',
  ...configuredOrigins,
];

const corsOptions = {
  origin: function (origin, callback) {
    // Allow requests with no origin (mobile apps, Postman, etc.)
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    const error = new Error('Origin is not allowed by CORS');
    error.statusCode = 403;
    return callback(error);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'X-Peervo-Request'],
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Static Folder for File Uploads
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Attach Socket.IO with the same exact-origin allow-list as the API.
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  transports: ['polling', 'websocket'],
  allowEIO3: true,
});

// WebSocket upgrades do not enforce browser CORS the way fetch does, so check
// Origin explicitly before the authenticated socket handler runs.
io.use((socket, next) => {
  const origin = socket.handshake.headers.origin;
  if (!origin || allowedOrigins.includes(origin)) return next();
  return next(new Error('Origin is not allowed'));
});

app.set('io', io);
socketHandler(io);

// Mount API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/notes', noteRoutes);
app.use('/api/bookmarks', bookmarkRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/admin', adminRoutes);

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    features: {
      executeCode: true,
      socketToken: true,
      aiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
      cloudinaryConfigured: Boolean(
        process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET
      ),
    },
  });
});

app.get('/', (req, res) => {
  res.send('Peervo API is running cleanly!');
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  const status = err.statusCode || (err.name === 'MulterError' ? (err.code === 'LIMIT_FILE_SIZE' ? 413 : 400) : 500);
  res.status(status).json({ message: status >= 500 ? 'Server Error' : err.message });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`🚀 Peervo Server running on port ${PORT}`);
});
