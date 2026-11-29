// Dimensions are in centimetres. Prices are illustrative amounts in roubles.
const catalog = {
  fridge: {name:'Холодильник в колонне', w:60,d:60,h:205,body:47000,equipment:78000},
  sink: {name:'Тумба с мойкой',w:80,d:60,h:88,body:32000,equipment:23000,top:true},
  dishwasher: {name:'Посудомоечная машина',w:60,d:60,h:88,body:13000,equipment:46000,top:true},
  stove: {name:'Плита с духовкой',w:60,d:60,h:88,body:27000,equipment:67000,top:true},
  drawers: {name:'Тумба с ящиками',w:80,d:60,h:88,body:35000,equipment:0,top:true},
  cupboard: {name:'Распашная тумба',w:60,d:60,h:88,body:24000,equipment:0,top:true},
  tall: {name:'Шкаф-пенал',w:60,d:60,h:205,body:51000,equipment:0},
  island: {name:'Кухонный остров',w:140,d:80,h:88,body:72000,equipment:0,top:true},
  wallCabinet:{name:'Навесной шкаф',w:80,d:35,h:66,base:147,body:23000,equipment:0},
  openShelf:{name:'Открытая полка',w:80,d:27,h:43,base:152,body:12000,equipment:0},
  hood:{name:'Вытяжка',w:60,d:40,h:55,base:151,body:0,equipment:34500},
  ovenTower:{name:'Колонна с духовкой',w:60,d:60,h:205,body:44000,equipment:55000},
  wineCooler:{name:'Винный шкаф',w:45,d:60,h:88,body:14000,equipment:62000,top:true},
  breakfastTable:{name:'Обеденный стол',w:120,d:75,h:75,body:38000,equipment:0},
  stool:{name:'Табурет',w:40,d:40,h:65,body:8900,equipment:0},
  plant:{name:'Растение в кашпо',w:38,d:38,h:85,body:5400,equipment:0}
};
const finishes = {
  walnut:{name:'Шпон ореха',factor:1.25,color:'#88674e'},
  ash:{name:'Шпон ясеня',factor:1.18,color:'#d4ba92'},
  graphite:{name:'Графит',factor:1,color:'#575754'},
  sage:{name:'Шалфей',factor:1.04,color:'#899781'},
  chalk:{name:'Мел',factor:1.02,color:'#e7e3d7'},
  terracotta:{name:'Терракота',factor:1.08,color:'#ae7157'},
  navy:{name:'Чернильный',factor:1.08,color:'#46576b'}
};
const counters = {quartz:{name:'Кварцевый агломерат',rate:22000,color:'#e6dcc4'},compact:{name:'Компакт-плита',rate:10500,color:'#9d9789'},marble:{name:'Светлый мрамор',rate:34000,color:'#ebe6e1'},terrazzo:{name:'Терраццо',rate:27500,color:'#d9cbb6'}};
const widths={cupboard:[40,45,60,80,90],drawers:[40,60,80,90,100],sink:[60,80,90],island:[100,120,140,160,180,200],wallCabinet:[40,60,80,100],openShelf:[60,80,100,120],breakfastTable:[90,120,150,180]};
const decor=['plant','breakfastTable','stool'];
const customSizes = {
  cupboard:[[25,150],[30,85],[45,115]], drawers:[[25,150],[30,85],[45,115]],
  sink:[[45,150],[45,85],[70,115]], island:[[60,300],[45,140],[65,115]],
  tall:[[30,120],[35,85],[110,230]], fridge:[[55,110],[55,85],[145,230]],
  ovenTower:[[55,110],[55,85],[155,230]], wallCabinet:[[25,150],[20,65],[25,110]],
  openShelf:[[30,200],[18,55],[24,90]], hood:[[45,135],[30,65],[25,90]],
  breakfastTable:[[55,240],[45,130],[55,105]], stool:[[30,65],[30,65],[40,85]]
};
const moduleVariants = {
  sink:{single:'Одна чаша', double:'Две чаши', black:'Чёрная мойка'},
  hood:{chimney:'Каминная вытяжка', builtIn:'Встроенная вытяжка', cylinder:'Цилиндрическая вытяжка'},
  island:{straight:'Прямые углы', rounded:'Скруглённые углы'},
  breakfastTable:{rectangle:'Прямоугольный стол', oval:'Овальный стол'}
};
const handleStyles={bar:'Скоба', knob:'Кнопка', brass:'Латунная скоба', none:'Без ручек'};
const facadeStyles={flat:'Гладкий', frame:'Рамочный', ribbed:'Рифлёный'};
const customizableFronts=['cupboard','drawers','tall','sink','island','wallCabinet','fridge','ovenTower'];
function moduleName(item){
  return item.variant && moduleVariants[item.type]?.[item.variant] || catalog[item.type].name;
}
function angleOf(item){return item.angle ?? item.r*90}
function rotatedModule(item, spec=itemSpec(item)){
  const rad=angleOf(item)*Math.PI/180;
  const trim=n=>Math.abs(n)<1e-10?0:n;
  const c=trim(Math.cos(rad)), s=trim(Math.sin(rad));
  return {rad,c,s,ox:Math.max(0,-spec.w*c)+Math.max(0,spec.d*s),oz:Math.max(0,-spec.w*s)+Math.max(0,-spec.d*c),
    w:Math.abs(spec.w*c)+Math.abs(spec.d*s),d:Math.abs(spec.w*s)+Math.abs(spec.d*c)};
}
function itemSpec(i){
  const m=catalog[i.type], ranges=customSizes[i.type];
  const custom=(value,range,initial)=>Number.isInteger(value)&&range&&value>=range[0]&&value<=range[1]?value:initial;
  const w=custom(i.width,ranges?.[0],widths[i.type]?.includes(i.width)?i.width:m.w);
  const d=custom(i.depth,ranges?.[1],m.d),h=custom(i.height,ranges?.[2],m.h);
  const base=m.base?Math.min(230-h,i.mount??m.base):0;
  const body=Math.round(m.body*w/m.w*(.6+.2*d/m.d+.2*h/m.h));
  return {...m,w,d,h,base,body};
}
function preset(finish='walnut',layout=finish==='ash'?'line':finish==='graphite'?'corner':'island'){
  const types=['fridge','sink','dishwasher','drawers','stove','cupboard'];
  let edge=0;
  const items=types.map((type,i)=>{const item={id:i+1,type,x:edge,z:0,r:0};edge+=catalog[type].w;return item});
  const add=(type,x,z,r=0)=>items.push({type,id:items.length+1,x,z,r});
  if(layout==='island'){add('island',152,163);add('stool',174,255);add('stool',241,255)}
  if(layout==='corner'||layout==='u'){items[5].r=1;items[5].x=400;items[5].z=0;add('drawers',400,60,1);add('cupboard',400,140,1)}
  if(layout==='u'){add('drawers',0,60,3);add('cupboard',0,140,3)}
  add('wallCabinet',62,0);add('openShelf',155,0);add('hood',280,0);add('plant',395,267);
  return {w:460,d:350,finish,counter:'quartz',wall:'chalk',floor:'oak',light:'day',items:layout==='empty'?[]:items};
}
function footprint(item){
  const {w,d}=rotatedModule(item);
  return {w,d};
}
function overlap(a,b){
  const v=rotatedModule(a),u=rotatedModule(b);
  if(a.x+v.w<=b.x+1e-7||b.x+u.w<=a.x+1e-7||a.z+v.d<=b.z+1e-7||b.z+u.d<=a.z+1e-7)return false;
  if(angleOf(a)%90===0&&angleOf(b)%90===0)return true;
  const m=itemSpec(a),n=itemSpec(b);
  const dx=b.x+u.w/2-a.x-v.w/2,dz=b.z+u.d/2-a.z-v.d/2;
  return [[v.c,v.s],[-v.s,v.c],[u.c,u.s],[-u.s,u.c]].every(([x,z])=>{
    const extent=(spec,t)=>(spec.w*Math.abs(x*t.c+z*t.s)+spec.d*Math.abs(-x*t.s+z*t.c))/2;
    return Math.abs(x*dx+z*dz)<extent(m,v)+extent(n,u)-1e-7;
  });
}
function fits(room,item){
  const s=footprint(item);
  if(!Number.isFinite(item.x)||!Number.isFinite(item.z)||item.x<0||item.z<0||item.x+s.w>room.w||item.z+s.d>room.d)return false;
  return room.items.every(other=>{
    if(item.id===other.id)return true;
    const a=itemSpec(item),b=itemSpec(other);
    if(a.base>=b.base+b.h||b.base>=a.base+a.h)return true;
    return !overlap(item,other);
  });
}
function snapPlacement(room, item, x, z) {
  const reach = 7;
  const spec = itemSpec(item), size = footprint(item);
  const maxX = Math.floor(room.w-size.w), maxZ = Math.floor(room.d-size.d);
  const clamp = (value,max) => Math.max(0,Math.min(max,Math.round(value)));
  const raw = {x:clamp(x,maxX),z:clamp(z,maxZ)};
  const nearX = new Set(), nearZ = new Set();
  const add = (set,value,origin,max) => {
    if (Number.isInteger(value)&&value>=0&&value<=max&&Math.abs(value-origin)<=reach) set.add(value);
  };
  const addX = value => add(nearX,value,raw.x,maxX);
  const addZ = value => add(nearZ,value,raw.z,maxZ);
  addX(0);addX(maxX);addZ(0);addZ(maxZ);

  if (angleOf(item)%90===0) for (const neighbor of room.items) {
    if (neighbor.id===item.id||angleOf(neighbor)%90!==0) continue;
    const other = itemSpec(neighbor), bounds = footprint(neighbor);
    if (spec.base>=other.base+other.h||other.base>=spec.base+spec.h) continue;
    const gapX = Math.max(0,neighbor.x-raw.x-size.w,raw.x-neighbor.x-bounds.w);
    const gapZ = Math.max(0,neighbor.z-raw.z-size.d,raw.z-neighbor.z-bounds.d);
    if (gapX>reach||gapZ>reach) continue;
    // Both touching edges and aligned fronts/backs are useful for a straight run.
    for (const value of [neighbor.x-size.w,neighbor.x+bounds.w,neighbor.x,neighbor.x+bounds.w-size.w]) addX(value);
    for (const value of [neighbor.z-size.d,neighbor.z+bounds.d,neighbor.z,neighbor.z+bounds.d-size.d]) addZ(value);
  }

  const candidates = [];
  for (const snapX of new Set([raw.x,...nearX])) for (const snapZ of new Set([raw.z,...nearZ])) {
    candidates.push({x:snapX,z:snapZ,
      aligned:Number(nearX.has(snapX))+Number(nearZ.has(snapZ)),
      shift:Math.hypot(snapX-raw.x,snapZ-raw.z)});
  }
  candidates.sort((a,b)=>b.aligned-a.aligned||a.shift-b.shift);
  const match = candidates.find(({x,z})=>fits(room,{...item,x,z}));
  return match ? {x:match.x,z:match.z,snapped:match.shift>0} : {...raw,snapped:false};
}
function validRoom(room){
  return room && [room.w,room.d].every(x=>Number.isInteger(x)&&x>=180&&x<=900)
    &&Object.hasOwn(finishes,room.finish)&&Object.hasOwn(counters,room.counter)&&Array.isArray(room.items)
    &&room.items.every(i=>i&&Number.isInteger(i.id)&&Object.hasOwn(catalog,i.type)&&[0,1,2,3].includes(i.r)
      && (i.angle===undefined||Number.isInteger(i.angle)&&i.angle>=0&&i.angle<360)
      && (i.mount===undefined||Number.isInteger(i.mount)&&i.mount>=30&&i.mount<=230))
    &&new Set(room.items.map(i=>i.id)).size===room.items.length&&room.items.every(i=>fits(room,i));
}
function findPlace(room,type,example={}){
  const id=Math.max(0,...room.items.map(i=>i.id))+1;
  // Every free axis-aligned rectangle can slide until it touches a wall or another module.
  const xs=[0,...room.items.map(i=>Math.ceil(i.x+footprint(i).w-1e-7))].sort((a,b)=>a-b);
  const zs=[0,...room.items.map(i=>Math.ceil(i.z+footprint(i).d-1e-7))].sort((a,b)=>a-b);
  for(const r of [...new Set([example.r||0,0,1])])for(const z of zs)for(const x of xs){const item={...example,id,type,x,z,r};if(fits(room,item))return item}
  return null;
}
function estimate(room){
  const rows=room.items.map(i=>{
    const m=itemSpec(i),area=m.top?m.w*m.d/10000:0;
    const factor=decor.includes(i.type)?1:(finishes[i.finish]||finishes[room.finish]).factor;
    return {item:i,name:moduleName(i),body:Math.round(m.body*factor),equipment:m.equipment,area,top:Math.round(area*counters[room.counter].rate)};
  });
  const sum=key=>rows.reduce((n,r)=>n+r[key],0);
  return {rows,body:sum('body'),equipment:sum('equipment'),area:sum('area'),top:sum('top'),total:sum('body')+sum('equipment')+sum('top')};
}
