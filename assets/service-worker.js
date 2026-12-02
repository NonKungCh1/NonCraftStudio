// NonKungCh Hub Service Worker - v1.0
// Handles push notifications, caching, and offline support

const CACHE_NAME = 'nkch-hub-v1.2';
const ASSETS_TO_CACHE = [
  '/',
  '/index.html',
  '/projects.html',
  '/detail.html',
  '/assets/style.css',
  '/assets/app.js',
  'https://cdn.tailwindcss.com',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
  'https://fonts.googleapis.com/css2?family=Kanit:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;600&display=swap'
];

// API Security Config
const API_RATES = {
  modrinth: { limit: 60, window: 60000 },  // 60 req/min
  curseforge: { limit: 30, window: 60000 }, // 30 req/min
  ai: { limit: 10, window: 60000 }       // 10 req/min
};

const rateLimiter = {
  modrinth: { count: 0, lastReset: Date.now() },
  curseforge: { count: 0, lastReset: Date.now() },
  ai: { count: 0, lastReset: Date.now() }
};

// Reset rate counters
function resetRateCounters() {
  const now = Date.now();
  Object.keys(rateLimiter).forEach(key => {
    if (now - rateLimiter[key].lastReset > API_RATES[key].window) {
      rateLimiter[key].count = 0;
      rateLimiter[key].lastReset = now;
    }
  });
}

// Check rate limit
function checkRateLimit(api) {
  resetRateCounters();
  const config = API_RATES[api];
  const state = rateLimiter[api];
  
  if (state.count >= config.limit) {
    return false; // Rate limit exceeded
  }
  state.count++;
  return true;
}

// Encrypted storage for sensitive data
const SECRET_KEYS = {
  apiKeys: {
    modrinth: 'public_no_key_needed'
  }
};

// Security: Sanitize API keys before logging
function sanitizeForLogging(data) {
  if (typeof data === 'string') {
    // Replace any API keys with [REDACTED]
    return Object.values(SECRET_KEYS.apiKeys).reduce((acc, key) => {
      if (key && key !== 'public_no_key_needed') {
        return acc.replace(new RegExp(key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '[REDACTED]');
      }
      return acc;
    }, data);
  }
  return data;
}

// Request interceptor for API security
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  
  // Check if this is an API request
  if (url.pathname.includes('/api/') || url.hostname.includes('modrinth.com') || url.hostname.includes('curseforge.com')) {
    const apiType = url.hostname.includes('modrinth.com') ? 'modrinth' : 
                    url.hostname.includes('curseforge.com') ? 'curseforge' : 'unknown';
    
    if (apiType !== 'unknown' && !checkRateLimit(apiType)) {
      console.warn(`Rate limit exceeded for ${apiType} API`);
      return event.respondWith(
        new Response(JSON.stringify({ error: 'Rate limit exceeded', retryAfter: 60 }), {
          status: 429,
          headers: { 'Content-Type': 'application/json' }
        })
      );
    }
  }
  
  // Cache static assets
  if (ASSETS_TO_CACHE.some(asset => event.request.url.includes(asset))) {
    event.respondWith(
      caches.match(event.request).then((response) => {
        return response || fetch(event.request).then((response) => {
          const responseClone = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
          return response;
        });
      })
    );
  }
});

// Handle push notifications
self.addEventListener('push', (event) => {
  if (!self.Notification) return;
  
  const data = event.data?.json();
  if (!data) return;
  
  // Validate notification data
  if (!data.title || !data.body) {
    console.warn('Invalid notification data:', sanitizeForLogging(data));
    return;
  }
  
  const notificationOptions = {
    body: data.body,
    icon: data.icon || 'https://cdn.modrinth.com/data/htdOJhsU/bd915385bf40feb71843073b8dea529ffd90b1d0_96.webp',
    badge: data.badge || 'https://cdn.modrinth.com/data/htdOJhsU/bd915385bf40feb71843073b8dea529ffd90b1d0_96.webp',
    data: data.data || {},
    vibrate: data.vibrate || [200, 100, 200],
    tag: data.tag || 'nkch-update',
    renotify: true,
    requireInteraction: true
  };
  
  event.waitUntil(
    self.registration.showNotification(data.title, notificationOptions)
  );
});

// Handle notification click
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  
  if (event.notification.data.url) {
    event.waitUntil(
      clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
        if (clientList.length > 0) {
          const client = clientList[0];
          client.postMessage({
            type: 'NOTIFICATION_CLICK',
            data: event.notification.data
          });
          client.navigate(event.notification.data.url);
        } else {
          clients.openWindow(event.notification.data.url);
        }
      })
    );
  } else {
    event.waitUntil(
      clients.openWindow('/')
    );
  }
});

// Handle notification close
self.addEventListener('notificationclose', (event) => {
  // Clean up resources
  if (event.notification.data && event.notification.data.cleanup) {
    caches.delete(event.notification.data.cleanup);
  }
});

// Background sync for failed API calls
self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-projects') {
    event.waitUntil(
      // Try to sync projects data
      fetch('/api/sync-projects').catch(err => {
        console.warn('Background sync failed:', err);
      })
    );
  }
});

// Install service worker
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE);
    })
  );
  self.skipWaiting();
});

// Activate service worker
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  event.waitUntil(self.clients.claim());
});

// AI Integration: Background analytics
self.addEventListener('message', (event) => {
  if (event.data.type === 'AI_ANALYZE') {
    // Process analytics in background
    event.waitUntil(
      analyzeProjectsData(event.data.data).then(result => {
        const clients = self.clients.matchAll();
        clients.then(allClients => {
          allClients.forEach(client => {
            client.postMessage({
              type: 'AI_ANALYSIS_COMPLETE',
              data: result
            });
          });
        });
      })
    );
  }
});

// Simple AI analysis function (runs in service worker)
async function analyzeProjectsData(projects) {
  const now = Date.now();
  const analysis = {
    totalProjects: projects.length,
    totalDownloads: projects.reduce((sum, p) => sum + (p.downloads || 0), 0),
    avgDownloads: 0,
    recentUpdates: 0,
    popularProjects: [],
    growthRate: 0
  };
  
  // Calculate average downloads
  if (analysis.totalProjects > 0) {
    analysis.avgDownloads = Math.round(analysis.totalDownloads / analysis.totalProjects);
  }
  
  // Count recent updates (last 30 days)
  const thirtyDaysAgo = now - (30 * 24 * 60 * 60 * 1000);
  analysis.recentUpdates = projects.filter(p => {
    const updateDate = new Date(p.updated).getTime();
    return updateDate > thirtyDaysAgo;
  }).length;
  
  // Find top 5 popular projects
  analysis.popularProjects = projects
    .filter(p => p.downloads > 0)
    .sort((a, b) => (b.downloads || 0) - (a.downloads || 0))
    .slice(0, 5)
    .map(p => ({
      id: p.id,
      title: p.title,
      downloads: p.downloads,
      project_type: p.project_type
    }));
  
  // Calculate growth rate
  const sortedByDate = [...projects].sort((a, b) => new Date(a.updated) - new Date(b.updated));
  if (sortedByDate.length >= 2) {
    const oldest = new Date(sortedByDate[0].updated).getTime();
    const newest = new Date(sortedByDate[sortedByDate.length - 1].updated).getTime();
    if (oldest < newest) {
      const timeDiffDays = (newest - oldest) / (24 * 60 * 60 * 1000);
      analysis.growthRate = Math.round((analysis.recentUpdates / timeDiffDays) * 30 * 100) / 100;
    }
  }
  
  // Predict next update
  if (analysis.recentUpdates > 0) {
    const daysSinceLastUpdate = projects.length > 0 ? 
      (now - new Date(projects[0].updated).getTime()) / (24 * 60 * 60 * 1000) : 0;
    analysis.predictedNextUpdate = Math.round(daysSinceLastUpdate + (30 / analysis.recentUpdates));
  }
  
  return analysis;
}

console.log('NonKungCh Hub Service Worker v1.0 loaded');
