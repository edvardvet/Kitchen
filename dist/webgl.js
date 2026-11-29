class StudioScene {
  constructor(canvas,state,select,move,commit){
    this.canvas=canvas;
    this.state=state;this.select=select;this.move=move;this.commit=commit;
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.65));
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
    this.sun=new THREE.DirectionalLight(0xfff0d9,2.6);
    this.sun.castShadow=true;this.sun.shadow.mapSize.set(1024,1024);
    this.sun.shadow.normalBias=.55;this.sun.shadow.bias=-.00012;
    this.fill=new THREE.HemisphereLight(0xfffbef,0xa6a493,1.5);
    this.world.add(this.sun,this.sun.target,this.fill);
    this.models=new THREE.Group();this.world.add(this.models);
    this.nodes=new Map();this.arrivals=new Map();this.zoom=1;this.pan=new THREE.Vector3();
    this.yaw=this.goalYaw=-.57;this.pitch=this.goalPitch=.53;
    this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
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
      this.pointer=null;this.blockedSpot.visible=false;this.draw();this.commit();canvas.classList.remove('dragging');
    };
    for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,end);
    canvas.addEventListener('wheel',e=>{e.preventDefault();this.magnify(Math.exp(-e.deltaY*.0016))},{passive:false});
    canvas.addEventListener('webglcontextrestored',()=>{this.invalidateShadows();this.draw()});
  }
  invalidateShadows(){this.renderer.shadowMap.needsUpdate=true}
  draw(){if(!this.frame)this.frame=requestAnimationFrame(t=>{this.frame=0;this.render(t)})}
  arrive(id){if(!this.reduced)this.arrivals.set(id,performance.now());this.draw()}
  setView(flat){this.flat=flat;this.goalYaw=flat?0:-.57;this.goalPitch=flat?Math.PI/2-.0001:.53;this.draw()}
  magnify(factor){this.zoom=Math.max(.6,Math.min(2.7,this.zoom*factor));this.draw()}
  reset(){this.zoom=1;this.pan.set(0,0,0);this.setView(this.flat)}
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
    const ground=new THREE.Mesh(new THREE.PlaneGeometry(w,d),floor);ground.rotation.x=-Math.PI/2;ground.position.set(w/2,.06,d/2);ground.receiveShadow=true;group.add(ground);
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
    }
    if(!this.contactShadow){
      const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
      const c=canvas.getContext('2d'),g=c.createRadialGradient(64,64,12,64,64,64);
      g.addColorStop(0,'rgba(58,46,33,.48)');g.addColorStop(.7,'rgba(58,46,33,.23)');g.addColorStop(1,'rgba(58,46,33,0)');
      c.fillStyle=g;c.fillRect(0,0,128,128);
      this.contactShadow=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),transparent:true,depthWrite:false,toneMapped:false});
    }
    const shade=new THREE.Mesh(new THREE.PlaneGeometry(w*1.45,d*1.5),this.contactShadow);
    shade.rotation.x=-Math.PI/2;shade.position.set(w*.52,-8.5,d*.53);group.add(shade);
    const reach=Math.max(w,d,350);
    this.sun.position.set(w+230,520,d*.78);this.sun.target.position.set(w/2,0,d/2);
    const shadow=this.sun.shadow.camera;
    Object.assign(shadow,{left:-reach*.84,right:reach*.84,top:reach*.84,bottom:-reach*.84,far:reach*3+1100});shadow.updateProjectionMatrix();
    this.invalidateShadows();
  }
  sync(room,selected,t){
    const shellKey=[room.w,room.d,room.floor,room.wall,room.windowStyle].join('/');
    if(shellKey!==this.shellKey){this.shellKey=shellKey;this.shell(room)}
    if(this.lighting!==room.light||!this.lightReady){
      this.lighting=room.light;this.lightReady=true;const warm=room.light==='evening';
      this.sun.color.set(warm?0xffab62:0xfff0da);this.sun.intensity=warm?1.9:2.5;
      this.fill.intensity=warm?.72:1.05;this.world.environmentIntensity=warm?.42:.53;
    }
    const ids=new Set(room.items.map(i=>i.id));
    for(const [id,entry] of this.nodes)if(!ids.has(id)){this.disposeGroup(entry.group);this.nodes.delete(id);this.arrivals.delete(id);this.invalidateShadows()}
    this.marker.visible=false;
    for(const item of room.items){
      const m=itemSpec(item), turn=rotatedModule(item,m);
      const material=item.finish||room.finish,key=[item.type,m.w,m.d,m.h,item.variant,item.handle,item.front].join('/');
      const palette=kitchenMaterials(material,room.counter);
      let entry=this.nodes.get(item.id);
      if(entry?.key!==key){
        if(entry)this.disposeGroup(entry.group);
        const group=makeKitchenMesh(item,room,palette);
        const slots=new Map(Object.entries(palette).map(([slot,mat])=>[mat,slot]));
        for(const mesh of group.children)mesh.userData.surface=slots.get(mesh.material);
        group.userData.itemId=item.id;this.models.add(group);entry={group,key,palette};this.nodes.set(item.id,entry);this.invalidateShadows();
      }else if(entry.palette!==palette){
        for(const mesh of entry.group.children)mesh.material=palette[mesh.userData.surface];
        entry.palette=palette;
      }
      const g=entry.group,start=this.arrivals.get(item.id);
      const mix=start===undefined?1:Math.min(1,(t-start)/280);
      if(mix>=1)this.arrivals.delete(item.id);
      const x=item.x+turn.ox,z=item.z+turn.oz,y=m.base+14*(1-mix)**3;
      if(g.position.x!==x||g.position.y!==y||g.position.z!==z||g.rotation.y!==-turn.rad){
        g.position.set(x,y,z);g.rotation.y=-turn.rad;this.invalidateShadows();
      }
      if(item.id===selected){
        this.marker.visible=true;this.marker.position.set(x,m.base+.7,z);this.marker.rotation.y=-turn.rad;this.marker.scale.set(m.w,1,m.d);
      }
    }
  }
  render(t){
    const {room,selected}=this.state(),w=this.canvas.clientWidth,h=this.canvas.clientHeight;
    if(!w||!h)return;
    if(w!==this.width||h!==this.height){this.width=w;this.height=h;this.renderer.setSize(w,h,false)}
    const ease=this.reduced?1:1-Math.exp(-Math.min(80,t-(this.lastTime||t-16))*.019);this.lastTime=t;
    this.yaw+=(this.goalYaw-this.yaw)*ease;this.pitch+=(this.goalPitch-this.pitch)*ease;
    this.sync(room,selected,t);
    const top=Math.max(0,(this.pitch-.75)/(.82)),aspect=w/h;
    const spanX=Math.abs(Math.cos(this.yaw))*room.w+Math.abs(Math.sin(this.yaw))*room.d;
    const spanZ=Math.abs(Math.sin(this.yaw))*room.w+Math.abs(Math.cos(this.yaw))*room.d;
    const spanY=spanZ*Math.sin(this.pitch)+230*Math.cos(this.pitch);
    const size=Math.max(spanY*1.14,spanX/aspect*1.12)/this.zoom;
    const target=new THREE.Vector3(room.w/2,Math.max(0,93*(1-top)),room.d/2).add(this.pan);
    this.camera.position.set(target.x+1800*Math.sin(this.yaw)*Math.cos(this.pitch),target.y+1800*Math.sin(this.pitch),target.z+1800*Math.cos(this.yaw)*Math.cos(this.pitch));
    Object.assign(this.camera,{left:-size*aspect/2,right:size*aspect/2,top:size/2,bottom:-size/2});
    this.camera.lookAt(target);this.camera.updateProjectionMatrix();this.camera.updateMatrixWorld();
    const back=Math.cos(this.yaw)>-.03&&this.pitch<1.48,side=Math.sin(this.yaw)<.04&&this.pitch<1.48;
    if(this.backWall.visible!==back||this.sideWall.visible!==side)this.invalidateShadows();
    this.backWall.visible=back;this.sideWall.visible=side;
    this.renderer.render(this.world,this.camera);
    this.onView?.();
    if(this.arrivals.size||Math.abs(this.goalPitch-this.pitch)>.0001||Math.abs(this.goalYaw-this.yaw)>.0001)this.draw();
  }
  setRay(e){
    const rect=this.canvas.getBoundingClientRect();
    this.ndc.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);
    this.ray.setFromCamera(this.ndc,this.camera);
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
    const intersection=this.ray.intersectObjects(this.models.children,true)[0];let obj=intersection?.object;
    while(obj&&obj.userData.itemId===undefined)obj=obj.parent;
    return {id:obj?.userData.itemId,point:intersection?.point};
  }
  itemAt(e){return this.hit(e).id}
  down(e){
    if(e.pointerType==='touch'){
      this.touches.set(e.pointerId,[e.clientX,e.clientY]);
      if(this.touches.size===2){
        this.commit();this.pointer=null;this.blockedSpot.visible=false;this.draw();
        const [a,b]=this.touches.values();
        this.pinch={length:Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1])),zoom:this.zoom,
          x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,pan:this.pan.clone()};
        this.canvas.setPointerCapture(e.pointerId);return;
      }
    }
    if(this.pointer||e.button!==0)return;
    this.goalYaw=this.yaw;this.goalPitch=this.pitch;
    const {id,point}=this.hit(e);
    const item=this.state().room.items.find(i=>i.id===id);
    this.pointer={key:e.pointerId,x:e.clientX,y:e.clientY,yaw:this.yaw,pitch:this.pitch};
    if(e.shiftKey){
      this.pointer.pan=this.pan.clone();
    }else if(item){
      this.plane.constant=-point.y;
      this.pointer.item={...item};this.pointer.anchor=point.clone();this.select(item.id);
    }
    this.canvas.setPointerCapture(e.pointerId);this.canvas.classList.add('dragging');
  }
  panFrom(start,dx,dy){
    const unit=(this.camera.right-this.camera.left)/this.width;
    this.pan.set(start.x-dx*unit*Math.cos(this.yaw)-dy*unit*Math.sin(this.yaw)*Math.sin(this.pitch),
      start.y+dy*unit*Math.cos(this.pitch),start.z+dx*unit*Math.sin(this.yaw)-dy*unit*Math.cos(this.yaw)*Math.sin(this.pitch));
  }
  drag(e){
    if(this.touches.has(e.pointerId))this.touches.set(e.pointerId,[e.clientX,e.clientY]);
    if(this.pinch&&this.touches.size===2){
      const [a,b]=this.touches.values(),p=this.pinch;
      this.zoom=Math.max(.6,Math.min(2.7,p.zoom*Math.hypot(a[0]-b[0],a[1]-b[1])/p.length));
      this.panFrom(p.pan,(a[0]+b[0])/2-p.x,(a[1]+b[1])/2-p.y);this.draw();return;
    }
    const p=this.pointer;if(!p||p.key!==e.pointerId)return;
    const dx=e.clientX-p.x,dy=e.clientY-p.y;
    if(Math.abs(dx)+Math.abs(dy)<3)return;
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
    }else if(!this.flat){this.goalYaw=p.yaw-dx*.008;this.goalPitch=Math.max(.18,Math.min(1.36,p.pitch+dy*.006));this.draw()}
  }
}
