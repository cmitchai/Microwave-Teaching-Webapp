/* Microstrip patch antenna tab of the Microwave teaching lab: linear, and circular polarization (CP).
   PATCHtab(H) fills <section id="patch"> and returns its redraw function. H holds helpers from index.html.
   The maths is in PATCHmath (no DOM), so it can be tested on its own. State is kept in localStorage under "mw14".
   Lengths in mm, frequency in GHz. Top view, wave travelling towards the viewer: x right, y up. The feed is at the left edge
   (lower-left corner for the diagonal feed). Kinds: lin, trunc (two cut corners), near (nearly square), dual (two feeds + 90° hybrid).
   The dual feed uses the branch-line coupler of COUPmath (coup.js), so load coup.js first. */
const PATCHmath=(()=>{
 const PI=Math.PI,c0=299.792458,E0=376.730313;
 const eeff=(W,d)=>(d.er+1)/2+(d.er-1)/2/Math.sqrt(1+12*d.h/W);
 const dL=(W,d)=>{const e=eeff(W,d),u=W/d.h;return .412*d.h*(e+.3)*(u+.264)/((e-.258)*(u+.8))};   /* Hammerstad */
 const fres=(L,W,d)=>c0/(2*(L+2*dL(W,d))*Math.sqrt(eeff(W,d)));                                    /* mode along L */
 const lenFor=(f,W,d)=>c0/(2*f*Math.sqrt(eeff(W,d)))-2*dL(W,d);
 const simp=(fn,a,b,N=200)=>{let s=0;for(let i=0;i<=N;i++)s+=fn(a+(b-a)*i/N)*(i===0||i===N?1:i%2?4:2);return s*(b-a)/N/3};
 const sinc=x=>Math.abs(x)<1e-9?1:Math.sin(x)/x;
 function J0(x){let s=0;for(let k=0;k<40;k++)s+=Math.cos(x*Math.sin((k+.5)*PI/40));return s/40}
 /* two radiating slots (Balanis sec. 14.2): edge resistance without conductor, dielectric or surface-wave loss */
 function slots(L,W,f){
  const k=2*PI*f/c0,g=t=>(Math.abs(Math.cos(t))<1e-9?k*W/2:Math.sin(k*W/2*Math.cos(t))/Math.cos(t))**2*Math.sin(t)**3;
  const G1=simp(g,0,PI)/(120*PI*PI),G12=simp(t=>g(t)*J0(k*L*Math.sin(t)),0,PI)/(120*PI*PI);
  return {G1,G12,R:1/(2*(G1+G12))};
 }
 /* cavity-model CAD formulas (Jackson et al.) for Q, efficiency, directivity and edge resistance; mode along L */
 function cavity(L,W,f,d){
  const k=2*PI*f/c0,hl=d.h*f/c0,n2=d.er,a2=-.16605,a4=.00761,c2=-.0914153,x=(k*W)**2,y=(k*L)**2;
  const p=1+a2/10*x+(a2*a2+2*a4)*3/560*x*x+c2/5*y+a2*c2/70*x*y,c1=1-1/n2+.4/n2/n2;
  const eh=1/(1+.75*PI*k*d.h/c1*(1-1/n2)**3),Rs=Math.sqrt(PI*f*1e9*4e-7*PI/5.8e7);
  const Qsp=3/16*d.er/(p*c1)*L/W/hl,Qsw=eh<1?Qsp*eh/(1-eh):Infinity,Qd=d.tan>0?1/d.tan:Infinity,Qc=PI*E0*hl/Rs;
  const Q=1/(1/Qsp+1/Qsw+1/Qd+1/Qc),t=k*d.h*Math.sqrt(n2),D=3/(p*c1)*d.er/(d.er+Math.tan(t)**2)*(Math.tan(t)/t)**2;
  return {Q,Qsp,Qsw,Qd,Qc,eff:Q/Qsp,D,R:4/PI*E0*L/W*hl*Q,hl};
 }
 const edge=(L,W,f,d)=>{const c=cavity(L,W,f,d);c.Rcav=c.R;c.sl=slots(L,W,f);if(d.model==='slot')c.R=c.sl.R;return c};
 /* d = {kind, f0, z0, er, h, tan, W (0 = automatic), sense: 'R'|'L', feed: 'probe'|'inset'|'qw', model: 'cav'|'slot', xp, a} */
 function design(d){
  const g={kind:d.kind},f0=d.f0;
  if(d.kind==='lin'){
   g.auto=c0/2/f0*Math.sqrt(2/(d.er+1));g.Ly=d.W>0?d.W:g.auto;g.Lx=lenFor(f0,g.Ly,d);g.cut=0;g.c=edge(g.Lx,g.Ly,f0,d);g.Rmax=g.c.R;
  }else{
   let L=lenFor(f0,c0/2/f0/Math.sqrt(d.er),d);for(let i=0;i<40;i++)L=lenFor(f0,L,d);
   g.Lx=g.Ly=L;g.cut=0;g.c=edge(L,L,f0,d);const Q=g.c.Q,r=Math.sqrt(1+1/Q);
   if(d.kind==='near'){           /* effective length ratio 1 + 1/Q; RHCP needs the shorter side along x for this feed corner */
    const s=d.sense==='R'?r:1/r;for(let i=0;i<60;i++){g.Lx=lenFor(f0*s,g.Ly,d);g.Ly=lenFor(f0/s,g.Lx,d)}
    g.Rmax=g.c.R;
   }else if(d.kind==='trunc'){    /* two corners with total area S/(2Q); each cut raises its diagonal mode by 2ΔS/S */
    for(let i=0;i<60;i++)L=lenFor(f0/r,L,d);g.Lx=g.Ly=L;g.cut=L/Math.sqrt(2*Q);g.cutAt=d.sense==='R'?'anti':'main'; /* main = upper right and lower left */
    g.Rmax=g.c.R/2;
   }else g.Rmax=g.c.R;
  }
  /* feed */
  g.feed=d.kind==='near'||d.kind==='dual'?'probe':d.feed;g.Zf=d.z0;
  g.ok=g.Rmax>=d.z0;
  if(g.feed==='qw'){g.t=0;g.ZT=Math.sqrt(g.Rmax*d.z0)}
  else g.t=g.ok?Math.acos(Math.sqrt(d.z0/g.Rmax))/PI:0;       /* distance from the edge, as a fraction of the length */
  g.x0=g.t*g.Lx;g.y0=g.t*g.Ly;
  g.Q=g.c.Q;
  if(d.kind==='dual')g.hyb=COUPmath.design('brl',{f0,z0:d.z0,split:0,er:d.er,h:d.h,tan:0,loss:false,dw:0,de:0});
  if(g.feed==='qw')g.line=COUPmath.line(g.ZT,1,{f0,er:d.er,h:d.h,dw:0,de:0});
  g.w50=COUPmath.wh(d.z0,d.er)*d.h;g.nw=g.w50+Math.min(g.w50,d.h);                       /* feed line and notch width */
  return g;
 }
 /* resonances of the built antenna: b = {dl: length error in mm, de: permittivity error in %} */
 function modes(g,d,b={dl:0,de:0}){
  const e={...d,er:d.er*(1+b.de/100)},Lx=g.Lx+b.dl,Ly=g.Ly+b.dl;
  if(g.kind==='lin')return [fres(Lx,Ly,e)];
  if(g.kind==='trunc'){const f=fres(Lx,Ly,e);return [f*(1+2*g.cut*g.cut/Lx/Ly),f]}           /* [cut diagonal, uncut diagonal] */
  return [fres(Lx,Ly,e),fres(Ly,Lx,e)];                                                      /* [x mode, y mode] */
 }
 const cx=(re,im=0)=>({re,im}),add=(a,b)=>cx(a.re+b.re,a.im+b.im),mul=(a,b)=>cx(a.re*b.re-a.im*b.im,a.re*b.im+a.im*b.re),scl=(a,k)=>cx(a.re*k,a.im*k),inv=a=>{const m=a.re*a.re+a.im*a.im;return cx(a.re/m,-a.im/m)},div=(a,b)=>mul(a,inv(b)),abs=a=>Math.hypot(a.re,a.im);
 const gam=(Z,z0)=>div(cx(Z.re-z0,Z.im),cx(Z.re+z0,Z.im));
 const probeX=(d,f)=>{const k=2*PI*f/c0;return E0/2/PI*k*d.h*(Math.log(2/(Math.sqrt(d.er)*k*d.a))-.577216)};
 /* response at f: input impedance Z, reflection G, field amplitudes Ex and Ey, and AR in dB (signed sense) */
 function at(g,d,m,f){
  const res=(fm)=>inv(cx(1,g.Q*(f/fm-fm/f))),k=Math.cos(PI*g.t)**2,R=g.c.R*k,xp=g.feed==='probe'&&d.xp?probeX(d,f):0;let Z,G,Ex,Ey=cx(0),acc=null;
  if(g.kind==='dual'){
   const Zx=add(scl(res(m[0]),R),cx(0,xp)),Zy=add(scl(res(m[1]),R),cx(0,xp)),gx=gam(Zx,d.z0),gy=gam(Zy,d.z0);
   const S=COUPmath.smat(g.hyb,f,{f0:d.f0,z0:d.z0,loss:false,tan:0}).map(r=>r.map(z=>cx(z[0],z[1])));
   const p=d.sense==='R'?1:2,q=3-p,g2=[0,0,0];g2[p]=gx;g2[q]=gy;                              /* hybrid port p feeds x */
   /* waves into ports 2, 3: a_i = Γ_i b_i, b_i = S_i1 + Σ S_ij a_j */
   const A=add(cx(1),scl(mul(S[1][1],g2[1]),-1)),B=scl(mul(S[1][2],g2[2]),-1),C=scl(mul(S[2][1],g2[1]),-1),D=add(cx(1),scl(mul(S[2][2],g2[2]),-1)),dt=inv(add(mul(A,D),scl(mul(B,C),-1)));
   const b=[0,mul(dt,add(mul(D,S[1][0]),scl(mul(B,S[2][0]),-1))),mul(dt,add(mul(A,S[2][0]),scl(mul(C,S[1][0]),-1)))];
   G=add(S[0][0],add(mul(S[0][1],mul(g2[1],b[1])),mul(S[0][2],mul(g2[2],b[2]))));
   const pw=(b,z,fm)=>mul(mul(b,scl(inv(add(z,cx(d.z0))),2*d.z0)),div(res(fm),add(scl(res(fm),1),cx(0,xp/R)))); /* gap voltage */
   Ex=pw(b[p],Zx,m[0]);Ey=pw(b[q],Zy,m[1]);acc=abs(b[1])**2*(1-abs(g2[1])**2)+abs(b[2])**2*(1-abs(g2[2])**2);
   Z=scl(div(add(cx(1),G),add(cx(1),scl(G,-1))),d.z0);
  }else{
   if(g.kind==='lin'){Z=scl(res(m[0]),R);Ex=res(m[0])}
   else if(g.kind==='near'){Ex=res(m[0]);Ey=res(m[1]);Z=scl(add(Ex,Ey),R)}
   else{const c=res(m[0]),u=res(m[1]),s=g.cutAt==='main'?1:-1;Z=scl(add(c,u),R/2);Ex=scl(add(c,u),.5);Ey=scl(add(c,scl(u,-1)),.5*s)} /* cut diagonal is (1, s) */
   if(g.feed==='qw'){const t=Math.tan(PI/2*f/d.f0),T=g.ZT;Z=scl(div(add(Z,cx(0,T*t)),add(cx(T),mul(Z,cx(0,t)))),T)}
   Z=add(Z,cx(0,xp));G=gam(Z,d.z0);
  }
  return {Z,G,Ex,Ey,acc:acc===null?1-abs(G)**2:acc,...pol(Ex,Ey)}; /* acc = share of the input power that enters the patch */
 }
 /* polarization: right-hand and left-hand parts (IEEE), axial ratio in dB, tilt of the major axis */
 function pol(Ex,Ey){
  const jy=cx(-Ey.im,Ey.re),r=abs(add(Ex,jy)),l=abs(add(Ex,scl(jy,-1))),q=Math.abs(r-l)/(r+l);
  const tilt=.5*Math.atan2(2*(Ex.re*Ey.re+Ex.im*Ey.im),abs(Ex)**2-abs(Ey)**2);
  return {er:r,el:l,ar:q<1e-4?80:-20*Math.log10(q),tilt};
 }
 const db=x=>20*Math.log10(Math.max(x,1e-6));
 /* contiguous band around the best point near f0 where test(f) holds: [lo, hi, %] */
 function band(test,f0,span=.5){
  let c=null;for(let i=0;i<=400&&c===null;i++){const x=(i%2?-1:1)*Math.ceil(i/2)*2.5e-4;if(test(f0*(1+x)))c=1+x}
  if(c===null)return null;
  const e=sg=>{let a=c,b=c;for(let i=1;i<=1000;i++){b=c+sg*i*span/1000;if(!test(f0*b))break;a=b;if(i===1000)return a}for(let i=0;i<24;i++){const m=(a+b)/2;test(f0*m)?a=m:b=m}return a};
  const lo=e(-1),hi=e(1);return [lo*f0,hi*f0,(hi-lo)*100];
 }
 const bands=(g,d,m,rl)=>({s:band(f=>at(g,d,m,f).acc>=1-10**(-rl/10),d.f0),a:g.kind==='lin'?null:band(f=>at(g,d,m,f).ar<=3,d.f0)});
 /* patterns from two slots on an infinite ground plane: E-plane and H-plane, field, 1 at broadside */
 const FE=(t,L,f,h)=>{const k=2*PI*f/c0,s=Math.sin(t);return Math.cos(k*L/2*s)*sinc(k*h/2*s)};
 const FH=(t,W,f)=>{const k=2*PI*f/c0;return Math.cos(t)*sinc(k*W/2*Math.sin(t))};
 const hpbw=F=>{let a=0,b=PI/2;if(Math.abs(F(b))>Math.SQRT1_2)return 180;for(let i=0;i<40;i++){const m=(a+b)/2;Math.abs(F(m))>Math.SQRT1_2?a=m:b=m}return 2*a*180/PI};
 return {eeff,dL,fres,lenFor,slots,cavity,design,modes,at,pol,bands,band,db,abs,FE,FH,hpbw,probeX,c0};
})();
if(typeof module!=='undefined')module.exports=PATCHmath;

function PATCHtab(H){
const {$,n,load,save,readouts,grid}=H,M=PATCHmath,PI=Math.PI;
const KN={lin:['โพลาไรซ์เชิงเส้น','Linear'],trunc:['CP · ตัดมุม','Truncated corners, one feed'],near:['CP · เกือบจัตุรัส','Nearly square, diagonal feed'],dual:['CP · ป้อนสองจุด','Two feeds + 90° hybrid']};
const SUB={fr4:{t:'FR-4 · 1.6 mm',er:4.4,h:1.6,tan:.02},ro:{t:'RO4003C · 1.524 mm',er:3.55,h:1.524,tan:.0027},du:{t:'RT/duroid 5880 · 1.575 mm',er:2.2,h:1.575,tan:.0009},tmm:{t:'TMM10i · 3.175 mm',er:9.8,h:3.175,tan:.002}};
const D0={f0:2.4,z0:50,er:4.4,h:1.6,tan:.02,W:0,sense:'R',feed:'inset',model:'cav',xp:false,a:.635,dl:0,de:0};
const LIM={f0:[.1,60],z0:[20,150],er:[1.05,16],h:[.05,10],tan:[0,.1],W:[.1,2000],dl:[-1,1],de:[-10,10]};
const S=load('mw14',{k:'lin',sub:'fr4',rl:10,u:0,d:{...D0}});
if(!KN[S.k])S.k='lin';S.d={...D0,...S.d};
const mm=x=>n(x,x<10?2:1),neg=s=>String(s).replace('-','−'),lg=x=>10*Math.log10(x);
$('patch').innerHTML=`<style>
.ptp{width:100%;display:block;height:clamp(230px,26vw,290px);touch-action:pan-y;cursor:ew-resize}
.ptl{width:100%;display:block;background:var(--pale);border-radius:12px}
.pt1,.pt2,.pt3{fill:none;stroke-width:2.6;stroke-linejoin:round}.pt1{stroke:var(--cob)}.pt2{stroke:var(--red);stroke-dasharray:9 5}.pt3{stroke:var(--mut);stroke-width:1.5;stroke-dasharray:3 4}
.ptb{fill:color-mix(in srgb,var(--cob) 9%,transparent)}.ptm{stroke:var(--mut);stroke-width:1.4}
.ptg{fill:var(--bg);stroke:var(--line);stroke-width:1.5}.ptc{fill:var(--cob)}.ptf{fill:var(--mut)}.ptq{fill:var(--ok)}
.ptd{stroke:var(--ink);stroke-width:1.3;fill:none}
.ptx{font:600 14px Inter,"IBM Plex Sans Thai",system-ui,sans-serif;fill:var(--ink)}.ptx.m{font-weight:400;fill:var(--mut)}.ptx.w{fill:var(--bg)}
.pth{font-size:19px;margin:22px 0 8px}.pth:first-child{margin-top:0}
.pt2c{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px;align-items:start}@media(max-width:560px){.pt2c{grid-template-columns:minmax(0,1fr)}}
.pt2c h4{margin:0 0 6px;font-size:15px;font-weight:600}.pt2c svg{width:100%;display:block;max-width:420px;margin:0 auto}
.ptlg{display:flex;flex-wrap:wrap;gap:4px 18px;justify-content:center;font-size:14px;color:var(--mut);margin:6px 0 0}.ptlg svg{width:26px;height:8px;vertical-align:middle;margin-right:6px;display:inline}
#patch .read{display:flex;flex-wrap:wrap}#patch .read div{flex:1 1 130px}
#patch .seg .btn{flex:1 1 150px}#patch .seg{margin-bottom:22px}#patch input[aria-invalid=true]{border-color:var(--red)}
#patch .bptb td:first-child{white-space:normal}#patch .bptb tr.on td{background:var(--pale);font-weight:600}
@media(max-width:560px){#patch .bptb table{font-size:13px}#patch .bptb th,#patch .bptb td{padding:6px 5px}#patch .bptb th{white-space:normal}}
</style>
<div class="wrap">
 <h2 style="font-size:clamp(24px,3vw,32px);margin-bottom:14px">ออกแบบสายอากาศแพตช์ไมโครสตริป <small>Microstrip patch antenna, linear &amp; circular polarization</small></h2>
 <div class="row seg" id="pt-seg">${Object.entries(KN).map(([k,v])=>`<button class="btn" data-k="${k}">${v[0]}<span>${v[1]}</span></button>`).join('')}</div>
 <div class="tool">
 <div>
  <h3 class="pth">ลายวงจรตามขนาดจริง <small>Top view, drawn to scale</small></h3>
  <svg class="ptl" id="pt-lay" role="img" aria-label="Scaled top view of the patch, its feed and the ground plane"></svg>
  <h3 class="pth">ขนาดสำหรับทำแผ่นวงจร <small>Dimensions</small></h3>
  <div class="bptb" id="pt-tab" style="margin-bottom:10px"></div>
  <div class="row"><button class="btn" id="pt-copy">คัดลอกตาราง · Copy table</button><span id="pt-msg" class="note" role="status" style="margin:0;align-self:center"></span></div>
  <h3 class="pth">การสะท้อนตามความถี่ <small>Reflection |S<sub>11</sub>| vs frequency</small></h3>
  <svg class="ptp" id="pt-p1" role="img" aria-label="S11 in dB against frequency"></svg>
  <p class="hint" id="pt-h1"></p>
  <h3 class="pth" id="pt-t2"></h3>
  <svg class="ptp" id="pt-p2" role="img" aria-label="Axial ratio, or input impedance, against frequency"></svg>
  <div class="ptlg" id="pt-l2"></div>
  <div class="pt2c" style="margin-top:22px">
   <div><h4>S<sub>11</sub> บนสมิธชาร์ต <small>on the Smith chart</small></h4><svg id="pt-sm" role="img" aria-label="S11 locus on the Smith chart"></svg></div>
   <div><h4>แบบรูปการแผ่พลังงาน <small id="pt-tp"></small></h4><svg id="pt-pat" role="img" aria-label="Radiation pattern above the ground plane in dB"></svg><div class="ptlg" id="pt-lp"></div></div>
  </div>
  <div id="pt-ew"><h3 class="pth">ปลายเวกเตอร์สนามไฟฟ้า <small>E-field tip at the marker, wave coming towards you</small></h3>
  <svg class="ptl" id="pt-ell" role="img" aria-label="Polarization ellipse with rotation direction"></svg></div>
 </div>
 <div>
  <fieldset>
   <legend>ข้อกำหนด <small>Specification</small></legend>
   <label>ความถี่ f<sub>0</sub> (GHz)<input id="pt-f0" type="number" step="any" inputmode="decimal"></label>
   <label>Z<sub>0</sub> (Ω)<input id="pt-z0" type="number" step="any" inputmode="decimal"></label>
   <label>เกณฑ์ RL<select id="pt-rl"><option value="10">10 dB</option><option value="15">15 dB</option><option value="20">20 dB</option></select></label>
   <label id="pt-sensel">ทิศหมุน <small>Sense</small><select id="pt-sense"><option value="R">RHCP</option><option value="L">LHCP</option></select></label>
   <label id="pt-Wl">W (mm) <small>ว่าง = auto</small><input id="pt-W" type="number" step="any" inputmode="decimal"></label>
  </fieldset>
  <div class="row" style="margin-bottom:18px"><button class="btn" id="pt-e1">2.4 GHz เชิงเส้น · FR-4</button><button class="btn" id="pt-e2">แล็บ Week 10 · GNSS L1 RHCP</button><button class="btn" id="pt-e3">Balanis 14.1–14.2 · 10 GHz</button></div>
  <fieldset>
   <legend>แผ่นวงจร <small>Substrate</small></legend>
   <label>ชนิด <small>Material</small><select id="pt-sub">${Object.entries(SUB).map(([k,v])=>`<option value="${k}">${v.t}</option>`).join('')}<option value="own">กำหนดเอง · Custom</option></select></label>
   <label>ε<sub>r</sub><input id="pt-er" type="number" step="any" inputmode="decimal"></label>
   <label>h (mm)<input id="pt-h" type="number" step="any" inputmode="decimal"></label>
   <label>tan δ<input id="pt-tan" type="number" step="any" inputmode="decimal"></label>
  </fieldset>
  <fieldset>
   <legend>การป้อนสัญญาณ <small>Feed</small></legend>
   <label id="pt-feedl">ชนิด <small>Type</small><select id="pt-feed"><option value="inset">Inset microstrip line</option><option value="probe">Coaxial probe</option><option value="qw">λ/4 transformer at the edge</option></select></label>
   <label>สูตรความต้านทานขอบ <small>Edge resistance</small><select id="pt-model"><option value="cav">Cavity, with losses</option><option value="slot">Balanis two-slot, lossless</option></select></label>
  </fieldset>
  <div class="row" id="pt-xpl"><label class="chk"><input type="checkbox" id="pt-xp">รวมความเหนี่ยวนำของโพรบ <small>Include probe inductance (Ø 1.27 mm pin)</small></label></div>
  <div class="verdict" id="pt-vd"></div>
  <label for="pt-u">ความถี่ที่อ่านค่า (GHz) <small>Marker frequency</small></label><div class="sl"><input id="pt-u" type="range" min="-1" max="1" step="0.005"><output id="pt-uo"></output></div>
  <div class="read" id="pt-r"></div>
  <fieldset style="margin-top:20px">
   <legend>ถ้าทำจริงแล้วคลาดเคลื่อน <small>What if fabrication is off?</small></legend>
   <label>Δε<sub>r</sub> (%) <small>Substrate error</small><input id="pt-de" type="number" step="1" inputmode="decimal"></label>
   <label>ΔL (mm) <small>Etching error</small><input id="pt-dl" type="number" step="0.05" inputmode="decimal"></label>
  </fieldset>
  <p class="note" id="pt-wn"></p>
  <h3 class="pth" id="pt-ct"></h3>
  <div class="bptb" id="pt-cmp"></div>
  <div class="concept" data-c="lin">
   <h3>แนวคิด <small>Concept</small></h3>
   <p class="f">W = (λ<sub>0</sub>/2)·√(2/(ε<sub>r</sub> + 1)), &nbsp;L = λ<sub>0</sub>/(2√ε<sub>eff</sub>) − 2ΔL</p>
   <p class="f">R<sub>in</sub>(x<sub>0</sub>) = R<sub>edge</sub>·cos²(πx<sub>0</sub>/L), &nbsp;BW (VSWR ≤ 2) ≈ 1/(√2·Q)</p>
   <p>แพตช์คือเรโซเนเตอร์ยาวประมาณครึ่งคลื่น สนามที่ล้นออกขอบทั้งสองด้านทำตัวเหมือนช่องแผ่คลื่น (slot) สองช่องที่เฟสตรงกัน สนาม E จึงชี้ตามแนว L ความต้านทานสูงสุดที่ขอบและเป็นศูนย์ที่กึ่งกลาง จึงเลื่อนจุดป้อนเข้าไปจนได้ 50 Ω <span class="en">The patch is a half-wave resonator. Fringing fields at the two ends act as two in-phase slots, so E points along L. Resistance is highest at the edge and zero in the middle, so move the feed inwards until it reads Z<sub>0</sub>. A thicker, lower-ε<sub>r</sub> substrate lowers Q and widens the band.</span></p>
  </div>
  <div class="concept" data-c="trunc">
   <h3>แนวคิด <small>Concept</small></h3>
   <p class="f">ΔS/S = 1/(2Q) &nbsp;→&nbsp; c = L/√(2Q), &nbsp;AR ≤ 3 dB: BW ≈ 0.35/Q</p>
   <p>แพตช์จัตุรัสมีสองโหมดตามแนวทแยงที่ความถี่เท่ากัน การตัดมุมคู่ตรงข้าม (พื้นที่รวม ΔS) ทำให้โหมดตามแนวที่ตัดมีความถี่สูงขึ้น ที่ f<sub>0</sub> โหมดหนึ่งเฟส +45° อีกโหมด −45° ขนาดเท่ากัน จึงได้โพลาไรซ์วงกลมจากจุดป้อนเดียว <span class="en">Cutting two opposite corners (total area ΔS) raises the resonance of the diagonal mode that ends there. At f<sub>0</sub>, midway between the modes, they have equal size and phases of ±45°, which gives CP from one feed. Seen from above with the feed on the left, cutting upper left and lower right gives RHCP; the other pair gives LHCP. The feed excites each mode at half strength, so the edge resistance is half that of the square patch.</span></p>
  </div>
  <div class="concept" data-c="near">
   <h3>แนวคิด <small>Concept</small></h3>
   <p class="f">L<sub>long</sub>/L<sub>short</sub> ≈ 1 + 1/Q, &nbsp;f<sub>1</sub> = f<sub>0</sub>/√(1 + 1/Q), &nbsp;f<sub>2</sub> = f<sub>0</sub>·√(1 + 1/Q)</p>
   <p>ป้อนบนเส้นทแยงเพื่อกระตุ้นโหมดแนว x และ y เท่ากัน ด้านที่ยาวกว่าเรโซแนนซ์ต่ำกว่า จึงล้าหลัง 45° ที่ f<sub>0</sub> ส่วนด้านสั้นนำ 45° รวมต่างกัน 90° <span class="en">A feed on the diagonal excites the x and y modes equally. At f<sub>0</sub> the longer side lags by 45° and the shorter side leads by 45°, 90° in total. With the feed in the lower left, a shorter side along x gives RHCP. Moving the feed to the other diagonal reverses the sense.</span></p>
  </div>
  <div class="concept" data-c="dual">
   <h3>แนวคิด <small>Concept</small></h3>
   <p class="f">E<sub>y</sub> = −j·E<sub>x</sub> → RHCP, &nbsp;E<sub>y</sub> = +j·E<sub>x</sub> → LHCP</p>
   <p>แพตช์จัตุรัสป้อนสองจุดด้วยขนาดเท่ากันและเฟสต่างกัน 90° จาก<a href="#coup" style="color:var(--cob)">คัปเปลอร์บรานช์ไลน์ในแท็บ 3</a> ช่วงความถี่ของ AR จึงกว้างกว่าแบบป้อนจุดเดียวมาก <span class="en">A square patch is fed at two points with equal power and 90° between them by a branch-line hybrid (tab 3). The hybrid sets the axial ratio, so it stays low over a much wider band. |S<sub>11</sub>| also stays low off resonance, but only because the reflected power goes to the 50 Ω load on the isolated port. Power into the patch is the figure to watch.</span></p>
  </div>
  <p class="note" style="margin:12px 0 0">ใช้แบบจำลองสายส่งและคาวิตี้ เหมาะกับแผ่นบาง (h ≲ 0.05λ<sub>0</sub>) และแผ่นกราวด์ใหญ่ ควรปรับละเอียดด้วย EM เช่น ADS Momentum ก่อนทำแผ่นจริง <span class="en">Transmission-line and cavity models for thin substrates over a large ground plane. The notch, line bends, coupling between the two feeds and hybrid loss are not modelled; tune the design in EM, such as ADS Momentum, before etching.</span></p>
 </div>
 </div>
</div>`;

const own=(d,k)=>({...d,kind:k});
const cuts=g=>{const c=g.cut,X=g.Lx,Y=g.Ly,a=g.cutAt;   /* polygon, y up, clockwise from lower left */
 if(!c)return [[0,0],[0,Y],[X,Y],[X,0]];
 return a==='main'?[[c,0],[0,c],[0,Y],[X-c,Y],[X,Y-c],[X,0]]:[[0,0],[0,Y-c],[c,Y],[X,Y],[X,c],[X-c,0]]};

/* ---------- top view ---------- */
function layout(g,d){
 const svg=$('pt-lay'),VW=Math.max(330,Math.min(620,svg.clientWidth||600)),X=g.Lx,Y=g.Ly,line=g.feed!=='probe',mg=Math.max(3*d.h,.12*X);
 const stub=g.feed==='qw'?g.line.L+.3*X:line?.35*X:0,x0=-Math.max(mg,stub),x1=X+mg,y0=-mg,y1=Y+mg;
 const L=16,R=78,T=20,B=80,k=Math.min((VW-L-R)/(x1-x0),330/(y1-y0)),HH=(y1-y0)*k+T+B,ox=L+(VW-L-R-(x1-x0)*k)/2-x0*k,px=x=>+(ox+x*k).toFixed(1),py=y=>+(T+(y1-y)*k).toFixed(1);
 svg.setAttribute('viewBox',`0 0 ${VW} ${HH.toFixed(0)}`);
 const box=(a,b,c,e,cl)=>`<rect class="${cl}" x="${px(a)}" y="${py(e)}" width="${((c-a)*k).toFixed(1)}" height="${((e-b)*k).toFixed(1)}"/>`;
 let h=box(x0,y0,x1,y1,'ptg')+`<polygon class="ptc" points="${cuts(g).map(p=>px(p[0])+','+py(p[1])).join(' ')}"/>`;
 const w=g.w50,ym=Y/2;
 if(g.feed==='inset'){if(g.x0>0)h+=box(-.02,ym-g.nw/2,g.x0,ym+g.nw/2,'ptg').replace('ptg"','ptg" style="stroke:none"');h+=box(x0,ym-w/2,g.x0+.02,ym+w/2,'ptc')}
 if(g.feed==='qw'){h+=box(x0,ym-w/2,-g.line.L,ym+w/2,'ptf')+box(-g.line.L,ym-g.line.W/2,0,ym+g.line.W/2,'ptq');h+=`<text class="ptx" x="${px(-g.line.L/2)}" y="${py(ym+Math.max(w,g.line.W)/2)-10}" text-anchor="middle">${n(g.ZT,1)} Ω</text>`}
 const dot=(x,y,t,an,dx,dy)=>`<circle cx="${px(x)}" cy="${py(y)}" r="6" style="fill:var(--bg);stroke:var(--red);stroke-width:3"/>`+(t?`<text class="ptx w" x="${px(x)+dx}" y="${py(y)+dy}" text-anchor="${an}">${t}</text>`:'');
 if(g.feed==='probe'){
  if(g.kind==='near')h+=`<path d="M${px(0)} ${py(0)}L${px(X)} ${py(Y)}" style="stroke:var(--bg);stroke-width:1.3;stroke-dasharray:4 5;opacity:.7"/>`+dot(g.x0,g.y0,'50 Ω'.replace('50',n(d.z0,0)),'start',12,18);
  else if(g.kind==='dual'){const r=d.sense==='R';h+=dot(g.x0,ym,r?'0°':'−90°','start',12,5)+dot(X/2,g.y0,r?'−90°':'0°','start',12,5)}
  else h+=dot(g.x0,ym,n(d.z0,0)+' Ω','start',12,5);
 }else if(g.feed==='inset'&&g.x0>0)h+=`<text class="ptx w" x="${px(g.x0)+8}" y="${py(ym)+5}">${n(d.z0,0)} Ω</text>`;
 /* dimensions */
 const yb=py(y0)+18,xr=px(x1)+12,tk=5;
 h+=`<path class="ptd" d="M${px(0)} ${yb-tk}v${2*tk}M${px(0)} ${yb}H${px(X)}M${px(X)} ${yb-tk}v${2*tk}"/><text class="ptx" x="${px(X/2)}" y="${yb+18}" text-anchor="middle">${g.kind==='lin'?'L':'L<tspan baseline-shift="sub" font-size="10">x</tspan>'} = ${mm(X)} mm</text>`;
 h+=`<path class="ptd" d="M${xr-tk} ${py(0)}h${2*tk}M${xr} ${py(0)}V${py(Y)}M${xr-tk} ${py(Y)}h${2*tk}"/><text class="ptx" x="${xr+8}" y="${py(ym)-5}">${g.kind==='lin'?'W =':'L<tspan baseline-shift="sub" font-size="10">y</tspan> ='}</text><text class="ptx" x="${xr+8}" y="${py(ym)+18}">${mm(Y)}</text>`;
 if(g.t>0){const yd=g.kind==='near'?py(g.y0)-16:g.feed==='inset'?py(ym+g.nw/2)-12:py(ym)-24,xe=px(g.x0);h+=`<path d="M${px(0)} ${yd-4}v8M${px(0)} ${yd}H${xe}M${xe} ${yd-4}v8" style="stroke:var(--bg);stroke-width:1.5;fill:none"/><text class="ptx w" x="${xe+7}" y="${yd+5}">x<tspan baseline-shift="sub" font-size="10">0</tspan> = ${mm(g.x0)}</text>`}
 if(g.cut){const at=g.cutAt==='main'?[X-g.cut,Y]:[X-g.cut,0],up=g.cutAt==='main';h+=`<text class="ptx w" x="${px(at[0])-6}" y="${up?py(at[1])+20:py(at[1])-10}" text-anchor="end">c = ${mm(g.cut)}</text>`}
 const nice=[.5,1,2,5,10,20,50,100,200,500].reduce((a,b)=>b*k<=110?b:a,.5);
 h+=`<path class="ptd" d="M16 ${HH-12}v-6h${nice*k}v6"/><text class="ptx m" x="${24+nice*k}" y="${HH-11}">${nice} mm</text><text class="ptx m" x="${VW-10}" y="${HH-11}" text-anchor="end">${VW<430?'ขอบนอก = กราวด์':'กรอบนอก = แผ่นกราวด์ · outer frame: ground'}</text>`;
 svg.innerHTML=h;
}
/* ---------- charts ---------- */
function frame(id,sp,ylo,yhi,yt,unit){
 const svg=$(id),W=svg.clientWidth,Ht=svg.clientHeight;if(!W)return null;svg.setAttribute('viewBox',`0 0 ${W} ${Ht}`);
 const f0=S.d.f0,x0=48,x1=W-12,y0=22,y1=Ht-28,X=u=>x0+(u+1)/2*(x1-x0),Y=v=>y1-(Math.min(yhi,Math.max(ylo,v))-ylo)/(yhi-ylo)*(y1-y0),dg=Math.min(5,Math.max(2,2-Math.floor(Math.log10(f0*sp))));
 let s=yt.map(v=>`<line class="ax" x1="${x0}" x2="${x1}" y1="${Y(v)}" y2="${Y(v)}"/><text class="lb" x="${x0-6}" y="${Y(v)+4}" text-anchor="end">${neg(v)}</text>`).join('')+`<text class="lb" x="${x0-6}" y="12" text-anchor="end">${unit}</text>`;
 for(const u of W<460?[-1,0,1]:[-1,-.5,0,.5,1])s+=`<text class="lb" x="${X(u)}" y="${Ht-8}" text-anchor="${u===-1?'start':u===1?'end':'middle'}">${n(f0*(1+u*sp),dg)}${u===1?' GHz':''}</text>`;
 return {svg,s,X,Y,y0,y1,lo:ylo,hi:yhi};
}
const path=(F,A,fn,k)=>`<path class="${k}" d="${A.map((a,i)=>(i?'L':'M')+F.X(a.u).toFixed(1)+' '+F.Y(fn(a)).toFixed(1)).join('')}"/>`;
const mark=F=>`<line class="ptm" x1="${F.X(S.u)}" x2="${F.X(S.u)}" y1="${F.y0}" y2="${F.y1}"/>`;
const dot=(F,v,k)=>`<circle class="dot ${k}" cx="${F.X(S.u)}" cy="${F.Y(v)}" r="5"/>`;
const shade=(F,b,sp)=>{if(!b)return'';const c=f=>F.X(Math.max(-1,Math.min(1,(f/S.d.f0-1)/sp)));return `<rect class="ptb" x="${c(b[0])}" y="${F.y0}" width="${Math.max(0,c(b[1])-c(b[0]))}" height="${F.y1-F.y0}"/>`};
const step=(lo,hi,m)=>{const r=(hi-lo)/m,p=10**Math.floor(Math.log10(r)),q=[1,2,5,10].find(v=>v*p>=r)*p,o=[];for(let v=Math.ceil(lo/q-1e-9)*q;v<=hi+1e-9;v+=q)o.push(+v.toFixed(6));return o};
const key=(k,t)=>`<span><svg viewBox="0 0 26 8"><path class="${k}" d="M0 4H26"/></svg>${t}</span>`;
function charts(g,d,m,now,bw,sp){
 const A=[],cp=g.kind!=='lin';for(let i=0;i<=240;i++){const u=i/120-1;A.push({u,...M.at(g,d,m,d.f0*(1+u*sp))})}
 const F=frame('pt-p1',sp,-40,0,[0,-10,-20,-30,-40],'dB');if(!F)return;
 const s11=a=>M.db(M.abs(a.G));let h=shade(F,bw.s,sp)+F.s+mark(F)+path(F,A,s11,'pt1');
 if(g.kind==='dual')h+=path(F,A,a=>lg(Math.max(a.acc,1e-4)),'pt2');
 F.svg.innerHTML=h+dot(F,s11(now),'c');
 $('pt-h1').innerHTML=g.kind==='dual'?'น้ำเงิน = |S<sub>11</sub>| ที่อินพุตของไฮบริด · แดงประ = กำลังที่เข้าแพตช์จริง (dB) <span class="en">Blue: |S<sub>11</sub>| at the hybrid. Red dashed: power that enters the patch. Shaded where that loss is within the limit.</span>':`พื้นฟ้า = RL ≥ ${S.rl} dB <span class="en">Shaded where the match meets the limit. Drag to move the marker.</span>`;
 if(cp){
  const G=frame('pt-p2',sp,0,12,[0,3,6,9,12],'dB');G.svg.innerHTML=shade(G,bw.a,sp)+G.s+`<line class="pt3" x1="${G.X(-1)}" x2="${G.X(1)}" y1="${G.Y(3)}" y2="${G.Y(3)}"/>`+mark(G)+path(G,A,a=>a.ar,'pt1')+dot(G,now.ar,'c');
  $('pt-t2').innerHTML='อัตราส่วนแกน <small>Axial ratio vs frequency</small>';$('pt-l2').innerHTML='<span>พื้นฟ้า = AR ≤ 3 dB · 0 dB = วงกลมสมบูรณ์ · perfect circle</span>';
 }else{
  const v=A.flatMap(a=>[a.Z.re,a.Z.im]),lo=Math.min(0,...v)*1.08,hi=Math.max(...v)*1.08,G=frame('pt-p2',sp,lo,hi,step(lo,hi,5),'Ω');
  G.svg.innerHTML=G.s+mark(G)+path(G,A,a=>a.Z.re,'pt1')+path(G,A,a=>a.Z.im,'pt2')+dot(G,now.Z.re,'c')+dot(G,now.Z.im,'r');
  $('pt-t2').innerHTML='อิมพีแดนซ์อินพุต <small>Input impedance vs frequency</small>';$('pt-l2').innerHTML=key('pt1','R')+key('pt2','X');
 }
 /* Smith chart */
 const W=Math.max(260,$('pt-sm').clientWidth||300),q=grid(W,'pt-sm');$('pt-sm').setAttribute('viewBox',`0 0 ${W} ${W}`);
 const pt=z=>q.P(z.re,z.im).map(v=>v.toFixed(1)).join(' '),[mx,my]=q.P(now.G.re,now.G.im);
 $('pt-sm').innerHTML=q.s+`<path class="pt1" d="M${A.map(a=>pt(a.G)).join('L')}"/><circle class="dot c" cx="${mx}" cy="${my}" r="6"/>`;
}
function pattern(g,d,now,f,G0){
 const svg=$('pt-pat'),W=Math.max(260,svg.clientWidth||300),R=W/2-30,cx=W/2,cy=R+26,Ht=cy+34;svg.setAttribute('viewBox',`0 0 ${W} ${Ht}`);
 const r=v=>R*Math.max(0,1+v/30),P=(t,v)=>`${(cx+r(v)*Math.sin(t)).toFixed(1)} ${(cy-r(v)*Math.cos(t)).toFixed(1)}`;
 let h='';for(const v of [0,-10,-20])h+=`<path class="gl" d="M${cx-r(v)} ${cy}A${r(v)} ${r(v)} 0 0 1 ${cx+r(v)} ${cy}"/><text class="lb" x="${cx+r(v)}" y="${cy+16}" text-anchor="middle">${neg(v)}</text>`;
 for(const a of [-60,-30,0,30,60]){const t=a*PI/180;h+=`<path class="ax" d="M${cx} ${cy}L${P(t,0)}"/><text class="lb" x="${cx+(R+13)*Math.sin(t)}" y="${cy-(R+13)*Math.cos(t)+4}" text-anchor="middle">${neg(a)}°</text>`}
 h+=`<path d="M${cx-R} ${cy}H${cx+R}" style="stroke:var(--ink);stroke-width:2"/><text class="lb" x="${cx-R}" y="${cy+16}">dB</text>`;
 const cur=(fn,k)=>{const p=[];for(let i=0;i<=120;i++){const t=(i/60-1)*PI/2;p.push(P(t,Math.min(0,M.db(fn(t)))))}return `<path class="${k}" d="M${p.join('L')}"/>`};
 const hp=F=>{const v=M.hpbw(F);return v>179?'≥ 180°':n(v,0)+'°'},E=t=>Math.abs(M.FE(t,g.Lx,f,d.h)),Hh=(t,w)=>Math.abs(M.FH(t,w,f));
 if(g.kind==='lin'){h+=cur(t=>Hh(t,g.Ly),'pt2')+cur(E,'pt1');$('pt-tp').innerHTML='E- and H-plane';$('pt-lp').innerHTML=key('pt1',`ระนาบ E · HPBW ${hp(E)}`)+key('pt2',`ระนาบ H · HPBW ${hp(t=>Hh(t,g.Ly))}`)}
 else{ /* cut along x: E_theta from the x mode, E_phi from the y mode */
  const pk=Math.max(now.er,now.el),co=now.er>=now.el?1:-1,c=(t,s)=>{const a=M.FE(t,g.Lx,f,d.h),b=M.FH(t,g.Lx,f)*s,x=now.Ex,y=now.Ey;return Math.hypot(x.re*a-y.im*b,x.im*a+y.re*b)/pk};
  h+=cur(t=>c(t,-co),'pt2')+cur(t=>c(t,co),'pt1');$('pt-tp').innerHTML='cut along x, at the marker';
  $('pt-lp').innerHTML=key('pt1',(co>0?'RHCP':'LHCP')+' (co)')+key('pt2',(co>0?'LHCP':'RHCP')+' (cross)')}
 svg.innerHTML=h;
}
function ellipse(now){
 const svg=$('pt-ell'),W=Math.max(300,svg.clientWidth||400),Ht=230,R=W<420?70:82,cx=W<420?R+22:W*.36,cy=Ht/2,m=Math.max(1e-9,...Array.from({length:60},(_,i)=>{const t=i/60*2*PI;return Math.hypot(now.Ex.re*Math.cos(t)-now.Ex.im*Math.sin(t),now.Ey.re*Math.cos(t)-now.Ey.im*Math.sin(t))}));
 const p=t=>[cx+R/m*(now.Ex.re*Math.cos(t)-now.Ex.im*Math.sin(t)),cy-R/m*(now.Ey.re*Math.cos(t)-now.Ey.im*Math.sin(t))],q=t=>p(t).map(v=>v.toFixed(1)).join(' ');
 svg.setAttribute('viewBox',`0 0 ${W} ${Ht}`);
 let h=`<path class="ax" d="M${cx-R-16} ${cy}H${cx+R+16}M${cx} ${cy-R-16}V${cy+R+16}" style="stroke:var(--mut)"/><text class="lb" x="${cx+R+20}" y="${cy+4}">x</text><text class="lb" x="${cx+6}" y="${cy-R-8}">y</text>`;
 h+=`<path class="pt1" d="M${Array.from({length:97},(_,i)=>q(i/96*2*PI)).join('L')}"/>`;
 for(const t of [.8,.8+PI]){const [x,y]=p(t),[x2,y2]=p(t+.05),a=Math.atan2(y2-y,x2-x)*180/PI;h+=`<path d="M-7 -8L9 0L-7 8z" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a.toFixed(1)})" style="fill:var(--red)"/>`}
 const r=now.er>=now.el,tx=cx+R+(W<420?34:44);
 h+=`<text class="ptx" x="${tx}" y="${cy-22}" style="font-size:20px">${now.ar>20?'≈ เชิงเส้น · linear':r?'RHCP':'LHCP'}</text><text class="ptx m" x="${tx}" y="${cy+2}">AR ${now.ar>40?'> 40':n(now.ar,2)} dB</text>`+(now.ar>20?'':`<text class="ptx m" x="${tx}" y="${cy+24}">${r?'ทวนเข็มนาฬิกา':'ตามเข็มนาฬิกา'}</text><text class="ptx m" x="${tx}" y="${cy+42}">${r?'counterclockwise':'clockwise'}</text>`);
 svg.innerHTML=h;
}

/* ---------- main ---------- */
let last=null;
const pc=b=>!b?'—':b[2]>99?'> 99%':n(b[2],2)+'%';
function ui(){
 const d={...own(S.d,S.k)},cp=S.k!=='lin',g=M.design(d),b={dl:d.dl,de:d.de},off=!!(d.dl||d.de),m=M.modes(g,d,b),m0=M.modes(g,d),mean=a=>a.reduce((x,y)=>x+y,0)/a.length,sh=mean(m)-mean(m0);
 const sp=Math.min(.4,(S.k==='dual'?Math.max(.1,4/g.Q):Math.min(.25,2.4/g.Q))+Math.abs(sh)/d.f0*1.2),f=d.f0*(1+S.u*sp),now=M.at(g,d,m,f),bw=M.bands(g,d,m,S.rl),c=g.c;
 for(const q of $('pt-seg').children)q.setAttribute('aria-pressed',q.dataset.k===S.k);
 for(const e of document.querySelectorAll('#patch [data-c]'))e.hidden=e.dataset.c!==S.k;
 $('pt-sensel').hidden=!cp;$('pt-Wl').hidden=cp;$('pt-ew').hidden=!cp;$('pt-feedl').hidden=S.k==='near'||S.k==='dual';$('pt-xpl').hidden=g.feed!=='probe';
 $('pt-W').placeholder=S.k==='lin'?n(g.auto,2):'';$('pt-uo').textContent=n(f,4);
 layout(g,d);
 /* dimensions */
 const ee=M.eeff(g.Ly,d),D=M.dL(g.Ly,d),rows=[];
 if(S.k==='lin')rows.push(['L <small>ตามแนว E · resonant length</small>',mm(g.Lx)],['W <small>ความกว้าง · width</small>',mm(g.Ly)]);
 else rows.push(['L<sub>x</sub>',n(g.Lx,2)],['L<sub>y</sub>',n(g.Ly,2)]);
 if(g.cut)rows.push(['c <small>ด้านของมุมที่ตัด · corner cut (each leg)</small>',n(g.cut,2)]);
 if(g.feed==='qw')rows.push([`λ/4 <small>${n(g.ZT,1)} Ω · W</small>`,n(g.line.W,3)],['λ/4 <small>ความยาว · length</small>',mm(g.line.L)]);
 else rows.push(['x<sub>0</sub> <small>'+(g.feed==='inset'?'ความลึก inset · inset depth':'โพรบห่างจากขอบซ้าย · probe from left edge')+'</small>',n(g.x0,2)]);
 if(S.k==='near'||S.k==='dual')rows.push(['y<sub>0</sub> <small>'+(S.k==='dual'?'โพรบที่สองห่างจากขอบล่าง · second probe from bottom edge':'ห่างจากขอบล่าง · from bottom edge')+'</small>',n(g.y0,2)]);
 if(g.feed!=='probe')rows.push([`W<sub>line</sub> <small>สายป้อน ${n(d.z0,0)} Ω · feed line</small>`,n(g.w50,2)]);
 rows.push(['กราวด์อย่างน้อย <small>Ground, at least L + 6h</small>',`${mm(g.Lx+6*d.h)} × ${mm(g.Ly+6*d.h)}`]);
 last={g,d,rows};
 $('pt-tab').innerHTML=`<table><tr><th>ขนาด · Dimension</th><th>mm</th></tr>${rows.map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table><p class="note" style="margin:8px 12px">ε<sub>eff</sub> = ${n(ee,3)}, ΔL = ${n(D,3)} mm, R<sub>edge</sub> = ${n(g.Rmax,1)} Ω${S.d.model==='cav'?` <span>(Balanis two-slot, lossless: ${n(c.sl.R*(S.k==='trunc'?.5:1),1)} Ω)</span>`:` <span>(cavity, with losses: ${n(c.Rcav*(S.k==='trunc'?.5:1),1)} Ω)</span>`}</p>`;
 /* verdict */
 const vd=$('pt-vd'),thin=g.feed==='qw'&&!(g.line.W>=.15),wide=g.feed==='inset'&&g.nw>.6*g.Ly,geo=!(g.Lx>0&&g.Ly>0),bad=geo||!g.ok&&g.feed!=='qw'||thin||wide||!bw.s||cp&&!bw.a||c.hl>.08;
 vd.className='verdict '+(bad?'bad':'ok');
 vd.innerHTML=geo?'แผ่นหนาเกินไปสำหรับความถี่นี้ · The substrate is too thick for this frequency'
  :c.hl>.08?`h = ${n(c.hl,3)}λ<sub>0</sub> หนาเกินไปสำหรับสูตรเหล่านี้ · Too thick for these formulas; use a thinner substrate`
  :!g.ok&&g.feed!=='qw'?`R<sub>edge</sub> = ${n(g.Rmax,1)} Ω ต่ำกว่า Z<sub>0</sub> จึงแมตช์ด้วยตำแหน่งป้อนไม่ได้ · Below Z<sub>0</sub>, so moving the feed cannot match it; ${S.k==='lin'||S.k==='trunc'?'use the λ/4 feed, ':''}lower W or use a less lossy substrate`
  :thin?`สาย λ/4 กว้างเพียง ${n(g.line.W,3)} mm กัดยาก · The λ/4 line is too narrow to etch; use an inset or probe feed`
  :wide?'สายป้อนกว้างเทียบกับแพตช์ ร่องจะรบกวนโหมด · The feed line is wide compared with the patch; use a probe or a thinner substrate'
  :!bw.s||cp&&!bw.a?(cp&&!bw.a?'AR เกิน 3 dB ใกล้ f<sub>0</sub> · Axial ratio is above 3 dB near f<sub>0</sub>':`ไม่ผ่านเกณฑ์ RL ${S.rl} dB · The match misses ${S.rl} dB near f<sub>0</sub>`)
  :`${S.k==='dual'?'กำลังเข้าแพตช์ · power into patch':'RL ≥ '+S.rl+' dB'}: ${n(bw.s[0],4)}–${n(bw.s[1],4)} GHz (${pc(bw.s)})`+(cp?`<br>AR ≤ 3 dB: ${n(bw.a[0],4)}–${n(bw.a[1],4)} GHz (${pc(bw.a)})`:'');
 /* readouts */
 const pk=now.er>=now.el,G0=lg(c.D*c.eff),s11=M.db(M.abs(now.G)),it=[[`${s11<-60?'< −60':neg(n(s11,1))} dB`,'|S<sub>11</sub>|','ที่มาร์กเกอร์ · marker'],[`${n(now.Z.re,1)} ${now.Z.im<0?'−':'+'} j${n(Math.abs(now.Z.im),1)} Ω`,'Z<sub>in</sub>','ที่มาร์กเกอร์ · marker']];
 if(cp)it.push([`${now.ar>40?'> 40':n(now.ar,2)} dB`,'AR',pk?'RHCP':'LHCP']);
 if(S.k==='dual')it.push([n(now.acc*100,1)+'%','กำลังเข้าแพตช์','power into patch']);
 it.push([neg(n(G0,1))+(cp?' dBic':' dBi'),'อัตราขยายที่ f<sub>0</sub>','gain, matched'],[n(lg(c.D),1)+(cp?' dBic':' dBi'),'ไดเรกทิวิตี','directivity'],[n(c.eff*100,0)+'%','ประสิทธิภาพการแผ่','radiation efficiency'],[n(g.Q,1),'Q รวม','total Q']);
 readouts($('pt-r'),it);
 const MHz=v=>neg(n(v*1e3,Math.abs(v*1e3)<10?1:0))+' MHz';
 if(off)$('pt-wn').innerHTML=`ความถี่กลางเลื่อน ${MHz(sh)} (${neg(n(sh/d.f0*100,2))}%) · <span>The centre frequency moves by this much. Charts, bands and marker values use the as-built antenna; the layout and table keep the design values.</span>`;
 else{const t=M.modes(g,d,{dl:0,de:2}),q=Math.abs(mean(t)-mean(m0)),B=cp?bw.a:bw.s;$('pt-wn').innerHTML=`ε<sub>r</sub> คลาดเคลื่อนเพียง 2% เลื่อนความถี่ ${MHz(q)}${B&&S.k!=='dual'?` เทียบกับแบนด์วิดท์ ${cp?'AR':'RL'} ${MHz(B[1]-B[0])}`:''} · <span>A 2% error in ε<sub>r</sub> moves the resonance by ${MHz(q)}${B&&S.k!=='dual'?`; the ${cp?'axial-ratio':'matched'} band is ${MHz(B[1]-B[0])} wide`:''}.</span>`}
 /* comparison, nominal dimensions */
 if(cp){
  $('pt-ct').innerHTML='เปรียบเทียบสามวิธีสร้าง CP <small>Three ways to make CP</small>';
  $('pt-cmp').innerHTML=`<table><tr><th>วิธี · Method</th><th>AR ≤ 3 dB</th><th>แมตช์ · Match ${S.rl} dB</th><th>R<sub>edge</sub> (Ω)</th></tr>${['trunc','near','dual'].map(k=>{const e=own(d,k),q=M.design(e),B=M.bands(q,e,M.modes(q,e),S.rl);return `<tr class="${k===S.k?'on':''}"><td>${{trunc:'ตัดมุม <small>Truncated</small>',near:'เกือบจัตุรัส <small>Nearly square</small>',dual:'สองจุด + ไฮบริด <small>Dual feed</small>'}[k]}</td><td>${pc(B.a)}</td><td>${pc(B.s)}</td><td>${n(q.Rmax,0)}</td></tr>`}).join('')}</table><p class="note" style="margin:8px 12px">% ของ f<sub>0</sub> จากขนาดที่ออกแบบ แถวป้อนสองจุดนับเฉพาะกำลังที่เข้าแพตช์จริง · Bandwidth as % of f<sub>0</sub>, design dimensions. The dual-feed match counts only power that enters the patch.</p>`;
 }else{
  $('pt-ct').innerHTML='เปรียบเทียบแผ่นวงจร <small>Same frequency, four substrates</small>';
  $('pt-cmp').innerHTML=`<table><tr><th>แผ่น · Substrate</th><th>L × W (mm)</th><th>BW</th><th>η</th><th>Gain (dBi)</th></tr>${Object.entries(SUB).map(([k,s])=>{const e={...own(d,'lin'),er:s.er,h:s.h,tan:s.tan,W:0},q=M.design(e),ok=q.Lx>0&&q.c.hl<=.08,B=ok&&M.bands(q,e,M.modes(q,e),S.rl);return `<tr class="${k===S.sub?'on':''}"><td>${s.t}</td><td>${ok?n(q.Lx,1)+' × '+n(q.Ly,1):'—'}</td><td>${ok?pc(B.s):'—'}</td><td>${ok?n(q.c.eff*100,0)+'%':'—'}</td><td>${ok?neg(n(lg(q.c.D*q.c.eff),1)):'—'}</td></tr>`}).join('')}</table><p class="note" style="margin:8px 12px">ใช้ W อัตโนมัติ และเกณฑ์ RL ${S.rl} dB · Automatic W, ${S.rl} dB return loss. A dash means too thick, or no match.</p>`;
 }
 charts(g,d,m,now,bw,sp);pattern(g,d,now,f,G0);if(cp)ellipse(now);
 save('mw14',S);
}
function fill(){for(const k in LIM){$('pt-'+k).value=k==='W'&&!S.d.W?'':S.d[k];$('pt-'+k).removeAttribute('aria-invalid')}$('pt-sub').value=S.sub;$('pt-rl').value=S.rl;$('pt-sense').value=S.d.sense;$('pt-feed').value=S.d.feed;$('pt-model').value=S.d.model;$('pt-xp').checked=S.d.xp;$('pt-u').value=S.u}
$('pt-seg').addEventListener('click',e=>{const b=e.target.closest('button');if(b){S.k=b.dataset.k;S.u=0;fill();ui()}});
$('pt-sub').addEventListener('change',e=>{S.sub=e.target.value;const q=SUB[S.sub];if(q){S.d.er=q.er;S.d.h=q.h;S.d.tan=q.tan}fill();ui()});
for(const k in LIM)$('pt-'+k).addEventListener('input',e=>{const t=e.target,v=parseFloat(t.value);if(k==='W'&&t.value===''&&!t.validity.badInput)S.d.W=0;else if(!(v>=LIM[k][0]&&v<=LIM[k][1])){t.setAttribute('aria-invalid','true');return}else S.d[k]=v;t.removeAttribute('aria-invalid');if(k==='er'||k==='h'||k==='tan'){S.sub='own';$('pt-sub').value='own'}ui()});
for(const k of ['sense','feed','model'])$('pt-'+k).addEventListener('change',e=>{S.d[k]=e.target.value;ui()});
$('pt-rl').addEventListener('change',e=>{S.rl=+e.target.value;ui()});
$('pt-xp').addEventListener('change',e=>{S.d.xp=e.target.checked;ui()});
$('pt-u').addEventListener('input',e=>{S.u=+e.target.value;ui()});
for(const id of ['pt-p1','pt-p2']){let on=false;const el=$(id),mv=e=>{const b=el.getBoundingClientRect();S.u=Math.round(Math.min(1,Math.max(-1,2*(e.clientX-b.left-48)/(b.width-60)-1))*200)/200;$('pt-u').value=S.u;ui()};
 el.addEventListener('pointerdown',e=>{on=true;try{el.setPointerCapture(e.pointerId)}catch(_){}mv(e)});el.addEventListener('pointermove',e=>on&&mv(e));for(const q of ['pointerup','pointercancel'])el.addEventListener(q,()=>on=false)}
$('pt-copy').addEventListener('click',()=>{const {g,d,rows}=last,cl=s=>s.replace(/<[^>]+>/g,''),t=[`Patch antenna: ${KN[g.kind][1]}${g.kind==='lin'?'':', '+(d.sense==='R'?'RHCP':'LHCP')}`,`f0\t${d.f0} GHz`,`Substrate\ter ${d.er}, h ${d.h} mm, tan d ${d.tan}`,...rows.map(r=>`${cl(r[0])}\t${r[1]} mm`),`R edge\t${n(g.Rmax,1)} ohm`,`Q\t${n(g.Q,1)}`,`Gain\t${n(lg(g.c.D*g.c.eff),2)} ${g.kind==='lin'?'dBi':'dBic'}`].join('\n');
 navigator.clipboard.writeText(t).then(()=>{$('pt-msg').textContent='คัดลอกแล้ว · Copied'},()=>{$('pt-msg').textContent='คัดลอกไม่ได้ · Copy blocked'})});
const EX={'pt-e1':['lin','fr4',{f0:2.4}],'pt-e2':['trunc','ro',{f0:1.57542,feed:'probe',er:3.55,h:1.524,tan:.0027}],'pt-e3':['lin','own',{f0:10,er:2.2,h:1.588,tan:.0009,model:'slot'}]};
for(const id in EX)$(id).addEventListener('click',()=>{const [k,s,q]=EX[id];S.k=k;S.sub=s;S.u=0;S.d={...D0,...q};fill();ui()});
fill();
let w=0;new ResizeObserver(()=>{const c=$('patch').clientWidth;if(c&&c!==w){w=c;ui()}}).observe($('patch'));
return ui;
}
