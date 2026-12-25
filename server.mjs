import { createServer } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const CONTENT_FILE = process.env.CONTENT_FILE ? resolve(process.env.CONTENT_FILE) : join(ROOT, 'data', 'content.json');
const ASSET_DIR = process.env.ASSET_DIR ? resolve(process.env.ASSET_DIR) : join(ROOT, 'dist', 'assets');
const PORT = Number(process.env.PORT || 3000);
const SESSION_TTL = 12 * 60 * 60 * 1000;
const sessions = new Map();
const loginAttempts = new Map();

const collectionSchemas = {
  projects: {
    title: 'Projects',
    fields: [
      ['id', 'ID / slug', 'text', true], ['title', 'Title', 'text', true],
      ['description', 'Short description', 'textarea', true], ['details', 'Full details', 'textarea', true],
      ['image', 'Project image', 'image'], ['cover', 'Optional cover image URL or /assets path', 'urltext'], ['category', 'Category', 'text', true],
      ['technologies', 'Technologies (one per line)', 'list'], ['githubUrl', 'GitHub URL', 'urltext'],
      ['demoUrl', 'Demo URL', 'urltext'], ['demoLabel', 'Optional demo button label', 'text'],
      ['secondaryUrl', 'Optional secondary URL', 'urltext'], ['secondaryLabel', 'Optional secondary button label', 'text']
    ]
  },
  experience: {
    title: 'Experience',
    fields: [
      ['id', 'ID / slug', 'text', true], ['role', 'Role', 'text', true], ['company', 'Company', 'text', true],
      ['period', 'Period', 'text', true], ['description', 'Description', 'textarea', true],
      ['achievements', 'Key achievements (one per line)', 'list'], ['technologies', 'Skills (one per line)', 'list']
    ]
  },
  education: {
    title: 'Education',
    fields: [
      ['id', 'ID / slug', 'text', true], ['degree', 'Degree', 'text', true],
      ['institution', 'Institution', 'text', true], ['period', 'Period', 'text', true],
      ['gpa', 'GPA', 'text'], ['relevantCourses', 'Relevant courses (one per line)', 'list']
    ]
  },
  achievements: {
    title: 'Achievements',
    fields: [
      ['id', 'ID / slug', 'text', true], ['title', 'Title', 'text', true], ['date', 'Date', 'text', true],
      ['description', 'Description', 'textarea', true], ['link', 'Verification URL', 'urltext']
    ]
  },
  blogs: {
    title: 'Writing',
    fields: [
      ['id', 'ID / slug', 'text', true], ['title', 'Title', 'text', true], ['date', 'Date', 'text', true],
      ['description', 'Description', 'textarea', true], ['url', 'Article URL', 'urltext'],
      ['readTime', 'Read time', 'text'], ['tags', 'Tags (one per line)', 'list']
    ]
  },
  skills: {
    title: 'Skills',
    fields: [
      ['id', 'ID / slug', 'text', true], ['name', 'Name', 'text', true],
      ['category', 'Category', 'text'], ['icon', 'Icon URL', 'urltext']
    ]
  }
};

const siteFields = [
  ['pageTitle', 'Browser title'], ['metaDescription', 'Search/social description'], ['name', 'Name'],
  ['heroEyebrow', 'Hero eyebrow'], ['tagline', 'Hero tagline'], ['profileImage', 'Profile image URL'], ['profileImageAlt', 'Profile image alt text'],
  ['navProjects', 'Projects navigation label'], ['navHome', 'Home navigation label'],
  ['projectsNavLabel', 'Projects menu label'], ['aboutNavLabel', 'About menu label'], ['writingNavLabel', 'Writing menu label'],
  ['resumeLabel', 'Résumé label'], ['location', 'Location'], ['contactLabel', 'Contact link label'],
  ['currentLabel', 'Current status label'], ['currentStudy', 'Current education'], ['currentRole', 'Current role'],
  ['skillsTitle', 'Skills heading'], ['skillsSubtitle', 'Skills subheading'],
  ['aboutTitle', 'About heading'], ['aboutSubtitle', 'About subheading'],
  ['experienceTitle', 'Experience card heading'], ['educationTitle', 'Education card heading'],
  ['achievementsTitle', 'Achievements card heading'], ['blogsTitle', 'Writing card heading'],
  ['projectsTitle', 'Projects page heading'], ['projectsSubtitle', 'Projects page subheading'], ['projectsEyebrow', 'Projects eyebrow'],
  ['allProjectsLabel', 'All projects filter label'], ['viewDetailsLabel', 'View details label'],
  ['viewAllLabel', 'View all label'], ['viewCodeLabel', 'View code label'],
  ['liveDemoLabel', 'Live demo label'], ['technologiesLabel', 'Technologies label'],
  ['verificationLabel', 'Verification link label'], ['readMoreLabel', 'Read article label'],
  ['courseworkLabel', 'Coursework label'], ['keyAchievementsLabel', 'Key achievements label'],
  ['emptyProjectsLabel', 'Empty projects message'], ['footerText', 'Footer text'],
  ['githubUrl', 'GitHub URL'], ['linkedinUrl', 'LinkedIn URL'], ['twitterUrl', 'X / Twitter URL'],
  ['vaultUrl', 'Vault profile URL'], ['vaultEyebrow', 'Vault callout label'],
  ['vaultHeading', 'Vault callout heading'], ['vaultDescription', 'Vault callout description'],
  ['vaultCtaLabel', 'Vault callout button label'],
  ['resumeUrl', 'Resume URL'], ['email', 'Email address']
];

function escapeHtml(value = '') {
  return String(value).replace(/[&<>'"]/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  })[character]);
}

function safeUrl(value = '', fallback = '#') {
  const url = String(value).trim();
  if (/^(https?:\/\/|mailto:|\/[^/])/i.test(url)) return escapeHtml(url);
  return fallback;
}

function lines(value = '') {
  return String(value).split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
}

function icon(name, className = '') {
  const paths = {
    external: '<path d="M5 19 19 5M6 5h13v13"/>',
    plus: '<path d="M4 12h16M12 4v16"/>',
    asterisk: '<path stroke-linecap="butt" stroke-width="3.6" d="M12 0v24M0 12h24M3.5 3.5l17 17m0-17-17 17"/>',
    globe: '<circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4.6" ry="10"/><path d="M2 12h20"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/>',
    logout: '<path d="M10 17l5-5-5-5M15 12H3M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/>'
  };
  return `<svg class="icon ${escapeHtml(className)}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name] || paths.arrow}</svg>`;
}

async function getContent() {
  return JSON.parse(await readFile(CONTENT_FILE, 'utf8'));
}

async function saveContent(content) {
  const temporary = `${CONTENT_FILE}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(content, null, 2)}\n`, { mode: 0o600 });
  await rename(temporary, CONTENT_FILE);
}

function send(response, statusCode, body, headers = {}) {
  response.writeHead(statusCode, {
    'content-type': 'text/html; charset=utf-8',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'permissions-policy': 'camera=(), microphone=(), geolocation=()',
    'content-security-policy': "default-src 'self'; img-src 'self' https: data:; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    ...headers
  });
  response.end(body);
}

function redirect(response, location, headers = {}) {
  response.writeHead(303, { location, ...headers });
  response.end();
}

function layout(content, site, { page = 'home', admin = false, title = '' } = {}) {
  const pageTitle = title || site.pageTitle;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${escapeHtml(site.metaDescription)}">
  <meta name="author" content="${escapeHtml(site.name)}">
  <meta name="keywords" content="${escapeHtml(site.name)}, AI developer, software engineer, machine learning, portfolio">
  <meta property="og:title" content="${escapeHtml(pageTitle)}">
  <meta property="og:description" content="${escapeHtml(site.metaDescription)}">
  <meta property="og:type" content="website">
  <meta name="theme-color" content="#f8f8f5">
  <title>${escapeHtml(pageTitle)}</title>
  <link rel="icon" href="/assets/mark.svg">
  <link rel="preload" href="/assets/inter.woff2" as="font" type="font/woff2" crossorigin>
  <meta name="htmx-config" content='{"includeIndicatorStyles":false}'>
  <link rel="stylesheet" href="/styles.css">
  <script src="/vendor/htmx.min.js" defer></script>
  <script src="/app.js" defer></script>
</head>
<body class="${admin ? 'admin-page' : ''}">
  <a class="skip-link" href="#main">Skip to content</a>
  ${admin ? '' : navbar(site, page)}
  <main id="main">${content}</main>
  ${admin ? '' : footer(site)}
  <div id="modal-root"></div>
</body>
</html>`;
}

function navbar(site, page) {
  const projects = page === 'projects';
  return `<header id="top" class="site-header shell">
    <nav class="nav" aria-label="Main navigation">
      <a class="wordmark" href="/" aria-label="SN. ${escapeHtml(site.name)} home">SN<span>.</span></a>
      <button type="button" aria-expanded="false" aria-controls="nav-links" class="menu-toggle" aria-label="Menu"><span></span><span></span></button>
      <div class="nav-links" id="nav-links">
        <a href="/"${!projects ? ' aria-current="page"' : ''}>${escapeHtml(site.navHome)}</a>
        <a href="${projects ? '/projects' : '#projects'}"${projects ? ' aria-current="page"' : ''}>${escapeHtml(site.projectsNavLabel)}</a>
        <a href="/#about">${escapeHtml(site.aboutNavLabel)}</a>
        <a href="/#writing">${escapeHtml(site.writingNavLabel)}</a>
      </div>
      <a class="button contact-link" href="mailto:${escapeHtml(site.email)}">${escapeHtml(site.contactLabel)} ${icon('external')}</a>
    </nav>
  </header>`;
}

function socialLinks(site) {
  return `<div class="socials">${[[site.githubUrl, 'GitHub'], [site.linkedinUrl, 'LinkedIn'], [site.twitterUrl, 'X'], [site.vaultUrl, 'Vault']]
    .filter(([url]) => url)
    .map(([url, label]) => `<a href="${safeUrl(url)}" target="_blank" rel="noreferrer">${label} ${icon('external')}</a>`).join('')}</div>`;
}

function footer(site) {
  return `<footer id="contact"><div class="shell">
    <a class="contact-title" href="mailto:${escapeHtml(site.email)}">${escapeHtml(site.contactLabel)} ${icon('external')}</a>
    <div class="contact-line">
      <a href="mailto:${escapeHtml(site.email)}">${escapeHtml(site.email)}</a>
      ${socialLinks(site)}
    </div>
    <div class="footer-end"><span>${escapeHtml(site.footerText)}</span><a href="#top">Back to top ${icon('arrow','up')}</a></div>
  </div></footer>`;
}

function vaultBanner(site) {
  if (!site.vaultUrl) return '';
  return `<a class="vault-banner" href="${safeUrl(site.vaultUrl)}" target="_blank" rel="noreferrer">
    <div>
      <span class="project-category">${escapeHtml(site.vaultEyebrow || 'ML · DL · NLP · CV library')}</span>
      <strong>${escapeHtml(site.vaultHeading || 'Explore my live ML & AI demos on Vault')}</strong>
      ${site.vaultDescription ? `<span class="vault-banner-copy">${escapeHtml(site.vaultDescription)}</span>` : ''}
    </div>
    <span class="text-link">${escapeHtml(site.vaultCtaLabel || 'Open Vault profile')} ${icon('external')}</span>
  </a>`;
}

function homePage(content) {
  const { site, projects, skills, blogs } = content;
  const [firstName, ...lastName] = site.name.trim().split(/\s+/).map(escapeHtml);
  return `
    <section class="intro shell" aria-labelledby="hero-title">
      <div class="hero">
        <div class="hero-copy">
          <p class="eyebrow">${icon('asterisk')} ${escapeHtml(site.heroEyebrow)}</p>
          <h1 id="hero-title">${firstName}${lastName.length ? `<br>${lastName.join(' ')}` : ''}<span>.</span></h1>
          <p class="tagline">${escapeHtml(site.tagline)}</p>
          ${(site.currentRole || site.currentStudy) ? `<div class="hero-status" aria-label="Current role and study">
            ${site.currentRole ? `<div><span>Interning</span><strong>${escapeHtml(site.currentRole)}</strong></div>` : ''}
            ${site.currentStudy ? `<div><span>Studying</span><strong>${escapeHtml(site.currentStudy)}</strong></div>` : ''}
          </div>` : ''}
          <div class="hero-actions">
            <a class="button primary" href="#projects">${escapeHtml(site.navProjects)} ${icon('arrow','down')}</a>
            ${site.resumeUrl ? `<a class="text-link" href="${safeUrl(site.resumeUrl)}" target="_blank" rel="noreferrer">${escapeHtml(site.resumeLabel)} ${icon('external')}</a>` : ''}
          </div>
        </div>
        <div class="portrait-wrap">
          <span class="registration" aria-hidden="true"></span>
          <img class="portrait" src="${safeUrl(site.profileImage)}" alt="${escapeHtml(site.profileImageAlt)}" fetchpriority="high" width="1254" height="1254">
          <span class="registration" aria-hidden="true"></span>
        </div>
      </div>
      <div class="hero-base">
        <div class="location">${icon('globe')} ${escapeHtml(site.location)} <time data-clock></time></div>
        <a href="#projects" class="scroll-link">${icon('arrow','down')} Scroll to explore</a>
        ${socialLinks(site)}
      </div>
    </section>
    <section class="shell section" id="projects">
      <div class="heading">
        <h2>${escapeHtml(site.projectsTitle)}<span>.</span></h2>
        <a class="text-link" href="/projects">${escapeHtml(site.allProjectsLabel)} ${icon('arrow')}</a>
      </div>
      ${vaultBanner(site)}
      ${projectGrid(projects, site)}
    </section>
    ${aboutSection(content)}
    ${skillsSection(site, skills)}
    ${writingSection(site, blogs)}
  `;
}

function skillsSection(site, skills) {
  return `<section class="shell skills" id="skills">
    <div><h3>${escapeHtml(site.skillsTitle)}</h3><p>${escapeHtml(site.skillsSubtitle)}</p></div>
    <ul>${skills.map((skill) => `<li title="${escapeHtml(skill.category)}">
      ${skill.icon ? `<img src="${safeUrl(skill.icon)}" alt="" width="23" height="23" loading="lazy">` : ''}
      ${escapeHtml(skill.name)}</li>`).join('')}</ul>
  </section>`;
}

function aboutSection({site, experience, education, achievements}) {
  const row = (type, title, item, key) => item ? `
    <button type="button" hx-get="/partials/about/${type}" hx-target="#modal-root" aria-haspopup="dialog">
      <span><strong>${escapeHtml(title)}</strong><span>${escapeHtml(item[key])}</span></span>
      ${icon('plus')}
    </button>` : '';
  return `<section class="shell section about" id="about">
    <div>
      <h2>${escapeHtml(site.aboutTitle)}<span>.</span></h2>
      <p class="bio">${escapeHtml(site.aboutSubtitle)}</p>
      <h3 class="eyebrow">${escapeHtml(site.currentLabel)}</h3>
      <p>${escapeHtml(site.currentRole)}</p><p>${escapeHtml(site.currentStudy)}</p>
    </div>
    <div class="about-links">
      ${row('experience', site.experienceTitle, experience[0], 'company')}
      ${row('education', site.educationTitle, education[0], 'degree')}
      ${row('achievements', site.achievementsTitle, achievements.at(-1), 'title')}
    </div>
  </section>`;
}

function writingSection(site, blogs) {
  return `<section class="shell section" id="writing">
    <div class="heading">
      <h2>${escapeHtml(site.blogsTitle)}<span>.</span></h2>
      <button type="button" class="text-link" hx-get="/partials/about/blogs" hx-target="#modal-root" aria-haspopup="dialog">${escapeHtml(site.viewAllLabel)} ${icon('arrow')}</button>
    </div>
    ${[...blogs].reverse().slice(0, 3).map(blog => `<a class="article" href="${safeUrl(blog.url)}" target="_blank" rel="noreferrer">
      <span>${escapeHtml(blog.date)}</span><strong>${escapeHtml(blog.title)}</strong><span>${escapeHtml(blog.readTime)}</span>${icon('external')}
    </a>`).join('')}
  </section>`;
}

function tags(items = []) {
  return `<div class="tags">${items.map((item) => `<span>${escapeHtml(item)}</span>`).join('')}</div>`;
}

function categoryLabel(value) {
  if (value === 'CV') return 'Computer vision';
  if (value === 'GenAI/LLMs') return 'Generative AI';
  return value.replaceAll('_', ' ');
}

function projectCard(project, site) {
  return `<article class="project-card">
    <button class="project-open" type="button" aria-haspopup="dialog" hx-get="/partials/project/${encodeURIComponent(project.id)}" hx-target="#modal-root">
      <span class="project-image"><img src="${safeUrl(project.cover || project.image)}" alt="" loading="lazy" width="1536" height="1024"></span>
      <span class="project-copy">
        <span class="project-category">${escapeHtml(categoryLabel(project.category))}</span>
        <strong>${escapeHtml(project.title)}</strong>
        ${icon('external')}
      </span>
      <span class="project-description">${escapeHtml(project.description)}</span>
      <span class="sr-only">${escapeHtml(site.viewDetailsLabel)}</span>
    </button>
  </article>`;
}

function projectGrid(projects, site, category = 'all') {
  const selected = category === 'all' ? projects : projects.filter((project) => project.category === category);
  return `<div id="project-grid" class="project-grid" aria-live="polite">${selected.length ? selected.map((project) => projectCard(project, site)).join('') : `<p class="empty-state">${escapeHtml(site.emptyProjectsLabel)}</p>`}</div>`;
}

function projectsPage({site, projects}, selectedCategory = 'all') {
  const categories = [...new Set(projects.map((project) => project.category).filter(Boolean))];
  const filter = (value, label) => {
    const query = value === 'all' ? '' : `?category=${encodeURIComponent(value)}`;
    return `<a class="filter" ${selectedCategory === value ? 'aria-current="page"' : ''}
      href="/projects${query}" hx-get="/partials/project-grid${query}"
      hx-target="#project-grid" hx-swap="outerHTML" hx-sync=".filters:replace"
      hx-push-url="/projects${query}">${escapeHtml(label)}</a>`;
  };
  return `<section class="projects-page shell section">
    <div class="projects-intro">
      <p class="eyebrow">${icon('asterisk')} ${escapeHtml(site.projectsEyebrow)}</p>
      <h1>${escapeHtml(site.projectsTitle)}<span>.</span></h1>
      <p class="tagline">${escapeHtml(site.projectsSubtitle)}</p>
    </div>
    ${vaultBanner(site)}
    <div class="filters" role="group" aria-label="Filter projects">
      ${filter('all', site.allProjectsLabel)}${categories.map((category) => filter(category, categoryLabel(category))).join('')}
    </div>
    ${projectGrid(projects, site, selectedCategory)}
  </section>`;
}

function modal(title, body) {
  return `<dialog class="modal" aria-labelledby="modal-title">
    <div class="modal-surface">
      <div class="modal-head"><h2 id="modal-title">${escapeHtml(title)}</h2><button type="button" class="icon-button" data-close-modal aria-label="Close">${icon('close')}</button></div>
      <div class="modal-body">${body}</div>
    </div>
  </dialog>`;
}

function projectModal(project, site) {
  const actions = [
    project.demoUrl ? `<a class="button" href="${safeUrl(project.demoUrl)}" target="_blank" rel="noreferrer">${escapeHtml(project.demoLabel || site.liveDemoLabel)} ${icon('arrow')}</a>` : '',
    project.secondaryUrl ? `<a class="button button-quiet" href="${safeUrl(project.secondaryUrl)}" target="_blank" rel="noreferrer">${escapeHtml(project.secondaryLabel || 'Explore more')} ${icon('arrow')}</a>` : '',
    project.githubUrl ? `<a class="button button-quiet" href="${safeUrl(project.githubUrl)}" target="_blank" rel="noreferrer">${escapeHtml(site.viewCodeLabel)} ${icon('arrow')}</a>` : ''
  ].filter(Boolean).join('');
  return modal(project.title, `<img class="modal-project-image" src="${safeUrl(project.image)}" alt=""><p class="modal-lead">${escapeHtml(project.details)}</p><h3>${escapeHtml(site.technologiesLabel)}</h3>${tags(project.technologies)}${actions ? `<div class="modal-actions">${actions}</div>` : ''}`);
}

function aboutModal(type, content) {
  const { site } = content;
  if (type === 'experience') return modal(site.experienceTitle, content.experience.map((item) => `<article class="timeline-item"><span></span><h3>${escapeHtml(item.role)}</h3><p class="meta">${escapeHtml(item.company)} · ${escapeHtml(item.period)}</p><p>${escapeHtml(item.description)}</p><h4>${escapeHtml(site.keyAchievementsLabel)}</h4><ul>${item.achievements.map((value) => `<li>${escapeHtml(value)}</li>`).join('')}</ul>${tags(item.technologies)}</article>`).join(''));
  if (type === 'education') return modal(site.educationTitle, content.education.map((item) => `<article class="timeline-item"><span></span><h3>${escapeHtml(item.degree)}</h3><p class="meta">${escapeHtml(item.institution)} · ${escapeHtml(item.period)}${item.gpa ? ` · GPA ${escapeHtml(item.gpa)}` : ''}</p><h4>${escapeHtml(site.courseworkLabel)}</h4>${tags(item.relevantCourses)}</article>`).join(''));
  if (type === 'achievements') return modal(site.achievementsTitle, [...content.achievements].reverse().map((item) => `<article class="list-item"><div><span class="meta">${escapeHtml(item.date)}</span><h3>${escapeHtml(item.title)}</h3></div><p>${escapeHtml(item.description)}</p>${item.link ? `<a class="text-link" href="${safeUrl(item.link)}" target="_blank" rel="noreferrer">${escapeHtml(site.verificationLabel)} ${icon('arrow')}</a>` : ''}</article>`).join(''));
  if (type === 'blogs') return modal(site.blogsTitle, [...content.blogs].reverse().map((item) => `<article class="list-item"><div><span class="meta">${escapeHtml(item.date)} · ${escapeHtml(item.readTime)}</span><h3>${escapeHtml(item.title)}</h3></div><p>${escapeHtml(item.description)}</p>${tags(item.tags)}${item.url ? `<a class="text-link" href="${safeUrl(item.url)}" target="_blank" rel="noreferrer">${escapeHtml(site.readMoreLabel)} ${icon('arrow')}</a>` : ''}</article>`).join(''));
  return '';
}

function parseCookies(request) {
  return Object.fromEntries((request.headers.cookie || '').split(';').map((part) => part.trim().split('=').map(decodeURIComponent)).filter(([key]) => key));
}

function getSession(request) {
  const token = parseCookies(request).portfolio_session;
  const session = token ? sessions.get(token) : null;
  if (!session || session.expiresAt < Date.now()) {
    if (token) sessions.delete(token);
    return null;
  }
  session.expiresAt = Date.now() + SESSION_TTL;
  return session;
}

function sessionCookie(token) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `portfolio_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL / 1000}${secure}`;
}

async function requestBody(request) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 2_000_000) throw new Error('Request body is too large.');
  }
  return Object.fromEntries(new URLSearchParams(body));
}

async function requestMultipart(request) {
  const contentType = request.headers['content-type'] || '';
  const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
  const boundary = boundaryMatch?.[1] || boundaryMatch?.[2];
  if (!boundary) throw new Error('Invalid upload request.');

  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 10 * 1024 * 1024) throw new Error('Upload is too large. Maximum image size is 8 MB.');
    chunks.push(chunk);
  }

  const result = { _files: {} };
  const raw = Buffer.concat(chunks).toString('latin1');
  for (let part of raw.split(`--${boundary}`)) {
    if (!part || part === '--\r\n' || part === '--') continue;
    if (part.startsWith('\r\n')) part = part.slice(2);
    if (part.endsWith('\r\n')) part = part.slice(0, -2);
    if (part.endsWith('--')) part = part.slice(0, -2);
    const separator = part.indexOf('\r\n\r\n');
    if (separator < 0) continue;
    const headers = part.slice(0, separator);
    const payload = part.slice(separator + 4);
    const name = headers.match(/name="([^"]+)"/i)?.[1];
    if (!name) continue;
    const filename = headers.match(/filename="([^"]*)"/i)?.[1];
    if (filename) {
      result._files[name] = {
        filename,
        contentType: headers.match(/content-type:\s*([^\r\n]+)/i)?.[1]?.trim() || 'application/octet-stream',
        data: Buffer.from(payload, 'latin1')
      };
    } else {
      result[name] = Buffer.from(payload, 'latin1').toString('utf8');
    }
  }
  return result;
}

function imageExtension(data) {
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'jpg';
  if (data.length >= 12 && data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  if (data.length >= 6 && ['GIF87a', 'GIF89a'].includes(data.toString('ascii', 0, 6))) return 'gif';
  return null;
}

async function saveProjectImage(file) {
  if (!file?.data?.length) return null;
  if (file.data.length > 8 * 1024 * 1024) throw new Error('Image is too large. Maximum size is 8 MB.');
  const extension = imageExtension(file.data);
  if (!extension) throw new Error('Unsupported image. Use PNG, JPEG, WebP, or GIF.');
  await mkdir(ASSET_DIR, { recursive: true });
  const filename = `project-${Date.now()}-${randomBytes(10).toString('hex')}.${extension}`;
  await writeFile(join(ASSET_DIR, filename), file.data, { flag: 'wx', mode: 0o644 });
  return `/assets/${filename}`;
}

function validMutation(request) {
  if (request.headers['sec-fetch-site'] === 'cross-site') return false;
  const origin = request.headers.origin;
  return !origin || new URL(origin).host === request.headers.host;
}

function loginPage(site, message = '') {
  return layout(`<section class="login-wrap"><div class="login-card"><a class="wordmark" href="/"><span>SN</span></a><p class="eyebrow"><span></span> Private area</p><h1>Portfolio editor</h1><p>Sign in to change the content displayed on your portfolio.</p>${message ? `<div class="form-message error">${escapeHtml(message)}</div>` : ''}<form method="post" action="/admin/login"><label>Password<input type="password" name="password" required autofocus autocomplete="current-password"></label><button class="button" type="submit">Sign in ${icon('arrow')}</button></form><a class="text-link" href="/">← Back to portfolio</a></div></section>`, site, { admin: true, title: 'Portfolio editor — Sign in' });
}

function fieldInput([name, label, type, required], value = '') {
  const safeName = escapeHtml(name);
  const requirement = required ? ' required' : '';
  const normalized = Array.isArray(value) ? value.join('\n') : value;
  if (type === 'image') return `<div class="image-editor wide">
    <label>Image URL or existing /assets path<input type="text" name="${safeName}" value="${escapeHtml(normalized)}" placeholder="Optional when uploading a file"></label>
    <label class="dropzone" data-dropzone tabindex="0">
      <input type="file" name="imageFile" accept="image/png,image/jpeg,image/webp,image/gif">
      <span class="dropzone-symbol">↑</span>
      <strong>Drop project image here</strong>
      <span>or click to browse · PNG, JPEG, WebP or GIF · max 8 MB</span>
      <img class="upload-preview" src="${normalized ? safeUrl(normalized) : ''}" alt="Selected project image preview"${normalized ? '' : ' hidden'}>
    </label>
  </div>`;
  if (type === 'textarea' || type === 'list') return `<label class="${type === 'textarea' ? 'wide' : ''}">${escapeHtml(label)}<textarea name="${safeName}" rows="${type === 'textarea' ? 5 : 3}"${requirement}>${escapeHtml(normalized)}</textarea></label>`;
  return `<label>${escapeHtml(label)}<input type="text" name="${safeName}" value="${escapeHtml(normalized)}"${requirement}></label>`;
}

function itemSummary(item, collection) {
  if (collection === 'experience') return `${item.role || 'Untitled'} — ${item.company || ''}`;
  if (collection === 'education') return `${item.degree || 'Untitled'} — ${item.institution || ''}`;
  return item.title || item.name || item.id || 'Untitled item';
}

function adminCollectionSection(collection, items, csrf, notice = '', noticeType = 'success') {
  const schema = collectionSchemas[collection];
  const itemForm = (item, isNew = false) => {
    const routeId = isNew ? 'new' : encodeURIComponent(item.id);
    const uploadAttributes = collection === 'projects' ? ' enctype="multipart/form-data" hx-encoding="multipart/form-data"' : '';
    return `<details class="editor-item" ${isNew ? '' : ''}>
      <summary><span>${isNew ? `Add ${schema.title.toLowerCase()} item` : escapeHtml(itemSummary(item, collection))}</span><span>${isNew ? '+' : 'Edit'}</span></summary>
      <form class="editor-form" hx-post="/admin/${collection}/${routeId}" hx-target="#admin-${collection}" hx-swap="outerHTML"${uploadAttributes}>
        <input type="hidden" name="csrf" value="${escapeHtml(csrf)}">
        <div class="form-grid">${schema.fields.map((field) => fieldInput(field, item[field[0]])).join('')}</div>
        <div class="editor-actions"><button class="button button-small" type="submit">${isNew ? 'Add item' : 'Save changes'}</button>${isNew ? '' : `<button class="danger-button" type="button" hx-delete="/admin/${collection}/${encodeURIComponent(item.id)}?csrf=${encodeURIComponent(csrf)}" hx-target="#admin-${collection}" hx-swap="outerHTML" hx-confirm="Delete this item? This cannot be undone.">Delete</button>`}</div>
      </form>
    </details>`;
  };
  return `<section class="admin-section" id="admin-${collection}"><div class="admin-section-head"><div><p class="eyebrow"><span></span> Collection</p><h2>${escapeHtml(schema.title)}</h2></div><span class="count">${items.length}</span></div>${notice ? `<div class="form-message ${noticeType === 'error' ? 'error' : 'success'}">${escapeHtml(notice)}</div>` : ''}<div class="editor-list">${items.map((item) => itemForm(item)).join('')}${itemForm({}, true)}</div></section>`;
}

function adminPage(content, session, notice = '') {
  const siteInputs = siteFields.map(([name, label]) => {
    const wide = ['metaDescription', 'tagline', 'skillsSubtitle', 'aboutSubtitle', 'projectsSubtitle', 'footerText'].includes(name);
    return wide ? `<label class="wide">${escapeHtml(label)}<textarea name="${escapeHtml(name)}" rows="2">${escapeHtml(content.site[name])}</textarea></label>` : `<label>${escapeHtml(label)}<input type="text" name="${escapeHtml(name)}" value="${escapeHtml(content.site[name])}"></label>`;
  }).join('');
  return layout(`<header class="admin-header"><div><a class="wordmark" href="/"><span>SN</span></a><div><strong>Portfolio editor</strong><span>Changes publish immediately</span></div></div><div class="admin-header-actions"><a class="button button-small button-quiet" href="/" target="_blank">View site ${icon('arrow')}</a><form method="post" action="/admin/logout"><input type="hidden" name="csrf" value="${escapeHtml(session.csrf)}"><button class="icon-button" title="Sign out" aria-label="Sign out">${icon('logout')}</button></form></div></header><div class="admin-shell">${notice ? `<div class="form-message success">${escapeHtml(notice)}</div>` : ''}<section class="admin-intro"><p class="eyebrow"><span></span> Content management</p><h1>Make the portfolio yours.</h1><p>Edit every piece of public text and every portfolio item below. Saving writes directly to the site’s content store.</p></section><section class="admin-section" id="admin-site"><div class="admin-section-head"><div><p class="eyebrow"><span></span> Global content</p><h2>Site text &amp; links</h2></div>${icon('edit')}</div><form class="editor-form" hx-post="/admin/site" hx-target="#admin-site" hx-swap="outerHTML"><input type="hidden" name="csrf" value="${escapeHtml(session.csrf)}"><div class="form-grid">${siteInputs}</div><button class="button button-small" type="submit">Save site content</button></form></section>${Object.keys(collectionSchemas).map((collection) => adminCollectionSection(collection, content[collection], session.csrf)).join('')}</div>`, content.site, { admin: true, title: 'Portfolio editor' });
}

function adminSiteSection(site, csrf, notice = '') {
  const siteInputs = siteFields.map(([name, label]) => {
    const wide = ['metaDescription', 'tagline', 'skillsSubtitle', 'aboutSubtitle', 'projectsSubtitle', 'footerText'].includes(name);
    return wide ? `<label class="wide">${escapeHtml(label)}<textarea name="${escapeHtml(name)}" rows="2">${escapeHtml(site[name])}</textarea></label>` : `<label>${escapeHtml(label)}<input type="text" name="${escapeHtml(name)}" value="${escapeHtml(site[name])}"></label>`;
  }).join('');
  return `<section class="admin-section" id="admin-site"><div class="admin-section-head"><div><p class="eyebrow"><span></span> Global content</p><h2>Site text &amp; links</h2></div>${icon('edit')}</div>${notice ? `<div class="form-message success">${escapeHtml(notice)}</div>` : ''}<form class="editor-form" hx-post="/admin/site" hx-target="#admin-site" hx-swap="outerHTML"><input type="hidden" name="csrf" value="${escapeHtml(csrf)}"><div class="form-grid">${siteInputs}</div><button class="button button-small" type="submit">Save site content</button></form></section>`;
}

function passwordMatches(candidate) {
  const expected = process.env.ADMIN_PASSWORD || '';
  if (!expected || !candidate) return false;
  const candidateBuffer = Buffer.from(candidate);
  const expectedBuffer = Buffer.from(expected);
  return candidateBuffer.length === expectedBuffer.length && timingSafeEqual(candidateBuffer, expectedBuffer);
}

function loginAllowed(ip) {
  const current = loginAttempts.get(ip);
  if (!current || current.resetAt < Date.now()) {
    loginAttempts.set(ip, { count: 0, resetAt: Date.now() + 15 * 60 * 1000 });
    return true;
  }
  return current.count < 5;
}

function noteFailedLogin(ip) {
  const current = loginAttempts.get(ip) || { count: 0, resetAt: Date.now() + 15 * 60 * 1000 };
  current.count += 1;
  loginAttempts.set(ip, current);
}

async function serveFile(response, path) {
  let candidates = [];
  if (path === '/styles.css' || path === '/app.js') {
    const allowedRoot = join(ROOT, 'public');
    candidates = [{ allowedRoot, file: join(allowedRoot, path.slice(1)) }];
  } else if (path === '/vendor/htmx.min.js') {
    const allowedRoot = join(ROOT, 'node_modules', 'htmx.org', 'dist');
    candidates = [{ allowedRoot, file: join(allowedRoot, 'htmx.min.js') }];
  } else if (path.startsWith('/assets/')) {
    const filename = path.slice('/assets/'.length);
    const legacyAssets = join(ROOT, 'src', 'public');
    candidates = [
      { allowedRoot: ASSET_DIR, file: join(ASSET_DIR, filename) },
      { allowedRoot: legacyAssets, file: join(legacyAssets, filename) }
    ];
  }
  for (const candidate of candidates) {
    if (!normalize(candidate.file).startsWith(`${candidate.allowedRoot}/`)) continue;
    try {
      const fileStat = await stat(candidate.file);
      if (!fileStat.isFile()) continue;
      const mime = { '.css': 'text/css', '.js': 'text/javascript', '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain' }[extname(candidate.file).toLowerCase()] || 'application/octet-stream';
      response.writeHead(200, { 'content-type': mime, 'cache-control': path.startsWith('/assets/') || path.startsWith('/vendor/') ? 'public, max-age=604800' : 'no-cache', 'x-content-type-options': 'nosniff' });
      response.end(await readFile(candidate.file));
      return true;
    } catch {
      // Try the next safe asset location.
    }
  }
  return false;
}

export async function handleRequest(request, response) {
  const requestUrl = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
  const path = requestUrl.pathname;
  if (request.method === 'GET' && await serveFile(response, path)) return;
  const content = await getContent();

  if (request.method === 'GET' && path === '/') return send(response, 200, layout(homePage(content), content.site));
  if (request.method === 'GET' && path === '/project') return redirect(response, '/projects');
  if (request.method === 'GET' && path === '/projects') {
    const category = requestUrl.searchParams.get('category') || 'all';
    return send(response, 200, layout(projectsPage(content, category), content.site, { page: 'projects', title: `${content.site.projectsNavLabel} — ${content.site.name}` }));
  }
  if (request.method === 'GET' && path === '/partials/project-grid') {
    return send(response, 200, projectGrid(content.projects, content.site, requestUrl.searchParams.get('category') || 'all'));
  }
  if (request.method === 'GET' && path.startsWith('/partials/project/')) {
    const id = decodeURIComponent(path.slice('/partials/project/'.length));
    const project = content.projects.find((item) => item.id === id);
    return project ? send(response, 200, projectModal(project, content.site)) : send(response, 404, modal('Not found', '<p>This project no longer exists.</p>'));
  }
  if (request.method === 'GET' && path.startsWith('/partials/about/')) {
    const type = path.slice('/partials/about/'.length);
    const body = aboutModal(type, content);
    return body ? send(response, 200, body) : send(response, 404, 'Not found');
  }

  if (request.method === 'GET' && path === '/admin/login') {
    if (getSession(request)) return redirect(response, '/admin');
    const setupMessage = process.env.ADMIN_PASSWORD ? '' : 'Set ADMIN_PASSWORD in the server environment before signing in.';
    return send(response, 200, loginPage(content.site, setupMessage));
  }
  if (request.method === 'POST' && path === '/admin/login') {
    if (!validMutation(request)) return send(response, 403, loginPage(content.site, 'Request rejected.'));
    const ip = request.socket.remoteAddress || 'unknown';
    if (!loginAllowed(ip)) return send(response, 429, loginPage(content.site, 'Too many attempts. Try again in 15 minutes.'));
    const body = await requestBody(request);
    if (!passwordMatches(body.password)) {
      noteFailedLogin(ip);
      return send(response, 401, loginPage(content.site, process.env.ADMIN_PASSWORD ? 'Incorrect password.' : 'Set ADMIN_PASSWORD in the server environment before signing in.'));
    }
    loginAttempts.delete(ip);
    const token = randomBytes(32).toString('base64url');
    sessions.set(token, { csrf: randomBytes(24).toString('base64url'), expiresAt: Date.now() + SESSION_TTL });
    return redirect(response, '/admin', { 'set-cookie': sessionCookie(token) });
  }

  if (path.startsWith('/admin')) {
    const session = getSession(request);
    if (!session) return request.method === 'GET' ? redirect(response, '/admin/login') : send(response, 401, 'Your session expired. Refresh and sign in again.');
    if (request.method === 'GET' && path === '/admin') return send(response, 200, adminPage(content, session));
    if (request.method === 'POST' && path === '/admin/logout') {
      const body = await requestBody(request);
      if (body.csrf !== session.csrf || !validMutation(request)) return send(response, 403, 'Invalid request.');
      const token = parseCookies(request).portfolio_session;
      sessions.delete(token);
      return redirect(response, '/admin/login', { 'set-cookie': 'portfolio_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
    }
    if (!validMutation(request)) return send(response, 403, 'Invalid request.');
    if (request.method === 'POST' && path === '/admin/site') {
      const body = await requestBody(request);
      if (body.csrf !== session.csrf) return send(response, 403, 'Invalid security token.');
      for (const [name] of siteFields) content.site[name] = String(body[name] || '').trim();
      await saveContent(content);
      return send(response, 200, adminSiteSection(content.site, session.csrf, 'Site content saved.'));
    }
    const match = path.match(/^\/admin\/(projects|experience|education|achievements|blogs|skills)\/([^/]+)$/);
    if (match && (request.method === 'POST' || request.method === 'DELETE')) {
      const [, collection, encodedId] = match;
      const id = decodeURIComponent(encodedId);
      const isMultipart = request.headers['content-type']?.toLowerCase().startsWith('multipart/form-data');
      let body;
      try {
        body = request.method === 'DELETE'
          ? Object.fromEntries(requestUrl.searchParams)
          : isMultipart
            ? await requestMultipart(request)
            : await requestBody(request);
      } catch (error) {
        return send(response, 200, adminCollectionSection(collection, content[collection], session.csrf, error.message, 'error'));
      }
      if (body.csrf !== session.csrf) return send(response, 403, 'Invalid security token.');
      if (request.method === 'DELETE') {
        content[collection] = content[collection].filter((item) => item.id !== id);
        await saveContent(content);
        return send(response, 200, adminCollectionSection(collection, content[collection], session.csrf, 'Item deleted.'));
      }
      const schema = collectionSchemas[collection];
      const item = {};
      for (const [name, , type] of schema.fields) item[name] = type === 'list' ? lines(body[name]) : String(body[name] || '').trim();
      if (!item.id) return send(response, 200, adminCollectionSection(collection, content[collection], session.csrf, 'An ID is required.', 'error'));
      const duplicate = content[collection].some((existing) => existing.id === item.id && existing.id !== id);
      if (duplicate) return send(response, 200, adminCollectionSection(collection, content[collection], session.csrf, 'That ID is already in use.', 'error'));
      if (collection === 'projects' && body._files?.imageFile) {
        try {
          item.image = await saveProjectImage(body._files.imageFile);
        } catch (error) {
          return send(response, 200, adminCollectionSection(collection, content[collection], session.csrf, error.message, 'error'));
        }
      }
      if (collection === 'projects' && !item.image) {
        return send(response, 200, adminCollectionSection(collection, content[collection], session.csrf, 'Add an image file or image URL.', 'error'));
      }
      if (id === 'new') content[collection].push(item);
      else {
        const index = content[collection].findIndex((existing) => existing.id === id);
        if (index < 0) return send(response, 404, 'Item not found.');
        content[collection][index] = item;
      }
      await saveContent(content);
      return send(response, 200, adminCollectionSection(collection, content[collection], session.csrf, id === 'new' ? 'Item added.' : 'Changes saved.'));
    }
  }

  return send(response, 404, layout('<section class="not-found shell"><p class="eyebrow"><span></span> 404</p><h1>Page not found.</h1><a class="button" href="/">Return home</a></section>', content.site));
}

export const server = createServer((request, response) => {
  handleRequest(request, response).catch((error) => {
    console.error(error);
    if (!response.headersSent) send(response, error.message === 'Request body is too large.' ? 413 : 500, '<h1>Something went wrong.</h1>');
    else response.end();
  });
});

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  server.listen(PORT, () => {
    console.log(`Portfolio running at http://localhost:${PORT}`);
    if (!process.env.ADMIN_PASSWORD) console.warn('ADMIN_PASSWORD is not set; /admin login is disabled.');
  });
}
