class StudioScene {
  constructor(canvas,state,select,move,commit){
    this.canvas=canvas;
    this.state=state;this.select=select;this.move=move;this.commit=commit;
    const compact=matchMedia('(pointer: coarse)').matches;
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio||1,compact?1.5:2));
    this.renderer.shadowMap.enabled=true;
    this.renderer.shadowMap.type=THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate=false;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure=1.02;
    this.world=new THREE.Scene();
    const studio=new THREE.RoomEnvironment(),pmrem=new THREE.PMREMGenerator(this.renderer);
    this.environment=pmrem.fromScene(studio,.04);
    this.world.environment=this.environment.texture;
    this.world.environmentIntensity=.55;
    studio.dispose();pmrem.dispose();
    this.camera=new THREE.OrthographicCamera(-1,1,1,-1,1,7000);
    this.previewCamera=new THREE.PerspectiveCamera(47,1,4,7000);
    this.sun=new THREE.DirectionalLight(0xfff0d9,2.6);
    this.sun.castShadow=true;
    this.sun.shadow.mapSize.setScalar(compact?1024:2048);
    this.sun.shadow.radius=compact?2:3;
    this.sun.shadow.normalBias=.38;this.sun.shadow.bias=-.00015;
    this.fill=new THREE.HemisphereLight(0xfffbef,0xa6a493,1.5);
    this.dayColor=new THREE.Color(0xfff3e1);this.eveningColor=new THREE.Color(0xffb66f);
    this.daySky=new THREE.Color(0xe6edf1);this.eveningSky=new THREE.Color(0x8f97aa);
    this.windowGlass=new THREE.MeshBasicMaterial({toneMapped:false});
    this.accents=Array.from({length:2},()=>new THREE.PointLight(0xffd8a1,0,170));
    this.world.add(this.sun,this.sun.target,this.fill,...this.accents);
    this.models=new THREE.Group();this.world.add(this.models);
    this.nodes=new Map();this.arrivals=new Map();this.zoom=1;this.pan=new THREE.Vector3();
    this.yaw=this.goalYaw=-.57;this.pitch=this.goalPitch=.53;
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    this.reduced=motion.matches;
    motion.addEventListener('change',()=>{this.reduced=motion.matches;this.draw()});
    this.ray=new THREE.Raycaster();this.ndc=new THREE.Vector2();
    this.plane=new THREE.Plane(new THREE.Vector3(0,1,0),0);
    this.marker=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0,0,0),new THREE.Vector3(1,0,0),new THREE.Vector3(1,0,1),new THREE.Vector3(0,0,1)
    ]),new THREE.LineBasicMaterial({color:0xe5bf00,toneMapped:false,depthTest:false}));
    this.marker.renderOrder=100;this.world.add(this.marker);
    this.blockedSpot=new THREE.LineLoop(this.marker.geometry,new THREE.LineBasicMaterial({color:0xb35138,depthTest:false}));
    this.blockedSpot.visible=false;this.blockedSpot.renderOrder=101;this.world.add(this.blockedSpot);
    this.touches=new Map();
    new ResizeObserver(()=>this.draw()).observe(canvas);
    canvas.addEventListener('pointerdown',e=>this.down(e));
    canvas.addEventListener('pointermove',e=>this.drag(e));
    const end=e=>{
      this.touches.delete(e.pointerId);
      if(this.pinch){if(this.touches.size<2)this.pinch=null;this.pointer=null}
      else if(this.pointer?.key!==e.pointerId)return;
      if(this.preview&&this.pointer?.tap&&e.type==='pointerup')this.toggleFront(this.hit(e).front);
      if(this.pointer?.item)this.commit();
      this.pointer=null;this.blockedSpot.visible=false;this.draw();canvas.classList.remove('dragging');
    };
    for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,end);
    canvas.addEventListener('wheel',e=>{e.preventDefault();this.magnify(Math.exp(-e.deltaY*.0016))},{passive:false});
    canvas.addEventListener('webglcontextrestored',()=>{this.invalidateShadows();this.draw()});
  }
  invalidateShadows(){this.renderer.shadowMap.needsUpdate=true}
  draw(){if(!this.frame)this.frame=requestAnimationFrame(t=>{this.frame=0;this.render(t)})}
  arrive(id){if(!this.reduced)this.arrivals.set(id,performance.now());this.draw()}
  setView(flat){this.flat=flat;this.goalYaw=flat?0:-.57;this.goalPitch=flat?Math.PI/2-.0001:.53;this.draw()}
  magnify(factor){this.zoom=Math.max(.6,Math.min(this.preview?1.85:2.7,this.zoom*factor));this.draw()}
  reset(){
    this.zoom=1;this.pan.set(0,0,0);
    if(this.preview)this.previewAngle(this.eye,this.detailItem);else this.setView(this.flat);
  }
  setPreview(active){
    if(active){
      const {yaw,pitch,goalYaw,goalPitch,zoom}=this;
      this.editorView={yaw,pitch,goalYaw,goalPitch,zoom,pan:this.pan.clone()};
      this.preview=true;this.eyeMix=0;this.detailMix=0;this.yaw=-.38;this.pitch=.53;
      this.previewAngle(false);
    }else{
      Object.assign(this,this.editorView);
      this.preview=false;this.previewLight=undefined;
      for(const {group} of this.nodes.values()){
        for(const front of group.userData.fronts)front.userData.front.open=false;
      }
      this.draw();
    }
  }
  previewAngle(eye,item){
    this.eye=eye;
    this.detailItem=item;
    let yaw=eye?-.26:-.38, pitch=eye?.018:.53;
    if(item){
      const spec=itemSpec(item), turn=rotatedModule(item,spec);
      this.detailTarget=new THREE.Vector3(
        item.x+turn.w/2,spec.base+(spec.top?spec.h-8:spec.h*.57),item.z+turn.d/2
      );
      this.detailWidth=Math.min(spec.w,125)+18;
      yaw=-turn.rad-.28;
      pitch=.34;
    }
    const offset=yaw-this.yaw;
    this.goalYaw=this.yaw+Math.atan2(Math.sin(offset),Math.cos(offset));
    this.goalPitch=pitch;
    this.zoom=1;this.pan.set(0,0,0);this.draw();
  }
  toggleFront(front){
    if(!front)return;
    front.userData.front.open=!front.userData.front.open;
    this.draw();
  }
  toggleSelectedFront(id){
    const fronts=this.nodes.get(id)?.group.userData.fronts;
    const first=fronts?.[0]??[...this.nodes.values()]
      .find(({group})=>group.userData.fronts.length)?.group.userData.fronts[0];
    this.toggleFront(first);
  }
  orbit(yaw,pitch){
    this.goalYaw+=yaw;
    this.goalPitch=Math.max(-.12,Math.min(1.36,this.goalPitch+pitch));
    this.draw();
  }
  blend(value,goal,delta,speed){
    if(this.reduced||Math.abs(goal-value)<.001)return goal;
    return goal+(value-goal)*Math.exp(-delta*speed);
  }
  disposeGroup(group,all=false){group.traverse(n=>{if(n.geometry&&(all||n.geometry.userData.unique))n.geometry.dispose()});group.removeFromParent()}
  shell(room){
    if(this.shellGroup)this.disposeGroup(this.shellGroup,true);
    const group=new THREE.Group();this.world.add(group);this.shellGroup=group;
    const {w,d}=room,h=230,wall=roomMaterial('wall-'+(room.wall||'chalk')),floor=roomMaterial('floor-'+(room.floor||'oak'));
    const trim=roomMaterial('wall-chalk');
    const box=(parent,x,y,z,width,height,depth,mat)=>{
      const mesh=new THREE.Mesh(new THREE.BoxGeometry(width,height,depth),mat);
      mesh.position.set(x+width/2,y+height/2,z+depth/2);mesh.receiveShadow=true;mesh.castShadow=true;parent.add(mesh);return mesh;
    };
    box(group,-3,-8,-3,w+6,8,d+6,trim);
    const floorGeometry=new THREE.PlaneGeometry(w,d);
    const uv=floorGeometry.attributes.uv,repeat=(room.floor??'oak')==='oak'?216:360;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*w/repeat,uv.getY(i)*d/repeat);
    const ground=new THREE.Mesh(floorGeometry,floor);
    ground.rotation.x=-Math.PI/2;ground.position.set(w/2,.06,d/2);
    ground.receiveShadow=true;group.add(ground);
    this.backWall=new THREE.Group();this.sideWall=new THREE.Group();group.add(this.backWall,this.sideWall);
    box(this.backWall,-3,0,-5,w+6,h,5,wall);
    box(this.backWall,0,0,0,w,7,1.8,trim);
    const span=d*(room.windowStyle==='narrow'?.24:.52),start=(d-span)/2,sill=95,top=196;
    if(room.windowStyle==='none')box(this.sideWall,w,0,0,5,h,d,wall);
    else{
    box(this.sideWall,w,0,0,5,h,start,wall);box(this.sideWall,w,0,start+span,5,h,d-start-span,wall);
    box(this.sideWall,w,0,start,5,sill,span,wall);box(this.sideWall,w,top,start,5,h-top,span,wall);
    box(this.sideWall,w-3,sill-2,start-3,9,3,span+6,trim);
    for(const z of [start,start+span/2,start+span-2])box(this.sideWall,w,sill,z,4,top-sill,2,trim);
    for(const y of [sill,top-2])box(this.sideWall,w,y,start,4,2,span,trim);
    const pane=box(this.sideWall,w+4.7,sill,start,.2,top-sill,span,this.windowGlass);
    pane.castShadow=pane.receiveShadow=false;
    }
    if(!this.contactShadow){
      const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
      const c=canvas.getContext('2d'),g=c.createRadialGradient(64,64,12,64,64,64);
      g.addColorStop(0,'rgba(58,46,33,.48)');g.addColorStop(.7,'rgba(58,46,33,.23)');g.addColorStop(1,'rgba(58,46,33,0)');
      c.fillStyle=g;c.fillRect(0,0,128,128);
      this.contactShadow=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),transparent:true,depthWrite:false,toneMapped:false});
      this.moduleShadow=this.contactShadow.clone();
      this.moduleShadow.opacity=.62;
      this.moduleShadowPlane=new THREE.PlaneGeometry(1,1);
      this.moduleShadowPlane.rotateX(-Math.PI/2);
    }
    const shade=new THREE.Mesh(new THREE.PlaneGeometry(w*1.45,d*1.5),this.contactShadow);
    shade.rotation.x=-Math.PI/2;shade.position.set(w*.52,-8.5,d*.53);group.add(shade);
    const reach=Math.max(w,d,350);
    const fromWindow=room.windowStyle!=='none';
    this.sun.target.position.set(w*.32,18,d*.48);
    const offset=w*.68;
    this.sun.position.copy(this.sun.target.position).add(new THREE.Vector3(
      fromWindow?offset*3:-offset*2,fromWindow?390:460,d*.12));
    const shadow=this.sun.shadow.camera;
    Object.assign(shadow,{left:-reach*.84,right:reach*.84,top:reach*.84,bottom:-reach*.84,far:reach*3+1100});shadow.updateProjectionMatrix();
    this.invalidateShadows();
  }
  sync(room,selected,t,delta){
    const shellKey=[room.w,room.d,room.floor,room.wall,room.windowStyle].join('/');
    if(shellKey!==this.shellKey){this.shellKey=shellKey;this.shell(room)}
    const warm=Number((this.previewLight??room.light)==='evening');
    this.lightMix=this.blend(this.lightMix??warm,warm,delta,.008);
    const light=this.lightMix;
    this.sun.color.copy(this.dayColor).lerp(this.eveningColor,light);
    this.windowGlass.color.copy(this.daySky).lerp(this.eveningSky,light);
    this.sun.intensity=2.9-1.5*light;
    this.fill.intensity=1.25-.63*light;
    this.world.environmentIntensity=.55-.15*light;
    this.renderer.toneMappingExposure=1.04-.13*light;
    const ids=new Set(room.items.map(i=>i.id));
    for(const [id,entry] of this.nodes)if(!ids.has(id)){
      this.disposeGroup(entry.group);entry.shade.removeFromParent();
      this.nodes.delete(id);this.arrivals.delete(id);this.invalidateShadows();
    }
    this.marker.visible=false;
    let frontsMoving=false,accentIndex=0;
    for(const item of room.items){
      const m=itemSpec(item), turn=rotatedModule(item,m);
      const material=item.finish||room.finish,key=[item.type,m.w,m.d,m.h,item.variant,item.handle,item.front].join('/');
      const palette=kitchenMaterials(material,room.counter);
      let entry=this.nodes.get(item.id);
      if(entry?.key!==key){
        const shade=entry?.shade??new THREE.Mesh(this.moduleShadowPlane,this.moduleShadow);
        if(!entry)this.world.add(shade);
        if(entry)this.disposeGroup(entry.group);
        const group=makeKitchenMesh(item,room,palette);
        const slots=new Map(Object.entries(palette).map(([slot,mat])=>[mat,slot]));
        group.traverse(mesh=>{if(mesh.isMesh)mesh.userData.surface=slots.get(mesh.material)});
        group.userData.itemId=item.id;this.models.add(group);entry={group,key,palette,shade};this.nodes.set(item.id,entry);this.invalidateShadows();
      }else if(entry.palette!==palette){
        entry.group.traverse(mesh=>{if(mesh.isMesh)mesh.material=palette[mesh.userData.surface]});
        entry.palette=palette;
      }
      const g=entry.group,start=this.arrivals.get(item.id);
      const mix=start===undefined?1:Math.min(1,(t-start)/280);
      if(mix>=1)this.arrivals.delete(item.id);
      const x=item.x+turn.ox,z=item.z+turn.oz,y=m.base+14*(1-mix)**3;
      if(g.position.x!==x||g.position.y!==y||g.position.z!==z||g.rotation.y!==-turn.rad){
        g.position.set(x,y,z);g.rotation.y=-turn.rad;this.invalidateShadows();
      }
      const shade=entry.shade;
      shade.visible=m.base===0;
      if(shade.visible){
        const left=Math.max(0,item.x-12),right=Math.min(room.w,item.x+turn.w+12);
        const back=Math.max(0,item.z-12),front=Math.min(room.d,item.z+turn.d+12);
        shade.position.set((left+right)/2,.11,(back+front)/2);
        shade.scale.set(right-left,1,front-back);
      }
      for(const front of g.userData.fronts){
        const motion=front.userData.front;
        const goal=Number(motion.open);
        const amount=this.blend(motion.amount,goal,delta,.013);
        if(amount!==motion.amount){
          motion.amount=amount;
          front.position.z=motion.closedZ+motion.slide*amount;
          front.rotation.y=motion.swing*amount;
          this.invalidateShadows();
        }
        frontsMoving ||= amount!==goal;
      }
      if(item.type==='wallCabinet'&&accentIndex<this.accents.length){
        const lamp=this.accents[accentIndex++];
        lamp.position.set(m.w/2,-3,m.d*.68).applyAxisAngle(StudioScene.up,-turn.rad).add(g.position);
        lamp.intensity=light*5100;
      }
      if(!this.preview&&item.id===selected){
        this.marker.visible=true;this.marker.position.set(x,m.base+.7,z);this.marker.rotation.y=-turn.rad;this.marker.scale.set(m.w,1,m.d);
      }
    }
    while(accentIndex<this.accents.length)this.accents[accentIndex++].intensity=0;
    return frontsMoving||light!==warm;
  }
  static up=new THREE.Vector3(0,1,0);
  render(t){
    const {room,selected}=this.state(),w=this.canvas.clientWidth,h=this.canvas.clientHeight;
    if(!w||!h)return;
    if(w!==this.width||h!==this.height){this.width=w;this.height=h;this.renderer.setSize(w,h,false)}
    const delta=Math.min(50,t-(this.lastTime||t-16));this.lastTime=t;
    const speed=this.preview?.010:.019;
    this.yaw=this.blend(this.yaw,this.goalYaw,delta,speed);
    this.pitch=this.blend(this.pitch,this.goalPitch,delta,speed);
    const moving=this.sync(room,selected,t,delta);
    const top=Math.max(0,(this.pitch-.75)/(.82)),aspect=w/h;
    const spanX=Math.abs(Math.cos(this.yaw))*room.w+Math.abs(Math.sin(this.yaw))*room.d;
    const spanZ=Math.abs(Math.sin(this.yaw))*room.w+Math.abs(Math.cos(this.yaw))*room.d;
    const spanY=spanZ*Math.sin(this.pitch)+230*Math.cos(this.pitch);
    const size=Math.max(spanY*1.14,spanX/aspect*1.12)/this.zoom;
    let camera=this.camera,distance=1800,height=Math.max(0,93*(1-top));
    let targetX=room.w/2,targetZ=room.d/2;
    if(this.preview){
      this.eyeMix=this.blend(this.eyeMix,Number(this.eye),delta,speed);
      this.detailMix=this.blend(this.detailMix,Number(Boolean(this.detailItem)),delta,speed);
      camera=this.previewCamera;camera.aspect=aspect;
      const tangent=Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
      const nearDepth=spanZ*Math.cos(this.pitch)/2+115*Math.sin(this.pitch);
      distance=(size*this.zoom/(2*tangent)+nearDepth*.75)/this.zoom;
      height=105+34*this.eyeMix;
      if(this.detailMix>0){
        const mix=this.detailMix,focus=this.detailTarget;
        const near=Math.max(158,this.detailWidth/(2*tangent*aspect))/this.zoom;
        targetX=THREE.MathUtils.lerp(targetX,focus.x,mix);
        targetZ=THREE.MathUtils.lerp(targetZ,focus.z,mix);
        height=THREE.MathUtils.lerp(height,focus.y,mix);
        distance=THREE.MathUtils.lerp(distance,near,mix);
      }
      this.previewSpan=2*distance*tangent*aspect;
    }else{
      Object.assign(camera,{left:-size*aspect/2,right:size*aspect/2,top:size/2,bottom:-size/2});
    }
    const target=new THREE.Vector3(targetX,height,targetZ).add(this.pan);
    camera.position.set(target.x+distance*Math.sin(this.yaw)*Math.cos(this.pitch),target.y+distance*Math.sin(this.pitch),target.z+distance*Math.cos(this.yaw)*Math.cos(this.pitch));
    camera.lookAt(target);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    const back=Math.cos(this.yaw)>-.03&&this.pitch<1.48,side=Math.sin(this.yaw)<.04&&this.pitch<1.48;
    if(this.backWall.visible!==back||this.sideWall.visible!==side)this.invalidateShadows();
    this.backWall.visible=back;this.sideWall.visible=side;
    this.renderer.render(this.world,camera);
    this.onView?.();
    if(this.arrivals.size||moving||this.goalPitch!==this.pitch||this.goalYaw!==this.yaw||
      this.preview&&(this.eyeMix!==Number(this.eye)||this.detailMix!==Number(Boolean(this.detailItem))))this.draw();
  }
  setRay(e){
    const rect=this.canvas.getBoundingClientRect();
    this.ndc.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);
    this.ray.setFromCamera(this.ndc,this.preview?this.previewCamera:this.camera);
  }
  screenPoint(item){
    const spec=itemSpec(item),bounds=footprint(item);
    return this.project(item.x+bounds.w/2,spec.base+spec.h,item.z+bounds.d/2);
  }
  project(x,y,z){
    const point=new THREE.Vector3(x,y,z).project(this.camera);
    return [(point.x+1)*this.canvas.clientWidth/2,(1-point.y)*this.canvas.clientHeight/2];
  }
  floorAt(event,y=0){
    this.setRay(event);
    const plane=new THREE.Plane(new THREE.Vector3(0,1,0),-y);
    const point=this.ray.ray.intersectPlane(plane,new THREE.Vector3());
    return point?[point.x,point.z]:null;
  }
  hit(e){
    this.setRay(e);
    const intersection=this.ray.intersectObjects(this.models.children,true)[0];
    let obj=intersection?.object,front;
    while(obj&&obj.userData.itemId===undefined){
      if(obj.userData.front)front=obj;
      obj=obj.parent;
    }
    return {id:obj?.userData.itemId,point:intersection?.point,front};
  }
  itemAt(e){return this.hit(e).id}
  down(e){
    if(e.pointerType==='touch'){
      this.touches.set(e.pointerId,[e.clientX,e.clientY]);
      if(this.touches.size===2){
        if(this.pointer?.item)this.commit();
        this.pointer=null;this.blockedSpot.visible=false;this.draw();
        const [a,b]=this.touches.values();
        this.pinch={length:Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1])),zoom:this.zoom,
          x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,pan:this.pan.clone()};
        this.canvas.setPointerCapture(e.pointerId);return;
      }
    }
    const panning=e.button===1||(e.button===0&&e.shiftKey);
    if(this.pointer||(!panning&&e.button!==0))return;
    if(panning)e.preventDefault();
    this.goalYaw=this.yaw;this.goalPitch=this.pitch;
    this.pointer={key:e.pointerId,x:e.clientX,y:e.clientY,yaw:this.yaw,pitch:this.pitch};
    this.pointer.tap=this.preview&&!panning;
    if(panning){
      this.pointer.pan=this.pan.clone();
    }else if(!this.preview){
      const {id,point}=this.hit(e);
      const item=this.state().room.items.find(i=>i.id===id);
      if(item){
        this.plane.constant=-point.y;
        this.pointer.item={...item};this.pointer.anchor=point.clone();this.select(item.id);
      }
    }
    this.canvas.setPointerCapture(e.pointerId);this.canvas.classList.add('dragging');
  }
  panFrom(start,dx,dy){
    const unit=(this.preview?this.previewSpan:this.camera.right-this.camera.left)/this.width;
    this.pan.set(start.x-dx*unit*Math.cos(this.yaw)-dy*unit*Math.sin(this.yaw)*Math.sin(this.pitch),
      start.y+dy*unit*Math.cos(this.pitch),start.z+dx*unit*Math.sin(this.yaw)-dy*unit*Math.cos(this.yaw)*Math.sin(this.pitch));
  }
  drag(e){
    if(this.touches.has(e.pointerId))this.touches.set(e.pointerId,[e.clientX,e.clientY]);
    if(this.pinch&&this.touches.size===2){
      const [a,b]=this.touches.values(),p=this.pinch;
      this.zoom=Math.max(.6,Math.min(this.preview?1.85:2.7,p.zoom*Math.hypot(a[0]-b[0],a[1]-b[1])/p.length));
      this.panFrom(p.pan,(a[0]+b[0])/2-p.x,(a[1]+b[1])/2-p.y);this.draw();return;
    }
    const p=this.pointer;if(!p||p.key!==e.pointerId)return;
    const dx=e.clientX-p.x,dy=e.clientY-p.y;
    if((!this.preview||p.tap)&&Math.abs(dx)+Math.abs(dy)<(p.tap?7:3))return;
    p.tap=false;
    if(p.pan){
      this.panFrom(p.pan,dx,dy);this.draw();
    }else if(p.item){
      this.setRay(e);const hit=this.ray.ray.intersectPlane(this.plane,new THREE.Vector3());
      if(hit){
        const x=p.item.x+hit.x-p.anchor.x,z=p.item.z+hit.z-p.anchor.z;
        this.blockedSpot.visible=!this.move(p.item.id,x,z);
        if(this.blockedSpot.visible){const s=footprint(p.item);this.blockedSpot.position.set(x,itemSpec(p.item).base+1,z);this.blockedSpot.scale.set(s.w,1,s.d)}
        this.draw();
      }
    }else if(!this.flat||this.preview){
      this.goalYaw=p.yaw-dx*.008;
      this.goalPitch=Math.max(this.preview?-.12:.18,Math.min(1.36,p.pitch+dy*.006));
      this.draw();
    }
  }
}
