const clock = document.querySelector('[data-clock]');
if (clock) {
  const indiaTime = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true
  });
  function updateTime() {
    clock.textContent = indiaTime.format(new Date()) + ' IST';
  }
  updateTime();
  setInterval(updateTime, 10000);
}

function closeMenu() {
  document.querySelector('.menu-toggle')?.setAttribute('aria-expanded', 'false');
}
document.addEventListener('focusin', (event) => {
  if (!event.target.closest('.nav')) closeMenu();
});

document.addEventListener('click', (event) => {
  const menu = event.target.closest('.menu-toggle');
  if (menu) menu.setAttribute('aria-expanded', menu.getAttribute('aria-expanded') !== 'true');
  else closeMenu();
  const closeButton = event.target.closest('[data-close-modal]');
  if (closeButton) closeButton.closest('dialog').close();

  const dialog = event.target.closest('dialog.modal');
  if (dialog && event.target === dialog) dialog.close();
});

document.addEventListener('keydown', (event) => {
  const menu = document.querySelector('.menu-toggle');
  if (event.key === 'Escape' && menu?.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    menu.focus();
  }
  const dropzone = event.target.closest?.('[data-dropzone]');
  if (dropzone && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    dropzone.querySelector('input[type="file"]')?.click();
  }
});

function previewUpload(input) {
  const file = input.files?.[0];
  const preview = input.closest('[data-dropzone]')?.querySelector('.upload-preview');
  if (!file || !preview) return;
  const reader = new FileReader();
  reader.addEventListener('load', () => {
    preview.src = reader.result;
    preview.hidden = false;
  });
  reader.readAsDataURL(file);
}

document.addEventListener('change', (event) => {
  if (event.target.matches('[data-dropzone] input[type="file"]')) previewUpload(event.target);
});

for (const eventName of ['dragenter', 'dragover']) {
  document.addEventListener(eventName, (event) => {
    const dropzone = event.target.closest('[data-dropzone]');
    if (!dropzone) return;
    event.preventDefault();
    dropzone.classList.add('dragging');
  });
}

for (const eventName of ['dragleave', 'drop']) {
  document.addEventListener(eventName, (event) => {
    const dropzone = event.target.closest('[data-dropzone]');
    if (!dropzone) return;
    event.preventDefault();
    dropzone.classList.remove('dragging');
    if (eventName !== 'drop') return;
    const image = [...event.dataTransfer.files].find((file) => file.type.startsWith('image/'));
    if (!image) return;
    const input = dropzone.querySelector('input[type="file"]');
    const transfer = new DataTransfer();
    transfer.items.add(image);
    input.files = transfer.files;
    previewUpload(input);
  });
}

document.addEventListener('htmx:beforeSwap', (event) => {
  if (event.detail.xhr.status === 401) window.location.assign('/admin/login');
});

document.addEventListener('htmx:afterSwap', (event) => {
  const filter = event.detail.requestConfig?.elt?.closest('.filter');
  if (filter) {
    filter.parentElement.querySelector('[aria-current]')?.removeAttribute('aria-current');
    filter.setAttribute('aria-current', 'page');
  }
  const dialog = event.detail.target?.querySelector('dialog.modal');
  if (dialog && !dialog.open) {
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    dialog.showModal();
  }
});

// Sample the local portrait once. Moving the pointer only moves a CSS mask.
function makeTypePortrait(image) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const columns = 90;
  const rows = 60;
  canvas.width = columns;
  canvas.height = rows;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, columns, rows);
  const pixels = ctx.getImageData(0, 0, columns, rows).data;
  canvas.width = canvas.height = 1080;
  ctx.fillStyle = getComputedStyle(document.body).backgroundColor;
  ctx.fillRect(0, 0, 1080, 1080);
  ctx.font = 'bold 20px monospace';
  ctx.fillStyle = '#193eff';
  const glyphs = ' .:+/1#%@';
  for (let i = 0; i < columns * rows; i++) {
    const ink = 1 - pixels[4 * i] / 255;
    ctx.fillText(glyphs[Math.round(ink * (glyphs.length - 1))], i % columns * 12, Math.floor(i / columns) * 18 + 16);
  }
  image.after(canvas);
  return canvas;
}

const portrait = document.querySelector('.portrait');
if (portrait && new URL(portrait.src).origin === location.origin &&
    matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) {
  let typePortrait;
  portrait.addEventListener('pointermove', (event) => {
    if (!portrait.naturalWidth) return;
    typePortrait ??= makeTypePortrait(portrait);
    typePortrait?.style.setProperty('--x', event.offsetX + 'px');
    typePortrait?.style.setProperty('--y', event.offsetY + 'px');
  });
}
