// Draws the picture of the two cloud themes: a giant cloud over farmland, in dots of a few inks ("woven print").
// Runs in a browser (needs a canvas); clouds_theme.js turns it into the themes.
// CLOUDS.frame('cowboy' | 'nobody', 'day' | 'night', second) returns W x H pixels; everything repeats after LOOP seconds.
'use strict';
const CLOUDS=(()=>{
// Scene units: 480 x 282 (the chat area's shape). Every style maps its own pixels onto them.
const SW=480,SH=282,TAU=Math.PI*2,LOOP=48,FPS=6,CLOUDSTEP=.5,WINDSTEP=1/3;
// speeds are rounded so that everything turns a whole number of times per loop
const Q=w=>Math.max(1,Math.round(w*LOOP/TAU))*TAU/LOOP;
const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v, ss=(a,b,v)=>{v=clamp((v-a)/(b-a));return v*v*(3-2*v)}, mod=(a,b)=>((a%b)+b)%b;
const rng=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const u32=c=>(255<<24|c[2]<<16|c[1]<<8|c[0])>>>0;
const css=(c,a=1)=>`rgba(${c.map(Math.round)},${a})`;
const mix=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);

// ---- noise: seamless 512 x 512 tiles
const N=512,NM=511;
function fbm(seed,base,oct){
  const r=rng(seed),o=new Float32Array(N*N);let amp=1;
  for(let k=0;k<oct;k++,amp*=.55){
    const c=base<<k;if(c>N)break;const g=Float32Array.from({length:c*c},r),s=c/N;
    for(let y=0;y<N;y++){const fy=y*s,iy=fy|0;let v=fy-iy;v=v*v*(3-2*v);const a=iy*c,b=((iy+1)%c)*c;
      for(let x=0;x<N;x++){const fx=x*s,ix=fx|0,jx=(ix+1)%c;let u=fx-ix;u=u*u*(3-2*u);
        o[y*N+x]+=amp*((g[a+ix]*(1-u)+g[a+jx]*u)*(1-v)+(g[b+ix]*(1-u)+g[b+jx]*u)*v)}}
  }
  let lo=9,hi=-9;for(const v of o){if(v<lo)lo=v;if(v>hi)hi=v}
  for(let i=0;i<o.length;i++)o[i]=(o[i]-lo)/(hi-lo);return o;
}
const NA=fbm(11,4,6),NB=fbm(5,32,4);
const nz=(f,x,y)=>f[((Math.floor(y)&NM)<<9)+(Math.floor(x)&NM)];

// ---- clouds: spheres on spheres on spheres; the middle ones well up from the front to the edge
const LX=-.56,LY=-.66,LZ=.5;
function lobes(list,seed,nk,ng,cx,cy,sz,twins){
  const r=rng(seed);
  return list.map(([x,y,R,base])=>({x,y,R,z:r()*R*.3,base:base||1e9,
    g:clamp(((x-cx)*LX+(y-cy)*LY)/sz,-1,1),
    kids:(l=>twins?l.slice(0,nk/2).flatMap(k=>[{...k,T:2*LOOP},{...k,T:2*LOOP,p:k.p+.5}]):l)(Array.from({length:nk},(_,i)=>({a:r()<.78?-Math.PI*(1.08*r()-.04):r()*TAU,p:(i+r())/nk,r:.34+.2*r(),T:80+60*r(),
      g:Array.from({length:ng},()=>({a:r()<.8?-Math.PI*r():r()*TAU,e:.35+1.15*r(),r:.3+.24*r()}))})))}));
}
const buffer=(w,h,wrap)=>({w,h,wrap,l:new Float32Array(w*h),a:new Uint8Array(w*h),z:new Float32Array(w*h)});
function sphere(B,x,y,z,r,c,k,base){
  if(r<.6)return;const r2=r*r,y1=Math.min(B.h-1,Math.floor(y+r),base);
  for(let yy=Math.max(0,Math.ceil(y-r));yy<=y1;yy++){const dy=yy-y,m=r2-dy*dy;if(m<0)continue;const hw=Math.sqrt(m);
    for(let xx=Math.ceil(x-hw);xx<=x+hw;xx++){let xi=xx;
      if(xi<0||xi>=B.w){if(!B.wrap)continue;xi=mod(xi,B.w)}
      const dx=xx-x,q=Math.sqrt(Math.max(0,m-dx*dx)),d=z+q,i=yy*B.w+xi;
      if(!B.a[i]||d>B.z[i]){B.a[i]=1;B.z[i]=d;B.l[i]=c+k*(dx*LX+dy*LY+q*LZ)/r}}}
}
function puffs(L,B,t,s=1){
  B.a.fill(0);
  for(const o of L){const R=o.R*s,x=o.x*s,y=o.y*s,z=o.z*s,b=o.base*s,c0=.47+.17*o.g;
    sphere(B,x,y,z,R,c0,.34,b);
    for(const k of o.kids){const p=(k.p+t/k.T)%1,e=.12+1.5*p,kr=R*k.r*Math.pow(Math.sin(Math.PI*p),.6),se=Math.sin(e),ce=Math.cos(e),
        ux=Math.cos(k.a)*se,uy=Math.sin(k.a)*se,kx=x+ux*R*.86,ky=y+uy*R*.86,kz=z+ce*R*.86,c1=c0+.2*(ux*LX+uy*LY+ce*LZ);
      sphere(B,kx,ky,kz,kr,c1,.3,b);
      for(const g of k.g){const s2=Math.sin(g.e),gx=Math.cos(g.a)*s2,gy=Math.sin(g.a)*s2,gz=Math.cos(g.e);
        sphere(B,kx+gx*kr*.84,ky+gy*kr*.84,kz+gz*kr*.84,kr*g.r,c1+.13*(gx*LX+gy*LY+gz*LZ),.24,b)}}}
}
const r0=rng(77);
const STARS=Array.from({length:190},()=>[r0()*SW,Math.pow(r0(),1.2)*185,r0(),r0()*TAU]);
const BLADES=[0,1,2].map(k=>Array.from({length:[210,190,150][k]},()=>{const x=r0()*(SW+20)-10,e=Math.abs(x/SW-.5)*2;
  return{x,h:([15,13,10][k]+r0()*[12,11,9][k])*(.62+.62*e*e),w:1.1+r0()*1.3,l:(r0()-.45)*12,p:r0()*TAU}}));
const gust=(x,t)=>Math.sin(t*Q(.9)-x*.022)*.6+Math.sin(t*Q(1.7)-x*.05+1)*.25+.35;

// ---- colours
function limb(c,p,w,col){c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);c.stroke()}
function dot(c,x,y,r,col,ry=r,rot=0){c.fillStyle=col;c.beginPath();c.ellipse(x,y,r,ry,rot,0,TAU);c.fill()}
function poly(c,p,col){c.fillStyle=col;c.beginPath();for(let i=0;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);c.fill()}
function tufts(c,x,y,w,n,t,col){c.fillStyle=css(col);c.beginPath();for(let i=0;i<n;i++){const a=x+w*i/n,h=2.6+2.6*nz(NB,i*37,9),s=gust(a,t)*1.3+(i%3-1)*.8;c.moveTo(a-.8,y);c.lineTo(a+s,y-h);c.lineTo(a+.9,y)}c.fill()}
function house(c,x,y,s,t,P){
  const k={};for(const n in P)k[n]=css(P[n]);
  for(let i=0;i<7;i++){const p=(t/16+i/7)%1;c.globalAlpha=.75*(1-p)*Math.min(1,p*6);dot(c,x+s*(3.2+p*p*13+Math.sin(p*7+i)*.8),y-s*(13.4+p*16),s*(.7+p*2.3),k.smoke)}c.globalAlpha=1;
  c.save();c.translate(x,y);c.scale(s,s);
  for(const[a,b,r]of[[-13,-3.5,4.2],[-9.5,-5.6,4.8],[-17,-2.4,3.2],[14.5,-2,2.6]]){dot(c,a,b,r,k.tree);dot(c,a-r*.25,b-r*.3,r*.62,k.tree2)}
  poly(c,[2.4,-9,4.2,-9,4.2,-13.4,2.4,-13.4],k.brick);
  poly(c,[-6,0,-6,-6.5,4,-6.5,4,0],k.wall2);poly(c,[4,0,4,-6.5,7.2,-10.8,10.4,-6.5,10.4,0],k.wall);
  poly(c,[-7,-6.2,-3.6,-11.2,7.2,-11.2,3.8,-6.2],k.roof);poly(c,[7.2,-11.6,11.3,-6.3,10.4,-5.8,7.2,-10.1,4,-5.8,3.4,-6.4],k.roof2);
  poly(c,[-4.3,-4.8,-2.3,-4.8,-2.3,-2.5,-4.3,-2.5],k.win);poly(c,[-.3,-4.8,1.7,-4.8,1.7,-2.5,-.3,-2.5],k.win);poly(c,[6.2,-5.6,8.3,-5.6,8.3,-3.2,6.2,-3.2],k.win);
  c.restore();
}
const TINT={day:[1,1,1],night:[.37,.45,.55]};
const BASE={skin:'#f0c29c',hair:'#22222b',knit:'#f7f1e0',knit2:'#d5ccb6',pants:'#55535c',pants2:'#3d3c46',shoe:'#26262e',sole:'#f6f3ea',phones:'#c8503c',
  wall:'#f3eee0',wall2:'#c9cbd0',roof:'#4d6f8c',roof2:'#3a5670',brick:'#a5533f',tree:'#2e6339',tree2:'#4b8743',wool:'#fbf6e6',wool2:'#cfcabb',face:'#3b3637',smoke:'#f4f1ea',note:'#2b3136'};
const propCols=time=>{const o={};for(const k in BASE)o[k]=hex(BASE[k]).map((v,i)=>Math.min(255,v*TINT[time][i]+(time==='night'?[6,10,18][i]:0)));
  o.win=time==='day'?hex('#5f7f95'):hex('#ffd071');o.note=hex({day:'#26343a',night:'#b9cbd6'}[time]);return o};
const H=(...a)=>a.map(hex);
const PAL={day:{sky:H('#225568','#2c6a80','#3b8095'),cloud:H('#427f92','#9fb0aa','#dccfb7','#f5ecd8'),far:H('#2f6c7c','#5f959c'),mid:H('#47704a','#8fa257','#cfc67a'),field:H('#274a35','#4c7040','#90a04e','#d6c974'),blade:H('#90a04e','#4c7040','#274a35'),star:0},
 night:{sky:H('#0c1726','#122338','#1b3349'),cloud:H('#1a3046','#3a566d','#7792a1','#c3cfcd'),far:H('#14283a','#213c4c'),mid:H('#11272b','#203f3c','#3b6054'),field:H('#091519','#11262a','#21413d','#426959'),blade:H('#21413d','#11262a','#091519'),star:hex('#e9e2c9')}};
function blades(c,t,cols){
  BLADES.forEach((row,k)=>{c.fillStyle=css(cols[k]);c.beginPath();const y=SH+[1,2,3][k];
    for(const b of row){const sw=b.l+gust(b.x,t)*b.h*.3+Math.sin(t*Q(2.3)+b.p)*.7,tx=b.x+sw,ty=y-b.h;
      c.moveTo(b.x-b.w,y);c.quadraticCurveTo(b.x-b.w*.7+sw*.15,y-b.h*.55,tx,ty);c.quadraticCurveTo(b.x+b.w*.9+sw*.2,y-b.h*.5,b.x+b.w,y)}c.fill()});
}
const BAY=(()=>{const b=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];return(x,y)=>(b[(y&3)*4+(x&3)]+.5)/16})();
const moon=[84,50,12];   // above the farm: further right the chat covers it
PAL.night.cloud=H('#172b40','#2c4659','#517082','#869fa8','#c2cecb');   // dim enough for a dark mode
PAL.day.cloud.push(hex('#fffbee'));   // the sunlit tops
const tintCol=(h,time)=>hex(h).map((v,i)=>Math.min(255,v*TINT[time][i]+(time==='night'?[4,8,14][i]:0)));

// ---- cloud masses
function cloud(list,seed,nk,ng,c,zs=.34,twins){const L=lobes(list,seed,nk,ng,...c,twins);const r=rng(seed+1);for(const o of L)o.z=(o.y-100)*zs+r()*o.R*.75;return L}
// light: every dot looks towards the sun and darkens when a higher part of the cloud is in the way
const STEP=[3,6,10,16,24,36,54],DX=LX/Math.hypot(LX,LY),DY=LY/Math.hypot(LX,LY);
function shade(B){const{w,h,a,z,l}=B,v=B.v||(B.v=new Float32Array(w*h));
  const of=STEP.map(d=>[Math.round(DX*d),Math.round(DY*d),d*.5]);
  const th=B.th||(B.th=new Float32Array(w));th.fill(0);   // how much cloud is above this dot: the body of a cloud is darker than its crown
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(!a[i]){v[i]=-1;th[x]*=.8;continue}
    th[x]+=1+(th[x?x-1:x]-th[x])*.3;
    let s=0;for(const[dx,dy,up]of of){const yy=y+dy;let xx=x+dx;if(yy<0)break;if(xx<0){if(!B.wrap)break;xx+=w}const j=yy*w+xx;if(a[j]){const q=z[j]-z[i]-up;if(q>0)s=Math.max(s,Math.min(1,q/9))}}
    v[i]=Math.max(0,l[i]-.34*s-.3*(1-Math.exp(-th[x]/(B.deep||60))))}
  return B}
const fixed=(list,seed,nk,ng,c,zs,deep)=>{const B=buffer(960,SH,1);B.deep=deep||26;puffs(cloud(list,seed,nk,ng,c,zs),B,0);return shade(B)};
const horizon=(()=>{const r=rng(21),o=[];for(let x=0;x<960;x+=11+r()*13){const h=5+17*nz(NA,x*.53,40)*r()+2;o.push([x,200-h*.35,h])}return fixed(o,3,8,4,[480,190,900],.1)})();
const towers=(()=>{const r=rng(8),o=[];for(const[x,w,h]of[[40,46,50],[150,34,30],[255,50,62],[390,40,36],[520,52,58],[640,36,34],[750,48,66],[880,38,40]]){const t=u=>203-h*Math.pow(Math.max(0,1-((u-x)/w)**2),.7);for(let u=x-w;u<x+w;){const R=5+11*r();o.push([u,t(u)+R*.9,R]);u+=R*.8}for(let k=0;k<9;k++){const u=x+(r()-.5)*w*1.2,R=9+9*r();o.push([u,Math.max(t(u)+R,203-r()*h*.7),R])}}return fixed(o,9,7,5,[480,160,700],.2)})();

// ---- the three compositions. layers = hills from far to near: outline, haze, light at the crest, fall-off, grain
const bump=(x,c,w)=>Math.exp(-(((x-c)/w)**2));
const TOWER=[[370,2,24],[336,52,46],[286,66,31],[388,50,42],[430,76,31],[254,84,19],[352,16,28],[312,28,24],[404,20,22],[452,92,18],[336,112,42],[382,116,38],[300,126,28],[418,132,26],[330,158,40],[378,164,44],[424,172,36],[284,170,32],[246,186,26],[466,178,32],[214,197,17],[312,92,30],[366,84,32],[412,104,28],[428,146,30],[272,146,26],[448,126,20],[495,170,30],[300,196,26],[350,196,30],[410,198,30],
  [18,186,22],[46,170,25],[78,156,25],[106,164,24],[134,180,22],[160,194,15],[92,182,26],[56,192,24],[-8,180,24]];
const TOWERSCENE={farm:96,
  live:cloud(TOWER,25,8,6,[350,110,120],.34,true),
  L:[[x=>190+5*Math.sin(x*.018+3)+2*Math.sin(x*.05)],[x=>197+2*Math.sin(x*.026+4)],[x=>203+3*Math.sin(x*.015+2.4)],[x=>216-29*bump(x,96,74)],[x=>230-13*bump(x,270,120)-6*bump(x,470,70)],[x=>252-15*bump(x,440,170)+2*Math.sin(x*.03)]],
  path:{3:d=>[106+9*Math.sin(d*.22)+d*1.7,.8+d*.07],4:d=>[168+7*Math.sin(d*.17+1)+d*.9,1.7+d*.11],5:d=>[192+d*1.9+6*Math.sin(d*.1),3.4+d*.3]},
  herd:[['cow',64,3,7,.72],['cow',50,3,11,.78],['sheep',138,3,9,.64],['sheep',147,3,12,.68],['sheep',130,3,13,.68],['horse',76,3,13,.84],['sheep',340,4,5,.92],['sheep',355,4,8,1],['sheep',374,4,5,.95],['sheep',362,4,12,1.05],['cow',392,4,16,1.1]],
  deco(c,P,y){barn(c,124,y(3,124)+1.4,.95,P);hedge(c,P,x=>y(2,x)+1,0,40,1.6,3);hedge(c,P,x=>y(2,x)+1,190,440,1.6,3.2);hedge(c,P,x=>y(3,x)+1,318,366,2.6,5);fence(c,P,x=>y(4,x)+4,186,262,8,3.4);fence(c,P,x=>y(3,x)+15,34,110,7,2.6);tree(c,P,466,y(4,466)+1,4.6);tree(c,P,475,y(4,475)+2,3.6);tree(c,P,10,y(3,10)+2,4.6);tree(c,P,210,y(4,210),3.8)}};
const raise=(k,h,w)=>TOWERSCENE.L.map((l,i)=>i===k?[x=>l[0](x)-h*bump(x,406,w)]:l);
let WHOIS='cowboy';
const FAR={...TOWERSCENE,L:raise(3,13,50),spot:{x:406,k:3,d:2,s:.58}};
const HAZE=[1,.72,.46,.2,.06,0],CREST=[.5,.62,.84,.97,.95,.9],FALL=[.3,.5,.5,.66,.68,.74],LEN=[10,6,9,13,17,24],GRAIN=[4,3.4,2.6,2,1.5,1];

function tree(c,P,x,y,r){const a=css(P.tree),b=css(P.tree2);limb(c,[x,y,x,y-r],r*.22,css(P.face));dot(c,x+r*1.1,y+.2,r*1.2,css(P.tree.map(v=>v*.7)),r*.2);for(const[u,v,q]of[[0,-1.5,.95],[-.62,-1.1,.66],[.62,-1.05,.7],[.1,-2.1,.66]])dot(c,x+u*r,y+v*r,q*r,a);for(const[u,v,q]of[[-.25,-1.85,.5],[-.75,-1.3,.36],[.05,-2.35,.38],[.4,-1.4,.3]])dot(c,x+u*r,y+v*r,q*r,b)}
function hedge(c,P,fn,a,b,r,gap){const q=rng(a+7|0);for(let x=a;x<b;x+=gap*(.55+.7*q())){const s=r*(.6+.8*q());dot(c,x,fn(x)-s*.4,s*1.15,css(P.tree),s);dot(c,x-s*.3,fn(x)-s*.8,s*.55,css(P.tree2))}}
function fence(c,P,fn,a,b,gap,h){const k=css(P.wall2);c.lineCap='butt';for(let x=a;x<=b;x+=gap)limb(c,[x,fn(x)+.4,x,fn(x)-h],.75*fw,k);for(const q of[.35,.8]){const p=[];for(let x=a;x<=b;x+=gap)p.push(x,fn(x)-h*q);limb(c,p,.42*fw,k)}}
function barn(c,x,y,s,P){c.save();c.translate(x,y);c.scale(s,s);poly(c,[-8,0,-8,-6,3,-6,3,0],css(P.red2));poly(c,[3,0,3,-6,4.2,-9,7,-11,9.8,-9,11,-6,11,0],css(P.red));poly(c,[-9,-5.6,-7,-9.4,-4.4,-11.4,7,-11.4,4.2,-9.2,2.6,-5.6],css(P.roof2));poly(c,[5.2,0,5.2,-4.6,8.8,-4.6,8.8,0],css(P.wall));poly(c,[6.2,-7,7.8,-7,7.8,-8.5,6.2,-8.5],css(P.win));
  poly(c,[-13,0,-13,-12,-9.4,-12,-9.4,0],css(P.wall2));dot(c,-11.2,-12,1.8,css(P.roof),1.7);c.restore()}
// animals graze, look up now and then, and take a few steps
function animal(c,[kind,x,k,d,s],i,t,P,y){
  const cyc=(t/16+i*.381)%1,step=ss(.7,.95,cyc)-0,n=Math.floor(t/16+i*.381),off=q=>(nz(NB,q%3*13+i*57,i*31)-.5)*12,X=x+off(n)*(1-step)+off(n+1)*step,moving=cyc>.71&&cyc<.94,left=off(n+1)<off(n);
  const up=ss(.42,.47,cyc)*(1-ss(.97,1,cyc)),st=moving?Math.sin(t*Q(6)):0,f=css(P.face);
  c.save();c.translate(X,y(k,X)+d);c.scale(left?s:-s,s);c.lineCap='round';dot(c,0,.1,5.4,css(P.tree),.8);
  if(kind==='sheep'){for(const[a,e]of[[-2.6,1],[-1.5,-1],[1.9,-1],[3,1]])limb(c,[a,-2.4,a+st*e*.8,0],.9,f);dot(c,0,-4,4.5,css(P.wool2),2.9);for(const[a,b,r]of[[-2.9,-4.6,2],[-.9,-5.6,2.1],[1.5,-5.5,2.1],[3.1,-4.5,1.9],[0,-4.1,2.5]])dot(c,a,b,r,css(P.wool));dot(c,-5.2,-1.7-3.5*up,1.7,f,1.3,-.6)}
  else{const cow=kind==='cow',b=css(cow?P.wool:P.horse),leg=cow?3.6:5;
    for(const[a,e]of[[-4,1],[-2.8,-1],[3,-1],[4.2,1]])limb(c,[a,-leg,a+st*e,0],1.1,cow?css(P.wool2):css(P.horse2));
    limb(c,[-3.4,-leg-1.6,3.6,-leg-1.6],cow?4.6:4,b);if(cow){dot(c,-1,-leg-2.6,1.9,f,1.4);dot(c,3.6,-leg-1.5,1.6,f,1.8)}
    const hx=-7.6+up*.4,hy=-1.3-(leg+2.8)*up;limb(c,[-4.4,-leg-2.2,hx,hy-.4],cow?2.2:1.9,cow?f:b);limb(c,[hx,hy,hx-1.4,hy+.6],1.7,cow?css(P.wool):b);
    limb(c,[5.6,-leg-2.6,6.6+Math.sin(t*Q(2)+i)*.5,-leg+1.4],.7,cow?f:css(P.horse2))}
  c.restore()}

// ---- the tree, who sits under it, and the light beside them
const LEAVES=(()=>{const r=rng(91),o=[];for(const[x,y,R,n]of[[0,-31,10,26],[-10,-26,7.5,18],[10,-27,8,20],[-4,-37,7,16],[6,-36,6.5,15],[-15,-22,4.5,9],[16,-23,4.6,9]])for(let i=0;i<n;i++){const a=r()*TAU,q=Math.sqrt(r())*R;o.push([x+Math.cos(a)*q,y+Math.sin(a)*q*.82,1.5+r()*2.1,r(),r()*TAU])}return o.sort((a,b)=>a[1]-b[1])})();
function oak(c,P,x,y,t){const k=[P.tree.map(v=>v*.72),P.tree,P.tree2,P.tree3].map(v=>css(v)),g=gust(x,t)*.7,b=css(P.bark),b2=css(P.bark2);
  c.save();c.translate(x,y);c.lineCap=c.lineJoin='round';
  poly(c,[-3.4,.6,-1.9,-3,-1.6,-12,-3,-22,1.6,-22,1.5,-12,2,-3,3.8,.6],b);poly(c,[.5,.6,.6,-3,.3,-12,.4,-22,1.6,-22,1.5,-12,2,-3,3.8,.6],b2);
  limb(c,[0,-13,-5,-19,-10,-24],1.7,b);limb(c,[.4,-12,6,-18,10,-24],1.6,b2);
  for(const[a,d,r]of LEAVES)dot(c,a+g*(-d/40),d+1.3,r+.9,k[0]);
  for(const[a,d,r,q,p]of LEAVES){const s=Math.sin(t*Q(1.9)+p)*.35,X=a+g*(-d/36)+s,lit=(-a*.5-(d+28)*.9)/12+q*.9;if(lit>-.15)dot(c,X-.5,d-.5,r*.8,k[1]);if(lit>.5)dot(c,X-.9,d-1,r*.62,k[2]);if(lit>1.05)dot(c,X-1.1,d-1.3,r*.42,k[3])}
  c.restore();
  for(let i=0;i<3;i++){const p=(t/12+i/3)%1;if(p<.75)dot(c,x-6+i*6-p*26+Math.sin(p*17+i)*2.4,y-20+p*27,.65,k[2],.45,p*9)}}
function shadowUnder(c,x,y,w,col){dot(c,x,y,w,css(col,.62),w*.16)}
// each light: where, how far it reaches over the grass, how it flickers
const WHO={
 cowboy:{light:{x:-34,y:-2,r:76,fl:t=>.86+.14*Math.sin(t*Q(7.3))*Math.sin(t*Q(4.1))},
  gear(c,P,t,on){for(const[a,b]of[[-4,0],[-2,.9],[.6,1.1],[3,.6],[4.2,-.2]])dot(c,a-25,b,1.3,css(P.wall2),.9);limb(c,[-28,-.4,-22.4,-1.8],1.3,css(P.bark));limb(c,[-27.6,-1.8,-22,-.4],1.3,css(P.bark2));
   if(on)for(const[w,h,col]of[[2.9,8,'#e2622a'],[2.1,5.8,'#ffab3d'],[1.1,3.4,'#fff0b0']]){const a=Math.sin(t*Q(9)+w)*1,b=h*(.85+.2*Math.sin(t*Q(11)+w*3));c.fillStyle=col;c.beginPath();c.moveTo(-25-w,-1);c.quadraticCurveTo(-25-w*1.1,-b*.5,-25+a,-1-b);c.quadraticCurveTo(-25+w*1.2,-b*.45,-25+w,-1);c.fill()}
   for(let i=0;i<5;i++){const p=(t/(on?4:12)+i/5)%1;if(on&&i<3)dot(c,-25+Math.sin(p*9+i*3)*3+p*4,-6-p*20,.5,'#ffbe55');else{c.globalAlpha=.7*(1-p);dot(c,-25+p*7+Math.sin(p*6+i),-4-p*24,.6+p*1.8,css(P.smoke));c.globalAlpha=1}}}},
 // nobody there: only a lantern, and only at night
 nobody:{light:{x:-16,y:-2,r:72,fl:t=>.95+.05*Math.sin(t*Q(3))},
  gear(){}},
};
function spot(c,P,pal,t,on,y){const w=WHO[WHOIS],p=cp.spot,x=0,Y=0;c.save();c.translate(p.x,y(p.k,p.x)+p.d);c.scale(p.s,p.s);c.lineCap=c.lineJoin='round';
  shadowUnder(c,x+5,Y+.6,24,pal.field[0]);oak(c,P,x,Y,t);
  tufts(c,x-20,Y+2.8,38,9,t,pal.field[1]);
  if(on){const l=w.light,a=on*l.fl(t),g=c.createRadialGradient(x+l.x,Y+l.y-3,1,x+l.x,Y+l.y-3,l.r*.66);g.addColorStop(0,`rgba(255,180,80,${.62*a})`);g.addColorStop(.5,`rgba(235,135,50,${.26*a})`);g.addColorStop(1,'rgba(220,120,40,0)');c.globalCompositeOperation='source-atop';c.fillStyle=g;c.fillRect(x-90,Y-60,180,100);c.globalCompositeOperation='source-over'}
  c.save();c.translate(x,Y+1.6);c.save();c.translate(-9,0);w.gear(c,P,t,on);c.restore();c.restore();c.restore()}
const q0=q=>q*.95,addLight=(p,k)=>(255<<24|Math.min(255,(p>>16&255)+k*18)<<16|Math.min(255,(p>>8&255)+k*112)<<8|Math.min(255,(p&255)+k*104))>>>0;
const FLIES=(()=>{const r=rng(63),o=[];for(const[x0,x1,y0,y1,n]of[[8,140,236,268,19],[150,235,226,262,10],[325,474,236,268,20],[240,330,232,262,5],[40,160,194,216,11],[345,470,204,226,10],[180,340,206,226,6]])for(let i=0;i<n;i++){const y=y0+r()*(y1-y0);o.push([x0+r()*(x1-x0),y,clamp((y-190)/72,.12,1),Q(.45+r()*.75),r()*TAU,r()*TAU])}return o})();
const LIT={day:0,night:1},GLOW=6,warm=(c,k)=>c.map((v,i)=>Math.min(255,v*(1+k*[.5,.06,-.3][i])+k*[165,84,20][i]));

// the two people, dot by dot. lower case = the shaded side
const FIG={
cowboy:{rows:`
.........TTT........
........TTTTTt......
........TTTTTtt..t..
........TTTTRRtttt..
........RRRRTTTTt...
.....TTTTTTTttttHh..
....TTTtttSSSSSSHh..
.........SSSSSSSHh..
..........SSSSSs....
..........YYYy......
.........MMYYMm.....
........MMMMMMMm....
........MMmMMMMm....
..B....SSSmMMMMm....
.BB..JJJSSSmMMmm....
.BBJJJJJJJjjMMm.....
.bBJJJJjjjjjjj......
..bbjjjj............`,head:9,ink:{T:'#fff0c2',t:'#d3a765',R:'#8c3326',S:'#f3bd92',s:'#c98a68',Y:'#ffd04f',y:'#d39a2e',M:'#e04b3c',m:'#a22e35',J:'#3f5fa8',j:'#2a3f78',B:'#7a4526',b:'#4b2a1b',H:'#5a3524',h:'#3b2219'}}};
function lantern(s){const sp=cp.spot,f=s.w/SW,C={b:'#c98a3a',B:'#7a4a22',y:'#ffc453',w:'#fff3c4'},x0=Math.round((sp.x-16*sp.s)*f)-2,rows='.bbb. b...b bbbbb ByyyB BywyB BwwwB BywyB bbbbb'.split(' '),y0=Math.round((s.y(sp.k,sp.x)+sp.d+1)*f)-rows.length+1;
  for(const k in C){C[k]=u32(hex(C[k]));KEEP.add(C[k])}rows.forEach((l,y)=>[...l].forEach((k,x)=>{if(C[k])s.px[(y0+y)*s.w+x0+x]=C[k]}))}
const KEEP=new Set();   // the person's colours: too few dots to make it into the picture's 255 colours on their own
function figure(s,cp,t,time){const F=FIG[cp.who],rows=F.rows.trim().split('\n'),f=s.w/SW,p=cp.spot,W=rows[rows.length-1].length,on=LIT[time],w=s.w,px=s.px;
  const x0=Math.round((p.x-.4)*f)-16,y0=Math.round((s.y(p.k,p.x)+p.d+1)*f)-rows.length+1,ink={};
  for(const k in F.ink){const h=F.ink[k];const d=hex(h);ink[k]=on?mix(tintCol(h,time),d.map((v,i)=>v*[1,.86,.66][i]),time==='night'?.86:.6):d;KEEP.add(r32(ink[k]))}
  // he breathes, which lifts the hat
  const dy=Math.sin(t*Q(1.1))>.2?-1:0,cells=new Map();
  rows.forEach((row,y)=>[...row].forEach((ch,x)=>{if(ch==='.')return;if(y<F.head)return;cells.set((y0+y)*w+x0+x,ink[ch])}));
  rows.forEach((row,y)=>{if(y<F.head)[...row].forEach((ch,x)=>{if(ch!=='.')cells.set((y0+y+dy)*w+x0+x,ink[ch])})});
  if(dy)for(let x=10;x<14;x++)cells.set((y0+F.head-1)*w+x0+x,ink[x<13?'S':'s']);
  const edge=hex(time==='night'?'#050b12':'#1d2b30');
  for(const i of cells.keys())for(const d of[1,-1,w,-w]){const j=i+d;if(cells.has(j))continue;const c=px[j];px[j]=u32(mix([c&255,c>>8&255,c>>16&255],edge,.62).map(Math.round))}
  for(const[i,c]of cells)px[i]=u32(c.map(Math.round));
  const put=(x,y,c)=>{px[Math.round(y)*w+Math.round(x)]=u32(c)},nc=s.P.note.map(v=>time==='day'?255-(255-v)*.12:v);
  for(let i=0;i<2;i++){const q=(t/6+i/2)%1;if(q>.85)continue;const x=x0+1-q*9+Math.round(Math.sin(q*9+i)),y=y0+4-q*13;
    for(const[a,b]of[[0,0],[1,0],[2,0],[1,1],[0,2],[1,2],[2,2]])put(x+a,y+b,nc)}}
const un=p=>[p&255,p>>8&255,p>>16&255],r32=c=>u32(c.map(Math.round));
// a flock crosses the sky once per loop; at night one shooting star instead
function birds(s,t,time){const{w,px}=s,f=w/SW;
  if(time==='night'){const u=(t-20)/1.5;if(u<0||u>1)return;for(let i=0;i<26;i++){const d=u*84-i*1.15;if(d<0||d>64)continue;const x=Math.round((74+d)*f),y=Math.round((80+d*.42)*f),j=y*w+x;if(s.sky[j])px[j]=r32(mix(un(px[j]),[255,250,225],(1-i/26)*Math.sin(Math.PI*Math.min(1,u*1.1))))}return}
  const p=(t/LOOP+.2)%1,X=-30+p*(SW+72),Y=128-46*p+6*Math.sin(p*9),ink=u32(hex('#16303a'));
  [[0,0],[-7,-4],[-7,5],[-14,-7],[-15,9],[-22,-10],[-23,14],[-30,-12]].forEach(([a,b],i)=>{const x=Math.round((X+a+Math.sin(t*Q(.5)+i*2)*1.2)*f),y=Math.round((Y+b*.7+Math.sin(t*Q(.7)+i)*.9)*f),g=(t*2.5+i*.37)%2,fl=g<.7?0:g<1?1:g<1.4?2:1,S=[[[-3,-2],[-2,-1],[-1,0],[0,0],[1,0],[2,-1],[3,-2]],[[-3,0],[-2,0],[-1,0],[0,0],[1,0],[2,0],[3,0]],[[-3,1],[-2,1],[-1,0],[0,0],[1,0],[2,1],[3,1]]][fl];for(const[c,d]of S){const xx=x+c,j=(y+d)*w+xx;if(xx>=0&&xx<w&&j>=0)px[j]=ink}})}

// ---- draw: everything ends up as single dots of a few inks
function cols2(time){const P=propCols(time),q=(k,h)=>P[k]=tintCol(h,time);q('red','#b4493a');q('red2','#8c3630');q('hay','#e6c268');q('hay2','#8f6a33');q('horse','#8a5535');q('horse2','#4d2f22');for(const[k,h]of Object.entries({tree3:'#8dba55',bark:'#7a5638',bark2:'#543a29',jean:'#4f71a3',jean2:'#35507b',boot:'#5b3a26',boot2:'#7d5233',shirt:'#c04a3b',shirt2:'#8f332d',hat:'#dcae6a',hat2:'#a97a42',straw:'#f2e0b0',straw2:'#cfae72',ginger:'#b4552f',ginger2:'#863b23',dress:'#f0c04e',dress2:'#c9923a',book:'#2f5d8a',paper:'#fffaf0',teal:'#3f9a98',teal2:'#2b7074',tent:'#e39a4f',tent2:'#b96f38'}))q(k,h);return P}
function snap(d,i0,th,inks,out,lut){for(let k=0,i=i0;k<d.length;k+=4,i++)if(d[k+3]>70+110*th[i]){
  const n=(th[i]-.5)*22,R=d[k]+n,G=d[k+1]+n,B=d[k+2]+n,key=(R>>2)<<12|(G>>2)<<6|(B>>2);let m=lut.get(key);
  if(m===undefined){let bd=1e9;for(const e of inks){const q=(e[0]-R)**2+(e[1]-G)**2*1.4+(e[2]-B)**2;if(q<bd){bd=q;m=e}}m=u32(m);lut.set(key,m)}out[i]=m}}
const W=760,HH=447,cp=FAR;let fw=1;
// everything that does not move: which hill a dot belongs to, its shade, the weave, hedges, fences, barn
function setup(time){
  const w=W,h=HH,n=w*h,pal=PAL[time],P=cols2(time),s={w,h,P,px:new Uint32Array(n),sky:new Uint8Array(n)};
  s.pc=new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true});
  const X=s.X=Float32Array.from({length:w},(_,i)=>(i+.5)*SW/w),Y=s.Y=Float32Array.from({length:h},(_,i)=>(i+.5)*SW/w),th=s.th=new Float32Array(n),r=rng(4);
  for(const k of['cx','gr','v','win','U','W'])s[k]=new Float32Array(n);s.cy=new Int16Array(n);s.m=new Uint8Array(n);
  const pr=cp.L.map(([f])=>X.map(f)),K=pr.length;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,xx=X[x],yy=Y[y];
    th[i]=clamp(.5+.18*(Math.cos(TAU*(x+y)/4)+Math.cos(TAU*(x-y)/4+(y>>1&1)*1.2))+.22*(BAY(x,y)-.5)+.34*(r()-.5),.03,.97);
    let k=K-1;while(k>=0&&yy<pr[k][x])k--;s.m[i]=255;
    if(k<0){s.cx[i]=xx+(nz(NB,xx*1.9,yy*1.9)-.5)*5;s.cy[i]=clamp(yy+(nz(NB,xx*1.9+200,yy*1.9+99)-.5)*5,0,SH-1);s.gr[i]=(nz(NB,xx*2.5,yy*6)-.5)*.1;continue}
    const d=yy-pr[k][x],g=GRAIN[k],sl=(cp.L[k][0](xx+3)-cp.L[k][0](xx-3))/6;
    let v=CREST[k]-FALL[k]*(1-Math.exp(-d/LEN[k]))-sl*.9+(nz(NA,xx*1.2*g+k*90,yy*4.6*g)-.5)*.3+(nz(NB,xx*2.6*g,yy*1.5*g)-.5)*(k>2?.26:.1);
    s.m[i]=k;
    if(k===2){const q=Math.floor((xx+d*3)/33+k),e=((xx+d*3)/33+k)%1;v+=[-.22,.1,-.05,.2,-.14][mod(q*3,5)];if(q%3===0)s.m[i]=10;if(e<.06)v=.05}
    const pa=cp.path[k]&&cp.path[k](d);if(pa){const e=Math.abs(xx-pa[0])/pa[1];if(e<1){s.m[i]=12;v=.75-.35*e*e+(nz(NB,xx*3,yy*6)-.5)*.5}else if(e<1.35)v-=.25}
    s.v[i]=v;s.win[i]=s.m[i]===12?0:[0,0,.05,.16,.22,.26][k];
    const z=46/(yy-176);s.U[i]=(xx-240)*z*.9;s.W[i]=z*120}
  const far=pal.far[1],tint=l=>l.map(c=>tintCol(c,time)),raw=HAZE.map((z,k)=>k<1?[pal.far[0],mix(pal.far[0],far,.6),far]:pal.field.map(c=>mix(c,far,z)));
  raw[10]=tint(['#8c7a3a','#c6a24b','#e3c56b','#f5e29a']).map(c=>mix(c,far,.42));raw[12]=tint(['#8d7a52','#c3ab78','#e6d5a6']);
  s.ink=raw.map(l=>l.map(u32));if(LIT[time])s.lit=Array.from({length:GLOW},(_,g)=>raw.map(l=>l.map(c=>u32(warm(c,g/(GLOW-1))))));
  s.y=(k,x)=>cp.L[k][0](x);
  s.inks=[...Object.values(P),...pal.field,...pal.blade,...(LIT[time]?[...[0,.35,.7].flatMap(k=>[P.tree,P.tree2,P.tree3,P.bark].map(c=>warm(c,k*.7))),...H('#e2622a','#ffab3d','#fff0b0','#ffdf8f','#7c5127','#c5873a','#f7c56c','#a8683a')]:[])];
  s.lut=new Map();s.ov=new Uint32Array(n);const c=s.pc;c.setTransform(w/SW,0,0,w/SW,0,0);c.lineJoin='round';cp.deco(c,P,s.y);snap(c.getImageData(0,0,w,h).data,0,th,s.inks,s.ov,s.lut);return s}
const NS=fbm(31,2,5),big=buffer(SW,SH);let bigAt=-1;
const pick=(k,v,q)=>{v=clamp(v,0,.9999)*(k.length-1);const i=v|0;return k[i+(v-i>q?1:0)]};
function draw(who,s,t,time){
  const{w,h,px,X,Y,th,ov,P}=s,pal=PAL[time],cl=pal.cloud.map(u32),sky=pal.sky.map(u32),on=LIT[time];WHOIS=who;
  const tc=Math.floor(t/CLOUDSTEP)*CLOUDSTEP,tw=Math.floor(t/WINDSTEP)*WINDSTEP;   // clouds and wind move in calmer steps: fewer dots change, smaller file
  if(bigAt!==tc){puffs(cp.live,big,tc);shade(big);bigAt=tc}
  const li=on&&WHO[who].light,sp=cp.spot,LR=li?li.r*sp.s*1.1:1,LX0=li?sp.x+li.x*sp.s:0,LY0=li?s.y(sp.k,sp.x)+sp.d+li.y*sp.s:0,la=li?on*li.fl(t):0;
  const sway=4*Math.sin(TAU*tc/LOOP),wind=tw*512/LOOP,drift=tw*256/LOOP;
  s.sky.fill(0);
  for(let y=0,i=0;y<h;y++){const yy=Y[y],low=.17*ss(140,205,yy);
    for(let x=0;x<w;x++,i++){const m=s.m[i],q=th[i];if(ov[i]){px[i]=ov[i];continue}
      if(m===255){const cx=s.cx[i],cy=s.cy[i];let v=-1;
        if(cy>165)v=horizon.v[cy*960+(mod(cx+sway,960)|0)];
        if(v>=0)v=v*.9+.12;else{
          if(cx>=0&&cx<SW){v=big.v[cy*SW+(cx|0)];if(v>=0)v=Math.max(0,v-low)}
          if(v<0){v=towers.v[cy*960+(mod(cx+3,960)|0)];if(v>=0)v=.5+(v-.5)*.6+.1-low*.4}}
        if(v>-.9){if(v<.3)v=.3-(.3-v)*.5;   // soft floor: shadow, never a hole
          px[i]=pick(cl,(v-.06)*1.3+s.gr[i],q)}else{s.sky[i]=1;px[i]=pick(sky,Math.pow(yy/203,1.25)+s.gr[i],q)}
      }else{let v=s.v[i];const g=s.win[i];
        if(g){const k=GRAIN[m]||1.5;v+=g*ss(.5,.68,nz(NA,X[x]*1.7*k+wind,yy*5*k+120))}
        if(m>0)v-=.3*ss(.5,.6,nz(NS,(s.U[i]*1.5+drift)*2,(s.W[i]*1.5+300)*2));
        if(li&&m>=sp.k&&m<=sp.k+1){const dx=(X[x]-LX0)/LR,dy=(yy-LY0)*(yy<LY0?3.1:1.9)/LR,f=1-Math.sqrt(dx*dx+dy*dy);if(f>0){const e=clamp(Math.pow(f,1.35)*la*1.25,0,.999)*(GLOW-1),k=e|0;v+=f*.2*la;px[i]=pick(s.lit[k+(e-k>q?1:0)][m],v,q);continue}}
        px[i]=pick(s.ink[m],v,q)}}}
  const f=w/SW;
  if(pal.star){const st=u32(pal.star),put=(x,y)=>{x|=0;y|=0;const i=y*w+x;if(x>=0&&x<w&&y>=0&&s.sky[i])px[i]=st};
    for(const[x,y,m,p]of STARS){if(Math.sin(t*Q(.26+.26*m)+p)<-.8)continue;put(x*f,y*f);if(m>.94){put(x*f+1,y*f);put(x*f-1,y*f);put(x*f,y*f+1);put(x*f,y*f-1)}}
    const[mx,my,mr]=moon;for(let y=(my-mr)*f|0;y<=(my+mr)*f;y++)for(let x=(mx-mr)*f|0;x<=(mx+mr)*f;x++){const a=x/f-mx,b=y/f-my;if(a*a+b*b<mr*mr&&(a-5)**2+(b+3)**2>mr*mr*.82)put(x,y)}}
  const c=s.pc,y0=(150*f)|0;c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,w,h);c.setTransform(f,0,0,f,0,0);
  house(c,cp.farm,s.y(3,cp.farm)+1.5,1.15,t,P);cp.herd.forEach((a,i)=>animal(c,a,i,t,P,s.y));spot(c,P,pal,t,on,s.y);blades(c,tw,pal.blade);
  snap(c.getImageData(0,y0,w,h-y0).data,y0*w,th,s.inks,px,s.lut);birds(s,t,time);
  const glows=new Float32Array(time==='night'?w*h:0),cores=[];
  if(time==='night')for(const[hx,hy,z,a,b,c0]of FLIES){const glow=Math.pow(Math.max(0,Math.sin(t*a+c0)),.6);if(glow<.12)continue;
    const x=(hx+Math.sin(t*Q(.31)+c0)*7*z+Math.sin(t*Q(.83)+b)*2.5*z)*f,y=(hy+Math.cos(t*Q(.27)+b)*4*z+Math.sin(t*Q(.71)+c0)*1.5*z)*f,R=(4+14*z)*f;
    for(let yy=Math.max(0,y-R|0);yy<=y+R&&yy<h;yy++)for(let xx=Math.max(0,x-R|0);xx<=x+R&&xx<w;xx++){const e=1-Math.hypot(xx-x,(yy-y)*1.25)/R;if(e<=0)continue;const i=yy*w+xx;if(s.m[i]===255)continue;
      glows[i]+=Math.pow(e,1.7)*glow*(.5+.45*z)}
    const n=z>.7?2:1,core=u32(mix(hex('#b9cf5a'),hex('#fbffc4'),Math.round(glow*3)/3).map(Math.round));for(let b1=0;b1<n;b1++)for(let a1=0;a1<n;a1++){const X1=(x|0)+a1,Y1=(y|0)+b1;if(X1>=0&&X1<w&&Y1<h)cores.push([Y1*w+X1,core])}}
  glows.forEach((g,i)=>{const k=Math.min(4,Math.floor(g*4+q0(th[i])));if(g&&k>0)px[i]=addLight(px[i],k/4)});for(const[i,c]of cores)px[i]=c;   // all glows together, in four steps: few colours
  if(who==='cowboy')figure(s,{...cp,who},t,time);else if(on)lantern(s);   // last, so that no firefly tints the person
  return px}
const ready={},frame=(who,time,t)=>draw(who,ready[time]||(ready[time]=setup(time)),mod(t,LOOP),time);

return{W,H:HH,FPS,LOOP,KEEP,frame};})();
