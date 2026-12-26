const $=q=>document.querySelector(q), all=q=>[...document.querySelectorAll(q)];
const canvas=$('#pano'),frame=$('#frame'),stage=$('#stage'),range=$('#range');
const pad=n=>String(n).padStart(2,'0'),clamp=(x,l,h)=>Math.max(l,Math.min(x,h));
const {sin,cos,tan,PI}=Math;
const publicView=!photos[0].before;
let equipped=true,station=-1;
let id=2,mode='walk',yaw=0,pitch=0,fov=1,gl,program,texture,loaded=-1,epoch=0;
photos.forEach((v,i)=>{
 const b=document.createElement('button');b.className='location';
 b.innerHTML='<img alt=""><span><small>'+pad(i+1)+'</small>'+v.title+'</span>';
 b.querySelector('img').src=v.thumb||v.plant;b.onclick=()=>show(i);$('#places').append(b);
});
const currentKey=()=>[id,equipped,station].join('/');
for(const [i,title] of ['Общий вид',...stations.map(item=>item.title)].entries()){
 const b=document.createElement('button');b.textContent=title;
 b.onclick=()=>show(2,'tour',i-1);$('#stations').append(b)
}
$('#plant').onclick=()=>{equipped=!equipped;show(id,publicView&&mode==='compare'?'after':mode,-1,true)};
function setup(){
 gl=canvas.getContext('webgl',{alpha:false,antialias:false,preserveDrawingBuffer:true});
 if(!gl)throw Error('WebGL');
 program=gl.createProgram();
 function shader(kind,src){
  const s=gl.createShader(kind);gl.shaderSource(s,src);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
  gl.attachShader(program,s);
 }
 shader(gl.VERTEX_SHADER,'attribute vec2 p;varying vec2 uv;void main(){uv=p;gl_Position=vec4(p,0.,1.);}');
 shader(gl.FRAGMENT_SHADER,`precision highp float;
 varying vec2 uv;uniform sampler2D view;uniform vec4 cam;
 void main(){
  vec3 d=normalize(vec3(uv.x*cam.x,uv.y*cam.y,1.0));
  float c=cos(cam.w),s=sin(cam.w);
  d.yz=vec2(d.y*c+d.z*s,d.z*c-d.y*s);
  float x=fract((atan(d.x,d.z)+cam.z)/6.28318530718+0.5);
  float y=0.5-asin(clamp(d.y,-1.0,1.0))/3.14159265359;
  gl_FragColor=texture2D(view,vec2(x,y));
 }`);
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 const v=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,v);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
 const a=gl.getAttribLocation(program,'p');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
 texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
 for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
 for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);
}
function draw(){
 if(mode!=='tour'||loaded!==currentKey()||!gl)return;
 const w=stage.clientWidth,h=stage.clientHeight;
 const y=tan(fov/2),x=y*w/h;
 gl.viewport(0,0,canvas.width,canvas.height);
 gl.uniform4f(gl.getUniformLocation(program,'cam'),x,y,yaw,pitch);
 gl.drawArrays(gl.TRIANGLES,0,3);
 const occupied=[];
 for(const a of $('#hot').children){
  const [,u,v]=a.link,dx=sin(u-yaw)*cos(v),dz=cos(u-yaw)*cos(v);
  const z=dz*cos(pitch)+sin(v)*sin(pitch);
  const px=(1+dx/(x*z))*w/2,py=(1-(sin(v)*cos(pitch)-dz*sin(pitch))/(y*z))*h/2;
  a.hidden=z<=0||px<54||py<24||px>w-54||py>h-50||occupied.some(([l,t])=>Math.abs(l-px)<140&&Math.abs(t-py)<38);
  if(!a.hidden){a.style.left=px+'px';a.style.top=py+'px';occupied.push([px,py])}
 }
}
function resize(){
 const w=stage.clientWidth,h=stage.clientHeight,fit=Math.min(w,h*4/3);
 frame.style.width=fit+'px';frame.style.height=fit*.75+'px';
 if(mode==='tour'){
  const ratio=Math.min(2,devicePixelRatio);canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);draw()
 }
}
function home(){
 yaw=station>=0?stations[station].angle:equipped?[0,-1.56,0,.01,.05][id]:photos[id].angle;
 pitch=station>=0?stations[station].pitch:equipped?[-.12,-.18,-.16,-.1,-.18][id]:-.045;fov=clamp(2*Math.atan(1.05*stage.clientHeight/stage.clientWidth),.8,1.52);draw()
}
async function loadView(){
 const turn=++epoch;
 $('#warning').hidden=true;$('#hot').replaceChildren();home();
 try{
  if(!program)setup();
  const im=new Image();im.src=station>=0?stations[station].pan:equipped?photos[id].pan:photos[id].tour;await im.decode();
  if(epoch!==turn||mode!=='tour')return;
  gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);
  loaded=currentKey();
  const targets=station>=0?[]:equipped?[
   [[1,-.94,-.32],[2,0,-.17]],[[0,1.89,-.29]],[[0,2.8,-.37],[3,-.42,-.14],[4,.41,-.14]],[[2,2.75,-.38],[4,1.24,-.21]],[[2,-2.62,-.35],[3,-1.24,-.21]]
  ][id]:photos[id].links;
  for(const link of targets){
   const el=document.createElement('button');el.link=link;
   el.innerHTML='<svg viewBox="0 0 24 24"><path d="M12 20V4m-7 7 7-7 7 7"/></svg>'+photos[link[0]].title;
   el.onclick=()=>show(link[0]);$('#hot').append(el);
  }
  draw()
 }catch(e){console.error(e);$('#warning').hidden=false}
}
function show(index,nextMode=mode,nextStation=-1,keep=false){
 id=(index+photos.length)%photos.length;mode=nextMode;
 const item=photos[id],tour=mode==='tour',compare=mode==='compare';
 if(publicView&&compare)equipped=true;
 station=tour&&equipped&&id===2?nextStation:-1;
 $('#plant').setAttribute('aria-checked',String(equipped));
 $('#stations').hidden=!(tour&&equipped&&id===2);
 all('#stations button').forEach((el,k)=>el.setAttribute('aria-pressed',String(k===station+1)));
 $('h1').textContent=equipped?'Цех с оборудованием':'Цех после ремонта';
 $('.desc').textContent=equipped?(station>=0?stations[station].description:item.description):'Светло-серый наливной пол, белые панели и плитка, линейное освещение.';
 $('.was').textContent=equipped?'Без оборудования':'До';
 $('.now').textContent=equipped?'С оборудованием':'После ремонта';
 $('#before').alt=equipped?'Цех после ремонта без оборудования':'Исходное фото';
 range.setAttribute('aria-label',equipped?'Доля помещения без оборудования':'Доля исходной фотографии');
 all('.location').forEach((b,k)=>{
  const v=photos[k],im=b.querySelector('img'),src=equipped?(v.thumb||v.plant):(v.emptyThumb||v.after);
  if(im.getAttribute('src')!==src)im.src=src;
  b.querySelector('span').lastChild.textContent=equipped?v.plantTitle:v.title;
 });
 all('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
 all('.location').forEach((b,k)=>b.setAttribute('aria-pressed',String(k===id)));
 if(!document.body.classList.contains('focusMode'))all('.location')[id].scrollIntoView({block:'nearest',inline:'nearest'});
 frame.hidden=tour||mode==='walk';$('#tour').hidden=!tour;$('#compare').hidden=!compare;
 if(mode==='after'||compare)$('#after').src=equipped?item.plant:item.after;
 if(compare)$('#before').src=equipped?item.after:item.before;
 $('#caption').textContent=station>=0?stations[station].title:equipped?item.plantTitle:item.title;$('#count').textContent=pad(id+1)+' / 05';
 frame.classList.toggle('compare',compare);
 $('#detail').textContent=equipped?(tour?'Панорамы по 3D-модели. В производственном зале доступны три дополнительных ракурса.':'Визуализация по фото. Точное положение машин уточняйте по обмерам и чертежам.'):tour?'Панорамы построены по 3D-модели. Пропорции и расположение проёмов приблизительные.':'Визуализация цеха после ремонта. Расположение проёмов и отделка показаны приблизительно.';
 $('#help').textContent=tour?'Потяните для поворота · Колёсико для масштаба':compare?'Сдвигайте границу, чтобы сравнить':'Переключайте ракурсы стрелками';
 const walk=mode==='walk';
 if(walk){
  $('#help').textContent='WASD — идти · Мышь — осмотр';
  $('#detail').textContent='WASD или ↑ ↓ — ходьба. Поворот — перетаскиванием или ← →. На телефоне двигайтесь джойстиком. Лестница ведёт за пределы модели.';
 }
 walkMode(walk,id,equipped,here=>{
   id=here;const v=photos[id];
   $('#count').textContent=pad(id+1)+' / 05';
   $('#caption').textContent=equipped?v.plantTitle:v.title;
   all('.location').forEach((el,k)=>el.setAttribute('aria-pressed',String(k===id)));
   if(equipped)$('.desc').textContent=v.description;
 },keep);
 resize();if(tour)loadView()
}
for(const el of all('[data-mode]'))el.onclick=()=>show(id,el.dataset.mode);
$('#prev').onclick=()=>show(id-1);$('#next').onclick=()=>show(id+1);
range.oninput=()=>frame.style.setProperty('--split',range.value+'%');
function zoom(delta){fov=clamp(fov+delta,.48,1.78);draw()}
$('#plus').onclick=()=>zoom(-.15);$('#minus').onclick=()=>zoom(.15);$('#home').onclick=home;
canvas.onwheel=e=>{e.preventDefault();zoom(clamp(e.deltaY*.0012,-.18,.18))};
const fingers=new Map();
const distance=()=>{const [a,b]=[...fingers.values()];return Math.hypot(a[0]-b[0],a[1]-b[1])};
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,[e.clientX,e.clientY])};
canvas.onpointermove=e=>{
 const a=fingers.get(e.pointerId);if(!a)return;
 const d=fingers.size===2?distance():0;
 fingers.set(e.pointerId,[e.clientX,e.clientY]);
 if(d){zoom((d-distance())*.004);return}
 const speed=fov/stage.clientHeight;
 yaw-=(e.clientX-a[0])*speed;pitch=clamp(pitch+(e.clientY-a[1])*speed,-1.48,1.48);draw()
};
canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=e=>fingers.delete(e.pointerId);
function focusView(state){document.body.classList.toggle('focusMode',state);$('#leave').hidden=!state;resize()}
$('#full').onclick=async()=>{focusView(true);try{await $('#view').requestFullscreen()}catch{}};
function closeView(){if(document.fullscreenElement)document.exitFullscreen();focusView(false)}
$('#leave').onclick=closeView;document.onfullscreenchange=()=>focusView(!!document.fullscreenElement);
window.onkeydown=e=>{
 if(e.key==='Escape'){closeView();return}
 if(e.target===range||mode==='walk')return;
 if(mode==='tour'&&e.key.startsWith('Arrow')){
  e.preventDefault();yaw+=e.key==='ArrowRight'?.09:e.key==='ArrowLeft'?-.09:0;
  pitch=clamp(pitch+(e.key==='ArrowDown'?-.09:e.key==='ArrowUp'?.09:0),-1.48,1.48);draw();return
 }
 if(e.key==='ArrowRight')show(id+1);if(e.key==='ArrowLeft')show(id-1)
};
new ResizeObserver(resize).observe(stage);show(id)
