function directManipulation({scene, room, selected, changed, place, announce}) {
  const canvas = scene.canvas;
  const viewer = canvas.parentElement;
  const touchInput = matchMedia('(pointer: coarse)');
  const preview = document.createElement('div');
  preview.className = 'placement-preview';
  preview.hidden = true;
  preview.setAttribute('aria-hidden', 'true');
  const label = document.createElement('div');
  label.className = 'manipulation-label';
  label.hidden = true;
  label.setAttribute('aria-hidden', 'true');
  viewer.append(preview, label);

  const axes = [
    {key:'width', name:'Ширина', size:'w', point:m=>[m.w, m.h*.58, m.d/2], vector:[1,0,0]},
    {key:'depth', name:'Глубина', size:'d', point:m=>[m.w/2, m.h*.24, m.d], vector:[0,0,1]},
    {key:'height', name:'Высота', size:'h', point:m=>[m.w*.2, m.h, m.d*.8], vector:[0,1,0]}
  ];
  let resize;
  let dragging;

  function project(item, spec, local) {
    const [x,y,z] = local;
    const turn = rotatedModule(item,spec);
    return scene.project(item.x+turn.ox+x*turn.c-z*turn.s, spec.base+y, item.z+turn.oz+x*turn.s+z*turn.c);
  }

  function projectedAxis(item, spec, axis) {
    const anchor = axis.point(spec);
    if (scene.flat) anchor[1] = spec.h;
    const [x,y] = project(item,spec,anchor);
    const [px,py] = project(item,spec,anchor.map((value,i)=>value+axis.vector[i]*20));
    return {x,y,vx:(px-x)/20,vy:(py-y)/20};
  }

  function screenLabel(text, x, y) {
    label.textContent = text;
    label.hidden = false;
    label.style.left = Math.max(6, Math.min(x+12,canvas.clientWidth-label.offsetWidth-6))+'px';
    label.style.top = Math.max(48, Math.min(y+12,canvas.clientHeight-label.offsetHeight-6))+'px';
  }

  function resizeCandidate(item, axis, value) {
    const before = rotatedModule(item);
    const next = {...item, [axis.key]:value};
    const after = rotatedModule(next);
    // Keep the opposite edge in place even when the module is rotated.
    next.x = Math.round(item.x+before.ox-after.ox);
    next.z = Math.round(item.z+before.oz-after.oz);
    return next;
  }

  function applySize(item, axis, value, original=item) {
    const originalSpec=itemSpec(original);
    if(axis.key==='height'&&originalSpec.base&&originalSpec.base+value>230)return false;
    const next = resizeCandidate(original,axis,value);
    if (!fits(room(),next)) return false;
    Object.assign(item,next);
    scene.draw();
    return true;
  }

  const handles = axes.map((axis,index) => {
    const handle = document.createElement('button');
    handle.type = 'button';
    handle.className = 'resize-handle';
    handle.dataset.dimension = axis.key;
    handle.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 12h18M7 8l-4 4 4 4m10-8 4 4-4 4"/></svg>';
    handle.hidden = true;
    viewer.append(handle);
    handle.addEventListener('pointerdown', event => {
      const item = selected(), range = item && customSizes[item.type]?.[index];
      if (event.button!==0 || !range || resize || dragging) return;
      const spec = itemSpec(item);
      const {vx,vy}=projectedAxis(item,spec,axis);
      if (vx*vx+vy*vy<.015) return;
      event.preventDefault();
      resize={key:event.pointerId, handle, axis, item, original:{...item}, value:spec[axis.size], vx, vy, range, x:event.clientX, y:event.clientY};
      handle.setPointerCapture(event.pointerId);
      scene.draw();
    });
    handle.addEventListener('pointermove', event => {
      if (resize?.key!==event.pointerId || resize.handle!==handle) return;
      const {vx,vy,x,y,value,range,item,original}=resize;
      const shift=((event.clientX-x)*vx+(event.clientY-y)*vy)/(vx*vx+vy*vy);
      const next=Math.max(range[0], Math.min(range[1],Math.round(value+shift)));
      const ok=applySize(item,axis,next,original);
      const box=canvas.getBoundingClientRect();
      screenLabel(ok ? axis.name+' '+next+' см' : 'Здесь не помещается',event.clientX-box.left,event.clientY-box.top);
      label.classList.toggle('blocked',!ok);
    });
    function endResize(event) {
      if (resize?.key!==event.pointerId || resize.handle!==handle) return;
      if (event.type!=='pointerup') {
        const {item,original}=resize;
        Object.assign(item,{x:original.x,z:original.z,[axis.key]:original[axis.key]});
      }
      resize=null;
      label.hidden=true;
      changed();
    }
    for (const event of ['pointerup','pointercancel','lostpointercapture']) handle.addEventListener(event,endResize);
    handle.addEventListener('keydown',event=>{
      if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      const item=selected(), range=item && customSizes[item.type]?.[index];
      if (!range) return;
      const direction=['ArrowUp','ArrowRight'].includes(event.key)?1:-1;
      const value=Math.max(range[0],Math.min(range[1],itemSpec(item)[axis.size]+direction*(event.shiftKey?5:1)));
      if(applySize(item,axis,value))changed();
      else announce('Для изменения размера нужно больше свободного места.');
    });
    return handle;
  });

  function showHandles() {
    const item=selected();
    const placed=[];
    for (const [i,handle] of handles.entries()) {
      const axis=axes[i];
      if (!item || dragging || scene.pointer || scene.pinch || !customSizes[item.type]?.[i] || (scene.flat&&i===2)) {
        handle.hidden=true;continue;
      }
      const spec=itemSpec(item);
      const {x,y,vx,vy}=projectedAxis(item,spec,axis);
      const outside=x<0||y<30||x>canvas.clientWidth||y>canvas.clientHeight-20;
      if (resize?.handle!==handle) handle.hidden=outside;
      if (handle.hidden) continue;
      const radius=handle.offsetWidth/2;
      const axisLength=Math.hypot(vx,vy);
      // On touch screens, keep the larger hit area outside the edge it edits.
      const offset=touchInput.matches&&axisLength ? (radius+4)/axisLength : 0;
      const {left,top}=resizeHandlePosition(x+vx*offset,y+vy*offset,canvas.clientWidth,canvas.clientHeight,radius,placed);
      placed.push({left,top});
      handle.style.left=left+'px';
      handle.style.top=top+'px';
      handle.style.setProperty('--arrow-angle',Math.atan2(vy,vx)+'rad');
      const dx=x-left,dy=y-top,distance=Math.hypot(dx,dy);
      const edge=distance*radius/Math.max(1,Math.abs(dx),Math.abs(dy));
      handle.style.setProperty('--guide-length',Math.max(0,distance-edge)+'px');
      handle.style.setProperty('--guide-start',edge+'px');
      handle.style.setProperty('--guide-angle',Math.atan2(dy,dx)+'rad');
      const name=axis.name+' '+spec[axis.size]+' см. Потяните или используйте клавиши со стрелками.';
      handle.title=name;handle.setAttribute('aria-label',name);
    }
  }

  function showPlacement(event, entry) {
    const box=canvas.getBoundingClientRect();
    const px=event.clientX-box.left, py=event.clientY-box.top;
    const spec=itemSpec(entry);
    const point=px>=0&&py>=0&&px<box.width&&py<box.height ? scene.floorAt(event,spec.base) : null;
    if (!point) {
      preview.hidden=label.hidden=true;
      return null;
    }
    const currentRoom=room();
    const candidate={...entry,id:Math.max(0,...currentRoom.items.map(item=>item.id))+1,r:0};
    const {x,z,snapped}=snapPlacement(currentRoom,candidate,point[0]-spec.w/2,point[1]-spec.d/2);
    Object.assign(candidate,{x,z});
    const permitted=point[0]>=0&&point[0]<=currentRoom.w&&point[1]>=0&&point[1]<=currentRoom.d&&fits(currentRoom,candidate);
    const corners=[[0,0,0],[spec.w,0,0],[spec.w,0,spec.d],[0,0,spec.d]];
    const clip=corners.map(corner=>project(candidate,spec,corner).map(n=>n+'px').join(' '));
    preview.style.clipPath='polygon('+clip.join(',')+')';
    preview.hidden=false;
    preview.classList.toggle('blocked',!permitted);
    screenLabel(permitted?(snapped?'Выровнено по краю':moduleName(candidate)):'Здесь не помещается',px,py);
    label.classList.toggle('blocked',!permitted);
    return {candidate,permitted};
  }

  function wireTile(button, entry, addOnClick) {
    let press;
    let suppressClick=false;
    button.addEventListener('click',event=>{
      if (suppressClick&&event.detail!==0) { suppressClick=false;return }
      addOnClick();
    });
    button.addEventListener('pointerdown',event=>{
      if (event.button!==0||dragging||resize) return;
      suppressClick=false;
      press={key:event.pointerId,x:event.clientX,y:event.clientY};
      button.setPointerCapture(event.pointerId);
    });
    button.addEventListener('pointermove',event=>{
      if (press?.key!==event.pointerId) return;
      if (!press.active) {
        if (Math.hypot(event.clientX-press.x,event.clientY-press.y)<7) return;
        press.active=true;dragging=button;
        button.classList.add('is-dragging');
        scene.draw();
      }
      showPlacement(event,entry);
    });
    function end(event) {
      if (press?.key!==event.pointerId) return;
      if (press.active) {
        const spot=event.type==='pointerup'?showPlacement(event,entry):null;
        suppressClick=true;
        preview.hidden=label.hidden=true;
        dragging=null;button.classList.remove('is-dragging');
        if (spot?.permitted) place(spot.candidate);
        else if (spot) announce('Место занято или предмет выходит за стену.');
        scene.draw();
      }
      press=null;
    }
    for(const event of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(event,end);
  }

  return {showHandles,wireTile,active:()=>Boolean(resize||dragging)};
}

function resizeHandlePosition(x,y,width,height,radius,placed) {
  const gap=2*radius+6;
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
  const left=clamp(x,radius+4,width-radius-4);
  const top=clamp(y,42+radius,height-37-radius);
  const xs=[left,...placed.flatMap(p=>[p.left-gap,p.left+gap])];
  const ys=[top,...placed.flatMap(p=>[p.top-gap,p.top+gap])];
  let best={left,top},distance=Infinity;
  for (const px of xs) for (const py of ys) {
    if(px<radius+4||px>width-radius-4||py<42+radius||py>height-37-radius)continue;
    if(placed.some(p=>Math.abs(p.left-px)<gap-.001&&Math.abs(p.top-py)<gap-.001))continue;
    const shift=Math.hypot(px-x,py-y);
    if(shift<distance){best={left:px,top:py};distance=shift}
  }
  return best;
}
