# Sumedh's HTMX portfolio

A small server-rendered portfolio powered by Node.js and HTMX. There is no React runtime, bundler, database, or external script CDN. Public content is stored in `data/content.json` and can be managed from the password-protected `/admin` editor.

## Run locally

Node.js 20 or newer is required.

```bash
npm install
ADMIN_PASSWORD='choose-a-long-private-password' npm run dev
```

Open `http://localhost:3000`. The editor is at `http://localhost:3000/admin`.

## Production

Set these environment variables in the hosting provider:

- `ADMIN_PASSWORD`: required; use a long, unique password. The admin login is disabled when it is missing.
- `NODE_ENV=production`: enables the `Secure` flag on the session cookie. Production must use HTTPS.
- `PORT`: optional; defaults to `3000` and is normally supplied by the host.

Then start the app with:

```bash
npm start
```

The host must provide persistent disk storage for `data/content.json` and `dist/assets`. Admin content edits are written atomically, while uploaded project images are validated and saved under `dist/assets`. On hosts with ephemeral filesystems, mount persistent volumes for both locations.

## Content and assets

Profile text, navigation labels, links, projects, experience, education, achievements, writing, and skills are editable from `/admin`. Project images can be dragged into the upload area, selected through the file picker, or supplied as an HTTPS URL. Uploaded images are limited to 8 MB and validated as PNG, JPEG, WebP, or GIF.

The homepage features the first two projects and the last three writing entries. The full project archive at `/projects` builds filters from the project categories. Each project can have a separate cover URL. If left blank, the gallery uses the uploaded project image. Opening a project always shows its project image.

The homepage clock displays India Standard Time. Local assets include Inter and IBM Plex Mono from Fontsource and toolkit icons from Simple Icons. License files live alongside them in `src/public`. See [artwork notes](docs/artwork.md) for the portrait and cover prompts.

Bundled artwork and originals include:

- `/assets/portrait.webp`
- `/assets/editor.webp`
- `/assets/recognition.webp`
- `/assets/photo.jpeg`
- `/assets/project1.png`
- `/assets/project2.png`

Run `npm run build` to validate the app and prepare the base images in `dist/assets`.

The small files `public/styles.css` and `public/app.js` are required. The CSS provides the complete responsive design, and the framework-free JavaScript provides mobile navigation, the portrait hover effect, dialogs, HTMX UI state, and drag-and-drop image previews. Run `npm test` to check rendering, asset delivery, filtering, and editor operations with a temporary content file.
