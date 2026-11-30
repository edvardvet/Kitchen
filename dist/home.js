const cover = document.querySelector('.cover-photo');
const frames = [...cover.querySelectorAll('.cover-frame')];
const slideButtons = [...cover.querySelectorAll('[data-cover]')];
const playback = document.getElementById('cover-play');
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
let activeSlide = 0;
let paused = motionPreference.matches;
let coverVisible = false;
let timer;

function showSlide(index) {
  activeSlide = index;
  frames.forEach((frame, position) => {
    const isCurrent = position === index;
    frame.classList.toggle('current', isCurrent);
    frame.setAttribute('aria-hidden', String(!isCurrent));
    slideButtons[position].setAttribute('aria-pressed', String(isCurrent));
  });
  document.getElementById('cover-caption').textContent = slideButtons[index].ariaLabel;
}

function scheduleSlides() {
  clearTimeout(timer);
  if (paused || !coverVisible || document.hidden) return;
  timer = setTimeout(() => {
    showSlide((activeSlide + 1) % frames.length);
    scheduleSlides();
  }, 6500);
}

function setSlidePlayback(shouldPause) {
  paused = shouldPause;
  playback.dataset.paused = String(paused);
  playback.ariaLabel = paused ? 'Запустить показ' : 'Приостановить показ';
  scheduleSlides();
}

slideButtons.forEach((button, index) => button.addEventListener('click', () => {
  showSlide(index);
  setSlidePlayback(true);
}));
playback.addEventListener('click', () => setSlidePlayback(!paused));
motionPreference.addEventListener('change', event => setSlidePlayback(event.matches));
document.addEventListener('visibilitychange', scheduleSlides);
new IntersectionObserver(([entry]) => {
  coverVisible = entry.isIntersecting;
  scheduleSlides();
}, {threshold: 0.35}).observe(cover);
cover.querySelector('.cover-controls').hidden = false;
setSlidePlayback(paused);

const preview = document.getElementById('material-preview');
const previewContext = preview.getContext('2d');
const materialName = document.getElementById('material-name');
const materialLink = document.getElementById('material-try');
const materialButtons = [];

function selectMaterial(button, type, key, material) {
  for (const candidate of materialButtons) {
    candidate.setAttribute('aria-pressed', String(candidate === button));
  }
  previewContext.drawImage(kitchenFinishPreview(type, key), 0, 0, preview.width, preview.height);
  preview.setAttribute('aria-label', 'Образец материала: ' + material.name);
  materialName.textContent = material.name;
  materialLink.href = 'planner.html?' + new URLSearchParams({[type]: key});
}

for (const [container, type, options] of [
  ['home-facades', 'finish', finishes],
  ['home-counters', 'counter', counters]
]) {
  for (const [key, material] of Object.entries(options)) {
    const button = document.createElement('button');
    const swatch = document.createElement('i');
    swatch.setAttribute('aria-hidden', 'true');
    swatch.style.backgroundColor = material.color;
    button.type = 'button';
    button.setAttribute('aria-pressed', 'false');
    button.append(swatch, material.name);
    button.addEventListener('click', () => selectMaterial(button, type, key, material));
    document.getElementById(container).append(button);
    materialButtons.push(button);
  }
}
selectMaterial(materialButtons[0], 'finish', 'walnut', finishes.walnut);
