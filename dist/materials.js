// Shared, deterministic finishes. Construct each texture on first use and reuse it for the session.
const kitchenSurfaces = (() => {
  const materials = new Map();
  const palettes = new Map();
  const canvasCache = new Map();
  const size = 512;
  const paint = {
    graphite: '#454747', sage: '#81947d', chalk: '#e4ddc9',
    terracotta: '#b9755a', navy: '#3c5163'
  };

  function randomFor(name) {
    let seed = 2166136261;
    for (const character of name) seed = Math.imul(seed ^ character.charCodeAt(0), 16777619);
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function surfaceCanvas(name, base, draw) {
    if (canvasCache.has(name)) return canvasCache.get(name);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const random = randomFor(name);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    draw(ctx, random);
    canvasCache.set(name, canvas);
    return canvas;
  }

  function texture(name, canvas) {
    const map = new THREE.CanvasTexture(canvas);
    map.name = name;
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 4;
    return map;
  }

  function grain(ctx, random, width, height, base, strength) {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, width, height);
    // Narrow, gently meandering ribbons show the direction even at cabinet scale.
    ctx.lineCap = 'round';
    const phase = random() * Math.PI * 2;
    for (let x = -9; x < width + 9; x += .9 + random() * 2.4) {
      const alpha = (.03 + random() * .14) * strength;
      ctx.strokeStyle = random() < .45 ? 'rgba(255,229,181,' + alpha + ')' : 'rgba(48,27,15,' + alpha + ')';
      ctx.lineWidth = .5 + random() * 2.3;
      ctx.beginPath();
      for (let step = 0; step <= 20; step++) {
        const y = step * height / 20;
        const bend = 4 * Math.sin(step * .26 + phase + .011 * x) + 1.7 * Math.cos(step * .6 - .019 * x);
        if (step) ctx.lineTo(x + bend, y);
        else ctx.moveTo(x + bend, y);
      }
      ctx.stroke();
    }
    for (let i = 0; i < width * height / 65; i++) {
      ctx.fillStyle = random() > .58 ? '#e6bd8524' : '#452d2019';
      ctx.fillRect(random() * width, random() * height, .55 + random(), 1.5 + random() * 7);
    }
  }

  function dust(ctx, random, count, grainSize = 1.5) {
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = random() > .5 ? '#ffffff30' : '#473c3120';
      const s = .45 + random() * grainSize;
      ctx.fillRect(random() * size, random() * size, s, s);
    }
  }

  function veins(ctx, random, bold) {
    const count = bold ? 9 : 4;
    for (let k = 0; k < count; k++) {
      let x = -35, y = -135 + random() * 700;
      const points = [[x,y]];
      const slope = .22 + random() * .6;
      while (x < size + 35) {
        const dx = 8 + random() * 16;
        x += dx;
        y += slope * dx + (random() - .5) * 18;
        points.push([x,y]);
      }
      for (const [lineWidth, ink] of [[bold ? 11 : 6,'#9f95891e'], [bold ? 3.4 : 1.7,'#8d857841'], [1,'#827b7259']]) {
        ctx.lineWidth = lineWidth; ctx.strokeStyle = ink; ctx.lineJoin = 'round';
        ctx.beginPath();
        points.forEach(([px,py], index) => index ? ctx.lineTo(px,py) : ctx.moveTo(px,py));
        ctx.stroke();
      }
    }
  }

  function stoneCanvas(key) {
    const base = {quartz:'#e9e1cf',compact:'#a49c8b',marble:'#edece5',terrazzo:'#dbcdb5'}[key];
    return surfaceCanvas(key, base, (ctx, random) => {
      dust(ctx,random,8500);
      if (key === 'marble' || key === 'quartz') veins(ctx, random, key === 'marble');
      if (key !== 'terrazzo') return;
      const chips = ['#bf987d','#97958a','#f6ead2','#676861','#a78c73','#eae4d6'];
      for (let i = 0; i < 2600; i++) {
        const x = random()*size, y = random()*size, radius = .8 + 4.3 * random() ** 2;
        ctx.fillStyle = chips[Math.floor(random()*chips.length)];
        ctx.beginPath();
        for (let side = 0; side < 5; side++) {
          const angle = (side + random() * .35) * Math.PI * .4;
          const px = x + Math.cos(angle) * radius, py = y + Math.sin(angle) * radius * (.4 + random() * .7);
          if (side) ctx.lineTo(px,py);
          else ctx.moveTo(px,py);
        }
        ctx.closePath(); ctx.fill();
      }
    });
  }

  function floorMap(key) {
    if (key === 'floor-oak') return texture(key, surfaceCanvas(key, '#97795a', (ctx,random) => {
      const boards = ['#b59b7d','#c2a786','#b7a185','#c6ad8c','#af9476','#bea385'];
      const boardWidth = size / 12, boardLength = size / 2;
      for (let col = 0; col < 12; col++) {
        const offset = ((col * 3) % 7) * boardLength / 7;
        for (let row = -1; row < 2; row++) {
          ctx.save();
          ctx.translate(col * boardWidth + .7, offset + row * boardLength + .8);
          ctx.beginPath(); ctx.rect(0,0,boardWidth - 1.1,boardLength - 1.3); ctx.clip();
          grain(ctx,random,boardWidth,boardLength,boards[Math.floor(random()*boards.length)],.75);
          ctx.restore();
        }
      }
    }));
    const dark = key === 'floor-slate';
    return texture(key, surfaceCanvas(key,dark ? '#62635f' : '#bdb5a6',(ctx,random) => {
      const tile = size / 6;
      const colors = dark ? ['#777873','#71736f','#767774'] : ['#d6cfc0','#d3cabc','#d8d0c3'];
      for (let y=0; y<6; y++) for (let x=0; x<6; x++) {
        ctx.fillStyle = colors[Math.floor(random()*colors.length)];
        ctx.fillRect(x*tile+.7,y*tile+.7,tile-1.4,tile-1.4);
      }
      dust(ctx,random,14000);
    }));
  }

  function woodCanvas(key) {
    const base = {walnut:'#866144', ash:'#c9b394', oak:'#b39974'}[key];
    return surfaceCanvas(key,base,(ctx,random) => grain(ctx,random,size,size,base,1));
  }

  function material(id, make) {
    if (!materials.has(id)) {
      const mat = new THREE.MeshStandardMaterial(make());
      mat.name = id;
      materials.set(id,mat);
    }
    return materials.get(id);
  }

  function wood(key) {
    return material('wood-' + key, () => {
      const map = texture(key,woodCanvas(key));
      return {map, roughness:.62, bumpMap:map, bumpScale:.045};
    });
  }

  function kitchen(finish, counter) {
    if (finish !== 'walnut' && finish !== 'ash' && !Object.hasOwn(paint,finish)) finish = 'walnut';
    if (!['quartz','compact','marble','terrazzo'].includes(counter)) counter = 'quartz';
    const key = finish + '/' + counter;
    if (palettes.has(key)) return palettes.get(key);
    const solid = (id,color,roughness,metalness=0) => material(id,() => ({color,roughness,metalness}));
    const front = Object.hasOwn(paint,finish) ? solid('lacquer-' + finish,paint[finish],.48) : wood(finish);
    const palette = {
      front, body:front,
      counter:material('stone-' + counter, () => {
        const map = texture(counter,stoneCanvas(counter));
        return {map,roughness:counter === 'compact' ? .55 : .32,bumpMap:map,bumpScale:.025};
      }),
      metal:solid('steel','#c2c6c5',.28,.69),
      brass:solid('brass','#d4b47d',.32,.66),
      black:solid('black-metal','#393c38',.32,.42),
      glass:solid('smoked-glass','#293736',.13,.48),
      ceramic:solid('earthenware','#decdb1',.31),
      leaf:material('foliage',() => ({color:'#698052',roughness:.66,side:THREE.DoubleSide})),
      oak:wood('oak'),
      dark:solid('shadow-gap','#35332f',.67),
      light:solid('porcelain','#f4eee1',.37)
    };
    palettes.set(key,palette);
    return palette;
  }

  function room(kind) {
    const walls = {'wall-chalk':'#e6e0d3','wall-sage':'#a5af9a','wall-clay':'#caab93'};
    if (Object.hasOwn(walls,kind)) return material(kind,() => ({color:walls[kind],roughness:.92}));
    if (!['floor-oak','floor-tile','floor-slate'].includes(kind)) kind = 'floor-oak';
    return material(kind,() => {
      const map = floorMap(kind);
      return {map,roughness:.78,bumpMap:map,bumpScale:.07};
    });
  }
  function preview(type, key) {
    if (type === 'counter') return stoneCanvas(key);
    if (Object.hasOwn(paint,key)) return surfaceCanvas(key,paint[key],()=>{});
    return woodCanvas(key);
  }

  return {kitchen,room,preview};
})();

function kitchenMaterials(finish, counter) { return kitchenSurfaces.kitchen(finish,counter); }
function roomMaterial(kind) { return kitchenSurfaces.room(kind); }
function kitchenFinishPreview(type, key) { return kitchenSurfaces.preview(type, key); }
