/**
 * Local Development Server
 * Simulates Cloudflare Workers environment for testing
 * Run: node dev.js
 */

const http = require('http');

// Mock KV storage for local development
class MockKV {
  constructor() {
    this.storage = new Map();
  }

  async get(key) {
    return this.storage.get(key) || null;
  }

  async put(key, value, options = {}) {
    this.storage.set(key, value);
    if (options.expirationTtl) {
      setTimeout(() => this.storage.delete(key), options.expirationTtl * 1000);
    }
  }

  async delete(key) {
    this.storage.delete(key);
  }

  async list(options = {}) {
    const keys = Array.from(this.storage.keys());
    return { keys: keys.map(name => ({ name })) };
  }
}

// Mock environment
const env = {
  CACHE_KV: new MockKV(),
  STATS_KV: new MockKV()
};

// Import the worker code (we'll use a simple eval workaround for ES modules)
const fs = require('fs');
const workerCode = fs.readFileSync('./index.js', 'utf8');

// Convert ES module to Node.js compatible code
const nodeCompatibleCode = workerCode
  .replace('export default {', 'module.exports = {')
  .replace(/export /g, '');

// Write temporary file and require it
fs.writeFileSync('./index.node.js', nodeCompatibleCode);
const worker = require('./index.node.js');

const PORT = 5000;
const HOST = '0.0.0.0';

const server = http.createServer(async (req, res) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.url}`);

  // Collect request body for POST requests
  let body = '';
  req.on('data', chunk => {
    body += chunk.toString();
  });

  req.on('end', async () => {
    try {
      // Create a mock Request object compatible with Cloudflare Workers
      const url = `http://${req.headers.host || 'localhost'}${req.url}`;
      
      const mockRequest = {
        method: req.method,
        url: url,
        headers: {
          get: (name) => req.headers[name.toLowerCase()] || req.headers['cf-connecting-ip'] || '127.0.0.1'
        },
        json: async () => JSON.parse(body || '{}')
      };

      // Call the worker's fetch handler
      const response = await worker.fetch(mockRequest, env);
      
      // Extract response data
      const responseBody = await response.text();
      
      // Set response headers
      const headers = {};
      if (response.headers) {
        for (const [key, value] of Object.entries(response.headers)) {
          headers[key] = value;
        }
      }

      // Send response
      res.writeHead(response.status || 200, headers);
      res.end(responseBody);
    } catch (error) {
      console.error('Error:', error);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Internal server error', message: error.message }));
    }
  });
});

server.listen(PORT, HOST, () => {
  console.log('='.repeat(60));
  console.log('🚀 IP Info + Geo Intelligence API - Development Server');
  console.log('='.repeat(60));
  console.log(`Server running at: http://${HOST}:${PORT}`);
  console.log(`\nAvailable endpoints:`);
  console.log(`  GET  /                  - API information`);
  console.log(`  GET  /ipinfo?ip=8.8.8.8 - Get IP information`);
  console.log(`  GET  /myip              - Get your IP information`);
  console.log(`  POST /batch             - Batch IP lookup`);
  console.log(`  GET  /randomip          - Generate random IP`);
  console.log(`  GET  /status            - API status`);
  console.log(`  GET  /analytics         - Usage analytics`);
  console.log('='.repeat(60));
  console.log('Note: This is a development server.');
  console.log('Deploy to Cloudflare Workers for production use.');
  console.log('='.repeat(60));
});

// Cleanup on exit
process.on('SIGINT', () => {
  console.log('\n\nShutting down server...');
  if (fs.existsSync('./index.node.js')) {
    fs.unlinkSync('./index.node.js');
  }
  process.exit();
});
