# Family Hub

Ambient family dashboard. Clock, rotating background, daily quote, local schedule, and tasks. Designed for a landscape tablet or wall display. No accounts, no cloud, no tracking.

**Live:** [https://sergioshklr.github.io/famhub/](https://sergioshklr.github.io/famhub/) (enable GitHub Pages on `main` / root if not already live)

## What it does

- Full-screen photo background (Unsplash URLs by default; swap for local paths)
- Large clock and date
- Rotating quote (changes daily by default; manual next button)
- Local schedule (date + time + title) stored in `localStorage`
- Task list with done toggle and clear-completed
- PWA: installable, offline-capable via service worker
- Landscape-first layout (tuned for ~1340×800)
- Burn-in care: photo breather, rotating column spotlight, slow orbital drift, periodic column swap, and night dim
- Art Mode (photo-only), via the Art button or a short hand-cover pulse on the camera
- Optional local camera presence: keep the screen awake when someone is in front, sleep when the room is empty

All data stays in the browser. Camera frames are processed in memory only and are never recorded or sent anywhere.

## Files

| File | Role |
|------|------|
| `index.html` | Structure |
| `style.css` | Dark glass panels, landscape grid |
| `app.js` | Clock, slideshow, quotes, tasks, events |
| `manifest.json` | PWA metadata |
| `sw.js` | Offline cache |

## Customize

Edit the arrays at the top of `app.js`:

```js
const PHOTOS = [
  { url: 'https://...', label: 'Caption' },
  // or local: { url: './photos/1.jpg', label: 'Home' }
];

const QUOTES = [
  { text: "...", author: "..." },
];
```

Optional ICS feed (commented path in `app.js`):

```js
const ICS_FEED_URL = ""; // public Google Calendar ICS via CORS proxy if desired
```

## Run locally

Any static server:

```bash
python3 -m http.server 8080
# or
npx serve .
```

Open `http://localhost:8080`. Service worker requires HTTPS or localhost.

## GitHub Pages

1. Settings → Pages
2. Source: Deploy from a branch
3. Branch: `main` / `/ (root)`
4. Save. Site appears at `https://<username>.github.io/famhub/`

## Notes

- Events and tasks persist only in the browser that created them.
- Photo rotation is 60 s; quote advances by day of month or via button.
- Clear site data to reset storage.
- On the wall tablet, tap **Presence** once to grant camera permission (frames stay on-device). Set the OS screen timeout to 1–2 minutes so releasing the Wake Lock lets the hardware display sleep. Cover the front camera for about a second, then uncover, to toggle Art Mode.
