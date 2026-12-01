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

// --- STATE ---
let photoIdx = 0;
let quoteIdx = new Date().getDate() % QUOTES.length;
let slideIdx = 0;
let slideTimer = null;
let tasks = JSON.parse(localStorage.getItem('hub_tasks')) || [];
let events = JSON.parse(localStorage.getItem('hub_events')) || [];
let repos = JSON.parse(localStorage.getItem('hub_repos')) || [];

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
setInterval(() => setPhoto(photoIdx + 1), 60000); // Rotate photo every 60s
setQuote(quoteIdx);
renderEvents();
renderTasks();
renderRepos();
renderOverview();
initInsightPane();
loadRemoteData();
setInterval(loadRemoteData, DATA_REFRESH_MS);

// Register Service Worker for Offline PWA Support
if ('serviceWorker' in navigator) {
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
