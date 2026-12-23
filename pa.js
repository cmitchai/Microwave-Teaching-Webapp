/* Power amplifier tab of the Microwave teaching lab.
   PAtab(H) fills <section id="pa"> and returns its redraw function. H holds helpers from index.html.
   The maths is in PAmath (no DOM), so it can be tested on its own. State is kept in localStorage under "mw11". */
const PAmath=(()=>{
 const PI=Math.PI;
 /* Reduced conduction angle, piecewise-linear device: i = max(0, Iq + A cos t). Iq < 0 means class C. */
 function wave(Iq,A){
  const h=A<=Math.abs(Iq)?(Iq>=0?PI:0):Math.acos(-Iq/A);
  return {h,dc:(Iq*h+A*Math.sin(h))/PI,i1:(2*Iq*Math.sin(h)+A*(h+Math.sin(h)*Math.cos(h)))/PI};
 }
 /* full design at the clipping point (peak current = Imax, peak voltage swing = VDD - Vk) */
 function design(d){
  const c=Math.cos(d.al*PI/360),A=d.im/(1-c),Iq=-c*A,w=wave(Iq,A),Vs=d.vdd-d.vk;
  const R=Vs/w.i1,P=Vs*w.i1/2,Pdc=d.vdd*w.dc,eta=P/Pdc;
  const gr=(w.i1/(d.im/2))*((1-c)/2)**2;            /* gain at clipping, relative to class A */
  const G=10**(d.ga/10)*gr,Pin=P/G,B=2*PI*d.f*1e9*d.c*1e-12;
  const den=1/(R*R)+B*B;
  return {c,A,Iq,dc:w.dc,i1:w.i1,Vs,R,P,Pdc,eta,gr,G,Pin,pae:eta*(1-1/G),B,ZL:{re:1/R/den,im:B/den},
   Pd:Pdc+Pin-P,Tj:d.tc+d.rth*(Pdc+Pin-P)};
 }
 /* load-pull at the current-generator plane; drive is backed off when the load would clip the voltage */
 function pull(D,d,Yi){                               /* Yi = {re,im} admittance seen by the current source */
  const y=Math.hypot(Yi.re,Yi.im),lim=Math.min(D.i1,D.Vs*y),P=Yi.re>0?lim*lim*Yi.re/(y*y)/2:0;
  let lo=0,hi=D.A;
  if(lim<D.i1*(1-1e-9)){for(let k=0;k<50;k++){const m=(lo+hi)/2;wave(D.Iq,m).i1<lim?lo=m:hi=m}}else lo=D.A;
  const Pdc=d.vdd*wave(D.Iq,lo).dc;
  return {P,Pdc,eta:Pdc>0?P/Pdc:0,vlim:lim<D.i1*(1-1e-6)};
 }
 /* contour of P = x * Popt as admittances at the current generator (Cripps) */
 function contour(D,x,N=40){
  const pts=[],m=Math.sqrt(1-x*x);
  for(let k=0;k<=N;k++){const X=m*(2*k/N-1),q=x*x+X*X;pts.push({re:x/q/D.R,im:-X/q/D.R})}    /* series arc, current limited */
  for(let k=0;k<=N;k++){const b=m*(2*k/N-1);pts.push({re:x/D.R,im:b/D.R})}                    /* shunt arc, voltage limited */
  return pts;
 }
 /* power sweep with soft turn-on (softplus) and a Rapp-type knee, p = 3 */
 const SOFT=.08,KP=3;
 function sweep(D,d){
  const s=SOFT*d.im,N=180,out=[];
  const sp=u=>u/s>30?u:s*Math.log1p(Math.exp(u/s));
  for(let q=-30;q<=6.001;q+=.5){
   const A=D.A*10**(q/20);let dc=0,i1=0;
   for(let k=0;k<N;k++){const t=(k+.5)*PI/N,i=Math.min(d.im,sp(D.Iq+A*Math.cos(t)));dc+=i;i1+=i*Math.cos(t)}
   dc/=N;i1*=2/N;
   const v=i1*D.R,V=v/(1+(v/D.Vs)**(2*KP))**(1/(2*KP)),P=V*V/D.R/2,Pin=D.Pin*10**(q/10);
   out.push({q,Pin,P,G:P/Pin,eta:P/(d.vdd*dc),pae:(P-Pin)/(d.vdd*dc)});
  }
  const gm=Math.max(...out.map(o=>o.G)),i0=out.findIndex(o=>o.G===gm);
  const cross=db=>{const t=10*Math.log10(gm)-db;for(let i=i0+1;i<out.length;i++){const a=10*Math.log10(out[i-1].G),b=10*Math.log10(out[i].G);if(b<=t){const r=(a-t)/(a-b),l=(x,y)=>10**(Math.log10(x)+r*(Math.log10(y)-Math.log10(x)));return {P:l(out[i-1].P,out[i].P),Pin:l(out[i-1].Pin,out[i].Pin),pae:out[i-1].pae+r*(out[i].pae-out[i-1].pae)}}}return null};
  return {pts:out,gm,g0:out[0].G,p1:cross(1),p3:cross(3)};
 }
 /* ideal class-B Doherty: x = output voltage / peak, xb = break point. k = (VDD - Vk)/VDD */
 const effB=(x,k)=>PI/4*k*x;
 const effD=(x,xb,k)=>x<=xb?PI/4*k*x/xb:PI/4*k*x*x/(x*(1+xb)-xb);
 function avg(fn,papr){                               /* Rayleigh envelope, clipped at the peak */
  const m=10**(-papr/10),N=2000;let po=0,pd=0;
  for(let i=0;i<N;i++){const x=(i+.5)/N,w=2*x/m*Math.exp(-x*x/m);po+=w*x*x;pd+=w*x*x/fn(x)}
  const t=Math.exp(-1/m)*N;po+=t;pd+=t/fn(1);return po/pd;
 }
 return {wave,design,pull,contour,sweep,effB,effD,avg};
})();
if(typeof module!=='undefined')module.exports=PAmath;

function PAtab(H){
const {$,C,add,sub,div,ab,ONE,n,fz,fp,lnet,schem,grid,pick,drag,readouts,load,save}=H,M=PAmath;
const lg=x=>10*Math.log10(x),dbm=w=>lg(w)+30;
const pw=w=>w>=1?n(w,w<10?2:1)+' W':w>=1e-3?n(w*1e3,w<.1?1:0)+' mW':w>0?(w*1e6).toPrecision(2)+' µW':'0 W';
const sb=(a,b)=>`${a}<sub>${b}</sub>`,ts=(a,b)=>`${a}<tspan baseline-shift="sub" font-size="10">${b}</tspan>`;
$('pa').innerHTML=`<style>
.pap{width:100%;display:block;height:clamp(230px,27vw,300px)}.pap.s{height:clamp(200px,22vw,240px)}
.pa1{fill:none;stroke:var(--cob);stroke-width:2.6}.pa2{fill:none;stroke:var(--red);stroke-width:2.6}.pa3{fill:none;stroke:var(--ink);stroke-width:1.6;stroke-dasharray:6 5}.pa4{fill:none;stroke:var(--mut);stroke-width:1.4}
.pam{stroke:var(--ok);stroke-width:1.6;stroke-dasharray:4 3}.pad{fill:var(--ok);stroke:var(--bg);stroke-width:2}
.pat1,.pat2,.pat3,.pat4{font:600 13px Inter,"IBM Plex Sans Thai",system-ui,sans-serif;paint-order:stroke;stroke:var(--bg);stroke-width:4px;stroke-linejoin:round}
.pat1{fill:var(--cob)}.pat2{fill:var(--red)}.pat3{fill:var(--ink)}.pat4{fill:var(--ok)}
.pah{font-size:19px;margin:20px 0 6px}.pah:first-child{margin-top:0}
.pahalf{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px}@media(max-width:560px){.pahalf{grid-template-columns:minmax(0,1fr)}}
.pasl{display:grid;grid-template-columns:minmax(0,1fr) 4.5em;gap:10px;align-items:center;margin:4px 0 10px}.pasl output{font:600 18px "Space Grotesk",system-ui,sans-serif;text-align:right;font-variant-numeric:tabular-nums}
#pa .read{display:flex;flex-wrap:wrap}#pa .read div{flex:1 1 140px}
#pa .seg{margin-bottom:22px}#pa .seg .btn{flex:1 1 150px}#pa input[aria-invalid=true]{border-color:var(--red)}
.pads{width:100%;max-width:560px;display:block;margin:0 auto}
</style>
<div class="wrap">
 <h2 style="font-size:clamp(24px,3vw,32px);margin-bottom:14px">ออกแบบวงจรขยายกำลัง <small>Power amplifier design</small></h2>
 <div class="row seg" id="q-seg">
  <button class="btn" data-p="cls">คลาสและโหลดไลน์<span>Class &amp; load line</span></button>
  <button class="btn" data-p="lp">โหลดพูลและการแมตช์<span>Load-pull &amp; output match</span></button>
  <button class="btn" data-p="sw">กวาดกำลังอินพุต<span>Power sweep, P1dB, PAE</span></button>
  <button class="btn" data-p="doh">โดเฮอร์ตี<span>Doherty back-off efficiency</span></button>
 </div>
 <div class="tool">
 <div>
  <div data-q="cls">
   <h3 class="pah">โหลดไลน์พลวัต <small>Dynamic load line on the I–V plane</small></h3>
   <svg class="pap" id="q-iv" role="img" aria-label="Transistor I-V curves with the dynamic load line"></svg>
   <h3 class="pah">รูปคลื่นที่เดรน <small>Drain voltage and current</small></h3>
   <svg class="pap s" id="q-wf" role="img" aria-label="Drain voltage and current waveforms over two cycles"></svg>
   <h3 class="pah">ผลของมุมนำกระแส <small>Effect of conduction angle</small></h3>
   <div class="pahalf"><svg class="pap s" id="q-ea" role="img" aria-label="Drain efficiency versus conduction angle"></svg><svg class="pap s" id="q-ga" role="img" aria-label="Output power and gain relative to class A versus conduction angle"></svg></div>
  </div>
  <div data-q="lp">
   <h3 class="pah">คอนทัวร์กำลังขาออก <small>Output power contours on the load plane (Z<sub>0</sub> = 50 Ω)</small></h3>
   <svg class="chart" id="q-sm" role="img" aria-label="Smith chart with load-pull power contours"></svg>
   <p class="hint">คลิกหรือลากเพื่อเลือก Γ<sub>L</sub> · <span class="en">Click or drag to choose the load. Contours are 1, 2 and 3 dB below maximum power.</span></p>
   <div class="row" style="margin-top:10px"><button class="btn" id="q-opt">กลับไปจุดกำลังสูงสุด · Back to maximum power</button></div>
   <div class="read" id="q-rl"></div>
   <h3 class="pah">วงจรแมตช์เอาต์พุต <small>Output matching network, 50 Ω to Z<sub>L</sub></small></h3>
   <div class="mn" id="q-mn"></div>
  </div>
  <div data-q="sw">
   <h3 class="pah">กำลังขาออกและกำลังขาเข้า <small>Output power vs input power (AM/AM)</small></h3>
   <svg class="pap" id="q-s1" role="img" aria-label="Output power versus input power with compression points"></svg>
   <h3 class="pah">อัตราขยายและประสิทธิภาพ <small>Gain and efficiency vs output power</small></h3>
   <div class="pahalf"><svg class="pap s" id="q-s2" role="img" aria-label="Gain versus output power"></svg><svg class="pap s" id="q-s3" role="img" aria-label="Drain efficiency and PAE versus output power"></svg></div>
   <div class="read" id="q-rs" style="margin-top:14px"></div>
   <p class="note" style="margin-top:0">เส้นโค้งมาจากแบบจำลองเพื่อการสอน ไม่ใช่ผลวัด · These curves come from a teaching model with a soft turn-on and a smooth knee. They are not measurements, and at full drive they read about 1 dB below the ideal P<sub>out</sub> beside them because the knee is rounded.</p>
  </div>
  <div data-q="doh">
   <h3 class="pah">ประสิทธิภาพขณะลดกำลัง <small>Efficiency vs output back-off</small></h3>
   <svg class="pap" id="q-d1" role="img" aria-label="Efficiency versus output back-off for Doherty and class B"></svg>
   <label for="q-obo">จุดหักที่กำลังต่ำกว่าสูงสุด <small>Back-off break point (dB); 6 dB is the symmetric Doherty</small></label><div class="pasl"><input id="q-obo" type="range" min="4" max="12" step="0.1"><output id="q-obov"></output></div>
   <label for="q-papr">PAPR ของสัญญาณ <small>Peak-to-average power ratio (dB)</small></label><div class="pasl"><input id="q-papr" type="range" min="3" max="12" step="0.5"><output id="q-paprv"></output></div>
   <div class="read" id="q-rd"></div>
   <h3 class="pah">วงจรรวมกำลัง <small>Combiner with this transistor as the main device</small></h3>
   <svg class="pads" id="q-ds" viewBox="0 0 460 270" role="img" aria-label="Doherty combiner schematic"></svg>
  </div>
 </div>
 <div>
  <fieldset>
   <legend>ทรานซิสเตอร์ <small>Transistor</small></legend>
   <label style="grid-column:1/-1">ชุดตัวอย่าง <small>Example</small><select id="q-pre"><option value="gan">GaN HEMT 10 W, 28 V (CGH40010), 3.7 GHz</option><option value="ideal">ทรานซิสเตอร์อุดมคติ · Ideal: 10 V, 1 A, no knee</option><option value="own">ค่าของฉัน · My values</option></select></label>
   <label>V<sub>DD</sub> (V)<input id="q-vdd" type="number" step="any" inputmode="decimal"></label>
   <label>V<sub>knee</sub> (V)<input id="q-vk" type="number" step="any" inputmode="decimal"></label>
   <label>I<sub>max</sub> (A)<input id="q-im" type="number" step="any" inputmode="decimal"></label>
   <label>C<sub>ds</sub> (pF)<input id="q-c" type="number" step="any" inputmode="decimal"></label>
   <label>f (GHz)<input id="q-f" type="number" step="any" inputmode="decimal"></label>
   <label>อัตราขยายคลาส A (dB)<input id="q-ga1" type="number" step="any" inputmode="decimal" aria-label="Class A gain in dB"></label>
   <label>R<sub>θJC</sub> (°C/W)<input id="q-rth" type="number" step="any" inputmode="decimal"></label>
   <label>T<sub>case</sub> (°C)<input id="q-tc" type="number" step="any" inputmode="decimal"></label>
   <label>T<sub>J,max</sub> (°C)<input id="q-tj" type="number" step="any" inputmode="decimal"></label>
  </fieldset>
  <p class="note" id="q-src"></p>
  <label for="q-al">มุมนำกระแส α <small>Conduction angle (°)</small></label>
  <div class="pasl"><input id="q-al" type="range" min="90" max="360" step="1"><output id="q-alv"></output></div>
  <div class="row" id="q-cl"><button class="btn" data-a="360">A</button><button class="btn" data-a="190">AB</button><button class="btn" data-a="180">B</button><button class="btn" data-a="120">C</button></div>
  <fieldset><label>เป้าหมาย P<sub>out</sub> (W) <small>Target output power</small><input id="q-pt" type="number" step="any" inputmode="decimal"></label></fieldset>
  <div class="verdict" id="q-vd" role="status"></div>
  <div class="read" id="q-r"></div>
  <div class="concept" data-q="cls">
   <h3>แนวคิด <small>Concept</small></h3>
   <p class="f">I<sub>1</sub> = (I<sub>max</sub>/2π)·(α − sin α)/(1 − cos(α/2))</p>
   <p class="f">I<sub>DC</sub> = (I<sub>max</sub>/2π)·(2 sin(α/2) − α cos(α/2))/(1 − cos(α/2))</p>
   <p class="f">R<sub>opt</sub> = (V<sub>DD</sub> − V<sub>knee</sub>)/I<sub>1</sub> &nbsp;·&nbsp; P<sub>out</sub> = ½(V<sub>DD</sub> − V<sub>knee</sub>)I<sub>1</sub> &nbsp;·&nbsp; η = P<sub>out</sub>/(V<sub>DD</sub>I<sub>DC</sub>)</p>
   <p>วงจรขยายสัญญาณเล็กใช้การแมตช์คอนจูเกต แต่วงจรขยายกำลังเลือกโหลดให้แรงดันและกระแสแกว่งได้เต็มที่พร้อมกัน เมื่อลดมุมนำกระแส ประสิทธิภาพสูงขึ้น แต่ต้องป้อนกำลังขาเข้ามากขึ้นจึงเสียอัตราขยาย คลาส B เสีย 6 dB เทียบกับคลาส A <span class="en">A power amplifier uses a load-line match, not a conjugate match: the load lets voltage and current swing fully at the same time. Harmonics are assumed to be short-circuited.</span></p>
  </div>
  <div class="concept" data-q="lp">
   <h3>แนวคิด <small>Concept</small></h3>
   <p class="f">Y<sub>L</sub> = 1/R<sub>opt</sub> − jωC<sub>ds</sub></p>
   <p class="f">|Z| &lt; R<sub>opt</sub>: P = ½I<sub>1</sub>²R &nbsp;·&nbsp; |Z| &gt; R<sub>opt</sub>: P = ½(V<sub>DD</sub> − V<sub>knee</sub>)²G</p>
   <p>โหลดต้องหักล้าง C<sub>ds</sub> เพื่อให้แหล่งกระแสภายในเห็น R<sub>opt</sub> คอนทัวร์แต่ละเส้นประกอบด้วยส่วนโค้งสองส่วน ด้านหนึ่งถูกจำกัดด้วยกระแส อีกด้านถูกจำกัดด้วยแรงดัน จึงเป็นรูปวงรีปลายแหลม ไม่ใช่วงกลม <span class="en">Each contour joins a constant-R arc (current limited) and a constant-G arc (voltage limited), as in Cripps' load-line theory. Package parasitics are left out, so a packaged part's datasheet impedance will differ.</span></p>
  </div>
  <div class="concept" data-q="sw">
   <h3>แนวคิด <small>Concept</small></h3>
   <p class="f">G = P<sub>out</sub>/P<sub>in</sub> &nbsp;·&nbsp; PAE = (P<sub>out</sub> − P<sub>in</sub>)/P<sub>DC</sub> = η(1 − 1/G)</p>
   <p>P1dB คือกำลังขาออกที่อัตราขยายลดลง 1 dB จากค่าสูงสุด คลาส AB มักอิ่มตัวแบบค่อยเป็นค่อยไป ทรานซิสเตอร์ GaN จึงมักระบุค่า P3dB ด้วย PAE สูงสุดเกิดใกล้จุดอิ่มตัว ซึ่งเป็นบริเวณที่ไม่เชิงเส้น <span class="en">Best efficiency sits in the compressed region, so linearity and efficiency pull against each other. AM/PM is not modelled here because it needs the transistor's nonlinear capacitances.</span></p>
  </div>
  <div class="concept" data-q="doh">
   <h3>แนวคิด <small>Concept</small></h3>
   <p class="f">x = V<sub>out</sub>/V<sub>peak</sub>, &nbsp;x<sub>b</sub> = 10<sup>−OBO/20</sup></p>
   <p class="f">x ≤ x<sub>b</sub>: η = η<sub>B</sub>·x/x<sub>b</sub> &nbsp;·&nbsp; x &gt; x<sub>b</sub>: η = η<sub>B</sub>·x²/(x(1 + x<sub>b</sub>) − x<sub>b</sub>)</p>
   <p>ที่กำลังต่ำ ทรานซิสเตอร์หลักทำงานตัวเดียวและเห็นโหลด R<sub>opt</sub>/x<sub>b</sub> จึงอิ่มตัวเร็วและมีประสิทธิภาพสูง เมื่อกำลังเกินจุดหัก ทรานซิสเตอร์เสริมจ่ายกระแสเข้ามา ทำให้โหลดของตัวหลักลดลงจนเหลือ R<sub>opt</sub> ที่กำลังสูงสุด <span class="en">The peaking device pulls the main device's load from R<sub>opt</sub>/x<sub>b</sub> down to R<sub>opt</sub>, so efficiency stays high from the break point to peak power. Both devices are treated as ideal class B.</span></p>
  </div>
 </div>
 </div>
</div>`;

const EX={gan:{vdd:28,vk:6,im:3.5,c:1.3,f:3.7,ga:17,rth:8,tc:85,tj:225,al:190,pt:10},ideal:{vdd:10,vk:0,im:1,c:0,f:1,ga:20,rth:10,tc:25,tj:150,al:360,pt:2}};
const S=load('mw11',{sub:'cls',ex:'gan',d:{...EX.gan},gl:null,obo:6,papr:8});
S.d={...EX.gan,...S.d};
const LIM={vdd:[1,200],vk:[0,100],im:[.001,200],c:[0,500],f:[.001,300],ga:[3,40],rth:[0,200],tc:[-55,200],tj:[50,400],pt:[.001,5000]};
const inp=k=>$(k==='ga'?'q-ga1':'q-'+k),ok=(k,v)=>isFinite(v)&&v>=LIM[k][0]&&v<=LIM[k][1]&&!(k==='vk'&&v>=.8*S.d.vdd)&&!(k==='vdd'&&S.d.vk>=.8*v);
const cls=a=>a>=359?'A':a>182?'AB':a>=178?'B':'C';
function fill(){for(const k in LIM){inp(k).value=+(+S.d[k]).toFixed(4);inp(k).removeAttribute('aria-invalid')}$('q-pre').value=S.ex;$('q-al').value=S.d.al;$('q-obo').value=S.obo;$('q-papr').value=S.papr}

/* line plot: o = {x:[a,b], y:[a,b], xt, yt, xl, yl, s:[{c,p,t,tc,at}], v:[x], dots:[{x,y,t}], extra(X,Y)} */
function plot(id,o){
 const g=$(id),W=g.clientWidth,Ht=g.clientHeight;if(!W)return;g.setAttribute('viewBox',`0 0 ${W} ${Ht}`);
 const l=44,r=W-14,t=26,b=Ht-40,X=v=>l+(v-o.x[0])/(o.x[1]-o.x[0])*(r-l),Y=v=>b-(v-o.y[0])/(o.y[1]-o.y[0])*(b-t);
 const f=v=>String(+v.toFixed(3)).replace('-','−');let s=`<clipPath id="${id}c"><rect x="${l}" y="${t-3}" width="${r-l}" height="${b-t+6}"/></clipPath>`;
 for(const v of o.yt)s+=`<line class="ax" x1="${l}" x2="${r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="lb" x="${l-7}" y="${Y(v)+4}" text-anchor="end">${f(v)}</text>`;
 for(const v of o.xt)s+=`<line class="ax" x1="${X(v)}" x2="${X(v)}" y1="${t}" y2="${b}"/><text class="lb" x="${X(v)}" y="${b+17}" text-anchor="middle">${f(v)}</text>`;
 s+=`<text class="lb" x="${l}" y="14">${o.yl}</text><text class="lb" x="${(l+r)/2}" y="${Ht-9}" text-anchor="middle">${o.xl}</text><g clip-path="url(#${id}c)">`;
 for(const q of o.s)s+=`<path class="${q.c}" d="M${q.p.filter(p=>isFinite(p[0])&&isFinite(p[1])).map(p=>X(p[0]).toFixed(1)+' '+Y(p[1]).toFixed(1)).join('L')}"/>`;
 for(const v of o.v||[])s+=`<line class="pam" x1="${X(v)}" x2="${X(v)}" y1="${t}" y2="${b}"/>`;
 s+='</g>';
 for(const q of o.s)if(q.t){const [x,y,a]=q.at;s+=`<text class="${q.tc}" x="${X(x)}" y="${Y(y)}" text-anchor="${a||'start'}">${q.t}</text>`}
 for(const q of o.dots||[])s+=`<circle class="pad" cx="${X(q.x)}" cy="${Y(q.y)}" r="6"/>${q.t?`<text class="pat4" x="${X(q.x)+(q.a==='end'?-10:10)}" y="${Y(q.y)+(q.dy||5)}" text-anchor="${q.a||'start'}">${q.t}</text>`:''}`;
 g.innerHTML=s;
}
const ticks=(a,b,m=5)=>{const w=(b-a)/m,p=10**Math.floor(Math.log10(w)),k=[1,2,5,10].find(q=>q*p>=w-1e-12)*p,o=[];for(let v=Math.ceil(a/k-1e-9)*k;v<=b+1e-9*k;v+=k)o.push(+v.toFixed(9));return o};
const small=id=>$(id).clientWidth<420?4:7;

function uiCls(D){
 const d=S.d,vm=2*d.vdd*1.02,im=d.im*1.15,tan=v=>d.vk>0?Math.tanh(2.65*v/d.vk):v>0?1:0,iv=[];
 for(const q of [.2,.4,.6,.8,1])iv.push({c:'pa4',p:H.samp(k=>[k*vm,q*d.im*tan(k*vm)],160)});
 const tr=H.samp(k=>{const t=k*2*Math.PI;return[d.vdd-D.Vs*Math.cos(t),Math.max(0,D.Iq+D.A*Math.cos(t))]},240);
 const iq=Math.max(0,D.Iq);
 plot('q-iv',{x:[0,vm],y:[0,im],xt:ticks(0,vm,small('q-iv')),yt:ticks(0,im,4),xl:'V<tspan baseline-shift="sub" font-size="10">DS</tspan> (V)',yl:'I<tspan baseline-shift="sub" font-size="10">D</tspan> (A)',
  s:[...iv,{c:'pa2',p:tr}],dots:[{x:d.vdd,y:iq,t:`Q: ${n(d.vdd,1)} V, ${n(iq,2)} A`,dy:iq/im>.85?18:-9,a:iq/im>.3?'start':'start'}]});
 const v=H.samp(k=>[k*720,(d.vdd-D.Vs*Math.cos(k*4*Math.PI))/d.vdd],240),i=H.samp(k=>[k*720,Math.max(0,D.Iq+D.A*Math.cos(k*4*Math.PI))/d.im],240);
 plot('q-wf',{x:[0,720],y:[0,2.25],xt:$('q-wf').clientWidth<420?[0,180,360,540,720]:[0,90,180,270,360,450,540,630,720],yt:[0,.5,1,1.5,2],xl:'ωt (°)',yl:'V/V<tspan baseline-shift="sub" font-size="10">DD</tspan> · I/I<tspan baseline-shift="sub" font-size="10">max</tspan>',
  s:[{c:'pa1',p:v,t:ts('v','DS'),tc:'pat1',at:[180,2.08,'middle']},{c:'pa2',p:i,t:ts('i','D'),tc:'pat2',at:[360,1.08,'middle']}]});
 const cv=H.samp(k=>{const a=90+270*k;return{a,...M.design({...d,al:a})}},90),ref=M.design({...d,al:360});
 const e=D.eta*100,rp=lg(D.P/ref.P),rg=lg(D.gr);
 plot('q-ea',{x:[90,360],y:[0,100],xt:[90,180,270,360],yt:[0,25,50,75,100],xl:'α (°)',yl:'η (%)',s:[{c:'pa1',p:cv.map(q=>[q.a,q.eta*100])}],v:[d.al],dots:[{x:d.al,y:e,t:n(e,1)+'%',a:d.al>230?'end':'start',dy:-9}]});
 plot('q-ga',{x:[90,360],y:[-15,3],xt:[90,180,270,360],yt:[-15,-10,-5,0],xl:'α (°)',yl:'dB เทียบคลาส A · vs class A',s:[{c:'pa1',p:cv.map(q=>[q.a,lg(q.P/ref.P)]),t:ts('P','out'),tc:'pat1',at:[270,1.3,'middle']},{c:'pa2',p:cv.map(q=>[q.a,lg(q.gr)]),t:'Gain',tc:'pat2',at:[262,-5.6]}],v:[d.al],dots:[{x:d.al,y:rp},{x:d.al,y:rg}]});
}
const yL=D=>C(1/D.R,-D.B),g2=y=>{const q=H.sc(y,50);return div(sub(ONE,q),add(ONE,q))},y2=g=>H.sc(div(sub(ONE,g),add(ONE,g)),1/50);
/* the transistor at the right-hand end of the matching network */
const FET='<rect class="box" x="322" y="56" width="16" height="40"/><path class="wire" d="M330 36V56M330 96V116"/><text class="elb" x="344" y="81">FET</text></svg>';
function uiLp(D){
 const W=$('q-sm').clientWidth;if(!W)return;const {s,P}=grid(W,'q-sm');$('q-sm').setAttribute('viewBox',`0 0 ${W} ${W}`);
 let v='',t='';const pk=g2(yL(D));
 for(const db of [1,2,3]){
  const c=M.contour(D,10**(-db/10)).map(y=>g2(C(y.re,y.im-D.B))),N=41;
  const p=a=>a.map(q=>P(q.re,q.im).map(z=>z.toFixed(1)).join(' ')).join('L');
  v+=`<path class="pa1" d="M${p(c.slice(0,N))}"/><path class="pa1" d="M${p(c.slice(N))}"/>`;
  const e=c[N+20],[x,y]=P(e.re,e.im);if(W>=460||db===3)t+=`<text class="pat1" x="${x+5}" y="${y+4}">−${db} dB</text>`;
 }
 const g=S.gl?C(S.gl[0],S.gl[1]):pk,y=y2(g),yi=C(y.re,y.im+D.B),L=M.pull(D,S.d,yi),z=div(ONE,y),[a,b]=P(pk.re,pk.im),[gx,gy]=P(g.re,g.im);
 v+=`<circle class="dot c" cx="${a}" cy="${b}" r="6"/>`;
 $('q-sm').innerHTML=s+v+t+`<circle class="dot r" cx="${gx}" cy="${gy}" r="8"/><text class="tx" x="${gx-11}" y="${gy-10}" text-anchor="end">${ts('Γ','L')}</text>`;
 const rel=lg(L.P/D.P);
 readouts($('q-rl'),[[fz(z,1)+' Ω',sb('Z','L'),'load impedance'],[fp(g,3),sb('Γ','L'),'50 Ω'],[pw(L.P),sb('P','out'),(rel>-.005?'0.00':'−'+n(-rel,2))+' dB'],[n(L.eta*100,1)+'%','η','drain efficiency'],[L.P/D.P>.999?'สมดุล':L.vlim?'แรงดัน':'กระแส','ขีดจำกัด',L.P/D.P>.999?'balanced':L.vlim?'voltage limited':'current limited']]);
 const nets=lnet(C(z.re,-z.im),50,S.d.f*1e9);
 $('q-mn').innerHTML=nets.length?nets.map((o,i)=>`<div><h3>แบบที่ ${i+1} · Option ${i+1}</h3><p>${o.eX&&o.eX.k==='C'||o.eB&&o.eB.k==='L'?(o.eX&&o.eX.k==='C'?'มี C อนุกรม กั้นไฟตรงได้ · series C also blocks DC':'ต้องเพิ่ม C กั้นไฟตรง · add a DC-blocking capacitor'):'ผ่านความถี่ต่ำ ช่วยลดฮาร์มอนิก · low-pass, helps reduce harmonics; add a DC block'}</p>${schem(o,'l','').replace('</svg>',FET)}</div>`).join(''):'<p class="note">โหลดนี้แมตช์ไม่ได้ · This load cannot be matched.</p>';
}
function uiSw(D){
 const R=M.sweep(D,S.d),p=R.pts.map(o=>({x:dbm(o.Pin),y:dbm(o.P),g:lg(o.G),e:o.eta*100,a:o.pae*100})),q=p.filter(o=>o.g>-10),x0=p[0].x,x1=p[p.length-1].x,ym=Math.max(...p.map(o=>o.y));
 const lin=[[x0,x0+lg(R.gm)],[x1,x1+lg(R.gm)]],y0=ym-34,yT=ym+6;
 const m=[['P1dB',R.p1],['P3dB',R.p3]].filter(k=>k[1]);
 plot('q-s1',{x:[x0,x1],y:[y0,yT],xt:ticks(x0,x1,small('q-s1')),yt:ticks(y0,yT,5),xl:ts('P','in')+' (dBm)',yl:ts('P','out')+' (dBm)',s:[{c:'pa3',p:lin},{c:'pa1',p:p.map(o=>[o.x,o.y])}],dots:m.map(k=>({x:dbm(k[1].Pin),y:dbm(k[1].P),t:k[0],dy:18}))});
 const gt=Math.ceil(lg(R.gm)+2),gb=gt-10,xr=[ym-28,ym+1],xt=ticks(...xr,5);
 plot('q-s2',{x:xr,y:[gb,gt],xt,yt:ticks(gb,gt,5),xl:ts('P','out')+' (dBm)',yl:'Gain (dB)',s:[{c:'pa1',p:p.map(o=>[o.y,o.g])}],dots:m.map(k=>({x:dbm(k[1].P),y:lg(k[1].P/k[1].Pin),t:k[0],a:'end',dy:16}))});
 const bp=R.pts.reduce((a,b)=>b.pae>a.pae?b:a);
 plot('q-s3',{x:xr,y:[0,100],xt,yt:[0,25,50,75,100],xl:ts('P','out')+' (dBm)',yl:'%',s:[{c:'pa2',p:p.map(o=>[o.y,o.e]),t:'η',tc:'pat2',at:[ym-3,Math.min(94,Math.max(...p.map(o=>o.e))+5),'end']},{c:'pa1',p:p.map(o=>[o.y,o.a]),t:'PAE',tc:'pat1',at:[ym-6,6]}],dots:[{x:dbm(bp.P),y:bp.pae*100}]});
 readouts($('q-rs'),[[n(lg(R.gm),1)+' dB','อัตราขยายสูงสุด','peak gain'],...m.map(k=>[n(dbm(k[1].P),1)+' dBm',k[0],pw(k[1].P)]),[n(bp.pae*100,1)+'%','PAE สูงสุด','peak PAE'],[n(dbm(bp.Pin),1)+' dBm',sb('P','in')+' ที่ PAE สูงสุด','input at peak PAE'],[n(dbm(bp.P),1)+' dBm',sb('P','out')+' ที่ PAE สูงสุด','output at peak PAE']]);
}
function uiD(){
 const d=S.d,B=M.design({...d,al:180}),k=B.Vs/d.vdd,xb=10**(-S.obo/20),fD=x=>M.effD(x,xb,k),fB=x=>M.effB(x,k);
 $('q-obov').textContent=n(S.obo,1)+' dB';$('q-paprv').textContent=n(S.papr,1)+' dB';
 const cu=f=>H.samp(t=>{const b=-16*(1-t);return[b,f(10**(b/20))*100]},160),pk=fB(1)*100;
 plot('q-d1',{x:[-16,0],y:[0,100],xt:[-15,-12,-9,-6,-3,0],yt:[0,25,50,75,100],xl:'เทียบกับกำลังสูงสุด · Relative to peak (dB)',yl:'η (%)',
  s:[{c:'pa3',p:cu(fB),t:'Class B',tc:'pat3',at:[-5,fB(10**(-.25))*100-9]},{c:'pa1',p:cu(fD),t:'Doherty',tc:'pat1',at:[-S.obo-1,pk+4,'end']}],v:[-S.papr],dots:[{x:-S.obo,y:pk}]});
 const aD=M.avg(fD,S.papr),aB=M.avg(fB,S.papr),Pt=B.P/xb,RL=B.R*xb;
 readouts($('q-rd'),[[n(aD*100,1)+'%','ηเฉลี่ย Doherty','average with this PAPR'],[n(aB*100,1)+'%','ηเฉลี่ยคลาส B','average, class B'],[pw(Pt),'กำลังสูงสุดรวม','peak power, both devices'],[n(1/xb-1,2)+' : 1','กระแสเสริมต่อหลัก','peaking : main current'],[n(B.R/xb,1)+' → '+n(B.R,1)+' Ω','โหลดของตัวหลัก','main load, back-off → peak'],[n(RL,1)+' Ω','โหลดที่จุดรวม','combining-node load']]);
 const bx=(x,y,w,h,a,b)=>`<rect class="box" x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/><text class="elb" x="${x+w/2}" y="${y+h/2-3}" text-anchor="middle">${a}</text><text class="elb" x="${x+w/2}" y="${y+h/2+14}" text-anchor="middle">${b}</text>`;
 const tri=(x,y,a)=>`<path class="box" d="M${x} ${y-30}V${y+30}L${x+52} ${y}Z"/><text class="elb" x="${x-2}" y="${y-38}">${a}</text>`;
 $('q-ds').innerHTML=`<path class="wire" d="M8 135H40M40 60V210M40 60H92M40 210H56M124 210H140M144 60H176M262 60H300V210H192M300 135H326M412 135H436V160"/>`+tri(92,60,'ตัวหลัก · Main')+tri(140,210,'ตัวเสริม · Peaking')+bx(56,190,68,40,'λ/4','input')+bx(176,38,86,44,'λ/4',n(B.R,1)+' Ω')+bx(326,113,86,44,'λ/4',n(Math.sqrt(RL*50),1)+' Ω')+`<rect class="box" x="428" y="160" width="16" height="40"/><path class="wire" d="M436 200V214M426 214H446"/><text class="elb" x="422" y="236">50 Ω</text><circle class="dot c" cx="300" cy="135" r="6"/><text class="elb" x="${290}" y="140" text-anchor="end">${n(RL,1)} Ω</text>`;
}
function ui(){
 const d=S.d,D=M.design(d),k=cls(d.al);
 for(const b of $('q-seg').children)b.setAttribute('aria-pressed',b.dataset.p===S.sub);
 for(const e of document.querySelectorAll('#pa [data-q]'))e.hidden=e.dataset.q!==S.sub;
 $('q-alv').textContent=d.al+'°';for(const b of $('q-cl').children)b.classList.toggle('on',b.textContent===k);
 $('q-src').innerHTML=S.ex==='gan'?'จากดาต้าชีต CGH40010: I<sub>max</sub> 3.5 A, C<sub>ds</sub> 1.3 pF, R<sub>θJC</sub> 8 °C/W, T<sub>J,max</sub> 225 °C ส่วน V<sub>knee</sub> 6 V และอัตราขยายคลาส A 17 dB เป็นค่าสมมติ <span class="en">Datasheet typical results at 3.7 GHz: 12.5 W and 65% at saturation. The ideal load-line result below gives more power because it leaves out losses and packaging. V<sub>knee</sub> and class A gain are assumed.</span>':S.ex==='ideal'?'ใช้ตรวจกับตำรา: คลาส A ได้ η = 50% คลาส B ได้ 78.5% · <span class="en">Use this to check against the textbook: class A gives 50%, class B gives 78.5%.</span>':'ค่าที่คุณกำหนดเอง · Your own values';
 const pOk=D.P>=d.pt,tOk=D.Tj<=d.tj,gOk=D.G>1,vd=$('q-vd');vd.className='verdict '+(pOk&&tOk&&gOk?'ok':'bad');
 vd.innerHTML=`คลาส ${k}: `+(!gOk?'อัตราขยายต่ำกว่า 0 dB · No gain at this conduction angle; raise α':!pOk?`ได้เพียง ${pw(D.P)} จากเป้าหมาย ${pw(d.pt)} · Below target; raise V<sub>DD</sub> or use a larger device`:!tOk?`T<sub>J</sub> = ${n(D.Tj,0)} °C เกินขีดจำกัด · Junction too hot; cool the case or lower α`:`ผ่านเป้าหมาย เหลือ ${n(lg(D.P/d.pt),1)} dB · Meets the target with ${n(lg(D.P/d.pt),1)} dB to spare`);
 readouts($('q-r'),[[n(D.R,1)+' Ω',sb('R','opt'),'load line'],[fz(D.ZL,1)+' Ω',sb('Z','L'),'with C<sub>ds</sub> absorbed'],[pw(D.P),sb('P','out'),n(dbm(D.P),1)+' dBm'],[n(D.eta*100,1)+'%','η','drain efficiency'],[n(lg(D.G),1)+' dB','อัตราขยาย','gain at full power'],[gOk?n(D.pae*100,1)+'%':'—','PAE','power-added eff.'],[n(dbm(D.Pin),1)+' dBm',sb('P','in'),'drive needed'],[n(D.dc,2)+' A',sb('I','DC'),`${sb('I','Q')} = ${n(Math.max(0,D.Iq),2)} A`],[pw(D.Pd),sb('P','diss'),'heat'],[n(D.Tj,0)+' °C',sb('T','J'),`max ${n(d.tj,0)} °C`]]);
 ({cls:uiCls,lp:uiLp,sw:uiSw,doh:uiD})[S.sub](D);
 save('mw11',S);
}
$('q-seg').addEventListener('click',e=>{const b=e.target.closest('button');if(b){S.sub=b.dataset.p;ui()}});
$('q-cl').addEventListener('click',e=>{const b=e.target.closest('button');if(b){S.d.al=+b.dataset.a;$('q-al').value=S.d.al;ui()}});
$('q-pre').addEventListener('change',e=>{S.ex=e.target.value;if(EX[S.ex]){S.d={...EX[S.ex]};S.gl=null}fill();ui()});
for(const k in LIM)inp(k).addEventListener('input',e=>{const v=parseFloat(e.target.value),g=ok(k,v);if(g)e.target.removeAttribute('aria-invalid');else{e.target.setAttribute('aria-invalid','true');return}S.d[k]=v;if(k!=='pt'&&k!=='tc'){S.ex='own';$('q-pre').value='own'}ui()});
$('q-al').addEventListener('input',e=>{S.d.al=+e.target.value;ui()});
for(const k of ['obo','papr'])$('q-'+k).addEventListener('input',e=>{S[k]=+e.target.value;ui()});
$('q-opt').addEventListener('click',()=>{S.gl=null;ui()});
drag($('q-sm'),g=>{S.gl=[g.re,g.im];ui()});
fill();
let w=0;new ResizeObserver(()=>{const c=$('pa').clientWidth;if(c&&c!==w){w=c;ui()}}).observe($('pa'));
return ui;
}
