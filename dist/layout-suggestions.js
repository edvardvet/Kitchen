const suggestionOptions = ['fridge', 'sink', 'stove', 'dishwasher', 'drawers', 'wallCabinet', 'island'];
const suggestionTypes = {
  line: 'Прямая кухня', side: 'Кухня вдоль боковой стены',
  corner: 'Угловая кухня', island: 'Кухня с островом'
};

function suggestLayouts(w, d, options) {
  if (![w, d].every(n => Number.isInteger(n) && n >= 180 && n <= 900)
      || !options.length || options.some(type => !suggestionOptions.includes(type))) return [];

  const requested = new Set(options);
  const base = {...preset('ash', 'empty'), w, d};
  const sink = {type:'sink', width:60};
  // Keep the dishwasher adjacent to the sink whenever both are selected.
  const wet = [requested.has('sink') && sink, requested.has('dishwasher') && {type:'dishwasher'}].filter(Boolean);
  const groups = [
    [{type:'fridge'}], wet, [{type:'drawers', width:60}], [{type:'stove'}]
  ].filter(group => group.length && requested.has(group[0].type));
  if (!groups.length) groups.push([{type:'cupboard', width:60}]);
  const candidates = [];
  const seen = new Set();

  function tryLayout(kind, first, second = [], fromRight = false) {
    const room = {...base, items:[]};
    const add = (spec, x, z, r = 0) => {
      const item = {...spec, x, z, r, id:room.items.length + 1};
      if (!fits(room, item)) return false;
      room.items.push(item);
      return true;
    };
    let edge = fromRight ? w : 0;
    for (const spec of first) {
      const width = itemSpec(spec).w;
      if (fromRight) edge -= width;
      if (!add(spec, edge, 0)) return;
      if (!fromRight) edge += width;
    }
    if (kind === 'corner' && edge > w - 60) return;
    let depth = kind === 'corner' ? 60 : 0;
    for (const spec of second) {
      if (!add(spec, w - 60, depth, 1)) return;
      depth += itemSpec(spec).w;
    }
    if (requested.has('island')) {
      const available = w - (kind === 'side' || kind === 'corner' ? 60 : 0) - 180;
      const width = widths.island.filter(value => value <= available).at(-1);
      if (!width || d < 320 || !add({type:'island', width}, Math.floor((available + 180 - width) / 2), 150)) return;
    }
    if (requested.has('wallCabinet')) {
      const low = room.items.filter(item => itemSpec(item).top && item.type !== 'island');
      const width = 60;
      const placed = low.some(item => add({type:'wallCabinet', width}, item.x + (item.r === 1 ? 25 : 0), item.z, item.r))
        || add({type:'wallCabinet', width}, 0, 0);
      if (!placed) return;
    }
    const signature = room.items.map(({type,x,z,r}) => [type,x,z,r].join('/')).sort().join(';');
    if (seen.has(signature)) return;
    seen.add(signature);
    const sinkItem = room.items.find(item => item.type === 'sink');
    const stove = room.items.find(item => item.type === 'stove');
    // Prefer a usable preparation surface between sink and hob and a tall unit at an end.
    const distance = sinkItem && stove ? Math.hypot(sinkItem.x-stove.x,sinkItem.z-stove.z) : 0;
    const fridge = room.items.find(item => item.type === 'fridge');
    const tallAtEnd = !fridge || fridge.x === 0 || fridge.x === w-60 || fridge.z === 0 && fridge.r === 1;
    const drawers = room.items.find(item => item.type === 'drawers');
    const middle = (value,a,b) => value > Math.min(a,b) && value < Math.max(a,b);
    const prepBetween = drawers && sinkItem && stove && (
      drawers.r === 0 && sinkItem.r === 0 && stove.r === 0 && middle(drawers.x,sinkItem.x,stove.x)
      || drawers.r === 1 && sinkItem.r === 1 && stove.r === 1 && middle(drawers.z,sinkItem.z,stove.z)
    );
    const score = (tallAtEnd ? 18 : 0) + (distance ? 22-Math.abs(150-distance)/5 : 0) + (prepBetween ? 6 : 0);
    candidates.push({room, kind, score});
  }

  function placeGroups(remaining, ordered = []) {
    if (remaining.length) {
      remaining.forEach((group,index) => placeGroups(remaining.filter((_,i) => i !== index), [...ordered, group]));
      return;
    }
    const all = ordered.flat();
    tryLayout('line', all);
    tryLayout('line', all, [], true);
    tryLayout('side', [], all);
    for (let split = 1; split < ordered.length; split++) {
      tryLayout('corner', ordered.slice(0,split).flat(), ordered.slice(split).flat());
    }
  }

  placeGroups(groups);
  candidates.sort((a,b) => b.score - a.score);
  const first = candidates[0];
  if (!first) return [];
  const second = (first.kind !== 'corner' && candidates.find(candidate => candidate.kind === 'corner'))
    || candidates.find(candidate => candidate.kind !== first.kind) || candidates[1];
  return [first,second].filter(Boolean).map(({room,kind}) => ({
    room,
    title: requested.has('island') ? suggestionTypes.island : suggestionTypes[kind],
    detail: kind === 'corner' ? 'Модули вдоль двух стен' : kind === 'side' ? 'Модули вдоль боковой стены' : 'Модули вдоль задней стены'
  }));
}
