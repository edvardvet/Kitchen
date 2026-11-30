const $=id=>document.getElementById(id);
const fmt=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
const money=n=>fmt.format(n)+' ₽';
const storageKey='forma.kitchen.v1';
let room=preset();
let previewing=false;
let previousProject;
try{const data=JSON.parse(localStorage.getItem(storageKey));if(validRoom(data)){room=data;previousProject=JSON.stringify(data)}}catch{}
const params=new URLSearchParams(location.search),concept=params.get('concept'),finish=params.get('finish'),counter=params.get('counter');
if(Object.hasOwn(finishes,concept))room=preset(concept);
const layout=params.get('layout');
let draftKey;
if(layout && layout.length <= 4000){
  try {
    const proposal=JSON.parse(layout);
    if(Array.isArray(proposal?.items) && proposal.items.length > 0 && proposal.items.length <= 12
        && Object.hasOwn(finishes,proposal.finish)){
      const imported={
        ...preset(proposal.finish,'empty'), w:proposal.w, d:proposal.d, counter:proposal.counter,
        items:proposal.items.map(({id,type,x,z,r,width})=>({id,type,x,z,r,width}))
      };
      if(validRoom(imported)){
        room=imported;
        draftKey='forma.suggestion.'+layout;
        try{
          const savedDraft=JSON.parse(sessionStorage.getItem(draftKey));
          if(validRoom(savedDraft))room=savedDraft;
        }catch{}
      }
    }
  }catch{}
}
if(Object.hasOwn(finishes,finish))room.finish=finish;
if(Object.hasOwn(counters,counter))room.counter=counter;
let selected=room.items.find(i=>i.type==='island')?.id||room.items[0]?.id;
let past=[],future=[],checkpoint=JSON.stringify(room),messageTimer;
if(!draftKey&&previousProject&&previousProject!==checkpoint)past.push(previousProject);
function save(){
  const snapshot=JSON.stringify(room);
  if(snapshot!==checkpoint){past.push(checkpoint);if(past.length>60)past.shift();future=[];checkpoint=snapshot}
  try{
    if(draftKey){
      sessionStorage.setItem(draftKey,snapshot);
      $('saved').textContent='Черновик · сохраните в «Мои варианты»';
    }else{
      localStorage.setItem(storageKey,snapshot);
      $('saved').textContent='Сохранено на устройстве';
    }
  }catch{$('saved').textContent='Скачайте смету для сохранения'}
  $('undo').disabled=!past.length;$('redo').disabled=!future.length;
}
function historyStep(back){
  const from=back?past:future,to=back?future:past;if(!from.length)return;
  to.push(checkpoint);checkpoint=from.pop();room=JSON.parse(checkpoint);
  if(!room.items.some(i=>i.id===selected))selected=room.items[0]?.id;
  save();refresh();message(back?'Изменение отменено':'Изменение восстановлено');
}
$('undo').onclick=()=>historyStep(true);$('redo').onclick=()=>historyStep(false);
document.addEventListener('keydown',e=>{
  if(previewing||document.querySelector('dialog[open]')||e.target.matches('input,select,textarea'))return;
  if((e.ctrlKey||e.metaKey)&&['KeyZ','KeyY'].includes(e.code)){e.preventDefault();historyStep(e.code==='KeyZ'&&!e.shiftKey)}
});
function message(text=''){
  if($('status').textContent===text)return;
  clearTimeout(messageTimer);$('status').textContent=text;
  if(text)messageTimer=setTimeout(()=>{$('status').textContent=''},4700);
}
function tab(name){
  if($(name).hidden)document.querySelector('.scroll-pane').scrollTop=0;
  document.querySelectorAll('[data-tab]').forEach(b=>{b.classList.toggle('on',b.dataset.tab===name);b.setAttribute('aria-pressed',String(b.dataset.tab===name))});
  document.querySelectorAll('.tab-pane').forEach(s=>s.hidden=s.id!==name);
}
const groups = {
  'Мебель': {'Нижние':['cupboard','drawers','island'],'Навесные':['wallCabinet','openShelf'],'Высокие':['tall']},
  'Техника': {'Мойки':['sink'],'Вытяжки':['hood'],'Для готовки':['stove','ovenTower'],'Охлаждение и уход':['fridge','wineCooler','dishwasher']},
  'Интерьер': {'Столы и стулья':['breakfastTable','stool'],'Декор':['plant']}
};
let category='Мебель', subcategory='';
const search=$('catalog-search');
const entries = type => moduleVariants[type] ? Object.keys(moduleVariants[type]).map(variant=>({type,variant})) : [{type}];
function tileName(item) {
  if(item.type==='sink' && item.variant) return 'Мойка: '+moduleName(item).toLowerCase();
  if(item.type==='island' && item.variant) return 'Остров: '+moduleName(item).toLowerCase();
  return moduleName(item);
}
function shelf(){
  const query=search.value.trim().toLocaleLowerCase('ru');
  [...$('categories').children].forEach(b=>b.setAttribute('aria-pressed',String(!query&&b.textContent===category)));
  const sub=$('subcategories');
  sub.replaceChildren();
  const source=groups[category];
  if(!query)for(const name of ['',...Object.keys(source)]){
    const button=document.createElement('button');
    button.textContent=name||'Все';button.setAttribute('aria-pressed',String(name===subcategory));
    button.addEventListener('click',()=>{subcategory=name;shelf();[...sub.children].find(b=>b.textContent===button.textContent)?.focus()});
    sub.append(button);
  }
  const types=query?Object.values(groups).flatMap(group=>Object.values(group).flat()):subcategory?source[subcategory]:Object.values(source).flat();
  const matches=types.flatMap(entries).filter(item=>!query || (tileName(item)+' '+catalog[item.type].name).toLocaleLowerCase('ru').includes(query));
  const list=$('shelf');list.replaceChildren();list.scrollLeft=0;
  for(const item of matches){
    const button=document.createElement('button');button.className='tile';
    const name=tileName(item);button.title='Добавить: '+name;button.setAttribute('aria-label',button.title);
    const image=document.createElement('img');image.src='assets/catalog/'+item.type+'.png';image.alt='';image.width=80;image.height=54;
    const label=document.createElement('span');label.textContent=name;
    const grip=document.createElement('span');grip.className='tile-grip';grip.setAttribute('aria-hidden','true');
    grip.innerHTML='<svg viewBox="0 0 20 20"><path d="M7 5h.01M13 5h.01M7 10h.01M13 10h.01M7 15h.01M13 15h.01"/></svg>';
    image.draggable=false;
    button.append(image,label,grip);manipulation.wireTile(button,item,()=>add(item.type,item));list.append(button);
  }
  if(!matches.length){const empty=document.createElement('p');empty.className='no-matches';empty.textContent='Ничего не найдено. Попробуйте «мойка» или «шкаф».';list.append(empty)}
  requestAnimationFrame(shelfArrows);
}
function shelfArrows(){const s=$('shelf');$('shelfPrev').disabled=s.scrollLeft<2;$('shelfNext').disabled=s.scrollLeft+s.clientWidth>=s.scrollWidth-2}
for(const k of Object.keys(groups)){const b=document.createElement('button');b.textContent=k;b.onclick=()=>{category=k;subcategory='';search.value='';shelf()};$('categories').append(b)}
$('shelf').onscroll=shelfArrows;new ResizeObserver(shelfArrows).observe($('shelf'));
$('shelfPrev').onclick=()=>$('shelf').scrollBy({left:-230});$('shelfNext').onclick=()=>$('shelf').scrollBy({left:230});
function add(type,example){
  const item=findPlace(room,type,example);if(!item){message('Не хватает места. Освободите участок или увеличьте комнату.');return}
  placeItem(item);
}
function placeItem(item){
  room.items.push(item);selected=item.id;scene.arrive(item.id);tab('modules');update();message('Добавлено: '+tileName(item));
}
function samples(id,options,property){
  for(const [key,v] of Object.entries(options)){const b=document.createElement('button');b.className='sample';b.dataset.key=key;b.dataset.property=property;b.style.setProperty('--sample',v.color);b.innerHTML='<i></i>';b.append(v.name);b.onclick=()=>{room[property]=key;update()};$(id).append(b)}
}
samples('finishSamples',finishes,'finish');samples('stoneSamples',counters,'counter');
$('localFinish').add(new Option('Как у всей кухни',''));for(const [k,v] of Object.entries(finishes))$('localFinish').add(new Option(v.name,k));
const layouts={line:'Линейная',corner:'Угловая',u:'П-образная',island:'С островом',empty:'Пустая комната'};
for(const [key,name] of Object.entries(layouts)){const b=document.createElement('button');b.textContent=name;b.onclick=()=>{const next=preset(room.finish,key);Object.assign(next,{wall:room.wall||'chalk',floor:room.floor||'oak',counter:room.counter,light:room.light||'day',windowStyle:room.windowStyle||'wide'});if(key==='empty'){next.w=room.w;next.d=room.d}room=next;selected=room.items[0]?.id;scene.reset();update();message('Планировка: '+name)};$('layouts').append(b)}
function chosen(){return room.items.find(i=>i.id===selected)}
function refresh(){
  $('area').textContent=fmt.format(room.w*room.d/10000)+' м²';$('total').textContent=money(estimate(room).total);
  $('roomW').value=room.w;$('roomD').value=room.d;$('wall').value=room.wall||'chalk';$('floor').value=room.floor||'oak';$('lightMode').value=room.light||'day';$('windowStyle').value=room.windowStyle||'wide';
  document.querySelectorAll('.sample').forEach(b=>b.setAttribute('aria-pressed',String(room[b.dataset.property]===b.dataset.key)));
  const list=$('itemList');list.replaceChildren();room.items.forEach(i=>list.add(new Option(tileName(i)+' · №'+i.id,i.id)));
  if(!room.items.length)list.add(new Option('Выберите предмет из каталога',''));
  list.disabled=!room.items.length;list.value=selected??'';
  const item=chosen();$('itemEdit').hidden=!item;
  if(item){
    const m=itemSpec(item),size=footprint(item);
    $('mount').hidden=$('mountLabel').hidden=!catalog[item.type].base;
    $('mount').max=230-m.h;$('mount').value=m.base;
    $('posX').value=item.x;$('posZ').value=item.z;$('posX').max=Math.floor(room.w-size.w);$('posZ').max=Math.floor(room.d-size.d);
    dimensionInputs.forEach(([id,key],index)=>{
      const input=$(id), range=customSizes[item.type]?.[index];
      input.disabled=!range;input.value=m[key];
      if(range){input.min=range[0];input.max=range[1]}
    });
    $('apply-size').hidden=!customSizes[item.type];
    $('variant-label').hidden=!moduleVariants[item.type];
    const variants=Object.entries(moduleVariants[item.type]||{});
    $('item-variant').replaceChildren(...variants.map(([key,label])=>new Option(label,key)));
    $('item-variant').value=item.variant||variants[0]?.[0]||'';
    $('front-options').hidden=!customizableFronts.includes(item.type);
    $('item-front').value=item.front||'flat';$('item-handle').value=item.handle||'bar';
    $('localFinish').value=item.finish||'';$('localFinish').hidden=$('localLabel').hidden=decor.includes(item.type)||item.type==='hood';
  }
  scene.draw();
}
function update(){save();refresh()}
function select(id){if(selected===id&&!$('modules').hidden)return;selected=id;tab('modules');refresh()}
function position(id,x,z,drag=false){
  const item=room.items.find(i=>i.id===id);if(!item)return;
  let snapped=false;
  if(drag)({x,z,snapped}=snapPlacement(room,item,x,z));
  if(!fits(room,{...item,x,z})){message('Место занято или предмет выходит за стену.');return false}
  message(snapped?'Выровнено по краю':'');
  if(item.x===x&&item.z===z)return true;
  item.x=x;item.z=z;$('posX').value=x;$('posZ').value=z;scene.draw();return true;
}
let scene;
const args=[()=>({room,selected:previewing?undefined:selected}),select,(id,x,z)=>position(id,x,z,true),save];
try{scene=new StudioScene($('scene'),...args)}
catch(error){
  console.warn('Используется облегчённая графика:',error.message);
  const canvas=$('scene').cloneNode();$('scene').replaceWith(canvas);scene=new KitchenScene(canvas,...args);
  $('v3').textContent='3D · эскиз';
}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
$('itemList').onchange=e=>select(Number(e.target.value));
for(const key of ['posX','posZ'])$(key).onchange=()=>{
  const x=$('posX').valueAsNumber,z=$('posZ').valueAsNumber;
  if(!Number.isInteger(x)||!Number.isInteger(z))message('Введите целое число сантиметров.');else if(position(selected,x,z))save();refresh();
};
function changeItem(fields){
  const item=chosen();if(!item)return;
  if(!fits(room,{...item,...fields})){message('Для этого изменения нужно больше свободного места.');refresh();return}
  Object.assign(item,fields);update();message();
}
const dimensionInputs=[['itemWidth','w','width'],['itemDepth','d','depth'],['itemHeight','h','height']];
$('size-form').onsubmit=event=>{
  event.preventDefault();
  changeItem(Object.fromEntries(dimensionInputs.map(([id,_,field])=>[field,$(id).valueAsNumber])));
};
function rotateQuarter(direction){
  const item=chosen();if(!item)return;
  const quarter=angleOf(item)/90;
  const r=((direction>0 ? Math.floor(quarter)+1 : Math.ceil(quarter)-1)+4)%4;
  const rotation={angle:undefined,r};
  const old=footprint(item), next={...item,...rotation},size=footprint(next);
  const centered=(start,a,b,limit)=>Math.max(0,Math.min(Math.floor(limit-b),Math.round(start+(a-b)/2)));
  const center={x:centered(item.x,old.w,size.w,room.w),z:centered(item.z,old.d,size.d,room.d)};
  if(fits(room,{...next,...center}))changeItem({...rotation,...center});
  else changeItem(rotation);
}
$('turn-left').onclick=()=>rotateQuarter(-1);
$('turn-right').onclick=()=>rotateQuarter(1);
for(const [id,key,values] of [['item-front','front',facadeStyles],['item-handle','handle',handleStyles]]){
  $(id).replaceChildren(...Object.entries(values).map(([value,label])=>new Option(label,value)));
  $(id).onchange=event=>changeItem({[key]:event.target.value});
}
$('item-variant').onchange=event=>changeItem({variant:event.target.value});
const objectTools=$('object-tools');
const objectMenu=$('object-menu');
const manipulation=directManipulation({
  scene, room:()=>room, selected:chosen, changed:update, place:placeItem, announce:message
});
const resizeHandles=[...document.querySelectorAll('.resize-handle')];
const compactTouch=matchMedia('(pointer: coarse) and (max-width: 720px)');
function positionOverlay(container,x,y){
  const canvas=$('scene');
  container.hidden=false;
  container.style.left=Math.max(6,Math.min(canvas.clientWidth-container.offsetWidth-6,x))+'px';
  container.style.top=Math.max(53,Math.min(canvas.clientHeight-container.offsetHeight-45,y))+'px';
}
scene.onView=()=>{
  if(previewing){
    objectTools.hidden=true;
    for(const handle of resizeHandles)handle.hidden=true;
    return;
  }
  manipulation.showHandles();
  const item=chosen();
  if(!item||scene.pointer||scene.pinch||manipulation.active()){objectTools.hidden=true;return}
  const [x,y]=scene.screenPoint(item),canvas=$('scene');
  if(x<0||y<0||x>canvas.clientWidth||y>canvas.clientHeight){objectTools.hidden=true;return}
  if(compactTouch.matches){
    objectTools.style.left=objectTools.style.top='';
    objectTools.hidden=false;
    return;
  }
  const handles=resizeHandles.filter(handle=>!handle.hidden).map(handle=>{
    const radius=handle.offsetWidth/2+4;
    return {left:handle.offsetLeft-radius,right:handle.offsetLeft+radius,
      top:handle.offsetTop-radius,bottom:handle.offsetTop+radius};
  });
  for(const [left,top] of [[x-50,y-66],[x-50,Math.max(y+24,...handles.map(h=>h.bottom))],
    [x+38,y-20],[x-145,y-20]]){
    positionOverlay(objectTools,left,top);
    const l=objectTools.offsetLeft,t=objectTools.offsetTop;
    if(!handles.some(h=>l<h.right&&l+objectTools.offsetWidth>h.left&&t<h.bottom&&t+objectTools.offsetHeight>h.top))break;
  }
};
function showObjectMenu(x,y){
  positionOverlay(objectMenu,x,y);
  $('object-more').setAttribute('aria-expanded','true');
  $('duplicate').focus();
}
function closeObjectMenu(){
  objectMenu.hidden=true;
  $('object-more').setAttribute('aria-expanded','false');
}
$('object-more').onclick=()=>{
  if(!objectMenu.hidden){closeObjectMenu();return}
  showObjectMenu(objectTools.offsetLeft,objectTools.offsetTop+objectTools.offsetHeight+4);
};
$('scene').addEventListener('contextmenu',event=>{
  if(previewing){event.preventDefault();return}
  const id=scene.itemAt(event);
  if(id===undefined)return;
  event.preventDefault();
  select(id);
  const rect=$('scene').getBoundingClientRect();
  showObjectMenu(event.clientX-rect.left,event.clientY-rect.top);
});
document.addEventListener('pointerdown',event=>{
  if(!objectMenu.contains(event.target)&&event.target!==$('object-more'))closeObjectMenu();
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!objectMenu.hidden){closeObjectMenu();$('object-more').focus()}
  if((event.key==='ContextMenu'||event.shiftKey&&event.key==='F10')&&event.target===$('scene')&&chosen()&&!objectTools.hidden){
    event.preventDefault();
    showObjectMenu(objectTools.offsetLeft,objectTools.offsetTop+objectTools.offsetHeight+4);
  }
});
$('mount').onchange=e=>{const height=e.target.valueAsNumber;if(!Number.isInteger(height)||!e.target.validity.valid){message('Высота должна быть от 30 до '+e.target.max+' см.');refresh();return}changeItem({mount:height})};
$('localFinish').onchange=e=>changeItem({finish:e.target.value});
$('duplicate').onclick=()=>{const i=chosen();closeObjectMenu();if(i)add(i.type,i);$('scene').focus()};
$('remove').onclick=()=>{closeObjectMenu();room.items=room.items.filter(i=>i.id!==selected);selected=room.items[0]?.id;update();$('scene').focus();message('Предмет убран. Его можно вернуть кнопкой отмены.')};
$('roomForm').onsubmit=e=>{e.preventDefault();const next={...room,w:$('roomW').valueAsNumber,d:$('roomD').valueAsNumber};if(!next.items.every(i=>fits(next,i))){message('Перед уменьшением комнаты передвиньте предметы внутрь новых границ.');return}room=next;update();message('Размеры комнаты обновлены.')};
for(const [id,key] of [['floor','floor'],['wall','wall'],['lightMode','light'],['windowStyle','windowStyle']])$(id).onchange=e=>{room[key]=e.target.value;update()};
function view(flat){scene.setView(flat);$('v2').setAttribute('aria-pressed',flat);$('v3').setAttribute('aria-pressed',!flat);$('gesture').textContent=flat?'Потяните стрелку, чтобы изменить ширину или глубину':'Потяните стрелку на модуле, чтобы изменить размер'}
$('v2').onclick=()=>view(true);$('v3').onclick=()=>view(false);
$('homeView').onclick=()=>scene.reset();$('zoomIn').onclick=()=>scene.magnify(1.16);$('zoomOut').onclick=()=>scene.magnify(1/1.16);
const previewToggle=$('preview-toggle'),previewControls=document.querySelector('.preview-controls');
const canvas=$('scene'),editorCanvasLabel=canvas.getAttribute('aria-label');
const viewer=canvas.closest('.viewer'),previewHint=$('preview-hint'),enhancedPreview=typeof scene.previewAngle==='function';
function detailModule(){
  const hasWorktop=item=>item&&catalog[item.type].top&&item.type!=='stove';
  const item=chosen();
  if(hasWorktop(item))return item;
  return room.items.find(i=>i.type==='island')||room.items.find(hasWorktop)||
    (item&&customizableFronts.includes(item.type)?item:room.items.find(i=>customizableFronts.includes(i.type)));
}
function choosePreviewAngle(eye,item){
  $('preview-eye').setAttribute('aria-pressed',String(eye&&!item));
  $('preview-overview').setAttribute('aria-pressed',String(!eye));
  $('preview-detail').setAttribute('aria-pressed',String(Boolean(item)));
  scene.previewAngle(eye,item);
}
function showPreview(active){
  if(active&&manipulation.active())return;
  const editorScroll=window.scrollY;
  previewing=active;
  closeObjectMenu();
  message();
  if(active){
    objectTools.hidden=true;
    for(const handle of resizeHandles)handle.hidden=true;
  }
  scene.setPreview(active);
  document.body.classList.toggle('previewing',active);
  previewToggle.querySelector('span').textContent=active?'К редактированию':'На весь экран';
  previewControls.hidden=!active||!enhancedPreview;
  previewHint.hidden=!active||!enhancedPreview;
  viewer.setAttribute('aria-label',active?'Просмотр кухни':'Редактор расстановки');
  canvas.setAttribute('aria-label',active?'Обзор кухни в 3D':editorCanvasLabel);
  if(active&&enhancedPreview){
    canvas.setAttribute('aria-describedby','preview-hint preview-keys');
    $('preview-detail').hidden=!detailModule();
    $('preview-light').setAttribute('aria-pressed',String(room.light==='evening'));
    choosePreviewAngle(false);
  }else canvas.removeAttribute('aria-describedby');
  if(active)previewToggle.dataset.editorScroll=editorScroll;
  else window.scrollTo(0,Number(previewToggle.dataset.editorScroll));
  previewToggle.focus({preventScroll:true});
}
previewToggle.onclick=()=>showPreview(!previewing);
$('preview-overview').onclick=()=>choosePreviewAngle(false);
$('preview-eye').onclick=()=>choosePreviewAngle(true);
$('preview-detail').onclick=()=>choosePreviewAngle(true,detailModule());
$('preview-light').onclick=()=>{
  const warm=$('preview-light').getAttribute('aria-pressed')!=='true';
  $('preview-light').setAttribute('aria-pressed',String(warm));
  scene.previewLight=warm?'evening':'day';scene.draw();
};
canvas.addEventListener('keydown',event=>{
  if(!previewing||!enhancedPreview)return;
  const orbit={ArrowLeft:[-.15,0],ArrowRight:[.15,0],ArrowUp:[0,.12],ArrowDown:[0,-.12]};
  if(Object.hasOwn(orbit,event.key)){
    event.preventDefault();
    const [yaw,pitch]=orbit[event.key];
    scene.orbit(yaw,pitch);
  }else if(event.key==='Enter'){
    event.preventDefault();
    if(!event.repeat)scene.toggleSelectedFront(selected);
  }
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&previewing){event.preventDefault();showPreview(false)}
});
search.addEventListener('input',shelf);shelf();
const versionKey='forma.kitchen.versions.v1';
function savedVersions(){
  try{const data=JSON.parse(localStorage.getItem(versionKey)||'[]');return Array.isArray(data)?data.filter(v=>typeof v?.name==='string'&&validRoom(v.room)):[]}catch{return []}
}
function showVersions(){
  const list=$('versionList');list.replaceChildren();
  for(const v of savedVersions()){
    const row=document.createElement('div');row.className='version-row';
    const name=document.createElement('span'),price=document.createElement('small');
    name.textContent=v.name;price.textContent=money(estimate(v.room).total)+' · '+fmt.format(v.room.w*v.room.d/10000)+' м²';name.append(price);
    const open=document.createElement('button');open.className='outline';open.textContent='Открыть';
    open.onclick=()=>{room=v.room;selected=room.items[0]?.id;scene.reset();update();$('versions').close();message('Открыт вариант «'+v.name+'»')};
    row.append(name,open);list.append(row);
  }
  if(!list.childElementCount)list.textContent='Здесь появятся сохранённые варианты.';
}
$('openVersions').onclick=()=>{showVersions();$('versionStatus').textContent='';$('versions').showModal()};
$('closeVersions').onclick=()=>$('versions').close();
$('versionForm').onsubmit=e=>{
  e.preventDefault();const name=$('versionName').value.trim();if(!name)return;
  const versions=savedVersions();versions.unshift({name,room});
  try{localStorage.setItem(versionKey,JSON.stringify(versions));$('versionName').value='';$('versionStatus').textContent='Вариант сохранён на этом устройстве.';showVersions()}
  catch{$('versionStatus').textContent='Не удалось сохранить вариант на этом устройстве. Можно скачать смету проекта.'}
};
function quote(){
  const q=estimate(room),body=$('quoteBody');body.replaceChildren();
  const block=(tag,txt,cl='')=>{const e=document.createElement(tag);e.textContent=txt;e.className=cl;body.append(e);return e};
  const row=(label,value)=>{const el=block('div','','quote-row');const n=document.createElement('span'),v=document.createElement('b');n.textContent=label;v.textContent=value;el.append(n,v)};
  block('p','Помещение '+room.w+' × '+room.d+' см · '+fmt.format(room.w*room.d/10000)+' м²','quote-meta');
  block('h3','Комплектация и расстановка');
  for(const {item,name,body:carcass,equipment,top} of q.rows){
    row('№'+item.id+' '+name,money(carcass+equipment+top));
    const {w,d,h,base}=itemSpec(item);
    const details=[w+' × '+d+' × '+h+' см', 'поворот '+angleOf(item)+'°',
      'от левой стены '+item.x+' см, от задней '+item.z+' см'];
    if(base)details.push('навеска '+base+' см');
    if(customizableFronts.includes(item.type)){
      details.push((finishes[item.finish]||finishes[room.finish]).name,
        facadeStyles[item.front||'flat'],handleStyles[item.handle||'bar']);
    }
    block('p',details.join(' · '),'quote-meta');
  }
  block('h3','Из чего складывается цена');
  row('Мебель, фурнитура и декор',money(q.body));
  row(counters[room.counter].name+' · '+fmt.format(q.area)+' м² × '+money(counters[room.counter].rate)+'/м²',money(q.top));
  row('Техника, мойка и смеситель',money(q.equipment));
  block('h3','Итого '+money(q.total),'quote-final');
  block('p','Расчёт по демонстрационным тарифам. Доставка, монтаж и подключение техники рассчитываются отдельно. Итоговую стоимость подтверждает производство после замера.','quote-meta');
}
$('breakdown').onclick=()=>{quote();$('quote').showModal()};
$('closeQuote').onclick=()=>$('quote').close();
$('quote').onclick=e=>{if(e.target===$('quote')){const r=$('quote').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('quote').close()}};
$('print').onclick=()=>window.print();
$('download').onclick=()=>{
  const lines=[...$('quoteBody').children].map(el=>el.className==='quote-row'?[...el.children].map(x=>x.textContent).join(' — '):el.textContent);
  const blob=new Blob(['\uFEFFФОРМА · Проект кухни\r\n\r\n'+lines.join('\r\n')],{type:'text/plain;charset=utf-8'});
  const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='Форма — проект кухни.txt';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
};
if(params.size&&!draftKey){try{history.replaceState(null,'',location.pathname+location.hash)}catch{}}
save();refresh();tab(finish||counter?'finish':'modules');


