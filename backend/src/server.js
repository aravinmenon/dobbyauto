const http = require('http');
const env = require('./config/env');
const app = require('./app');
const { initSocket } = require('./services/socketService');
const { startWhatsAppGateway } = require('./services/whatsappGateway');
const { startDispatchLoop } = require('./services/dispatchService');

const server = http.createServer(app);
initSocket(server);
startDispatchLoop();

server.listen(env.port, () => {
  console.log(`dobbyauto backend running on http://localhost:${env.port} (${env.nodeEnv})`);
  if (process.env.FREE_WHATSAPP_GATEWAY === 'true') {
    startWhatsAppGateway().catch((err) => {
      console.error('Free WhatsApp gateway failed to start:', err.message);
    });
  }
});
