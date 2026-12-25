/* Mesin baca struk uwit. Jalan di perangkat (Web Worker), foto tidak dikirim ke mana pun.
   Dua langkah: 1) cari letak baris teks, 2) baca tiap baris. Model: PP-OCRv6 tiny (Apache-2.0), dijalankan ONNX Runtime Web (MIT). */
importScripts('ort.wasm.min.js');
const DET='cari.onnx',REC='baca.onnx',DICT='kamus.txt',SIDE=960;
ort.env.wasm.numThreads=self.crossOriginIsolated?Math.min(4,navigator.hardwareConcurrency||1):1;ort.env.wasm.wasmPaths=new URL('./',location.href).href;ort.env.logLevel='error';
let det,rec,abc,siap;
const ambil=async(f,cb)=>{const r=await fetch(f);if(!r.ok)throw Error('gagal memuat '+f);return new Uint8Array(await r.arrayBuffer())};
const muat=()=>siap||=(async()=>{const o={executionProviders:['wasm'],graphOptimizationLevel:'all'};const[a,b,c]=await Promise.all([ambil(DET),ambil(REC),fetch(DICT).then(r=>r.text())]);abc=[...c.replace(/\r/g,'').replace(/\n$/,'').split('\n'),' '];det=await ort.InferenceSession.create(a,o);rec=await ort.InferenceSession.create(b,o)})().catch(e=>{siap=null;throw e});

function kotak(map,w,h){ // peta probabilitas -> persegi miring
  const lab=new Uint8Array(w*h),st=new Int32Array(w*h),out=[];
  for(let s=0;s<w*h;s++){if(lab[s]||map[s]<.3)continue;let n=0,k=0,sum=0;st[n++]=s;lab[s]=1;const lo=new Map(),hi=new Map();
    while(n){const p=st[--n],x=p%w,y=p/w|0;k++;sum+=map[p];if(!(lo.get(y)<=x))lo.set(y,x);if(!(hi.get(y)>=x))hi.set(y,x);
      for(const q of[x&&p-1,x<w-1&&p+1,y&&p-w,y<h-1&&p+w])if(q&&!lab[q]&&map[q]>=.3){lab[q]=1;st[n++]=q}}
    if(k<24||sum/k<.5)continue;
    const pts=[];for(const[y,x]of lo)pts.push([x,y],[x,y+1]);for(const[y,x]of hi)pts.push([x+1,y],[x+1,y+1]);
    pts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const c=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]),H=[];
    for(const d of[pts,[...pts].reverse()]){const L=[];for(const p of d){while(L.length>1&&c(L[L.length-2],L[L.length-1],p)<=0)L.pop();L.push(p)}L.pop();H.push(...L)}
    let best=null;for(let i=0;i<H.length;i++){const a=H[i],b=H[(i+1)%H.length],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,ux=(b[0]-a[0])/l,uy=(b[1]-a[1])/l;let u0=1e9,u1=-1e9,v0=1e9,v1=-1e9;for(const p of H){const u=p[0]*ux+p[1]*uy,v=-p[0]*uy+p[1]*ux;u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,v);v1=Math.max(v1,v)}const A=(u1-u0)*(v1-v0);if(!best||A<best.A)best={A,ux,uy,u0,u1,v0,v1}}
    let{ux,uy,u0,u1,v0,v1}=best,W=u1-u0,Hh=v1-v0;const cx=(u0+u1)/2*ux-(v0+v1)/2*uy,cy=(u0+u1)/2*uy+(v0+v1)/2*ux;
    let ang=Math.atan2(uy,ux);while(ang>Math.PI/4){ang-=Math.PI/2;[W,Hh]=[Hh,W]}while(ang<-Math.PI/4){ang+=Math.PI/2;[W,Hh]=[Hh,W]}
    const d=W*Hh*1.6/(2*(W+Hh));W+=2*d;Hh+=2*d;if(Hh<6||W<6)continue;out.push({cx,cy,w:W,h:Hh,a:ang})}
  return out}

async function baca(bm){
  const t0=performance.now();await muat();const t1=performance.now();
  const k=Math.min(1,SIDE/Math.max(bm.width,bm.height)),w=Math.max(32,Math.round(bm.width*k/32)*32),h=Math.max(32,Math.round(bm.height*k/32)*32);
  const cv=new OffscreenCanvas(w,h),g=cv.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';g.drawImage(bm,0,0,w,h);const px=g.getImageData(0,0,w,h).data,n=w*h,x=new Float32Array(n*3);
  for(let i=0;i<n;i++){x[i]=(px[i*4+2]/255-.485)/.229;x[i+n]=(px[i*4+1]/255-.456)/.224;x[i+2*n]=(px[i*4]/255-.406)/.225}
  const map=Object.values(await det.run({[det.inputNames[0]]:new ort.Tensor('float32',x,[1,3,h,w])}))[0].data;let B=kotak(map,w,h);const t2=performance.now();
  // potong tiap baris dari foto asli supaya huruf kecil tetap tajam
  const sx=bm.width/w,sy=bm.height/h,rows=[];const RH=48,c2=new OffscreenCanvas(960,RH),q=c2.getContext('2d',{willReadFrequently:true});q.imageSmoothingQuality='high';
  B=B.slice(0,120);
  for(const b of B){const W=Math.min(960,Math.max(24,Math.round(b.w*sx/(b.h*sy)*RH/8)*8)),z=RH/(b.h*sy);q.setTransform(1,0,0,1,0,0);q.fillStyle='#fff';q.fillRect(0,0,W,RH);q.translate(W/2,RH/2);q.scale(W/(b.w*sx),z);q.rotate(-b.a);q.translate(-b.cx*sx,-b.cy*sy);q.drawImage(bm,0,0);
    const p=q.getImageData(0,0,W,RH).data,m=W*RH,y=new Float32Array(m*3);for(let i=0;i<m;i++){y[i]=p[i*4+2]/127.5-1;y[i+m]=p[i*4+1]/127.5-1;y[i+2*m]=p[i*4]/127.5-1}
    const o=Object.values(await rec.run({[rec.inputNames[0]]:new ort.Tensor('float32',y,[1,3,RH,W])}))[0],[,T,C]=o.dims,D=o.data;let s='',last=0,pr=0,c=0;
    for(let t=0;t<T;t++){let bi=0,bv=-1;for(let j=0,f=t*C;j<C;j++)if(D[f+j]>bv){bv=D[f+j];bi=j}if(bi&&bi!==last){s+=abc[bi]??'';pr+=bv;c++}last=bi}
    if(c&&pr/c>.5)rows.push({t:s.trim(),p:pr/c,x:b.cx/w,y:b.cy/w,w:b.w/w,h:b.h/w,a:b.a})}
  return{baris:rows,ms:{muat:Math.round(t1-t0),cari:Math.round(t2-t1),baca:Math.round(performance.now()-t2),n:B.length}}}
onmessage=async e=>{const{id,bm}=e.data;try{if(!bm){await muat();return postMessage({id,ok:1})}const r=await baca(bm);bm.close?.();postMessage({id,...r})}catch(x){postMessage({id,galat:String(x?.message||x)})}};
