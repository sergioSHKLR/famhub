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

                    // --- STATE ---
                    let photoIdx = 0;
                    let quoteIdx = new Date().getDate() % QUOTES.length;
                    let tasks = JSON.parse(localStorage.getItem('hub_tasks')) || [
                      { id: 1, text: 'Check tire pressure & fluids', done: false },
                        { id: 2, text: 'Pick up hardware supplies', done: false }
                        ];
                        let events = JSON.parse(localStorage.getItem('hub_events')) || [
                          { id: 1, date: new Date().toISOString().split('T')[0], time: '18:00', title: 'Family Dinner' }
                          ];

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

                                                    // --- CALENDAR ---
                                                    function saveEvents() {
                                                      events.sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
                                                        localStorage.setItem('hub_events', JSON.stringify(events));
                                                          renderEvents();
                                                          }

                                                          function renderEvents() {
                                                            const list = document.getElementById('calendar-list');
                                                              list.innerHTML = '';
                                                                events.forEach(ev => {
                                                                    const li = document.createElement('li');
                                                                        li.className = 'cal-item';
                                                                            li.innerHTML = `
                                                                                  <div>
                                                                                          <div class="cal-meta">${ev.date} • ${ev.time}</div>
                                                                                                  <div class="cal-title">${ev.title}</div>
                                                                                                        </div>
                                                                                                              <button class="delete-btn" aria-label="Delete Event">✕</button>
                                                                                                                  `;
                                                                                                                      li.querySelector('.delete-btn').onclick = () => {
                                                                                                                            events = events.filter(item => item.id !== ev.id);
                                                                                                                                  saveEvents();
                                                                                                                                      };
                                                                                                                                          list.appendChild(li);
                                                                                                                                            });
                                                                                                                                            }

                                                                                                                                            // --- TASKS ---
                                                                                                                                            function saveTasks() {
                                                                                                                                              localStorage.setItem('hub_tasks', JSON.stringify(tasks));
                                                                                                                                                renderTasks();
                                                                                                                                                }

                                                                                                                                                function renderTasks() {
                                                                                                                                                  const list = document.getElementById('task-list');
                                                                                                                                                    list.innerHTML = '';
                                                                                                                                                      tasks.forEach(task => {
                                                                                                                                                          const li = document.createElement('li');
                                                                                                                                                              li.className = `task-item ${task.done ? 'done' : ''}`;
                                                                                                                                                                  li.innerHTML = `
                                                                                                                                                                        <span>${task.done ? '☑' : '☐'} ${task.text}</span>
                                                                                                                                                                              <button class="delete-btn" aria-label="Delete Task">✕</button>
                                                                                                                                                                                  `;
                                                                                                                                                                                      li.querySelector('span').onclick = () => {
                                                                                                                                                                                            task.done = !task.done;
                                                                                                                                                                                                  saveTasks();
                                                                                                                                                                                                      };
                                                                                                                                                                                                          li.querySelector('.delete-btn').onclick = (e) => {
                                                                                                                                                                                                                e.stopPropagation();
                                                                                                                                                                                                                      tasks = tasks.filter(t => t.id !== task.id);
                                                                                                                                                                                                                            saveTasks();
                                                                                                                                                                                                                                };
                                                                                                                                                                                                                                    list.appendChild(li);
                                                                                                                                                                                                                                      });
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

                                                                                                                                                                                                                                                                                      // Register Service Worker for Offline PWA Support
                                                                                                                                                                                                                                                                                      if ('serviceWorker' in navigator) {
                                                                                                                                                                                                                                                                                        navigator.serviceWorker.register('sw.js').catch(() => {});
                                                                                                                                                                                                                                                                                        }
                                                                                                                                                                                                                                                                                        