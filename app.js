// --- CONFIGURATION ---
// Add your own image URLs or relative paths (e.g., './photos/1.jpg')
const PHOTOS = [
  { url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1340&q=80', label: 'Yosemite Valley' },
  { url: 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1340&q=80', label: 'Morning Fog' },
  { url: 'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=1340&q=80', label: 'Woodland Trail' },
  { url: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1340&q=80', label: 'Night Ridge' }
];

const QUOTES = [
  { text: "Simplicity is about subtracting the obvious and adding the meaningful.", author: "John Maeda" },
  { text: "You do not rise to the level of your goals. You fall to the level of your systems.", author: "James Clear" },
  { text: "Well begun is half done.", author: "Aristotle" },
  { text: "Action is the foundational key to all success.", author: "Pablo Picasso" },
  { text: "The best way to predict the future is to invent it.", author: "Alan Kay" },
  { text: "Discipline equals freedom.", author: "Jocko Willink" }
];

// Optional: Paste a public Google Calendar ICS URL routed through a CORS proxy if desired
const ICS_FEED_URL = "";

const DATA_URL = './data.json';
const DATA_REFRESH_MS = 15 * 60 * 1000;
const SLIDE_MS = 11 * 1000;
const SLIDE_COUNT = 3;
const TZ = 'America/Sao_Paulo';
const BILL_COLOR = '#e05252';
const MONEY_COLOR = '#2e7d32';
const HEALTH_COLOR = '#74c69d';
const PLACEHOLDER_TASKS = new Set([
  'Check tire pressure & fluids',
  'Pick up hardware supplies',
  'Coding (Oct-Dec): shadowbox much more active than librus/doutrina (1393 vs 21 deploy-only commits each; last pushes 22 Nov). This week: famhub, nametag. None idle over 2 weeks.'
]);
const PLACEHOLDER_EVENTS = new Set(['Family Dinner']);

const PHOTO_CYCLE_MS = 60 * 1000;
const BREATHER_INTERVAL_MS = 12 * 60 * 1000;
const BREATHER_DURATION_MS = 40 * 1000;
const SPOTLIGHT_INTERVAL_MS = 3.5 * 60 * 1000;
const SPOTLIGHT_CLEAR_MS = 25 * 1000;
const COLUMN_SWAP_MS = 45 * 60 * 1000;
const COLUMN_FADE_MS = 800;
const NIGHT_START_HOUR = 22;
const NIGHT_END_HOUR = 6;
const PRESENCE_KEY = 'hub_presence_enabled';
const PRESENCE_POLL_MS = 550;
const PRESENCE_IDLE_MS = 180 * 1000;
const PRESENCE_W = 160;
const PRESENCE_H = 120;
const NOISE_DIFF = 14;
const MOTION_MEAN_DIFF = 3.5;
const MOTION_CHANGED_RATIO = 0.035;
const FLICKER_GLOBAL = 18;
const COVER_MEAN_MAX = 30;
const COVER_CONTRAST_MAX = 16;
const COVER_MIN_MS = 700;
const COVER_MAX_MS = 2500;
const GESTURE_COOLDOWN_MS = 3000;
const PRESENCE_TITLES = {
  off: 'Presence — keep the screen awake when someone is in front. Uses the camera locally; nothing is recorded or sent.',
  on: 'Presence on — the screen stays awake while someone is in front. Nothing is recorded or sent.',
  present: 'Presence on — motion detected, screen held awake.',
  sleep: 'Presence on — room looks empty, display sleeping. Move or tap to wake.',
  denied: 'Camera permission denied — enable it in the browser or site settings, then tap Presence again.',
  nocamera: 'No camera found on this device.',
  unsupported: 'Camera is not available in this browser.',
  nowake: 'Presence on — Wake Lock is not supported, but the sleep overlay will still dim the page. Nothing is recorded or sent.',
  error: 'Could not start the camera. Tap Presence to try again.'
};

// --- STATE ---
let photoIdx = 0;
let quoteIdx = new Date().getDate() % QUOTES.length;
let slideIdx = 0;
let slideTimer = null;
let photoTimer = null;
let tasks = JSON.parse(localStorage.getItem('hub_tasks')) || [];
let events = JSON.parse(localStorage.getItem('hub_events')) || [];
let repos = JSON.parse(localStorage.getItem('hub_repos')) || [];

let isArtMode = false;
let isSleeping = false;
let isBreathing = false;
let breatherTimer = null;
let spotlightIdx = 0;
let spotlightClearTimer = null;
let columnShift = 0;
let columnSwapBusy = false;
let lastBreatherAt = Date.now();
let lastSpotlightAt = Date.now();
let lastColumnSwapAt = Date.now();
let displayCareTimer = null;

let presenceEnabled = localStorage.getItem(PRESENCE_KEY) === 'true';
let presenceStatus = 'off';
let presenceStream = null;
let presenceVideo = null;
let presenceCanvas = null;
let presenceCtx = null;
let presenceTimer = null;
let presencePrevGray = null;
let presenceLastMotionAt = 0;
let wakeLockSentinel = null;
let gestureState = createGestureState();
let presenceStarting = false;

// --- CLOCK ---
function updateClock() {
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, '0');
  const mins = String(now.getMinutes()).padStart(2, '0');
  document.getElementById('clock-time').textContent = `${hours}:${mins}`;

  const options = { weekday: 'long', month: 'short', day: 'numeric' };
  document.getElementById('clock-date').textContent = now.toLocaleDateString('en-US', options);
}

// --- SLIDESHOW ---
function setPhoto(index) {
  photoIdx = (index + PHOTOS.length) % PHOTOS.length;
  const current = PHOTOS[photoIdx];
  document.getElementById('slideshow-bg').style.backgroundImage = `url('${current.url}')`;
  document.getElementById('photo-caption').textContent = current.label;
}

function startPhotoCycle() {
  if (photoTimer) clearInterval(photoTimer);
  photoTimer = setInterval(() => setPhoto(photoIdx + 1), PHOTO_CYCLE_MS);
}

function stopPhotoCycle() {
  if (photoTimer) {
    clearInterval(photoTimer);
    photoTimer = null;
  }
}

// --- QUOTES ---
function setQuote(index) {
  quoteIdx = (index + QUOTES.length) % QUOTES.length;
  document.getElementById('quote-text').textContent = `"${QUOTES[quoteIdx].text}"`;
  document.getElementById('quote-author').textContent = `— ${QUOTES[quoteIdx].author}`;
}

// --- COLORS & DATES ---
function sanitizeHex(color) {
  if (typeof color !== 'string') return '';
  const value = color.trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value) ? value : '';
}

function applyItemColor(el, color) {
  const hex = sanitizeHex(color);
  if (!hex) return;
  el.classList.add('has-color');
  el.style.setProperty('--item-color', hex);
}

function normColor(color) {
  const hex = sanitizeHex(color);
  if (!hex) return '';
  if (hex.length === 4) {
    return `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`.toLowerCase();
  }
  return hex.toLowerCase();
}

function todayYmd() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

function ymdValue(ymd) {
  const [year, month, day] = String(ymd).split('-').map(Number);
  if (!year || !month || !day) return NaN;
  return Date.UTC(year, month - 1, day);
}

function daysIdleFrom(lastPush, fallback) {
  const fallbackDays = Number.isFinite(Number(fallback)) ? Math.max(0, Math.floor(Number(fallback))) : 0;
  if (!lastPush) return fallbackDays;
  const last = new Date(lastPush);
  if (Number.isNaN(last.getTime())) return fallbackDays;
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  const todayStr = fmt.format(new Date());
  const lastStr = fmt.format(last);
  const ms = ymdValue(todayStr) - ymdValue(lastStr);
  return Math.max(0, Math.round(ms / 86400000));
}

function formatDaysIdle(days) {
  return `${days}d`;
}

function inNext14Days(dateStr) {
  const start = ymdValue(todayYmd());
  const value = ymdValue(dateStr);
  if (Number.isNaN(start) || Number.isNaN(value)) return false;
  return value >= start && value <= start + (13 * 86400000);
}

function sortedRepos() {
  return [...repos].sort((a, b) => {
    const daysA = daysIdleFrom(a.lastPush, a.daysIdle);
    const daysB = daysIdleFrom(b.lastPush, b.daysIdle);
    if (daysA !== daysB) return daysA - daysB;
    return String(a.name).localeCompare(String(b.name));
  });
}

// --- CALENDAR ---
function isAllDay(time) {
  return !time || time === 'all-day';
}

function formatEventTime(time) {
  return isAllDay(time) ? 'All day' : time;
}

function formatEventDate(dateStr) {
  const [year, month, day] = String(dateStr).split('-').map(Number);
  if (!year || !month || !day) return dateStr;
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function eventSortKey(ev) {
  const time = isAllDay(ev.time) ? '00:00' : ev.time;
  return `${ev.date}T${time}`;
}

function saveEvents() {
  events.sort((a, b) => eventSortKey(a).localeCompare(eventSortKey(b)));
  localStorage.setItem('hub_events', JSON.stringify(events));
  renderEvents();
  renderOverview();
}

function renderEvents() {
  const list = document.getElementById('calendar-list');
  list.innerHTML = '';
  events.forEach(ev => {
    const li = document.createElement('li');
    li.className = 'cal-item';
    applyItemColor(li, ev.color);

    const body = document.createElement('div');
    const meta = document.createElement('div');
    meta.className = 'cal-meta';
    meta.textContent = `${formatEventDate(ev.date)} • ${formatEventTime(ev.time)}`;
    const title = document.createElement('div');
    title.className = 'cal-title';
    title.textContent = ev.title;
    body.append(meta, title);

    const btn = document.createElement('button');
    btn.className = 'delete-btn';
    btn.setAttribute('aria-label', 'Delete Event');
    btn.textContent = '✕';
    btn.onclick = () => {
      events = events.filter(item => item.id !== ev.id);
      saveEvents();
    };

    li.append(body, btn);
    list.appendChild(li);
  });
}

// --- TASKS ---
function saveTasks() {
  localStorage.setItem('hub_tasks', JSON.stringify(tasks));
  renderTasks();
  renderOverview();
}

function renderTasks() {
  const list = document.getElementById('task-list');
  list.innerHTML = '';
  tasks.forEach(task => {
    const li = document.createElement('li');
    li.className = `task-item ${task.done ? 'done' : ''}`;
    applyItemColor(li, task.color);

    const label = document.createElement('span');
    label.textContent = `${task.done ? '☑' : '☐'} ${task.text}`;
    label.onclick = () => {
      task.done = !task.done;
      saveTasks();
    };

    const btn = document.createElement('button');
    btn.className = 'delete-btn';
    btn.setAttribute('aria-label', 'Delete Task');
    btn.textContent = '✕';
    btn.onclick = (e) => {
      e.stopPropagation();
      tasks = tasks.filter(t => t.id !== task.id);
      saveTasks();
    };

    li.append(label, btn);
    list.appendChild(li);
  });
}

// --- REPOS ---
function saveRepos() {
  localStorage.setItem('hub_repos', JSON.stringify(repos));
  renderRepos();
  renderOverview();
}

function renderRepos() {
  const list = document.getElementById('repo-list');
  if (!list) return;
  list.innerHTML = '';
  const items = sortedRepos();
  if (!items.length) {
    const empty = document.createElement('li');
    empty.className = 'repo-empty';
    empty.style.gridColumn = '1 / -1';
    empty.textContent = 'No project data yet';
    list.appendChild(empty);
    return;
  }
  items.forEach(repo => {
    const days = daysIdleFrom(repo.lastPush, repo.daysIdle);
    const li = document.createElement('li');
    li.className = days > 14 ? 'repo-item idle-warn' : 'repo-item';
    applyItemColor(li, repo.color);

    const name = document.createElement('span');
    name.className = 'repo-name';
    name.textContent = repo.name;

    const badge = document.createElement('span');
    badge.className = 'repo-idle';
    badge.textContent = formatDaysIdle(days);

    li.append(name, badge);
    list.appendChild(li);
  });
}

// --- OVERVIEW STATS ---
function renderOverview() {
  const list = document.getElementById('overview-list');
  if (!list) return;
  list.innerHTML = '';

  const upcoming = events.filter(ev => inNext14Days(ev.date));
  const openTasks = tasks.filter(task => !task.done);
  const billCount = upcoming.filter(ev => normColor(ev.color) === BILL_COLOR).length;
  const paydayCount = upcoming.filter(ev => normColor(ev.color) === MONEY_COLOR).length;
  const healthCount = upcoming.filter(ev => normColor(ev.color) === HEALTH_COLOR).length;
  const idleCount = repos.filter(repo => daysIdleFrom(repo.lastPush, repo.daysIdle) > 14).length;

  const stats = [
    { value: upcoming.length, label: 'Events · 14 days', color: '#f5f5f5' },
    { value: openTasks.length, label: 'Open items', color: '#f5f5f5' },
    { value: billCount, label: 'Bills due', color: BILL_COLOR },
    { value: paydayCount, label: 'Money in', color: MONEY_COLOR }
  ];
  if (healthCount > 0) {
    stats.push({ value: healthCount, label: 'Health', color: HEALTH_COLOR });
  }
  stats.push({
    value: idleCount,
    label: 'Idle >14d',
    color: idleCount > 0 ? '#f5c16c' : '#a3a3a3'
  });

  stats.forEach(stat => {
    const li = document.createElement('li');
    li.className = 'overview-item';
    applyItemColor(li, stat.color);

    const value = document.createElement('span');
    value.className = 'overview-value';
    value.textContent = String(stat.value);

    const label = document.createElement('span');
    label.className = 'overview-label';
    label.textContent = stat.label;

    li.append(value, label);
    list.appendChild(li);
  });
}

// --- INSIGHT PANE ---
function showSlide(index) {
  slideIdx = ((index % SLIDE_COUNT) + SLIDE_COUNT) % SLIDE_COUNT;
  document.querySelectorAll('.insight-slide').forEach((slide, i) => {
    slide.classList.toggle('is-active', i === slideIdx);
  });
  document.querySelectorAll('.slide-dot').forEach((dot, i) => {
    dot.classList.toggle('is-active', i === slideIdx);
  });
}

function startSlideCycle() {
  if (slideTimer) clearInterval(slideTimer);
  slideTimer = setInterval(() => showSlide(slideIdx + 1), SLIDE_MS);
}

function jumpSlide(index) {
  showSlide(index);
  startSlideCycle();
}

function initInsightPane() {
  const pane = document.getElementById('insight-pane');
  if (!pane) return;
  pane.addEventListener('click', (e) => {
    if (e.target.closest('.slide-dot')) return;
    jumpSlide(slideIdx + 1);
  });
  pane.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      jumpSlide(slideIdx + 1);
    }
  });
  document.querySelectorAll('.slide-dot').forEach((dot) => {
    dot.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      jumpSlide(Number(dot.dataset.slide));
    });
  });
  showSlide(0);
  startSlideCycle();
}

// --- REMOTE DATA (high-level only) ---
function mergeTasks(remote, local) {
  const localItems = local || [];
  const localById = new Map(localItems.map(t => [t.id, t]));
  const remoteIds = new Set(remote.map(t => t.id));
  const merged = remote.map(rt => {
    const existing = localById.get(rt.id);
    const done = existing && existing.text === rt.text ? Boolean(existing.done) : Boolean(rt.done);
    const item = { id: rt.id, text: rt.text, done };
    const color = sanitizeHex(rt.color) || (existing && existing.text === rt.text ? sanitizeHex(existing.color) : '');
    if (color) item.color = color;
    return item;
  });
  const localOnly = localItems.filter(t => !remoteIds.has(t.id) && !PLACEHOLDER_TASKS.has(t.text));
  return merged.concat(localOnly);
}

function mergeEvents(remote, local) {
  const localItems = local || [];
  const remoteIds = new Set(remote.map(ev => ev.id));
  const synced = remote.map(ev => {
    const item = {
      id: ev.id,
      date: ev.date,
      time: ev.time,
      title: ev.title
    };
    const color = sanitizeHex(ev.color);
    if (color) item.color = color;
    return item;
  });
  const localOnly = localItems.filter(ev => !remoteIds.has(ev.id) && !PLACEHOLDER_EVENTS.has(ev.title));
  return synced.concat(localOnly);
}

function mergeRepos(remote) {
  return (remote || []).map(repo => {
    const item = {
      name: String(repo.name || '').trim(),
      lastPush: repo.lastPush || '',
      daysIdle: Number.isFinite(Number(repo.daysIdle)) ? Math.max(0, Math.floor(Number(repo.daysIdle))) : 0
    };
    const color = sanitizeHex(repo.color);
    if (color) item.color = color;
    return item;
  }).filter(repo => repo.name);
}

async function loadRemoteData() {
  try {
    const res = await fetch(`${DATA_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data.events)) {
      events = mergeEvents(data.events, events);
      saveEvents();
    }
    if (Array.isArray(data.tasks)) {
      tasks = mergeTasks(data.tasks, tasks);
      saveTasks();
    }
    if (Array.isArray(data.repos)) {
      repos = mergeRepos(data.repos);
      saveRepos();
    }
  } catch (err) {
    // Silent fallback to localStorage
  }
}

// --- BURN-IN CARE, ART MODE, PRESENCE ---
function isNightHours(date) {
  const hour = (date || new Date()).getHours();
  return hour >= NIGHT_START_HOUR || hour < NIGHT_END_HOUR;
}

function updateNightDim() {
  document.body.classList.toggle('night-dim', isNightHours());
}

function panels() {
  return [
    document.querySelector('.left-panel'),
    document.querySelector('.center-panel'),
    document.querySelector('.right-panel')
  ].filter(Boolean);
}

function applySpotlight() {
  const held = document.body.classList.contains('spotlight-clear');
  panels().forEach((panel, i) => {
    panel.classList.toggle('is-spotlight', !held && i === spotlightIdx);
    panel.classList.toggle('is-soft', !held && i !== spotlightIdx);
  });
}

function rotateSpotlight() {
  spotlightIdx = (spotlightIdx + 1) % 3;
  applySpotlight();
}

function brieflyClearSpotlight() {
  document.body.classList.add('spotlight-clear');
  applySpotlight();
  if (spotlightClearTimer) clearTimeout(spotlightClearTimer);
  spotlightClearTimer = setTimeout(() => {
    document.body.classList.remove('spotlight-clear');
    applySpotlight();
  }, SPOTLIGHT_CLEAR_MS);
}

function endBreather() {
  if (breatherTimer) {
    clearTimeout(breatherTimer);
    breatherTimer = null;
  }
  isBreathing = false;
  document.body.classList.remove('is-breathing');
}

function startBreather() {
  if (isSleeping || isArtMode) return;
  isBreathing = true;
  document.body.classList.add('is-breathing');
  setPhoto(photoIdx + 1);
  if (breatherTimer) clearTimeout(breatherTimer);
  breatherTimer = setTimeout(endBreather, BREATHER_DURATION_MS);
}

function applyColumnShift() {
  document.body.classList.remove('col-shift-1', 'col-shift-2');
  if (columnShift === 1) document.body.classList.add('col-shift-1');
  if (columnShift === 2) document.body.classList.add('col-shift-2');
}

function swapColumns() {
  if (columnSwapBusy) return Promise.resolve();
  if (isSleeping) return Promise.resolve();
  columnSwapBusy = true;
  document.body.classList.add('is-column-fading');
  return new Promise((resolve) => {
    setTimeout(() => {
      columnShift = (columnShift + 1) % 3;
      applyColumnShift();
      setTimeout(() => {
        document.body.classList.remove('is-column-fading');
        columnSwapBusy = false;
        resolve();
      }, COLUMN_FADE_MS);
    }, COLUMN_FADE_MS);
  });
}

function setArtMode(on) {
  isArtMode = Boolean(on);
  document.body.classList.toggle('art-mode', isArtMode);
  const btn = document.getElementById('btn-art');
  if (btn) {
    btn.setAttribute('aria-pressed', isArtMode ? 'true' : 'false');
    btn.title = isArtMode
      ? 'Art Mode on — tap the screen or cover the camera for about a second to return to the dashboard.'
      : 'Art Mode — hide the dashboard and show only the photo. Cover the camera for about a second, then uncover, to toggle.';
  }
  if (isArtMode) endBreather();
  notePresenceActivity();
}

function toggleArtMode() {
  setArtMode(!isArtMode);
}

function updateSleepOverlay() {
  const overlay = document.getElementById('sleep-overlay');
  if (!overlay) return;
  overlay.classList.toggle('is-on', isSleeping);
  overlay.setAttribute('aria-hidden', isSleeping ? 'false' : 'true');
  document.body.classList.toggle('is-sleeping', isSleeping);
}

function enterSleep() {
  if (isSleeping) return;
  isSleeping = true;
  endBreather();
  stopPhotoCycle();
  updateSleepOverlay();
  releaseWakeLock();
  setPresenceStatus(presenceEnabled ? 'sleep' : presenceStatus);
}

function wakeFromSleep() {
  if (!isSleeping) return;
  isSleeping = false;
  updateSleepOverlay();
  startPhotoCycle();
  lastBreatherAt = Date.now();
  notePresenceActivity();
  if (presenceEnabled) requestWakeLock();
  setPresenceStatus(presenceEnabled ? 'on' : 'off');
}

function notePresenceActivity() {
  presenceLastMotionAt = Date.now();
}

function displayCareTick() {
  updateNightDim();
  const now = Date.now();
  if (isSleeping) return;
  if (!document.body.classList.contains('spotlight-clear') && now - lastSpotlightAt >= SPOTLIGHT_INTERVAL_MS) {
    rotateSpotlight();
    lastSpotlightAt = now;
  }
  if (!isArtMode && now - lastBreatherAt >= BREATHER_INTERVAL_MS) {
    startBreather();
    lastBreatherAt = now;
  }
  if (!isArtMode && !isBreathing && !columnSwapBusy && now - lastColumnSwapAt >= COLUMN_SWAP_MS) {
    lastColumnSwapAt = now;
    swapColumns();
  }
}

function isControlTarget(target) {
  if (!target || !target.closest) return false;
  return Boolean(target.closest('#btn-art, #btn-presence, #sleep-overlay'));
}

function onUserActivity(e) {
  if (isSleeping) {
    wakeFromSleep();
    return;
  }
  if (isArtMode && !isControlTarget(e && e.target)) {
    setArtMode(false);
  }
  endBreather();
  brieflyClearSpotlight();
  notePresenceActivity();
}

function initDisplayCare() {
  updateNightDim();
  applySpotlight();
  applyColumnShift();
  const overlay = document.getElementById('sleep-overlay');
  if (overlay) {
    overlay.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      wakeFromSleep();
    });
  }
  document.addEventListener('pointerdown', onUserActivity);
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    onUserActivity(e);
  });
  if (displayCareTimer) clearInterval(displayCareTimer);
  displayCareTimer = setInterval(displayCareTick, 1000);
}

function createGestureState() {
  return {
    covered: false,
    coverStartedAt: 0,
    lastToggleAt: -1e15,
    ambientMean: 90
  };
}

function isCoveredFrame(mean, contrast) {
  return mean <= COVER_MEAN_MAX && contrast <= COVER_CONTRAST_MAX;
}

function isUncoveredFrame(mean, contrast, ambientMean) {
  const floor = Math.max(42, ambientMean * 0.5);
  return mean >= floor && contrast >= 10;
}

function observeGesture(state, sample, now) {
  const next = state || createGestureState();
  const covered = isCoveredFrame(sample.mean, sample.contrast);
  if (covered) {
    if (!next.covered) {
      next.covered = true;
      next.coverStartedAt = now;
    }
    return { state: next, toggle: false };
  }
  if (next.covered) {
    const dur = now - next.coverStartedAt;
    next.covered = false;
    const cooled = now - next.lastToggleAt >= GESTURE_COOLDOWN_MS;
    const uncovered = isUncoveredFrame(sample.mean, sample.contrast, next.ambientMean);
    next.ambientMean = next.ambientMean * 0.85 + sample.mean * 0.15;
    if (cooled && uncovered && dur >= COVER_MIN_MS && dur <= COVER_MAX_MS) {
      next.lastToggleAt = now;
      return { state: next, toggle: true, duration: dur };
    }
    return { state: next, toggle: false, duration: dur };
  }
  next.ambientMean = next.ambientMean * 0.9 + sample.mean * 0.1;
  return { state: next, toggle: false };
}

function analyzeMotion(prevGray, currGray) {
  const n = currGray.length;
  let sumDiff = 0;
  let changed = 0;
  let sumCurr = 0;
  let sumPrev = 0;
  let sumDelta = 0;
  let sumDeltaSq = 0;
  for (let i = 0; i < n; i++) {
    const delta = currGray[i] - prevGray[i];
    const d = Math.abs(delta);
    sumDiff += d;
    sumDelta += delta;
    sumDeltaSq += delta * delta;
    if (d > NOISE_DIFF) changed += 1;
    sumCurr += currGray[i];
    sumPrev += prevGray[i];
  }
  const meanDiff = sumDiff / n;
  const changedRatio = changed / n;
  const meanCurr = sumCurr / n;
  const meanPrev = sumPrev / n;
  const globalShift = Math.abs(meanCurr - meanPrev);
  const meanDelta = sumDelta / n;
  const deltaStd = Math.sqrt(Math.max(0, sumDeltaSq / n - meanDelta * meanDelta));
  // Flicker is a large *uniform* brightness jump (low variance in per-pixel deltas).
  const isFlicker = globalShift >= FLICKER_GLOBAL && deltaStd < 8;
  const motion = !isFlicker && meanDiff >= MOTION_MEAN_DIFF && changedRatio >= MOTION_CHANGED_RATIO;
  return { motion, meanDiff, changedRatio, globalShift, isFlicker, meanCurr, deltaStd };
}

function frameStats(gray) {
  let sum = 0;
  let sumSq = 0;
  const n = gray.length;
  for (let i = 0; i < n; i++) {
    sum += gray[i];
    sumSq += gray[i] * gray[i];
  }
  const mean = sum / n;
  const contrast = Math.sqrt(Math.max(0, sumSq / n - mean * mean));
  return { mean, contrast };
}

function setPresenceStatus(status) {
  presenceStatus = status;
  const btn = document.getElementById('btn-presence');
  if (!btn) return;
  btn.classList.remove('is-on', 'is-present', 'is-sleep', 'is-error');
  const on = presenceEnabled && (status === 'on' || status === 'present' || status === 'sleep' || status === 'nowake');
  if (status === 'present') btn.classList.add('is-present');
  else if (status === 'sleep') btn.classList.add('is-sleep');
  else if (status === 'denied' || status === 'nocamera' || status === 'unsupported' || status === 'error') {
    btn.classList.add('is-error');
  } else if (on) {
    btn.classList.add('is-on');
  }
  btn.setAttribute('aria-pressed', presenceEnabled ? 'true' : 'false');
  btn.title = PRESENCE_TITLES[status] || PRESENCE_TITLES.off;
}

async function requestWakeLock() {
  if (!presenceEnabled || isSleeping) return;
  if (!('wakeLock' in navigator) || typeof navigator.wakeLock.request !== 'function') {
    if (presenceStatus === 'on') setPresenceStatus('nowake');
    return;
  }
  try {
    if (wakeLockSentinel) return;
    wakeLockSentinel = await navigator.wakeLock.request('screen');
    wakeLockSentinel.addEventListener('release', () => {
      wakeLockSentinel = null;
    });
  } catch (err) {
    wakeLockSentinel = null;
  }
}

async function releaseWakeLock() {
  if (!wakeLockSentinel) return;
  const lock = wakeLockSentinel;
  wakeLockSentinel = null;
  try {
    await lock.release();
  } catch (err) {
    // already released
  }
}

function stopPresenceTracks() {
  if (presenceTimer) {
    clearInterval(presenceTimer);
    presenceTimer = null;
  }
  if (presenceStream) {
    presenceStream.getTracks().forEach((track) => {
      try { track.stop(); } catch (err) { /* ignore */ }
    });
    presenceStream = null;
  }
  if (presenceVideo) {
    try { presenceVideo.pause(); } catch (err) { /* ignore */ }
    presenceVideo.srcObject = null;
    presenceVideo = null;
  }
  presenceCtx = null;
  presenceCanvas = null;
  presencePrevGray = null;
  gestureState = createGestureState();
}

function grabPresenceSample() {
  if (!presenceVideo || !presenceCtx || presenceVideo.readyState < 2) return null;
  presenceCtx.drawImage(presenceVideo, 0, 0, PRESENCE_W, PRESENCE_H);
  const pixels = presenceCtx.getImageData(0, 0, PRESENCE_W, PRESENCE_H).data;
  const gray = new Uint8Array(PRESENCE_W * PRESENCE_H);
  for (let i = 0, j = 0; i < pixels.length; i += 4, j += 1) {
    gray[j] = (pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114) | 0;
  }
  const stats = frameStats(gray);
  return { gray, mean: stats.mean, contrast: stats.contrast };
}

function handlePresenceSample(sample, now) {
  if (!sample) return;
  if (!isSleeping) {
    const gesture = observeGesture(gestureState, sample, now);
    gestureState = gesture.state;
    if (gesture.toggle) {
      toggleArtMode();
      notePresenceActivity();
    }
  }
  if (presencePrevGray) {
    const result = analyzeMotion(presencePrevGray, sample.gray);
    if (result.motion) {
      notePresenceActivity();
      if (isSleeping) wakeFromSleep();
      else if (presenceEnabled) setPresenceStatus('present');
    } else if (presenceEnabled && !isSleeping && now - presenceLastMotionAt > 4000 && presenceStatus === 'present') {
      setPresenceStatus(('wakeLock' in navigator) ? 'on' : 'nowake');
    }
  }
  presencePrevGray = sample.gray;
  if (presenceEnabled && !isSleeping && now - presenceLastMotionAt >= PRESENCE_IDLE_MS) {
    enterSleep();
  }
}

function pollPresence() {
  try {
    handlePresenceSample(grabPresenceSample(), Date.now());
  } catch (err) {
    // Keep the loop alive if a single frame fails
  }
}

async function startPresence() {
  if (presenceStarting || presenceStream) return;
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    presenceEnabled = false;
    localStorage.setItem(PRESENCE_KEY, 'false');
    setPresenceStatus('unsupported');
    return;
  }
  presenceStarting = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 160 }, height: { ideal: 120 } },
      audio: false
    });
    presenceStream = stream;
    presenceVideo = document.createElement('video');
    presenceVideo.setAttribute('playsinline', '');
    presenceVideo.setAttribute('muted', '');
    presenceVideo.muted = true;
    presenceVideo.autoplay = true;
    presenceVideo.playsInline = true;
    presenceVideo.srcObject = stream;
    try {
      await presenceVideo.play();
    } catch (err) {
      // autoplay can fail until a later tick; polling checks readyState
    }
    presenceCanvas = document.createElement('canvas');
    presenceCanvas.width = PRESENCE_W;
    presenceCanvas.height = PRESENCE_H;
    presenceCtx = presenceCanvas.getContext('2d', { willReadFrequently: true });
    presencePrevGray = null;
    gestureState = createGestureState();
    notePresenceActivity();
    presenceEnabled = true;
    localStorage.setItem(PRESENCE_KEY, 'true');
    setPresenceStatus(('wakeLock' in navigator) ? 'on' : 'nowake');
    await requestWakeLock();
    if (presenceTimer) clearInterval(presenceTimer);
    presenceTimer = setInterval(pollPresence, PRESENCE_POLL_MS);
  } catch (err) {
    presenceEnabled = false;
    localStorage.setItem(PRESENCE_KEY, 'false');
    stopPresenceTracks();
    const name = err && err.name;
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
      setPresenceStatus('denied');
    } else if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') {
      setPresenceStatus('nocamera');
    } else {
      setPresenceStatus('error');
    }
  } finally {
    presenceStarting = false;
  }
}

async function stopPresence() {
  presenceEnabled = false;
  localStorage.setItem(PRESENCE_KEY, 'false');
  stopPresenceTracks();
  await releaseWakeLock();
  if (isSleeping) wakeFromSleep();
  setPresenceStatus('off');
}

async function togglePresence() {
  if (presenceEnabled || presenceStream || presenceStarting) {
    await stopPresence();
    return;
  }
  await startPresence();
}

async function cameraPermissionGranted() {
  if (!navigator.permissions || typeof navigator.permissions.query !== 'function') return false;
  try {
    const status = await navigator.permissions.query({ name: 'camera' });
    return status && status.state === 'granted';
  } catch (err) {
    return false;
  }
}

function initArtAndPresence() {
  const artBtn = document.getElementById('btn-art');
  if (artBtn) {
    artBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    artBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleArtMode();
    });
  }
  const presenceBtn = document.getElementById('btn-presence');
  if (presenceBtn) {
    presenceBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    presenceBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      togglePresence();
    });
  }
  setArtMode(false);
  setPresenceStatus(presenceEnabled ? 'on' : 'off');
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && presenceEnabled && !isSleeping) {
      requestWakeLock();
    }
  });
  if (presenceEnabled) {
    cameraPermissionGranted().then((granted) => {
      if (granted) startPresence();
      else {
        presenceEnabled = false;
        setPresenceStatus('off');
      }
    });
  }
}

function attachTestHook() {
  try {
    if (!new URLSearchParams(window.location.search).has('hubtest')) return;
  } catch (err) {
    return;
  }
  window.__famhubTest = {
    enterSleep,
    wakeFromSleep,
    startBreather,
    endBreather,
    swapColumns,
    setArtMode,
    toggleArtMode,
    analyzeMotion,
    observeGesture,
    createGestureState,
    frameStats,
    isCoveredFrame,
    handlePresenceSample,
    notePresenceActivity,
    getState: () => ({
      isArtMode,
      isSleeping,
      isBreathing,
      columnShift,
      spotlightIdx,
      photoIdx,
      presenceEnabled,
      presenceStatus
    })
  };
}

// --- EVENT LISTENERS & INIT ---
document.getElementById('btn-next-photo').onclick = () => setPhoto(photoIdx + 1);
document.getElementById('btn-next-quote').onclick = () => setQuote(quoteIdx + 1);

document.getElementById('task-form').onsubmit = (e) => {
  e.preventDefault();
  const input = document.getElementById('task-input');
  if (!input.value.trim()) return;
  tasks.unshift({ id: Date.now(), text: input.value.trim(), done: false });
  input.value = '';
  saveTasks();
};

document.getElementById('btn-clear-done').onclick = () => {
  tasks = tasks.filter(t => !t.done);
  saveTasks();
};

const modal = document.getElementById('event-modal');
document.getElementById('btn-add-event').onclick = () => {
  document.getElementById('event-date').value = new Date().toISOString().split('T')[0];
  modal.showModal();
};
document.getElementById('btn-cancel-event').onclick = () => modal.close();

document.getElementById('event-form').onsubmit = (e) => {
  e.preventDefault();
  events.push({
    id: Date.now(),
    date: document.getElementById('event-date').value,
    time: document.getElementById('event-time').value,
    title: document.getElementById('event-title').value.trim()
  });
  e.target.reset();
  modal.close();
  saveEvents();
};

// Boot
updateClock();
setInterval(updateClock, 1000);
setPhoto(0);
startPhotoCycle();
setQuote(quoteIdx);
renderEvents();
renderTasks();
renderRepos();
renderOverview();
initInsightPane();
initDisplayCare();
initArtAndPresence();
attachTestHook();
loadRemoteData();
setInterval(loadRemoteData, DATA_REFRESH_MS);

// Register Service Worker for Offline PWA Support
if ('serviceWorker' in navigator) {
  const hubTest = (() => {
    try { return new URLSearchParams(window.location.search).has('hubtest'); }
    catch (err) { return false; }
  })();
  if (hubTest) {
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((reg) => reg.unregister());
    }).catch(() => {});
  } else {
    navigator.serviceWorker.register('sw.js').then((reg) => {
      setInterval(() => reg.update(), DATA_REFRESH_MS);
    }).catch(() => {});
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });
  }
}
