/* Power divider and coupler tab of the Microwave teaching lab: Wilkinson, branch-line, rat-race.
   COUPtab(H) fills <section id="coup"> and returns its redraw function. H holds helpers from index.html.
   The maths is in COUPmath (no DOM), so it can be tested on its own. State is kept in localStorage under "mw12".
   Ports: 1 = input, 2 and 3 = outputs, 4 = isolated (rat-race: 1 = sum, 4 = difference). split = P2/P3 in dB. */
const COUPmath=(()=>{
 const PI=Math.PI,c0=299.792458; /* mm·GHz */
 /* microstrip, quasi-static Hammerstad formulas (Pozar sec. 3.8). u = W/h */
 function wh(Z,er){const A=Z/60*Math.sqrt((er+1)/2)+(er-1)/(er+1)*(.23+.11/er),B=377*PI/(2*Z*Math.sqrt(er)),w=8*Math.exp(A)/(Math.exp(2*A)-2);
  return w<2?w:2/PI*(B-1-Math.log(2*B-1)+(er-1)/(2*er)*(Math.log(B-1)+.39-.61/er))}
 const eeff=(u,er)=>(er+1)/2+(er-1)/2/Math.sqrt(1+12/u);
 const zan=(u,er)=>{const s=Math.sqrt(eeff(u,er));return u<=1?60/s*Math.log(8/u+u/4):120*PI/s/(u+1.393+.667*Math.log(u+1.444))};
 /* one line section: Z, electrical length q in quarter waves at f0; d = design data */
 function line(Z,q,d){
  const u=wh(Z,d.er),W=u*d.h,ee=eeff(u,d.er),L=q*c0/d.f0/4/Math.sqrt(ee);
  const W2=Math.max(.05*W,W+d.dw),u2=W2/d.h,er2=d.er*(1+d.de/100),e2=eeff(u2,er2),Zr=Z*zan(u2,er2)/zan(u,d.er); /* as built */
  return {Z,q,u,W,ee,L,Zr,W2,e2,er2};
 }
 function gl(s,f,d){                                   /* attenuation and phase of a section at f (GHz) */
  const k0=2*PI*f/c0,b=k0*Math.sqrt(s.e2)*s.L;let a=1e-7;
  if(d.loss){
   const ad=s.er2>1?k0*s.er2*(s.e2-1)*d.tan/(2*Math.sqrt(s.e2)*(s.er2-1)):0,Rs=Math.sqrt(PI*f*1e9*4e-7*PI/5.8e7);
   a+=(ad+Rs/(s.Zr*s.W2))*s.L;
  }
  return [a,b];
 }
 /* circuit = {n: nodes, ports: node of port 1..4, el: [{a,b,s: section}|{a,b,R}]} */
 function design(kind,d){
  const Z0=d.z0,r=10**(d.split/10),S=(Z,q)=>line(Z,q,d),eq=Math.abs(d.split)<1e-9;
  if(kind==='wil'){
   const K=Math.sqrt(1/r),Z3=Z0*Math.sqrt((1+K*K)/K**3),Z2=K*K*Z3,R=Z0*(K+1/K);
   const A=S(Z2,1),B=S(Z3,1),el=[{a:0,b:1,s:A},{a:0,b:2,s:B},{a:1,b:2,R}],sec=[['A','1 → 2',A],['B','1 → 3',B]];
   let ports=[0,1,2],n=3,T2=null,T3=null;
   if(!eq){T2=S(Z0*Math.sqrt(K),1);T3=S(Z0/Math.sqrt(K),1);el.push({a:1,b:3,s:T2},{a:2,b:4,s:T3});ports=[0,3,4];n=5;sec.push(['T2','→ 2',T2],['T3','→ 3',T3])}
   return {kind,n,ports,el,sec,R,K,A,B,T2,T3,eq};
  }
  if(kind==='brl'){
   const A=S(Z0*Math.sqrt(r/(1+r)),1),B=S(Z0*Math.sqrt(r),1);
   return {kind,n:4,ports:[0,1,2,3],el:[{a:0,b:1,s:A},{a:3,b:2,s:A},{a:0,b:3,s:B},{a:1,b:2,s:B}],sec:[['A','1 – 2, 4 – 3',A],['B','1 – 4, 2 – 3',B]],A,B,eq};
  }
  const A=S(Z0*Math.sqrt((1+r)/r),1),B=S(Z0*Math.sqrt(1+r),1),B3=S(Z0*Math.sqrt(1+r),3);
  return {kind,n:4,ports:[0,1,2,3],el:[{a:0,b:1,s:A},{a:2,b:3,s:A},{a:0,b:2,s:B},{a:1,b:3,s:B3}],sec:[['A','1 – 2, 3 – 4',A],['B','1 – 3',B],['B3','2 – 4',B3]],A,B,B3,eq};
 }
 /* S-matrix by nodal analysis; returns s[i][j] = [re, im] */
 function smat(c,f,d){
  const n=c.n,P=c.ports.length,M=Array.from({length:n},()=>new Float64Array(2*(n+P))),y0=1/d.z0;
  const ad=(i,j,x,y)=>{M[i][2*j]+=x;M[i][2*j+1]+=y};
  for(const e of c.el){
   if(e.R){const g=1/e.R;ad(e.a,e.a,g,0);ad(e.b,e.b,g,0);ad(e.a,e.b,-g,0);ad(e.b,e.a,-g,0);continue}
   const [a,b]=gl(e.s,f,d),sr=Math.sinh(a)*Math.cos(b),si=Math.cosh(a)*Math.sin(b),cr=Math.cosh(a)*Math.cos(b),ci=Math.sinh(a)*Math.sin(b),q=(sr*sr+si*si)*e.s.Zr;
   const tx=(cr*sr+ci*si)/q,ty=(ci*sr-cr*si)/q,mx=-sr/q,my=si/q;
   ad(e.a,e.a,tx,ty);ad(e.b,e.b,tx,ty);ad(e.a,e.b,mx,my);ad(e.b,e.a,mx,my);
  }
  c.ports.forEach((p,k)=>{ad(p,p,y0,0);ad(p,n+k,2*y0,0)});
  for(let i=0;i<n;i++){
   let p=i;for(let k=i+1;k<n;k++)if(Math.hypot(M[k][2*i],M[k][2*i+1])>Math.hypot(M[p][2*i],M[p][2*i+1]))p=k;
   [M[i],M[p]]=[M[p],M[i]];
   const x=M[i][2*i],y=M[i][2*i+1],m=x*x+y*y;
   for(let j=i;j<n+P;j++){const u=M[i][2*j],v=M[i][2*j+1];M[i][2*j]=(u*x+v*y)/m;M[i][2*j+1]=(v*x-u*y)/m}
   for(let k=0;k<n;k++)if(k!==i){const u=M[k][2*i],v=M[k][2*i+1];if(u||v)for(let j=i;j<n+P;j++){const a=M[i][2*j],b=M[i][2*j+1];M[k][2*j]-=u*a-v*b;M[k][2*j+1]-=u*b+v*a}}
  }
  return c.ports.map((p,i)=>c.ports.map((_,j)=>[M[p][2*(n+j)]-(i===j?1:0),M[p][2*(n+j)+1]]));
 }
 const db=z=>20*Math.log10(Math.max(Math.hypot(z[0],z[1]),1e-6)),arg=z=>Math.atan2(z[1],z[0])*180/PI;
 const wrap=x=>{x=((x+180)%360+360)%360-180;return x<-179.999?180:x};
 /* what each port does when port p (0-based) is driven: outputs and isolated port */
 const ROLE={wil:[{o:[1,2]},{o:[0],i:2},{o:[0],i:1}],brl:[{o:[1,2],i:3},{o:[0,3],i:2},{o:[3,0],i:1},{o:[2,1],i:0}],rat:[{o:[1,2],i:3},{o:[0,3],i:2},{o:[0,3],i:1},{o:[1,2],i:0}]};
 const isoPair={wil:[1,2],brl:[0,3],rat:[0,3]},ph0={wil:0,brl:90,rat:0};
 /* contiguous band around f0; match + isolation, and output balance (0.5 dB, 5 deg) */
 function bands(c,d,spec){
  const [p,q]=isoPair[c.kind];
  const ok1=s=>s.every((r,i)=>db(r[i])<=-spec)&&db(s[p][q])<=-spec&&(c.kind!=='brl'&&c.kind!=='rat'||db(s[1][2])<=-spec);
  const ok2=s=>Math.abs(db(s[1][0])-db(s[2][0])-d.split)<=.5&&Math.abs(wrap(arg(s[1][0])-arg(s[2][0])-ph0[c.kind]))<=5;
  const edge=(ok,sg)=>{const t=x=>ok(smat(c,d.f0*x,d));if(!t(1))return null;let a=1,b=1;for(let i=1;i<=100;i++){b=1+sg*i*.009;if(!t(b))break;a=b;if(i===100)return a}for(let i=0;i<18;i++){const m=(a+b)/2;t(m)?a=m:b=m}return a};
  return [ok1,ok2].map(k=>{const a=edge(k,-1),b=edge(k,1);return a===null?null:[a*d.f0,b*d.f0,(b-a)*100]});
 }
 const e24=R=>{const T=[10,11,12,13,15,16,18,20,22,24,27,30,33,36,39,43,47,51,56,62,68,75,82,91,100],m=10**Math.floor(Math.log10(R)-1);return T.reduce((a,b)=>Math.abs(b*m-R)<Math.abs(a*m-R)?b:a)*m};
 return {wh,eeff,zan,line,design,smat,db,arg,wrap,ROLE,isoPair,bands,e24};
})();
if(typeof module!=='undefined')module.exports=COUPmath;

function COUPtab(H){
const {$,n,load,save,readouts}=H,M=COUPmath,PI=Math.PI;
const KN={wil:['วิลกินสัน','Wilkinson divider'],brl:['บรานช์ไลน์','Branch-line (90°) coupler'],rat:['แรตเรซ','Rat-race (180°) coupler']};
const SUB={fr4:{t:'FR-4 · 1.6 mm',er:4.4,h:1.6,tan:.02},ro:{t:'RO4003C · 0.813 mm',er:3.55,h:.813,tan:.0027},du:{t:'RT/duroid 5880 · 0.787 mm',er:2.2,h:.787,tan:.0009},al:{t:'Alumina · 0.635 mm',er:9.8,h:.635,tan:.0002}};
const D0={f0:2.4,z0:50,split:0,er:4.4,h:1.6,tan:.02,loss:false,dw:0,de:0};
const LIM={f0:[.05,40],z0:[20,120],er:[1.05,20],h:[.05,6],tan:[0,.1],dw:[-1,1],de:[-20,20]};
const S=load('mw12',{k:'wil',sub:'fr4',drv:{wil:0,brl:0,rat:0},spec:20,x:1,d:{...D0}});
if(!KN[S.k])S.k='wil';S.d={...D0,...S.d};S.drv={wil:0,brl:0,rat:0,...S.drv};
const mm=x=>n(x,x<10?2:1);
$('coup').innerHTML=`<style>
.hpl{width:100%;display:block;height:clamp(240px,29vw,320px);touch-action:pan-y;cursor:ew-resize}.hpl.s{height:clamp(190px,21vw,230px)}
.hlay{width:100%;display:block;background:var(--pale);border-radius:12px}
.ha{stroke:var(--cob);fill:none}.hb2{stroke:var(--red);fill:none}.ht{stroke:var(--ok);fill:none}.hf{stroke:var(--mut);fill:none}
.hc1,.hc2,.hc3,.hc4{fill:none;stroke-width:2.6}.hc1{stroke:var(--ink);stroke-width:1.8;stroke-dasharray:7 4}.hc2{stroke:var(--cob)}.hc3{stroke:var(--red);stroke-dasharray:12 5}.hc4{stroke:var(--ok);stroke-dasharray:2 3}
.hbw{fill:color-mix(in srgb,var(--cob) 9%,transparent)}.hmk{stroke:var(--mut);stroke-width:1.4}
.hlg{display:flex;flex-wrap:wrap;gap:4px 18px;justify-content:center;font-size:14px;color:var(--mut);margin:6px 0 0}.hlg svg{width:26px;height:8px;vertical-align:middle;margin-right:6px}
.htx{font:600 14px Inter,"IBM Plex Sans Thai",system-ui,sans-serif;fill:var(--ink);paint-order:stroke;stroke:var(--pale);stroke-width:4px;stroke-linejoin:round}.htx.m{fill:var(--mut);font-weight:400}.htx.d{fill:var(--red)}
.hh{font-size:19px;margin:22px 0 8px}.hh:first-child{margin-top:0}
.hhalf{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px}@media(max-width:560px){.hhalf{grid-template-columns:minmax(0,1fr)}}
.hhalf h4{margin:0;font-size:15px;font-weight:600}
#coup .read{display:flex;flex-wrap:wrap}#coup .read div{flex:1 1 130px}
#coup .seg .btn{flex:1 1 150px}#coup .seg{margin-bottom:22px}#coup input[aria-invalid=true]{border-color:var(--red)}
#coup .bptb td:first-child{white-space:normal}#coup .bptb i{display:inline-block;width:14px;height:14px;border-radius:3px;vertical-align:-2px;margin-right:6px}
#coup .bptb tr.on td{background:var(--pale);font-weight:600}
@media(max-width:560px){#coup .bptb table{font-size:13px}#coup .bptb th,#coup .bptb td{padding:6px 5px}#coup .bptb th{white-space:normal}}
</style>
<div class="wrap">
 <h2 style="font-size:clamp(24px,3vw,32px);margin-bottom:14px">ออกแบบวงจรแบ่งกำลังและคัปเปลอร์ไมโครสตริป <small>Microstrip divider &amp; coupler design</small></h2>
 <div class="row seg" id="h-seg">${Object.entries(KN).map(([k,v])=>`<button class="btn" data-k="${k}">${v[0]}<span>${v[1]}</span></button>`).join('')}</div>
 <div class="tool">
 <div>
  <h3 class="hh">ลายวงจรตามขนาดจริง <small>Layout, drawn to scale</small></h3>
  <svg class="hlay" id="h-lay" role="img" aria-label="Scaled microstrip layout with the signal level and phase at each port"></svg>
  <div class="row" id="h-drv" style="margin:12px 0 4px;align-items:center"></div>
  <p class="hint" style="text-align:left">เลือกพอร์ตที่ป้อนสัญญาณ แล้วดูระดับและเฟสที่พอร์ตอื่น <span class="en">Choose the driven port; each label shows level and phase at the marker frequency.</span></p>
  <h3 class="hh">ขนาดสำหรับทำแผ่นวงจร <small>Dimensions</small></h3>
  <div class="bptb" id="h-tab" style="margin-bottom:10px"></div>
  <div class="row"><button class="btn" id="h-copy">คัดลอกตาราง · Copy table</button><span id="h-msg" class="note" role="status" style="margin:0;align-self:center"></span></div>
  <h3 class="hh">พารามิเตอร์ S ตามความถี่ <small>S-parameters vs frequency</small></h3>
  <svg class="hpl" id="h-p1" role="img" aria-label="S-parameters in dB against frequency"></svg>
  <div class="hlg" id="h-leg"></div>
  <div class="hhalf" id="h-bal" style="margin-top:18px">
   <div><h4>ผลต่างขนาด <small id="h-t2"></small></h4><svg class="hpl s" id="h-p2" role="img" aria-label="Amplitude difference between the two outputs"></svg></div>
   <div><h4>ผลต่างเฟส <small id="h-t3"></small></h4><svg class="hpl s" id="h-p3" role="img" aria-label="Phase difference between the two outputs"></svg></div>
  </div>
 </div>
 <div>
  <fieldset>
   <legend>ข้อกำหนด <small>Specification</small></legend>
   <label>ความถี่กลาง f<sub>0</sub> (GHz)<input id="h-f0" type="number" step="any" inputmode="decimal"></label>
   <label>Z<sub>0</sub> (Ω)<input id="h-z0" type="number" step="any" inputmode="decimal"></label>
   <label>เกณฑ์ RL, iso<select id="h-spec"><option value="10">10 dB</option><option value="15">15 dB</option><option value="20">20 dB</option></select></label>
  </fieldset>
  <div class="row" style="margin-bottom:8px"><button class="btn" id="h-ex">ค่าเริ่มต้น · 2.4 GHz FR-4</button><button class="btn" id="h-lab">แล็บ Week 5 · L-band IF 0.95–2.15 GHz</button></div>
  <p class="note" id="h-ln" style="margin:0 0 14px"></p>
  <label for="h-split">อัตราส่วนกำลัง P<sub>2</sub>/P<sub>3</sub> <small>Power split (0 dB = equal)</small></label><div class="sl"><input id="h-split" type="range" min="-6" max="6" step="0.1"><output id="h-splito"></output></div>
  <fieldset>
   <legend>แผ่นวงจร <small>Substrate</small></legend>
   <label>ชนิด <small>Material</small><select id="h-sub">${Object.entries(SUB).map(([k,v])=>`<option value="${k}">${v.t}</option>`).join('')}<option value="own">กำหนดเอง · Custom</option></select></label>
   <label>ε<sub>r</sub><input id="h-er" type="number" step="any" inputmode="decimal"></label>
   <label>h (mm)<input id="h-h" type="number" step="any" inputmode="decimal"></label>
   <label>tan δ<input id="h-tan" type="number" step="any" inputmode="decimal"></label>
  </fieldset>
  <div class="row"><label class="chk"><input type="checkbox" id="h-loss">รวมการสูญเสีย <small>Include copper and dielectric loss</small></label></div>
  <div class="verdict" id="h-vd"></div>
  <label for="h-x">ความถี่ที่อ่านค่า <small>Marker frequency</small></label><div class="sl"><input id="h-x" type="range" min="0.5" max="1.5" step="0.005"><output id="h-xo"></output></div>
  <div class="read" id="h-r"></div>
  <fieldset>
   <legend>ถ้าทำจริงแล้วคลาดเคลื่อน <small>What if fabrication is off?</small></legend>
   <label>ΔW จากการกัด (mm) <small>Etching error</small><input id="h-dw" type="number" step="0.05" inputmode="decimal"></label>
   <label>Δε<sub>r</sub> (%) <small>Substrate error</small><input id="h-de" type="number" step="1" inputmode="decimal"></label>
  </fieldset>
  <p class="note" id="h-wn"></p>
  <h3 class="hh">เปรียบเทียบสามวงจร <small>Same specification, three circuits</small></h3>
  <div class="bptb" id="h-cmp"></div>
  <div class="concept" data-c="wil">
   <h3>แนวคิด <small>Concept</small></h3>
   <p class="f">Z = √2·Z<sub>0</sub>, &nbsp;R = 2Z<sub>0</sub>, &nbsp;ℓ = λ<sub>g</sub>/4 &nbsp;(แบ่งเท่ากัน · equal split)</p>
   <p class="f">K² = P<sub>3</sub>/P<sub>2</sub>: &nbsp;Z<sub>03</sub> = Z<sub>0</sub>√((1 + K²)/K³), &nbsp;Z<sub>02</sub> = K²Z<sub>03</sub>, &nbsp;R = Z<sub>0</sub>(K + 1/K)</p>
   <p>วงจรสามพอร์ตที่ไม่มีการสูญเสียจะแมตช์ครบทุกพอร์ตพร้อมกันไม่ได้ วิลกินสันจึงใส่ตัวต้านทาน R คร่อมเอาต์พุต เมื่อเอาต์พุตทั้งสองเท่ากันและเฟสตรงกัน (even mode) ไม่มีกระแสผ่าน R จึงไม่เสียกำลัง แต่สัญญาณที่ย้อนเข้าพอร์ต 2 จะมีส่วน odd mode ซึ่งถูกดูดกลืนใน R พอร์ต 3 จึงแยกขาดจากพอร์ต 2 <span class="en">A lossless three-port cannot be matched at every port, so R absorbs the odd mode. In even mode no current flows through R. Drive port 2 to see half the power lost in R and none at port 3. For an unequal split, quarter-wave transformers (T) bring the outputs Z<sub>0</sub>K and Z<sub>0</sub>/K back to Z<sub>0</sub>.</span></p>
  </div>
  <div class="concept" data-c="brl">
   <h3>แนวคิด <small>Concept</small></h3>
   <p class="f">Z<sub>A</sub> = Z<sub>0</sub>/√2, &nbsp;Z<sub>B</sub> = Z<sub>0</sub> &nbsp;(3 dB)</p>
   <p class="f">r = P<sub>2</sub>/P<sub>3</sub>: &nbsp;Z<sub>A</sub> = Z<sub>0</sub>√(r/(1 + r)), &nbsp;Z<sub>B</sub> = Z<sub>0</sub>√r</p>
   <p class="f">S<sub>21</sub> = −j/√2, &nbsp;S<sub>31</sub> = −1/√2, &nbsp;S<sub>41</sub> = 0</p>
   <p>สัญญาณไปถึงพอร์ต 4 ได้สองทาง คือทางตรง λ/4 และทางอ้อม 3λ/4 ซึ่งเฟสต่างกัน 180° จึงหักล้างกันที่ f<sub>0</sub> พอร์ต 4 จึงถูกแยก ส่วนเอาต์พุต 2 และ 3 เฟสต่างกัน 90° ใช้ในวงจรขยายแบบสมดุลและมิกเซอร์ I/Q <span class="en">Two paths reach port 4, λ/4 and 3λ/4 long, and cancel at f<sub>0</sub>. The outputs are in quadrature. The cancellation holds only near f<sub>0</sub>, so the band is narrow, about 10–20%. In practice arms are often shortened by 10°–20° to correct for the T-junctions.</span></p>
  </div>
  <div class="concept" data-c="rat">
   <h3>แนวคิด <small>Concept</small></h3>
   <p class="f">Z<sub>ring</sub> = √2·Z<sub>0</sub>, &nbsp;เส้นรอบวง · circumference = 1.5λ<sub>g</sub> &nbsp;(3 dB)</p>
   <p class="f">r = P<sub>2</sub>/P<sub>3</sub>: &nbsp;Z<sub>A</sub> = Z<sub>0</sub>√((1 + r)/r), &nbsp;Z<sub>B</sub> = Z<sub>0</sub>√(1 + r), &nbsp;1/Z<sub>A</sub>² + 1/Z<sub>B</sub>² = 1/Z<sub>0</sub>²</p>
   <p>พอร์ต 1 (Σ) อยู่ห่างจากพอร์ต 2 และ 3 เท่ากัน λ/4 เอาต์พุตจึงเฟสตรงกัน พอร์ต 4 (Δ) ห่างจากพอร์ต 3 λ/4 แต่ห่างจากพอร์ต 2 3λ/4 เอาต์พุตจึงเฟสต่างกัน 180° ถ้าป้อนเข้าพอร์ต 2 และ 3 พร้อมกัน ผลรวมออกที่พอร์ต 1 และผลต่างออกที่พอร์ต 4 <span class="en">Drive port 1 (Σ) for in-phase outputs and port 4 (Δ) for outputs 180° apart. Fed at 2 and 3, the sum leaves port 1 and the difference leaves port 4, as in balanced mixers and monopulse radar.</span></p>
  </div>
  <p class="note" style="margin:12px 0 0">W และ ε<sub>eff</sub> ใช้สูตร Hammerstad แบบกึ่งสถิต ไม่รวมผลของรอยต่อ T มุมโค้ง และการกระจายความถี่ จึงควรปรับละเอียดด้วย EM ก่อนทำแผ่นจริง <span class="en">Quasi-static Hammerstad formulas. T-junctions, bends and dispersion are not modelled, so tune the layout in EM before etching.</span></p>
 </div>
 </div>
</div>`;

/* ---------- scaled layout ---------- */
function layout(c,s){
 const svg=$('h-lay'),VW=Math.max(c.kind==='rat'?450:340,Math.min(600,svg.clientWidth||600)),p=[],lab=[];                 /* p: strokes in mm; lab: labels in mm */
 const f=M.line(S.d.z0,1,{...S.d,dw:0,de:0}),Wf=f.W;let bb;
 const st=(d,w,k)=>p.push({d,w,k});
 const P=(x,y)=>`${x.toFixed(3)} ${y.toFixed(3)}`;
 const arc=(R,a,b)=>{const q=t=>P(R*Math.cos(t),-R*Math.sin(t)),big=Math.abs(b-a)>PI?1:0;return `M${q(a)}A${R} ${R} 0 ${big} ${b>a?0:1} ${q(b)}`};
 const port=(k,x,y,an,dy=0,w=Wf)=>lab.push({k,x,y,an,dy,w});let ex=[];
 if(c.kind==='wil'){
  const LA=c.A.L,LB=c.B.L,Lm=(LA+LB)/2,W2=(c.T2||f).W,W3=(c.T3||f).W,gap=Math.max(1,.08*Lm);
  let R=Lm/PI,ph=0;for(let i=0;i<40;i++){ph=Math.asin(Math.min(.8,((W2+W3)/4+gap/2)/R));R=Lm/(PI-ph)}
  const F=1.1*R+Wf,x=R*Math.cos(ph),y=R*Math.sin(ph),sp=Math.max(R,y+Wf+W2);
  st(`M${P(-R-F,0)}H${(-R).toFixed(3)}`,Wf,'hf');st(arc(R,PI,ph),c.A.W,'ha');st(arc(R,-PI,-ph),c.B.W,'hb2');
  const run=(sg,T)=>{const pts=[[x,-sg*y],[x+.35*R+Wf,-sg*y],[x+.35*R+Wf+(sp-y),-sg*sp]],l1=pts[1][0]-pts[0][0],l2=Math.SQRT2*(sp-y);
   const xe=pts[2][0]+Math.max(.3*R,T?T.L-l1-l2:0),d=`M${P(...pts[0])}L${P(...pts[1])}L${P(...pts[2])}H${xe.toFixed(3)}`;return {d,xe}};
  const a=run(1,c.T2),b=run(-1,c.T3),xe=Math.max(a.xe,b.xe),yy=sp;
  if(c.T2){st(a.d,W2,'ht');st(b.d,W3,'ht')}else{st(a.d,Wf,'hf');st(b.d,Wf,'hf')}
  const xq=xe+.4*R;st(`M${P(a.xe,-yy)}H${xq.toFixed(3)}`,Wf,'hf');st(`M${P(b.xe,yy)}H${xq.toFixed(3)}`,Wf,'hf');
  const g=y-W2/2,g3=y-W3/2;ex.push({t:'R',x:x+.12*R,y0:-g,y1:g3});
  port(0,-R-F,0,'start',-1);port(1,xq,-yy,'end',-1,Math.max(Wf,W2));port(2,xq,yy,'end',1,Math.max(Wf,W3));
  lab.push({t:n(c.A.Z,1)+' Ω',x:0,y:-R+c.A.W/2,an:'middle',dy:2},{t:n(c.B.Z,1)+' Ω',x:0,y:R-c.B.W/2,an:'middle',dy:-2});
  bb=[-R-F,xq,-Math.max(R+c.A.W/2,yy+W2/2),Math.max(R+c.B.W/2,yy+W3/2)];
 }else if(c.kind==='brl'){
  const X=c.A.L/2,Y=c.B.L/2,F=.8*X;
  st(`M${P(-X-F,-Y)}H${(-X).toFixed(3)}M${P(X,-Y)}H${(X+F).toFixed(3)}M${P(-X-F,Y)}H${(-X).toFixed(3)}M${P(X,Y)}H${(X+F).toFixed(3)}`,Wf,'hf');
  st(`M${P(-X,-Y-c.A.W/2)}V${(Y+c.A.W/2).toFixed(3)}M${P(X,-Y-c.A.W/2)}V${(Y+c.A.W/2).toFixed(3)}`,c.B.W,'hb2');
  st(`M${P(-X-c.B.W/2,-Y)}H${(X+c.B.W/2).toFixed(3)}M${P(-X-c.B.W/2,Y)}H${(X+c.B.W/2).toFixed(3)}`,c.A.W,'ha');
  const w=Math.max(c.A.W,Wf);port(0,-X-F,-Y,'start',-1,w);port(1,X+F,-Y,'end',-1,w);port(2,X+F,Y,'end',1,w);port(3,-X-F,Y,'start',1,w);
  lab.push({t:n(c.A.Z,1)+' Ω',x:0,y:-Y+c.A.W/2,an:'middle',dy:2},{t:n(c.B.Z,1)+' Ω',x:-X+c.B.W/2,y:0,an:'start',dy:0,pad:1});
  bb=[-X-F,X+F,-Y-Math.max(c.A.W,Wf)/2,Y+Math.max(c.A.W,Wf)/2];
 }else{
  const LA=c.A.L,LB=c.B.L,R=(2*LA+4*LB)/2/PI,F=.5*R,h=(LA+LB/2)/R,a2=PI/2+h,a1=PI/2+LB/2/R,a3=PI/2-LB/2/R,a4=PI/2-h,q=(a,r)=>[r*Math.cos(a),-r*Math.sin(a)];
  for(const a of [a1,a2,a3,a4])st(`M${P(...q(a,R))}L${P(...q(a,R+F))}`,Wf,'hf');
  st(arc(R,a2,a1),c.A.W,'ha');st(arc(R,a3,a4),c.A.W,'ha');st(arc(R,a1,a3),c.B.W,'hb2');st(arc(R,a4,a2-2*PI),c.B.W,'hb2');
  const e=[a1,a2,a3,a4].map(a=>q(a,R+F));
  port(0,e[0][0]-Wf/2,e[0][1],'end',0);port(1,e[1][0],e[1][1],'end',0);port(2,e[2][0]+Wf/2,e[2][1],'start',0);port(3,e[3][0],e[3][1],'start',0);
  const m=q(a1*.25+a2*.75,R-c.A.W/2);if(!c.eq)lab.push({t:n(c.A.Z,1)+' Ω',x:m[0],y:m[1],an:'start',dy:0,pad:1});lab.push({t:n(c.B.Z,1)+' Ω',x:0,y:-R+c.B.W/2,an:'middle',dy:2},{t:'3λ/4',x:0,y:R-c.B.W/2,an:'middle',dy:-2});
  bb=[Math.min(...e.map(v=>v[0]))-Wf/2,Math.max(...e.map(v=>v[0]))+Wf/2,Math.min(...e.map(v=>v[1])),R+c.B.W/2];
 }
 const padX=c.kind==='rat'?108:18,top=56,bot=78,bw=bb[1]-bb[0],bh=bb[3]-bb[2],k=Math.min((VW-2*padX)/bw,330/bh),HH=bh*k+top+bot;
 const ox=VW/2-(bb[0]+bb[1])/2*k,oy=top-bb[2]*k,X=x=>ox+x*k,Y=y=>oy+y*k;
 svg.setAttribute('viewBox',`0 0 ${VW} ${HH.toFixed(0)}`);
 let h=`<g transform="translate(${ox.toFixed(2)} ${oy.toFixed(2)}) scale(${k.toFixed(4)})">`+p.map(q=>`<path class="${q.k}" d="${q.d}" stroke-width="${q.w.toFixed(3)}" stroke-linejoin="round"/>`).join('')+'</g>';
 for(const q of ex){const x=X(q.x),a=Y(q.y0),b=Y(q.y1),m=(a+b)/2,hh=Math.max(10,b-a+6);h+=`<rect x="${x-6}" y="${m-hh/2}" width="12" height="${hh}" rx="2" style="fill:var(--ink)"/><text class="htx" x="${x-12}" y="${m+5}" text-anchor="end">R = ${n(c.R,1)} Ω</text>`}
 const drv=S.drv[c.kind],ro=M.ROLE[c.kind][drv];
 for(const q of lab){
  if(q.t){h+=`<text class="htx" x="${X(q.x)+(q.pad?8:0)}" y="${Y(q.y)+(q.dy>0?18:q.dy<0?-8:5)}" text-anchor="${q.an}">${q.t}</text>`;continue}
  const z=s[q.k][drv],D=q.k===drv,nm=`${q.k+1}`+(c.kind==='rat'?{0:' Σ',3:' Δ'}[q.k]||'':''),w=(q.w||Wf)*k/2,x=X(q.x)+(c.kind==='rat'&&!q.dy?(q.an==='end'?-6:6):0);
  const l1=D?`พอร์ต ${nm} · ป้อน`:`พอร์ต ${nm}`+(ro.i===q.k?' · แยก':''),l2=D?`RL ${M.db(z)<-60?'> 60':n(-M.db(z),1)} dB`:M.db(z)<-60?'< −60 dB':`${n(M.db(z),1).replace('-','−')} dB ∠${n(M.wrap(M.arg(z)),0).replace('-','−')}°`;
  const y=q.dy<0?Y(q.y)-w-24:q.dy>0?Y(q.y)+w+18:Y(q.y)+4;
  h+=`<text class="htx${D?' d':''}" x="${x}" y="${y}" text-anchor="${q.an}">${l1}</text><text class="htx${D?' d':' m'}" x="${x}" y="${y+17}" text-anchor="${q.an}">${l2}</text>`;
 }
 const nice=[.5,1,2,5,10,20,50,100,200,500].reduce((a,b)=>b*k<=130?b:a,.5);
 h+=`<path d="M20 ${HH-14}v-6h${nice*k}v6" style="fill:none;stroke:var(--ink);stroke-width:1.6"/><text class="htx m" x="${28+nice*k}" y="${HH-13}">${nice} mm</text>`;
 svg.innerHTML=h;
 return [bw,bh];
}

/* ---------- charts ---------- */
function frame(id,ylo,yhi,yt,unit){
 const svg=$(id),W=svg.clientWidth,Ht=svg.clientHeight;if(!W)return null;svg.setAttribute('viewBox',`0 0 ${W} ${Ht}`);
 const f0=S.d.f0,x0=46,x1=W-12,y0=22,y1=Ht-28,X=x=>x0+(x-.5)*(x1-x0),Y=v=>y1-(Math.min(yhi,Math.max(ylo,v))-ylo)/(yhi-ylo)*(y1-y0);
 let s=yt.map(v=>`<line class="ax" x1="${x0}" x2="${x1}" y1="${Y(v)}" y2="${Y(v)}"/><text class="lb" x="${x0-6}" y="${Y(v)+4}" text-anchor="end">${String(v).replace('-','−')}</text>`).join('')+`<text class="lb" x="${x0-6}" y="12" text-anchor="end">${unit}</text>`;
 for(const x of W<420?[.5,1,1.5]:[.5,.75,1,1.25,1.5])s+=`<text class="lb" x="${X(x)}" y="${Ht-8}" text-anchor="${x===.5?'start':x===1.5?'end':'middle'}">${n(x*f0,f0<1?3:2)}${x===1.5?' GHz':''}</text>`;
 return {svg,s,X,Y,y0,y1,lo:ylo,hi:yhi};
}
const path=(A,F,fn,k,brk)=>{let d='',pv=null;for(const a of A){const v=fn(a.s);if(brk&&(v<F.lo||v>F.hi)){pv=null;continue}d+=(pv===null||brk&&Math.abs(v-pv)>brk?'M':'L')+F.X(a.x).toFixed(1)+' '+F.Y(v).toFixed(1);pv=v}return `<path class="${k}" d="${d}"/>`};
const mark=F=>`<line class="hmk" x1="${F.X(S.x)}" x2="${F.X(S.x)}" y1="${F.y0}" y2="${F.y1}"/>`;
const dots=(F,v,k)=>`<circle class="dot ${k}" cx="${F.X(S.x)}" cy="${F.Y(v)}" r="5"/>`;
function ticks(lo,hi){const st=[.1,.2,.5,1,2,5,10,15,30,45,90].find(q=>(hi-lo)/q<=6)||90,o=[];for(let v=Math.ceil(lo/st-1e-9)*st;v<=hi+1e-9;v+=st)o.push(+v.toFixed(2));return o}
let last=null;
function plots(c,s,bw){
 const drv=S.drv[c.kind],ro=M.ROLE[c.kind][drv],A=[];for(let i=0;i<=160;i++){const x=.5+i/160;A.push({x,s:M.smat(c,x*S.d.f0,S.d)})}
 const F=frame('h-p1',-50,0,[0,-10,-20,-30,-40,-50],'dB');if(!F)return;
 let h=F.s;const f0=S.d.f0,cl=x=>Math.min(1.5,Math.max(.5,x));
 if(bw[0]&&bw[0][2]>.05)h=`<rect class="hbw" x="${F.X(cl(bw[0][0]/f0))}" y="${F.y0}" width="${F.X(cl(bw[0][1]/f0))-F.X(cl(bw[0][0]/f0))}" height="${F.y1-F.y0}"/>`+h;
 h+=mark(F);const cs=['hc1','hc2','hc3','hc4'],N=c.ports.length,leg=[];
 /* fixed roles: dashed ink = reflection, blue and red = outputs, green dotted = isolation */
 const items=[[drv,'hc1','การสะท้อน · match',''],[ro.o[0],'hc2','เอาต์พุต · output','c']];if(ro.o.length>1)items.push([ro.o[1],'hc3','เอาต์พุต · output','r']);if(ro.i!==undefined)items.push([ro.i,'hc4','ไอโซเลชัน · isolation','']);
 for(const [i,k] of items)h+=path(A,F,z=>M.db(z[i][drv]),k);
 for(const [i,,,q] of items)if(M.db(s[i][drv])>-50)h+=dots(F,M.db(s[i][drv]),q);
 F.svg.innerHTML=h;
 $('h-leg').innerHTML=items.map(([i,k,t])=>`<span><svg viewBox="0 0 26 8"><path class="${k}" d="M0 4H26"/></svg>|S<sub>${i+1}${drv+1}</sub>| ${t}</span>`).join('')+(bw[0]&&bw[0][2]>.05?`<span>พื้นฟ้า = ผ่านเกณฑ์ ${S.spec} dB · shaded: within limit</span>`:'');
 const two=ro.o.length>1;$('h-bal').hidden=!two;
 if(two){
  const [a,b]=ro.o,am=z=>M.db(z[a][drv])-M.db(z[b][drv]),pr=z=>M.arg(z[a][drv])-M.arg(z[b][drv]),ctr=M.wrap(Math.round(pr(A[80].s)/90)*90),ph=z=>ctr+M.wrap(pr(z)-ctr);
  $('h-t2').innerHTML=`|S<sub>${a+1}${drv+1}</sub>| − |S<sub>${b+1}${drv+1}</sub>| (dB)`;$('h-t3').innerHTML=`∠S<sub>${a+1}${drv+1}</sub> − ∠S<sub>${b+1}${drv+1}</sub>`;
  const near=A.filter(q=>q.x>=.7&&q.x<=1.3),rg=(fn,m)=>{const v=near.map(q=>fn(q.s)),mid=fn(A[80].s),e=Math.max(m,...v.map(t=>Math.abs(t-mid)));return [mid-e*1.1,mid+e*1.1]};
  const [l,u]=rg(am,1),F2=frame('h-p2',l,u,ticks(l,u),'dB');F2.svg.innerHTML=F2.s+mark(F2)+path(A,F2,am,'hc2',99)+dots(F2,am(s),'c');
  const [l3,u3]=rg(ph,10),F3=frame('h-p3',l3,u3,ticks(l3,u3),'°');F3.svg.innerHTML=F3.s+mark(F3)+path(A,F3,ph,'hc2',180)+dots(F3,ph(s),'c');
 }
}

/* ---------- main ---------- */
function ui(){
 const d=S.d,c=M.design(S.k,d),drv=S.drv[S.k],ro=M.ROLE[S.k][drv],s=M.smat(c,d.f0*S.x,d),bw=M.bands(c,d,S.spec);
 for(const b of $('h-seg').children)b.setAttribute('aria-pressed',b.dataset.k===S.k);
 for(const e of document.querySelectorAll('#coup [data-c]'))e.hidden=e.dataset.c!==S.k;
 $('h-splito').textContent=n(d.split,1).replace('-','−')+' dB';$('h-xo').textContent=n(d.f0*S.x,3);
 $('h-drv').innerHTML='<span>ป้อนที่พอร์ต <small>Drive port</small></span>'+c.ports.map((_,i)=>`<button class="btn${i===drv?' on':''}" data-i="${i}" aria-pressed="${i===drv}">${i+1}${S.k==='rat'?{0:' Σ',3:' Δ'}[i]||'':''}</button>`).join('');
 const size=layout(c,s);
 /* dimensions */
 const feed=M.line(d.z0,1,{...d,dw:0,de:0}),col={A:'var(--cob)',B:'var(--red)',B3:'var(--red)',T2:'var(--ok)',T3:'var(--ok)'},nm={A:'A',B:'B',B3:'B (3λ/4)',T2:'T₂',T3:'T₃'};
 const rows=c.sec.map(([k,w,q])=>[`<i style="background:${col[k]}"></i>${nm[k]} <small>${w}</small>`,n(q.Z,2),mm(q.W),mm(q.L),n(q.ee,3)]);
 rows.push([`<i style="background:var(--mut)"></i>Z<sub>0</sub> <small>สายป้อน · feed</small>`,n(d.z0,2),mm(feed.W),'—',n(feed.ee,3)]);
 last={c,feed};
 $('h-tab').innerHTML=`<table><tr><th>ช่วง · Section</th><th>Z (Ω)</th><th>W (mm)</th><th>ℓ (mm)</th><th>ε<sub>eff</sub></th></tr>${rows.map(r=>`<tr>${r.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</table>`;
 const extra=S.k==='wil'?`R = ${n(c.R,1)} Ω (E24: ${+M.e24(c.R).toPrecision(3)} Ω)`:S.k==='rat'?`รัศมีเฉลี่ยของวงแหวน · mean ring radius = ${mm((2*c.A.L+4*c.B.L)/2/PI)} mm`:`ระยะกึ่งกลางถึงกึ่งกลาง · centre to centre: ${mm(c.A.L)} × ${mm(c.B.L)} mm`;
 $('h-tab').insertAdjacentHTML('beforeend',`<p class="note" style="margin:8px 12px">${extra}</p>`);
 /* checks */
 const all=[...c.sec.map(q=>q[2]),feed],wmin=Math.min(...all.map(q=>q.W)),wide=c.sec.map(q=>q[2]).find(q=>q.W>q.L/q.q*.5),vd=$('h-vd');
 const bad=!all.every(q=>q.W>0)||wmin<.15;
 const f0s=M.smat(c,d.f0,d),miss=!bw[0];
 vd.className='verdict '+(bad||miss||wide?'bad':'ok');
 vd.innerHTML=bad?`เส้นแคบสุด ${n(wmin,3)} mm กัดยาก · Narrowest line is hard to etch; use a thicker substrate, lower ε<sub>r</sub> or a smaller split`
  :miss?`ที่ f<sub>0</sub> ยังไม่ผ่านเกณฑ์ ${S.spec} dB · Return loss or isolation misses ${S.spec} dB at f<sub>0</sub>`
  :wide?`เส้นกว้างเกินครึ่งหนึ่งของ λ/4 ผลของรอยต่อจะมาก · A line is wider than half its λ/4 length, so junction effects will be large; use a thinner substrate`
  :`ผ่านเกณฑ์ ${S.spec} dB ช่วง ${n(bw[0][0],3)}–${n(bw[0][1],3)} GHz (${n(bw[0][2],1)}%) · Match and isolation meet ${S.spec} dB over this band`;
 /* Week 5 lab band */
 const lb=Math.abs(d.f0-1.55)<1e-9;$('h-ln').hidden=!lb;
 if(lb){let rl=99,iso=99,[p,q]=M.isoPair[S.k];for(let i=0;i<=60;i++){const z=M.smat(c,.95+i*.02,d);rl=Math.min(rl,...z.map((r,j)=>-M.db(r[j])));iso=Math.min(iso,-M.db(z[p][q]))}
  $('h-ln').innerHTML=`แย่สุดในย่าน 0.95–2.15 GHz: RL ${n(rl,1)} dB, isolation ${n(iso,1)} dB · Worst case over the whole IF band (77% wide). ${S.k==='wil'?'A multi-section Wilkinson would do better.':'This coupler is too narrow for the full band.'}`}
 /* readouts at the marker */
 const sij=(i,j)=>`|S<sub>${i+1}${j+1}</sub>|`,v=z=>(M.db(z)<-60?'< −60':n(M.db(z),2).replace('-','−'))+' dB',it=[[v(s[drv][drv]),sij(drv,drv),'match']];
 for(const o of ro.o)it.push([v(s[o][drv]),sij(o,drv),'output']);
 if(ro.i!==undefined)it.push([v(s[ro.i][drv]),sij(ro.i,drv),'isolation']);
 if(ro.o.length>1){const dp=M.wrap(M.arg(s[ro.o[0]][drv])-M.arg(s[ro.o[1]][drv]));it.push([n(dp,1).replace('-','−')+'°','ผลต่างเฟส',`port ${ro.o[0]+1} − port ${ro.o[1]+1}`])}
 const pt=s.reduce((a,r)=>a+r[drv][0]**2+r[drv][1]**2,0);it.push([n(Math.max(0,1-pt)*100,1)+'%','กำลังที่หายในวงจร','power absorbed']);
 readouts($('h-r'),it);
 $('h-wn').innerHTML=d.dw||d.de?'กราฟและค่าที่อ่านใช้ขนาดที่คลาดเคลื่อน ส่วนตารางขนาดและลายวงจรยังเป็นค่าออกแบบ · <span>Charts use the as-built values; the table and layout keep the design values.</span>':'ลองใส่ ΔW = −0.2 mm หรือ Δε<sub>r</sub> = 5% แล้วดูความถี่กลางเลื่อน · <span>Try −0.2 mm or 5% and watch the response shift.</span>';
 /* comparison */
 const tot={wil:'0°',brl:'90°',rat:'0° / 180°'};
 $('h-cmp').innerHTML=`<table><tr><th>วงจร · Circuit</th><th>เฟส · Phase</th><th>RL, iso ≥ ${S.spec} dB</th><th>±0.5 dB, ±5°</th></tr>${Object.keys(KN).map(k=>{const b=k===S.k?bw:M.bands(M.design(k,d),d,S.spec),g=q=>q?(q[2]>179?'> 180':n(q[2],1))+'%':'—';return `<tr class="${k===S.k?'on':''}"><td>${KN[k][0]} <small>${{wil:'Wilkinson',brl:'Branch-line',rat:'Rat-race'}[k]}</small></td><td>${tot[k]}</td><td>${g(b[0])}</td><td>${g(b[1])}</td></tr>`}).join('')}</table><p class="note" style="margin:8px 12px">แบนด์วิดท์เทียบกับ f<sub>0</sub> เมื่อป้อนพอร์ต 1 · Bandwidth as % of f<sub>0</sub>: match and isolation, then output balance, port 1 driven.</p>`;
 plots(c,s,bw);
 save('mw12',S);
}
function fill(){for(const k in LIM){$('h-'+k).value=S.d[k];$('h-'+k).removeAttribute('aria-invalid')}$('h-split').value=S.d.split;$('h-sub').value=S.sub;$('h-loss').checked=S.d.loss;$('h-spec').value=S.spec;$('h-x').value=S.x}
$('h-seg').addEventListener('click',e=>{const b=e.target.closest('button');if(b){S.k=b.dataset.k;ui()}});
$('h-drv').addEventListener('click',e=>{const b=e.target.closest('button');if(b){const i=b.dataset.i;S.drv[S.k]=+i;ui();$('h-drv').querySelector(`[data-i="${i}"]`).focus()}});
$('h-sub').addEventListener('change',e=>{S.sub=e.target.value;const q=SUB[S.sub];if(q){S.d.er=q.er;S.d.h=q.h;S.d.tan=q.tan}fill();ui()});
for(const k in LIM)$('h-'+k).addEventListener('input',e=>{const v=parseFloat(e.target.value);if(!(v>=LIM[k][0]&&v<=LIM[k][1])){e.target.setAttribute('aria-invalid','true');return}e.target.removeAttribute('aria-invalid');S.d[k]=v;if(k==='er'||k==='h'||k==='tan'){S.sub='own';$('h-sub').value='own'}ui()});
$('h-split').addEventListener('input',e=>{S.d.split=+e.target.value;ui()});
$('h-x').addEventListener('input',e=>{S.x=+e.target.value;ui()});
$('h-spec').addEventListener('change',e=>{S.spec=+e.target.value;ui()});
$('h-loss').addEventListener('change',e=>{S.d.loss=e.target.checked;ui()});
for(const id of ['h-p1','h-p2','h-p3']){let on=false;const el=$(id),mv=e=>{const b=el.getBoundingClientRect(),x=.5+(e.clientX-b.left-46)/(b.width-58);S.x=Math.round(Math.min(1.5,Math.max(.5,x))*200)/200;$('h-x').value=S.x;ui()};
 el.addEventListener('pointerdown',e=>{on=true;try{el.setPointerCapture(e.pointerId)}catch(_){}mv(e)});el.addEventListener('pointermove',e=>on&&mv(e));for(const q of ['pointerup','pointercancel'])el.addEventListener(q,()=>on=false)}
$('h-copy').addEventListener('click',()=>{const {c,feed}=last,d=S.d,t=[KN[S.k][1],`f0\t${d.f0} GHz`,`Z0\t${d.z0} ohm`,`P2/P3\t${n(d.split,1)} dB`,`Substrate\ter ${d.er}, h ${d.h} mm`,'','Section\tZ (ohm)\tW (mm)\tL (mm)\teeff',...c.sec.map(([k,w,q])=>`${k} (${w})\t${n(q.Z,2)}\t${n(q.W,3)}\t${n(q.L,3)}\t${n(q.ee,3)}`),`Feed\t${n(d.z0,2)}\t${n(feed.W,3)}\t\t${n(feed.ee,3)}`,...(c.R?[`R\t${n(c.R,1)} ohm`]:[])].join('\n');
 navigator.clipboard.writeText(t).then(()=>{$('h-msg').textContent='คัดลอกแล้ว · Copied'},()=>{$('h-msg').textContent='คัดลอกไม่ได้ · Copy blocked'})});
for(const [id,f0] of [['h-ex',2.4],['h-lab',1.55]])$(id).addEventListener('click',()=>{S.d={...D0,f0};S.sub='fr4';S.x=1;fill();ui()});
fill();
let w=0;new ResizeObserver(()=>{const c=$('coup').clientWidth;if(c&&c!==w){w=c;ui()}}).observe($('coup'));
return ui;
}
