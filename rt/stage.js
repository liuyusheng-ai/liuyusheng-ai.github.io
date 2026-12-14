import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import * as optics from './optics.js'
const $=s=>document.querySelector(s),canvas=$('canvas'),renderer=new T.WebGLRenderer({canvas,alpha:true,powerPreference:'high-performance'})
const scene=new T.Scene(),actors=new T.Group(),cam=new T.PerspectiveCamera(32,1,.08,140)
const gl=renderer.getContext(),dbg=gl.getExtension('WEBGL_debug_renderer_info'),gpu=dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):''
const mobile=matchMedia('(pointer:coarse)').matches||innerWidth<700,small=mobile||/swiftshader/i.test(gpu)
const params=new URLSearchParams(location.search)
const [file,...maps]=await Promise.all([new GLTFLoader().loadAsync(new URL('./atelier.glb',import.meta.url).href),...['flutes','pearl','contact'].map(n=>new T.TextureLoader().loadAsync(new URL('./'+n+'.png',import.meta.url).href))])
for(const m of maps)m.wrapS=m.wrapT=T.RepeatWrapping
const get=n=>file.scene.getObjectByName(n),watch=get('movement'),lake=get('Lake'),drop=get('RainPearl'),splash=get('Splash'),bead=get('Bead')
const names=['Housing','Barrel','Centre','Third','Fourth','Escape','Fork','Balance','Hair','Bridges','Crystal','Hour','Minute','Pear']
const parts=Object.fromEntries(names.map(n=>[n,get(n)]))
const mechanism=new T.Scene()
scene.add(actors,lake);actors.add(mechanism,drop,splash);mechanism.add(watch)
const sun=new T.OrthographicCamera(-4,4,4,-4,.2,24)
const depth=new T.WebGLRenderTarget(1536,1536,{depthTexture:new T.DepthTexture(1536,1536)})
const depthOnly=new T.MeshDepthMaterial()
const shadeMatrix=new T.Matrix4()
const mirror=new T.WebGLRenderTarget(768,432),field=document.createElement('canvas')
field.width=field.height=small?384:768
const ctx=field.getContext('2d'),waves=new T.CanvasTexture(field)
waves.generateMipmaps=false;waves.minFilter=T.LinearFilter
const U={}
for(const [k,v] of Object.entries({lightSpace:shadeMatrix,occluders:depth.depthTexture,shadowOn:0,time:0,jet:0,power:0,front:0,scan:10,breath:0,inverseRoot:new T.Matrix4(),grooves:maps[0],perlage:maps[1],contact:maps[2],mirror:mirror.texture,waves,resolution:new T.Vector2(),reflection:1,shadow:0}))U[k]={value:v}
function shader(frag,extra={},opt={}){
 return new T.ShaderMaterial({vertexShader:optics.vertex,fragmentShader:frag,uniforms:{...U,...extra},...opt})
}
const palette={
 polish:[1,.99,.98,.039],satin:[.877,.925,.99,.179],ice:[.67,.83,1,.23,5],blued:[.081,.33,.74,.105],ink:[.038,.129,.261,.18,5],dark:[.023,.045,.083,0,4],lume:[.85,.975,1,0,4],bridge:[.92,.95,1,.2,1],plate:[.58,.75,.96,.26,2],ruby:[1,1,1,.04,3],drop:[1,1,1,.02,6]
}
const materials={}
function finish(name){
 if(name==='sapphire')return materials[name]??=shader(optics.glass,{}, {transparent:true,depthWrite:false})
 const [r,g,b,f,k=0]=palette[name==='hair'?'blued':name]
 return materials[name]??=shader(optics.metal,{tint:{value:new T.Vector3(r,g,b)},finish:{value:f},kind:{value:k}},{defines:name==='hair'?{HAIR:1}:{}})
}
// Batch static submeshes in the coordinate frame of each mechanical pivot.
watch.updateMatrixWorld(true)
for(const part of [...Object.values(parts),...watch.children.filter(o=>o.name.startsWith('piece'))]){
 const grouped={},inverse=part.matrixWorld.clone().invert()
 part.traverse(o=>{
  if(!o.isMesh)return
  const key=part===parts.Hair?'hair':o.material.name
  if(part.isMesh){o.material=finish(key);return}
  const geo=o.geometry.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(inverse,o.matrixWorld))
  for(const a of Object.keys(geo.attributes))if(!['normal','position'].includes(a))geo.deleteAttribute(a)
  ;(grouped[key]??=[]).push(geo)
 })
 part.clear()
 for(const [k,list] of Object.entries(grouped))part.add(new T.Mesh(mergeGeometries(list),finish(k)))
}
watch.traverse(o=>{if(o.isMesh&&!o.material.isShaderMaterial)o.material=finish(o.material.name)})
drop.material=shader(optics.drop)
splash.material=shader(optics.drop,{}, {side:T.DoubleSide})
lake.material=shader(optics.water,{}, {defines:{LAKE:1}})
const num=small?340:1640
const streaks=new T.InstancedMesh(bead.geometry,new T.MeshBasicMaterial({color:0xf7fcff,transparent:true,opacity:.51,depthWrite:false}),num)
const spray=new T.InstancedMesh(bead.geometry,drop.material,400)
streaks.frustumCulled=spray.frustumCulled=false;scene.add(streaks,spray)
const obj=new T.Object3D(),V=T.Vector3,pi=Math.PI,lerp=T.MathUtils.lerp,smooth=(a,b,x)=>T.MathUtils.smoothstep(x,a,b)
let seed=73
const rand=()=>((seed=seed*16807%2147483647)/2147483647)
const rain=Array.from({length:num},()=>[rand()*20-10,rand()*18-13,rand(),1.13+rand()*1.2,.004+rand()*.011])
const pointer=[],cursor=new T.Vector2(),ray=new T.Raycaster(),plane=new T.Plane(new V(0,1,0),0)
let lastMove=0,clock=0
addEventListener('pointermove',e=>{
 cursor.set(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight)
 if(clock-lastMove<.084)return
 ray.setFromCamera(cursor,cam)
 const p=ray.ray.intersectPlane(plane,new V())
 if(p){pointer.push([p.x,p.z,clock]);lastMove=clock}
})
const stamp=document.createElement('canvas');stamp.width=stamp.height=128
const sc=stamp.getContext('2d'),pixels=sc.createImageData(128,128)
for(let j=0;j<16384;j++){
 let x=(j%128-63.5)/64,y=(63.5-Math.floor(j/128))/64,d=Math.hypot(x,y)
 let a=Math.cos(36*d)*Math.exp(-((d-.7)**2)*29)/d
 pixels.data.set([128+126*a*x,128+126*a*y,128,255*Math.min(1,Math.abs(a))],4*j)
}
sc.putImageData(pixels,0,0)
function ripple(x,z,t,size){
 const k=field.width/18,r=(.09+t*size)*k
 ctx.globalAlpha=(1-t)**1.5;ctx.drawImage(stamp,(9+x)*k-r,(9+z)*k-r,2*r,2*r)
}
function instance(mesh,j,x,y,z,r,h,tilt=0){
 obj.position.set(x,y,z);obj.scale.set(r,h,r);obj.rotation.z=tilt;obj.updateMatrix();mesh.setMatrixAt(j,obj.matrix)
}
function weather(t,impact){
 ctx.globalAlpha=1;ctx.fillStyle='#808080';ctx.fillRect(0,0,field.width,field.width)
 let n=0
 for(let j=0;j<num;j++){
  const [x,z,phase,d,r]=rain[j],a=(clock/d+phase)%1,y=10*(1-a)
  instance(streaks,j,x-y*.059,y,z,r*.51,r*12,.059)
  if(j>num*.27||Math.abs(x)>8||Math.abs(z)>8)continue
  const f=a*d
  if(f<1)ripple(x,z,f,.94)
  if(f<.25&&n<300)for(let k=0;k<3;k++){
   const u=2.1*k+j
   instance(spray,n++,x+f*Math.cos(u),f*(.25-f)*6,z+f*Math.sin(u),r*1.21,r*1.63)
  }
 }
 while(pointer.length&&clock-pointer[0][2]>1)pointer.shift()
 for(const [x,z,start] of pointer)ripple(x,z,clock-start,1.8)
 if(impact>0)for(let j=0;j<76;j++){
  const a=j*2.4,r=.51+impact*(.74+.54*Math.sin(j*75)),s=.018+.031*(.5+.5*Math.cos(j*31))
  instance(spray,n++,Math.cos(a)*r,impact*(1-impact)*(2.8+2*Math.cos(15*j)),Math.sin(a)*r,s,s*1.39)
 }
 spray.count=n;spray.instanceMatrix.needsUpdate=streaks.instanceMatrix.needsUpdate=waves.needsUpdate=true
}
const sections=[...document.querySelectorAll('section')],titles=['雨落','涟漪','机芯','发条盒','轮系','擒纵','蓝图','归水','凝结']
let quality=small?.75:1,t=0,paused=false,frameCount=0,last=0,acc=0,frames=0,fps=0,low=0,chapter=-1
function fit(){
 const w=innerWidth,h=innerHeight,d=Math.min(devicePixelRatio,small?1.6:2)*quality
 renderer.setSize(Math.round(w*d),Math.round(h*d),false)
 cam.aspect=w/h;mirror.setSize(768,Math.round(768/cam.aspect))
 U.resolution.value.set(canvas.width,canvas.height)
}
fit();addEventListener('resize',fit)
const pose=[
 // distance, pitch, tilt, roll, yaw, target x,y, lens shift
 [7.15,5,0,0,0,0,0,.19],[9.4,22,0,0,0,0,0,.14],
 [16.6,12,-.93,-.29,.34,0,0,.185],
 [6.52,26,-.72,-.44,.22,-1.31,.63,.197],
 [7.16,34,-.56,.33,-.22,1,-.03,-.216],
 [5.61,24,-.81,-.28,.22,.01,-1.32,.192],
 [16.3,20,-.59,.38,-.32,0,0,-.187],
 [10,14,0,0,0,0,0,.1],[7.15,5,0,0,0,0,0,.19]]
let dx=0,dy=0
function draw(){
 const i=Math.min(7,Math.floor(t)),f=smooth(0,1,t-i),portrait=cam.aspect<=1
 const [dist,pitch,tilt,roll,yaw,x,y,shift]=pose[i].map((a,j)=>lerp(a,pose[i+1][j],f))
 const up=smooth(1.12,1.99,t)*(1-smooth(6.25,7,t)),close=smooth(2.04,2.93,t)*(1-smooth(5.06,5.96,t)),bp=smooth(5,6,t)*(1-smooth(6,6.48,t))
 const lift=lerp(-4.6,3.86,up)
 watch.visible=lift>-3.95
 if(!paused){dx+=(cursor.x-dx)*.045;dy+=(cursor.y-dy)*.045}
 watch.position.y=lift+.058*Math.sin(clock*1.1)
 watch.rotation.set(-tilt+dy*.043,yaw+dx*.077,0,'YXZ');watch.rotateY(roll)
 parts.Bridges.position.y=close*2.5+bp*1.13;parts.Bridges.position.x=-close*10
 parts.Bridges.visible=close<.99
 for(const k of ['Crystal','Minute','Hour','Pear']){
  const p=parts[k];p.userData.base??=p.position.y
  // The crystal's polished bevel would draw a floating arc above the blueprint.
  // Leave it off after the macro views until the hands are back under the glass.
  if(k==='Crystal' && bp>0){p.visible=false;continue}
  p.position.y=p.userData.base+close*3+bp*1.72
  p.position.x=close*11;p.visible=close<.99
 }
 const u=clock*6,k=Math.floor(u),g=smooth(0,.34,u-k),angle=-(k+g)*pi/15
 ;['Barrel','Centre','Third','Fourth','Escape'].forEach((name,j)=>{
  const p=parts[name]
  p.rotation.y=angle/[69.308035714,-16.171875,5.625,-2.25,1][j]
  p.position.y=bp*.54+close*.36
 })
 parts.Fork.position.y=parts.Balance.position.y=bp*.54+close*.36;parts.Hair.position.y=.45+parts.Balance.position.y
 parts.Fork.rotation.y=(k%2?1:-1)*(.088-.176*g)
 U.breath.value=parts.Balance.rotation.y=1.25*Math.sin(pi*u)
 parts.Minute.rotation.y=-.96-clock*pi/1800;parts.Hour.rotation.y=1.03-clock*pi/21600
 watch.updateMatrixWorld(true);U.inverseRoot.value.copy(watch.matrixWorld).invert()
 U.scan.value=6-12*smooth(.48,.98,bp)
 const falling=Math.min(1,t/.39)**2,returning=smooth(7.29,7.94,t)
 const size=(1-smooth(.28,.44,t))+smooth(7.28,7.71,t)
 drop.visible=size>.001
 drop.position.y=1.56*(1-falling+returning)+.043*Math.cos(clock*1.8)
 drop.scale.set(.916*size,size*(1.01+.16*falling*(1-returning)),.916*size)
 const impact=t<.91?smooth(.29,.91,t):0
 splash.visible=t>.29&&t<.91
 splash.scale.set(.57+impact,.002+Math.sin(impact*pi)*1.31,.57+impact)
 U.jet.value=1.04*smooth(.46,.69,t)*(1-smooth(.69,.99,t))+.77*smooth(7.1,7.4,t)*(1-smooth(7.4,7.72,t))
 U.power.value=smooth(.25,.44,t)*(1-smooth(1.94,2.47,t))+smooth(6.25,6.6,t)*(1-smooth(7,7.67,t))
 U.front.value=t<4?.52+3.52*(t-.3):1.87+3.21*(t-6.5)
 U.time.value=clock;U.shadow.value=up
 const target=new V(x,.53+close*.17+bp*.82,-y).applyMatrix4(watch.matrixWorld)
 target.lerp(new V(0,.17+1.16*(1-smooth(0,.97,t)+smooth(7.22,8,t)),0),1-up)
 target.y=Math.max(.09,target.y)
 const a=pitch*pi/180,D=dist*(portrait?Math.max(1.6,1.16/cam.aspect):Math.max(1,1.55/cam.aspect))
 cam.position.copy(target).add(new V(0,D*Math.sin(a),D*Math.cos(a)))
 cam.lookAt(target);cam.updateProjectionMatrix()
 cam.projectionMatrix.elements[8]=portrait?0:-shift*2
 cam.projectionMatrix.elements[9]=portrait?-.34:0
 cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
 weather(t,impact)
 U.shadowOn.value=0
 if(watch.visible&&!small&&quality>.85){
  sun.position.set(-3,10,4).applyMatrix4(watch.matrixWorld)
  sun.up.set(0,0,-1).applyQuaternion(watch.quaternion)
  sun.lookAt(watch.position);sun.updateMatrixWorld()
  shadeMatrix.multiplyMatrices(sun.projectionMatrix,sun.matrixWorldInverse)
  const glass=materials.sapphire,hidden=[]
  watch.traverseVisible(o=>{if(o.isMesh&&o.material===glass){hidden.push(o);o.visible=false}})
  mechanism.overrideMaterial=depthOnly
  renderer.setRenderTarget(depth);renderer.render(mechanism,sun)
  mechanism.overrideMaterial=null
  hidden.forEach(o=>o.visible=true)
  renderer.setRenderTarget(null)
  U.shadowOn.value=1
 }
 const reflect=!small&&quality>.7&&close<.75&&(drop.visible||watch.visible||splash.visible)
 U.reflection.value=reflect?1:0
 if(reflect){
  actors.scale.y=-1;renderer.setRenderTarget(mirror);renderer.render(actors,cam)
  actors.scale.y=1;renderer.setRenderTarget(null)
 }
 renderer.render(scene,cam)
 // The two water-only captions cross blue wave troughs, especially in portrait.
 const waterCaption=1-smooth(.14,.46,Math.min(Math.abs(t-1),Math.abs(t-7)))
 document.body.style.setProperty('--shade',Math.max(close,.68*waterCaption))
 document.body.classList.toggle('east',t>3.5&&t<4.5)
 const idx=Math.round(t)
 if(idx!==chapter){
  chapter=idx;$('#count').textContent='0'+(idx+1)+'　/　09';$('#chapter').textContent=titles[idx]
  $('#prev').disabled=idx===0;$('#next').disabled=idx===8
 }
 document.body.style.setProperty('--progress',t/8)
 sections.forEach((s,j)=>{
  const a=1-smooth(.14,.397,Math.abs(j-t))
  s.style.opacity=a;s.style.pointerEvents=a>.5?'auto':'none';s.inert=a<.5
 })
 frameCount++
}
function jump(n){scrollTo(0,Math.max(0,Math.min(8,n))*(document.documentElement.scrollHeight-innerHeight)/8)}
$('#prev').onclick=()=>jump(chapter-1);$('#next').onclick=()=>jump(chapter+1)
$('#pause').onclick=()=>{paused=!paused;$('#pause').textContent=paused?'继续动态':'暂停动态'}
function loop(now){
 const dt=Math.max(0,now-last);last=now
 if(!paused)clock+=Math.min(dt,55)*.001
 const goal=8*scrollY/(document.documentElement.scrollHeight-innerHeight)
 t=T.MathUtils.clamp(lerp(t,goal,paused?1:1-Math.exp(-dt*.012)),0,8)
 if(Math.abs(goal-t)<.0002)t=T.MathUtils.clamp(goal,0,8)
 draw()
 if(frameCount>30){
  acc+=Math.min(65,dt);frames++
  if(acc>=1200){
   fps=frames*1000/acc;acc=frames=0
   low=fps<50?low+1:0
   if(low>=3&&quality>.57&&!params.has('native')){quality*=.82;fit();low=0}
  }
 }
}
document.addEventListener('visibilitychange',()=>{last=performance.now();renderer.setAnimationLoop(document.hidden?null:loop)})
window.__rt={jump,stats:()=>({t,w:canvas.width,h:canvas.height,quality,gpu,fps,frameCount,...renderer.info.render})}
// Compile and upload the opaque assemblies before the first scroll.
t=2;draw();t=0;draw()
renderer.setAnimationLoop(loop)
