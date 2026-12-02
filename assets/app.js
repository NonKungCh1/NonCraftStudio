/* NonKungCh Hub — Enhanced with Notification System, API Security, and AI Integration */

// ========================================
// CONFIGURATION
// ========================================

const MODRINTH_USER = 'NonKungCh';
const CURSEFORGE_USER = 'nonkungch';
const CURSEFORGE_PROJECTS_URL = 'https://www.curseforge.com/members/nonkungch/projects';
const DEFAULT_ICON = 'https://cdn.modrinth.com/data/htdOJhsU/bd915385bf40feb71843073b8dea529ffd90b1d0_96.webp';
const NEW_WINDOW_DAYS = 7;

const TYPE_LABELS = {
    mod: 'Mod',
    shader: 'Shader',
    resourcepack: 'Resource Pack',
    plugin: 'Plugin',
    datapack: 'Data Pack',
    modpack: 'Modpack'
};

const TYPE_ICONS = {
    mod: 'fa-puzzle-piece text-emerald-400',
    shader: 'fa-sun text-amber-400',
    resourcepack: 'fa-image text-sky-400',
    plugin: 'fa-plug text-violet-400',
    datapack: 'fa-database text-teal-400',
    modpack: 'fa-cubes text-orange-400'
};

const TYPE_BADGE = {
    mod: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    shader: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    resourcepack: 'bg-sky-500/10 text-sky-400 border-sky-500/20',
    plugin: 'bg-violet-500/10 text-violet-400 border-violet-500/20',
    datapack: 'bg-teal-500/10 text-teal-400 border-teal-500/20',
    modpack: 'bg-orange-500/10 text-orange-400 border-orange-500/20'
};

// ========================================
// API SECURITY SYSTEM
// ========================================

// Rate limiting configuration
const API_RATE_LIMITS = {
    modrinth: { maxRequests: 60, windowMs: 60000 },   // 60 requests per minute
    curseforge: { maxRequests: 30, windowMs: 60000 },  // 30 requests per minute
    ai: { maxRequests: 10, windowMs: 60000 }            // 10 AI requests per minute
};

// Rate limiter state
const rateLimiter = {
    modrinth: { count: 0, lastReset: Date.now() },
    curseforge: { count: 0, lastReset: Date.now() },
    ai: { count: 0, lastReset: Date.now() }
};

// API Endpoint Whitelist (for security)
const ALLOWED_API_ENDPOINTS = [
    'https://api.modrinth.com/v2/user/',
    'https://api.modrinth.com/v2/project/',
    '/api/curseforge'
];

// Validate API URL
function isValidApiUrl(url) {
    return ALLOWED_API_ENDPOINTS.some(endpoint => url.startsWith(endpoint));
}

// Check and enforce rate limits
function checkRateLimit(api) {
    const now = Date.now();
    const config = API_RATE_LIMITS[api];
    const state = rateLimiter[api];
    
    // Reset counter if window has passed
    if (now - state.lastReset > config.windowMs) {
        state.count = 0;
        state.lastReset = now;
    }
    
    // Check if limit exceeded
    if (state.count >= config.maxRequests) {
        console.warn(`Rate limit exceeded for ${api} API. Max: ${config.maxRequests}/${config.windowMs}ms`);
        return false;
    }
    
    state.count++;
    return true;
}

// Sanitize API keys for logging (security measure)
function sanitizeApiKey(key) {
    if (!key || key === 'public_no_key_needed') return key;
    return key.substring(0, 4) + '...' + key.substring(key.length - 4);
}

// Secure fetch wrapper with rate limiting and validation
async function secureFetch(url, options = {}) {
    // Validate URL
    if (!isValidApiUrl(url)) {
        console.warn('Blocked: Invalid API URL:', url);
        throw new Error('Invalid API endpoint');
    }
    
    // Determine API type for rate limiting
    let apiType = 'unknown';
    if (url.includes('modrinth.com')) apiType = 'modrinth';
    else if (url.includes('curseforge')) apiType = 'curseforge';
    
    // Check rate limit
    if (apiType !== 'unknown' && !checkRateLimit(apiType)) {
        throw new Error(`Rate limit exceeded for ${apiType} API. Please try again later.`);
    }
    
    // Add timeout for hanging requests (10 seconds)
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);
    
    try {
        const response = await fetch(url, {
            ...options,
            signal: controller.signal,
            headers: {
                ...options.headers,
                'User-Agent': 'NonKungCh-Hub/1.0'
            }
        });
        
        clearTimeout(timeoutId);
        
        // Check for rate limiting in response headers
        if (response.status === 429) {
            const retryAfter = response.headers.get('Retry-After') || 60;
            throw new Error(`Rate limited. Retry after ${retryAfter} seconds.`);
        }
        
        if (!response.ok) {
            const errorData = await response.text().catch(() => null);
            console.warn(`API Error ${response.status}: ${url}`, errorData ? sanitizeApiKey(errorData) : '');
            throw new Error(`API request failed with status ${response.status}`);
        }
        
        return response;
    } catch (error) {
        clearTimeout(timeoutId);
        if (error.name === 'AbortError') {
            throw new Error('Request timeout after 10 seconds');
        }
        throw error;
    }
}

// ========================================
// NOTIFICATION SYSTEM
// ========================================

let notificationPermission = 'default';
let serviceWorkerRegistration = null;

// Check and request notification permission
async function requestNotificationPermission() {
    try {
        if (!('Notification' in window)) {
            showNotificationBanner('เบราว์เซอร์ของคุณไม่รองรับการแจ้งเตือน', 'warning');
            return false;
        }
        
        if (notificationPermission === 'granted') {
            showNotificationBanner('คุณเปิดใช้งานการแจ้งเตือนแล้ว', 'success');
            return true;
        }
        
        const permission = await Notification.requestPermission();
        notificationPermission = permission;
        
        if (permission === 'granted') {
            showNotificationBanner('เปิดใช้งานการแจ้งเตือนสำเร็จ! คุณจะได้รับแจ้งเตือนเมื่อมีอัปเดตใหม่', 'success');
            
            // Register for push notifications if service worker is available
            registerPushNotifications();
            return true;
        } else if (permission === 'denied') {
            showNotificationBanner('การแจ้งเตือนถูกปฏิเสธ คุณสามารถเปลี่ยนได้ในการตั้งค่าเบราว์เซอร์', 'warning');
            return false;
        } else {
            showNotificationBanner('กรุณาตอบรับการขออนุญาตแจ้งเตือน', 'info');
            return false;
        }
    } catch (error) {
        console.error('Notification permission error:', error);
        showNotificationBanner('เกิดข้อผิดพลาดในการขออนุญาตแจ้งเตือน', 'error');
        return false;
    }
}

// Register for push notifications
async function registerPushNotifications() {
    try {
        if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
            console.log('Push notifications not supported');
            return;
        }
        
        // Get service worker registration
        serviceWorkerRegistration = await navigator.serviceWorker.ready;
        
        // Check if push subscription already exists
        const subscription = await serviceWorkerRegistration.pushManager.getSubscription();
        
        if (!subscription) {
            // Request push notification subscription
            const applicationServerKey = 'BPP3es052r5q4Mi2um1FC9g2G77Z1v59s0t67LjF3c15c9YfX1pDGQ06X7JXQrGZ8e7j7a8O2e1c0_8A';
            
            const newSubscription = await serviceWorkerRegistration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(applicationServerKey)
            });
            
            console.log('Push notification subscription:', newSubscription);
            
            // Send subscription to server (would need backend to store)
            // For now, we store it locally
            localStorage.setItem('nkch_push_subscription', JSON.stringify(newSubscription));
        }
        
        // Schedule periodic checks for updates
        setupUpdateCheck();
        
    } catch (error) {
        console.error('Push notification registration error:', error);
    }
}

// Helper function to convert VAPID key
function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

// Show notification banner
function showNotificationBanner(message, type = 'success') {
    const banner = document.getElementById('notification-banner');
    const messageEl = document.getElementById('notification-message');
    
    if (!banner || !messageEl) return;
    
    messageEl.textContent = message;
    
    // Update banner color based on type
    banner.className = 'fixed top-16 left-1/2 -translate-x-1/2 z-50 rounded-xl p-4 shadow-2xl shadow-emerald-500/10';
    
    switch(type) {
        case 'success':
            banner.classList.add('bg-emerald-500/10', 'border', 'border-emerald-500/30');
            break;
        case 'warning':
            banner.classList.add('bg-amber-500/10', 'border', 'border-amber-500/30');
            break;
        case 'error':
            banner.classList.add('bg-red-500/10', 'border', 'border-red-500/30');
            break;
        case 'info':
        default:
            banner.classList.add('bg-slate-900', 'border', 'border-slate-800');
    }
    
    // Show banner
    banner.classList.remove('hidden');
    
    // Auto-hide after 5 seconds
    setTimeout(() => {
        banner.classList.add('hidden');
    }, 5000);
}

// Send a test notification
async function sendTestNotification() {
    if (notificationPermission !== 'granted') {
        showNotificationBanner('กรุณาเปิดใช้งานการแจ้งเตือนก่อน', 'warning');
        return;
    }
    
    if (!serviceWorkerRegistration) {
        serviceWorkerRegistration = await navigator.serviceWorker.ready;
    }
    
    try {
        await serviceWorkerRegistration.showNotification('ทดสอบการแจ้งเตือน', {
            body: 'นี่คือการแจ้งเตือนทดสอบจาก NonKungCh Hub',
            icon: DEFAULT_ICON,
            data: { url: '/' },
            vibrate: [200, 100, 200]
        });
        showNotificationBanner('ส่งการแจ้งเตือนทดสอบแล้ว', 'success');
    } catch (error) {
        console.error('Failed to send test notification:', error);
        showNotificationBanner('ไม่สามารถส่งการแจ้งเตือนได้', 'error');
    }
}

// Setup periodic update checks (every 30 minutes)
function setupUpdateCheck() {
    if (!('serviceWorker' in navigator)) return;
    
    // Check for updates every 30 minutes
    setInterval(async () => {
        try {
            const response = await secureFetch(`https://api.modrinth.com/v2/user/${MODRINTH_USER}/projects`);
            const data = await response.json();
            
            if (data && data.length > 0) {
                // Compare with current projects
                const currentSlugs = new Set(allProjects.map(p => p.slug));
                const newProjects = data.filter(p => !currentSlugs.has(p.slug));
                
                if (newProjects.length > 0 && notificationPermission === 'granted') {
                    // Send notification for new projects
                    if (serviceWorkerRegistration) {
                        await serviceWorkerRegistration.showNotification('อัปเดตใหม่!', {
                            body: `พบ ${newProjects.length} โปรเจกใหม่จาก NonKungCh`,
                            icon: DEFAULT_ICON,
                            data: { url: '/' }
                        });
                    }
                }
            }
        } catch (error) {
            console.log('Update check failed:', error.message);
        }
    }, 30 * 60 * 1000); // 30 minutes
}

// ========================================
// AI INTEGRATION
// ========================================

let aiConversations = [];
let isAIOpen = false;

// Toggle AI assistant panel
function toggleAIAssistant() {
    const panel = document.getElementById('ai-assistant-panel');
    const btn = document.getElementById('ai-assistant-btn');
    const bubble = document.getElementById('ai-bubble');
    
    if (!panel) return;
    
    isAIOpen = !isAIOpen;
    panel.classList.toggle('hidden', !isAIOpen);
    
    // Show/hide notification bubble
    if (bubble && aiConversations.length > 0) {
        bubble.classList.remove('hidden');
    } else if (bubble) {
        bubble.classList.add('hidden');
    }
    
    // If opening and no previous conversation, show welcome message
    if (isAIOpen && aiConversations.length === 0) {
        addAIMessages([
            { role: 'assistant', content: 'สวัสดี! ฉันคือ AI Assistant สำหรับ NonKungCh Hub. ฉันสามารถช่วยคุณได้อย่างไร?' },
            { role: 'assistant', content: 'คุณสามารถถามได้ เช่น: "โปรเจกใดนิยมสุด?" หรือ "มีกี่โปรเจก?"' }
        ]);
    }
}

// Add AI messages to the conversation
function addAIMessages(messages) {
    const messagesEl = document.getElementById('ai-messages');
    if (!messagesEl) return;
    
    messages.forEach(message => {
        const messageDiv = document.createElement('div');
        messageDiv.className = `flex ${message.role === 'user' ? 'justify-end' : 'justify-start'} gap-2`;
        
        const bubble = document.createElement('div');
        bubble.className = `max-w-[80%] rounded-xl px-4 py-2 text-sm ${
            message.role === 'user' 
                ? 'bg-indigo-600 text-white' 
                : 'bg-slate-800 text-slate-200'
        }`;
        
        // Format content with line breaks
        bubble.innerHTML = message.content.replace(/\n/g, '<br>');
        
        messageDiv.appendChild(bubble);
        messagesEl.appendChild(messageDiv);
    });
    
    // Auto-scroll to bottom
    messagesEl.parentElement.scrollTop = messagesEl.parentElement.scrollHeight;
    
    // Update conversation history
    aiConversations = [...aiConversations, ...messages];
}

// Send message to AI
async function sendToAI() {
    const input = document.getElementById('ai-input');
    const userMessage = input.value.trim();
    
    if (!userMessage) return;
    
    // Add user message
    addAIMessages([{ role: 'user', content: userMessage }]);
    input.value = '';
    
    // Show thinking indicator
    const messagesEl = document.getElementById('ai-messages');
    if (messagesEl) {
        const thinkingDiv = document.createElement('div');
        thinkingDiv.className = 'flex justify-start gap-2';
        thinkingDiv.id = 'ai-thinking';
        thinkingDiv.innerHTML = '<div class="max-w-[80%] rounded-xl px-4 py-2 text-sm bg-slate-800 text-slate-400"><i class="fa-solid fa-spinner animate-spin"></i> กำลังคิด...</div>';
        messagesEl.appendChild(thinkingDiv);
        messagesEl.parentElement.scrollTop = messagesEl.parentElement.scrollHeight;
    }
    
    // Check rate limit
    if (!checkRateLimit('ai')) {
        removeThinkingIndicator();
        addAIMessages([{ role: 'assistant', content: 'ขอโทษค่ะ ตอนนี้มีผู้ใช้งาน AI จำนวนมาก กรุณาลองใหม่ในช่วงเวลาอื่น' }]);
        return;
    }
    
    try {
        // Use local AI analysis first (no external API needed)
        const response = await analyzeWithAI(userMessage);
        
        removeThinkingIndicator();
        addAIMessages([{ role: 'assistant', content: response }]);
        
    } catch (error) {
        removeThinkingIndicator();
        console.error('AI Error:', error);
        addAIMessages([{ role: 'assistant', content: 'ขอโทษค่ะ เกิดข้อผิดพลาดในการประมวลผล กรุณาลองใหม่' }]);
    }
}

// Remove thinking indicator
function removeThinkingIndicator() {
    const thinking = document.getElementById('ai-thinking');
    if (thinking) thinking.remove();
}

// Analyze with local AI (no external API)
async function analyzeWithAI(prompt) {
    // Wait a bit for better UX
    await new Promise(resolve => setTimeout(resolve, 500));
    
    const promptLower = prompt.toLowerCase();
    
    // Simple keyword-based AI responses
    if (promptLower.includes('กี่โปรเจก') || promptLower.includes('จำนวน') || promptLower.includes('how many')) {
        return `ปัจจุบันมีโปรเจกทั้งหมด ${allProjects.length} โปรเจก`;
    }
    
    if (promptLower.includes('นิยมสุด') || promptLower.includes('ดาวน์โหลดมาก') || promptLower.includes('popular')) {
        const sorted = [...allProjects].sort((a, b) => (b.downloads || 0) - (a.downloads || 0));
        const top = sorted.slice(0, 5);
        const topNames = top.map(p => `• ${p.title} (${(p.downloads || 0).toLocaleString()} ดาวน์โหลด)`).join('\n');
        return `โปรเจกยอดนิยม 5 อันดับแรก:\n${topNames}`;
    }
    
    if (promptLower.includes('อัปเดตล่าสุด') || promptLower.includes('ใหม่สุด') || promptLower.includes('latest update')) {
        const sorted = [...allProjects].sort((a, b) => new Date(b.updated) - new Date(a.updated));
        const latest = sorted[0];
        if (latest) {
            const date = new Date(latest.updated).toLocaleDateString('th-TH', {
                year: 'numeric',
                month: 'long',
                day: 'numeric'
            });
            return `อัปเดตล่าสุดคือ ${latest.title} วันที่ ${date}`;
        }
        return 'ยังไม่มีข้อมูลอัปเดตล่าสุด';
    }
    
    if (promptLower.includes('รายละเอียด') || promptLower.includes('detail') || promptLower.includes('what is')) {
        const matchingProject = allProjects.find(p => 
            promptLower.includes(p.title.toLowerCase()) || 
            promptLower.includes(p.slug.toLowerCase())
        );
        if (matchingProject) {
            return `รายละเอียด ${matchingProject.title}:\n\n${matchingProject.description}\n\nประเภท: ${typeLabel(matchingProject.project_type)}\nดาวน์โหลด: ${(matchingProject.downloads || 0).toLocaleString()}\nอัปเดต: ${formatDate(matchingProject.updated)}`;
        }
        return 'ไม่พบโปรเจกที่คุณหา';
    }
    
    if (promptLower.includes('mod') && promptLower.includes('list') || 
        promptLower.includes('รายการ mod') || 
        promptLower.includes('show mods')) {
        const mods = allProjects.filter(p => p.project_type === 'mod' || p.title.toLowerCase().includes('mod'));
        if (mods.length > 0) {
            const modNames = mods.map(m => `• ${m.title}`).join('\n');
            return `โปรเจกประเภท Mod:\n${modNames}`;
        }
        return 'ยังไม่มีโปรเจกประเภท Mod';
    }
    
    if (promptLower.includes('plugin') || promptLower.includes('ปลั๊กอิน')) {
        const plugins = allProjects.filter(p => p.project_type === 'plugin' || p.title.toLowerCase().includes('plugin'));
        if (plugins.length > 0) {
            const pluginNames = plugins.map(p => `• ${p.title}`).join('\n');
            return `โปรเจกประเภท Plugin:\n${pluginNames}`;
        }
        return 'ยังไม่มีโปรเจกประเภท Plugin';
    }
    
    if (promptLower.includes('shader') || promptLower.includes('แสง') || promptLower.includes('เงา')) {
        const shaders = allProjects.filter(p => p.project_type === 'shader');
        if (shaders.length > 0) {
            const shaderNames = shaders.map(s => `• ${s.title}`).join('\n');
            return `โปรเจกประเภท Shader:\n${shaderNames}`;
        }
        return 'ยังไม่มีโปรเจกประเภท Shader';
    }
    
    if (promptLower.includes('resource pack') || promptLower.includes('texture')) {
        const rp = allProjects.filter(p => p.project_type === 'resourcepack');
        if (rp.length > 0) {
            const rpNames = rp.map(r => `• ${r.title}`).join('\n');
            return `โปรเจกประเภท Resource Pack:\n${rpNames}`;
        }
        return 'ยังไม่มีโปรเจกประเภท Resource Pack';
    }
    
    if (promptLower.includes('สรุป') || promptLower.includes('summary') || promptLower.includes('overall')) {
        const stats = getAIStats();
        return `สรุปโดยรวม:\n\n• โปรเจกทั้งหมด: ${stats.totalProjects}\n• ดาวน์โหลดรวม: ${stats.totalDownloads.toLocaleString()}\n• อัปเดตล่าสุด: ${stats.recentUpdates} โปรเจกใน 30 วัน\n• เฉลี่ยดาวน์โหลด: ${stats.avgDownloads.toLocaleString()}\n• โปรเจคยอดนิยม: ${stats.popularProjects.map(p => p.title).join(', ')}`;
    }
    
    // Generic response
    return `ขอโทษค่ะ ฉันยังไม่เข้าใจคำถาม "${prompt}" ของคุณ. คุณสามารถลองถามได้例如: "โปรเจกใดนิยมสุด?" หรือ "มีกี่โปรเจก?"`;
}

// Get AI statistics
function getAIStats() {
    const now = Date.now();
    const thirtyDaysAgo = now - (30 * 24 * 60 * 60 * 1000);
    
    const totalProjects = allProjects.length;
    const totalDownloads = allProjects.reduce((sum, p) => sum + (p.downloads || 0), 0);
    const avgDownloads = totalProjects > 0 ? Math.round(totalDownloads / totalProjects) : 0;
    
    const recentUpdates = allProjects.filter(p => {
        const updateDate = new Date(p.updated).getTime();
        return updateDate > thirtyDaysAgo;
    }).length;
    
    const popularProjects = allProjects
        .filter(p => p.downloads > 0)
        .sort((a, b) => (b.downloads || 0) - (a.downloads || 0))
        .slice(0, 3);
    
    return {
        totalProjects,
        totalDownloads,
        avgDownloads,
        recentUpdates,
        popularProjects
    };
}

// ========================================
// FALLBACK DATA
// ========================================

const FALLBACK_PROJECTS = [
    {
        id: 'FgYB7jvX',
        title: 'Zombie Apocalypses',
        slug: 'zombie-apocalypses',
        project_type: 'mod',
        description: 'Zombie Apocalypse Mod To Minecraft Version 1.21.1+',
        body: '',
        updated: '2026-07-31T00:53:17.272983Z',
        icon_url: 'https://cdn.modrinth.com/data/FgYB7jvX/846fa6ade537415a0fb431b3c4cfb1934ad98083.png',
        downloads: 1197,
        modrinth_url: 'https://modrinth.com/mod/zombie-apocalypses',
        curseforge_url: CURSEFORGE_PROJECTS_URL,
        gallery: []
    },
    {
        id: 'htdOJhsU',
        title: 'ThaiGlow Shader',
        slug: 'thaiglow-shader',
        project_type: 'shader',
        description: 'ThaiGlow Lite Shader — แสงและเงานุ่มนวล ไม่กินสเปก รองรับ 1.21.1+ (Iris / OptiFine)',
        body: '',
        updated: '2026-08-07T00:20:33.996940Z',
        icon_url: DEFAULT_ICON,
        downloads: 341,
        modrinth_url: 'https://modrinth.com/shader/thaiglow-shader',
        curseforge_url: CURSEFORGE_PROJECTS_URL,
        gallery: []
    },
    {
        id: 'test-plugin-1',
        title: 'DialoguesEconomy Plugin',
        slug: 'dialogueseconomy-plugin',
        project_type: 'mod',  // Will be normalized to plugin
        description: 'Economy plugin for Minecraft servers',
        body: '',
        updated: '2026-08-05T10:00:00.000000Z',
        icon_url: DEFAULT_ICON,
        downloads: 500,
        modrinth_url: 'https://modrinth.com/mod/dialogueseconomy-plugin',
        curseforge_url: CURSEFORGE_PROJECTS_URL,
        gallery: []
    },
    {
        id: 'test-plugin-2',
        title: 'DualHandGlow Plugin',
        slug: 'dualhandglow-plugin',
        project_type: 'mod',
        description: 'Dual hand glow effects for Minecraft',
        body: '',
        updated: '2026-08-04T15:30:00.000000Z',
        icon_url: DEFAULT_ICON,
        downloads: 300,
        modrinth_url: 'https://modrinth.com/mod/dualhandglow-plugin',
        curseforge_url: CURSEFORGE_PROJECTS_URL,
        gallery: []
    },
    {
        id: 'test-plugin-3',
        title: 'VillagerNames Plugin',
        slug: 'villagernames-plugin',
        project_type: 'mod',
        description: 'Custom villager names plugin',
        body: '',
        updated: '2026-08-03T12:00:00.000000Z',
        icon_url: DEFAULT_ICON,
        downloads: 200,
        modrinth_url: 'https://modrinth.com/mod/villagernames-plugin',
        curseforge_url: CURSEFORGE_PROJECTS_URL,
        gallery: []
    },
    {
        id: 'test-plugin-4',
        title: 'RealCarry Plugin',
        slug: 'realcarry-plugin',
        project_type: 'mod',
        description: 'Realistic item carrying plugin',
        body: '',
        updated: '2026-08-02T18:45:00.000000Z',
        icon_url: DEFAULT_ICON,
        downloads: 150,
        modrinth_url: 'https://modrinth.com/mod/realcarry-plugin',
        curseforge_url: CURSEFORGE_PROJECTS_URL,
        gallery: []
    }
];

// ========================================
// CURSEFORGE (via our own serverless proxy: /api/curseforge — API key stays on the server)
// ========================================

const CF_CLASS_MAP = {
    6:    { type: 'mod',          seg: 'mc-mods' },
    12:   { type: 'resourcepack', seg: 'texture-packs' },
    17:   { type: 'datapack',     seg: 'worlds' },
    4471: { type: 'modpack',      seg: 'modpacks' },
    5:    { type: 'plugin',       seg: 'bukkit-plugins' }
};

async function fetchCurseForgeProjects() {
    try {
        const res = await secureFetch('/api/curseforge?action=mods', { headers: { 'Accept': 'application/json' } });
        const data = await res.json();
        return (data.data || []).map(cf => {
            const cls = CF_CLASS_MAP[cf.classId] || { type: 'mod', seg: 'mc-mods' };
            return {
                id: String(cf.id),
                title: cf.name,
                slug: cf.slug,
                project_type: cls.type,
                description: cf.summary || '',
                body: '',
                updated: cf.dateModified || cf.dateCreated || '',
                icon_url: cf.logo?.thumbnailUrl || DEFAULT_ICON,
                downloads: cf.downloadCount || 0,
                modrinth_url: null,
                curseforge_url: cf.links?.websiteUrl || `https://www.curseforge.com/minecraft/${cls.seg}/${cf.slug}`,
                gallery: (cf.screenshots || []).map(a => a.thumbnailUrl || a.url).filter(Boolean)
            };
        });
    } catch (e) {
        console.warn('CurseForge proxy failed:', e.message);
        return [];
    }
}

// Resolve with a fallback value if a promise takes too long (so the page never hangs)
function withTimeout(promise, ms, fallback) {
    return Promise.race([
        promise,
        new Promise(resolve => setTimeout(() => resolve(fallback), ms))
    ]);
}

// ========================================
// PROJECT DATA LOADING
// ========================================

let allProjects = [];
let currentFilter = 'all';
let currentQuery = '';

// Format date for display
function formatDate(isoString) {
    if (!isoString) return 'ไม่ระบุวัน';
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return 'ไม่ระบุวัน';
    return date.toLocaleDateString('th-TH', { year: 'numeric', month: 'short', day: 'numeric' });
}

// Check if project is new (within NEW_WINDOW_DAYS)
function isNew(isoString) {
    if (!isoString) return false;
    const t = new Date(isoString).getTime();
    if (isNaN(t)) return false;
    return (Date.now() - t) / 86400000 <= NEW_WINDOW_DAYS;
}

// Get type label, icon, and badge
function typeLabel(t) { return TYPE_LABELS[t] || t || 'project'; }
function typeIcon(t) { return TYPE_ICONS[t] || 'fa-cube text-emerald-400'; }
function typeBadge(t) { return TYPE_BADGE[t] || 'bg-slate-500/10 text-slate-300 border-slate-500/20'; }

// Normalize project data (detect Plugins)
function normalizeProject(p) {
    let project_type = p.project_type;
    if (p.title && (p.title.includes('Plugin') || p.title.includes('plugin'))) {
        project_type = 'plugin';
    }
    return {
        id: p.id,
        title: p.title,
        slug: p.slug,
        project_type: project_type,
        description: p.description,
        body: p.body || '',
        updated: p.updated,
        icon_url: p.icon_url || DEFAULT_ICON,
        downloads: p.downloads || 0,
        modrinth_url: p.modrinth_url || `https://modrinth.com/${p.project_type}/${p.slug}`,
        curseforge_url: p.curseforge_url || CURSEFORGE_PROJECTS_URL,
        gallery: (p.gallery || []).map(g => g.url || g)
    };
}

// Load projects with enhanced security and error handling
async function loadProjects() {
    try {
        // Fetch from both APIs in parallel with secure fetch
        const [mrProjects, cfProjects] = await Promise.allSettled([
            secureFetch(`https://api.modrinth.com/v2/user/${MODRINTH_USER}/projects`, { 
                headers: { 'Accept': 'application/json' } 
            })
                .then(res => res.json())
                .then(data => (data && data.length > 0) ? data.map(normalizeProject) : [])
                .catch(err => { 
                    console.warn('Modrinth fetch failed:', err.message);
                    return [];
                }),
            withTimeout(fetchCurseForgeProjects().catch(() => []), 8000, [])
        ]);

        const resolvedMR = mrProjects.status === 'fulfilled' ? mrProjects.value : [];
        const resolvedCF = cfProjects.status === 'fulfilled' ? cfProjects.value : [];
        
        // Use fallback if both failed
        if (resolvedMR.length === 0 && resolvedCF.length === 0) {
            allProjects = FALLBACK_PROJECTS.slice();
            return allProjects;
        }

        // Combine and deduplicate by slug
        const projectMap = new Map();
        
        // Add Modrinth projects
        for (const p of resolvedMR) {
            if (!projectMap.has(p.slug)) {
                projectMap.set(p.slug, { ...p, source: 'modrinth' });
            }
        }

        // Add CurseForge projects
        for (const p of resolvedCF) {
            if (!projectMap.has(p.slug)) {
                projectMap.set(p.slug, { ...normalizeProject(p), source: 'curseforge' });
            } else {
                // Merge: keep both URLs
                const existing = projectMap.get(p.slug);
                projectMap.set(p.slug, {
                    ...existing,
                    curseforge_url: p.curseforge_url,
                    source: 'both'
                });
            }
        }

        allProjects = Array.from(projectMap.values());
        
        // Sort by updated date descending
        allProjects.sort((a, b) => new Date(b.updated) - new Date(a.updated));
        
        // Log success (with sanitized keys)
        console.log(`Loaded ${allProjects.length} projects successfully`);

    } catch (err) {
        console.warn('Failed to load projects:', err.message);
        allProjects = FALLBACK_PROJECTS.slice();
    }
    return allProjects;
}

// Get project by ID or slug
function projectById(idOrSlug) {
    return allProjects.find(p => p.id === idOrSlug || p.slug === idOrSlug) || null;
}

// Get platform info
function getPlatformIcon(project) {
    if (project.source === 'both') return '<i class="fa-solid fa-code-compare text-purple-400"></i>';
    if (project.source === 'modrinth') return '<i class="fa-solid fa-cube text-emerald-400"></i>';
    if (project.source === 'curseforge') return '<i class="fa-solid fa-fire text-orange-400"></i>';
    return '<i class="fa-solid fa-link text-slate-400"></i>';
}

function getPlatformName(project) {
    if (project.source === 'both') return 'Modrinth + CurseForge';
    if (project.source === 'modrinth') return 'Modrinth';
    if (project.source === 'curseforge') return 'CurseForge';
    return 'External';
}

// ========================================
// STATISTICS AND UI
// ========================================

function updateStats() {
    const totalEl = document.getElementById('stat-total-projects');
    const dlEl = document.getElementById('stat-total-downloads');
    const latestEl = document.getElementById('stat-latest-update');
    const rateLimitEl = document.getElementById('api-rate-limit');
    
    if (totalEl) totalEl.innerText = allProjects.length;
    if (dlEl) dlEl.innerText = allProjects.reduce((a, c) => a + (c.downloads || 0), 0).toLocaleString();
    if (latestEl) {
        const sorted = [...allProjects].sort((a, b) => new Date(b.updated) - new Date(a.updated));
        latestEl.innerText = sorted.length ? formatDate(sorted[0].updated) : '–';
    }
    
    // Update API rate limit status
    if (rateLimitEl) {
        const allGood = Object.keys(rateLimiter).every(key => {
            const state = rateLimiter[key];
            const config = API_RATE_LIMITS[key];
            return state.count < config.maxRequests;
        });
        
        if (allGood) {
            rateLimitEl.innerHTML = '<i class="fa-solid fa-check-circle text-emerald-400 mr-1"></i> API ปลอดภัย';
        } else {
            rateLimitEl.innerHTML = '<i class="fa-solid fa-exclamation-triangle text-amber-400 mr-1"></i> API ใกล้ถึงขีดจำกัด';
        }
    }
}

// Navigation active state
function setActiveNav() {
    document.querySelectorAll('[data-nav]').forEach(a => {
        const href = a.getAttribute('data-nav');
        const active = (href === '/projects') ? location.pathname.startsWith('/project') : location.pathname === '/';
        a.classList.toggle('nav-active', active);
    });
}

// ========================================
// CARD HTML GENERATION
// ========================================

function cardHTML(p) {
    const fresh = isNew(p.updated);
    const platform = getPlatformName(p);
    const platformIcon = getPlatformIcon(p);
    
    return `
        <div class="group relative bg-slate-900/90 hover:bg-slate-800/80 rounded-2xl p-6 border border-slate-800 hover:border-emerald-500/50 transition-all duration-300 flex flex-col justify-between shadow-lg hover:shadow-emerald-500/10 cursor-pointer"
             onclick="location.href='/project/${encodeURIComponent(p.slug || p.id)}'">
            <div>
                <div class="flex items-start justify-between gap-3 mb-4">
                    <div class="flex items-center gap-3 min-w-0">
                        <img src="${p.icon_url}" alt="${p.title}" class="w-12 h-12 rounded-xl object-cover ring-1 ring-slate-800 group-hover:scale-105 transition-transform shrink-0">
                        <div class="min-w-0">
                            <div class="flex items-center gap-2">
                                <h3 class="font-bold text-white text-base group-hover:text-emerald-400 transition-colors line-clamp-1">${p.title}</h3>
                                ${p.source === 'curseforge' ? '<span class="text-orange-400"><i class="fa-solid fa-fire"></i></span>' : ''}
                                ${p.source === 'modrinth' ? '<span class="text-emerald-400"><i class="fa-solid fa-cube"></i></span>' : ''}
                                ${p.source === 'both' ? '<span class="text-purple-400"><i class="fa-solid fa-code-compare"></i></span>' : ''}
                            </div>
                            <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-semibold uppercase border ${typeBadge(p.project_type)} mt-1">
                                <i class="fa-solid ${typeIcon(p.project_type)}"></i> ${typeLabel(p.project_type)}
                            </span>
                        </div>
                    </div>
                    <div class="flex flex-col items-end gap-1 shrink-0">
                        <span class="px-2 py-1 rounded bg-slate-800 text-slate-400 text-[10px] font-mono flex items-center gap-1">
                            <i class="fa-regular fa-clock text-emerald-400"></i> ${formatDate(p.updated)}
                        </span>
                        ${fresh ? '<span class="px-2 py-0.5 rounded bg-emerald-500 text-slate-950 text-[10px] font-bold">อัปเดตใหม่</span>' : ''}
                    </div>
                </div>
                <p class="text-xs text-slate-400 line-clamp-2 leading-relaxed mb-4">${p.description || ''}</p>
            </div>
            <div class="pt-4 border-t border-slate-800/80 flex items-center justify-between">
                <div class="flex items-center gap-3 text-xs text-slate-500 font-mono">
                    <span><i class="fa-solid fa-download text-emerald-500/70 mr-1"></i> ${(p.downloads || 0).toLocaleString()}</span>
                    <span>•</span>
                    <span class="text-emerald-400 font-medium"><i class="fa-solid fa-circle-check mr-1"></i> อัปเดตแล้ว</span>
                </div>
                <span class="px-3.5 py-1.5 rounded-xl bg-slate-800 group-hover:bg-emerald-600 text-slate-300 group-hover:text-white text-xs font-semibold transition-all flex items-center gap-1.5">
                    ดูรายละเอียด <i class="fa-solid fa-arrow-right text-[10px]"></i>
                </span>
            </div>
        </div>`;
}

// ========================================
// RENDERING AND FILTERING
// ========================================

function renderProjects(projects) {
    const grid = document.getElementById('projects-grid');
    if (!grid) return;
    const countEl = document.getElementById('result-count');
    grid.innerHTML = '';

    if (!projects.length) {
        grid.innerHTML = `
            <div class="col-span-full text-center py-12 text-slate-500">
                <i class="fa-solid fa-folder-open text-4xl mb-3"></i>
                <p>ไม่พบรายการที่ตรงกับเงื่อนไขการค้นหา</p>
            </div>`;
        if (countEl) countEl.innerText = '0 รายการ';
        return;
    }

    grid.innerHTML = projects.map(cardHTML).join('');
    if (countEl) countEl.innerText = `${projects.length} รายการ`;
}

function applyFilters() {
    let list = allProjects.slice();
    if (currentFilter !== 'all') list = list.filter(p => p.project_type === currentFilter);
    if (currentQuery) {
        const q = currentQuery.toLowerCase();
        list = list.filter(p =>
            (p.title || '').toLowerCase().includes(q) ||
            (p.description || '').toLowerCase().includes(q) ||
            (p.project_type || '').toLowerCase().includes(q));
    }
    const sort = (document.getElementById('sort-select') || {}).value || 'updated';
    if (sort === 'name') list.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'th'));
    else if (sort === 'downloads') list.sort((a, b) => (b.downloads || 0) - (a.downloads || 0));
    else list.sort((a, b) => new Date(b.updated) - new Date(a.updated));
    renderProjects(list);
}

// ========================================
// LOADING OVERLAY
// ========================================

function hideLoadingOverlay() {
    const overlay = document.getElementById('loading-overlay');
    if (overlay) {
        overlay.style.opacity = '0';
        setTimeout(() => overlay.style.display = 'none', 300);
    }
}

// ========================================
// LIST PAGE INITIALIZATION
// ========================================

function initListPage() {
    setActiveNav();

    const search = document.getElementById('search-input');
    if (search) search.addEventListener('input', e => { currentQuery = e.target.value.trim(); applyFilters(); });

    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.filter-btn').forEach(b => {
                b.classList.remove('bg-emerald-500', 'text-slate-950', 'shadow-lg', 'shadow-emerald-500/20');
                b.classList.add('bg-slate-900', 'text-slate-400', 'border', 'border-slate-800');
            });
            btn.classList.remove('bg-slate-900', 'text-slate-400', 'border', 'border-slate-800');
            btn.classList.add('bg-emerald-500', 'text-slate-950', 'shadow-lg', 'shadow-emerald-500/20');
            currentFilter = btn.getAttribute('data-filter') || 'all';
            applyFilters();
        });
    });

    const sort = document.getElementById('sort-select');
    if (sort) sort.addEventListener('change', applyFilters);

    // Load projects; the overlay is ALWAYS hidden, even if rendering throws
    loadProjects()
        .then(() => { updateStats(); applyFilters(); })
        .catch(err => console.error('Failed to render projects:', err))
        .finally(() => {
            hideLoadingOverlay();

            // Auto-show notification permission card
            setTimeout(() => {
                const card = document.getElementById('notification-permission-card');
                if (card && notificationPermission !== 'granted') {
                    card.style.display = 'block';
                }
            }, 2000);
        });
}

// ========================================
// MARKDOWN PARSING FOR DETAIL PAGE
// ========================================

function markdownish(text) {
    if (!text) return '<p class="text-slate-500">ไม่มีรายละเอียดเพิ่มเติม</p>';
    let html = text
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\*\*([^*]+)\*\*/g, '<strong class="text-white">$1</strong>')
        .replace(/^\|(.+)\|$/gm, '$1')
        .replace(/\n{2,}/g, '\n\n')
        .replace(/\*(?!\s)([^*\n]+)\*/g, '<em>$1</em>');
    const blocks = html.split(/\n{2,}/).map(block => {
        const lines = block.split('\n').filter(l => l.trim() !== '');
        if (!lines.length) return '';
        if (lines.every(l => /^#{1,6}\s/.test(l))) {
            return lines.map(l => `<h3>${l.replace(/^#{1,6}\s+/, '')}</h3>`).join('');
        }
        if (lines.every(l => /^[-*]\s/.test(l))) {
            return `<ul>${lines.map(l => `<li>${l.replace(/^[-*]\s+/, '')}</li>`).join('')}</ul>`;
        }
        return `<p>${lines.join('<br>')}</p>`;
    }).filter(Boolean).join('');
    return blocks || '<p class="text-slate-500">ไม่มีรายละเอียดเพิ่มเติม</p>';
}

// ========================================
// VERSION HTML FOR DETAIL PAGE
// ========================================

function versionHTML(v) {
    const files = (v.files || []).filter(f => f.primary !== false);
    const primary = files[0] || (v.files || [])[0];
    return `
        <div class="bg-slate-950/60 border border-slate-800 rounded-xl p-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                    <span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-xs font-mono font-semibold">${v.version_number || ''}</span>
                    <span class="text-xs text-slate-400">${v.version_type || ''}</span>
                    ${isNew(v.date_published) ? '<span class="px-2 py-0.5 rounded bg-emerald-500 text-slate-950 text-[10px] font-bold">ใหม่</span>' : ''}
                </div>
                <span class="text-xs text-slate-500 font-mono">${formatDate(v.date_published)}</span>
            </div>
            ${v.changelog ? `<div class="mt-2 text-xs text-slate-400 leading-relaxed prose-body">${markdownish(v.changelog)}</div>` : ''}
            <div class="mt-3 flex flex-wrap items-center gap-2">
                ${primary && primary.url ? `<a href="${primary.url}" target="_blank" rel="noopener noreferrer"
                    class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold">
                    <i class="fa-solid fa-download"></i> ${primary.filename || 'ดาวน์โหลด'}
                </a>` : ''}
                ${(v.game_versions || []).length ? `<span class="text-[10px] text-slate-500 font-mono">MC ${v.game_versions.slice(-3).join(', ')}</span>` : ''}
            </div>
        </div>`;
}

// ========================================
// DETAIL PAGE INITIALIZATION
// ========================================

async function initDetailPage() {
    setActiveNav();
    const slug = decodeURIComponent(
        location.pathname.split('/project/')[1] ||
        new URLSearchParams(location.search).get('slug') || ''
    ).replace(/\/$/, '');
    const loading = document.getElementById('detail-loading');
    const content = document.getElementById('detail-content');
    const errorBox = document.getElementById('detail-error');

    // Load projects and hide overlay when done
    try { await loadProjects(); }
    catch (err) { console.error('Failed to load projects:', err); }
    finally { hideLoadingOverlay(); }
    const project = projectById(slug);

    if (!project) {
        if (loading) loading.classList.add('hidden');
        if (errorBox) {
            errorBox.classList.remove('hidden');
            document.getElementById('detail-error-text').textContent = 'โปรเจกไม่พบ กรุณาตรวจสอบชื่อหรือกดกลับไปรายการ';
        }
        return;
    }

    if (loading) loading.classList.add('hidden');
    if (content) content.classList.remove('hidden');

    document.title = `${project.title} — NonKungCh Hub`;
    document.getElementById('d-icon').src = project.icon_url;
    document.getElementById('d-title').innerText = project.title;
    document.getElementById('d-type').innerText = typeLabel(project.project_type);
    document.getElementById('d-desc').innerText = project.description || '';
    document.getElementById('d-updated').innerText = formatDate(project.updated);
    document.getElementById('d-downloads').innerText = (project.downloads || 0).toLocaleString();
    document.getElementById('d-new').classList.toggle('hidden', !isNew(project.updated));
    document.getElementById('d-body').innerHTML = markdownish(project.body);
    
    // Update platform links visibility
    const modrinthBtn = document.getElementById('d-modrinth');
    const curseforgeBtn = document.getElementById('d-curseforge');
    
    if (project.modrinth_url) {
        modrinthBtn.href = project.modrinth_url;
        modrinthBtn.style.display = 'flex';
    } else {
        modrinthBtn.style.display = 'none';
    }
    
    if (project.curseforge_url && project.curseforge_url !== CURSEFORGE_PROJECTS_URL) {
        curseforgeBtn.href = project.curseforge_url;
        curseforgeBtn.style.display = 'flex';
    } else {
        curseforgeBtn.style.display = 'none';
    }

    // Gallery
    const galleryContainer = document.getElementById('d-gallery-container');
    const gallery = document.getElementById('d-gallery');
    if (project.gallery && project.gallery.length) {
        gallery.innerHTML = project.gallery.map(url =>
            `<a href="${url}" target="_blank" rel="noopener noreferrer">
                <img src="${url}" alt="Gallery Image" class="w-full h-32 rounded-lg object-cover ring-1 ring-slate-800 hover:scale-105 transition-transform">
            </a>`).join('');
        galleryContainer.classList.remove('hidden');
    }

    // Versions
    const versionsBox = document.getElementById('d-versions');
    versionsBox.innerHTML = '<div class="text-sm text-slate-500">กำลังโหลดประวัติเวอร์ชัน…</div>';
    
    // Try Modrinth first
    if (project.modrinth_url && project.id) {
        try {
            const res = await secureFetch(`https://api.modrinth.com/v2/project/${project.id}/version`);
            if (res.ok) {
                const versions = await res.json();
                versionsBox.innerHTML = (versions && versions.length)
                    ? versions.slice(0, 15).map(versionHTML).join('')
                    : '<div class="text-sm text-slate-500">ยังไม่มีประวัติเวอร์ชัน</div>';
                return;
            }
        } catch (e) {
            console.warn('Modrinth versions failed:', e.message);
        }
    }
    
    // Try CurseForge if Modrinth failed
    if (project.curseforge_url && project.curseforge_url !== CURSEFORGE_PROJECTS_URL) {
        try {
            const cfId = project.id;
            const res = await secureFetch(`/api/curseforge?action=files&id=${encodeURIComponent(cfId)}`, { headers: { 'Accept': 'application/json' } });
            if (res.ok) {
                const data = await res.json();
                if (data.data && data.data.length > 0) {
                    const versionsHtml = data.data.slice(0, 15).map(file => {
                        const displayName = file.fileName || `Version ${file.id}`;
                        return `
                            <div class="bg-slate-950/60 border border-slate-800 rounded-xl p-4">
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                    <div class="flex items-center gap-2">
                                        <span class="px-2 py-0.5 rounded bg-orange-500/15 text-orange-300 text-xs font-mono font-semibold">${displayName}</span>
                                    </div>
                                    <span class="text-xs text-slate-500 font-mono">${formatDate(file.fileDate || file.dateCreated || '')}</span>
                                </div>
                                <div class="mt-3 flex flex-wrap items-center gap-2">
                                    <a href="${file.downloadUrl}" target="_blank" rel="noopener noreferrer"
                                        class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold">
                                        <i class="fa-solid fa-download"></i> ดาวน์โหลด
                                    </a>
                                </div>
                            </div>`;
                    }).join('');
                    versionsBox.innerHTML = versionsHtml;
                    return;
                }
            }
        } catch (e) {
            console.warn('CurseForge versions failed:', e.message);
        }
    }
    
    versionsBox.innerHTML = '<div class="text-sm text-slate-500">ดึงประวัติเวอร์ชันไม่สำเร็จ ลองกดปุ่มดาวน์โหลดด้านล่าง</div>';
}

// ========================================
// INITIALIZE ON PAGE LOAD
// ========================================

// Check notification permission on load
if ('Notification' in window) {
    notificationPermission = Notification.permission;
}

// Initialize the appropriate page
if (document.getElementById('projects-grid')) initListPage();
else if (document.getElementById('detail-content')) initDetailPage();
else { setActiveNav(); hideLoadingOverlay(); }

// Failsafe: never leave the loading overlay up for more than 15 seconds
setTimeout(hideLoadingOverlay, 15000);

// Make functions globally available
window.requestNotificationPermission = requestNotificationPermission;
window.sendTestNotification = sendTestNotification;
window.toggleAIAssistant = toggleAIAssistant;
window.sendToAI = sendToAI;
