import { access, copyFile, mkdir, readFile, readdir } from 'node:fs/promises';

const required = [
  'server.mjs',
  'public/styles.css',
  'public/app.js',
  'data/content.json',
  'node_modules/htmx.org/dist/htmx.min.js',
  'src/public/inter.woff2',
  'src/public/plex-mono.woff2',
  'src/public/mark.svg',
  'src/public/portrait.webp',
  'src/public/photo.jpeg',
  'src/public/googlecloud.svg',
  'src/public/googlebigquery.svg',
  'src/public/googlegemini.svg',
  'src/public/huggingface.svg',
  'src/public/saraswati-cover.webp',
  'src/public/saraswati-ocr.png',
  'src/public/ml-vault-cover.webp',
  'src/public/vault-cover.webp',
  'src/public/vault-preview.webp',
  'src/public/chitrawan-cover.webp',
  'src/public/chitrawan-frames.webp',
  'src/public/interviewbaba-cover.webp',
  'src/public/interviewbaba-preview.webp',
  'src/public/code0-cover.webp',
  'src/public/vinci-cover.webp',
  'src/public/cropic-cover.webp',
  'src/public/conway-cover.webp',
  'src/public/conway-desktop.png',
  'src/public/radot-cover.webp',
  'src/public/radot-sim.png',
  'src/public/foldway-cover.webp',
  'src/public/foldway-desktop.png',
  'src/public/fairness-cover.webp',
  'src/public/fairness-figure.png'
];
await Promise.all(required.map((file) => access(file)));
await mkdir('dist/assets', { recursive: true });
await mkdir('dist/vendor', { recursive: true });
await copyFile('public/styles.css', 'dist/styles.css');
await copyFile('public/app.js', 'dist/app.js');
await copyFile('node_modules/htmx.org/dist/htmx.min.js', 'dist/vendor/htmx.min.js');
await Promise.all((await readdir('src/public')).map(async (filename) => {
  await copyFile(`src/public/${filename}`, `dist/assets/${filename}`);
}));
const content = JSON.parse(await readFile('data/content.json', 'utf8'));
for (const key of ['site', 'skills', 'projects', 'experience', 'education', 'achievements', 'blogs']) {
  if (!(key in content)) throw new Error(`Missing content section: ${key}`);
}
for (const key of ['skills', 'projects', 'experience', 'education', 'achievements', 'blogs']) {
  if (!Array.isArray(content[key])) throw new Error(`${key} must be an array.`);
  const ids = content[key].map((item) => item.id);
  if (ids.some((id) => !id)) throw new Error(`${key} contains an item without an ID.`);
  if (new Set(ids).size !== ids.length) throw new Error(`${key} contains duplicate IDs.`);
}
console.log('Build passed: server and content are valid; assets are ready in dist/assets.');
