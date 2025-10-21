# IP Info + Geo Intelligence API

A professional, production-ready IP geolocation and intelligence API designed for Cloudflare Workers. This API provides comprehensive IP data including geolocation, ISP information, risk assessment, weather, currency rates, and country demographics.

## 🚀 Features

- **Complete IP Geolocation**: City, region, country, coordinates, timezone
- **ISP & Network Data**: ISP, ASN, organization information
- **Risk Assessment**: VPN/Proxy/Hosting detection with risk scoring (0-100)
- **Live Currency Rates**: Real-time USD conversion for all currencies
- **Weather Information**: Current temperature, humidity, and conditions
- **Country Demographics**: Population, area, languages, GDP
- **24-Hour Caching**: Cloudflare KV-based caching for optimal performance
- **Rate Limiting**: 1000 requests per day per IP address
- **Batch Processing**: Lookup up to 50 IPs in a single request
- **Analytics Tracking**: Daily and total usage statistics
- **CORS Enabled**: Full cross-origin support for web applications

## 📡 API Endpoints

### Base URL
```
https://ip-info-geo-api.YOUR_SUBDOMAIN.workers.dev
```

### 1. GET `/ipinfo?ip=<IP>`
Get complete geolocation and intelligence data for a specific IP address.

**Parameters:**
- `ip` (required): IPv4 address to lookup

**Example Request:**
```bash
curl "https://ip-info-geo-api.YOUR_SUBDOMAIN.workers.dev/ipinfo?ip=8.8.8.8"
```

**Example Response:**
```json
{
  "ip": "8.8.8.8",
  "location": {
    "city": "Mountain View",
    "region": "California",
    "country": "United States",
    "countryCode": "US",
    "continent": "Americas",
    "subregion": "Northern America",
    "coordinates": {
      "latitude": 37.386,
      "longitude": -122.0838
    },
    "timezone": "America/Los_Angeles",
    "flag": "🇺🇸"
  },
  "network": {
    "isp": "Google LLC",
    "asn": "AS15169",
    "organization": "Google LLC"
  },
  "currency": {
    "code": "USD",
    "symbol": "$",
    "name": "United States dollar",
    "rateToUSD": 1
  },
  "weather": {
    "temperature": 18.5,
    "humidity": 65,
    "condition": "Clear"
  },
  "country": {
    "language": "English",
    "population": 331002651,
    "area": 9372610,
    "gdp": null,
    "internetUsers": null
  },
  "security": {
    "riskScore": 25,
    "riskLevel": "Low",
    "threatType": "Hosting",
    "isVPN": false,
    "isProxy": false,
    "isHosting": true
  },
  "timestamp": "2025-10-21T12:00:00.000Z",
  "cached": false
}
```

### 2. GET `/myip`
Automatically detect and analyze the client's IP address.

**Example Request:**
```bash
curl "https://ip-info-geo-api.YOUR_SUBDOMAIN.workers.dev/myip"
```

**Response:** Same format as `/ipinfo` endpoint

### 3. POST `/batch`
Lookup multiple IP addresses in a single request (max 50 IPs).

**Request Body:**
```json
["8.8.8.8", "1.1.1.1", "208.67.222.222"]
```

**Example Request:**
```bash
curl -X POST "https://ip-info-geo-api.YOUR_SUBDOMAIN.workers.dev/batch" \
  -H "Content-Type: application/json" \
  -d '["8.8.8.8", "1.1.1.1", "208.67.222.222"]'
```

**Example Response:**
```json
{
  "total": 3,
  "results": [
    {
      "ip": "8.8.8.8",
      "data": { ... },
      "cached": false
    },
    {
      "ip": "1.1.1.1",
      "data": { ... },
      "cached": true
    },
    {
      "ip": "208.67.222.222",
      "data": { ... },
      "cached": false
    }
  ]
}
```

### 4. GET `/randomip`
Generate a random IPv4 address for testing purposes.

**Example Request:**
```bash
curl "https://ip-info-geo-api.YOUR_SUBDOMAIN.workers.dev/randomip"
```

**Example Response:**
```json
{
  "randomIP": "185.23.142.76",
  "usage": "/ipinfo?ip=185.23.142.76",
  "note": "Use this random IP for testing purposes"
}
```

### 5. GET `/status`
Get API health status and performance statistics.

**Example Request:**
```bash
curl "https://ip-info-geo-api.YOUR_SUBDOMAIN.workers.dev/status"
```

**Example Response:**
```json
{
  "status": "operational",
  "uptime": "Cloudflare Workers - Always Available",
  "statistics": {
    "totalRequests": 15234,
    "cacheHits": 8945,
    "cacheMisses": 6289,
    "cacheHitRate": "58.72%"
  },
  "endpoints": ["/ipinfo", "/myip", "/batch", "/randomip", "/status", "/analytics"]
}
```

### 6. GET `/analytics`
View daily and all-time usage analytics.

**Example Request:**
```bash
curl "https://ip-info-geo-api.YOUR_SUBDOMAIN.workers.dev/analytics"
```

**Example Response:**
```json
{
  "analytics": {
    "today": {
      "date": "2025-10-21",
      "requests": 423
    },
    "allTime": {
      "totalRequests": 15234,
      "cacheHits": 8945,
      "cacheMisses": 6289,
      "cacheEfficiency": "58.72%"
    }
  }
}
```

## 💰 RapidAPI Pricing Plans

Perfect for monetization on RapidAPI marketplace:

| Plan | Monthly Cost | Requests/Month | Requests/Day | Cost per 1K |
|------|-------------|----------------|--------------|-------------|
| **Free** | $0 | 3,000 | 100 | Free |
| **Basic** | $5 | 150,000 | 5,000 | $0.033 |
| **Pro** | $15 | 1,500,000 | 50,000 | $0.010 |
| **Ultra** | $30 | 6,000,000 | 200,000 | $0.005 |

### Revenue Projections
- **50 Basic subscribers**: $250/month
- **20 Pro subscribers**: $300/month
- **5 Ultra subscribers**: $150/month
- **Total potential**: $700/month

## 📝 Code Examples

### JavaScript (Fetch API)
```javascript
// Get IP information
async function getIPInfo(ip) {
  const response = await fetch(
    `https://ip-info-geo-api.YOUR_SUBDOMAIN.workers.dev/ipinfo?ip=${ip}`
  );
  const data = await response.json();
  console.log(data);
  return data;
}

// Get your own IP
async function getMyIP() {
  const response = await fetch(
    'https://ip-info-geo-api.YOUR_SUBDOMAIN.workers.dev/myip'
  );
  const data = await response.json();
  console.log(data);
  return data;
}

// Batch lookup
async function batchLookup(ips) {
  const response = await fetch(
    'https://ip-info-geo-api.YOUR_SUBDOMAIN.workers.dev/batch',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ips)
    }
  );
  const data = await response.json();
  return data;
}

// Usage
getIPInfo('8.8.8.8');
getMyIP();
batchLookup(['8.8.8.8', '1.1.1.1', '208.67.222.222']);
```

### JavaScript (Axios)
```javascript
const axios = require('axios');

const API_BASE = 'https://ip-info-geo-api.YOUR_SUBDOMAIN.workers.dev';

// Single IP lookup
axios.get(`${API_BASE}/ipinfo?ip=8.8.8.8`)
  .then(response => console.log(response.data))
  .catch(error => console.error(error));

// Batch lookup
axios.post(`${API_BASE}/batch`, ['8.8.8.8', '1.1.1.1'])
  .then(response => console.log(response.data))
  .catch(error => console.error(error));
```

### Python (Requests)
```python
import requests

API_BASE = 'https://ip-info-geo-api.YOUR_SUBDOMAIN.workers.dev'

# Single IP lookup
response = requests.get(f'{API_BASE}/ipinfo?ip=8.8.8.8')
data = response.json()
print(data)

# Get your IP
response = requests.get(f'{API_BASE}/myip')
data = response.json()
print(data)

# Batch lookup
ips = ['8.8.8.8', '1.1.1.1', '208.67.222.222']
response = requests.post(f'{API_BASE}/batch', json=ips)
data = response.json()
print(data)

# Get analytics
response = requests.get(f'{API_BASE}/analytics')
stats = response.json()
print(f"Today's requests: {stats['analytics']['today']['requests']}")
```

### cURL
```bash
# Single IP lookup
curl "https://ip-info-geo-api.YOUR_SUBDOMAIN.workers.dev/ipinfo?ip=8.8.8.8"

# Get your IP
curl "https://ip-info-geo-api.YOUR_SUBDOMAIN.workers.dev/myip"

# Batch lookup
curl -X POST "https://ip-info-geo-api.YOUR_SUBDOMAIN.workers.dev/batch" \
  -H "Content-Type: application/json" \
  -d '["8.8.8.8", "1.1.1.1"]'

# Get status
curl "https://ip-info-geo-api.YOUR_SUBDOMAIN.workers.dev/status"
```

## 🛠️ Deployment Instructions

### Prerequisites
1. Install Wrangler CLI:
   ```bash
   npm install -g wrangler
   ```

2. Login to Cloudflare:
   ```bash
   wrangler login
   ```

### Setup KV Namespaces

3. Create KV namespaces for production:
   ```bash
   wrangler kv:namespace create "CACHE_KV"
   wrangler kv:namespace create "STATS_KV"
   ```

4. Create KV namespaces for preview/development:
   ```bash
   wrangler kv:namespace create "CACHE_KV" --preview
   wrangler kv:namespace create "STATS_KV" --preview
   ```

5. Update `wrangler.toml` with the namespace IDs from the output.

### Deploy to Cloudflare

6. Deploy the worker:
   ```bash
   wrangler deploy
   ```

7. Your API will be live at:
   ```
   https://ip-info-geo-api.YOUR_SUBDOMAIN.workers.dev
   ```

### Custom Domain (Optional)

8. Add a custom domain in Cloudflare Dashboard:
   - Go to Workers & Pages → Your Worker → Settings → Triggers
   - Add Custom Domain: `api.yourdomain.com`
   - Update the route in `wrangler.toml` if needed

## 🧪 Local Testing

Test the API locally before deployment:

```bash
# Install dependencies (none required for production)
npm install

# Run development server
node dev.js
```

The development server will run at `http://localhost:5000`

Test endpoints:
```bash
curl "http://localhost:5000/ipinfo?ip=8.8.8.8"
curl "http://localhost:5000/myip"
curl "http://localhost:5000/status"
```

## 🔒 Security Features

- **Rate Limiting**: 1000 requests per IP per day
- **Input Validation**: All IPs validated before processing
- **Error Handling**: Comprehensive error messages without exposing internals
- **CORS Protection**: Configurable cross-origin headers
- **DDoS Protection**: Built-in Cloudflare protection
- **No API Keys Required**: Public API with rate limiting

## 📊 Data Sources

This API aggregates data from multiple free, reliable sources:

- **ipapi.co** - Primary IP geolocation and ISP data
- **ipwho.is** - Backup IP geolocation service
- **restcountries.com** - Country information, demographics, languages
- **exchangerate-api.com** - Live currency conversion rates
- **open-meteo.com** - Weather data (temperature, humidity, conditions)

All external APIs are cached for 1-24 hours to ensure fast responses and reliability.

## ⚡ Performance

- **Response Time**: < 300ms average (with cache)
- **Cache Hit Rate**: Typically 50-70% after initial warmup
- **Concurrent Requests**: Unlimited (Cloudflare Workers auto-scaling)
- **Uptime**: 99.99% (Cloudflare SLA)
- **Global Edge Network**: Deployed to 200+ cities worldwide

## 🎯 Use Cases

- **Fraud Detection**: Identify VPNs, proxies, and hosting providers
- **Content Localization**: Serve content based on user location
- **Analytics**: Track visitor locations and demographics
- **Security**: Block high-risk IPs or regions
- **Compliance**: Geo-restriction for GDPR, sanctions, etc.
- **Marketing**: Personalize offers based on location and currency
- **Weather Apps**: Show weather for visitor's location
- **Currency Conversion**: Display prices in local currency

## 📈 Monetization on RapidAPI

### Publishing Steps

1. **Create RapidAPI Account**: Sign up at [rapidapi.com](https://rapidapi.com)

2. **Add New API**:
   - Go to "My APIs" → "Add New API"
   - Name: "IP Info + Geo Intelligence API"
   - Category: "Data" or "Location"
   - Base URL: Your Cloudflare Workers URL

3. **Configure Endpoints**: Import this README documentation

4. **Set Pricing Plans**: Use the pricing table above

5. **Add Testing Console**: Enable interactive testing

6. **Publish**: Submit for review

### Marketing Tips

- Highlight the **risk assessment** feature
- Emphasize **24-hour caching** for cost efficiency
- Showcase **batch processing** for enterprise users
- Promote **no-setup** integration (CORS enabled)
- Advertise **weather + currency** as unique features

## 🤝 Support

For issues, questions, or feature requests:
- Email: your-email@example.com
- GitHub: github.com/yourusername/ip-info-api
- RapidAPI Support: Contact through RapidAPI dashboard

## 📜 License

MIT License - Free to use for commercial and personal projects.

## 🙏 Credits

Built with ❤️ for the developer community. Powered by Cloudflare Workers.

---

**Ready to earn $200-$500/month?** Deploy this API to Cloudflare Workers and list it on RapidAPI today! 🚀
