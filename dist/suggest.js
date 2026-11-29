const form = document.getElementById('suggest-form');
const results = document.getElementById('suggest-results');
const statusLine = document.getElementById('suggest-status');
const resultNote = document.getElementById('suggest-note');
const currency = new Intl.NumberFormat('ru-RU', {style:'currency', currency:'RUB', maximumFractionDigits:0});
const planLabels = {fridge:'Х', sink:'М', stove:'П', dishwasher:'ПМ', drawers:'Я', wallCabinet:'Ш', island:'О', cupboard:'Т'};

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function planPreview(room) {
  const frame = element('div', '', 'suggest-plan');
  const plan = element('div', '', 'suggest-room');
  plan.style.setProperty('--ratio', room.w / room.d);
  const names = room.items.map(item => catalog[item.type].name);
  frame.setAttribute('role', 'img');
  frame.setAttribute('aria-label', 'План сверху: ' + names.join(', '));
  for (const item of room.items) {
    const rect = footprint(item);
    const tile = element('span', planLabels[item.type], 'suggest-plan-item');
    tile.dataset.module = item.type;
    tile.title = catalog[item.type].name;
    Object.assign(tile.style, {
      left: item.x / room.w * 100 + '%',
      top: item.z / room.d * 100 + '%',
      width: rect.w / room.w * 100 + '%',
      height: rect.d / room.d * 100 + '%'
    });
    plan.append(tile);
  }
  frame.append(plan);
  return frame;
}

function resultCard({room, title, detail}) {
  const card = element('article', '', 'suggest-card');
  const edit = element('a', 'Открыть в 3D', 'pill primary');
  edit.href = 'planner.html?' + new URLSearchParams({layout:JSON.stringify(room)});
  card.append(element('h3', title), element('p', detail), planPreview(room),
    element('strong', currency.format(estimate(room).total)), edit);
  return card;
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const options = new FormData(form).getAll('items');
  const w = document.getElementById('room-width').valueAsNumber;
  const d = document.getElementById('room-depth').valueAsNumber;
  const layouts = suggestLayouts(w, d, options);
  results.replaceChildren(...layouts.map(resultCard));
  resultNote.hidden = !layouts.length;
  if (!options.length) statusLine.textContent = 'Выберите хотя бы один предмет.';
  else if (!layouts.length) statusLine.textContent = options.includes('island')
    ? 'Для острова и выбранных модулей не хватает места. Попробуйте убрать остров или проверить размеры.'
    : 'Выбранные предметы не помещаются в доступных планировках. Проверьте размеры или уберите один из модулей.';
  else if (layouts.length === 1) statusLine.textContent = 'С выбранными размерами и модулями подошёл один вариант.';
  else statusLine.textContent = 'Сравните два варианта для комнаты ' + w + ' × ' + d + ' см.';
});
