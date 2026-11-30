// Kitchen objects use centimetres, with their origin at the back-left corner.
// Bake static parts by material so a fully dressed room stays inexpensive to orbit.
const makeKitchenMesh = (() => {
  let boxTemplate, cylinderTemplate, sphereTemplate, ringTemplate;
  const vector = (x, y, z) => new THREE.Vector3(x, y, z);

  function roundedPanel(width, height, depth, radius, surfaceUV) {
    const geometry = boxTemplate.clone();
    const positions = geometry.attributes.position;
    const normals = geometry.attributes.normal;
    const bevel = Math.min(radius, width / 3, height / 3, depth / 3);
    const inner = [width / 2 - bevel, height / 2 - bevel, depth / 2 - bevel];
    const sizes = [width, height, depth];
    for (let i = 0; i < positions.count; i++) {
      const uvw = [positions.getX(i), positions.getY(i), positions.getZ(i)];
      const xyz = uvw.map((u, axis) => Math.sign(u) * (Math.abs(u) > .49 ? sizes[axis] / 2 : inner[axis]));
      const core = xyz.map((p, axis) => Math.max(-inner[axis], Math.min(inner[axis], p)));
      const n = vector(xyz[0] - core[0], xyz[1] - core[1], xyz[2] - core[2]).normalize();
      positions.setXYZ(i, core[0] + n.x * bevel, core[1] + n.y * bevel, core[2] + n.z * bevel);
      normals.setXYZ(i, n.x, n.y, n.z);
      const face = Math.floor(i / 16);
      if (surfaceUV) {
        geometry.attributes.uv.setXY(i,...surfaceUV(positions.getX(i),positions.getY(i),positions.getZ(i),n,face));
      } else {
        const uv = face < 2 ? [xyz[2] / depth, xyz[1] / height]
          : face < 4 ? [xyz[0] / width, xyz[2] / depth] : [xyz[0] / width, xyz[1] / height];
        geometry.attributes.uv.setXY(i, uv[0] + .5, uv[1] + .5);
      }
    }
    return geometry;
  }

  return function makeKitchenMesh(item, room, mats) {
    boxTemplate ??= new THREE.BoxGeometry(1, 1, 1, 3, 3, 3);
    cylinderTemplate ??= new THREE.CylinderGeometry(1, 1, 1, 20);
    sphereTemplate ??= new THREE.SphereGeometry(1, 14, 10);
    ringTemplate ??= new THREE.TorusGeometry(1, .032, 5, 48);
    const {w, d, h} = itemSpec(item);
    const group = new THREE.Group();
    const batches = new Map();
    let currentBatches = batches;
    let pivotX = 0, pivotZ = 0;
    const identity = new THREE.Quaternion();
    const matrix = new THREE.Matrix4(), normalMatrix = new THREE.Matrix3();
    const point = new THREE.Vector3(), normal = new THREE.Vector3();
    const up = vector(0, 1, 0);
    const offsetU = item.id * .381966 % 1, offsetV = item.id * .618034 % 1;
    // The slab keeps a shared centimetre grid around cutouts and across its edge.
    function slabUV(x,z,edge,nx,nz) {
      return [(x + nx*edge)/215 + offsetU,(z + nz*edge)/215 + offsetV];
    }
    function add(geometry, material, x, y, z, sx = 1, sy = 1, sz = 1, quaternion = identity) {
      if (!currentBatches.has(material)) currentBatches.set(material, {p:[], n:[], uv:[], idx:[]});
      const batch = currentBatches.get(material), base = batch.p.length / 3;
      matrix.compose(vector(x-pivotX,y,z-pivotZ), quaternion, vector(sx,sy,sz));
      normalMatrix.getNormalMatrix(matrix);
      const {position, normal: surface, uv} = geometry.attributes;
      const roundWood = material === mats.oak && (geometry === cylinderTemplate || geometry.type === 'LatheGeometry');
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position,i).applyMatrix4(matrix);
        normal.fromBufferAttribute(surface,i).applyNormalMatrix(normalMatrix);
        batch.p.push(point.x,point.y,point.z); batch.n.push(normal.x,normal.y,normal.z);
        if (roundWood) batch.uv.push((point.x+pivotX)/105+offsetU,(point.z+pivotZ)/180+offsetV);
        else batch.uv.push(uv.getX(i),uv.getY(i));
      }
      if (geometry.index) {
        for (const index of geometry.index.array) batch.idx.push(base + index);
      } else {
        for (let i = 0; i < position.count; i++) batch.idx.push(base + i);
      }
    }
    function box(x,y,z,width,height,depth,material,bevel=.32) {
      const cx = x+width/2, cy = y+height/2, cz = z+depth/2;
      let surfaceUV;
      if (material === mats.counter) {
        surfaceUV = (px,py,pz,n) => slabUV(cx+px,cz+pz,height/2-py,n.x,n.z);
      } else if (material === mats.front || material === mats.oak) {
        surfaceUV = (px,py,pz,_normal,face) => [
          (face < 2 ? cz+pz : cx+px)/105 + offsetU,
          (face >= 2 && face < 4 ? cz+pz : cy+py)/180 + offsetV
        ];
      }
      const g = roundedPanel(width,height,depth,bevel,surfaceUV);
      add(g,material,cx,cy,cz);
      g.dispose();
    }
    function egg(x,y,z,sx,sy,sz,material,q) {
      add(sphereTemplate,material,x,y,z,sx,sy,sz,q);
    }
    function cylinder(x,y,z,radius,height,material) {
      add(cylinderTemplate,material,x,y+height/2,z,radius,height,radius);
    }
    function rod(a,b,radius,material) {
      const direction = b.clone().sub(a);
      const middle = a.clone().lerp(b,.5);
      const height = direction.length();
      const q = new THREE.Quaternion().setFromUnitVectors(up,direction.normalize());
      add(cylinderTemplate,material,middle.x,middle.y,middle.z,radius,height,radius,q);
    }
    function lathe(x,y,z,profile,material) {
      const g = new THREE.LatheGeometry(profile.map(([r,v])=>new THREE.Vector2(r,v)),28);
      add(g,material,x,y,z); g.dispose();
    }
    function pull(x,y,length,z=d-1,vertical=false) {
      const finish = customizableFronts.includes(item.type) ? item.handle : 'bar';
      if(finish==='none')return;
      if(finish==='knob'){
        egg(x,y,z+1.4,1.25,1.25,.9,mats.metal,identity);return;
      }
      const material=finish==='brass'?mats.brass:mats.metal;
      const offset=vertical?vector(0,length/2,0):vector(length/2,0,0);
      const origin=vector(x,y,z+1.15), a=origin.clone().sub(offset), b=origin.clone().add(offset);
      rod(a,b,.66,material);
      for (const sign of [-.84,.84]) {
        const end=origin.clone().addScaledVector(offset,sign);
        rod(end.clone().add(vector(0,0,-1.65)),end,.53,material);
      }
    }
    function door(x,y,width,height) {
      box(x+.22,y+.26,d-3.2,width-.44,height-.52,2.4,mats.front,.38);
      if(item.front==='frame'){
        const edge=Math.min(3,width*.14,height*.17);
        for(const left of [x+.4,x+width-edge-.4])box(left,y+.45,d-.88,edge,height-.9,.65,mats.front);
        for(const bottom of [y+.45,y+height-edge-.45])box(x+edge,bottom,d-.88,width-edge*2,edge,.65,mats.front);
      }
      if(item.front==='ribbed'){
        for(let left=x+2;left<x+width-2;left+=2.7)box(left,y+.5,d-.88,1,height-1,.65,mats.front,.22);
      }
    }
    const fronts = [];
    function movingFront(hinge, swing, slide, build) {
      const front = new THREE.Group();
      front.position.set(hinge,0,d-2);
      front.userData.front = {swing,slide,closedZ:d-2,amount:0,open:false};
      const parts = new Map();
      currentBatches = parts;
      pivotX = hinge;
      pivotZ = d-2;
      build();
      fronts.push([front,parts]);
      currentBatches = batches;
      pivotX = pivotZ = 0;
    }
    function doubleDoors(y,height) {
      movingFront(.6,-Math.PI*.47,0,()=>{
        door(0,y,w/2,height);
        pull(w/2-3.1,y+height*.83,Math.min(11,height*.22),d-1,true);
      });
      movingFront(w-.6,Math.PI*.47,0,()=>{
        door(w/2,y,w/2,height);
        pull(w/2+3.1,y+height*.83,Math.min(11,height*.22),d-1,true);
      });
    }
    function cabinetInterior(y,top,shelves=1,cap=true) {
      const depth=d-4.2;
      box(.3,y,.3,1.65,top-y,depth,mats.body);
      box(w-1.95,y,.3,1.65,top-y,depth,mats.body);
      box(1.95,y,.3,w-3.9,top-y,1.65,mats.body);
      for(let i=0;i<shelves+(cap?2:1);i++){
        const height=y+(top-y-1.6)*i/(shelves+1);
        box(1.95,height,1.95,w-3.9,1.6,depth-1.85,mats.body);
      }
    }
    function drawer(y,height) {
      movingFront(0,0,d*.57,()=>{
        door(0,y,w,height);
        pull(w/2,y+height-3.3,w*.42);
        const rear=d*.22, depth=d-3.2-rear, side=Math.min(8,height*.55);
        box(2.15,y+1,rear,w-4.3,1.4,depth,mats.body);
        box(2.15,y+2,rear,1.4,side,depth,mats.body);
        box(w-3.55,y+2,rear,1.4,side,depth,mats.body);
        box(3.55,y+2,rear,w-7.1,side,1.4,mats.body);
      });
    }
    function carcass(top) {
      box(1.8,.5,2.3,w-3.6,8.2,d-7.3,mats.dark);
      box(.3,8.2,.3,w-.6,top-8.2,d-3.9,mats.body);
    }
    function oven(y,height) {
      const glassHeight=height*.72;
      box(1,y,d-3.2,w-2,height,2.4,mats.black);
      box(3.3,y+4,d-1,w-6.6,glassHeight-5,.55,mats.glass);
      box(2.4,y+glassHeight,d-1.15,w-4.8,height-glassHeight-1,.8,mats.metal);
      for (const x of [w*.20,w*.80]) rod(vector(x,y+height*.865,d-.7),vector(x,y+height*.865,d+.3),1.9,mats.dark);
      box(w*.41,y+height*.81,d-.28,w*.18,height*.10,.36,mats.black,.12);
      pull(w/2,y+glassHeight-2,w*.77,d-.9);
    }
    function lightRing(x,y,z,radius) {
      const q=new THREE.Quaternion().setFromAxisAngle(vector(1,0,0),Math.PI/2);
      add(ringTemplate,mats.metal,x,y,z,radius,radius,radius,q);
    }
    function sinkTop(y) {
      const bowlW=Math.min(w*.79,item.variant==='double'?90:53), bowlD=Math.min(d*.60,37);
      const x=(w-bowlW)/2,z=(d-bowlD)/2+2;
      const basin=item.variant==='black'?mats.dark:mats.metal;
      const slab = new THREE.Shape();
      slab.moveTo(0,0);slab.lineTo(w,0);slab.lineTo(w,d);slab.lineTo(0,d);slab.closePath();
      const hole = new THREE.Path(), front = d-z-bowlD, back = d-z;
      hole.moveTo(x,front);hole.lineTo(x,back);hole.lineTo(x+bowlW,back);hole.lineTo(x+bowlW,front);hole.closePath();
      slab.holes.push(hole);
      slabTop(slab,y);
      box(x+.7,y-10,z+.7,bowlW-1.4,1.3,bowlD-1.4,basin);
      box(x,y-9,z,1.6,12.4,bowlD,basin);
      box(x+bowlW-1.6,y-9,z,1.6,12.4,bowlD,basin);
      box(x+1.6,y-9,z,bowlW-3.2,12.4,1.6,basin);
      box(x+1.6,y-9,z+bowlD-1.6,bowlW-3.2,12.4,1.6,basin);
      const drains=item.variant==='double'?[.25,.75]:[.5];
      if(drains.length===2)box(x+bowlW/2-1,y-9,z+1.6,2,11.6,bowlD-3.2,basin);
      for(const position of drains)cylinder(x+bowlW*position,y-8.7,d*.56,2.1,.25,mats.dark);
      const tapX=w/2,tapZ=Math.max(3,z-4.5), surface=y+3;
      cylinder(tapX,surface,tapZ,2.5,1.1,mats.metal);
      const curve=new THREE.CatmullRomCurve3([[0,0],[0,15],[.9,22],[4,25],[10,25],[13,21],[13,17]].map(([dz,dy])=>vector(tapX,surface+dy,tapZ+dz)));
      const g=new THREE.TubeGeometry(curve,18,1.15,9,false);add(g,mats.metal,0,0,0);g.dispose();
      rod(vector(tapX+1,surface+6,tapZ),vector(tapX+5,surface+9,tapZ),.85,mats.metal);
    }
    function roundedIslandTop(y) {
      const shape=new THREE.Shape(),r=Math.min(14,d/4,w/4);
      shape.moveTo(r,0);shape.lineTo(w-r,0);shape.quadraticCurveTo(w,0,w,r);
      shape.lineTo(w,d-r);shape.quadraticCurveTo(w,d,w-r,d);
      shape.lineTo(r,d);shape.quadraticCurveTo(0,d,0,d-r);
      shape.lineTo(0,r);shape.quadraticCurveTo(0,0,r,0);
      slabTop(shape,y);
    }
    function slabTop(shape,y) {
      const geometry=new THREE.ExtrudeGeometry(shape,{depth:3,bevelEnabled:false,curveSegments:6});
      geometry.rotateX(-Math.PI/2);
      const {position,normal,uv}=geometry.attributes;
      for(let i=0;i<uv.count;i++){
        const edge=3-position.getY(i);
        uv.setXY(i,...slabUV(position.getX(i),position.getZ(i)+d,edge,normal.getX(i),normal.getZ(i)));
      }
      add(geometry,mats.counter,0,y,d);
      geometry.dispose();
    }
    function bowl(x,y,z,r) {
      lathe(x,y,z,[[0,0],[r*.46,0],[r*.7,r*.12],[r,r*.47],[r*.95,r*.52],[r*.62,r*.20],[0,r*.13]],mats.ceramic);
    }
    function pot(x,y,z,r,height) {
      lathe(x,y,z,[[0,0],[r*.70,0],[r*.78,.7],[r,height*.84],[r,height],[r*.9,height],[r*.84,height*.88]],mats.ceramic);
      cylinder(x,y+height*.86,z,r*.88,.8,mats.dark);
    }
    function plant(x,y,z,r,height) {
      const potHeight=height*.32, start=y+potHeight*.9;
      pot(x,y,z,r*.60,potHeight);
      for(let i=0;i<9;i++) {
        const angle=i*2.399, reach=r*(.38+(i%3)*.18);
        const stem=vector(x+Math.cos(angle)*reach,start+height*(.25+(i%4)*.082),z+Math.sin(angle)*reach);
        rod(vector(x,start,z),stem,.24,mats.leaf);
        const tip=vector(Math.cos(angle)*.79,.54+(i%3)*.18,Math.sin(angle)*.79).normalize();
        const q=new THREE.Quaternion().setFromUnitVectors(up,tip);
        const center=stem.clone().addScaledVector(tip,r*.39);
        egg(center.x,center.y,center.z,r*.17,r*.52,r*.11,mats.leaf,q);
      }
    }
    function shelfContents(y,depth) {
      for(let i=0;i<4;i++) {
        const radius=Math.min(w*.15,10);
        lathe(w*.23,y+i*.93,depth*.54,[[0,0],[radius*.62,0],[radius,.95],[radius,1.25],[radius*.5,.8],[0,.8]],mats.light);
      }
      bowl(w*.52,y,depth*.54,Math.min(w*.105,7.5));
      lathe(w*.79,y,depth*.49,[[0,0],[3,0],[4.2,2],[5,7],[4.5,10],[2.6,12],[2.6,15],[2.1,15],[2.1,14]],mats.ceramic);
    }

    const floorTypes=['fridge','sink','dishwasher','stove','drawers','cupboard','tall','island','ovenTower','wineCooler'];
    const top=Boolean(itemSpec(item).top), bodyTop=top?h-3:h;
    if(floorTypes.includes(item.type)) {
      if(['cupboard','sink','drawers','tall','island','ovenTower','fridge'].includes(item.type)) {
        box(1.8,.5,2.3,w-3.6,8.2,d-7.3,mats.dark);
        const shelves=['tall','fridge'].includes(item.type)?4:['sink','drawers','ovenTower'].includes(item.type)?0:1;
        cabinetInterior(8.25,bodyTop,shelves,item.type!=='sink');
      } else {
        carcass(bodyTop);
      }
      if(top && item.type!=='sink'){
        if(item.type==='island'&&item.variant==='rounded')roundedIslandTop(bodyTop);
        else box(0,bodyTop,0,w,3,d,mats.counter,.6);
      }
    }
    switch(item.type) {
      case 'drawers': {
        const heights=[.40,.35,.25]; let y=8.4;
        for(const fraction of heights) {
          const height=(bodyTop-8.4)*fraction;
          drawer(y,height);y+=height;
        } break;
      }
      case 'cupboard':
      case 'sink':
        doubleDoors(8.4,bodyTop-8.4);
        if(item.type==='sink')sinkTop(bodyTop);
        break;
      case 'dishwasher':
        door(0,9,w,bodyTop-17);
        box(.6,bodyTop-8,d-3.1,w-1.2,7.65,2.4,mats.metal);
        box(w*.64,bodyTop-5.7,d-.60,w*.19,2.7,.25,mats.black);
        pull(w*.35,bodyTop-4.3,w*.35); break;
      case 'stove': {
        door(0,8.3,w,11); oven(20,bodyTop-20.4);
        box(2,h,.9,w-4,1,d-4,mats.black,.45);
        for(const [x,z,radius] of [[.27,.27,8],[.73,.32,9],[.28,.69,10],[.73,.72,7]])lightRing(w*x,h+1.18,d*z,Math.min(radius,w*.15));
        break;
      }
      case 'fridge': {
        const split=h*.36;
        movingFront(.6,-Math.PI*.47,0,()=>{
          door(0,8.3,w,split-8.3);pull(w-5.1,split-13,15,d-1,true);
        });
        movingFront(.6,-Math.PI*.47,0,()=>{
          door(0,split,w,h-split);pull(w-5.1,split+23,30,d-1,true);
        });
        box(2,split-1,2,w-4,2,d-6,mats.light);
        break;
      }
      case 'tall':
        movingFront(.6,-Math.PI*.47,0,()=>{door(0,8.3,w,h-8.3);pull(w-4.8,h*.53,27,d-1,true)});break;
      case 'ovenTower':
        drawer(8.3,h*.36-8.3);
        oven(h*.36,59);
        box(1.95,h*.36+59,1.95,w-3.9,1.6,d-6.05,mats.body);
        movingFront(.6,-Math.PI*.47,0,()=>{door(0,h*.36+60,w,h-h*.36-60);pull(w/2,h*.36+65,w*.44)});break;
      case 'wineCooler': {
        box(1,8.7,d-3,w-2,bodyTop-9.2,2.3,mats.black);
        box(4.2,16.5,d-1.2,w-8.4,bodyTop-21,.6,mats.glass);
        for(let j=0;j<4;j++) {
          const y=22+j*(bodyTop-33)/4;
          box(5,y,d-.55,w-10,1.2,.7,mats.oak);
          for(let k=0;k<3;k++)rod(vector(w*(.25+k*.25),y+2.4,d-.3),vector(w*(.25+k*.25),y+2.4,d+.25),1.65,mats.dark);
        }
        pull(w-3,bodyTop*.65,14,d-.2,true);break;
      }
      case 'island':
        doubleDoors(8.4,bodyTop-8.4);
        for(let j=0;j<14;j++){const x=(j+.5)*w/14;box(x-.5,9,.02,1,bodyTop-10,.65,mats.front,.17)}
        bowl(w*.63,h,d*.53,Math.min(w*.09,11));
        for(let j=0;j<3;j++)egg(w*.63+Math.cos(j*2.2)*3.2,h+3.3,d*.53+Math.sin(j*2.2)*3.2,3.5,3.1,3.6,mats.leaf);
        break;
      case 'wallCabinet':
        cabinetInterior(0,h);doubleDoors(0,h);break;
      case 'openShelf': {
        const count=h>32?2:1;
        for(let j=0;j<count;j++) {
          const y=j*(h-18);
          box(0,y,0,w,2.7,d,mats.front,.5);
          for(const x of [w*.17,w*.83]){box(x-1,y+.4,.4,2,9,1.6,mats.brass);box(x-1,y-.15,1,2,1.3,d*.7,mats.brass)}
          shelfContents(y+2.7,d);
        }break;
      }
      case 'hood':
        if(item.variant==='cylinder'){
          const radius=Math.min(w,d)*.44;
          cylinder(w/2,4,d/2,radius,h-4,mats.metal);
          cylinder(w/2,2,d/2,radius*.9,2,mats.dark);break;
        }
        if(item.variant==='builtIn'){
          box(0,8,0,w,h-8,d,mats.front);
          box(0,3,0,w,5,d,mats.metal);
          box(w*.15,2,d*.19,w*.7,1,d*.62,mats.dark);break;
        }
        box(w*.34,12,d*.04,w*.32,h-12,d*.47,mats.metal);
        box(0,3,0,w,9,d,mats.metal,.65);
        box(1.3,2,1.3,w-2.6,1.4,d-2.6,mats.dark);
        for(let j=1;j<8;j++)box(w*.14,1.7,d*j/9,w*.72,.7,.8,mats.metal,.15);
        for(const x of [w*.11,w*.89])cylinder(x,1.5,d*.82,1.9,.7,mats.light);
        break;
      case 'breakfastTable': {
        const surface=2.9;
        if(item.variant==='oval')add(cylinderTemplate,mats.oak,w/2,h-surface/2,d/2,w/2,surface,d/2);
        else box(0,h-surface,0,w,surface,d,mats.oak,1.2);
        for(const x of [w*.135,w*.865])for(const z of [d*.17,d*.83])
          rod(vector(x*.90+w*.05,1,z*.9+d*.05),vector(x,h-surface,z),2.25,mats.dark);
        bowl(w*.54,h,d*.49,Math.min(d*.15,10));
        break;
      }
      case 'stool': {
        const radius=Math.min(w,d)*.44, x=w/2,z=d/2;
        lathe(x,h-4.3,z,[[0,0],[radius*.91,0],[radius,1],[radius,3],[radius*.94,4.3],[0,4.3]],mats.oak);
        const feet=[];
        for(let j=0;j<4;j++){
          const a=(j+.5)*Math.PI/2, dx=Math.cos(a),dz=Math.sin(a);
          const foot=vector(x+dx*radius,1,z+dz*radius), sit=vector(x+dx*radius*.62,h-4,z+dz*radius*.62);
          rod(foot,sit,1.45,mats.dark);feet.push(foot.clone().lerp(sit,.31));
        }
        feet.forEach((p,j)=>rod(p,feet[(j+1)%4],.73,mats.brass));
        break;
      }
      case 'plant':plant(w/2,0,d/2,Math.min(w,d)*.35,h);break;
    }
    function bake(parent,parts) {
      for(const [material,batch] of parts) {
        const g=new THREE.BufferGeometry();
        g.setAttribute('position',new THREE.Float32BufferAttribute(batch.p,3));
        g.setAttribute('normal',new THREE.Float32BufferAttribute(batch.n,3));
        g.setAttribute('uv',new THREE.Float32BufferAttribute(batch.uv,2));g.setIndex(batch.idx);
        g.computeBoundingSphere();g.userData.unique=true;
        const mesh=new THREE.Mesh(g,material);
        mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);
      }
    }
    bake(group,batches);
    for(const [front,parts] of fronts){bake(front,parts);group.add(front)}
    group.userData.fronts=fronts.map(([front])=>front);
    return group;
  };
})();
