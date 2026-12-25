import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const testDirectory = await mkdtemp(join(tmpdir(), 'portfolio-test-'));
const testContent = join(testDirectory, 'content.json');
await copyFile(new URL('../data/content.json', import.meta.url), testContent);
process.env.CONTENT_FILE = testContent;
process.env.ASSET_DIR = join(testDirectory, 'assets');
process.env.ADMIN_PASSWORD = 'integration-test-password';

const { server } = await import('../server.mjs');
let baseUrl;

before(async () => {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      baseUrl = `http://127.0.0.1:${address.port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(testDirectory, { recursive: true, force: true });
});

test('public pages and HTMX fragments render', async () => {
  const home = await fetch(`${baseUrl}/`);
  assert.equal(home.status, 200);
  const homeHtml = await home.text();
  assert.match(homeHtml, /Sumedh Navuda/);
  assert.match(homeHtml, /hero-status/);
  assert.match(homeHtml, /Interning/);
  assert.match(homeHtml, /Studying/);
  assert.match(homeHtml, /M\.Tech in CSE \(AI &amp; Decision Science\) at MIT Manipal/);
  assert.match(homeHtml, /Data Science Intern at Niveus Solutions \(part of NTT DATA\)/);
  assert.doesNotMatch(homeHtml, /Embedded &amp; Hardware|C\+\+/);
  assert.doesNotMatch(homeHtml, /Outside of applied AI/);
  assert.match(homeHtml, /Gemini and Agentic AI on Google Cloud/);
  assert.match(homeHtml, /Gemini &amp; Agentic AI/);
  assert.match(homeHtml, /Google Cloud/);
  assert.match(homeHtml, /BigQuery/);
  assert.doesNotMatch(homeHtml, /vault-banner/);
  assert.doesNotMatch(homeHtml, /Résumé/);
  assert.match(homeHtml, />Resume /);
  assert.match(homeHtml, /https:\/\/vault\.sumedhnavuda\.com\/@sumedhnavuda007/);
  assert.match(homeHtml, /Saraswati v2/);
  assert.match(homeHtml, /ML, DL, NLP &amp; CV Projects/);
  assert.match(homeHtml, /hx-get="\/partials\/project\/ml-nlp-vision-vault"/);
  assert.match(homeHtml, /Vault/);
  assert.match(homeHtml, /ChitraWan/);
  assert.match(homeHtml, /Interview Baba/);
  assert.match(homeHtml, /Code0/);
  assert.match(homeHtml, /VINCI/);
  assert.match(homeHtml, /Cropic/);
  assert.match(homeHtml, /Conway/);
  assert.match(homeHtml, /RADOT/);
  assert.match(homeHtml, /Foldway \(Laptop Connect\)/);
  assert.match(homeHtml, /Intersectional Fairness Audits/);
  assert.ok(homeHtml.indexOf('Saraswati v2') < homeHtml.indexOf('Intersectional Fairness Audits'));
  assert.ok(homeHtml.indexOf('Interview Baba') < homeHtml.indexOf('Intersectional Fairness Audits'));
  assert.ok(homeHtml.indexOf('RADOT') < homeHtml.indexOf('Intersectional Fairness Audits'));
  assert.doesNotMatch(homeHtml, /Cloud Code Editor/);
  assert.doesNotMatch(homeHtml, /Face Detection Software/);

  const projects = await fetch(`${baseUrl}/projects?category=${encodeURIComponent('Language Models')}`);
  assert.equal(projects.status, 200);
  const projectsHtml = await projects.text();
  assert.match(projectsHtml, /Saraswati v2/);
  assert.doesNotMatch(projectsHtml, /RADOT/);

  const modal = await fetch(`${baseUrl}/partials/project/saraswati-v2`);
  assert.equal(modal.status, 200);
  const modalHtml = await modal.text();
  assert.match(modalHtml, /<dialog class="modal"/);
  assert.match(modalHtml, /https:\/\/tulullm\.sumedhnavuda\.com/);

  const radotModal = await fetch(`${baseUrl}/partials/project/radot`);
  assert.equal(radotModal.status, 200);
  const radotHtml = await radotModal.text();
  assert.match(radotHtml, /<dialog class="modal"/);
  assert.match(radotHtml, /Waveshare ESP32-S3/);
  assert.doesNotMatch(radotHtml, /prototype|github\.com/i);

  const mlVaultModal = await fetch(`${baseUrl}/partials/project/ml-nlp-vision-vault`);
  assert.equal(mlVaultModal.status, 200);
  const mlVaultHtml = await mlVaultModal.text();
  assert.match(mlVaultHtml, /<dialog class="modal"/);
  assert.match(mlVaultHtml, /https:\/\/vault\.sumedhnavuda\.com\/@sumedhnavuda007/);

  const vaultModal = await fetch(`${baseUrl}/partials/project/vault`);
  assert.equal(vaultModal.status, 200);
  const vaultHtml = await vaultModal.text();
  assert.match(vaultHtml, /https:\/\/vault\.sumedhnavuda\.com"/);
  assert.doesNotMatch(vaultHtml, /@sumedhnavuda007/);
  assert.match(vaultHtml, /https:\/\/github\.com\/sumedhnvda\/vault/);

  const interviewModal = await fetch(`${baseUrl}/partials/project/interview-baba`);
  assert.equal(interviewModal.status, 200);
  const interviewHtml = await interviewModal.text();
  assert.match(interviewHtml, /https:\/\/interview\.sumedhnavuda\.com/);
  assert.match(interviewHtml, /https:\/\/github\.com\/sumedhnvda\/interview-baba/);

  const foldwayModal = await fetch(`${baseUrl}/partials/project/foldway`);
  assert.equal(foldwayModal.status, 200);
  assert.match(await foldwayModal.text(), /https:\/\/foldway\.sumedhnavuda\.com/);

  const conwayModal = await fetch(`${baseUrl}/partials/project/conway`);
  assert.equal(conwayModal.status, 200);
  const conwayHtml = await conwayModal.text();
  assert.match(conwayHtml, /https:\/\/conway\.sumedhnavuda\.com/);
  assert.match(conwayHtml, /https:\/\/github\.com\/sumedhnvda\/conway/);

  const chitraModal = await fetch(`${baseUrl}/partials/project/chitrawan`);
  assert.equal(chitraModal.status, 200);
  assert.match(await chitraModal.text(), /https:\/\/filmmaker\.sumedhnavuda\.com/);

  const code0Modal = await fetch(`${baseUrl}/partials/project/code0`);
  assert.equal(code0Modal.status, 200);
  const code0Html = await code0Modal.text();
  assert.match(code0Html, /https:\/\/code\.sumedhnavuda\.com/);
  assert.match(code0Html, /https:\/\/github\.com\/sumedhnvda\/cloudcodeeditor/);

  const vinciModal = await fetch(`${baseUrl}/partials/project/vinci`);
  assert.equal(vinciModal.status, 200);
  const vinciHtml = await vinciModal.text();
  assert.match(vinciHtml, /https:\/\/vinci-colorizer\.vercel\.app/);
  assert.match(vinciHtml, /https:\/\/github\.com\/sumedhnvda\/Hackmitton-Mysore/);

  const cropicModal = await fetch(`${baseUrl}/partials/project/cropic`);
  assert.equal(cropicModal.status, 200);
  const cropicHtml = await cropicModal.text();
  assert.match(cropicHtml, /https:\/\/cropic\.sumedhnavuda\.com/);
  assert.match(cropicHtml, /https:\/\/github\.com\/sumedhnvda\/GM-uni/);
});

test('admin requires authentication and rejects cross-origin login', async () => {
  const admin = await fetch(`${baseUrl}/admin`, { redirect: 'manual' });
  assert.equal(admin.status, 303);
  assert.equal(admin.headers.get('location'), '/admin/login');

  const rejected = await fetch(`${baseUrl}/admin/login`, {
    method: 'POST',
    headers: { origin: 'https://attacker.example', 'content-type': 'application/x-www-form-urlencoded' },
    body: 'password=integration-test-password',
    redirect: 'manual'
  });
  assert.equal(rejected.status, 403);
});

test('authenticated content add and delete publishes immediately', async () => {
  const login = await fetch(`${baseUrl}/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'password=integration-test-password',
    redirect: 'manual'
  });
  assert.equal(login.status, 303);
  const cookie = login.headers.get('set-cookie').split(';', 1)[0];

  const admin = await fetch(`${baseUrl}/admin`, { headers: { cookie } });
  assert.equal(admin.status, 200);
  const adminHtml = await admin.text();
  assert.match(adminHtml, /data-dropzone/);
  const csrf = adminHtml.match(/name="csrf" value="([^"]+)"/)?.[1];
  assert.ok(csrf);

  const fields = new URLSearchParams({
    csrf,
    id: 'integration-test-skill',
    name: 'Integration test skill',
    category: 'Verification',
    icon: ''
  });
  const added = await fetch(`${baseUrl}/admin/skills/new`, {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' },
    body: fields
  });
  assert.equal(added.status, 200);

  const publishedHome = await fetch(`${baseUrl}/`);
  assert.match(await publishedHome.text(), /Integration test skill/);
  assert.match(await readFile(testContent, 'utf8'), /integration-test-skill/);

  const deleted = await fetch(`${baseUrl}/admin/skills/integration-test-skill?csrf=${encodeURIComponent(csrf)}`, {
    method: 'DELETE',
    headers: { cookie }
  });
  assert.equal(deleted.status, 200);

  const cleanedHome = await fetch(`${baseUrl}/`);
  assert.doesNotMatch(await cleanedHome.text(), /Integration test skill/);

  const projectForm = new FormData();
  projectForm.set('csrf', csrf);
  projectForm.set('id', 'uploaded-image-project');
  projectForm.set('title', 'Uploaded image project');
  projectForm.set('description', 'Verifies project image uploads.');
  projectForm.set('details', 'A temporary integration test project.');
  projectForm.set('image', '');
  projectForm.set('category', 'CV');
  projectForm.set('technologies', 'Node.js\nHTMX');
  projectForm.set('githubUrl', '');
  projectForm.set('demoUrl', '');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  projectForm.set('imageFile', new Blob([png], { type: 'image/png' }), 'project.png');

  const uploaded = await fetch(`${baseUrl}/admin/projects/new`, {
    method: 'POST',
    headers: { cookie },
    body: projectForm
  });
  assert.equal(uploaded.status, 200);
  const savedContent = JSON.parse(await readFile(testContent, 'utf8'));
  const savedProject = savedContent.projects.find((project) => project.id === 'uploaded-image-project');
  assert.match(savedProject.image, /^\/assets\/project-[a-z0-9-]+\.png$/);

  const servedImage = await fetch(`${baseUrl}${savedProject.image}`);
  assert.equal(servedImage.status, 200);
  assert.equal(servedImage.headers.get('content-type'), 'image/png');

  const deletedProject = await fetch(`${baseUrl}/admin/projects/uploaded-image-project?csrf=${encodeURIComponent(csrf)}`, {
    method: 'DELETE',
    headers: { cookie }
  });
  assert.equal(deletedProject.status, 200);
});

test('homepage navigation, artwork and local fonts resolve', async () => {
  const html = await (await fetch(baseUrl)).text();
  for (const section of ['projects', 'about', 'writing']) {
    assert.ok(html.includes(`href="/#${section}"`) || html.includes(`href="#${section}"`));
    assert.ok(html.includes(`id="${section}"`));
  }
  const { site, projects } = JSON.parse(await readFile(testContent, 'utf8'));
  for (const { id, cover, image, directUrl } of projects) {
    if (directUrl) {
      assert.ok(html.includes(`href="${directUrl}"`));
    } else {
      assert.ok(html.includes(`hx-get="/partials/project/${id}"`));
      const details = await (await fetch(`${baseUrl}/partials/project/${id}`)).text();
      assert.ok(details.includes(`src="${image}"`));
    }
    assert.ok(html.includes(`src="${cover || image}"`));
  }
  assert.ok(html.includes(`src="${site.profileImage}"`));
  const assets = new Set([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(match => match[1]));
  assets.add('/assets/plex-mono.woff2');
  for (const path of assets) {
    const response = await fetch(baseUrl + path);
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get('content-type'), /^(image\/|font\/woff2)/);
    assert.ok((await response.arrayBuffer()).byteLength > 0);
  }
});

test('project archive exposes only categories with projects and supports filter URLs', async () => {
  const html = await (await fetch(`${baseUrl}/projects`)).text();
  const filters = [...html.matchAll(/class="filter"[^>]*?href="([^"]+)"/g)].map(match => match[1]);
  const { projects } = JSON.parse(await readFile(testContent, 'utf8'));
  const categories = [...new Set(projects.map(project => project.category))];
  assert.deepEqual(filters, ['/projects', ...categories.map(value => `/projects?category=${encodeURIComponent(value)}`)]);
  for (const filter of filters) {
    const response = await fetch(baseUrl + filter);
    const body = await response.text();
    assert.match(body, /class="project-open"/);
    assert.match(body, /class="filter" aria-current="page"/);
    assert.doesNotMatch(body, /class="empty-state"/);
  }
});
