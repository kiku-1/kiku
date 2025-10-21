/**
 * IP Info + Geo Intelligence API
 * Cloudflare Workers Backend
 * 
 * Features:
 * - Complete IP geolocation with ISP, weather, currency, and country data
 * - Risk assessment and threat detection (VPN, Proxy, Hosting)
 * - 24-hour KV caching for performance
 * - Rate limiting (1000 requests/day per IP)
 * - Analytics tracking
 * - Batch IP lookups
 * - Optional JWT authentication (toggle with AUTH_ENABLED)
 */

const CACHE_TTL = 86400;
const RATE_LIMIT = 1000;
const HOSTING_KEYWORDS = ['hosting', 'server', 'datacenter', 'cloud', 'vps', 'dedicated', 'vpn', 'proxy'];

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json',
};

module.exports = {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      if (path === '/token') {
        return await handleGenerateToken(env);
      } else if (path === '/ipinfo') {
        return await handleIPInfo(request, env, url);
      } else if (path === '/myip') {
        return await handleMyIP(request, env);
      } else if (path === '/batch') {
        return await handleBatch(request, env);
      } else if (path === '/randomip') {
        return handleRandomIP();
      } else if (path === '/status') {
        return await handleStatus(request, env);
      } else if (path === '/analytics') {
        return await handleAnalytics(request, env);
      } else if (path === '/' || path === '') {
        return handleRoot();
      } else {
        return jsonResponse({ error: 'Endpoint not found', availableEndpoints: ['/ipinfo', '/myip', '/batch', '/randomip', '/status', '/analytics', '/token'] }, 404);
      }
    } catch (error) {
      return jsonResponse({ error: 'Internal server error', message: error.message }, 500);
    }
  }
};

async function verifyJWT(request, env) {
  const authEnabled = env.AUTH_ENABLED === 'true' || env.AUTH_ENABLED === true;
  
  if (!authEnabled) {
    return { valid: true, authDisabled: true };
  }

  const authHeader = request.headers.get('Authorization');
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { valid: false, error: 'Missing or invalid Authorization header. Use: Authorization: Bearer <token>' };
  }

  const token = authHeader.substring(7);
  
  if (!env.JWT_SECRET) {
    return { valid: false, error: 'JWT_SECRET not configured on server' };
  }

  try {
    const parts = token.split('.');
    if (parts.length !== 3) {
      return { valid: false, error: 'Invalid token format' };
    }

    const [headerB64, payloadB64, signatureB64] = parts;
    
    const encoder = new TextEncoder();
    const data = encoder.encode(`${headerB64}.${payloadB64}`);
    const secretKey = encoder.encode(env.JWT_SECRET);
    
    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      secretKey,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );

    const signature = Uint8Array.from(atob(signatureB64.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    
    const valid = await crypto.subtle.verify(
      'HMAC',
      cryptoKey,
      signature,
      data
    );

    if (!valid) {
      return { valid: false, error: 'Invalid token signature' };
    }

    const payload = JSON.parse(atob(payloadB64.replace(/-/g, '+').replace(/_/g, '/')));
    
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) {
      return { valid: false, error: 'Token expired' };
    }

    return { valid: true, payload };
  } catch (error) {
    return { valid: false, error: 'Token verification failed: ' + error.message };
  }
}

async function generateJWT(env, expiresIn = 86400) {
  const secret = env.JWT_SECRET || 'default-secret-change-me';
  
  const header = {
    alg: 'HS256',
    typ: 'JWT'
  };

  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iat: now,
    exp: now + expiresIn,
    apiAccess: true
  };

  const encoder = new TextEncoder();
  
  const headerB64 = btoa(JSON.stringify(header)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  const payloadB64 = btoa(JSON.stringify(payload)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  
  const data = encoder.encode(`${headerB64}.${payloadB64}`);
  const secretKey = encoder.encode(secret);
  
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    secretKey,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signature = await crypto.subtle.sign('HMAC', cryptoKey, data);
  const signatureB64 = btoa(String.fromCharCode(...new Uint8Array(signature)))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  return `${headerB64}.${payloadB64}.${signatureB64}`;
}

async function handleGenerateToken(env) {
  const authEnabled = env.AUTH_ENABLED === 'true' || env.AUTH_ENABLED === true;
  
  if (!authEnabled) {
    return jsonResponse({
      message: 'JWT authentication is currently disabled',
      note: 'Set AUTH_ENABLED=true in environment variables to enable',
      authStatus: 'disabled'
    });
  }

  const token = await generateJWT(env, 86400);
  
  return jsonResponse({
    token,
    expiresIn: 86400,
    expiresInHours: 24,
    usage: 'Add header: Authorization: Bearer <token>',
    note: 'This token is valid for 24 hours'
  });
}

async function handleIPInfo(request, env, url) {
  const auth = await verifyJWT(request, env);
  if (!auth.valid) {
    return jsonResponse({ error: 'Unauthorized', message: auth.error, hint: 'Get a token from /token endpoint' }, 401);
  }
  
  const clientIP = request.headers.get('CF-Connecting-IP') || 'unknown';
  
  const rateLimit = await checkRateLimit(env, clientIP);
  if (!rateLimit.allowed) {
    return jsonResponse({ 
      error: 'Rate limit exceeded', 
      limit: RATE_LIMIT, 
      period: '24 hours',
      used: rateLimit.used,
      remaining: rateLimit.remaining
    }, 429);
  }

  const ip = url.searchParams.get('ip');
  
  if (!ip) {
    return jsonResponse({ error: 'Missing IP parameter', usage: '/ipinfo?ip=8.8.8.8' }, 400);
  }

  if (!isValidIP(ip)) {
    return jsonResponse({ error: 'Invalid IP address format' }, 400);
  }

  await incrementStats(env, 'total_requests');

  const cached = await getCached(env, ip);
  if (cached) {
    await incrementStats(env, 'cache_hits');
    return jsonResponse({ ...cached, cached: true });
  }

  await incrementStats(env, 'cache_misses');
  
  const ipData = await fetchIPData(ip);
  
  await setCached(env, ip, ipData);
  
  return jsonResponse({ ...ipData, cached: false });
}

async function handleMyIP(request, env) {
  const auth = await verifyJWT(request, env);
  if (!auth.valid) {
    return jsonResponse({ error: 'Unauthorized', message: auth.error, hint: 'Get a token from /token endpoint' }, 401);
  }
  
  const clientIP = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'unknown';
  
  const rateLimit = await checkRateLimit(env, clientIP);
  if (!rateLimit.allowed) {
    return jsonResponse({ 
      error: 'Rate limit exceeded', 
      limit: RATE_LIMIT, 
      period: '24 hours',
      used: rateLimit.used,
      remaining: rateLimit.remaining
    }, 429);
  }

  if (!isValidIP(clientIP)) {
    return jsonResponse({ error: 'Unable to detect valid IP address', detectedIP: clientIP }, 400);
  }

  await incrementStats(env, 'total_requests');

  const cached = await getCached(env, clientIP);
  if (cached) {
    await incrementStats(env, 'cache_hits');
    return jsonResponse({ ...cached, cached: true });
  }

  await incrementStats(env, 'cache_misses');
  
  const ipData = await fetchIPData(clientIP);
  
  await setCached(env, clientIP, ipData);
  
  return jsonResponse({ ...ipData, cached: false });
}

async function handleBatch(request, env) {
  const auth = await verifyJWT(request, env);
  if (!auth.valid) {
    return jsonResponse({ error: 'Unauthorized', message: auth.error, hint: 'Get a token from /token endpoint' }, 401);
  }
  
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'POST request required', usage: 'POST JSON array of IPs: ["8.8.8.8", "1.1.1.1"]' }, 405);
  }

  const clientIP = request.headers.get('CF-Connecting-IP') || 'unknown';

  let ips;
  try {
    const body = await request.json();
    ips = Array.isArray(body) ? body : body.ips;
  } catch (error) {
    return jsonResponse({ error: 'Invalid JSON body', usage: 'POST JSON array: ["8.8.8.8", "1.1.1.1"]' }, 400);
  }

  if (!Array.isArray(ips) || ips.length === 0) {
    return jsonResponse({ error: 'Invalid IP array', usage: 'POST JSON array: ["8.8.8.8", "1.1.1.1"]' }, 400);
  }

  if (ips.length > 50) {
    return jsonResponse({ error: 'Maximum 50 IPs per batch request' }, 400);
  }

  const validIPs = ips.filter(ip => isValidIP(ip));
  
  if (validIPs.length === 0) {
    return jsonResponse({ error: 'No valid IP addresses provided' }, 400);
  }

  const rateLimit = await checkRateLimit(env, clientIP, validIPs.length);
  if (!rateLimit.allowed) {
    return jsonResponse({ 
      error: 'Rate limit exceeded', 
      limit: RATE_LIMIT, 
      period: '24 hours',
      requestedIPs: validIPs.length,
      used: rateLimit.used,
      remaining: rateLimit.remaining,
      suggestion: rateLimit.remaining > 0 
        ? `You can request up to ${rateLimit.remaining} more IP${rateLimit.remaining !== 1 ? 's' : ''} today`
        : 'Your daily quota is exhausted. Please try again tomorrow.'
    }, 429);
  }

  await incrementStats(env, 'total_requests', validIPs.length);

  const results = await Promise.all(
    validIPs.map(async ip => {
      const cached = await getCached(env, ip);
      if (cached) {
        await incrementStats(env, 'cache_hits');
        return { ip, data: cached, cached: true };
      }
      
      await incrementStats(env, 'cache_misses');
      
      try {
        const ipData = await fetchIPData(ip);
        await setCached(env, ip, ipData);
        return { ip, data: ipData, cached: false };
      } catch (error) {
        return { ip, error: error.message, cached: false };
      }
    })
  );

  return jsonResponse({
    total: validIPs.length,
    results
  });
}

function handleRandomIP() {
  const randomIP = `${Math.floor(Math.random() * 223 + 1)}.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}`;
  
  return jsonResponse({
    randomIP,
    usage: `/ipinfo?ip=${randomIP}`,
    note: 'Use this random IP for testing purposes'
  });
}

async function handleStatus(request, env) {
  const auth = await verifyJWT(request, env);
  if (!auth.valid) {
    return jsonResponse({ error: 'Unauthorized', message: auth.error, hint: 'Get a token from /token endpoint' }, 401);
  }
  
  const stats = await getStats(env);
  
  return jsonResponse({
    status: 'operational',
    uptime: 'Cloudflare Workers - Always Available',
    statistics: {
      totalRequests: stats.total_requests || 0,
      cacheHits: stats.cache_hits || 0,
      cacheMisses: stats.cache_misses || 0,
      cacheHitRate: stats.total_requests > 0 
        ? `${((stats.cache_hits / stats.total_requests) * 100).toFixed(2)}%` 
        : '0%'
    },
    endpoints: ['/ipinfo', '/myip', '/batch', '/randomip', '/status', '/analytics', '/token'],
    authentication: auth.authDisabled ? 'disabled' : 'enabled'
  });
}

async function handleAnalytics(request, env) {
  const auth = await verifyJWT(request, env);
  if (!auth.valid) {
    return jsonResponse({ error: 'Unauthorized', message: auth.error, hint: 'Get a token from /token endpoint' }, 401);
  }
  
  const stats = await getStats(env);
  const today = new Date().toISOString().split('T')[0];
  const dailyKey = `daily_${today}`;
  const dailyRequests = await env.STATS_KV?.get(dailyKey) || '0';
  
  return jsonResponse({
    analytics: {
      today: {
        date: today,
        requests: parseInt(dailyRequests)
      },
      allTime: {
        totalRequests: stats.total_requests || 0,
        cacheHits: stats.cache_hits || 0,
        cacheMisses: stats.cache_misses || 0,
        cacheEfficiency: stats.total_requests > 0 
          ? `${((stats.cache_hits / stats.total_requests) * 100).toFixed(2)}%` 
          : '0%'
      }
    },
    authentication: auth.authDisabled ? 'disabled' : 'enabled'
  });
}

function handleRoot() {
  return jsonResponse({
    name: 'IP Info + Geo Intelligence API',
    version: '1.0.1',
    description: 'Professional IP geolocation and intelligence API with JWT authentication',
    endpoints: {
      '/token': 'Generate JWT token for authentication (when AUTH_ENABLED=true)',
      '/ipinfo?ip=<IP>': 'Get complete geo and intelligence data for an IP',
      '/myip': 'Detect and analyze your IP address',
      '/batch': 'POST array of IPs for batch lookup',
      '/randomip': 'Generate a random IP for testing',
      '/status': 'API health and statistics',
      '/analytics': 'Daily and total usage analytics'
    },
    features: [
      'Geolocation with city, region, country',
      'ISP and ASN information',
      'Risk assessment and threat detection',
      'Live currency rates',
      'Weather information',
      'Country demographics',
      '24-hour caching',
      'Rate limiting protection',
      'Optional JWT authentication'
    ],
    authentication: {
      status: 'JWT authentication available',
      howToEnable: 'Set AUTH_ENABLED=true in environment variables',
      getToken: 'GET /token to generate a JWT token',
      usage: 'Add header: Authorization: Bearer <token>'
    },
    documentation: 'https://rapidapi.com/your-api'
  });
}

async function fetchIPData(ip) {
  const geoData = await fetchGeoLocation(ip);

  const [countryData, currencyRate, weather] = await Promise.all([
    fetchCountryInfo(geoData?.country_code || geoData?.country),
    geoData?.currency ? fetchCurrencyRate(geoData.currency) : Promise.resolve(null),
    geoData?.latitude && geoData?.longitude ? fetchWeather(geoData.latitude, geoData.longitude) : Promise.resolve(null)
  ]);

  const riskData = calculateRisk(geoData);

  return {
    ip,
    location: {
      city: geoData?.city || 'Unknown',
      region: geoData?.region || geoData?.region_code || 'Unknown',
      country: geoData?.country || 'Unknown',
      countryCode: geoData?.country_code || geoData?.countryCode || 'XX',
      continent: countryData?.region || geoData?.continent || 'Unknown',
      subregion: countryData?.subregion || 'Unknown',
      coordinates: {
        latitude: geoData?.latitude || geoData?.lat || 0,
        longitude: geoData?.longitude || geoData?.lon || 0
      },
      timezone: geoData?.timezone || 'Unknown',
      flag: geoData?.flag?.emoji || countryData?.flag || '🏳️'
    },
    network: {
      isp: geoData?.isp || geoData?.org || 'Unknown',
      asn: geoData?.asn || geoData?.as || 'Unknown',
      organization: geoData?.org || geoData?.organization || 'Unknown'
    },
    currency: {
      code: geoData?.currency || countryData?.currencies?.[0]?.code || 'USD',
      symbol: countryData?.currencies?.[0]?.symbol || '$',
      name: countryData?.currencies?.[0]?.name || 'Unknown',
      rateToUSD: currencyRate || 1
    },
    weather: weather || {
      temperature: null,
      humidity: null,
      condition: 'Unavailable'
    },
    country: {
      language: countryData?.languages?.[0]?.name || 'Unknown',
      population: countryData?.population || 0,
      area: countryData?.area || 0,
      gdp: countryData?.gdp || null,
      internetUsers: countryData?.internetUsers || null
    },
    security: {
      riskScore: riskData.score,
      riskLevel: riskData.level,
      threatType: riskData.threat,
      isVPN: riskData.isVPN,
      isProxy: riskData.isProxy,
      isHosting: riskData.isHosting
    },
    timestamp: new Date().toISOString()
  };
}

async function fetchGeoLocation(ip) {
  try {
    const response = await fetch(`https://ipapi.co/${ip}/json/`, {
      headers: { 'User-Agent': 'IPInfoAPI/1.0' },
      cf: { cacheTtl: 3600 }
    });
    
    if (response.ok) {
      return await response.json();
    }
  } catch (error) {
    console.error('ipapi.co error:', error);
  }

  try {
    const response = await fetch(`https://ipwho.is/${ip}`, {
      cf: { cacheTtl: 3600 }
    });
    
    if (response.ok) {
      const data = await response.json();
      if (data.success !== false) {
        return {
          city: data.city,
          region: data.region,
          country: data.country,
          country_code: data.country_code,
          latitude: data.latitude,
          longitude: data.longitude,
          timezone: data.timezone?.id,
          isp: data.connection?.isp,
          asn: data.connection?.asn,
          org: data.connection?.org,
          currency: data.currency?.code,
          flag: data.flag
        };
      }
    }
  } catch (error) {
    console.error('ipwho.is error:', error);
  }

  throw new Error('Unable to fetch IP geolocation data');
}

async function fetchCountryInfo(countryCode) {
  if (!countryCode || countryCode === 'XX') return null;
  
  try {
    const response = await fetch(`https://restcountries.com/v3.1/alpha/${countryCode}`, {
      cf: { cacheTtl: 86400 }
    });
    
    if (response.ok) {
      const data = await response.json();
      const country = data[0];
      
      return {
        region: country.region,
        subregion: country.subregion,
        flag: country.flag,
        population: country.population,
        area: country.area,
        languages: Object.values(country.languages || {}).map(name => ({ name })),
        currencies: Object.values(country.currencies || {}).map(curr => ({
          code: curr.code || Object.keys(country.currencies)[0],
          name: curr.name,
          symbol: curr.symbol
        }))
      };
    }
  } catch (error) {
    console.error('restcountries error:', error);
  }
  
  return null;
}

async function fetchCurrencyRate(currencyCode) {
  if (!currencyCode || currencyCode === 'USD') return 1;
  
  try {
    const response = await fetch(`https://api.exchangerate-api.com/v4/latest/${currencyCode}`, {
      cf: { cacheTtl: 3600 }
    });
    
    if (response.ok) {
      const data = await response.json();
      return data.rates?.USD || 1;
    }
  } catch (error) {
    console.error('exchangerate error:', error);
  }
  
  return null;
}

async function fetchWeather(lat, lon) {
  try {
    const response = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true&hourly=relative_humidity_2m`,
      { cf: { cacheTtl: 1800 } }
    );
    
    if (response.ok) {
      const data = await response.json();
      return {
        temperature: data.current_weather?.temperature || null,
        humidity: data.hourly?.relative_humidity_2m?.[0] || null,
        condition: data.current_weather?.weathercode ? getWeatherCondition(data.current_weather.weathercode) : 'Unknown'
      };
    }
  } catch (error) {
    console.error('open-meteo error:', error);
  }
  
  return null;
}

function getWeatherCondition(code) {
  const conditions = {
    0: 'Clear', 1: 'Mainly Clear', 2: 'Partly Cloudy', 3: 'Overcast',
    45: 'Foggy', 48: 'Foggy', 51: 'Drizzle', 53: 'Drizzle', 55: 'Drizzle',
    61: 'Rain', 63: 'Rain', 65: 'Heavy Rain', 71: 'Snow', 73: 'Snow', 75: 'Heavy Snow',
    77: 'Snow', 80: 'Rain Showers', 81: 'Rain Showers', 82: 'Heavy Rain Showers',
    85: 'Snow Showers', 86: 'Heavy Snow Showers', 95: 'Thunderstorm', 96: 'Thunderstorm', 99: 'Thunderstorm'
  };
  return conditions[code] || 'Unknown';
}

function calculateRisk(geoData) {
  let score = 0;
  let isVPN = false;
  let isProxy = false;
  let isHosting = false;

  const isp = (geoData?.isp || geoData?.org || '').toLowerCase();
  const org = (geoData?.organization || geoData?.org || '').toLowerCase();
  const combined = `${isp} ${org}`;

  for (const keyword of HOSTING_KEYWORDS) {
    if (combined.includes(keyword)) {
      if (keyword === 'vpn') {
        isVPN = true;
        score += 40;
      } else if (keyword === 'proxy') {
        isProxy = true;
        score += 35;
      } else if (['hosting', 'datacenter', 'cloud'].includes(keyword)) {
        isHosting = true;
        score += 25;
      } else {
        score += 15;
      }
      break;
    }
  }

  score = Math.min(score, 100);

  let level = 'Low';
  let threat = 'Clean';

  if (score >= 70) {
    level = 'High';
  } else if (score >= 40) {
    level = 'Medium';
  }

  if (isVPN) {
    threat = 'VPN';
  } else if (isProxy) {
    threat = 'Proxy';
  } else if (isHosting) {
    threat = 'Hosting';
  }

  return { score, level, threat, isVPN, isProxy, isHosting };
}

function isValidIP(ip) {
  const ipv4Regex = /^(\d{1,3}\.){3}\d{1,3}$/;
  if (!ipv4Regex.test(ip)) return false;
  
  const parts = ip.split('.');
  return parts.every(part => {
    const num = parseInt(part);
    return num >= 0 && num <= 255;
  });
}

async function checkRateLimit(env, clientIP, increment = 1) {
  if (!env.STATS_KV) return { allowed: true, remaining: RATE_LIMIT, used: 0, requested: increment };
  
  const today = new Date().toISOString().split('T')[0];
  const key = `ratelimit_${clientIP}_${today}`;
  
  const count = await env.STATS_KV.get(key);
  const currentCount = count ? parseInt(count) : 0;
  const remaining = RATE_LIMIT - currentCount;
  
  if (currentCount + increment > RATE_LIMIT) {
    return { allowed: false, remaining, used: currentCount, requested: increment };
  }
  
  await env.STATS_KV.put(key, (currentCount + increment).toString(), { expirationTtl: 86400 });
  
  const dailyKey = `daily_${today}`;
  const dailyCount = await env.STATS_KV.get(dailyKey);
  await env.STATS_KV.put(dailyKey, ((dailyCount ? parseInt(dailyCount) : 0) + increment).toString(), { expirationTtl: 86400 });
  
  return { allowed: true, remaining: remaining - increment, used: currentCount + increment, requested: increment };
}

async function getCached(env, ip) {
  if (!env.CACHE_KV) return null;
  
  const cached = await env.CACHE_KV.get(`ip_${ip}`);
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch (error) {
      return null;
    }
  }
  return null;
}

async function setCached(env, ip, data) {
  if (!env.CACHE_KV) return;
  
  await env.CACHE_KV.put(`ip_${ip}`, JSON.stringify(data), { expirationTtl: CACHE_TTL });
}

async function incrementStats(env, key, increment = 1) {
  if (!env.STATS_KV) return;
  
  const current = await env.STATS_KV.get(key);
  const newValue = (current ? parseInt(current) : 0) + increment;
  await env.STATS_KV.put(key, newValue.toString());
}

async function getStats(env) {
  if (!env.STATS_KV) return {};
  
  const [total, hits, misses] = await Promise.all([
    env.STATS_KV.get('total_requests'),
    env.STATS_KV.get('cache_hits'),
    env.STATS_KV.get('cache_misses')
  ]);
  
  return {
    total_requests: total ? parseInt(total) : 0,
    cache_hits: hits ? parseInt(hits) : 0,
    cache_misses: misses ? parseInt(misses) : 0
  };
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: CORS_HEADERS
  });
}
