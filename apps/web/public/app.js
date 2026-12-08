/* =============================================
   Campus Lost & Found — app.js
   PostgreSQL API Client + Offline Fallback
   ============================================= */

'use strict';

// =============================================
//  API & STORAGE CONFIGURATION
// =============================================
const API_BASE = (() => {
  if (typeof window !== 'undefined' && window.CAMPUS_API_URL) {
    return window.CAMPUS_API_URL.replace(/\/$/, '');
  }
  const meta = document.querySelector('meta[name="api-url"]')?.content?.trim();
  if (meta) return meta.replace(/\/$/, '');
  if (window.location.protocol === 'file:' || window.location.hostname.endsWith('github.io')) {
    return '';
  }
  return '';
})();

const KEYS = {
  users: 'campus_lf_users_v2',
  items: 'campus_lf_items_v2',
  claims: 'campus_lf_claims_v2',
  currentUser: 'campus_lf_user_v2',
  token: 'campus_lf_token_v2',
  theme: 'campus_lf_theme',
};

const STATE = {
  backendConnected: false,
  users: [],
  items: [],
  claims: [],
};

// ---- v2 API adapters -------------------------------------------------
// The v1 UI speaks this shape; the v2 API speaks its own. Mapping in one
// place keeps every render function below untouched.
const BLOCK_TO_API = {
  'IT Block': 'IT', 'New IT Block': 'New IT', 'Mechanical Block': 'Mechanical',
  'Civil Block': 'Civil', 'Admin Block': 'Admin', 'MBA Block': 'MBA',
  'PU College Block': 'PU College', 'Central Library': 'Library',
  'Main Canteen': 'Canteen', 'Sports Ground': 'Sports',
  'Campus Main Gate': 'Admin', 'Other Location': 'Admin',
};
const BLOCK_FROM_API = {
  IT: 'IT Block', 'New IT': 'New IT Block', Mechanical: 'Mechanical Block',
  Civil: 'Civil Block', Admin: 'Admin Block', MBA: 'MBA Block',
  'PU College': 'PU College Block', Library: 'Central Library',
  Canteen: 'Main Canteen', Sports: 'Sports Ground',
};

function blockToApi(value) { return BLOCK_TO_API[value] || 'Admin'; }
function blockFromApi(value) { return BLOCK_FROM_API[value] || value; }

function fromApiItem(i) {
  return {
    id: i.id, type: i.type, status: i.status, category: i.category,
    name: i.title, desc: i.description,
    block: blockFromApi(i.block), location: i.location,
    date: i.occurredOn,
    contact: i.contactEmail || '', phone: i.contactPhone || '',
    photo: (i.photoUrls && i.photoUrls[0]) || '',
    isUrgent: !!i.isUrgent, reportedBy: i.reportedBy,
    reportedByName: i.reportedByName || null,
    createdAt: i.createdAt,
    contactVisible: i.contactVisible !== false,
  };
}

function fromApiClaim(c) {
  return {
    id: c.id, itemId: c.itemId, userId: c.userId, userName: c.userName,
    proof: c.proof, phone: c.contactPhone || '', status: c.status,
    submittedAt: c.createdAt, itemTitle: c.itemTitle || '',
  };
}

function getLocalStore(key) {
  try { return JSON.parse(localStorage.getItem(key)) || []; }
  catch { return []; }
}
function setLocalStore(key, val) { localStorage.setItem(key, JSON.stringify(val)); }

function getStore(key) {
  if (STATE.backendConnected) {
    if (key === KEYS.items) return STATE.items;
    if (key === KEYS.claims) return STATE.claims;
    if (key === KEYS.users) return STATE.users;
  }
  return getLocalStore(key);
}

function setStore(key, val) {
  if (key === KEYS.items) STATE.items = val;
  if (key === KEYS.claims) STATE.claims = val;
  if (key === KEYS.users) STATE.users = val;
  setLocalStore(key, val);
}

function getCurrentUser() {
  try { return JSON.parse(localStorage.getItem(KEYS.currentUser)) || null; }
  catch { return null; }
}

function setCurrentUser(user, token) {
  localStorage.setItem(KEYS.currentUser, user ? JSON.stringify(user) : null);
  if (token !== undefined) {
    if (token) localStorage.setItem(KEYS.token, token);
    else localStorage.removeItem(KEYS.token);
  }
}

function getAuthToken() {
  return localStorage.getItem(KEYS.token) || '';
}

async function apiRequest(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const token = getAuthToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

async function syncFromBackend() {
  if (!API_BASE && window.location.protocol === 'file:') {
    STATE.backendConnected = false;
    updateDbBadge();
    return false;
  }
  try {
    const health = await apiRequest('/api/health');
    if (!health.ok) throw new Error('DB unavailable');
    // Clear stale offline demo session if no JWT token is present
    if (getCurrentUser() && !getAuthToken()) {
      setCurrentUser(null, null);
    }
    const list = await apiRequest('/api/items?limit=50&sort=newest');
    STATE.items = (list.items || []).map(fromApiItem);

    let claims = [];
    if (getAuthToken()) {
      const mine = await apiRequest('/api/claims/mine').catch(() => ({ claims: [] }));
      const incoming = await apiRequest('/api/claims/incoming').catch(() => ({ claims: [] }));
      const seen = new Set();
      claims = [...(mine.claims || []), ...(incoming.claims || [])]
        .filter(c => (seen.has(c.id) ? false : (seen.add(c.id), true)))
        .map(fromApiClaim);
    }
    STATE.claims = claims;

    STATE.users = [];
    if (getCurrentUser() && getCurrentUser().role === 'admin') {
      const u = await apiRequest('/api/admin/users').catch(() => ({ users: [] }));
      STATE.users = u.users || [];
    }
    STATE.backendConnected = true;
    updateDbBadge();
    return true;
  } catch {
    STATE.backendConnected = false;
    updateDbBadge();
    return false;
  }
}

function updateDbBadge() {
  const badge = document.getElementById('dbStatusBadge');
  if (!badge) return;
  if (STATE.backendConnected) {
    badge.textContent = '🐘 PostgreSQL Live';
    badge.className = 'db-badge db-online';
    badge.title = 'Connected to PostgreSQL database';
  } else {
    badge.textContent = '💾 Local Demo';
    badge.className = 'db-badge db-offline';
    badge.title = 'Backend not running — using browser fallback';
  }
}

// =============================================
//  THEME TOGGLE
// =============================================
function initTheme() {
  const saved = localStorage.getItem(KEYS.theme) || 'light';
  document.documentElement.setAttribute('data-theme', saved);
  updateThemeIcon(saved);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') || 'light';
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem(KEYS.theme, next);
  updateThemeIcon(next);
}

function updateThemeIcon(theme) {
  const icon = document.getElementById('themeIcon');
  if (icon) icon.textContent = theme === 'dark' ? '☀️' : '🌙';
}

// =============================================
//  OFFLINE FALLBACK SEED DATA
// =============================================
function seedData() {
  if (!getLocalStore(KEYS.users).length) {
    const users = [
      { id: 'u1', name: 'Admin (Security / Student Desk)', email: 'admin@campus.edu', password: 'admin123', role: 'admin', dept: 'Admin Block', createdAt: '2026-10-01' },
      { id: 'u2', name: 'Campus Student', email: 'student@campus.edu', password: 'pass1234', role: 'user', dept: 'IT Block', createdAt: '2026-10-10' },
      { id: 'u3', name: 'Faculty Member', email: 'faculty@campus.edu', password: 'pass1234', role: 'user', dept: 'Mechanical Block', createdAt: '2026-10-11' },
    ];
    setLocalStore(KEYS.users, users);
  }

  if (!getLocalStore(KEYS.items).length) {
    const items = [
      {
        id: 'i1', type: 'Lost', status: 'Open', category: 'Electronics',
        name: 'Apple AirPods Pro (White in Matte Case)', location: 'Central Library – 2nd Floor Study Desk',
        date: '2026-11-14', desc: 'Lost AirPods Pro in white charging case. Has a small blue sticker on lid and small scratch near bottom.',
        contact: 'student@campus.edu', phone: '9876543210', photo: '', reportedBy: 'u2', isUrgent: false, createdAt: '2026-11-14',
      },
      {
        id: 'i2', type: 'Found', status: 'Open', category: 'ID/Cards',
        name: 'Exam Hall Ticket & College ID Card', location: 'IT Block – 2nd Floor Classroom 204',
        date: '2026-11-16', desc: 'Found student ID card along with Semester Exam Hall ticket left on desk in IT Block 204.',
        contact: 'faculty@campus.edu', phone: '9876543211', photo: '', reportedBy: 'u3', isUrgent: true, createdAt: '2026-11-16',
      },
      {
        id: 'i3', type: 'Found', status: 'Claim Pending', category: 'Keys',
        name: 'Set of Bike Keys with Blue Keychain', location: 'Main Canteen – Nescafe Point',
        date: '2026-11-15', desc: 'Set of 3 keys found near canteen entrance. Includes an ignition key and a mini locker key.',
        contact: 'admin@campus.edu', phone: '9876543200', photo: '', reportedBy: 'u1', isUrgent: true, createdAt: '2026-11-15',
      },
      {
        id: 'i4', type: 'Lost', status: 'Returned', category: 'Bags',
        name: 'Navy Blue Wildcraft Backpack', location: 'Mechanical Block – Workshop Hall 2',
        date: '2026-11-09', desc: 'Navy blue backpack containing engineering drawing instruments and calculator. Returned successfully to owner!',
        contact: 'student@campus.edu', phone: '9876543210', photo: '', reportedBy: 'u2', isUrgent: false, createdAt: '2026-11-09',
      },
      {
        id: 'i5', type: 'Found', status: 'Open', category: 'Accessories',
        name: 'Casio Vintage Digital Watch (Silver)', location: 'Sports Ground – Spectator Bench',
        date: '2026-11-17', desc: 'Found vintage stainless steel digital watch lying on spectator bench near basketball court.',
        contact: 'admin@campus.edu', phone: '9876543200', photo: '', reportedBy: 'u1', isUrgent: false, createdAt: '2026-11-17',
      },
      {
        id: 'i6', type: 'Lost', status: 'Open', category: 'Books',
        name: 'Calculus & Structural Analysis Textbook', location: 'Civil Block – Room 102',
        date: '2026-11-16', desc: 'Hardcover textbook with handwritten sticky notes on Chapter 4. Has bookmarks inside.',
        contact: 'student@campus.edu', phone: '9876543210', photo: '', reportedBy: 'u2', isUrgent: false, createdAt: '2026-11-16',
      },
      {
        id: 'i7', type: 'Found', status: 'Open', category: 'Electronics',
        name: 'Scientific Calculator fx-991CW', location: 'New IT Block – Software Lab 3',
        date: '2026-11-15', desc: 'Black scientific calculator left on workstation table in Lab 3 after afternoon lab session.',
        contact: 'admin@campus.edu', phone: '9876543200', photo: '', reportedBy: 'u1', isUrgent: false, createdAt: '2026-11-15',
      },
      {
        id: 'i8', type: 'Found', status: 'Open', category: 'Bags',
        name: 'Stainless Steel Water Bottle & Umbrella', location: 'PU College Block – Ground Floor Lobby',
        date: '2026-11-17', desc: 'Grey Milton insulated bottle and black foldable umbrella found near staircase.',
        contact: 'admin@campus.edu', phone: '9876543200', photo: '', reportedBy: 'u1', isUrgent: false, createdAt: '2026-11-17',
      },
      {
        id: 'i9', type: 'Found', status: 'Open', category: 'Books',
        name: 'Principles of Marketing & Financial Management', location: 'MBA Block – Seminar Hall A',
        date: '2026-11-17', desc: 'Management textbook left on front row chair after guest lecture in MBA Block.',
        contact: 'admin@campus.edu', phone: '9876543200', photo: '', reportedBy: 'u1', isUrgent: false, createdAt: '2026-11-17',
      },
      {
        id: 'i10', type: 'Lost', status: 'Open', category: 'Accessories',
        name: 'Leather Cardholder with Metro Pass', location: 'Admin Block – Main Reception Desk',
        date: '2026-11-18', desc: 'Brown leather cardholder with bus pass and smart card dropped while visiting accounts section.',
        contact: 'student@campus.edu', phone: '9876543210', photo: '', reportedBy: 'u2', isUrgent: true, createdAt: '2026-11-18',
      }
    ];
    setLocalStore(KEYS.items, items);
  }

  if (!getLocalStore(KEYS.claims).length) {
    const claims = [
      {
        id: 'c1', itemId: 'i3', userId: 'u2', userName: 'Campus Student',
        proof: 'The ignition key has an engraved silver tag, and there is a small black rubber band wrapped around the ring.',
        phone: '9876543210', status: 'Pending', submittedAt: '2026-11-15',
      },
    ];
    setLocalStore(KEYS.claims, claims);
  }
}

// =============================================
//  CATEGORY ICONS
// =============================================
const CATEGORY_ICONS = {
  Electronics: '📱', Bags: '🎒', 'ID/Cards': '🪪', Keys: '🔑',
  Clothing: '👕', Books: '📚', Accessories: '⌚', Sports: '⚽', Other: '📦',
};
function categoryIcon(cat) { return CATEGORY_ICONS[cat] || '📦'; }

// =============================================
//  NAVIGATION & ROUTING
// =============================================
let previousPage = 'home';
let currentPage = 'home';
let selectedZone = '';
let filterUrgent = false;

function showPage(page) {
  const protectedPages = ['report', 'myclaims', 'admin'];
  if (protectedPages.includes(page) && !getCurrentUser()) {
    showToast('Please login to access this section.', 'warning');
    showPage('login');
    return;
  }
  if (page === 'admin' && getCurrentUser()?.role !== 'admin') {
    showToast('Admin access required.', 'error');
    return;
  }

  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const target = document.getElementById('page-' + page);
  if (!target) return;
  target.classList.add('active');

  document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
  const activeLink = document.querySelector(`[data-page="${page}"]`);
  if (activeLink) activeLink.classList.add('active');

  previousPage = currentPage;
  currentPage = page;

  document.getElementById('navLinks')?.classList.remove('open');
  clearAuthErrors();

  if (page === 'home') renderHome();
  if (page === 'browse') renderBrowse();
  if (page === 'admin') renderAdmin();
  if (page === 'myclaims') renderMyClaims();

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function goBack() { showPage(previousPage || 'browse'); }

document.getElementById('hamburger')?.addEventListener('click', () => {
  document.getElementById('navLinks')?.classList.toggle('open');
});

// =============================================
//  AUTH
// =============================================
async function login(e) {
  e.preventDefault();
  clearAuthErrors();
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;

  if (STATE.backendConnected) {
    try {
      const { user, token } = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setCurrentUser(user, token);
      await syncFromBackend();
      updateNavAuth(user);
      showToast(`Welcome back, ${user.name.split(' ')[0]}! 👋`, 'success');
      showPage('home');
      return;
    } catch (err) {
      showError('loginError', err.message);
      return;
    }
  }

  const users = getStore(KEYS.users);
  const user = users.find(u => u.email.toLowerCase() === email.toLowerCase() && u.password === password);
  if (!user) {
    showError('loginError', 'Invalid email or password.');
    return;
  }

  setCurrentUser(user);
  updateNavAuth(user);
  showToast(`Welcome back, ${user.name.split(' ')[0]}! 👋`, 'success');
  showPage('home');
}

async function register(e) {
  e.preventDefault();
  clearAuthErrors();
  const name = document.getElementById('regName').value.trim();
  const email = document.getElementById('regEmail').value.trim();
  const dept = document.getElementById('regDept').value;
  const password = document.getElementById('regPassword').value;

  if (STATE.backendConnected) {
    try {
      const { user, token } = await apiRequest('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, dept, password }),
      });
      setCurrentUser(user, token);
      await syncFromBackend();
      updateNavAuth(user);
      showToast(`Account registered in PostgreSQL for ${name}! 🎉`, 'success');
      showPage('home');
      return;
    } catch (err) {
      showError('regError', err.message);
      return;
    }
  }

  const users = getStore(KEYS.users);
  if (users.find(u => u.email.toLowerCase() === email.toLowerCase())) {
    showError('regError', 'An account with this email already exists.');
    return;
  }

  const newUser = {
    id: genId(), name, email, dept, password, role: 'user', createdAt: today(),
  };
  users.push(newUser);
  setStore(KEYS.users, users);
  setCurrentUser(newUser);
  updateNavAuth(newUser);
  showToast(`Account registered for ${name}! 🎉`, 'success');
  showPage('home');
}

async function logout() {
  setCurrentUser(null, null);
  if (STATE.backendConnected) await syncFromBackend();
  updateNavAuth(null);
  showToast('Logged out successfully.', 'info');
  showPage('home');
}

function updateNavAuth(user) {
  const authBtn = document.getElementById('authBtn');
  const logoutBtn = document.getElementById('logoutBtn');
  const adminNavItem = document.getElementById('adminNavItem');
  const userName = document.getElementById('userName');
  const userAvatar = document.getElementById('userAvatar');
  const contactField = document.getElementById('itemContact');

  if (user) {
    if (authBtn) authBtn.style.display = 'none';
    if (logoutBtn) logoutBtn.style.display = '';
    if (userName) userName.textContent = user.name.split(' ')[0];
    if (userAvatar) userAvatar.textContent = user.name[0].toUpperCase();
    if (adminNavItem) adminNavItem.style.display = user.role === 'admin' ? '' : 'none';
    if (contactField && !contactField.value) contactField.value = user.email;
  } else {
    if (authBtn) authBtn.style.display = '';
    if (logoutBtn) logoutBtn.style.display = 'none';
    if (adminNavItem) adminNavItem.style.display = 'none';
  }
}

function togglePwd(id) {
  const inp = document.getElementById(id);
  inp.type = inp.type === 'password' ? 'text' : 'password';
}

function clearAuthErrors() {
  ['loginError', 'regError'].forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.style.display = 'none'; el.textContent = ''; }
  });
}

function showError(id, msg) {
  const el = document.getElementById(id);
  if (el) { el.style.display = ''; el.textContent = msg; }
}

// =============================================
//  HOME PAGE RENDERING
// =============================================
function renderHome() {
  const items = getStore(KEYS.items);
  const claims = getStore(KEYS.claims);

  const statTotal = document.getElementById('statTotal');
  const statFound = document.getElementById('statFound');
  const statOpen = document.getElementById('statOpen');
  const statClaims = document.getElementById('statClaims');

  if (statTotal) statTotal.textContent = items.length;
  if (statFound) statFound.textContent = items.filter(i => i.status === 'Returned').length;
  if (statOpen) statOpen.textContent = items.filter(i => i.status === 'Open').length;
  if (statClaims) statClaims.textContent = claims.filter(c => c.status === 'Approved').length;

  const urgentCount = items.filter(i => i.isUrgent && i.status !== 'Returned').length;
  const strip = document.getElementById('urgentStrip');
  const stripText = document.getElementById('urgentAlertText');
  if (strip && stripText) {
    if (urgentCount > 0) {
      strip.style.display = '';
      stripText.textContent = `${urgentCount} urgent item(s) (Exam ID, Keys, Wallet) actively reported on campus!`;
    } else {
      strip.style.display = 'none';
    }
  }

  const recent = [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6);
  const container = document.getElementById('recentItems');
  if (container) container.innerHTML = recent.map(itemCard).join('');
}

function filterUrgentOnly() {
  filterUrgent = true;
  showPage('browse');
  const urgentChip = document.querySelector('.chip-urgent');
  if (urgentChip) urgentChip.classList.add('active');
  filterItems();
}

// =============================================
//  BROWSE & FILTERS
// =============================================
function renderBrowse() {
  filterItems();
}

function setZoneFilter(zone, btn) {
  selectedZone = zone;
  document.querySelectorAll('.zone-chips-bar .chip').forEach(c => {
    if (!c.classList.contains('chip-urgent')) c.classList.remove('active');
  });
  if (btn) btn.classList.add('active');
  filterItems();
}

function setUrgentFilter(btn) {
  filterUrgent = !filterUrgent;
  if (btn) btn.classList.toggle('active', filterUrgent);
  filterItems();
}

function filterItems() {
  const q = document.getElementById('searchInput')?.value?.toLowerCase() || '';
  const cat = document.getElementById('filterCategory')?.value || '';
  const type = document.getElementById('filterType')?.value || '';
  const status = document.getElementById('filterStatus')?.value || '';

  const items = getStore(KEYS.items);
  let filtered = items.filter(item => {
    const matchQ = !q || item.name.toLowerCase().includes(q) ||
                          item.desc.toLowerCase().includes(q) ||
                          item.location.toLowerCase().includes(q);
    const matchCat = !cat || item.category === cat;
    const matchType = !type || item.type === type;
    const matchStatus = !status || item.status === status;
    const matchZone = !selectedZone || item.location.toLowerCase().includes(selectedZone.toLowerCase());
    const matchUrgent = !filterUrgent || item.isUrgent;
    return matchQ && matchCat && matchType && matchStatus && matchZone && matchUrgent;
  });

  filtered.sort((a, b) => {
    if (a.isUrgent && !b.isUrgent) return -1;
    if (!a.isUrgent && b.isUrgent) return 1;
    return b.createdAt.localeCompare(a.createdAt);
  });

  const grid = document.getElementById('browseItems');
  const empty = document.getElementById('browseEmpty');
  const info = document.getElementById('resultsInfo');

  if (!grid) return;

  if (filtered.length === 0) {
    grid.innerHTML = '';
    if (empty) empty.style.display = '';
    if (info) info.textContent = 'No matching campus reports found.';
  } else {
    if (empty) empty.style.display = 'none';
    if (info) info.textContent = `Showing ${filtered.length} verified item${filtered.length !== 1 ? 's' : ''}`;
    grid.innerHTML = filtered.map(itemCard).join('');
  }
}

function clearFilters() {
  const searchInput = document.getElementById('searchInput');
  const filterCat = document.getElementById('filterCategory');
  const filterType = document.getElementById('filterType');
  const filterStatus = document.getElementById('filterStatus');

  if (searchInput) searchInput.value = '';
  if (filterCat) filterCat.value = '';
  if (filterType) filterType.value = '';
  if (filterStatus) filterStatus.value = '';
  selectedZone = '';
  filterUrgent = false;

  document.querySelectorAll('.zone-chips-bar .chip').forEach(c => c.classList.remove('active'));
  document.querySelector('.zone-chips-bar .chip')?.classList.add('active');

  filterItems();
}

// =============================================
//  ITEM CARD COMPONENT
// =============================================
function itemCard(item) {
  const statusClass = { Open: 'badge-open', 'Claim Pending': 'badge-claim', Returned: 'badge-returned' }[item.status] || 'badge-open';
  const photoHtml = item.photo
    ? `<div class="card-image"><img src="${item.photo}" alt="${escHtml(item.name)}" /></div>`
    : `<div class="card-image">${categoryIcon(item.category)}</div>`;

  const urgentFlag = item.isUrgent ? `<div class="card-urgent-flag">🚨 Urgent</div>` : '';

  return `
  <div class="item-card ${item.isUrgent ? 'is-urgent' : ''}" onclick="showDetail('${item.id}')">
    ${urgentFlag}
    ${photoHtml}
    <div class="card-body">
      <div class="card-badges">
        <span class="badge ${item.type === 'Lost' ? 'badge-lost' : 'badge-found'}">${item.type}</span>
        <span class="badge ${statusClass}">${item.status}</span>
        <span class="badge badge-category">${item.category}</span>
      </div>
      <div class="card-title">${escHtml(item.name)}</div>
      <div class="card-meta">
        <span>📍 ${escHtml(item.location)}</span>
        <span>📅 ${formatDate(item.date)}</span>
      </div>
      <div class="card-desc">${escHtml(item.desc)}</div>
    </div>
  </div>`;
}

// =============================================
//  ITEM DETAIL & SMART MATCH
// =============================================
function showDetail(id) {
  const items = getStore(KEYS.items);
  const item = items.find(i => i.id === id);
  if (!item) return;

  const user = getCurrentUser();
  const claims = getStore(KEYS.claims);
  const userHasClaim = user && claims.find(c => c.itemId === id && c.userId === user.id);
  const isOwner = user && item.reportedBy === user.id;
  const isAdmin = user?.role === 'admin';

  const statusClass = { Open: 'badge-open', 'Claim Pending': 'badge-claim', Returned: 'badge-returned' }[item.status] || '';

  const photoHtml = item.photo
    ? `<div class="detail-image"><img src="${item.photo}" alt="${escHtml(item.name)}" /></div>`
    : `<div class="detail-image" style="font-size:7rem; height:240px;">${categoryIcon(item.category)}</div>`;

  const shareText = encodeURIComponent(`*🚨 Campus Lost & Found Alert*\nItem: ${item.name}\nType: ${item.type}\nLocation: ${item.location}\nDate: ${item.date}\nCheck Campus Lost & Found Community Portal`);
  const shareButtonsEl = document.getElementById('detailShareButtons');
  if (shareButtonsEl) {
    shareButtonsEl.innerHTML = `
      <a href="https://api.whatsapp.com/send?text=${shareText}" target="_blank" class="btn btn-sm btn-whatsapp">
        <span>📲</span> Share on WhatsApp
      </a>
      <button class="btn btn-sm btn-outline" onclick="copyItemLink('${item.id}')">
        <span>🔗</span> Copy Link
      </button>
    `;
  }

  let actionBtns = '';
  if (item.type === 'Found' && item.status !== 'Returned' && user && !isOwner && !userHasClaim) {
    const claimBtnText = item.status === 'Claim Pending' ? '🛡️ Submit Competing Claim' : '🛡️ Submit Ownership Claim';
    actionBtns += `<button class="btn btn-primary btn-lg" onclick="openClaimModal('${item.id}')">${claimBtnText}</button>`;
  }
  if (userHasClaim) {
    const statusNote = userHasClaim.status === 'Rejected'
      ? '<div style="background:#fee2e2; border:1.5px solid #fca5a5; color:#991b1b; padding:.65rem 1rem; border-radius:8px; font-size:.85rem; font-weight:600; margin-top:.5rem;">❌ Claim Rejected: The finder or administrator verified that the private proof does not match this item.</div>'
      : (userHasClaim.status === 'Approved'
        ? '<div style="background:#dcfce7; border:1.5px solid #86efac; color:#166534; padding:.65rem 1rem; border-radius:8px; font-size:.85rem; font-weight:600; margin-top:.5rem;">🎉 Claim Verified! Your ownership proof was approved. Click the button below to view your official Handover Slip.</div>'
        : '');
    actionBtns += `
      <div style="display:flex; flex-direction:column; gap:.4rem;">
        <span class="badge status-${userHasClaim.status.toLowerCase()}" style="padding:.6rem 1.2rem; font-size:.9rem; align-self:flex-start;">Your Claim Status: ${userHasClaim.status}</span>
        ${statusNote}
      </div>
    `;
  }
  if (item.status === 'Returned' || userHasClaim?.status === 'Approved') {
    actionBtns += `<button class="btn btn-secondary" onclick="openReceiptModal('${item.id}')">🖨️ View Handover Receipt</button>`;
  }
  if (isOwner && item.status !== 'Returned') {
    actionBtns += `<button class="btn btn-outline btn-sm" onclick="ownerMarkReturned('${item.id}')">✅ Mark as Returned &amp; Close</button>`;
    actionBtns += `<button class="btn btn-danger btn-sm" onclick="deleteItem('${item.id}')">🗑 Delete Report</button>`;
  }
  if (isAdmin) {
    actionBtns += `
      <div style="display:flex; align-items:center; gap:.5rem;">
        <span style="font-size:.85rem; font-weight:700;">Admin Status:</span>
        <select onchange="adminChangeStatus('${item.id}', this.value)" class="filter-select" style="font-size:.85rem; padding:.35rem .75rem;">
          <option ${item.status==='Open'?'selected':''}>Open</option>
          <option ${item.status==='Claim Pending'?'selected':''}>Claim Pending</option>
          <option ${item.status==='Returned'?'selected':''}>Returned</option>
        </select>
      </div>
    `;
  }

  let ownerClaimsHtml = '';
  if (isOwner || isAdmin) {
    const itemClaims = claims.filter(c => c.itemId === id);
    if (itemClaims.length > 0) {
      ownerClaimsHtml = `
      <div class="incoming-claims-section" style="margin-top:2rem; padding:1.5rem; background:var(--surface2); border:1.5px solid var(--border); border-radius:var(--radius);">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem;">
          <h3 style="font-size:1.1rem; color:var(--text); margin:0;">📬 Claims Received on this Item (${itemClaims.length})</h3>
          <span style="font-size:.8rem; color:var(--text-muted);">Review private proof before handover</span>
        </div>
        <div style="display:flex; flex-direction:column; gap:1rem;">
          ${itemClaims.map(c => `
            <div style="background:var(--surface); border:1px solid var(--border); border-radius:8px; padding:1.25rem;">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:.5rem;">
                <div>
                  <strong>Claimant: ${escHtml(c.userName)}</strong>
                  ${c.phone ? `<div style="font-size:.85rem; color:var(--text-muted); margin-top:2px;">📞 Phone: <a href="tel:${escHtml(c.phone)}">${escHtml(c.phone)}</a> &nbsp;|&nbsp; <a href="https://api.whatsapp.com/send?phone=${formatWhatsAppPhone(c.phone)}&text=Hi,%20regarding%20your%20claim%20on%20${encodeURIComponent(item.name)}" target="_blank" style="color:#25D366; font-weight:700;">💬 WhatsApp</a></div>` : ''}
                </div>
                <span class="status-badge status-${c.status.toLowerCase()}">${c.status}</span>
              </div>
              <div style="background:var(--bg); border:1px dashed var(--border); border-radius:6px; padding:.75rem 1rem; margin:.75rem 0;">
                <div style="font-size:.75rem; font-weight:800; color:var(--text-muted); text-transform:uppercase; margin-bottom:.25rem;">🔒 Private Proof Submitted:</div>
                <div style="font-size:.9rem; color:var(--text);">${escHtml(c.proof)}</div>
              </div>
              ${c.status === 'Pending' ? `
              <div style="display:flex; gap:.6rem; margin-top:.75rem;">
                <button class="btn btn-sm btn-success" onclick="ownerApproveClaim('${c.id}')">✓ Verify &amp; Accept Claim (Close Item)</button>
                <button class="btn btn-sm btn-danger" onclick="ownerRejectClaim('${c.id}')">✗ Reject Claim</button>
              </div>
              ` : `
              <div style="font-size:.82rem; color:var(--text-muted); margin-top:.5rem;">
                Outcome: <strong>${c.status}</strong> on ${formatDate(c.submittedAt)}
              </div>
              `}
            </div>
          `).join('')}
        </div>
      </div>`;
    }
  }

  document.getElementById('detailCard').innerHTML = `
    ${photoHtml}
    <div class="detail-body">
      <div class="detail-header">
        <div>
          <div class="card-badges" style="margin-bottom:.75rem;">
            <span class="badge ${item.type === 'Lost' ? 'badge-lost' : 'badge-found'}">${item.type}</span>
            <span class="badge ${statusClass}">${item.status}</span>
            <span class="badge badge-category">${item.category}</span>
            ${item.isUrgent ? '<span class="badge badge-lost">🚨 URGENT</span>' : ''}
          </div>
          <div class="detail-title">${escHtml(item.name)}</div>
        </div>
      </div>

      <div class="detail-meta">
        <div class="detail-meta-item">
          <span class="label">📍 Campus Location</span>
          <span class="value">${escHtml(item.location)}</span>
        </div>
        <div class="detail-meta-item">
          <span class="label">📅 Date Reported</span>
          <span class="value">${formatDate(item.date)}</span>
        </div>
        <div class="detail-meta-item">
          <span class="label">📂 Category</span>
          <span class="value">${item.category}</span>
        </div>
        <div class="detail-meta-item">
          <span class="label">📧 Primary Contact</span>
          ${item.contactVisible !== false && item.contact
            ? `<span class="value"><a href="mailto:${escHtml(item.contact)}">${escHtml(item.contact)}</a></span>`
            : `<span class="value contact-hidden">Hidden until a claim is approved</span>`}
        </div>
        ${item.contactVisible !== false && item.phone ? `
        <div class="detail-meta-item">
          <span class="label">📞 Phone / WhatsApp</span>
          <span class="value"><a href="tel:${escHtml(item.phone)}">${escHtml(item.phone)}</a></span>
        </div>` : ''}
      </div>

      <div class="detail-desc">
        <h4>Item Visual Description</h4>
        <p>${escHtml(item.desc)}</p>
      </div>

      <div class="detail-actions">${actionBtns}</div>
      <div id="relatedItems"></div>
      ${ownerClaimsHtml}
    </div>
  `;

  checkSmartMatch(item);
  loadRelated(item.id);
  showPage('detail');
}

async function checkDuplicates() {
  const out = document.getElementById('dupCheckResults');
  if (!out) return;

  const title = document.getElementById('itemName')?.value.trim() || '';
  if (title.length < 3) {
    out.innerHTML = '<p class="dup-hint">Type the item name first.</p>';
    return;
  }

  out.innerHTML = '<p class="dup-hint">Checking…</p>';

  try {
    const { matches } = await apiRequest('/api/matches', {
      method: 'POST',
      body: JSON.stringify({
        type: reportType,
        category: document.getElementById('itemCategory').value,
        block: blockToApi(document.getElementById('itemLocationSelect')?.value || ''),
        title,
        occurredOn: document.getElementById('itemDate').value || today(),
      }),
    });

    if (!matches || matches.length === 0) {
      out.innerHTML = '<p class="dup-hint">No similar reports found. Go ahead.</p>';
      return;
    }

    out.innerHTML = `
      <p class="dup-hint">Already reported — check these before posting a duplicate:</p>
      <div class="dup-list">
        ${matches.slice(0, 3).map(m => `
          <div class="related-item" onclick="showDetail('${m.id}')">
            <div>
              <strong>${escHtml(m.title)}</strong>
              <div class="related-meta">${m.type} · ${escHtml(blockFromApi(m.block))} · ${formatDate(m.occurredOn)}</div>
            </div>
            <span class="related-score">${m.confidence}% match</span>
          </div>`).join('')}
      </div>`;
  } catch (err) {
    out.innerHTML = `<p class="dup-hint">Could not check right now.</p>`;
  }
}

async function loadRelated(itemId) {
  const el = document.getElementById('relatedItems');
  if (!el) return;
  el.innerHTML = '';
  try {
    const { matches } = await apiRequest(`/api/items/${itemId}/matches`);
    if (!matches || matches.length === 0) return;
    el.innerHTML = `
      <div class="related-section">
        <h4>🔗 Possibly related</h4>
        <p class="related-hint">Scored on title, category, block and date. A hint, not a guarantee.</p>
        <div class="related-list">
          ${matches.slice(0, 3).map(m => `
            <div class="related-item" onclick="showDetail('${m.id}')">
              <div>
                <strong>${escHtml(m.title)}</strong>
                <div class="related-meta">${m.type} · ${escHtml(blockFromApi(m.block))} · ${formatDate(m.occurredOn)}</div>
              </div>
              <span class="related-score">${m.confidence}% match</span>
            </div>`).join('')}
        </div>
      </div>`;
  } catch {
    /* related items are a bonus; never break the page for them */
  }
}

function checkSmartMatch(currentItem) {
  const container = document.getElementById('smartMatchContainer');
  if (!container) return;

  const items = getStore(KEYS.items);
  const oppositeType = currentItem.type === 'Lost' ? 'Found' : 'Lost';

  const matches = items.filter(other => {
    if (other.id === currentItem.id) return false;
    if (other.type !== oppositeType) return false;
    if (other.status === 'Returned') return false;

    const sameCategory = other.category === currentItem.category;
    const wordsCurrent = currentItem.name.toLowerCase().split(/\s+/).filter(w => w.length > 3);
    const hasWordMatch = wordsCurrent.some(w => other.name.toLowerCase().includes(w) || other.desc.toLowerCase().includes(w));

    return sameCategory || hasWordMatch;
  });

  if (matches.length > 0) {
    container.style.display = '';
    container.innerHTML = `
      <div class="smart-match-header">
        <span style="font-size:1.8rem;">🤖</span>
        <div>
          <h3>Smart Match Engine Found Potential ${oppositeType} Items!</h3>
          <p style="font-size:.85rem; color:var(--text-muted);">We detected ${matches.length} active report(s) on campus with similar traits</p>
        </div>
      </div>
      <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(260px, 1fr)); gap:1rem; margin-top:1rem;">
        ${matches.map(m => `
          <div style="background:var(--surface); border:1px solid var(--border); border-radius:8px; padding:1rem; display:flex; flex-direction:column; gap:.4rem;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span class="badge ${m.type === 'Lost' ? 'badge-lost' : 'badge-found'}">${m.type}</span>
              <small style="color:var(--text-muted);">${formatDate(m.date)}</small>
            </div>
            <strong>${escHtml(m.name)}</strong>
            <small style="color:var(--text-muted);">📍 ${escHtml(m.location)}</small>
            <button class="btn btn-outline btn-sm" onclick="showDetail('${m.id}')" style="margin-top:.4rem;">Compare Item →</button>
          </div>
        `).join('')}
      </div>
    `;
  } else {
    container.style.display = 'none';
  }
}

function copyItemLink(id) {
  const url = `${window.location.origin}${window.location.pathname}#item-${id}`;
  navigator.clipboard.writeText(url).then(() => {
    showToast('Link copied to clipboard! 📋', 'success');
  }).catch(() => {
    showToast('Failed to copy link.', 'error');
  });
}

// =============================================
//  REPORT FORM
// =============================================
let reportType = 'Lost';
let photoBase64 = '';

function setReportType(type) {
  reportType = type;
  document.getElementById('toggleLost')?.classList.toggle('active', type === 'Lost');
  document.getElementById('toggleFound')?.classList.toggle('active', type === 'Found');
}

function handleLocationSelect(sel) {
  const customLoc = document.getElementById('itemLocation');
  if (sel.value && sel.value !== 'Other Location') {
    customLoc.value = sel.value + ' – ';
    customLoc.focus();
  }
}

function previewPhoto(e) {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) { showToast('Photo must be under 5MB.', 'error'); return; }

  const reader = new FileReader();
  reader.onload = ev => {
    const img = new Image();
    img.onload = () => {
      // Re-encode through a canvas: shrinks the file and strips EXIF/GPS.
      const MAX_EDGE = 1600;
      const scale = Math.min(1, MAX_EDGE / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      photoBase64 = canvas.toDataURL('image/webp', 0.8);

      const preview = document.getElementById('photoPreview');
      const container = document.getElementById('photoPreviewContainer');
      if (preview && container) {
        preview.src = photoBase64;
        container.style.display = 'inline-block';
      }
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

function removePhoto() {
  photoBase64 = '';
  const preview = document.getElementById('photoPreview');
  const container = document.getElementById('photoPreviewContainer');
  const input = document.getElementById('itemPhoto');
  if (preview) preview.src = '';
  if (container) container.style.display = 'none';
  if (input) input.value = '';
}

async function submitReport(e) {
  e.preventDefault();
  const user = getCurrentUser();
  if (!user) { showPage('login'); return; }

  const name = document.getElementById('itemName').value.trim();
  const category = document.getElementById('itemCategory').value;
  const date = document.getElementById('itemDate').value;
  const location = document.getElementById('itemLocation').value.trim();
  const desc = document.getElementById('itemDesc').value.trim();
  const contact = document.getElementById('itemContact').value.trim();
  const phone = document.getElementById('itemPhone').value.trim();
  const isUrgent = document.getElementById('itemIsUrgent')?.checked || false;

  if (STATE.backendConnected) {
    try {
      let photoUrls = [];
      if (photoBase64) {
        try {
          const uploaded = await apiRequest('/api/uploads', {
            method: 'POST',
            body: JSON.stringify({ dataUrl: photoBase64 }),
          });
          if (uploaded && uploaded.url) photoUrls = [uploaded.url];
        } catch (uploadErr) {
          showToast('Photo could not be uploaded — saving without it.', 'warning');
        }
      }

      await apiRequest('/api/items', {
        method: 'POST',
        body: JSON.stringify({
          type: reportType,
          category,
          title: name,
          description: desc,
          block: blockToApi(document.getElementById('itemLocationSelect')?.value || ''),
          location,
          occurredOn: date,
          contactEmail: contact,
          contactPhone: phone,
          isUrgent,
          photoUrls,
        }),
      });
      await syncFromBackend();
      resetReportForm(user);
      showToast('Item saved to PostgreSQL database! 🎉', 'success');
      showPage('browse');
      return;
    } catch (err) {
      showToast(err.message, 'error');
      return;
    }
  }

  const newItem = {
    id: genId(), type: reportType, status: 'Open',
    name, category, date, location, desc, contact, phone,
    isUrgent, photo: photoBase64 || '', reportedBy: user.id, createdAt: today(),
  };

  const items = getStore(KEYS.items);
  items.unshift(newItem);
  setStore(KEYS.items, items);

  resetReportForm(user);

  showToast('Item successfully logged in campus records! 🎉', 'success');
  showPage('browse');
}

function resetReportForm(user) {
  document.getElementById('reportForm')?.reset();
  removePhoto();
  setReportType('Lost');
  const dateInp = document.getElementById('itemDate');
  if (dateInp) dateInp.value = today();
  const contactField = document.getElementById('itemContact');
  if (contactField && user?.email) contactField.value = user.email;
}

// =============================================
//  CLAIM SUBMISSION
// =============================================
function openClaimModal(itemId) {
  const user = getCurrentUser();
  if (!user) { showPage('login'); return; }

  const items = getStore(KEYS.items);
  const item = items.find(i => i.id === itemId);
  if (!item) return;

  document.getElementById('claimItemId').value = itemId;
  document.getElementById('claimItemTitleDisplay').textContent = item.name;
  document.getElementById('claimProof').value = '';
  document.getElementById('claimPhone').value = user.phone || '';

  document.getElementById('claimModal').classList.add('open');
}

function closeModal(id) {
  document.getElementById(id)?.classList.remove('open');
}

async function submitClaim(e) {
  e.preventDefault();
  const user = getCurrentUser();
  if (!user) { showPage('login'); return; }

  const itemId = document.getElementById('claimItemId').value;
  const proof = document.getElementById('claimProof').value.trim();
  const phone = document.getElementById('claimPhone').value.trim();

  if (STATE.backendConnected) {
    try {
      await apiRequest('/api/claims', {
        method: 'POST',
        body: JSON.stringify({ itemId, proof, contactPhone: phone }),
      });
      await syncFromBackend();
      closeModal('claimModal');
      showToast('Claim saved to PostgreSQL for verification! 🛡️', 'success');
      showDetail(itemId);
      return;
    } catch (err) {
      showToast(err.message, 'error');
      return;
    }
  }

  const claims = getStore(KEYS.claims);
  if (claims.find(c => c.itemId === itemId && c.userId === user.id)) {
    showToast('You already submitted a claim for this item.', 'warning');
    closeModal('claimModal');
    return;
  }

  const newClaim = {
    id: genId(), itemId, userId: user.id, userName: user.name,
    proof, phone, status: 'Pending', submittedAt: today(),
  };
  claims.push(newClaim);
  setStore(KEYS.claims, claims);

  const items = getStore(KEYS.items);
  const idx = items.findIndex(i => i.id === itemId);
  if (idx !== -1) {
    items[idx].status = 'Claim Pending';
    setStore(KEYS.items, items);
  }

  closeModal('claimModal');
  showToast('Claim submitted for verification! 🛡️', 'success');
  showDetail(itemId);
}

// =============================================
//  PRINTABLE HANDOVER SLIP (RECEIPT)
// =============================================
function openReceiptModal(itemId) {
  const items = getStore(KEYS.items);
  const claims = getStore(KEYS.claims);
  const item = items.find(i => i.id === itemId);
  if (!item) return;

  const claim = claims.find(c => c.itemId === itemId && c.status === 'Approved') ||
                claims.find(c => c.itemId === itemId);

  const claimantName = claim ? claim.userName : (getCurrentUser()?.name || 'Verified Claimant');
  const receiptNo = 'CAMPUS-LF-' + item.id.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-6);

  document.getElementById('receiptPrintArea').innerHTML = `
    <div class="receipt-paper">
      <div class="receipt-header">
        <div style="font-size:2rem; margin-right:10px;">📋</div>
        <div>
          <div class="receipt-title">CAMPUS LOST &amp; FOUND RECOVERY SYSTEM</div>
          <div class="receipt-college">Official Lost &amp; Found Property Handover Slip</div>
        </div>
      </div>

      <div style="display:flex; justify-content:space-between; font-size:.85rem; margin-bottom:.75rem;">
        <div><strong>Receipt No:</strong> ${receiptNo}</div>
        <div><strong>Date:</strong> ${formatDate(today())}</div>
      </div>

      <table class="receipt-table">
        <tr><td style="width:35%;"><strong>Item Description:</strong></td><td>${escHtml(item.name)}</td></tr>
        <tr><td><strong>Category / Block:</strong></td><td>${item.category} (${escHtml(item.location)})</td></tr>
        <tr><td><strong>Original Date Reported:</strong></td><td>${formatDate(item.date)}</td></tr>
        <tr><td><strong>Claimant Name:</strong></td><td>${escHtml(claimantName)}</td></tr>
        <tr><td><strong>Handover Status:</strong></td><td><span style="color:#059669; font-weight:800;">VERIFIED &amp; RETURNED</span></td></tr>
      </table>

      <div style="font-size:.8rem; color:#64748b; margin-top:.5rem;">
        * This document certifies that the aforementioned belonging was surrendered and successfully reclaimed through the Campus Lost &amp; Found Portal after verification of identity and private ownership details.
      </div>

      <div id="receiptVerify"></div>

      <div class="receipt-signatures">
        <div class="sig-box">Signature of Claimant</div>
        <div class="sig-box">Campus Desk Officer Stamp</div>
      </div>
    </div>
  `;

  document.getElementById('receiptModal').classList.add('open');
  loadHandoverVerification(itemId);
}

async function loadHandoverVerification(itemId) {
  const slot = document.getElementById('receiptVerify');
  if (!slot) return;
  slot.innerHTML = '';
  try {
    const data = await apiRequest(`/api/handover/${itemId}`);
    if (!data || !data.handoverCode || data.handoverCode === '—') return;
    const code = data.handoverCode;
    slot.innerHTML = `
      <div class="receipt-verify">
        <img src="/api/verify/${code}/qr" alt="Verification code ${code}" width="110" height="110" />
        <div>
          <div class="receipt-verify-label">Verification code</div>
          <div class="receipt-verify-code">${escHtml(code)}</div>
          <div class="receipt-verify-hint">
            Scan or visit <strong>/?verify=${escHtml(code)}</strong> to confirm this slip is genuine.
          </div>
        </div>
      </div>`;
  } catch {
    /* slip still prints without a code if the viewer is not entitled to it */
  }
}

function printReceipt() {
  window.print();
}

// =============================================
//  MY CLAIMS & MY REPORTS
// =============================================
function renderMyClaims() {
  const user = getCurrentUser();
  if (!user) { showPage('login'); return; }

  const allClaims = getStore(KEYS.claims);
  const myClaims = allClaims.filter(c => c.userId === user.id);
  const items = getStore(KEYS.items);
  const el = document.getElementById('myClaimsContent');

  if (!myClaims.length) {
    el.innerHTML = `<div class="empty-state">
      <div class="empty-icon">📭</div>
      <h3>No submitted claims</h3>
      <p>Browse campus listings and submit a claim if you spot your lost item.</p>
      <button class="btn btn-primary" onclick="showPage('browse')">Browse Campus Items</button>
    </div>`;
  } else {
    el.innerHTML = myClaims.map(c => {
      const item = items.find(i => i.id === c.itemId);
      const statusCls = { Pending: 'status-pending', Approved: 'status-approved', Rejected: 'status-rejected' }[c.status] || '';
      const feedbackMessage = c.status === 'Rejected'
        ? '<div style="background:#fee2e2; border:1px solid #fca5a5; color:#991b1b; padding:.5rem .75rem; border-radius:6px; font-size:.82rem; font-weight:600; margin-top:.5rem;">❌ Claim Rejected: Provided proof did not match the physical item.</div>'
        : (c.status === 'Approved'
          ? '<div style="background:#dcfce7; border:1px solid #86efac; color:#166534; padding:.5rem .75rem; border-radius:6px; font-size:.82rem; font-weight:600; margin-top:.5rem;">✅ Verified: Your ownership was confirmed! Handover ready.</div>'
          : '<div style="font-size:.8rem; color:var(--text-muted); margin-top:.3rem;">⏳ Under review by finder / desk officer.</div>');
      return `
      <div class="claim-card">
        <div class="claim-card-header">
          <div>
            <h4>${item ? escHtml(item.name) : 'Item Record'}</h4>
            <p style="font-size:.82rem; color:var(--text-muted);">Category: ${item?.category || '—'} · Location: ${item?.location || '—'}</p>
          </div>
          <span class="status-badge ${statusCls}">${c.status}</span>
        </div>
        <p><strong>Submitted Proof:</strong> ${escHtml(c.proof)}</p>
        <p style="font-size:.8rem; color:var(--text-muted); margin-top:.4rem;">Filed on ${formatDate(c.submittedAt)}</p>
        ${feedbackMessage}
        <div style="margin-top:1rem; display:flex; gap:.75rem;">
          ${item ? `<button class="btn btn-outline btn-sm" onclick="showDetail('${item.id}')">View Item Details</button>` : ''}
          ${c.status === 'Approved' && item ? `<button class="btn btn-secondary btn-sm" onclick="openReceiptModal('${item.id}')">🖨️ Handover Slip</button>` : ''}
        </div>
      </div>`;
    }).join('');
  }

  const myReports = items.filter(i => i.reportedBy === user.id);
  const repEl = document.getElementById('myReportsContent');
  if (repEl) {
    if (!myReports.length) {
      repEl.innerHTML = `<div class="empty-state"><div class="empty-icon">📦</div><h3>No items reported by you yet</h3></div>`;
    } else {
      repEl.innerHTML = `
        <div class="items-grid">
          ${myReports.map(item => {
            const pendingClaimsCount = allClaims.filter(c => c.itemId === item.id && c.status === 'Pending').length;
            const badgeHtml = pendingClaimsCount > 0
              ? `<div style="background:#fef3c7; border:1px solid #f59e0b; color:#92400e; padding:.4rem .8rem; border-radius:6px; font-size:.82rem; font-weight:700; margin-top:.5rem;">🔔 ${pendingClaimsCount} Pending Claim to Review! Click to check proof.</div>`
              : '';
            return `
              <div style="display:flex; flex-direction:column;">
                ${itemCard(item)}
                ${badgeHtml}
              </div>
            `;
          }).join('')}
        </div>
      `;
    }
  }
}

function switchMyTab(tabId, btn) {
  document.querySelectorAll('.myclaims-tab-pane').forEach(p => p.style.display = 'none');
  const target = document.getElementById(tabId);
  if (target) target.style.display = '';
  document.querySelectorAll('.myclaims-tabs .tab-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
}

// =============================================
//  ADMIN DASHBOARD
// =============================================
function renderAdmin() {
  renderAdminItems();
  renderAdminClaims();
  renderAdminUsers();
  renderAdminStats();
}

function switchTab(id, btn) {
  document.querySelectorAll('.admin-tab-content').forEach(el => el.style.display = 'none');
  const target = document.getElementById(id);
  if (target) target.style.display = '';
  document.querySelectorAll('.admin-tabs .tab-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
}

function renderAdminItems() {
  const items = getStore(KEYS.items);
  const el = document.getElementById('adminItems');
  if (!el) return;
  el.innerHTML = `
  <div style="overflow-x:auto;">
  <table class="admin-table">
    <thead><tr>
      <th>Item</th><th>Type</th><th>Category</th><th>Campus Location / Block</th><th>Date</th><th>Status</th><th>Actions</th>
    </tr></thead>
    <tbody>${items.map(item => `<tr>
      <td><strong>${escHtml(item.name)}</strong>${item.isUrgent ? ' <span class="badge badge-lost">🚨 Urgent</span>' : ''}</td>
      <td><span class="badge ${item.type === 'Lost' ? 'badge-lost' : 'badge-found'}">${item.type}</span></td>
      <td>${item.category}</td>
      <td>${escHtml(item.location)}</td>
      <td>${formatDate(item.date)}</td>
      <td>
        <select onchange="adminChangeStatus('${item.id}', this.value)" class="filter-select" style="font-size:.78rem; padding:.25rem .5rem;">
          <option ${item.status==='Open'?'selected':''}>Open</option>
          <option ${item.status==='Claim Pending'?'selected':''}>Claim Pending</option>
          <option ${item.status==='Returned'?'selected':''}>Returned</option>
        </select>
      </td>
      <td>
        <button class="btn btn-sm btn-outline" onclick="showDetail('${item.id}')">View</button>
        <button class="btn btn-sm btn-danger" onclick="adminDeleteItem('${item.id}')">Delete</button>
      </td>
    </tr>`).join('')}
    </tbody>
  </table></div>`;
}

function renderAdminClaims() {
  const claims = getStore(KEYS.claims);
  const items = getStore(KEYS.items);
  const el = document.getElementById('adminClaims');
  if (!el) return;
  if (!claims.length) {
    el.innerHTML = '<div class="empty-state"><div class="empty-icon">📝</div><h3>No claim requests in queue</h3></div>';
    return;
  }
  el.innerHTML = `
  <div style="overflow-x:auto;">
  <table class="admin-table">
    <thead><tr>
      <th>Claimant</th><th>Target Item</th><th>Confidential Proof</th><th>Phone</th><th>Status</th><th>Verification Action</th>
    </tr></thead>
    <tbody>${claims.map(c => {
      const item = items.find(i => i.id === c.itemId);
      const statusCls = { Pending: 'status-pending', Approved: 'status-approved', Rejected: 'status-rejected' }[c.status] || '';
      return `<tr>
        <td><strong>${escHtml(c.userName)}</strong></td>
        <td>${item ? escHtml(item.name) : '—'}</td>
        <td style="max-width:240px; font-size:.82rem;">${escHtml(c.proof)}</td>
        <td><a href="tel:${c.phone}">${c.phone || '—'}</a></td>
        <td><span class="status-badge ${statusCls}">${c.status}</span></td>
        <td style="display:flex; gap:.4rem; flex-wrap:wrap;">
          ${c.status === 'Pending' ? `
            <button class="btn btn-sm btn-success" onclick="adminApproveClaim('${c.id}')">✓ Approve &amp; Release</button>
            <button class="btn btn-sm btn-danger" onclick="adminRejectClaim('${c.id}')">✗ Reject</button>
          ` : `
            <button class="btn btn-sm btn-outline" onclick="openReceiptModal('${c.itemId}')">🖨️ Receipt</button>
          `}
        </td>
      </tr>`;
    }).join('')}
    </tbody>
  </table></div>`;
}

function renderAdminUsers() {
  const users = getStore(KEYS.users);
  const el = document.getElementById('adminUsers');
  if (!el) return;
  el.innerHTML = `
  <div style="overflow-x:auto;">
  <table class="admin-table">
    <thead><tr><th>Name</th><th>Email</th><th>Department / Block</th><th>Role</th><th>Joined Date</th></tr></thead>
    <tbody>${users.map(u => `<tr>
      <td><strong>${escHtml(u.name)}</strong></td>
      <td>${escHtml(u.email)}</td>
      <td>${u.dept || 'Campus Member'}</td>
      <td><span class="badge ${u.role === 'admin' ? 'badge-found' : 'badge-category'}">${u.role}</span></td>
      <td>${formatDate(u.createdAt)}</td>
    </tr>`).join('')}
    </tbody>
  </table></div>`;
}

function renderAdminStats() {
  const items = getStore(KEYS.items);
  const claims = getStore(KEYS.claims);
  const users = getStore(KEYS.users);
  const el = document.getElementById('adminStats');
  if (!el) return;

  const catCounts = {};
  items.forEach(i => { catCounts[i.category] = (catCounts[i.category] || 0) + 1; });

  el.innerHTML = `
  <div class="stats-grid">
    <div class="stats-card"><div class="big">${items.length}</div><div class="label">Total Campus Items</div></div>
    <div class="stats-card"><div class="big">${items.filter(i=>i.type==='Lost').length}</div><div class="label">Lost Inquiries</div></div>
    <div class="stats-card"><div class="big">${items.filter(i=>i.type==='Found').length}</div><div class="label">Found Surrenders</div></div>
    <div class="stats-card"><div class="big">${items.filter(i=>i.status==='Returned').length}</div><div class="label">Reclaimed (Returned)</div></div>
    <div class="stats-card"><div class="big">${claims.length}</div><div class="label">Total Ownership Claims</div></div>
    <div class="stats-card"><div class="big">${claims.filter(c=>c.status==='Pending').length}</div><div class="label">Pending Review</div></div>
    <div class="stats-card"><div class="big">${users.length}</div><div class="label">Registered Students &amp; Staff</div></div>
    <div class="stats-card"><div class="big">${items.filter(i=>i.isUrgent).length}</div><div class="label">Urgent Tagged Items</div></div>
  </div>

  <h3 style="margin-bottom:1rem; font-size:1.15rem;">Breakdown by Item Category</h3>
  <div style="display:flex; flex-wrap:wrap; gap:.75rem; margin-bottom:2rem;">
    ${Object.entries(catCounts).map(([cat, count]) => `
      <div style="background:var(--surface); border:1px solid var(--border); border-radius:8px; padding:.75rem 1.25rem; display:flex; gap:.65rem; align-items:center;">
        <span style="font-size:1.6rem;">${categoryIcon(cat)}</span>
        <div><div style="font-weight:800; font-size:1.1rem;">${count}</div><div style="font-size:.78rem; color:var(--text-muted);">${cat}</div></div>
      </div>
    `).join('')}
  </div>

  <div class="guidelines-card">
    <h3>🌍 SDG Audit Summary (Institutional Transparency)</h3>
    <p>• <strong>Database Engine:</strong> ${STATE.backendConnected ? '🐘 Live PostgreSQL Relational Database' : '💾 Local Browser Fallback Mode'}</p>
    <p>• <strong>SDG 11:</strong> Average recovery resolution cycle maintained within 48 hours for academic materials.</p>
    <p>• <strong>SDG 16:</strong> 100% of released items verified through confidential proof logs and digital acknowledgment slips.</p>
  </div>`;
}

async function adminChangeStatus(itemId, status) {
  if (STATE.backendConnected) {
    try {
      await apiRequest(`/api/items/${itemId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await syncFromBackend();
      showToast(`Status updated to "${status}" in PostgreSQL`, 'success');
      if (currentPage === 'admin') renderAdmin();
      if (currentPage === 'detail') showDetail(itemId);
      return;
    } catch (err) {
      showToast(err.message, 'error');
      return;
    }
  }

  const items = getStore(KEYS.items);
  const idx = items.findIndex(i => i.id === itemId);
  if (idx !== -1) {
    items[idx].status = status;
    setStore(KEYS.items, items);
    showToast(`Status updated to "${status}"`, 'success');
    if (currentPage === 'admin') renderAdmin();
    if (currentPage === 'detail') showDetail(itemId);
  }
}

async function adminDeleteItem(itemId) {
  if (!confirm('Are you sure you want to delete this campus report?')) return;
  if (STATE.backendConnected) {
    try {
      await apiRequest(`/api/items/${itemId}`, { method: 'DELETE' });
      await syncFromBackend();
      showToast('Report removed from PostgreSQL.', 'info');
      renderAdmin();
      return;
    } catch (err) {
      showToast(err.message, 'error');
      return;
    }
  }
  const items = getStore(KEYS.items).filter(i => i.id !== itemId);
  setStore(KEYS.items, items);
  showToast('Report removed from records.', 'info');
  renderAdmin();
}

async function adminApproveClaim(claimId) {
  if (STATE.backendConnected) {
    try {
      await apiRequest(`/api/claims/${claimId}/approve`, { method: 'POST' });
      await syncFromBackend();
      showToast('Claim approved in PostgreSQL! Item marked as RETURNED.', 'success');
      renderAdmin();
      return;
    } catch (err) {
      showToast(err.message, 'error');
      return;
    }
  }

  const claims = getStore(KEYS.claims);
  const idx = claims.findIndex(c => c.id === claimId);
  if (idx !== -1) {
    const itemId = claims[idx].itemId;
    claims[idx].status = 'Approved';
    claims.forEach((c, i) => {
      if (c.itemId === itemId && c.id !== claimId && c.status === 'Pending') {
        claims[i].status = 'Rejected';
      }
    });
    setStore(KEYS.claims, claims);
    await adminChangeStatus(itemId, 'Returned');
    showToast('Claim approved! Competing claims rejected. Item marked as RETURNED.', 'success');
    renderAdmin();
  }
}

async function adminRejectClaim(claimId) {
  if (STATE.backendConnected) {
    try {
      await apiRequest(`/api/claims/${claimId}/reject`, { method: 'POST' });
      await syncFromBackend();
      showToast('Claim rejected in PostgreSQL.', 'error');
      renderAdmin();
      return;
    } catch (err) {
      showToast(err.message, 'error');
      return;
    }
  }

  const claims = getStore(KEYS.claims);
  const idx = claims.findIndex(c => c.id === claimId);
  if (idx !== -1) {
    const itemId = claims[idx].itemId;
    claims[idx].status = 'Rejected';
    setStore(KEYS.claims, claims);
    const remaining = claims.filter(c => c.itemId === itemId && c.status === 'Pending');
    if (!remaining.length) await adminChangeStatus(itemId, 'Open');
    showToast('Claim rejected.', 'error');
    renderAdmin();
  }
}

async function ownerApproveClaim(claimId) {
  if (STATE.backendConnected) {
    try {
      const res = await apiRequest(`/api/claims/${claimId}/approve`, { method: 'POST' });
      await syncFromBackend();
      showToast('Claim verified & accepted in PostgreSQL! Item marked as Returned. 🎉', 'success');
      showDetail(res.itemId);
      return;
    } catch (err) {
      showToast(err.message, 'error');
      return;
    }
  }

  const claims = getStore(KEYS.claims);
  const idx = claims.findIndex(c => c.id === claimId);
  if (idx !== -1) {
    const itemId = claims[idx].itemId;
    claims[idx].status = 'Approved';
    claims.forEach((c, i) => {
      if (c.itemId === itemId && c.id !== claimId && c.status === 'Pending') {
        claims[i].status = 'Rejected';
      }
    });
    setStore(KEYS.claims, claims);

    const items = getStore(KEYS.items);
    const itemIdx = items.findIndex(i => i.id === itemId);
    if (itemIdx !== -1) {
      items[itemIdx].status = 'Returned';
      setStore(KEYS.items, items);
    }

    showToast('Claim verified & accepted! Competing claims rejected. Item marked as Returned. 🎉', 'success');
    showDetail(itemId);
  }
}

async function ownerRejectClaim(claimId) {
  if (STATE.backendConnected) {
    try {
      const res = await apiRequest(`/api/claims/${claimId}/reject`, { method: 'POST' });
      await syncFromBackend();
      showToast('Claim rejected. Item remains open for legitimate owner.', 'info');
      showDetail(res.itemId);
      return;
    } catch (err) {
      showToast(err.message, 'error');
      return;
    }
  }

  const claims = getStore(KEYS.claims);
  const idx = claims.findIndex(c => c.id === claimId);
  if (idx !== -1) {
    const itemId = claims[idx].itemId;
    claims[idx].status = 'Rejected';
    setStore(KEYS.claims, claims);

    const remaining = claims.filter(c => c.itemId === itemId && c.status === 'Pending');
    if (!remaining.length) {
      const items = getStore(KEYS.items);
      const itemIdx = items.findIndex(i => i.id === itemId);
      if (itemIdx !== -1) {
        items[itemIdx].status = 'Open';
        setStore(KEYS.items, items);
      }
    }

    showToast('Claim rejected. Item remains open for legitimate owner.', 'info');
    showDetail(itemId);
  }
}

async function ownerMarkReturned(itemId) {
  if (!confirm('Mark this item as successfully returned and close the report?')) return;
  if (STATE.backendConnected) {
    try {
      await apiRequest(`/api/items/${itemId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'Returned' }),
      });
      await syncFromBackend();
      showToast('Report closed in PostgreSQL and marked as Returned! ✅', 'success');
      showDetail(itemId);
      return;
    } catch (err) {
      showToast(err.message, 'error');
      return;
    }
  }

  const items = getStore(KEYS.items);
  const itemIdx = items.findIndex(i => i.id === itemId);
  if (itemIdx !== -1) {
    items[itemIdx].status = 'Returned';
    setStore(KEYS.items, items);
    showToast('Report closed and marked as Returned! ✅', 'success');
    showDetail(itemId);
  }
}

async function deleteItem(itemId) {
  if (!confirm('Are you sure you want to delete your item report?')) return;
  if (STATE.backendConnected) {
    try {
      await apiRequest(`/api/items/${itemId}`, { method: 'DELETE' });
      await syncFromBackend();
      showToast('Your report has been deleted from PostgreSQL.', 'info');
      showPage('browse');
      return;
    } catch (err) {
      showToast(err.message, 'error');
      return;
    }
  }

  const items = getStore(KEYS.items).filter(i => i.id !== itemId);
  setStore(KEYS.items, items);
  showToast('Your report has been deleted.', 'info');
  showPage('browse');
}

// =============================================
//  CSV EXPORT FUNCTION
// =============================================
function exportItemsToCSV() {
  const items = getStore(KEYS.items);
  if (!items.length) { showToast('No records to export.', 'warning'); return; }

  const headers = ['Item ID', 'Type', 'Status', 'Category', 'Item Name', 'Campus Location', 'Date', 'Urgent Flag', 'Contact Email', 'Contact Phone'];
  const rows = items.map(i => [
    i.id,
    i.type,
    i.status,
    i.category,
    `"${(i.name || '').replace(/"/g, '""')}"`,
    `"${(i.location || '').replace(/"/g, '""')}"`,
    i.date,
    i.isUrgent ? 'YES' : 'NO',
    i.contact,
    i.phone || ''
  ]);

  const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `Campus_Lost_and_Found_Audit_${today()}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  showToast('Audit records downloaded as CSV! 📥', 'success');
}

// =============================================
//  TOAST ALERTS
// =============================================
function showToast(msg, type = 'success') {
  const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span class="toast-icon">${icons[type] || 'ℹ️'}</span><span class="toast-msg">${msg}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    toast.style.transition = 'all .3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// =============================================
//  HELPERS
// =============================================
function genId() { return 'lf_' + Math.random().toString(36).substr(2, 7) + '_' + Date.now().toString(36); }
function today() { return new Date().toISOString().split('T')[0]; }
function formatDate(d) {
  if (!d) return '—';
  try {
    const dt = new Date(d + 'T00:00:00');
    return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch { return d; }
}
function escHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
function formatWhatsAppPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length === 10 ? `91${digits}` : digits;
}

// =============================================
//  INITIALIZATION
// =============================================
async function renderVerifyPage(code) {
  const target = document.getElementById('verifyResult');
  if (!target) return;
  showPage('verify');
  target.innerHTML = `<div class="verify-loading">Checking code…</div>`;

  try {
    const result = await apiRequest(`/api/verify/${encodeURIComponent(code)}`);
    if (!result || !result.valid) {
      target.innerHTML = `
        <div class="verify-card verify-bad">
          <div class="verify-icon">✖</div>
          <h2>Not a valid slip</h2>
          <p>No handover record matches this code. Check the characters — 0/O and 1/I/L are never used.</p>
        </div>`;
      return;
    }
    target.innerHTML = `
      <div class="verify-card verify-good">
        <div class="verify-icon">✔</div>
        <h2>Genuine handover slip</h2>
        <p>This item was officially handed over through the campus portal.</p>
        <table class="receipt-table" style="margin-top:1rem;">
          <tr><td style="width:40%;"><strong>Slip number:</strong></td><td>${escHtml(result.slipNumber || '—')}</td></tr>
          <tr><td><strong>Item:</strong></td><td>${escHtml(result.itemTitle || '—')}</td></tr>
          <tr><td><strong>Campus block:</strong></td><td>${escHtml(blockFromApi(result.block || ''))}</td></tr>
          <tr><td><strong>Handed over:</strong></td><td>${formatDate(result.handedOverAt)}</td></tr>
        </table>
        <p class="verify-note">Personal details are never shown on this page.</p>
      </div>`;
  } catch {
    target.innerHTML = `
      <div class="verify-card verify-bad">
        <div class="verify-icon">⚠</div>
        <h2>Could not check this code</h2>
        <p>Please try again in a moment.</p>
      </div>`;
  }
}

(async function init() {
  initTheme();
  const dateInp = document.getElementById('itemDate');
  if (dateInp) dateInp.value = today();

  seedData();
  await syncFromBackend();

  const user = getCurrentUser();
  if (user) {
    updateNavAuth(user);
    const contactField = document.getElementById('itemContact');
    if (contactField) contactField.value = user.email;
    const phoneField = document.getElementById('itemPhone');
    if (phoneField && user.phone) phoneField.value = user.phone;
  }

  renderHome();

  const reportForm = document.getElementById('reportForm');
  if (reportForm && !document.getElementById('dupCheckBar')) {
    const bar = document.createElement('div');
    bar.id = 'dupCheckBar';
    bar.className = 'dup-check-bar';
    bar.innerHTML = '<button type="button" class="btn btn-outline" onclick="checkDuplicates()">🔎 Check for similar reports</button><div id="dupCheckResults"></div>';
    reportForm.appendChild(bar);
  }

  const verifyCode = new URLSearchParams(window.location.search).get('verify');
  if (verifyCode) renderVerifyPage(verifyCode.trim().toUpperCase());
})();
