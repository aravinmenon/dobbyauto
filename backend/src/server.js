const http = require('http');
const env = require('./config/env');
const app = require('./app');
const { initSocket } = require('./services/socketService');
const { startWhatsAppGateway } = require('./services/whatsappGateway');

const server = http.createServer(app);
initSocket(server);

server.listen(env.port, () => {
  console.log(`dobbyauto backend running on http://localhost:${env.port} (${env.nodeEnv})`);
  startWhatsAppGateway().catch((err) => {
    console.error('Free WhatsApp gateway failed to start:', err.message);
  });
});
