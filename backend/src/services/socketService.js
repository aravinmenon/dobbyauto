const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { updateDriverLiveLocation } = require('./liveTracking');

let io = null;

function initSocket(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: env.corsOrigin === '*' ? '*' : env.corsOrigin.split(','),
      methods: ['GET', 'POST'],
    },
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    if (!token) return next(new Error('Unauthorized'));
    try {
      socket.user = jwt.verify(token, env.jwtSecret);
      return next();
    } catch {
      return next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const { id, role } = socket.user;
    socket.join(`user:${id}`);
    if (role === 'driver') socket.join(`driver:${id}`);
    if (role === 'admin') socket.join('admin');

    socket.on('trip:join', (tripId) => {
      if (typeof tripId === 'string' && tripId.length > 0) {
        socket.join(`trip:${tripId}`);
      }
    });

    socket.on('driver:location_update', async (payload) => {
      if (role !== 'driver' || !payload) return;
      const lat = Number(payload.lat);
      const lng = Number(payload.lng);
      const vehicleType = payload.vehicleType || 'auto';
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      try {
        await updateDriverLiveLocation({
          driverId: id,
          lat,
          lng,
          vehicleType,
          heading: Number(payload.heading || 0),
          manual: true,
        });
      } catch (err) {
        console.error('Socket location update error:', err.message);
      }
    });
  });

  return io;
}

function getIO() {
  return io;
}

module.exports = { initSocket, getIO };
