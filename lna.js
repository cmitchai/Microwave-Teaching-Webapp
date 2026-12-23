/* LNA design tab of the Microwave teaching lab.
   It lives in a shadow root on #lna, so its ids and styles stay separate from the other tabs.
   Colours come from the lab's own CSS variables. State is kept in localStorage under "mw10". */
{
const root=document.getElementById('lna').attachShadow({mode:'open'});
root.innerHTML=`<style>
:host{display:block;--noi:light-dark(#b04a00,#ffae5c);--pri:light-dark(#1240e0,#3355dd)}
*{box-sizing:border-box;min-width:0}
h1,h2,h3{font-family:"Space Grotesk","IBM Plex Sans Thai",system-ui,sans-serif;font-weight:600;line-height:1.15;margin:0}
h2{font-size:clamp(23px,2.6vw,30px);margin-bottom:14px}sub{line-height:0}h2 small{display:block;margin-top:4px;font-size:15px}h3{font-size:18px;margin:0 0 8px}
small,.en{color:var(--mut);font-size:13px;font-weight:400}
button,select,input{font:inherit;font-size:16px;color:inherit}
:focus-visible{outline:3px solid var(--cob);outline-offset:2px}
[hidden]{display:none!important}
.band{padding:clamp(20px,3vw,40px) max(4vw,16px)}.wrap{max-width:1240px;margin:0 auto}
.alt{background:var(--pale)}
.two{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:clamp(18px,3vw,40px);align-items:start}
.half{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(18px,3vw,40px);align-items:start}
@media(max-width:860px){.two,.half{grid-template-columns:minmax(0,1fr)}}
fieldset{border:0;padding:0;margin:0 0 16px;display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px 14px;align-items:end}
legend{font-weight:600;margin-bottom:8px;padding:0}
label{display:block;font-size:15px}label>input,label>select{display:block;margin-top:4px}
input,select{height:44px;padding:0 10px;border:1.5px solid var(--line);border-radius:8px;background:var(--bg);width:100%}
input[type=range]{padding:0;border:0;background:none;accent-color:var(--cob)}input[type=file]{padding-top:8px}
input[aria-invalid=true]{border-color:var(--red)}
.btn{min-height:44px;padding:7px 14px;border-radius:8px;border:1.5px solid var(--cob);background:var(--bg);color:var(--cob);font-weight:600;cursor:pointer;line-height:1.25;text-align:left}
.btn span{display:block;font-size:13px;font-weight:400}
.btn[aria-pressed=true]{background:var(--pri);border-color:var(--pri);color:#fff}.btn:disabled{opacity:.45;cursor:not-allowed}
.picks{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0 0 14px}
.sl{display:grid;grid-template-columns:minmax(0,1fr) 5.5em;gap:10px;align-items:center;margin:0 0 10px}
.sl output{font:600 18px "Space Grotesk",system-ui,sans-serif;text-align:right;font-variant-numeric:tabular-nums}
.sp{display:grid;grid-template-columns:auto minmax(0,1fr) minmax(0,1fr);gap:8px 10px;align-items:center;margin-bottom:14px}
.sp b{font-family:"Space Grotesk",system-ui,sans-serif}
.read{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:2px;background:var(--line);border:2px solid var(--line);border-radius:12px;overflow:hidden;margin:0 0 16px}
.read div{background:var(--bg);padding:9px 12px}.read b{display:block;font:600 21px/1.2 "Space Grotesk",system-ui,sans-serif;font-variant-numeric:tabular-nums}.read span{font-size:13px;color:var(--mut)}
.read .n b{color:var(--noi)}.read .g b{color:var(--cob)}.read .w b{color:var(--red)}
#res,#stb{grid-template-columns:repeat(3,minmax(0,1fr))}#cir{grid-template-columns:repeat(4,minmax(0,1fr))}.read.r3{grid-template-columns:repeat(3,minmax(0,1fr))}@media(max-width:600px){#res,#stb,#cir{grid-template-columns:repeat(2,minmax(0,1fr))}}
.verdict{border-radius:12px;padding:11px 15px;margin:0 0 14px;font-weight:600}.verdict small{display:block;color:inherit;font-size:14px}
.verdict.ok{background:color-mix(in srgb,var(--ok) 14%,var(--bg));color:var(--ok)}.verdict.bad{background:var(--redbg);color:var(--red)}
.note{font-size:14px;color:var(--mut);margin:0 0 14px}.note.e{color:var(--red)}
.hint .en,.note .en{display:block;font-size:14px}.hint{font-size:14px;color:var(--mut);margin:8px 0 14px}
.chart{width:100%;aspect-ratio:1;display:block;touch-action:pan-y;cursor:crosshair;max-width:660px;margin:0 auto}#cL{max-width:400px}
.plot{width:100%;display:block;height:clamp(230px,28vw,300px)}
.scroll{overflow-x:auto}.sch{width:100%;min-width:640px;display:block}
.concept{border-top:2px solid var(--line);padding-top:14px}.concept p{margin:6px 0;max-width:72ch}.f{font-family:"Space Grotesk","IBM Plex Sans Thai",system-ui,sans-serif;font-variant-numeric:tabular-nums}
.bar{display:grid;grid-template-columns:9.5em minmax(0,1fr) 6.5em;gap:10px;align-items:center;font-size:15px;margin:0 0 6px}.bar i{display:block;height:24px;background:var(--noi);border-radius:4px;min-width:2px}.bar em{font-style:normal;text-align:right;font-weight:600;font-variant-numeric:tabular-nums}
.disk{fill:var(--bg);stroke:var(--ink);stroke-width:1.6}.gl{fill:none;stroke:var(--line);stroke-width:1}
.lb{fill:var(--mut);font:13px Inter,system-ui,sans-serif}
.nc{fill:none;stroke:var(--noi);stroke-width:1.5}.gc{fill:none;stroke:var(--cob);stroke-width:1.5;opacity:.75}.nc.tg{stroke-width:3}
.sb{fill:none;stroke:var(--red);stroke-width:1.8;stroke-dasharray:7 5}.hl{stroke:var(--red);stroke-width:1.2;opacity:.6}.hb{fill:var(--redbg)}
.t{font:600 calc(13px*var(--u,1)) Inter,system-ui,sans-serif;paint-order:stroke;stroke:var(--bg);stroke-width:4px;stroke-linejoin:round;fill:var(--ink)}.t.n{fill:var(--noi)}.t.g{fill:var(--cob)}.t.r{fill:var(--red)}
.dot{fill:var(--ink);stroke:var(--bg);stroke-width:2.5}.dn{fill:var(--noi);stroke:var(--bg);stroke-width:2}.dg{fill:var(--cob);stroke:var(--bg);stroke-width:2}
.wire{fill:none;stroke:var(--ink);stroke-width:2}.el{fill:var(--pale);stroke:var(--cob);stroke-width:2.2}.ce{fill:none;stroke:var(--cob);stroke-width:2.4}.box{fill:var(--bg);stroke:var(--ink);stroke-width:2}
.c1{fill:none;stroke:var(--cob);stroke-width:2.6}.c2{fill:none;stroke:var(--red);stroke-width:1.8}.c3{fill:none;stroke:var(--ok);stroke-width:1.8;stroke-dasharray:6 4}.c4{fill:none;stroke:var(--noi);stroke-width:2.6}.c5{fill:none;stroke:var(--noi);stroke-width:1.5;stroke-dasharray:5 4}.f0{stroke:var(--mut);stroke-width:1.2;stroke-dasharray:3 3}.lim{fill:color-mix(in srgb,var(--noi) 9%,transparent)}
</style>
<section class="band"><div class="wrap two">
 <div>
  <h2>เลือก Γ<sub>S</sub> บนสมิธชาร์ต <small>Choose the source reflection coefficient</small></h2>
  <svg class="chart" id="cS" role="img" aria-label="Source plane Smith chart with noise circles and available gain circles"></svg>
  <p class="hint">ลากจุดใหญ่ Γ<sub>S</sub> หรือคลิกบนชาร์ตเพื่อเลือก Γ<sub>S</sub> · เส้นสีส้ม = วงกลมสัญญาณรบกวน (NF คงที่) · เส้นสีน้ำเงิน = วงกลมอัตราขยาย G<sub>A</sub> คงที่ · ลายแดง = ไม่เสถียร <span class="en">Drag the large Γ<sub>S</sub> point or click the chart. Orange circles have constant noise figure, blue circles have constant available gain, and hatched red is unstable.</span></p>
  <label for="goal">ขีดจำกัด NF <small>Noise figure limit (dB)</small></label>
  <div class="sl"><input id="goal" type="range" min="0" max="100" step="1"><output id="ogoal"></output></div>
  <div class="picks" id="picks">
   <button class="btn" id="p-opt">NF ต่ำสุด<span>Minimum noise, Γ<sub>S</sub> = Γ<sub>opt</sub></span></button>
   <button class="btn" id="p-gain">อัตราขยายสูงสุดในขีดจำกัด NF<span>Best gain within the NF limit</span></button>
   <button class="btn" id="p-match">แมตช์อินพุตดีสุดในขีดจำกัด NF<span>Best input match within the limit</span></button>
   <button class="btn" id="p-max">อัตราขยายสูงสุด<span>Maximum gain, Γ<sub>S</sub> = Γ<sub>MS</sub></span></button>
  </div>
  <div class="read" id="res"></div>
  <p class="note e" id="warn" role="status"></p>
 </div>
 <div>
  <h2>ทรานซิสเตอร์ <small>Transistor</small></h2>
  <fieldset>
   <label>ชุดตัวอย่าง <small>Example</small><select id="ex"><option value="fet">FET 4 GHz · ตัวอย่างแบบตำรา (textbook)</option><option value="hemt">pHEMT 1–14 GHz · แบบจำลอง (model)</option><option value="own">ค่าของฉัน · My values</option></select></label>
   <label>เปิดไฟล์ Touchstone <small>.s2p</small><input id="file" type="file" accept=".s2p,.S2P,.txt"></label>
  </fieldset>
  <p class="note" id="src"></p>
  <fieldset><label>f (GHz)<input id="f" type="number" step="any" min="0.001" inputmode="decimal"></label><label>Z<sub>0</sub> (Ω)<input id="z0" type="number" step="any" min="1" inputmode="decimal"></label></fieldset>
  <div class="sp" id="sp"></div>
  <div class="verdict" id="vd"></div>
  <div class="read" id="stb"></div>
  <h3>ปรับทรานซิสเตอร์ก่อนแมตช์ <small>Condition the transistor first</small></h3>
  <label for="ls">ตัวเหนี่ยวนำที่ขาซอร์ส L<sub>s</sub> <small>Source (emitter) inductance</small></label>
  <div class="sl"><input id="ls" type="range" min="0" max="1.5" step="0.01"><output id="ols"></output></div>
  <fieldset><label>ตัวต้านทานเอาต์พุต <small>Output resistor</small><select id="rt"><option value="none">ไม่มี · none</option><option value="ser">อนุกรม · series</option><option value="sh">ขนาน · shunt</option></select></label><label>R (Ω)<input id="rv" type="number" step="any" min="0.1" inputmode="decimal"></label></fieldset>
  <p class="note">L<sub>s</sub> เลื่อน S<sub>11</sub>* และ Γ<sub>opt</sub> เข้าหากัน จึงแมตช์อินพุตและได้ NF ต่ำพร้อมกันง่ายขึ้น <span class="en">Too much L<sub>s</sub> costs gain and can bring back instability at high frequency. Every circle includes these parts and the noise they add.</span></p>
 </div>
</div></section>

<section class="band alt"><div class="wrap half">
 <div>
  <h2>แลกเปลี่ยนระหว่าง NF กับอัตราขยาย <small>Noise–gain trade-off</small></h2>
  <svg class="plot" id="tr" role="img" aria-label="Highest available gain for each noise figure"></svg>
  <p class="hint">เส้นโค้งคือ G<sub>A</sub> สูงสุดที่ทำได้ในแต่ละค่า NF ถ้าจุดของคุณอยู่ใต้เส้น แปลว่ายังเพิ่มอัตราขยายได้โดย NF เท่าเดิม <span class="en">The curve is the best gain possible at each noise figure. A point below it leaves gain unused.</span></p>
 </div>
 <div>
  <h2>เลือก Γ<sub>L</sub> <small>Load plane</small></h2>
  <svg class="chart" id="cL" role="img" aria-label="Load plane Smith chart with stability circle"></svg>
  <p class="hint">ลากเพื่อเลือก Γ<sub>L</sub> เอง หรือใช้แมตช์คอนจูเกต Γ<sub>L</sub> = Γ<sub>out</sub>* <span class="en">Noise figure does not depend on Γ<sub>L</sub>, so the output is normally conjugate matched for gain.</span></p>
  <button class="btn" id="auto">แมตช์เอาต์พุตแบบคอนจูเกต<span>Conjugate match the output</span></button>
 </div>
</div></section>

<section class="band"><div class="wrap">
 <h2>วงจรสมบูรณ์ <small>Complete amplifier (RF path)</small></h2>
 <fieldset style="max-width:900px">
  <label>ชนิดวงจรแมตช์ <small>Network type</small><select id="kind"><option value="L">L, C (lumped)</option><option value="open">สตับปลายเปิด · open stub</option><option value="short">สตับลัดวงจร · shorted stub</option></select></label>
  <label>คำตอบอินพุต <small>Input solution</small><select id="ni"></select></label>
  <label>คำตอบเอาต์พุต <small>Output solution</small><select id="no"></select></label>
  <label>Q ของตัวเหนี่ยวนำ <small>Inductor Q</small><select id="q"><option value="0">อุดมคติ · ideal</option><option value="100">100</option><option value="50">50</option><option value="30">30</option><option value="15">15</option></select></label>
 </fieldset>
 <div class="scroll"><svg class="sch" id="sch" viewBox="0 0 960 230" role="img" aria-label="Amplifier circuit with matching networks"></svg></div>
 <p class="hint">วงจรนี้แสดงเฉพาะทางเดินสัญญาณ RF ยังต้องเพิ่มวงจรไบแอสและตัวเก็บประจุกั้นไฟตรง <span class="en">Bias feeds and DC-blocking capacitors are not shown. Electrical lengths are in degrees at f.</span></p>
 <div class="read" id="cir"></div>
 <button class="btn" id="copy">คัดลอกผลการออกแบบ<span>Copy the design summary</span></button>
 <div class="half" style="margin-top:28px">
  <div><h3>อัตราขยายและการแมตช์ <small>Gain and match (dB)</small></h3><svg class="plot" id="s1" role="img" aria-label="S21, S11 and S22 of the complete amplifier against frequency"></svg></div>
  <div><h3>NF ของวงจร <small>Noise figure of the whole circuit (dB)</small></h3><svg class="plot" id="s2" role="img" aria-label="Noise figure and minimum noise figure against frequency"></svg></div>
 </div>
 <p class="hint" id="swn"></p>
</div></section>

<section class="band alt"><div class="wrap half">
 <div>
  <h2>NF ของเครื่องรับทั้งระบบ <small>Receiver noise (Friis)</small></h2>
  <fieldset>
   <label>การสูญเสียก่อน LNA <small>Loss before the LNA (dB)</small><input id="l1" type="number" step="any" min="0" inputmode="decimal"></label>
   <label>NF ภาคถัดไป <small>Next stage NF (dB)</small><input id="f2" type="number" step="any" min="0" inputmode="decimal"></label>
  </fieldset>
  <div id="fr"></div>
  <div class="read r3" id="sys" style="margin-top:14px"></div>
  <p class="note">แถบแสดงอุณหภูมิสัญญาณรบกวนที่แต่ละส่วนเพิ่มเข้ามา อ้างอิงที่อินพุต ค่าทั้งสองช่องเป็นค่าตัวอย่าง <span class="en">Bars show the noise temperature each part adds, referred to the input. T<sub>0</sub> = 290 K. The two inputs start with sample values.</span></p>
 </div>
 <div class="concept">
  <h2>แนวคิด <small>Concept</small></h2>
  <p class="f">F = F<sub>min</sub> + 4r<sub>n</sub>|Γ<sub>S</sub> − Γ<sub>opt</sub>|² / ((1 − |Γ<sub>S</sub>|²)|1 + Γ<sub>opt</sub>|²), &nbsp;r<sub>n</sub> = R<sub>n</sub>/Z<sub>0</sub></p>
  <p class="f">N = (F − F<sub>min</sub>)|1 + Γ<sub>opt</sub>|² / 4r<sub>n</sub> &nbsp;·&nbsp; C<sub>F</sub> = Γ<sub>opt</sub>/(N + 1) &nbsp;·&nbsp; R<sub>F</sub> = √(N(N + 1 − |Γ<sub>opt</sub>|²))/(N + 1)</p>
  <p class="f">F<sub>sys</sub> = F<sub>1</sub> + (F<sub>2</sub> − 1)/G<sub>1</sub> + …</p>
  <p>NF ขึ้นกับ Γ<sub>S</sub> เท่านั้น จุดที่ NF ต่ำสุด (Γ<sub>opt</sub>) มักไม่ใช่จุดที่อัตราขยายสูงสุด (Γ<sub>MS</sub>) นักออกแบบจึงยอมให้ NF เพิ่มเล็กน้อยเพื่อแลกกับอัตราขยายและการแมตช์ที่ดีขึ้น เมื่อเลือก Γ<sub>S</sub> แล้ว ให้แมตช์เอาต์พุต Γ<sub>L</sub> = Γ<sub>out</sub>* จะได้ G<sub>T</sub> = G<sub>A</sub></p>
  <p class="en">The gain of the LNA matters as well as its noise: high gain hides the noise of the stages after it, while any loss in front adds directly to the noise figure.</p>
 </div>
</div></section>`;
/* ---------- RF engine: complex numbers are [re, im]; noise matrices are in units of 4kT0 ---------- */
const T0=290, D=Math.PI/180;
const c=(r,i=0)=>[r,i], add=(a,b)=>[a[0]+b[0],a[1]+b[1]], sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const mul=(a,b)=>[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]], k=(a,s)=>[a[0]*s,a[1]*s], conj=a=>[a[0],-a[1]];
const div=(a,b)=>{const d=b[0]*b[0]+b[1]*b[1];return[(a[0]*b[0]+a[1]*b[1])/d,(a[1]*b[0]-a[0]*b[1])/d]};
const abs=a=>Math.hypot(a[0],a[1]), a2=a=>a[0]*a[0]+a[1]*a[1], ang=a=>Math.atan2(a[1],a[0])/D;
const pol=(m,deg)=>[m*Math.cos(deg*D),m*Math.sin(deg*D)], ONE=[1,0], ZERO=[0,0];
const dB=x=>10*Math.log10(x), un=x=>10**(x/10);
const mm=(A,B)=>[0,1].map(i=>[0,1].map(j=>add(mul(A[i][0],B[0][j]),mul(A[i][1],B[1][j]))));
const madd=(A,B)=>A.map((r,i)=>r.map((x,j)=>add(x,B[i][j])));
const her=A=>[[conj(A[0][0]),conj(A[1][0])],[conj(A[0][1]),conj(A[1][1])]];
const cong=(T,C)=>mm(mm(T,C),her(T));
const inv=A=>{const d=sub(mul(A[0][0],A[1][1]),mul(A[0][1],A[1][0]));return[[div(A[1][1],d),div(k(A[0][1],-1),d)],[div(k(A[1][0],-1),d),div(A[0][0],d)]]};
const toG=(z)=>div(sub(z,ONE),add(z,ONE)), toZ=g=>div(add(ONE,g),sub(ONE,g));

/* S = [S11,S12,S21,S22] <-> chain matrix */
function s2a([s11,s12,s21,s22],z0){
 const p=mul(s12,s21),d=k(s21,2),o=ONE;
 return[[div(add(mul(add(o,s11),sub(o,s22)),p),d),k(div(sub(mul(add(o,s11),add(o,s22)),p),d),z0)],
        [k(div(sub(mul(sub(o,s11),sub(o,s22)),p),d),1/z0),div(add(mul(sub(o,s11),add(o,s22)),p),d)]];
}
function a2s(M,z0){
 const A=M[0][0],B=k(M[0][1],1/z0),C=k(M[1][0],z0),E=M[1][1],q=add(add(A,B),add(C,E));
 return[div(sub(add(A,B),add(C,E)),q),div(k(sub(mul(A,E),mul(B,C)),2),q),div([2,0],q),div(add(sub(B,A),sub(E,C)),q)];
}
const a2z=M=>[[div(M[0][0],M[1][0]),div(sub(mul(M[0][0],M[1][1]),mul(M[0][1],M[1][0])),M[1][0])],[div(ONE,M[1][0]),div(M[1][1],M[1][0])]];
const z2a=a2z; /* the same algebra works both ways */

/* noise parameters n={F,go,rn} (F linear, rn=Rn/Z0) <-> chain noise matrix */
function n2c(n,z0){const Y=k(div(sub(ONE,n.go),add(ONE,n.go)),1/z0),R=n.rn*z0,x=sub(c((n.F-1)/2),k(Y,R));
 return[[c(R),conj(x)],[x,c(R*a2(Y))]]}
function c2n(C,z0){const R=C[0][0][0],b=C[0][1][1]/R,g=Math.sqrt(Math.max(0,C[1][1][0]/R-b*b)),y=[g*z0,b*z0];
 return{F:1+2*(C[0][1][0]+R*g),go:div(sub(ONE,y),add(ONE,y)),rn:R/z0}}
const nf=(n,g)=>n.F+4*n.rn*a2(sub(g,n.go))/((1-a2(g))*a2(add(ONE,n.go)));

/* blocks {A,C} */
const ser=Z=>({A:[[ONE,Z],[ZERO,ONE]],C:[[c(Z[0]),ZERO],[ZERO,ZERO]]});
const shu=Y=>({A:[[ONE,ZERO],[Y,ONE]],C:[[ZERO,ZERO],[ZERO,c(Y[0])]]});
const lin=(t,z0)=>({A:[[c(Math.cos(t)),[0,z0*Math.sin(t)]],[[0,Math.sin(t)/z0],c(Math.cos(t))]],C:[[ZERO,ZERO],[ZERO,ZERO]]});
const cas=(...b)=>b.reduce((x,y)=>({A:mm(x.A,y.A),C:madd(x.C,cong(x.A,y.C))}));
/* lossless inductance in the common (source) lead */
function addLs(b,Z){
 const z=a2z(b.A),Cz=cong([[ONE,k(z[0][0],-1)],[ZERO,k(z[1][0],-1)]],b.C),y=z.map(r=>r.map(x=>add(x,Z))),A=z2a(y);
 return{A,C:cong([[ONE,k(A[0][0],-1)],[ZERO,k(A[1][0],-1)]],Cz)};
}
/* small-signal pHEMT with thermal noise at Tg and Td (Pospieszalski form); f in GHz */
function hemt(f){
 const w=2*Math.PI*f*1e9,m={Cgs:.45e-12,Ri:1.6,gm:.11,tau:1.6e-12,gds:.006,Cds:.1e-12,Cgd:.045e-12,Rg:1.3,Rs:.7,Rd:1.4,Lg:.35e-9,Ls:.06e-9,Ld:.35e-9,Td:2200};
 const den=[1,w*m.Cgs*m.Ri],y11=div([0,w*m.Cgs],den),y21=div(pol(m.gm,-w*m.tau/D),den),cy=(a,b)=>k(mul(a,conj(b)),m.Ri*300/T0);
 const jf=[0,w*m.Cgd],Y=[[add(y11,jf),k(jf,-1)],[sub(y21,jf),add([m.gds,w*m.Cds],jf)]];
 const CY=[[cy(y11,y11),cy(y11,y21)],[cy(y21,y11),add(cy(y21,y21),c(m.gds*m.Td/T0))]];
 const zi=inv(Y),r=[[m.Rg+m.Rs,m.Rs],[m.Rs,m.Rd+m.Rs]],x=[[m.Lg+m.Ls,m.Ls],[m.Ls,m.Ld+m.Ls]];
 const Z=zi.map((q,i)=>q.map((v,j)=>add(v,[r[i][j],w*x[i][j]]))),CZ=madd(cong(zi,CY),r.map(q=>q.map(v=>c(v*300/T0))));
 const A=z2a(Z);return{A,C:cong([[ONE,k(A[0][0],-1)],[ZERO,k(A[1][0],-1)]],CZ)};
}
function hemtTable(){const t={z0:50,s:[],n:[]};
 for(let f=1;f<=14.01;f+=.5){const b=hemt(f),n=c2n(b.C,50);t.s.push([f,a2s(b.A,50)]);t.n.push([f,dB(n.F),n.go,n.rn])}return t}

/* ---------- two-port figures ---------- */
function stab([s11,s12,s21,s22]){
 const p=mul(s12,s21),d=sub(mul(s11,s22),p),P=abs(p);
 const K=(1-a2(s11)-a2(s22)+a2(d))/(2*P),mu=(1-a2(s11))/(abs(sub(s22,mul(d,conj(s11))))+P);
 const circ=(a,b)=>{const q=a2(a)-a2(d),C=k(conj(sub(a,mul(d,conj(b)))),1/q),R=P/Math.abs(q);return{C,R,inU:(abs(C)<R)!==(abs(b)<1)}};
 /* inU: true when the unstable side is inside the circle. Source plane is judged by |Γout|, load plane by |Γin|. */
 const S=circ(s11,s22),L=circ(s22,s11),msg=abs(s21)/abs(s12),mag=mu>1?msg*(K-Math.sqrt(K*K-1)):null;
 let gm=null;
 if(mu>1){const sol=(a,b)=>{const B=1+a2(a)-a2(b)-a2(d),C=sub(a,mul(d,conj(b))),q=abs(C);if(q<1e-9)return ZERO;const x=B/(2*q),m=x-Math.sqrt(Math.max(0,x*x-1));return k(conj(C),m/q)};gm={s:sol(s11,s22),l:sol(s22,s11)}}
 return{K,d:abs(d),mu,S,L,msg,mag,gm,ok:mu>1};
}
const gin=(s,l)=>add(s[0],div(mul(mul(s[1],s[2]),l),sub(ONE,mul(s[3],l))));
const gout=(s,g)=>add(s[3],div(mul(mul(s[1],s[2]),g),sub(ONE,mul(s[0],g))));
const GA=(s,g)=>a2(s[2])*(1-a2(g))/(a2(sub(ONE,mul(s[0],g)))*(1-a2(gout(s,g))));
const GT=(s,g,l)=>a2(s[2])*(1-a2(g))*(1-a2(l))/a2(sub(mul(sub(ONE,mul(s[0],g)),sub(ONE,mul(s[3],l))),mul(mul(s[1],s[2]),mul(g,l))));
const mis=(a,b)=>abs(div(sub(a,conj(b)),sub(ONE,mul(a,b)))), vswr=r=>r>=1?Infinity:(1+r)/(1-r);
function nCirc(n,F){const N=(F-n.F)*a2(add(ONE,n.go))/(4*n.rn);return N<0?null:{C:k(n.go,1/(N+1)),R:Math.sqrt(N*(N+1-a2(n.go)))/(N+1)}}
function gaCirc(s,G){const p=mul(s[1],s[2]),d=sub(mul(s[0],s[3]),p),P=abs(p),g=G/a2(s[2]),C1=sub(s[0],mul(d,conj(s[3]))),q=1+g*(a2(s[0])-a2(d)),K=stab(s).K,r=1-2*K*P*g+P*P*g*g;
 return r<0?null:{C:k(conj(C1),g/q),R:Math.sqrt(r)/Math.abs(q)}}

/* is a source point safe, with a conjugately matched output? */
function safe(s,t,g){
 if(abs(g)>=.97)return false;const o=gout(s,g);if(abs(o)>=1)return false;
 if(t.ok)return true;const l=conj(o);
 return abs(gin(s,l))<1&&Math.abs(abs(sub(g,t.S.C))-t.S.R)>.05&&Math.abs(abs(sub(l,t.L.C))-t.L.R)>.05&&GA(s,g)<=t.msg;
}
function bestOn(s,t,n,F,score,N=360){const q=nCirc(n,F);let b=null;if(!q)return b;
 for(let i=0;i<N;i++){const g=add(q.C,pol(q.R,360*i/N));if(!safe(s,t,g))continue;const v=score(g);if(!b||v>b.v)b={v,g}}return b}
function pickGain(s,t,n,F){if(t.gm&&nf(n,t.gm.s)<=F)return t.gm.s;
 let b=null;for(let i=0;i<=(t.ok?0:24);i++){const x=bestOn(s,t,n,F-(F-n.F)*i/25,g=>GA(s,g),t.ok?1440:360);if(x&&(!b||x.v>b.v))b=x}return b&&b.g}
function pickMatch(s,t,n,F){if(t.gm&&nf(n,t.gm.s)<=F)return t.gm.s;
 let b=null;for(let i=0;i<=30;i++){const x=bestOn(s,t,n,n.F+(F-n.F)*i/30,g=>-mis(gin(s,conj(gout(s,g))),g));if(x&&(!b||x.v>b.v))b=x}return b&&b.g}

/* ---------- matching: networks run from the Z0 side to the transistor side ---------- */
const part=(X,w)=>X>0?{p:'L',v:X/w}:{p:'C',v:-1/(w*X)};
function nets(g,z0,f,kind){
 const w=2*Math.PI*f*1e9,Z=k(toZ(g),z0),Y=div(ONE,Z),out=[],G0=1/z0;
 const se=X=>Math.abs(X)<1e-3*z0?[]:[{at:'ser',...part(X,w)}],sh=B=>Math.abs(B)<1e-3*G0?[]:[{at:'sh',...part(-1/B,w)}];
 if(abs(g)<2e-3)return[[]];
 if(kind==='L'){
  if(Z[0]<=z0*(1+1e-9))for(const q of[1,-1]){const B=q*Math.sqrt(Math.max(0,G0/Z[0]-G0*G0)),X=Z[1]+B/(G0*G0+B*B);out.push([...sh(B),...se(X)])}
  if(Y[0]<=G0*(1+1e-9))for(const q of[1,-1]){const X=q*Math.sqrt(Math.max(0,z0/Y[0]-z0*z0)),B=Y[1]+X/(z0*z0+X*X);out.push([...se(X),...sh(B)])}
 }else for(const q of[1,-1]){
  const m=abs(g),b=q*2*m/Math.sqrt(1-m*m),g1=div([0,-b],[2,b]),mod=(x,y)=>((x%y)+y)%y;
  const th=mod((ang(g1)-ang(g))/2,180),st=kind==='open'?mod(Math.atan(b)/D,180):mod(Math.atan2(1,-b)/D,180);
  out.push([{at:'sh',p:kind,v:st},{at:'ser',p:'line',v:th}]);
 }
 return out;
}
function block(e,f,f0,z0,Q){
 const w=2*Math.PI*f*1e9;
 if(e.p==='line')return lin(e.v*D*f/f0,z0);
 if(e.p==='open')return shu([0,Math.tan(e.v*D*f/f0)/z0]);
 if(e.p==='short')return shu([0,-1/(Math.tan(e.v*D*f/f0)*z0)]);
 const Z=e.p==='L'?[Q?w*e.v/Q:0,w*e.v]:e.p==='C'?[0,-1/(w*e.v)]:c(e.v);
 return e.at==='ser'?ser(Z):shu(div(ONE,Z));
}

/* ---------- Touchstone ---------- */
function parseS2P(txt){
 let u=1e9,fmt='MA',z0=50;const s=[],n=[];let last=-1,noise=false;
 for(let L of txt.split(/\r?\n/)){
  L=L.split('!')[0].trim();if(!L)continue;
  if(L[0]==='['){if(/noise data/i.test(L))noise=true;continue}
  if(L[0]==='#'){const o=L.slice(1).toUpperCase().split(/\s+/).filter(Boolean);
   if(o.some(x=>/^[YZHG]$/.test(x)))throw Error('ไฟล์นี้ไม่ใช่พารามิเตอร์ S · This file does not hold S-parameters');
   u=({HZ:1,KHZ:1e3,MHZ:1e6,GHZ:1e9})[o.find(x=>/HZ$/.test(x))]||1e9;fmt=o.find(x=>/^(MA|DB|RI)$/.test(x))||'MA';const i=o.indexOf('R');if(i>=0&&+o[i+1]>0)z0=+o[i+1];continue}
  const v=L.split(/[\s,]+/).map(Number);if(v.some(x=>!isFinite(x)))continue;const f=v[0]*u/1e9;
  if(v.length===5&&(noise||f<=last||!s.length||n.length)){noise=true;n.push([f,v[1],pol(v[2],v[3]),v[4]]);continue}
  if(v.length>=9&&!noise){const q=i=>fmt==='RI'?[v[i],v[i+1]]:pol(fmt==='DB'?10**(v[i]/20):v[i],v[i+1]);s.push([f,[q(1),q(5),q(3),q(7)]]);last=f}
 }
 if(!s.length)throw Error('ไม่พบข้อมูล S แบบ 2 พอร์ต · No 2-port S-parameter rows found');
 return{z0,s,n};
}
const mix=(a,b,t)=>Array.isArray(a)?a.map((x,i)=>mix(x,b[i],t)):a+(b-a)*t;
function at(rows,f){if(f<=rows[0][0])return rows[0].slice(1);const e=rows[rows.length-1];if(f>=e[0])return e.slice(1);
 let i=1;while(rows[i][0]<f)i++;const a=rows[i-1],b=rows[i];return mix(a.slice(1),b.slice(1),(f-a[0])/(b[0]-a[0]))}

/* ---------- state ---------- */
const $=i=>root.getElementById(i), KEY='mw10';
const EX={fet:{f:4,z0:50,s:[[.6,-60],[1.9,81],[.05,26],[.5,-60]],n:[1.6,.62,100,20],goalUp:.4}};
const def=()=>({ex:'fet',name:'',f:4,z0:50,s:EX.fet.s.map(x=>[...x]),n:[...EX.fet.n],up:.4,ls:0,rt:'none',rv:20,pick:'gain',gs:[0,0],gl:null,kind:'L',ni:0,no:0,q:0,l1:.5,f2:8,tab:null});
let S=def(),T=null; /* T: frequency table {z0,s,n} from a file or the model */
const HT=hemtTable();
const LAB=[['S₁₁','S11'],['S₂₁','S21'],['S₁₂','S12'],['S₂₂','S22']];
const sup=x=>x.replace(/(S|Γ)(\d+|[a-zA-Z]+)/g,'$1<sub>$2</sub>');
$('sp').innerHTML='<span></span><small>ขนาด <span class="en">Magnitude</span></small><small>มุม <span class="en">Angle (°)</span></small>'+LAB.map((l,i)=>`<b>${sup(l[1])}</b><input id="m${i}" aria-label="|${l[1]}|" type="number" step="any" min="0" inputmode="decimal"><input id="a${i}" aria-label="Angle of ${l[1]} in degrees" type="number" step="any" inputmode="decimal">`).join('')
 +`<b>Γ<sub>opt</sub></b><input id="n1" aria-label="|Γopt|" type="number" step="any" min="0" max="0.99" inputmode="decimal"><input id="n2" aria-label="Angle of Γopt in degrees" type="number" step="any" inputmode="decimal"><span></span><small>F<sub>min</sub> (dB)</small><small>R<sub>n</sub> (Ω)</small><b>Noise</b><input id="n0" aria-label="Fmin in dB" type="number" step="any" min="0" inputmode="decimal"><input id="n3" aria-label="Rn in ohms" type="number" step="any" min="0.01" inputmode="decimal">`;

const fx=(x,d=2)=>Number.isFinite(x)?(x<0?'−':'')+Math.abs(x).toFixed(d):'∞';
const pf=(g,d=2)=>`${fx(abs(g),d)} ∠ ${fx(ang(g),0)}°`, zf=z=>`${fx(z[0],1)} ${z[1]<0?'−':'+'} j${Math.abs(z[1]).toFixed(1)} Ω`;
const rnd=(x,d)=>+x.toFixed(d), hasN=()=>T&&T.n.length>1;

/* device at any frequency: file/model rows when present, otherwise the typed values */
function dev(f){
 let s,n;
 if(T&&T.s.length>1&&f!==S.f)s=at(T.s,f)[0];else s=[0,2,1,3].map(i=>pol(...S.s[i]));
 if(hasN()&&f!==S.f){const r=at(T.n,f);n={F:un(r[0]),go:r[1],rn:r[2]}}else n={F:un(S.n[0]),go:pol(S.n[1],S.n[2]),rn:S.n[3]/S.z0};
 let b={A:s2a(s,S.z0),C:n2c(n,S.z0)};
 if(S.ls>0)b=addLs(b,[0,2*Math.PI*f*S.ls]);
 if(S.rt==='ser')b=cas(b,ser(c(S.rv)));if(S.rt==='sh')b=cas(b,shu(c(1/S.rv)));
 return b;
}
function fromTable(){const s=at(T.s,S.f)[0];S.s=[0,2,1,3].map(i=>[rnd(abs(s[i]),4),rnd(ang(s[i]),2)]);
 if(T.n.length){const r=at(T.n,S.f);S.n=[rnd(r[0],3),rnd(abs(r[1]),4),rnd(ang(r[1]),2),rnd(r[2]*S.z0,3)]}}

/* ---------- drawing helpers ---------- */
const NS=x=>x.map(v=>v.toFixed(2)).join(' ');
const R0=300,CX=330,px=g=>[CX+R0*g[0],CX-R0*g[1]];
function grid(){let o=`<circle class="disk" cx="${CX}" cy="${CX}" r="${R0}"/><g clip-path="url(#ID)"><line class="gl" x1="${CX-R0}" x2="${CX+R0}" y1="${CX}" y2="${CX}"/>`;
 for(const r of[.2,.5,1,2,5])o+=`<circle class="gl" cx="${CX+R0*r/(1+r)}" cy="${CX}" r="${R0/(1+r)}"/>`;
 for(const x of[.2,.5,1,2,5])for(const q of[1,-1])o+=`<circle class="gl" cx="${CX+R0}" cy="${CX-q*R0/x}" r="${R0/x}"/>`;
 return o+'</g>'}
const cir=(q,cl)=>{const p=px(q.C);return`<circle class="${cl}" cx="${p[0].toFixed(2)}" cy="${p[1].toFixed(2)}" r="${(q.R*R0).toFixed(2)}"/>`};
function hatch(q,id){const p=px(q.C),r=q.R*R0,big=`M${CX-R0} ${CX}a${R0} ${R0} 0 1 0 ${2*R0} 0a${R0} ${R0} 0 1 0 ${-2*R0} 0z`,sm=`M${p[0]-r} ${p[1]}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0z`;
 return`<g clip-path="url(#${id})"><path fill-rule="evenodd" fill="url(#h${id})" d="${q.inU?sm:big+sm}"/>${cir(q,'sb')}</g>`}
const defs=id=>`<defs><clipPath id="${id}"><circle cx="${CX}" cy="${CX}" r="${R0}"/></clipPath><pattern id="h${id}" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect class="hb" width="9" height="9"/><line class="hl" y2="9"/></pattern></defs>`;
const txt=(p,s,cl='',an='middle')=>`<text class="t ${cl}" text-anchor="${an}" x="${p[0].toFixed(1)}" y="${p[1].toFixed(1)}">${s}</text>`;
/* label on a circle, on the side facing direction deg, kept inside the chart */
function onCirc(q,deg,s,cl,used){for(const d of[0,25,-25,50,-50,80,-80,120,-120,160]){const g=add(q.C,pol(q.R,deg+d));if(abs(g)>.93)continue;const p=px(g);if(used.some(u=>Math.abs(u[0]-p[0])<46*UU&&Math.abs(u[1]-p[1])<17*UU))continue;used.push(p);return txt([p[0],p[1]+4],s,cl)}return''}
const dotl=(g,cl,s,tc,used,r=6)=>{const p=px(g);let best=null;for(const [dx,dy,an] of[[12,5,'start'],[-12,5,'end'],[0,-13,'middle'],[0,16+14*UU,'middle']]){const q=[p[0]+dx,p[1]+dy],m=[q[0]+(an==='start'?20*UU:an==='end'?-20*UU:0),q[1]-4];if(!used.some(u=>Math.abs(u[0]-m[0])<44*UU&&Math.abs(u[1]-m[1])<16*UU)){best=[q,an,m];break}}
 best||=[[p[0]+12,p[1]+5],'start',p];used.push(best[2]);return`<circle class="${cl}" cx="${p[0]}" cy="${p[1]}" r="${r}"/>`+txt(best[0],s,tc,best[1])};

function plot(id,{x0,x1,y0,y1,lines,xl,yl,extra=()=>'',xd}){
 const el=$(id),W=el.clientWidth||500,H=el.clientHeight||260,l=46,r=14,t=22,b=42;
 const X=v=>l+(v-x0)/(x1-x0)*(W-l-r),Y=v=>t+(y1-v)/(y1-y0)*(H-t-b);
 const step=(d,n)=>{const p=10**Math.floor(Math.log10(d/n)),q=d/n/p;return p*(q<1.5?1:q<3.5?2:q<7.5?5:10)};
 let o='';const sy=step(y1-y0,5),sx=step(x1-x0,W<420?4:6),dec=s=>Math.max(0,-Math.floor(Math.log10(s)+1e-9));
 for(let v=Math.ceil(y0/sy-1e-9)*sy;v<=y1+1e-9;v+=sy)o+=`<line class="gl" x1="${l}" x2="${W-r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="lb" text-anchor="end" x="${l-7}" y="${Y(v)+4}">${fx(Math.abs(v)<1e-9?0:v,dec(sy))}</text>`;
 for(let v=Math.ceil(x0/sx-1e-9)*sx;v<=x1+1e-9;v+=sx)o+=`<text class="lb" text-anchor="middle" x="${X(v)}" y="${H-b+18}">${fx(v,dec(sx))}</text>`;
 o+=`<text class="lb" text-anchor="middle" x="${(l+W-r)/2}" y="${H-5}">${xl}</text><text class="lb" x="4" y="13">${yl}</text><clipPath id="k${id}"><rect x="${l}" y="${t-4}" width="${W-l-r}" height="${H-t-b+8}"/></clipPath>`;
 o+=extra(X,Y,H-b,t,'back')+`<g clip-path="url(#k${id})">`+lines.map(q=>`<path class="${q.c}" d="${q.p.map((p,i)=>(i?'L':'M')+NS([X(p[0]),Y(Math.max(y0-99,Math.min(y1+99,p[1])))])).join('')}"/>`).join('')+'</g>'+(extra(X,Y,H-b,t,'front')||'');
 el.setAttribute('viewBox',`0 0 ${W} ${H}`);el.innerHTML=o;
}

/* ---------- compute and render ---------- */
let M={},UU=1;const scale=id=>{UU=Math.max(1,660/($(id).clientWidth||660));$(id).style.setProperty('--u',UU.toFixed(3))};
const NFMAX=2.5,goalF=m=>un(dB(m.n.F)+S.up);
const cells=a=>a.map(([v,l,c=''])=>`<div class="${c}"><b>${v}</b><span>${l}</span></div>`).join('');
function calc(){
 const b=dev(S.f),s=a2s(b.A,S.z0),n=c2n(b.C,S.z0),t=stab(s),m={b,s,n,t};
 const F=goalF(m);let g=S.gs,msg='';
 const P={opt:()=>n.go,gain:()=>pickGain(s,t,n,F),match:()=>pickMatch(s,t,n,F),max:()=>t.gm&&t.gm.s};
 if(S.pick!=='man'){const q=P[S.pick]();if(q)g=S.gs=q;else{msg=S.pick==='max'?'ทรานซิสเตอร์ยังไม่เสถียรโดยไม่มีเงื่อนไข จึงไม่มีจุดแมตช์คอนจูเกตพร้อมกัน · No simultaneous conjugate match exists while μ < 1. Add an output resistor or choose another point.':'ไม่พบจุดที่เสถียรในขีดจำกัด NF นี้ · No stable point lies within this NF limit. Raise the limit or add an output resistor.';S.pick='man'}}
 m.g=g;m.go=gout(s,g);m.lOK=abs(m.go)<1;m.l=S.gl||(m.lOK?conj(m.go):[0,0]);m.gi=gin(s,m.l);
 m.F=nf(n,g);m.GA=GA(s,g);m.GT=GT(s,g,m.l);m.vi=vswr(mis(m.gi,g));m.vo=vswr(mis(m.go,m.l));m.bad=abs(m.gi)>=1||!m.lOK;
 if(m.bad)msg='จุดที่เลือกอยู่ในบริเวณไม่เสถียร วงจรอาจออสซิลเลต · This choice is in the unstable region (|Γin| or |Γout| ≥ 1), so the circuit could oscillate. Move the point out of the hatched area.';
 m.msg=msg;return m;
}
function nets2(){
 M.NI=nets(M.g,S.z0,S.f,S.kind);M.NO=nets(M.l,S.z0,S.f,S.kind);
 S.ni=Math.min(S.ni,M.NI.length-1);S.no=Math.min(S.no,M.NO.length-1);
 const nm=a=>a.length?a.map(e=>({ser:'series ',sh:'shunt '}[e.at])+({L:'L',C:'C',line:'line',open:'open stub',short:'short stub'}[e.p])).join(' + ').replace('series line','line'):'ต่อตรง · direct';
 for(const [id,a,k] of[['ni',M.NI,'ni'],['no',M.NO,'no']]){$(id).innerHTML=a.map((x,i)=>`<option value="${i}">${i+1}: ${nm(x)}</option>`).join('');$(id).value=S[k]}
}
const amp=f=>{const h=e=>block(e,f,S.f,S.z0,+S.q),b=cas(ser(ZERO),...M.NI[S.ni].map(h),dev(f),...M.NO[S.no].slice().reverse().map(h));return{s:a2s(b.A,S.z0),n:c2n(b.C,S.z0)}};
const lowdB=x=>{const v=2*dB(abs(x)+1e-12);return v<-50?'&lt; −50 dB':fx(v,1)+' dB'};
const val=e=>e.p==='L'?(e.v*1e9<.1?fx(e.v*1e12,0)+' pH':fx(e.v*1e9,2)+' nH'):e.p==='C'?fx(e.v*1e12,2)+' pF':e.p==='R'?fx(e.v,0)+' Ω':fx(e.v,1)+'°';

function drawS(){
 scale('cS');const{s,n,t,g}=M,u=[],Fm=dB(n.F);let o=defs('kS')+grid().replace('ID','kS');
 if(!t.ok)o+=hatch(t.S,'kS');
 const top=dB(t.mag||t.msg),st=S.up<.35?.2:.5,lv=[1,2,3,4].map(i=>(Math.floor(Fm/st+1e-6)+i)*st).filter(v=>v-Fm>.04&&Math.abs(v-Fm-S.up)>.07);
 const an=ang(n.go);let ci='',la='';
 const od=dotl(n.go,'dn','Γopt','n',u)+(t.gm?dotl(t.gm.s,'dg','ΓMS','g',u):''),me=dotl(g,'dot','ΓS','',u,9);
 const ta=nCirc(n,goalF(M));if(ta){ci+=cir(ta,'nc tg');la+=onCirc(ta,an+100,fx(Fm+S.up,2)+' dB','n',u)}
 for(const v of lv){const q=nCirc(n,un(v));if(q){ci+=cir(q,'nc');la+=onCirc(q,an+130,fx(v,1),'n',u)}}
 const g0=Math.ceil(top-.15)-(Math.ceil(top-.15)>top-.1?1:0);
 for(let i=0;i<4;i++){const v=g0-i,q=gaCirc(s,un(v));if(q){ci+=cir(q,'gc');la+=onCirc(q,ang(q.C)-110,v+' dB','g',u)}}
 $('cS').setAttribute('viewBox','0 0 660 660');$('cS').innerHTML=o+`<g clip-path="url(#kS)">${ci}</g>`+la+od+me;
}
function drawL(){scale('cL');const{t,l,s}=M,u=[];let o=defs('kL')+grid().replace('ID','kL');if(!t.ok)o+=hatch(t.L,'kL');
 if(t.gm)o+=dotl(t.gm.l,'dg','ΓML','g',u,8);o+=dotl(l,'dot','ΓL','',u,11);$('cL').setAttribute('viewBox','0 0 660 660');$('cL').innerHTML=o;}
function drawT(){
 const{s,n,t}=M,Fm=dB(n.F),p=[],pk=t.gm?dB(nf(n,t.gm.s))-Fm:9;const mx=Math.max(S.up*1.6,Math.min(NFMAX,pk*1.1),.5);let best=-99;
 const a=GA(s,n.go);if(safe(s,t,n.go))best=dB(a),p.push([Fm,best]);
 for(let i=1;i<=50;i++){const d=mx*(i/50)**1.5;if(d>pk){best=dB(t.mag);p.push([Fm+d,best]);continue}const b=bestOn(s,t,n,un(Fm+d),g=>GA(s,g),150);if(b)best=Math.max(best,dB(b.v));if(best>-99)p.push([Fm+d,best])}
 const y=[dB(M.F),dB(M.GA)],ys=p.map(q=>q[1]),hi=Math.max(...ys,0),lo=Math.min(...ys,hi-1),pad=Math.max(.6,(hi-lo)*.35),see=y[0]<=Fm+mx&&M.lOK;
 const y0=Math.min(lo-pad,see?Math.max(y[1]-.5,lo-8):99),y1=Math.max(hi+pad*.6,see?Math.min(y[1]+.5,hi+3):-99);
 plot('tr',{x0:Fm-mx*.05,x1:Fm+mx,y0,y1,xl:'NF (dB)',yl:'GA (dB)',lines:[{c:'c1',p}],extra:(X,Y,B,t0,w)=>w==='back'?`<rect class="lim" x="${X(Fm-mx*.05)}" width="${X(Fm+S.up)-X(Fm-mx*.05)}" y="${t0}" height="${B-t0}"/>`:
  (X(Fm+S.up)>190?txt([X(Fm+S.up)-6,B-8],'ขีดจำกัด NF · limit','n','end'):txt([X(Fm+S.up)+6,B-8],'ขีดจำกัด NF · limit','n','start'))+(see&&y[1]>=y0?(()=>{const q=[X(y[0]),Y(y[1])],e=q[0]>X(Fm+mx*.6);return`<circle class="dot" r="8" cx="${q[0]}" cy="${q[1]}"/>`+txt([q[0]+(e?-14:14),q[1]+22],`${fx(y[0])} dB, ${fx(y[1],1)} dB`,'',e?'end':'start')})():'')});
}
function drawC(){
 const e1=M.NI[S.ni],e2=M.NO[S.no].slice().reverse(),yy=80;let o='';
 const els=[...e1.map(e=>({...e,z:0})),{at:'dev'},...(S.rt==='none'?[]:[{at:S.rt,p:'R',v:S.rv}]),...e2];
 const step=780/(els.length+1.0),w=Math.min(step,130);let x=90;const span=els.reduce((a,e)=>a+(e.at==='dev'?w*1.3:w),0);x=480-span/2;
 const xs=x;o+=`<path class="wire" d="M70 ${yy}H${xs}M${xs+span} ${yy}H890M70 ${yy}V110M70 150V175M890 ${yy}V110M890 150V175"/>`;
 for(const [X,s] of[[70,'source'],[890,'load']])o+=`<rect class="box" x="${X-11}" y="110" width="22" height="40"/><path class="wire" d="M${X-14} 175h28M${X-9} 181h18M${X-4} 187h8"/>`+txt([X,65],`${s} ${fx(S.z0,0)} Ω`);
 const ind=(X,Y,v)=>v?`<path class="ce" d="M${X} ${Y}${'q9 5 0 10'.repeat(4)}"/>`:`<path class="ce" d="M${X} ${Y}${'q5 -11 10 0'.repeat(4)}"/>`;
 const gnd=X=>`<path class="wire" d="M${X} 160V175M${X-14} 175h28M${X-9} 181h18M${X-4} 187h8"/>`;
 for(const e of els){
  const W=e.at==='dev'?w*1.3:w,m=x+W/2,L=e.at==='dev'?'':val(e);
  if(e.at==='dev'){o+=`<path class="wire" d="M${x} ${yy}H${m-34}M${m+34} ${yy}H${x+W}"/><rect class="box" x="${m-34}" y="${yy-32}" width="68" height="64" rx="8"/>`+txt([m,yy-2],'FET [S]')+txt([m,yy+16],'+ noise','n')+
    (S.ls>0?`<path class="wire" d="M${m} ${yy+32}V120"/>${ind(m,120,1)}${gnd(m)}`+txt([m+14,145],`Ls ${fx(S.ls)} nH`,'','start'):`<path class="wire" d="M${m} ${yy+32}V160"/>${gnd(m)}`)}
  else if(e.at==='ser'){
   if(e.p==='line')o+=`<path class="wire" d="M${x} ${yy}H${x+W}"/><rect class="el" x="${m-32}" y="${yy-8}" width="64" height="16"/>`+txt([m,yy-36],'line')+txt([m,yy-18],L);
   else{o+=e.p==='L'?`<path class="wire" d="M${x} ${yy}H${m-20}M${m+20} ${yy}H${x+W}"/>${ind(m-20,yy)}`:e.p==='C'?`<path class="wire" d="M${x} ${yy}H${m-5}M${m+5} ${yy}H${x+W}"/><path class="ce" d="M${m-5} ${yy-15}v30M${m+5} ${yy-15}v30"/>`:`<path class="wire" d="M${x} ${yy}H${x+W}"/><rect class="el" x="${m-20}" y="${yy-8}" width="40" height="16"/>`;o+=txt([m,yy-22],L)}
  }else{
   o+=`<path class="wire" d="M${x} ${yy}H${x+W}M${m} ${yy}V110"/><circle cx="${m}" cy="${yy}" r="4" fill="var(--ink)"/>`;
   const lab=(a,b)=>txt([m+14,b?130:138],a,'','start')+(b?txt([m+14,148],b,'','start'):'');
   if(e.p==='L')o+=`<path class="wire" d="M${m} 110V115M${m} 155V160"/>${ind(m,115,1)}${gnd(m)}`+lab(L);
   else if(e.p==='C')o+=`<path class="wire" d="M${m} 110V130M${m} 140V160"/><path class="ce" d="M${m-15} 130h30M${m-15} 140h30"/>${gnd(m)}`+txt([m+20,140],L,'','start');
   else if(e.p==='R')o+=`<path class="wire" d="M${m} 150V160"/><rect class="el" x="${m-8}" y="110" width="16" height="40"/>${gnd(m)}`+lab(L);
   else o+=`<rect class="el" x="${m-8}" y="105" width="16" height="55"/>${e.p==='short'?gnd(m):''}`+lab(e.p,L);
  }
  x+=W;
 }
 const zs=k(toZ(M.g),S.z0),zl=k(toZ(M.l),S.z0);
 $('sch').innerHTML=o+txt([480-span/4-20,218],`ZS = ${zf(zs)}`,'g')+txt([480+span/4+40,218],`ZL = ${zf(zl)}`,'g');
}
function drawF(){
 const tab=T&&T.s.length>1,lo=tab?T.s[0][0]:0,hi=tab?T.s[T.s.length-1][0]:1e9,x0=Math.max(lo,S.f*.7),x1=Math.min(hi,S.f*1.3),a=[],N=140;
 for(let i=0;i<=N;i++){const f=x0+(x1-x0)*i/N,q=amp(f),b=dev(f);a.push([f,2*dB(abs(q.s[2])),2*dB(abs(q.s[0])),2*dB(abs(q.s[3])),dB(nf(q.n,ZERO)),dB(c2n(b.C,S.z0).F)])}
 const L=(i,c)=>({c,p:a.map(r=>[r[0],Math.max(-60,r[i])])}),pk=Math.max(...a.map(r=>r[1])),m0=(X,Y,B,t)=>`<line class="f0" x1="${X(S.f)}" x2="${X(S.f)}" y1="${t}" y2="${B}"/>`;
 const end=(X,Y,i,s,c,dy=-6,at=.03)=>{const r=a[Math.round(N*at)];return txt([X(r[0]),Y(Math.max(-29,Math.min(pk+2,r[i])))+dy],s,c,at>.5?'end':'start')};
 plot('s1',{x0,x1,y0:-30,y1:Math.ceil((pk+3)/5)*5,xl:'f (GHz)',yl:'dB',lines:[L(1,'c1'),L(2,'c2'),L(3,'c3')],extra:(X,Y,B,t,w)=>w==='back'?m0(X,Y,B,t):end(X,Y,1,'S21','g')+end(X,Y,2,'S11','r',-6,.05)+(()=>{const r=a[N-4];return`<text class="t" style="fill:var(--ok)" text-anchor="end" x="${X(r[0])}" y="${Y(Math.max(-29,r[3]))+16}">S22</text>`})()});
 const v=a.flatMap(r=>[r[4],r[5]]),mn=Math.min(...v),f0n=a[N>>1][4],mx=Math.min(Math.max(...a.map(r=>r[4])),Math.max(f0n+2,mn+3)),pd=(mx-mn)*.15+.05;
 plot('s2',{x0,x1,y0:Math.max(0,mn-pd),y1:mx+pd,xl:'f (GHz)',yl:'dB',lines:[L(4,'c4'),L(5,'c5')],extra:(X,Y,B,t,w)=>w==='back'?m0(X,Y,B,t):txt([X(a[N>>1][0]),Y(Math.min(mx,f0n))-10],'NF','n')+txt([X(a[N-3][0]),Y(a[N-3][5])+16],'Fmin','n','end')});
 let h=tab?'ผลนี้ใช้ค่า S ของทรานซิสเตอร์ที่เปลี่ยนตามความถี่จากตารางข้อมูล · The sweep uses the transistor data at each frequency.'+(hasN()?'':' ไฟล์ไม่มีข้อมูลสัญญาณรบกวนตามความถี่ จึงใช้ค่าที่พิมพ์ไว้คงที่ · The noise parameters are held at the typed values.'):'มีข้อมูลทรานซิสเตอร์เพียงความถี่เดียว จึงถือว่าค่า S และค่าสัญญาณรบกวนคงที่ กราฟแสดงเฉพาะผลของวงจรแมตช์และ Ls · With data at one frequency only, the transistor is held constant and the curves show the effect of the matching networks. Open an .s2p file for a full sweep.';
 $('swn').textContent=h;
}
function friis(){
 const L=un(Math.max(0,S.l1)),F1=nf(M.A.n,ZERO),G1=GA(M.A.s,ZERO),F2=un(Math.max(0,S.f2));
 const a=[(L-1)*T0,L*(F1-1)*T0,L*(F2-1)/G1*T0],sum=a[0]+a[1]+a[2],mx=Math.max(...a);
 $('fr').innerHTML=[['สูญเสียก่อน LNA','Loss'],['LNA','LNA'],['ภาคถัดไป','Next stage']].map((n,i)=>`<div class="bar"><span>${n[0]} <small>${n[1]===n[0]?'':n[1]}</small></span><i style="width:${mx?100*a[i]/mx:0}%"></i><em>${fx(a[i],1)} K</em></div>`).join('');
 $('sys').innerHTML=cells([[fx(dB(1+sum/T0))+' dB','NF รวม · System NF','n'],[fx(sum,0)+' K','Tₑ รวม · Noise temperature'],[fx(100*a[1]/sum,0)+' %','ส่วนที่มาจาก LNA · Share from the LNA']]);
}
function bandMu(){if(!T||T.s.length<2)return'';const bad=T.s.map(r=>[r[0],stab(a2s(dev(r[0]).A,S.z0)).mu]).filter(r=>r[1]<1);
 if(!bad.length)return'μ > 1 ทุกความถี่ในตาราง · μ > 1 at every frequency in the data';
 const step=[];for(const r of T.s)if(bad.some(b=>b[0]===r[0])){const l=step[step.length-1];if(l&&l.i===T.s.indexOf(r)-1){l.b=r[0];l.i++}else step.push({a:r[0],b:r[0],i:T.s.indexOf(r)})}
 return'μ < 1 ที่ '+step.slice(0,3).map(q=>q.a===q.b?fx(q.a,1):`${fx(q.a,1)}–${fx(q.b,1)}`).join(', ')+' GHz · potentially unstable there'}
function render(){
 M=calc();const{t,n,s}=M,Fm=dB(n.F);
 nets2();M.A=amp(S.f);
 $('goal').value=Math.round(100*(S.up/NFMAX)**.5);$('ogoal').textContent=fx(Fm+S.up)+' dB';
 for(const p of['opt','gain','match','max'])$('p-'+p).setAttribute('aria-pressed',S.pick===p);$('p-max').disabled=!t.gm;$('auto').setAttribute('aria-pressed',!S.gl);
 $('res').innerHTML=cells([[fx(dB(M.F))+' dB','NF · Fmin '+fx(Fm)+' dB','n'],[M.bad?'—':fx(dB(M.GT))+' dB','G<sub>T</sub> · Transducer gain','g'],[pf(M.g),'Γ<sub>S</sub>'],[pf(M.l),'Γ<sub>L</sub>'],[M.bad?'—':fx(M.vi),'VSWR อินพุต · input',M.vi>3?'w':''],[M.bad?'—':fx(M.vo),'VSWR เอาต์พุต · output',M.vo>3?'w':'']]);
 $('warn').textContent=M.msg;$('warn').hidden=!M.msg;
 const bm=bandMu();$('vd').className='verdict '+(t.ok?'ok':'bad');$('vd').innerHTML=(t.ok?'เสถียรโดยไม่มีเงื่อนไข · Unconditionally stable':'อาจไม่เสถียร · Potentially unstable')+` ที่ ${fx(S.f,2)} GHz`+(bm?`<small>${bm.replace(/</g,'&lt;')}</small>`:'');
 $('stb').innerHTML=cells([[fx(t.K),'K'],[fx(t.d),'|Δ|'],[fx(t.mu),'μ'],[fx(dB(t.mag||t.msg),1)+' dB',t.ok?'MAG':'MSG'],[pf(n.go),'Γ<sub>opt</sub> หลังปรับ · conditioned'],[pf(conj(s[0])),'S<sub>11</sub>* หลังปรับ · conditioned']]);
 $('ols').textContent=fx(S.ls)+' nH';$('rv').disabled=S.rt==='none';
 $('cir').innerHTML=cells([[fx(dB(nf(M.A.n,ZERO)))+' dB','NF ทั้งวงจร · whole circuit','n'],[fx(2*dB(abs(M.A.s[2])))+' dB','|S<sub>21</sub>|','g'],[lowdB(M.A.s[0]),'|S<sub>11</sub>|'],[lowdB(M.A.s[3]),'|S<sub>22</sub>|']]);
 const G=div(sub(ONE,pol(S.n[1],S.n[2])),add(ONE,pol(S.n[1],S.n[2])))[0],phys=4*S.n[3]/S.z0*G>=(un(S.n[0])-1)*.999;
 $('src').innerHTML='';$('src').textContent=({fet:'ค่าตัวอย่างแบบตำราที่ 4 GHz ใช้ตรวจคำตอบด้วยมือได้ · Textbook-style sample at one frequency, easy to check by hand.',hemt:'ค่าคำนวณจากวงจรสมมูลของ pHEMT ไม่ใช่อุปกรณ์จริง · Calculated from an equivalent-circuit model, not a real part.',own:T?`${S.name}: ${T.s.length} ความถี่ · frequencies`+(T.n.length?'':' · ไม่มีข้อมูลสัญญาณรบกวนในไฟล์ กรุณาพิมพ์ค่าจาก datasheet · no noise data in the file, so type Fmin, Γopt and Rn from the datasheet'):'ค่าที่คุณกรอก · Values you typed.'})[S.ex]+(phys?'':' ⚠ ค่าสัญญาณรบกวนชุดนี้ขัดกับฟิสิกส์ (4RnGopt < Fmin − 1) ตรวจค่าอีกครั้ง · These noise parameters are not physically consistent; check them.');
 drawS();drawL();drawT();drawC();drawF();friis();
 try{localStorage.setItem(KEY,JSON.stringify(snap()))}catch(e){}
}
function fill(){
 $('ex').value=S.ex;$('f').value=S.f;$('z0').value=S.z0;S.s.forEach((x,i)=>{$('m'+i).value=x[0];$('a'+i).value=x[1]});S.n.forEach((x,i)=>$('n'+i).value=x);
 for(const i of['ls','rt','rv','kind','q','l1','f2'])$(i).value=S[i];
}
const snap=()=>({...S,tab:S.ex==='own'?T:null});
function load(d){try{if(d&&Array.isArray(d.s)&&d.s.length===4&&Array.isArray(d.n)&&d.f>0){S={...def(),...d};T=S.ex==='hemt'?HT:S.tab;S.tab=null}}catch(e){}fill();render()}

/* ---------- events ---------- */
let due=0;const go=()=>{if(!due)due=requestAnimationFrame(()=>{due=0;render()})};
const num=(id,ok,set)=>$(id).addEventListener('input',()=>{const v=parseFloat($(id).value),g=Number.isFinite(v)&&ok(v);$(id).setAttribute('aria-invalid',!g);if(g){set(v);go()}});
const own=()=>{if(S.ex!=='own'){S.ex='own';T=null;$('ex').value='own'}};
num('f',v=>v>0,v=>{S.f=v;if(T){S.f=Math.min(T.s[T.s.length-1][0],Math.max(T.s[0][0],v));fromTable();const a=root.activeElement;fill();if(a===$('f'))$('f').value=v;$('f').setAttribute('aria-invalid',S.f!==v)}});
$('f').addEventListener('change',()=>{$('f').value=S.f;$('f').setAttribute('aria-invalid',false)});
num('z0',v=>v>=1,v=>{own();T=null;S.z0=v});
for(let i=0;i<4;i++){num('m'+i,v=>v>(i===1||i===2?0:-1e-9)&&(i===1||v<2),v=>{own();T=null;S.s[i][0]=v});num('a'+i,()=>true,v=>{own();T=null;S.s[i][1]=v})}
[v=>v>0,v=>v>=0&&v<1,()=>true,v=>v>0].forEach((ok,i)=>num('n'+i,ok,v=>{if(S.ex!=='own')own();if(T&&T.n.length)T={...T,n:[]};S.n[i]=v}));
num('ls',()=>true,v=>S.ls=v);num('rv',v=>v>0,v=>S.rv=v);num('l1',v=>v>=0,v=>S.l1=v);num('f2',v=>v>=0,v=>S.f2=v);
$('goal').addEventListener('input',()=>{S.up=Math.max(.02,NFMAX*($('goal').value/100)**2);if(S.pick!=='match')S.pick='gain';go()});
$('rt').addEventListener('change',()=>{S.rt=$('rt').value;S.rv=S.rt==='ser'?20:300;$('rv').value=S.rv;go()});
for(const i of['kind','ni','no','q'])$(i).addEventListener('change',()=>{S[i]=i==='kind'?$(i).value:+$(i).value;if(i==='kind')S.ni=S.no=0;go()});
for(const p of['opt','gain','match','max'])$('p-'+p).addEventListener('click',()=>{S.pick=p;S.gl=null;go()});
$('auto').addEventListener('click',()=>{S.gl=null;go()});
$('ex').addEventListener('change',()=>{const v=$('ex').value,d=def();if(v==='own'){S.ex=v;S.name='';T=null}else{S={...d,ex:v,kind:S.kind,q:S.q,l1:S.l1,f2:S.f2};T=null;if(v==='hemt'){T=HT;S.f=5;S.up=.15;S.ls=.15;S.rt='ser';S.rv=20;fromTable()}}$('file').value='';fill();render()});
$('file').addEventListener('change',async()=>{const f=$('file').files[0];if(!f)return;try{const t=parseS2P(await f.text());T=t;S.ex='own';S.name=f.name;S.z0=t.z0;S.ls=0;S.rt='none';S.gl=null;S.pick='gain';const m=t.n.length?t.n:t.s;S.f=rnd(m[m.length>>1][0],6);S.f=Math.min(t.s[t.s.length-1][0],Math.max(t.s[0][0],S.f));fromTable();fill();render()}catch(e){$('src').textContent=e.message;$('src').className='note e';setTimeout(()=>$('src').className='note',6000)}});
function drag(id,set){const el=$(id),mv=e=>{const r=el.getBoundingClientRect(),q=660/r.width;let g=[((e.clientX-r.left)*q-CX)/R0,(CX-(e.clientY-r.top)*q)/R0];const m=abs(g);if(m>.96)g=k(g,.96/m);set(g);go()};
 /* on touch screens, only a drag that starts on the point moves it, so the page can still scroll; a tap also places it */
 const pos=e=>{const r=el.getBoundingClientRect(),q=660/r.width;return[(e.clientX-r.left)*q,(e.clientY-r.top)*q,q]},inside=e=>{const p=pos(e);return Math.hypot(p[0]-CX,p[1]-CX)<=R0+15},near=e=>{const p=pos(e),g=px(id==='cS'?M.g:M.l);return Math.hypot(p[0]-g[0],p[1]-g[1])<32*p[2]};
 el.addEventListener('touchstart',e=>{if(near(e.touches[0]))e.preventDefault()},{passive:false});
 el.addEventListener('click',e=>{if(inside(e))mv(e)});
 el.addEventListener('pointerdown',e=>{if(!inside(e)||(e.pointerType==='touch'&&!near(e)))return;el.setPointerCapture(e.pointerId);mv(e)});
 el.addEventListener('pointermove',e=>{if(el.hasPointerCapture(e.pointerId))mv(e)});
 el.tabIndex=0;el.addEventListener('keydown',e=>{const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];if(!d)return;e.preventDefault();const g=add(id==='cS'?M.g:M.l,k(d,.01));if(abs(g)<.96){set(g);go()}})}
drag('cS',g=>{S.gs=g;S.pick='man'});drag('cL',g=>S.gl=g);
$('copy').addEventListener('click',async()=>{
 const e=a=>a.map(x=>`${x.at==='ser'?'series':'shunt'} ${x.p} ${val(x)}`).join(' → ')||'direct',A=M.A;
 const x=[['f',S.f+' GHz'],['Z0',S.z0+' Ω'],...LAB.map((l,i)=>[l[1],`${S.s[i][0]} ∠ ${S.s[i][1]}°`]),['Fmin',S.n[0]+' dB'],['Γopt',`${S.n[1]} ∠ ${S.n[2]}°`],['Rn',S.n[3]+' Ω'],['Ls',S.ls+' nH'],['Output resistor',S.rt==='none'?'none':`${S.rt==='ser'?'series':'shunt'} ${S.rv} Ω`],['K / μ',`${fx(M.t.K)} / ${fx(M.t.mu)}`],['ΓS',pf(M.g,3)],['ΓL',pf(M.l,3)],['Input network (source → FET)',e(M.NI[S.ni])],['Output network (FET → load)',e(M.NO[S.no].slice().reverse())],['Inductor Q',+S.q||'ideal'],['NF',fx(dB(nf(A.n,ZERO)))+' dB'],['Gain |S21|',fx(2*dB(abs(A.s[2])))+' dB'],['VSWR in / out',`${fx(M.vi)} / ${fx(M.vo)}`]].map(r=>r.join('\t')).join('\n');
 let ok=true;try{await navigator.clipboard.writeText(x)}catch(_){ok=false}
 const b=$('copy').querySelector('span');b.textContent=ok?'คัดลอกแล้ว · Copied':'คัดลอกไม่ได้ · The browser blocked copying';setTimeout(()=>b.textContent='Copy the design summary',2500)});
let lw=0;const ro=new ResizeObserver(()=>{const w=$('tr').clientWidth;if(w&&M.t&&w!==lw){lw=w;go()}});ro.observe($('tr'));

let old=null;try{old=JSON.parse(localStorage.getItem(KEY))}catch(e){}
load(old);
}
