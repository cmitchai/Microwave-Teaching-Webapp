/* Phased-array antenna tab of the Microwave teaching lab: a planar array of microstrip patches.
   ARRAYtab(H) fills <section id="array"> and returns its redraw function. H holds helpers from index.html.
   The maths is in ARRAYmath (no DOM), so it can be tested on its own. State is kept in localStorage under "mw15".
   The element comes from PATCHmath (patch.js) and the feed lines from COUPmath (coup.js), so load both first.
   Lengths in mm, frequency in GHz. x (columns, E-plane of a linear patch) points right, y (rows) up, z out of the board.
   u = sinθ·cosφ, v = sinθ·sinφ. Element (0,0) is the lower-left corner and has zero phase. */
const ARRAYmath=(()=>{
 const PM=typeof PATCHmath!=='undefined'?PATCHmath:require('./patch.js'),CM=typeof COUPmath!=='undefined'?COUPmath:require('./coup.js');
 const PI=Math.PI,c0=299.792458,sinc=x=>Math.abs(x)<1e-9?1:Math.sin(x)/x,rad=PI/180;
 /* ---- amplitude tapers for n elements, peak 1 ---- */
 const cheb=(m,x)=>Math.abs(x)<=1?Math.cos(m*Math.acos(x)):(x<0&&m%2?-1:1)*Math.cosh(m*Math.acosh(Math.abs(x)));
 function dolph(n,sll){
  const x0=Math.cosh(Math.acosh(10**(sll/20))/(n-1)),w=[];
  for(let i=0;i<n;i++){let s=cheb(n-1,x0);for(let k=1;k<n/2;k++)s+=2*cheb(n-1,x0*Math.cos(PI*k/n))*Math.cos(2*PI*k*(i-(n-1)/2)/n);w.push(s)}
  return w;
 }
 function taylor(n,sll){
  const A=Math.acosh(10**(sll/20))/PI,nb=Math.max(4,Math.ceil(2*A*A+.5)),s2=nb*nb/(A*A+(nb-.5)**2),F=[];
  for(let m=1;m<nb;m++){let a=1,b=1;for(let i=1;i<nb;i++){a*=1-m*m/s2/(A*A+(i-.5)**2);if(i!==m)b*=1-m*m/i/i}F.push((m%2?1:-1)*a/(2*b))}
  return Array.from({length:n},(_,i)=>1+2*F.reduce((s,f,k)=>s+f*Math.cos(2*PI*(k+1)*(i-(n-1)/2)/n),0));
 }
 function taper(kind,n,sll){
  if(n<3||kind==='uni')return Array(n).fill(1);
  const w=kind==='dolph'?dolph(n,sll):taylor(n,sll),m=Math.max(...w);return w.map(x=>x/m);
 }
 /* ---- element: d = PATCHmath design data ---- */
 function element(d){const g=PM.design(d);return {g,d,m:PM.modes(g,d)}}
 /* element state at f: field amplitudes of the two modes, matched power fraction, wavenumber */
 function elAt(e,f){
  const a=PM.at(e.g,e.d,e.m,f),k=2*PI*f/c0,q=Math.hypot(PM.abs(a.Ex),PM.abs(a.Ey))||1,s=z=>({re:z.re/q,im:z.im/q});
  return {k,Ex:s(a.Ex),Ey:s(a.Ey),acc:a.acc,cp:e.g.kind!=='lin',R:e.d.sense!=='L',Lx:e.g.Lx,Ly:e.g.Ly,h:e.d.h};
 }
 /* two-slot far field of each mode (Balanis sec. 14.2) and the total or co-polar power in direction (u,v) */
 function el(s,u,v){
  const r2=u*u+v*v;if(r2>1)return {t:0,co:0,Et:null};
  const ct=Math.sqrt(1-r2),r=Math.sqrt(r2),cp=r<1e-9?1:u/r,sp=r<1e-9?0:v/r,k=s.k;
  const Fx=Math.cos(k*s.Lx/2*u)*sinc(k*s.Ly/2*v)*sinc(k*s.h/2*u),Fy=s.cp?Math.cos(k*s.Ly/2*v)*sinc(k*s.Lx/2*u)*sinc(k*s.h/2*v):0;
  const Et={re:cp*Fx*s.Ex.re+sp*Fy*s.Ey.re,im:cp*Fx*s.Ex.im+sp*Fy*s.Ey.im},Ep={re:ct*(-sp*Fx*s.Ex.re+cp*Fy*s.Ey.re),im:ct*(-sp*Fx*s.Ex.im+cp*Fy*s.Ey.im)};
  const t=Et.re**2+Et.im**2+Ep.re**2+Ep.im**2;
  if(!s.cp)return {t,co:t,Et,Ep};
  const j=s.R?1:-1;return {t,co:((Et.re-j*Ep.im)**2+(Et.im+j*Ep.re)**2)/2,Et,Ep};      /* right hand: Eθ + jEφ */
 }
 /* ∫ element power · cos(p·k·dx·u) · cos(q·k·dy·v) dΩ over the upper half space, for every element-to-element distance.
    By symmetry one quadrant is enough (exact at f0; away from f0 a small cross term of a one-feed CP patch is left out). */
 function lags(s,A){
  const NT=100,NP=64,R=new Float64Array(A.nx*A.ny),cx=new Float64Array(A.nx),cy=new Float64Array(A.ny),dA=PI/2/NT*PI/2/NP*4;
  for(let i=0;i<NT;i++){const st=Math.sin((i+.5)*PI/2/NT);
   for(let j=0;j<NP;j++){const f=(j+.5)*PI/2/NP,u=st*Math.cos(f),v=st*Math.sin(f),w=.5*(el(s,u,v).t+el(s,u,-v).t)*st*dA;
    for(let p=0;p<A.nx;p++)cx[p]=Math.cos(p*s.k*A.dx*u);for(let q=0;q<A.ny;q++)cy[q]=Math.cos(q*s.k*A.dy*v);
    for(let p=0;p<A.nx;p++){const a=w*cx[p];for(let q=0;q<A.ny;q++)R[p*A.ny+q]+=a*cy[q]}}}
  return R;
 }
 /* ---- weights. A = {nx,ny,dx,dy (mm),ax,ay (amplitudes),bits,off:Set of m*32+n,f0,ttd} ---- */
 function weights(A,u0,v0,f,ideal){
  const N=A.nx*A.ny,re=new Float64Array(N),im=new Float64Array(N),ph=new Float64Array(N),am=new Float64Array(N),k=2*PI*(A.ttd?f:A.f0)/c0,q=A.bits&&!A.ttd&&!ideal?2*PI/2**A.bits:0;
  for(let m=0;m<A.nx;m++)for(let n=0;n<A.ny;n++){
   const i=m*A.ny+n;let p=-k*(m*A.dx*u0+n*A.dy*v0);if(q)p=Math.round(p/q)*q;
   ph[i]=p;am[i]=!ideal&&A.off.has(m*32+n)?0:A.ax[m]*A.ay[n];re[i]=am[i]*Math.cos(p);im[i]=am[i]*Math.sin(p);
  }
  return {re,im,ph,am};
 }
 /* |array factor|² at (u,v) */
 function af2(A,w,k,u,v){
  const ax=k*A.dx*u,ay=k*A.dy*v,cx=Math.cos(ax),sx=Math.sin(ax),cy=Math.cos(ay),sy=Math.sin(ay);let r=0,i=0;
  for(let m=A.nx-1;m>=0;m--){let a=0,b=0;for(let n=A.ny-1;n>=0;n--){const t=a*cy-b*sy+w.re[m*A.ny+n];b=a*sy+b*cy+w.im[m*A.ny+n];a=t}const t=r*cx-i*sx+a;i=r*sx+i*cx+b;r=t}
  return r*r+i*i;
 }
 /* radiated power of the whole array, same units as |field|² · sr */
 function power(A,w,R){
  let P=0;const N=A.nx,M=A.ny;
  for(let p=0;p<N;p++)for(let q=-(M-1);q<M;q++){if(!p&&q<0)continue;let s=0;
   for(let m=0;m+p<N;m++)for(let n=Math.max(0,-q);n<M&&n+q<M;n++){const i=m*M+n,j=(m+p)*M+n+q;s+=w.re[i]*w.re[j]+w.im[i]*w.im[j]}
   P+=(p||q?2:1)*s*R[p*M+Math.abs(q)]}
  return P;
 }
 const direct=(A,w,s,R,u,v)=>4*PI*el(s,u,v).co*af2(A,w,s.k,u,v)/power(A,w,R);
 /* visible grating lobes of a beam at (u0,v0), main beam left out; lam = wavelength at f, sh = f0/f for phase shifters */
 function grating(A,u0,v0,f){
  const l=c0/f,s=A.ttd?1:A.f0/f,o=[],P=A.nx>1?4:0,Q=A.ny>1?4:0;
  for(let p=-P;p<=P;p++)for(let q=-Q;q<=Q;q++)if(p||q){const u=u0*s+p*l/A.dx,v=v0*s+q*l/A.dy;if(Math.hypot(u,v)<=1)o.push({u,v})}
  return o;
 }
 const maxScan=(A,ph)=>{for(let t=0;t<=90;t+=.25)if(grating(A,Math.sin(t*rad)*Math.cos(ph),Math.sin(t*rad)*Math.sin(ph),A.f0).length)return t?t-.25:-1;return 90};
 /* true beam peak near the commanded direction */
 function peak(A,w,s,u,v){
  let r=.6/Math.max(2,Math.min(A.nx>1?A.nx*A.dx:1e9,A.ny>1?A.ny*A.dy:1e9)*s.k/2/PI),b=-1,U=u,V=v;const fx=A.nx>1,fy=A.ny>1;
  for(let it=0;it<7;it++){const u1=U,v1=V;for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){if(!fx&&i||!fy&&j)continue;const a=u1+i*r/4,c=v1+j*r/4;if(a*a+c*c>=1)continue;const x=el(s,a,c).co*af2(A,w,s.k,a,c);if(x>b){b=x;U=a;V=c}}r*=.4}
  return {u:U,v:V,p:b};
 }
 /* cut fn(t) in dB-free power: half-power width around t0 and the highest lobe outside the main one */
 function lobes(fn,t0,lo,hi,st){
  const N=Math.round((hi-lo)/st),y=[];for(let i=0;i<=N;i++)y.push(fn(lo+i*st));
  let c=Math.round((t0-lo)/st);c=Math.max(0,Math.min(N,c));for(;;){if(c<N&&y[c+1]>y[c])c++;else if(c>0&&y[c-1]>y[c])c--;else break}
  const pk=y[c],h=pk/2,cross=sg=>{for(let i=c;i>=0&&i<=N;i+=sg)if(y[i]<h){const a=y[i-sg],b=y[i];return lo+(i-sg+sg*(a-h)/(a-b))*st}return null};
  const a=cross(-1),b=cross(1);let l=c,r=c;while(l>0&&y[l-1]<=y[l])l--;while(r<N&&y[r+1]<=y[r])r++;
  let s=0;for(let i=0;i<=N;i++)if((i<l||i>r)&&y[i]>s)s=y[i];
  return {bw:a===null||b===null?null:b-a,sll:s>0&&s<pk*1e8?10*Math.log10(s/pk):null,at:lo+c*st,pk};
 }
 /* TM0 surface wave of the grounded slab, β/k0; its coupling to the array causes scan blindness (Pozar & Schaubert) */
 function tm0(er,h,f){const K=2*PI*f/c0*h;let a=1,b=Math.sqrt(er);for(let i=0;i<60;i++){const m=(a+b)/2,q=K*Math.sqrt(er-m*m),y=q>=PI/2?1:q*Math.tan(q)-er*K*Math.sqrt(m*m-1);y>0?a=m:b=m}return (a+b)/2}
 /* loss of a matched Z0 microstrip line, dB per mm */
 function lineLoss(d){const ln=CM.line(d.z0,1,{f0:d.f0,er:d.er,h:d.h,dw:0,de:0}),S=CM.smat({n:2,ports:[0,1],el:[{a:0,b:1,s:ln}]},d.f0,{z0:ln.Zr,tan:d.tan,loss:true});return {W:ln.W,L4:ln.L,a:-CM.db(S[1][0])/ln.L}}
 return {taper,element,elAt,el,lags,weights,af2,power,direct,grating,maxScan,peak,lobes,tm0,lineLoss,c0,rad};
})();
if(typeof module!=='undefined')module.exports=ARRAYmath;

function ARRAYtab(H){
const {$,n,load,save,readouts,toLink}=H,M=ARRAYmath,PI=Math.PI,rad=M.rad,lg=x=>10*Math.log10(Math.max(x,1e-12));
const SUB={du8:{t:'RT/duroid 5880 · 0.787 mm',er:2.2,h:.787,tan:.0009},du:{t:'RT/duroid 5880 · 1.575 mm',er:2.2,h:1.575,tan:.0009},ro5:{t:'RO4003C · 0.508 mm',er:3.55,h:.508,tan:.0027},ro:{t:'RO4003C · 1.524 mm',er:3.55,h:1.524,tan:.0027},fr4:{t:'FR-4 · 1.6 mm',er:4.4,h:1.6,tan:.02}};
const D0={f0:10,er:2.2,h:.787,tan:.0009,W:0,z0:50},A0={nx:8,ny:8,dx:.5,dy:.5,th:30,ph:0,tp:'uni',sll:25,bits:0,df:0,ttd:false,off:[],arch:'act',pw:20,lps:3};
const LIM={f0:[.3,60],er:[1.05,13],h:[.05,6],tan:[0,.1],nx:[1,16],ny:[1,16],dx:[.2,2],dy:[.2,2],pw:[-30,70],lps:[0,20]},ELEM=['f0','er','h','tan'];
const S=load('mw15',{sub:'du8',k:'lin',sense:'R',view:'ph',d:{...D0},a:{...A0}});
S.d={...D0,...S.d};S.a={...A0,...S.a};if(!Array.isArray(S.a.off))S.a.off=[];
const mm=x=>n(x,x<10?2:1),neg=s=>String(s).replace('-','−'),deg=x=>neg(n(x,1))+'°';
$('array').innerHTML=`<style>
.arp{width:100%;display:block;height:clamp(240px,27vw,310px)}
.arl{width:100%;display:block;background:var(--pale);border-radius:12px}
.aruv{position:relative;width:100%;max-width:560px;aspect-ratio:1;margin:0 auto;touch-action:none;cursor:crosshair}.aruv canvas,.aruv svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.ar1,.ar2,.ar3{fill:none;stroke-width:2.4;stroke-linejoin:round}.ar1{stroke:var(--cob)}.ar2{stroke:var(--red);stroke-dasharray:8 5;stroke-width:1.8}.ar3{stroke:var(--mut);stroke-width:1.5;stroke-dasharray:3 4}
.ark{stroke:var(--mut);stroke-width:1.3}.arb{fill:color-mix(in srgb,var(--red) 11%,transparent)}
.arlg{display:flex;flex-wrap:wrap;gap:4px 18px;justify-content:center;font-size:14px;color:var(--mut);margin:6px 0 0}.arlg svg{width:26px;height:8px;vertical-align:middle;margin-right:6px;display:inline}
.arx{font:600 14px Inter,"IBM Plex Sans Thai",system-ui,sans-serif;fill:var(--ink)}.arx.m{font-weight:400;fill:var(--mut)}
.arh{font-size:19px;margin:22px 0 8px}.arh:first-child{margin-top:0}
.are{cursor:pointer}.are:hover rect{stroke:var(--red);stroke-width:2.5}
#array .read{display:flex;flex-wrap:wrap}#array .read div{flex:1 1 130px}#array input[aria-invalid=true]{border-color:var(--red)}
#array .bptb td:first-child{white-space:normal}#array .chk{margin:0}
#array .seg .btn{flex:1 1 130px}
</style>
<div class="wrap">
 <h2 style="font-size:clamp(24px,3vw,32px);margin-bottom:14px">ออกแบบสายอากาศเฟสอาร์เรย์จากแพตช์ <small>Phased-array antenna built from microstrip patches</small></h2>
 <div class="row"><button class="btn" id="ar-e1">8 × 8 · 10 GHz</button><button class="btn" id="ar-e2">1 × 8 · 2.4 GHz · FR-4</button><button class="btn" id="ar-e3">ดู grating lobe · d = 0.8λ</button><button class="btn" id="ar-e4">16 × 16 RHCP · 12 GHz</button><button class="btn" id="ar-imp">ใช้แพตช์จากแท็บ 12 · Use my patch from tab 12</button></div>
 <p class="note" id="ar-im" role="status" style="margin:-6px 0 12px"></p>
 <div class="tool">
 <div>
  <h3 class="arh">ลากเพื่อหันลำคลื่น <small>Drag to steer the beam: gain pattern seen from above the array</small></h3>
  <div class="aruv" id="ar-uv"><canvas id="ar-cv" width="180" height="180"></canvas><svg id="ar-us" role="img" aria-label="Array pattern in u-v space with the main beam and grating lobes marked"></svg></div>
  <p class="hint">กลางวงกลม = ตั้งฉากกับแผ่น · ขอบวงกลม = ขอบฟ้า <span class="en">Centre: broadside. Rim: horizon. Colour: 0 to −40 dB.</span></p>
  <h3 class="arh" id="ar-ct"></h3>
  <svg class="arp" id="ar-cut" role="img" aria-label="Pattern cut through the beam in dB against angle"></svg>
  <div class="arlg" id="ar-cl"></div>
  <h3 class="arh">อาร์เรย์ตามขนาดจริง <small>Array layout, to scale. Click a patch to switch it off</small></h3>
  <div class="row seg" id="ar-view" style="margin-bottom:10px"><button class="btn" data-v="ph">เฟส<span>Phase, degrees</span></button><button class="btn" data-v="am">ขนาด<span>Amplitude, dB</span></button></div>
  <svg class="arl" id="ar-lay" role="img" aria-label="Scaled array layout with the phase or amplitude of each patch"></svg>
  <div class="row" style="margin-top:10px"><button class="btn" id="ar-on">เปิดทุกตัว · All patches on</button><button class="btn" id="ar-copy">คัดลอกตาราง · Copy phases &amp; amplitudes</button><span id="ar-msg" class="note" role="status" style="margin:0;align-self:center"></span></div>
  <h3 class="arh">อัตราขยายเมื่อสแกน <small>Gain against scan angle in this plane</small></h3>
  <svg class="arp" id="ar-sc" role="img" aria-label="Gain in dBi against scan angle"></svg>
  <div class="arlg" id="ar-sl2"></div>
 </div>
 <div>
  <div class="verdict" id="ar-vd" role="status"></div>
  <div class="read" id="ar-r"></div>
  <fieldset>
   <legend>แพตช์และแผ่นวงจร <small>Patch element and substrate</small></legend>
   <label>ความถี่ f<sub>0</sub> (GHz)<input id="ar-f0" type="number" step="any" inputmode="decimal"></label>
   <label>โพลาไรซ์ <small>Polarization</small><select id="ar-pol"><option value="lin">Linear</option><option value="R">RHCP</option><option value="L">LHCP</option></select></label>
   <label>แผ่น <small>Material</small><select id="ar-sub">${Object.entries(SUB).map(([k,v])=>`<option value="${k}">${v.t}</option>`).join('')}<option value="own">กำหนดเอง · Custom</option></select></label>
   <label>ε<sub>r</sub><input id="ar-er" type="number" step="any" inputmode="decimal"></label>
   <label>h (mm)<input id="ar-h" type="number" step="any" inputmode="decimal"></label>
   <label>tan δ<input id="ar-tan" type="number" step="any" inputmode="decimal"></label>
  </fieldset>
  <p class="note" id="ar-pn" style="margin-top:-8px"></p>
  <fieldset style="grid-template-columns:repeat(2,minmax(0,1fr))">
   <legend>อาร์เรย์ <small>Array</small></legend>
   <label>N<sub>x</sub> <small>คอลัมน์ · columns</small><input id="ar-nx" type="number" min="1" max="16" step="1" inputmode="numeric"></label>
   <label>N<sub>y</sub> <small>แถว · rows</small><input id="ar-ny" type="number" min="1" max="16" step="1" inputmode="numeric"></label>
   <label>d<sub>x</sub> / λ<sub>0</sub><input id="ar-dx" type="number" step="0.05" inputmode="decimal"></label>
   <label>d<sub>y</sub> / λ<sub>0</sub><input id="ar-dy" type="number" step="0.05" inputmode="decimal"></label>
  </fieldset>
  <div class="row"><button class="btn" id="ar-fit">ตั้งระยะ d ให้พอดีกับมุมสแกน · Fit d to this scan angle</button></div>
  <fieldset style="display:block"><legend>ทิศลำคลื่น <small>Beam direction</small></legend>
   <label for="ar-th">มุมสแกน θ<sub>0</sub> <small>From broadside</small></label><div class="sl"><input id="ar-th" type="range" min="0" max="75" step="1"><output id="ar-tho"></output></div>
   <label for="ar-ph">มุม φ<sub>0</sub> <small>0° = ระนาบ E ของแพตช์เชิงเส้น · E-plane, 90° = H-plane</small></label><div class="sl"><input id="ar-ph" type="range" min="0" max="355" step="5"><output id="ar-pho"></output></div>
  </fieldset>
  <fieldset>
   <legend>น้ำหนักและตัวเลื่อนเฟส <small>Weights and phase shifters</small></legend>
   <label>ลด side lobe <small>Taper</small><select id="ar-tp"><option value="uni">Uniform</option><option value="dolph">Dolph–Chebyshev</option><option value="tay">Taylor</option></select></label>
   <label id="ar-sll-l">ระดับ side lobe<select id="ar-sll">${[20,25,30,35,40].map(v=>`<option value="${v}">−${v} dB</option>`).join('')}</select></label>
   <label>ตัวเลื่อนเฟส <small>Phase shifter</small><select id="ar-bits"><option value="0">Ideal</option>${[1,2,3,4,5,6].map(b=>`<option value="${b}">${b}-bit (${+(360/2**b).toFixed(2)}°)</option>`).join('')}</select></label>
  </fieldset>
  <label for="ar-df">ความถี่ใช้งาน <small>Operating frequency, weights kept as set at f<sub>0</sub></small></label><div class="sl"><input id="ar-df" type="range" min="-10" max="10" step="0.5"><output id="ar-dfo"></output></div>
  <div class="row"><label class="chk"><input type="checkbox" id="ar-ttd">ใช้ true time delay แทนตัวเลื่อนเฟส <small>True time delay: no beam squint</small></label></div>
  <fieldset>
   <legend>กำลังส่งและการป้อน <small>Transmit power and feed</small></legend>
   <label>โครงสร้าง <small>Architecture</small><select id="ar-arch"><option value="act">Active: one PA per patch</option><option value="pas">Passive: one PA, then the feed</option></select></label>
   <label><span id="ar-pwl"></span><input id="ar-pw" type="number" step="any" inputmode="decimal"></label>
   <label id="ar-lps-l">การสูญเสียตัวเลื่อนเฟส (dB) <small>Phase-shifter loss</small><input id="ar-lps" type="number" step="any" min="0" inputmode="decimal"></label>
  </fieldset>
  <div class="bptb" id="ar-tab" style="margin-bottom:10px"></div>
  <div class="row"><button class="btn pri" id="ar-use">ใช้อัตราขยายนี้ใน Link Budget · Use this gain in the link budget</button></div>
  <div class="concept">
   <h3>แนวคิด <small>Concept</small></h3>
   <p class="f">AF = Σ a<sub>mn</sub>·e<sup>j[k(m·d<sub>x</sub>·u + n·d<sub>y</sub>·v) + β<sub>mn</sub>]</sup>, &nbsp;β<sub>mn</sub> = −k(m·d<sub>x</sub>·u<sub>0</sub> + n·d<sub>y</sub>·v<sub>0</sub>)</p>
   <p class="f">u = sinθ·cosφ, &nbsp;v = sinθ·sinφ, &nbsp;d ≤ λ/(1 + sinθ<sub>max</sub>)</p>
   <p>แบบรูปรวม = แบบรูปของแพตช์ × array factor ตัวเลื่อนเฟสทำให้คลื่นจากทุกตัวตรงเฟสกันในทิศ θ<sub>0</sub>, φ<sub>0</sub> <span class="en">Total pattern = patch pattern × array factor. The phase shifters line up the waves from every patch in the direction θ<sub>0</sub>, φ<sub>0</sub>.</span></p>
   <p>ถ้า d กว้างเกินไป จะมีทิศอื่นที่ตรงเฟสด้วย คือ grating lobe <span class="en">If the patches are too far apart, a second direction is also in phase: a grating lobe, as strong as the patch pattern allows.</span></p>
   <p>สแกนออกห่างจากแนวตั้งฉาก อัตราขยายลดและลำคลื่นกว้างขึ้น <span class="en">Away from broadside the projected aperture shrinks as cosθ, so gain falls and the beam widens. A taper lowers the side lobes but costs gain and beamwidth. Coarse phase steps raise side lobes and shift the beam.</span></p>
   <p class="f">Beam squint: sinθ = (f<sub>0</sub>/f)·sinθ<sub>0</sub></p>
  </div>
  <p class="note" style="margin:12px 0 0">ไม่รวม mutual coupling ระหว่างแพตช์ ควรจำลองด้วย EM ก่อนทำจริง <span class="en">Every patch is given the same isolated two-slot pattern on a large ground plane. Mutual coupling, which changes the match with scan angle, is left out, so check the final design in EM. The feed loss counts 50 Ω line and phase shifters only.</span></p>
 </div>
 </div>
</div>`;

/* ---------- cached element data ---------- */
let eK='',E=null,lK='',st=null,R=null,LL=null;
const kind=()=>S.k==='lin'?'lin':S.k;
function calc(){
 const a=S.a,d={...S.d,kind:kind(),sense:S.sense,feed:'probe',model:'cav',xp:false,a:.635},l=M.c0/d.f0,k1=JSON.stringify(d);
 if(k1!==eK){eK=k1;E=M.element(d);LL=M.lineLoss(d);lK=''}
 const A={nx:a.nx,ny:a.ny,dx:a.dx*l,dy:a.dy*l,ax:M.taper(a.tp,a.nx,a.sll),ay:M.taper(a.tp,a.ny,a.sll),bits:a.bits,off:new Set(a.off),f0:d.f0,ttd:a.ttd},f=d.f0*(1+a.df/100),k2=[k1,f,A.nx,A.ny,A.dx,A.dy].join();
 if(k2!==lK){lK=k2;st=M.elAt(E,f);R=M.lags(st,A)}
 const u0=Math.sin(a.th*rad)*Math.cos(a.ph*rad),v0=Math.sin(a.th*rad)*Math.sin(a.ph*rad),w=M.weights(A,u0,v0,f),wi=M.weights({...A,off:new Set()},u0,v0,f,true);
 return {A,d,f,l,u0,v0,w,wi};
}
/* ---------- colours for the canvas, read again when the theme changes ---------- */
let pal=null;
function colours(){
 const p=document.createElement('i'),g=v=>{p.style.color=`var(${v})`;return getComputedStyle(p).color.match(/[\d.]+/g).slice(0,3).map(Number)};$('array').append(p);
 const bg=g('--pale'),co=g('--cob'),ink=g('--ink');p.remove();pal=[];
 for(let i=0;i<256;i++){const t=i/255,m=(a,b,s)=>a.map((x,j)=>x+(b[j]-x)*s);pal.push(t<.7?m(bg,co,t/.7):m(co,ink,(t-.7)/.3*.75))}
}
function map(c){
 const {A,w,u0,v0,f}=c,cv=$('ar-cv'),N=cv.width,ctx=cv.getContext('2d'),im=ctx.createImageData(N,N),P=new Float64Array(N*N);if(!pal)colours();let mx=0;
 const cr=new Float64Array(A.ny),ci=new Float64Array(A.ny);
 for(let i=0;i<N;i++){const u=((i+.5)/N*2-1)*1.04;if(Math.abs(u)>=1)continue;
  for(let n=0;n<A.ny;n++){const a=st.k*A.dx*u,cs=Math.cos(a),sn=Math.sin(a);let x=0,y=0;for(let m=A.nx-1;m>=0;m--){const t=x*cs-y*sn+w.re[m*A.ny+n];y=x*sn+y*cs+w.im[m*A.ny+n];x=t}cr[n]=x;ci[n]=y}
  for(let j=0;j<N;j++){const v=(1-(j+.5)/N*2)*1.04;if(u*u+v*v>=1)continue;const a=st.k*A.dy*v,cs=Math.cos(a),sn=Math.sin(a);let x=0,y=0;for(let n=A.ny-1;n>=0;n--){const t=x*cs-y*sn+cr[n];y=x*sn+y*cs+ci[n];x=t}
   const p=(x*x+y*y)*M.el(st,u,v).co;P[j*N+i]=p;if(p>mx)mx=p}}
 for(let q=0;q<N*N;q++)if(P[q]>0){const l=pal[Math.max(0,Math.min(255,Math.round((1+lg(P[q]/mx)/40)*255)))];im.data[4*q]=l[0];im.data[4*q+1]=l[1];im.data[4*q+2]=l[2];im.data[4*q+3]=255}
 ctx.putImageData(im,0,0);
 const W=$('ar-uv').clientWidth||400,r=W/2/1.04,X=u=>W/2+r*u,Y=v=>W/2-r*v,sv=$('ar-us');sv.setAttribute('viewBox',`0 0 ${W} ${W}`);
 let h=`<circle cx="${W/2}" cy="${W/2}" r="${r}" style="fill:none;stroke:var(--ink);stroke-width:1.6"/>`;
 for(const t of [30,60])h+=`<circle cx="${W/2}" cy="${W/2}" r="${r*Math.sin(t*rad)}" class="ar3"/><text class="tx" style="font-size:13px" x="${X(0)+4}" y="${Y(-Math.sin(t*rad))-5}">${t}°</text>`;
 h+=`<path class="ark" style="opacity:.45" d="M${X(-1)} ${Y(0)}H${X(1)}M${X(0)} ${Y(-1)}V${Y(1)}"/><text class="tx" x="${X(1)-10}" y="${Y(0)-8}" text-anchor="end">u (E)</text><text class="tx" x="${X(0)+8}" y="${Y(1)+22}">v (H)</text>`;
 for(const g of c.gl)h+=`<circle cx="${X(g.u)}" cy="${Y(g.v)}" r="13" style="fill:none;stroke:var(--red);stroke-width:2.5;stroke-dasharray:5 4"/><text class="tx" style="font-size:13px" x="${X(g.u)}" y="${Y(g.v)+(g.v>0?28:-18)}" text-anchor="middle">GL</text>`;
 h+=`<circle cx="${X(u0)}" cy="${Y(v0)}" r="13" style="fill:none;stroke:var(--red);stroke-width:3"/>`;
 sv.innerHTML=h;
}
function frame(id,xl,xr,xt,lo,hi,yt,unit,ux){
 const svg=$(id),W=svg.clientWidth,Ht=svg.clientHeight;if(!W)return null;svg.setAttribute('viewBox',`0 0 ${W} ${Ht}`);
 const x0=44,x1=W-14,y0=22,y1=Ht-28,X=t=>x0+(t-xl)/(xr-xl)*(x1-x0),Y=v=>y1-(Math.min(hi,Math.max(lo,v))-lo)/(hi-lo)*(y1-y0);
 let s=yt.map(v=>`<line class="ax" x1="${x0}" x2="${x1}" y1="${Y(v)}" y2="${Y(v)}"/><text class="lb" x="${x0-6}" y="${Y(v)+4}" text-anchor="end">${neg(v)}</text>`).join('')+`<text class="lb" x="${x0-6}" y="12" text-anchor="end">${unit}</text>`;
 for(const t of xt)s+=`<text class="lb" x="${X(t)}" y="${Ht-8}" text-anchor="${t===xr?'end':t===xl?'start':'middle'}">${neg(t)}${ux}</text>`;
 return {svg,s,X,Y,x0,x1,y0,y1};
}
const line=(F,P,k)=>`<path class="${k}" d="M${P.map(p=>F.X(p[0]).toFixed(1)+' '+F.Y(p[1]).toFixed(1)).join('L')}"/>`;
const key=(k,t)=>`<span><svg viewBox="0 0 26 8"><path class="${k}" d="M0 4H26"/></svg>${t}</span>`;
const pw=(c,w)=>{const cp=Math.cos(S.a.ph*rad),sp=Math.sin(S.a.ph*rad);return t=>{const s=Math.sin(t*rad);return M.el(st,s*cp,s*sp).co*M.af2(c.A,w,st.k,s*cp,s*sp)}};
function cut(c,L){
 const F=frame('ar-cut',-90,90,innerWidth<560?[-90,-45,0,45,90]:[-90,-60,-30,0,30,60,90],-50,0,[0,-10,-20,-30,-40,-50],'dB','°');if(!F)return;
 const cp=Math.cos(S.a.ph*rad),sp=Math.sin(S.a.ph*rad),fn=pw(c,c.w),fi=pw(c,c.wi),A=[],B=[],El=[],dirty=S.a.bits&&!S.a.ttd||S.a.off.length,e0=M.el(st,0,0).co,pi=Math.max(...Array.from({length:361},(_,i)=>fi(i/2-90)));
 for(let i=0;i<=720;i++){const t=i/4-90,s=Math.sin(t*rad);A.push([t,lg(fn(t)/L.pk)]);if(dirty)B.push([t,lg(fi(t)/pi)]);if(i%8===0)El.push([t,lg(M.el(st,s*cp,s*sp).co/e0)])}
 F.svg.innerHTML=F.s+`<line class="ark" x1="${F.X(S.a.th)}" x2="${F.X(S.a.th)}" y1="${F.y0}" y2="${F.y1}"/>`+line(F,El,'ar3')+(dirty?line(F,B,'ar2'):'')+line(F,A,'ar1');
 const p=S.a.ph%180;
 $('ar-ct').innerHTML=`ภาคตัดผ่านลำคลื่น φ = ${S.a.ph}° <small>Cut through the beam${p===0?S.k==='lin'?', E-plane':'':p===90?S.k==='lin'?', H-plane':'':''}, relative to its peak</small>`;
 $('ar-cl').innerHTML=key('ar1','อาร์เรย์ · array')+(dirty?key('ar2','ไม่มีความคลาดเคลื่อน · no phase steps or failures'):'')+key('ar3','แพตช์ตัวเดียว · single patch');
}
function scan(c,mx){
 const a=S.a,A={...c.A,off:new Set()},P=[],ph=a.ph*rad;
 for(let t=0;t<=75;t+=2.5){const u=Math.sin(t*rad)*Math.cos(ph),v=Math.sin(t*rad)*Math.sin(ph),w=M.weights(A,u,v,A.f0,true);P.push([t,lg(M.direct(A,w,c.s0,c.R0,u,v)*c.eta0)])}
 const hi=Math.ceil((Math.max(...P.map(p=>p[1]),c.G)+1)/5)*5,lo=hi-20,F=frame('ar-sc',0,75,[0,15,30,45,60,75],lo,hi,[0,5,10,15,20].map(v=>lo+v),S.k==='lin'?'dBi':'dBic','°');if(!F)return;
 const cs=P.map(p=>[p[0],P[0][1]+lg(Math.cos(p[0]*rad))]),gx=F.X(Math.max(0,mx));
 F.svg.innerHTML=(mx<75?`<rect class="arb" x="${gx}" y="${F.y0}" width="${F.x1-gx}" height="${F.y1-F.y0}"/>`:'')+F.s+line(F,cs,'ar3')+line(F,P,'ar1')+`<line class="ark" x1="${F.X(a.th)}" x2="${F.X(a.th)}" y1="${F.y0}" y2="${F.y1}"/><circle class="dot r" cx="${F.X(a.th)}" cy="${F.Y(c.G)}" r="6"/>`;
 $('ar-sl2').innerHTML=key('ar1','ออกแบบ, ที่ f₀ · as designed, at f₀')+key('ar3','cosθ')+'<span>จุดแดง = ค่าปัจจุบัน · red dot: now</span>'+(mx<75?'<span>พื้นแดง = มี grating lobe · red area: grating lobe</span>':'');
}
function layout(c){
 const {A,w}=c,svg=$('ar-lay'),VW=Math.max(320,Math.min(640,svg.clientWidth||600)),X=E.g.Lx,Y=E.g.Ly,wd=(A.nx-1)*A.dx+X,ht=(A.ny-1)*A.dy+Y,pd=Math.min(A.dx,A.dy)*.35;
 const k=Math.min((VW-32)/(wd+2*pd),420/(ht+2*pd),110/Math.max(X,Y)),ox=(VW-wd*k)/2,T=16+pd*k,HH=ht*k+2*T+46,oy=T+ht*k,q=E.g.cut,sz=Math.min(X*k/3.1,Y*k/1.5,15),am=S.view==='am';
 svg.setAttribute('viewBox',`0 0 ${VW} ${HH.toFixed(0)}`);let h=`<rect x="${(ox-pd*k).toFixed(1)}" y="16" width="${((wd+2*pd)*k).toFixed(1)}" height="${((ht+2*pd)*k).toFixed(1)}" style="fill:var(--bg);stroke:var(--line);stroke-width:1.5"/>`;
 for(let m=0;m<A.nx;m++)for(let j=0;j<A.ny;j++){
  const i=m*A.ny+j,x=ox+m*A.dx*k,y=oy-j*A.dy*k-Y*k,off=!w.am[i],p=((w.ph[i]/rad)%360+360)%360,pr=Math.round(p)%360,v=20*Math.log10(Math.max(w.am[i],1e-6)),t=am?Math.max(0,1+v/30):p/360,mix=Math.round(18+82*(am?t:1-Math.abs(2*t-1))),X2=X*k,Y2=Y*k,z=q*k,tx=off?'×':am?neg(n(v,Math.abs(v)<9.95?1:0)):pr;
  const pts=!q?[[0,0],[X2,0],[X2,Y2],[0,Y2]]:E.g.cutAt==='anti'?[[z,0],[X2,0],[X2,Y2-z],[X2-z,Y2],[0,Y2],[0,z]]:[[0,0],[X2-z,0],[X2,z],[X2,Y2],[z,Y2],[0,Y2-z]];
  h+=`<g class="are" data-i="${m*32+j}"><title>${off?'off':`${pr}°, ${neg(n(v,1))} dB`} · column ${m+1}, row ${j+1}</title><polygon points="${pts.map(r=>(x+r[0]).toFixed(1)+','+(y+r[1]).toFixed(1)).join(' ')}" style="stroke:var(--cob);stroke-width:1;fill:${off?'var(--bg);stroke:var(--red);stroke-dasharray:4 3':`color-mix(in srgb,var(--cob) ${mix}%,var(--bg))`}"/>${sz>=7.5||off?`<text x="${(x+X2/2).toFixed(1)}" y="${(y+Y2/2+sz*.36).toFixed(1)}" text-anchor="middle" style="font:600 ${Math.max(9,sz).toFixed(1)}px Inter,sans-serif;fill:${off?'var(--red)':mix>55?'var(--bg)':'var(--ink)'};pointer-events:none">${tx}</text>`:''}</g>`}
 h+=`<text class="arx" x="16" y="${HH-12}">${VW<430?'':'อาร์เรย์ · '}${mm(wd)} × ${mm(ht)} mm</text><text class="arx m" x="${VW-16}" y="${HH-12}" text-anchor="end">${am?'สีเข้ม = แรงกว่า · darker: stronger':'สีเข้มสุด = 180°'+(VW<430?'':' · darkest: 180°')}</text>`;
 svg.innerHTML=h;
}
/* ---------- main ---------- */
let last=null;
function ui(){
 const a=S.a,c=calc(),{A,d,f,u0,v0,w}=c,g=E.g,unit=S.k==='lin'?'dBi':'dBic',on=w.am.filter(x=>x>0).length,N=A.nx*A.ny;
 c.gl=M.grating(A,u0,v0,f);
 for(const b of $('ar-view').children)b.setAttribute('aria-pressed',b.dataset.v===S.view);
 $('ar-tho').textContent=a.th+'°';$('ar-pho').textContent=a.ph+'°';$('ar-dfo').textContent=n(f,f<10?3:2);$('ar-sll-l').hidden=a.tp==='uni';$('ar-lps-l').hidden=a.arch==='act';
 $('ar-pwl').innerHTML=a.arch==='act'?'กำลังต่อแพตช์ (dBm) <small>PA power per patch</small>':'กำลังรวม (dBm) <small>PA power, total</small>';
 /* losses */
 const cav=E.g.c,path=((A.nx-1)*A.dx+(A.ny-1)*A.dy)/2,Lf=LL.a*path+a.lps,pas=a.arch==='pas',eta=cav.eff*st.acc*(pas?10**(-Lf/10):1);
 c.s0=a.df?M.elAt(E,d.f0):st;c.R0=a.df?M.lags(c.s0,A):R;c.eta0=cav.eff*c.s0.acc*(pas?10**(-Lf/10):1);
 const Dr=on?lg(M.direct(A,w,st,R,u0,v0)):-Infinity,G=Dr+lg(eta);c.G=G;
 const L=M.lobes(pw(c,w),a.th,-90,90,.1),pk=M.peak(A,w,st,u0*(a.ttd?1:d.f0/f),v0*(a.ttd?1:d.f0/f)),pt=Math.asin(Math.min(1,Math.hypot(pk.u,pk.v)))/rad;
 const tr=pt*rad,pr=Math.atan2(pk.v,pk.u),r0=[pk.u,pk.v],o=M.lobes(t=>{const x=t*rad,U=r0[0]*Math.cos(x)-Math.sin(pr)*Math.sin(x),V=r0[1]*Math.cos(x)+Math.cos(pr)*Math.sin(x);return M.el(st,U,V).co*M.af2(A,w,st.k,U,V)},0,-89,89,.1);
 const fix=A.nx===1&&Math.abs(u0)>.05||A.ny===1&&Math.abs(v0)>.05;let sw=0,s2=0;for(const x of c.wi.am){sw+=x;s2+=x*x}const te=sw*sw/N/s2;let s2on=0;for(const x of w.am)s2on+=x*x;
 const Pt=pas?a.pw:a.pw+lg(s2on),EI=Pt+G,mx=M.maxScan(A,a.ph*rad),dn=M.direct(A,M.weights({...A,off:new Set()},0,0,d.f0,true),c.s0,c.R0,0,0);
 const uh=Math.hypot(u0,v0),bs=M.tm0(d.er,d.h,d.f0),ar=S.k==='lin'?null:(e=>e.Et?PATCHmath.pol(e.Et,e.Ep).ar:0)(M.el(st,u0,v0));
 last={c,G,Dr,EI,L,o};
 if(!on)$('ar-r').innerHTML='';else{
 const it=[[neg(n(G,1))+' '+unit,'อัตราขยาย','gain at θ<sub>0</sub>, φ<sub>0</sub>'],[neg(n(Dr,1))+' '+unit,'ไดเรกทิวิตี','directivity'],[L.bw?n(L.bw,1)+'°':'—','HPBW','ในระนาบสแกน · scan plane'],[o.bw?n(o.bw,1)+'°':'—','HPBW','ระนาบตั้งฉาก · other plane'],[L.sll===null?'—':neg(n(L.sll,1))+' dB',c.gl.length?'Side/grating lobe':'Side lobe','สูงสุดในภาคตัด · highest in cut'],[fix?'—':deg(pt),'ลำคลื่นชี้จริง','actual beam peak, θ'],[neg(n(Dr-lg(dn),1))+' dB','เทียบกับ θ = 0°','against design at broadside'],[neg(n(EI,1))+' dBm','EIRP',neg(n(EI-30,1))+' dBW']];
 if(ar!==null)it.push([n(ar,2)+' dB','AR','ในทิศลำคลื่น · in the beam']);
 if(a.df)it.push([n(st.acc*100,0)+'%','กำลังเข้าแพตช์','power accepted by a patch at this frequency']);
 readouts($('ar-r'),it)}
 $('ar-pn').innerHTML=`แพตช์ · Patch ${S.k==='lin'?'L × W':'L<sub>x</sub> × L<sub>y</sub>'} = ${mm(g.Lx)} × ${mm(g.Ly)} mm, η = ${n(cav.eff*100,0)}%, λ<sub>0</sub> = ${mm(c.l)} mm, d = ${mm(A.dx)} × ${mm(A.dy)} mm`;
 /* verdict */
 const gx=A.nx>1?A.dx-g.Lx:1e9,gy=A.ny>1?A.dy-g.Ly:1e9,gp=Math.min(gx,gy),vd=$('ar-vd');let ok=false,t='';
 const gd=c.gl.map(q=>`θ = ${n(Math.asin(Math.min(1,Math.hypot(q.u,q.v)))/rad,0)}°, φ = ${n((Math.atan2(q.v,q.u)/rad+360)%360,0)}°`);
 if(!(g.Lx>0&&g.Ly>0)||cav.hl>.08)t=`แผ่นหนาเกินไป (h = ${n(cav.hl,3)}λ<sub>0</sub>) · Substrate too thick for the patch formulas`;
 else if(!on)t='ปิดแพตช์ทุกตัวแล้ว · Every patch is off';
 else if(fix)t=`มีเพียงหนึ่ง${A.nx===1?'คอลัมน์':'แถว'} หันลำคลื่นในทิศนี้ไม่ได้ · ${N===1?'A single patch cannot steer its beam':`With one ${A.nx===1?'column':'row'}, the beam steers only along φ = ${A.nx===1?'90° or 270°':'0° or 180°'}`}`;
 else if(gp<=0)t=`แพตช์ซ้อนกัน เพิ่ม d${gx<gy?'<sub>x</sub>':'<sub>y</sub>'} หรือ ε<sub>r</sub> · Patches overlap by ${mm(-gp)} mm; increase the spacing or ε<sub>r</sub>`;
 else if(c.gl.length)t=`มี grating lobe ที่ ${gd.slice(0,2).join(' และ ')}${gd.length>2?` (+${gd.length-2})`:''} · Grating lobe. Reduce d to ${n(1/(1+uh)*.98,2)}λ<sub>0</sub> or scan less${mx>=0?` (up to ${n(mx,0)}° in this plane)`:''}`;
 else if(gp<d.h)t=`ช่องว่างระหว่างแพตช์เพียง ${mm(gp)} mm · The gap is less than the substrate height, so coupling will be strong; use a wider d or higher ε<sub>r</sub>`;
 else{ok=true;t=`ไม่มี grating lobe ${mx>=75?'ทุกมุมสแกนถึง 75°':`จนถึง ${n(mx,0)}°`} ในระนาบนี้ · No grating lobe for scans up to ${mx>=75?75:n(mx,0)}° in this plane`}
 vd.className='verdict '+(ok?'ok':'bad');vd.innerHTML=t;
 /* table */
 const be=x=>{const s=1/x-bs;return s>-1&&s<1?n(Math.asin(Math.abs(s))/rad,0)+'°':'—'},pow2=Number.isInteger(Math.log2(N)),wk=PATCHmath&&COUPmath.design('wil',{f0:d.f0,z0:d.z0,split:0,er:d.er,h:d.h,tan:d.tan,loss:false,dw:0,de:0});
 const st1=(s,v)=>neg(n(((-360*s*v)%360),1))+'°';
 $('ar-tab').innerHTML=`<table><tr><th>รายการ · Item</th><th>ค่า · Value</th></tr>${[
  ['Δφ ต่อคอลัมน์ <small>phase step per column (x)</small>',A.nx>1?st1(a.dx,u0):'—'],['Δφ ต่อแถว <small>phase step per row (y)</small>',A.ny>1?st1(a.dy,v0):'—'],
  ['ประสิทธิภาพ taper <small>taper efficiency</small>',`${n(te*100,0)}% (${neg(n(lg(te),1))} dB)`],
  ['กำลังส่งรวม <small>total transmit power</small>',`${n(Pt,1)} dBm`],
  [`ตัวแบ่ง Wilkinson <small>${pow2?`2-way, ${Math.log2(N)} ชั้น · levels`:'2-way tree; N is not a power of 2'}</small>`,pow2?N-1:'—'],
  ['กว้างสาย 50 / 70.7 Ω <small>line widths</small>',`${n(LL.W,2)} / ${n(wk.A.W,2)} mm`],
  ['λ<sub>g</sub>/4 ของสาย 70.7 Ω <small>length</small>',`${n(wk.A.L,2)} mm`],
  [`การสูญเสียในสายป้อน <small>feed line, ${mm(path)} mm</small>`,`${n(LL.a*path,2)} dB`],
  ['Scan blindness ในระนาบ E <small>estimate, TM<sub>0</sub> surface wave</small>',A.nx>1&&S.k==='lin'?be(a.dx):'—']
 ].map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>`;
 if(on){map(c);cut(c,L);scan(c,mx)}else{$('ar-cv').getContext('2d').clearRect(0,0,180,180);for(const q of ['ar-us','ar-cut','ar-sc'])$(q).innerHTML=''}
 layout(c);save('mw15',S);
}
let raf=0;const later=()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;ui()})};
function fill(){for(const k in LIM){$('ar-'+k).value=+(+(ELEM.includes(k)?S.d:S.a)[k]).toFixed(4);$('ar-'+k).removeAttribute('aria-invalid')}$('ar-sub').value=S.sub;$('ar-pol').value=S.k==='lin'?'lin':S.sense;for(const k of ['th','ph','tp','sll','bits','df','arch'])$('ar-'+k).value=S.a[k];$('ar-ttd').checked=S.a.ttd}
for(const k in LIM)$('ar-'+k).addEventListener('input',e=>{const t=e.target,v=k==='nx'||k==='ny'?Number(t.value):parseFloat(t.value);
 if(!(v>=LIM[k][0]&&v<=LIM[k][1])||(k==='nx'||k==='ny')&&!Number.isInteger(v)){t.setAttribute('aria-invalid','true');return}
 t.removeAttribute('aria-invalid');if(ELEM.includes(k)){S.d[k]=v;if(k!=='f0'){S.sub='own';$('ar-sub').value='own'}}else S.a[k]=v;if(k==='nx'||k==='ny')S.a.off=S.a.off.filter(i=>(i>>5)<S.a.nx&&(i&31)<S.a.ny);later()});
$('ar-sub').addEventListener('change',e=>{S.sub=e.target.value;const q=SUB[S.sub];if(q)Object.assign(S.d,{er:q.er,h:q.h,tan:q.tan});fill();ui()});
$('ar-pol').addEventListener('change',e=>{const v=e.target.value;if(v==='lin')S.k='lin';else{if(S.k==='lin')S.k='trunc';S.sense=v}ui()});
for(const k of ['th','ph','df'])$('ar-'+k).addEventListener('input',e=>{S.a[k]=+e.target.value;later()});
for(const k of ['tp','arch'])$('ar-'+k).addEventListener('change',e=>{S.a[k]=e.target.value;ui()});
for(const k of ['sll','bits'])$('ar-'+k).addEventListener('change',e=>{S.a[k]=+e.target.value;ui()});
$('ar-ttd').addEventListener('change',e=>{S.a.ttd=e.target.checked;ui()});
$('ar-view').addEventListener('click',e=>{const b=e.target.closest('button');if(b){S.view=b.dataset.v;ui()}});
{let on=false;const el=$('ar-uv'),mv=e=>{const b=el.getBoundingClientRect(),u=((e.clientX-b.left)/b.width*2-1)*1.04,v=(1-(e.clientY-b.top)/b.height*2)*1.04,r=Math.min(Math.sin(75*rad),Math.hypot(u,v));S.a.th=Math.round(Math.asin(r)/rad);if(S.a.th)S.a.ph=(Math.round(Math.atan2(v,u)/rad/5)*5+360)%360;$('ar-th').value=S.a.th;$('ar-ph').value=S.a.ph;later()};
 el.addEventListener('pointerdown',e=>{on=true;try{el.setPointerCapture(e.pointerId)}catch(_){}mv(e)});el.addEventListener('pointermove',e=>on&&mv(e));for(const q of ['pointerup','pointercancel'])el.addEventListener(q,()=>on=false)}
$('ar-lay').addEventListener('click',e=>{const g=e.target.closest('.are');if(!g)return;const i=+g.dataset.i,p=S.a.off.indexOf(i);if(p<0)S.a.off.push(i);else S.a.off.splice(p,1);ui()});
$('ar-on').addEventListener('click',()=>{S.a.off=[];ui()});
$('ar-fit').addEventListener('click',()=>{S.a.dx=S.a.dy=Math.floor(98/(1+Math.sin(S.a.th*rad)))/100;fill();ui()});
$('ar-use').addEventListener('click',()=>{if(last&&isFinite(last.G))toLink(last.G)});
$('ar-imp').addEventListener('click',()=>{const p=load('mw14',{}),q=p.d;if(!q){$('ar-im').textContent='ยังไม่มีแพตช์ในแท็บ 12 · No patch saved yet. Open tab 12 first.';return}
 if(!(q.f0>=LIM.f0[0]&&q.f0<=LIM.f0[1]&&q.er<=LIM.er[1]&&q.h<=LIM.h[1])){$('ar-im').textContent='แพตช์นี้อยู่นอกช่วงของแท็บนี้ · That patch is outside this tab’s limits.';return}
 for(const k of ['f0','er','h','tan','W','z0'])S.d[k]=q[k];S.k=p.k;S.sense=q.sense;S.sub=(Object.entries(SUB).find(([,s])=>s.er===q.er&&s.h===q.h&&s.tan===q.tan)||['own'])[0];fill();ui();$('ar-im').textContent=`ใช้แพตช์ ${q.f0} GHz จากแท็บ 12 แล้ว · Now using the ${q.f0} GHz patch from tab 12.`});
$('ar-copy').addEventListener('click',()=>{const {A,w,d}=last.c,o=[`Phased array\t${A.nx} x ${A.ny}`,`f0\t${d.f0} GHz`,`Spacing\t${n(A.dx,3)} x ${n(A.dy,3)} mm`,`Beam\ttheta ${S.a.th} deg, phi ${S.a.ph} deg`,`Gain\t${n(last.G,2)} ${S.k==='lin'?'dBi':'dBic'}`,'','column\trow\tphase (deg)\tamplitude (dB)'];
 for(let m=0;m<A.nx;m++)for(let j=0;j<A.ny;j++){const i=m*A.ny+j;o.push(`${m+1}\t${j+1}\t${w.am[i]?n(((w.ph[i]/rad)%360+360)%360,1):'off'}\t${w.am[i]?n(20*Math.log10(w.am[i]),2):'off'}`)}
 navigator.clipboard.writeText(o.join('\n')).then(()=>{$('ar-msg').textContent='คัดลอกแล้ว · Copied'},()=>{$('ar-msg').textContent='คัดลอกไม่ได้ · Copy blocked'})});
const EX={'ar-e1':['lin','du8',10,{}],'ar-e2':['lin','fr4',2.4,{nx:8,ny:1,th:20}],'ar-e3':['lin','du8',10,{dx:.8,dy:.8,th:40}],'ar-e4':['trunc','ro5',12,{nx:16,ny:16,th:45,ph:45,tp:'tay',sll:30,bits:5}]};
for(const id in EX)$(id).addEventListener('click',()=>{const [k,s,f,a]=EX[id],q=SUB[s];S.k=k;S.sense='R';S.sub=s;S.d={...D0,f0:f,er:q.er,h:q.h,tan:q.tan};S.a={...A0,off:[],...a};$('ar-im').textContent='';fill();ui()});
fill();
const theme=()=>{pal=null;if(!$('array').hidden)later()};
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',theme);
const themeMo=new MutationObserver(theme);themeMo.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
let w=0;const sizeRo=new ResizeObserver(()=>{const c=$('array').clientWidth;if(c&&c!==w){w=c;ui()}});sizeRo.observe($('array'));
return ui;
}
