// Shared, deterministic finishes. Construct each texture on first use and reuse it for the session.
const kitchenSurfaces = (() => {
  const materials = new Map();
  const palettes = new Map();
  const canvasCache = new Map();
  const finishCache = new Map();
  const size = 512;
  const finishSize = 1024;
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

  function texture(name, canvas, color = true, anisotropy = 4) {
    const map = new THREE.CanvasTexture(canvas);
    map.name = name;
    if (color) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = anisotropy;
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

  // The noise samples wrap so the grain and veins continue across repeated tiles.
  function field(random, columns, rows) {
    const grid = Float32Array.from({length:columns * rows}, random);
    return (u, v) => {
      const x = u * columns, y = v * rows;
      const left = Math.floor(x), top = Math.floor(y);
      const fx = x - left, fy = y - top;
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const row = (top % rows) * columns, nextRow = ((top + 1) % rows) * columns;
      const col = left % columns, nextCol = (left + 1) % columns;
      const a = grid[row + col] + (grid[row + nextCol] - grid[row + col]) * sx;
      const b = grid[nextRow + col] + (grid[nextRow + nextCol] - grid[nextRow + col]) * sx;
      return a + (b - a) * sy;
    };
  }

  function terrazzoChips(ctx, random) {
    const chips = ['#b79274','#a3a097','#716c63','#baab92','#eee7d7','#d6bda5'];
    for (let i = 0; i < 1950; i++) {
      const x = random() * finishSize, y = random() * finishSize;
      const radius = .8 + 10 * random() ** 3;
      ctx.fillStyle = chips[Math.floor(random() * chips.length)];
      const corners = Array.from({length:6}, (_, side) => {
        const angle = (side + random() * .4) * Math.PI / 3;
        const reach = radius * (.55 + .45 * random());
        return [Math.cos(angle) * reach, Math.sin(angle) * reach];
      });
      const xs = x < radius ? [x,x + finishSize] : x > finishSize-radius ? [x,x - finishSize] : [x];
      const ys = y < radius ? [y,y + finishSize] : y > finishSize-radius ? [y,y - finishSize] : [y];
      for (const px of xs) for (const py of ys) {
        ctx.beginPath();
        for (const [dx,dy] of corners) ctx.lineTo(px + dx, py + dy);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  const woodColors = {walnut:[135,96,66], ash:[197,174,138], oak:[174,144,107]};
  const stoneColors = {
    quartz:[227,218,202], marble:[235,232,224], compact:[164,156,140], terrazzo:[216,200,177]
  };
  const baseRoughness = {walnut:.49,ash:.58,oak:.55,quartz:.38,marble:.27,compact:.59,terrazzo:.48};
  const tau = Math.PI * 2;

  function finishCanvases(key) {
    if (finishCache.has(key)) return finishCache.get(key);
    const isWood = Object.hasOwn(woodColors,key);
    const base = isWood ? woodColors[key] : stoneColors[key];
    const random = randomFor(key + '-surface');
    const form = field(random,isWood?6:5,4);
    const detail = field(random,isWood?85:48,isWood?13:52);
    const fine = field(random,isWood?226:245,isWood?81:245);
    const color = document.createElement('canvas'), surface = document.createElement('canvas');
    color.width = color.height = finishSize;
    surface.width = surface.height = size;
    const colorContext = color.getContext('2d'), surfaceContext = surface.getContext('2d');
    const colors = colorContext.createImageData(finishSize,finishSize);
    const properties = surfaceContext.createImageData(size,size);
    const baseRough = baseRoughness[key];
    const marble = key === 'marble', veined = marble || key === 'quartz';
    for (let y = 0; y < finishSize; y++) {
      const v = y / finishSize;
      for (let x = 0; x < finishSize; x++) {
        const u = x / finishSize;
        const low = form(u,v) - .5, mid = detail(u,v) - .5, high = fine(u,v) - .5;
        let tone, relief, roughness;
        if (isWood) {
          const warp = u + low * .125 + .026 * Math.sin(tau * (v + u));
          const bands = .5 + .5 * Math.cos(tau * (warp * 23 + mid * .23));
          const latewood = bands ** 5;
          const pores = Math.max(0,mid + high * .28 - .2);
          tone = low*35 + mid*15 + high*8 - latewood*19 - pores*27;
          relief = .57 - latewood*.13 - pores*.72 + high*.15;
          roughness = baseRough + latewood*.11 + pores*.12 + high*.08;
        } else {
          tone = low*(veined?27:12) + mid*9 + high*12;
          relief = .52 + high*(marble?.15:.34) + mid*.13;
          roughness = baseRough + high*.13 + mid*.09;
          if (veined) {
            const phase = 3*u - 2*v + low*1.5 + mid*.11;
            const vein = 1 - Math.abs(Math.sin(Math.PI * phase));
            const filament = 1 - Math.abs(Math.sin(Math.PI * (phase + .18 + low*.75)));
            tone -= vein**5*(marble?19:9) + vein**32*(marble?43:13) + filament**25*(marble?19:7);
            roughness += vein**8*.055;
          }
        }
        const pixel = (y * finishSize + x) * 4;
        colors.data[pixel] = base[0] + tone;
        colors.data[pixel+1] = base[1] + tone * .91;
        colors.data[pixel+2] = base[2] + tone * .79;
        colors.data[pixel+3] = 255;
        if ((x & 1) === 0 && (y & 1) === 0) {
          const packed = ((y/2) * size + x/2) * 4;
          properties.data[packed] = relief * 255;
          properties.data[packed+1] = roughness * 255;
          properties.data[packed+3] = 255;
        }
      }
    }
    colorContext.putImageData(colors,0,0);
    surfaceContext.putImageData(properties,0,0);
    if (key === 'terrazzo') terrazzoChips(colorContext,random);
    const finish = {color,surface};
    finishCache.set(key,finish);
    return finish;
  }

  function finishMaps(key, bumpScale) {
    const {color,surface} = finishCanvases(key);
    const detail = texture(key + '-relief-roughness',surface,false,8);
    // Three.js samples red for bump height and green for roughness.
    return {map:texture(key,color,true,8),bumpMap:detail,roughnessMap:detail,bumpScale};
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

  function material(id, make) {
    if (!materials.has(id)) {
      const mat = new THREE.MeshStandardMaterial(make());
      mat.name = id;
      materials.set(id,mat);
    }
    return materials.get(id);
  }

  function wood(key) {
    return material('wood-' + key, () => finishMaps(key,.21));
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
      counter:material('stone-' + counter, () => finishMaps(counter,counter === 'marble' ? .055 : .13)),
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
    if (type === 'counter') return finishCanvases(key).color;
    if (Object.hasOwn(paint,key)) return surfaceCanvas(key,paint[key],()=>{});
    return finishCanvases(key).color;
  }

  return {kitchen,room,preview};
})();

function kitchenMaterials(finish, counter) { return kitchenSurfaces.kitchen(finish,counter); }
function roomMaterial(kind) { return kitchenSurfaces.room(kind); }
function kitchenFinishPreview(type, key) { return kitchenSurfaces.preview(type, key); }
