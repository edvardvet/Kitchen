// Orthographic projection of the room in physical dimensions. Faces and picking
// use the same projection, including during camera motion and module rotation.
class KitchenScene {
  constructor(canvas,getState,select,move,commit){
    this.canvas=canvas;this.ctx=canvas.getContext('2d');this.state=getState;
    this.select=select;this.move=move;this.commit=commit;
    this.yaw=-.45;this.pitch=.57;this.goalYaw=this.yaw;this.goalPitch=this.pitch;
    this.panX=this.panY=0;
    this.zoom=1;this.flat=false;this.hits=[];this.animations=new Map();
    this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    new ResizeObserver(()=>this.draw()).observe(canvas);
    canvas.addEventListener('pointerdown',e=>this.down(e));
    canvas.addEventListener('pointermove',e=>this.drag(e));
    canvas.addEventListener('pointerup',()=>this.up());
    canvas.addEventListener('pointercancel',()=>this.up());
    canvas.addEventListener('lostpointercapture',()=>this.up());
    canvas.addEventListener('wheel',e=>{e.preventDefault();this.magnify(Math.exp(-e.deltaY*.0016))},{passive:false});
  }
  setView(flat){this.flat=flat;this.goalYaw=flat?0:-.45;this.goalPitch=flat?Math.PI/2:.57;this.draw()}
  setPreview(active){
    if(active){
      const {flat,yaw,pitch,goalYaw,goalPitch,zoom,panX,panY}=this;
      this.editorView={flat,yaw,pitch,goalYaw,goalPitch,zoom,panX,panY};
      this.flat=false;this.reset();
    }else{
      Object.assign(this,this.editorView);this.draw();
    }
    this.preview=active;
  }
  reset(){this.zoom=1;this.panX=this.panY=0;this.setView(this.flat)}
  magnify(k){this.zoom=Math.min(2,Math.max(.65,this.zoom*k));this.draw()}
  arrive(id){if(!this.reduced)this.animations.set(id,performance.now());this.draw()}
  draw(){if(!this.frame)this.frame=requestAnimationFrame(t=>{this.frame=0;this.paint(t)})}
  project(x,y,z){return [this.ox+this.scale*(this.cs*x-this.sn*z),this.oy+this.scale*(this.sp*(this.sn*x+this.cs*z)-this.cp*y)]}
  floor(x,y){const u=(x-this.ox)/this.scale,v=(y-this.oy)/this.scale/this.sp;return [this.cs*u+this.sn*v,-this.sn*u+this.cs*v]}
  polygon(points,fill,stroke=null,width=1){
    const ctx=this.ctx;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
    if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}
  }
  face(points,fill,stroke,width){this.polygon(points.map(p=>this.project(...p)),fill,stroke,width)}
  line(a,b,color,width=1){const c=this.ctx;c.beginPath();c.moveTo(...this.project(...a));c.lineTo(...this.project(...b));c.strokeStyle=color;c.lineWidth=width;c.stroke()}
  paint(time){
    const {room,selected}=this.state();const rect=this.canvas.getBoundingClientRect(),width=rect.width,height=rect.height;
    if(!width||!height)return;
    const dpr=Math.min(2,devicePixelRatio||1);
    if(this.canvas.width!==Math.round(width*dpr)||this.canvas.height!==Math.round(height*dpr)){this.canvas.width=Math.round(width*dpr);this.canvas.height=Math.round(height*dpr)}
    const ctx=this.ctx;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
    const ease=this.reduced?1:.18;
    this.yaw+=(this.goalYaw-this.yaw)*ease;this.pitch+=(this.goalPitch-this.pitch)*ease;
    this.cs=Math.cos(this.yaw);this.sn=Math.sin(this.yaw);this.sp=Math.sin(this.pitch);this.cp=Math.cos(this.pitch);
    this.scale=1;this.ox=0;this.oy=0;
    const {w,d}=room;
    const corners=[[0,0,0],[w,0,0],[w,0,d],[0,0,d],[0,213,0],[w,213,0]];
    corners.push([0,230,d],[w,230,d]);
    const projected=corners.map(p=>this.project(...p)),xs=projected.map(p=>p[0]),ys=projected.map(p=>p[1]);
    const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
    this.scale=Math.max(.1,Math.min((width-38)/(x1-x0),(height-122)/(y1-y0)))*this.zoom;
    this.ox=width/2+(this.panX-(x0+x1)/2)*this.scale;
    this.oy=height/2+4+(this.panY-(y0+y1)/2)*this.scale;
    const c=this.cp;
    this.face([[0,0,0],[w,0,0],[w,0,d],[0,0,d]],'#d7d2c5','#aaa99b');
    for(let x=40;x<w;x+=40)this.line([x,0,0],[x,0,d],'#bfb9aa',.65);
    for(let z=40;z<d;z+=40)this.line([0,0,z],[w,0,z],'#bfb9aa',.65);
    if(c>.025&&this.cs>0){
      this.face([[0,0,0],[w,0,0],[w,213,0],[0,213,0]],'rgba(236,232,219,'+Math.min(1,c*2)+')','#c4c0b2');
      this.face([[0,91,0],[w,91,0],[w,145,0],[0,145,0]],'rgba(222,215,199,'+Math.min(1,c*2)+')');
      this.line([0,144,0],[w,144,0],'#cec7b6',.8);
    }
    const depth=i=>{const s=footprint(i);return this.sn*(i.x+s.w/2)+this.cs*(i.z+s.d/2)};
    const objects=[...room.items].sort((a,b)=>depth(a)-depth(b));
    objects.forEach(i=>{const s=footprint(i);this.face([[i.x,0,i.z],[i.x+s.w+4,0,i.z+3],[i.x+s.w+6,0,i.z+s.d+6],[i.x+4,0,i.z+s.d+4]],'#78736742')});
    this.hits=[];
    objects.forEach(i=>{
      const start=this.animations.get(i.id);let lift=0;
      if(start!==undefined){const t=Math.min(1,(time-start)/430);lift=38*Math.pow(1-t,3);if(t>=1)this.animations.delete(i.id)}
      this.module(i,room,lift,selected===i.id);
    });
    this.onView?.();
    if(this.animations.size||Math.abs(this.goalPitch-this.pitch)>.0005||Math.abs(this.goalYaw-this.yaw)>.0005)this.draw();
  }
  module(item,room,lift,selected){
    const m=itemSpec(item),{w,d,h}=m,s=footprint(item),turn=rotatedModule(item,m);
    const world=(x,y,z)=>{
      return [item.x+turn.ox+x*turn.c-z*turn.s,y+lift+m.base,item.z+turn.oz+x*turn.s+z*turn.c];
    };
    const color=(hex,k)=>{const n=parseInt(hex.slice(1),16);return 'rgb('+[n>>16,(n>>8)&255,n&255].map(v=>Math.min(255,Math.round(v*k))).join(',')+')'};
    const parts=[];let layer=0;
    const polygon=(points,fill,stroke=null,strokeWidth=.55)=>{
      const positions=points.map(p=>world(...p));
      const depth=positions.reduce((v,[x,y,z])=>v+(this.sn*x+this.cs*z)*this.cp+y*this.sp,0)/points.length;
      parts.push({positions,fill,stroke,strokeWidth,depth,layer});
    };
    const box=(x,y,z,a,b,c,tint)=>{
      const p=(i,j,k)=>[x+i*a,y+j*b,z+k*c];
      const faces=[
        [[p(0,0,0),p(0,1,0),p(1,1,0),p(1,0,0)],.77,[0,0,-1]],
        [[p(1,0,0),p(1,1,0),p(1,1,1),p(1,0,1)],.85,[1,0,0]],
        [[p(0,0,1),p(1,0,1),p(1,1,1),p(0,1,1)],1,[0,0,1]],
        [[p(0,0,0),p(0,0,1),p(0,1,1),p(0,1,0)],.79,[-1,0,0]],
        [[p(0,1,0),p(0,1,1),p(1,1,1),p(1,1,0)],1.10,[0,1,0]]
      ];
      for(const [points,shade,normal] of faces){const [nx,ny,nz]=normal;const rx=nx*turn.c-nz*turn.s,rz=nx*turn.s+nz*turn.c;if((this.sn*rx+this.cs*rz)*this.cp+ny*this.sp>.00005)polygon(points,color(tint,shade),'#37312630')}
    };
    const wood=(finishes[item.finish]||finishes[room.finish]).color,stone=counters[room.counter].color;
    box(2,0,3,w-4,8,d-8,'#504b41');
    layer++;box(.5,8,.5,w-1,h-8,d-1,wood);
    const frontVisible=(this.cs*turn.c-this.sn*turn.s)*this.cp>.015;
    if(frontVisible){
      layer++;
      const detail=(x,y,a,b,t)=>polygon([[x,y,d],[x+a,y,d],[x+a,y+b,d],[x,y+b,d]],t);
      if(['walnut','ash'].includes(item.finish||room.finish)){for(let x=3;x<w-1;x+=3.9)detail(x,9,.6,h-11,'#36271818')}
      if(['drawers','island','fridge','dishwasher'].includes(item.type)){for(const y of item.type==='fridge'?[72]:item.type==='dishwasher'?[74]:[33,61,79])detail(1,y,w-2,1.1,'#473f34')}
      if(['cupboard','sink','island','tall'].includes(item.type))detail(w/2,9,1,h-10,'#5a5145');
      if(item.type==='stove'){detail(3,18,w-6,55,'#333431');detail(7,25,w-14,33,'#171c1a');detail(7,64,w-14,2.4,'#a6a69e')}
      else if(item.type==='fridge')detail(w-7,82,1.8,32,'#433e36');
      else detail(w*.27,h-6,w*.46,1.4,'#575045');
    }
    layer++;
    if(m.top)box(-.6,h,-.4,w+1.2,3,d+1.5,stone);
    const surface=h+3.3;
    if(item.type==='sink'){
      layer++;box(w*.17,surface,d*.20,w*.66,1,d*.6,'#7f8581');
      layer++;box(w*.22,surface+1,d*.24,w*.56,.5,d*.49,'#4e5b59');
      layer++;box(w*.49,surface,d*.11,2.5,16,2.5,'#9ca19b');layer++;box(w*.49,surface+14,d*.11,2.5,2.5,12,'#a5aaa2');
    }
    if(item.type==='stove'){
      layer++;box(3,surface,4,w-6,1,d-8,'#292d2c');layer++;
      for(const x of [w*.28,w*.72])for(const z of [d*.3,d*.68]){const ring=Array.from({length:24},(_,j)=>[x+8*Math.cos(j*Math.PI/12),surface+1.2,z+8*Math.sin(j*Math.PI/12)]);polygon(ring,null,'#92958b',.85)}
    }
    if(this.flat&&this.cp<.04){layer++;const labels={fridge:'ХЛ',sink:'М',dishwasher:'ПМ',stove:'ПЛ',drawers:'ЯЩ',tall:'П',cupboard:'Т',island:'О'};const p=this.project(item.x+s.w/2,h+5,item.z+s.d/2);this.planLabel={p,name:labels[item.type]||m.name.slice(0,2).toUpperCase()}}
    parts.sort((a,b)=>a.layer-b.layer||a.depth-b.depth);
    parts.forEach(part=>{const p=part.positions.map(v=>this.project(...v));this.polygon(p,part.fill,part.stroke,part.strokeWidth);this.hits.push({id:item.id,p})});
    if(selected){
      const y=h+(m.top?3.8:.8);const pts=[[0,y,0],[w,y,0],[w,y,d],[0,y,d]].map(p=>this.project(...world(...p)));
      this.polygon(pts,null,'#d0ad00',2);
    }
    if(this.planLabel){const {p,name}=this.planLabel;this.ctx.font='600 12px Segoe UI, sans-serif';this.ctx.textAlign='center';this.ctx.fillStyle='#fffef3';this.ctx.fillRect(p[0]-12,p[1]-9,24,18);this.ctx.fillStyle='#34352b';this.ctx.fillText(name,p[0],p[1]+4);this.planLabel=null}
  }
  point(e){const r=this.canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
  itemAt(e){return this.pick(...this.point(e))}
  floorAt(e,y=0){
    const [x,screenY]=this.point(e);
    return this.floor(x,screenY+this.scale*this.cp*y);
  }
  screenPoint(item){
    const m=itemSpec(item),s=footprint(item);
    return this.project(item.x+s.w/2,m.base+m.h,item.z+s.d/2);
  }
  pick(x,y){
    for(let k=this.hits.length-1;k>=0;k--){const {p,id}=this.hits[k];let inside=false;
      for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[i],b=p[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside}
      if(inside)return id;
    }
  }
  down(e){
    const panning=e.button===1||(e.button===0&&e.shiftKey);
    if(this.pointer||(!panning&&e.button!==0))return;
    if(panning)e.preventDefault();
    const [x,y]=this.point(e),id=this.preview||panning?undefined:this.pick(x,y);const item=this.state().room.items.find(i=>i.id===id);
    this.pointer={key:e.pointerId,x,y,id,origin:item?[item.x,item.z]:null,yaw:this.goalYaw,pitch:this.goalPitch};
    if(panning)this.pointer.pan=[this.panX,this.panY];
    if(item)this.select(id);
    this.canvas.setPointerCapture(e.pointerId);
  }
  drag(e){
    const p=this.pointer;if(!p||p.key!==e.pointerId)return;
    const [x,y]=this.point(e),dx=x-p.x,dy=y-p.y;
    if(p.pan){
      this.panX=p.pan[0]+dx/this.scale;
      this.panY=p.pan[1]+dy/this.scale;
      this.draw();
    }else if(p.origin){if(Math.abs(dx)+Math.abs(dy)<3)return;const a=this.floor(p.x,p.y),b=this.floor(x,y);this.move(p.id,p.origin[0]+b[0]-a[0],p.origin[1]+b[1]-a[1])}
    else if(!this.flat){this.goalYaw=p.yaw+dx*.009;this.goalPitch=Math.min(1.32,Math.max(.23,p.pitch+dy*.006));this.draw()}
  }
  up(){if(this.pointer?.origin)this.commit();this.pointer=null}
}

