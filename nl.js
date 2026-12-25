/* PA nonlinearity tab of the Microwave Engineering Learning Platform: constellation distortion and spectral regrowth.
   NLtab(H) fills <section id="nl"> and returns its redraw function. H holds helpers from index.html.
   The maths is in NLmath (no DOM), so it can be tested on its own. State is kept in localStorage under "mw16".
   Signal: complex baseband, 20 MHz channel, sampled at 122.88 MHz. The record is periodic (N samples), so one FFT of it gives the
   spectrum with no window. The PA is memoryless: y = A(|x|)·exp(j(arg x + φ(|x|))), with output amplitude 1 = saturation.
   ofdm : CP-OFDM, 1272 subcarriers × 15 kHz (106 RB, as in 5G NR), 14 symbols
   dfts : DFT-s-OFDM, 1200 subcarriers (100 RB), 14 symbols
   sc   : single carrier, 15.36 Mbaud, root-raised-cosine, roll-off 0.2 */
const NLmath=(()=>{
 const PI=Math.PI,FS=122.88,N=1<<17,NF=8192,NS=1<<14,NSYM=14,CP=1170,ROLL=.2,CH=20,MB=19.08,KSC={ofdm:1272,dfts:1200};
 /* ---- FFT, in place, power of two. inv = true gives the unscaled inverse ---- */
 const TW={};
 function fft(re,im,inv){
  const n=re.length,T=TW[n]||(TW[n]=(()=>{const c=new Float64Array(n/2),s=new Float64Array(n/2),r=new Uint32Array(n),b=Math.log2(n);
   for(let i=0;i<n/2;i++){c[i]=Math.cos(2*PI*i/n);s[i]=Math.sin(2*PI*i/n)}for(let i=0;i<n;i++)r[i]=(r[i>>1]>>1)|((i&1)<<(b-1));return{c,s,r}})());
  for(let i=0;i<n;i++){const j=T.r[i];if(j>i){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
  const g=inv?1:-1;
  for(let L=2,h=1,q=n/2;L<=n;L*=2,h*=2,q/=2)for(let k=0;k<h;k++){const wr=T.c[k*q],wi=g*T.s[k*q];
   for(let i=k;i<n;i+=L){const j=i+h,a=re[j]*wr-im[j]*wi,b=re[j]*wi+im[j]*wr;re[j]=re[i]-a;im[j]=im[i]-b;re[i]+=a;im[i]+=b}}
 }
 /* ---- DFT of any length made of small factors (1200 = 2·2·2·2·3·5·5), scaled by 1/√n ---- */
 function dft(re,im,inv){
  const M=re.length,g=inv?1:-1,c=new Float64Array(M),s=new Float64Array(M);for(let i=0;i<M;i++){c[i]=Math.cos(2*PI*i/M);s[i]=g*Math.sin(2*PI*i/M)}
  const rec=(o,st,n)=>{
   if(n===1)return[[re[o]],[im[o]]];
   const p=[2,3,5].find(q=>n%q===0)||n,m=n/p,sub=[],R=new Float64Array(n),I=new Float64Array(n);for(let r=0;r<p;r++)sub.push(rec(o+r*st,st*p,m));
   for(let k=0;k<n;k++){let a=0,b=0;for(let r=0;r<p;r++){const w=(r*k*st)%M,x=sub[r][0][k%m],y=sub[r][1][k%m];a+=x*c[w]-y*s[w];b+=x*s[w]+y*c[w]}R[k]=a;I[k]=b}
   return[R,I]};
  const [R,I]=rec(0,1,M),f=1/Math.sqrt(M);return[R.map(v=>v*f),I.map(v=>v*f)];
 }
 /* ---- constellations, mean power 1 ---- */
 const MODS={qpsk:{t:'QPSK',b:2,ev:17.5},'16':{t:'16QAM',b:4,ev:12.5},'64':{t:'64QAM',b:6,ev:8},'256':{t:'256QAM',b:8,ev:3.5},'1024':{t:'1024QAM',b:10,ev:2.5},'4096':{t:'4096QAM',b:12,ev:10**(-38/20)*100},
  apsk16:{t:'16APSK',b:4,ev:0},apsk32:{t:'32APSK',b:5,ev:0}};
 const PTS={};
 function points(m){
  if(PTS[m])return PTS[m];let p=[];
  const ring=(n,r,a)=>{for(let i=0;i<n;i++)p.push([r*Math.cos(a+2*PI*i/n),r*Math.sin(a+2*PI*i/n)])};
  if(m==='apsk16'){ring(4,1,PI/4);ring(12,2.85,PI/12)}                     /* DVB-S2, code rate 3/4 */
  else if(m==='apsk32'){ring(4,1,PI/4);ring(12,2.84,PI/12);ring(16,5.27,0)} /* DVB-S2, code rate 3/4 */
  else{const L=Math.sqrt(2**MODS[m].b);for(let i=0;i<L;i++)for(let q=0;q<L;q++)p.push([2*i-L+1,2*q-L+1])}
  const k=1/Math.sqrt(p.reduce((s,[a,b])=>s+a*a+b*b,0)/p.length);return PTS[m]=p.map(([a,b])=>[a*k,b*k]);
 }
 const rng=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
 const start=l=>l*(NF+CP)+Math.min(l,4),cpl=l=>CP+(l<4?1:0);                /* 14 symbols fill the record exactly */
 const rrc=k=>{const a=Math.abs(k),lo=(1-ROLL)*NS/2;return a<=lo?1:a>=(1+ROLL)*NS/2?0:Math.sqrt(.5*(1+Math.cos(PI*(a-lo)/(ROLL*NS))))};
 /* ---- transmitter: ideal symbols and the band-limited waveform, mean power 1 ---- */
 const cache=new Map();
 function tx(w,m){
  const key=w+m;if(cache.has(key))return cache.get(key);
  const P=points(m),r=rng(12345),n=w==='sc'?NS:NSYM*KSC[w],sr=new Float64Array(n),si=new Float64Array(n);
  for(let i=0;i<n;i++){const p=P[Math.floor(r()*P.length)];sr[i]=p[0];si[i]=p[1]}
  const re=new Float64Array(N),im=new Float64Array(N);
  if(w==='sc'){
   const a=sr.slice(),b=si.slice();fft(a,b);
   for(let k=-NS;k<NS;k++){const h=rrc(k);if(h){const j=(k+N)%N,q=(k+2*NS)%NS;re[j]=a[q]*h;im[j]=b[q]*h}}
  }else{
   const K=KSC[w];
   for(let l=0;l<NSYM;l++){
    let a=sr.subarray(l*K,l*K+K),b=si.subarray(l*K,l*K+K);if(w==='dfts')[a,b]=dft(a,b);
    const R=new Float64Array(NF),I=new Float64Array(NF);for(let k=0;k<K;k++){const j=(k-K/2+NF)%NF;R[j]=a[k];I[j]=b[k]}
    fft(R,I,true);const s=start(l),c=cpl(l);for(let i=0;i<c+NF;i++){const j=(i-c+NF)%NF;re[s+i]=R[j];im[s+i]=I[j]}
   }
   /* channel filter: flat over the subcarriers, zero at the channel edge */
   fft(re,im);const lo=(KSC.ofdm/2+1)*N/NF,hi=CH/2/FS*N;
   for(let j=0;j<N;j++){const a=Math.min(j,N-j),h=a<=lo?1:a>=hi?0:.5*(1+Math.cos(PI*(a-lo)/(hi-lo)));re[j]*=h;im[j]*=h}
  }
  fft(re,im,true);let p=0;for(let i=0;i<N;i++)p+=re[i]*re[i]+im[i]*im[i];p=1/Math.sqrt(p/N);for(let i=0;i<N;i++){re[i]*=p;im[i]*=p}
  const pw=new Float64Array(N);for(let i=0;i<N;i++)pw[i]=10*Math.log10(re[i]*re[i]+im[i]*im[i]+1e-12);
  const srt=Float64Array.from(pw).sort(),ccdf=q=>srt[Math.min(N-1,Math.floor(N*(1-q)))];
  const o={w,m,sr,si,re,im,papr:ccdf(1e-3),peak:srt[N-1],ccdf,srt};
  cache.set(key,o);if(cache.size>12)cache.delete(cache.keys().next().value);return o;
 }
 /* ---- PA: returns [output amplitude, phase in rad] for input amplitude x ----
    rapp : small-signal gain 1, x = 1 is where the straight gain line meets saturation; AM/PM is 'ph' degrees at x = 1
    saleh: classic TWT set (2.1587, 1.1517, 4.0033, 9.1040), scaled so x = 1 gives saturation, output 1
    dpd  : ideal inverse in front of the PA, so the pair is straight up to saturation and then clips */
 const SR=1/1.1517;                                                       /* r² at Saleh saturation */
 function amp(pa,x,dpd){
  if(dpd)return[Math.min(x,1),0];
  if(pa.k==='saleh')return[2*x/(1+x*x),4.0033*SR*x*x/(1+9.104*SR*x*x)];
  return[x/(1+x**(2*pa.p))**(1/(2*pa.p)),pa.ph*PI/180*2*x*x/(1+x*x)];
 }
 const bin=f=>Math.round(f/FS*N);
 /* ---- one run: o = {pa, ibo, dpd, psd, con} ---- */
 function run(T,o){
  const a=10**(-o.ibo/20),re=new Float64Array(N),im=new Float64Array(N);let p2=0,p1=0;
  for(let i=0;i<N;i++){
   const u=T.re[i]*a,v=T.im[i]*a,x=Math.sqrt(u*u+v*v);if(x<1e-9)continue;
   const [y,f]=amp(o.pa,x,o.dpd),g=y/x;p2+=y*y;p1+=y;
   if(f){const c=g*Math.cos(f),s=g*Math.sin(f);re[i]=u*c-v*s;im[i]=u*s+v*c}else{re[i]=u*g;im[i]=v*g}
  }
  const R={obo:-10*Math.log10(p2/N),eta:PI/4*p2/p1};                       /* eta: ideal class B at saturation level 1 */
  /* receiver, before the spectrum FFT overwrites the waveform */
  let rr,ri;
  if(T.w!=='sc'){
   const K=KSC[T.w],off=CP>>1;rr=new Float64Array(NSYM*K);ri=new Float64Array(NSYM*K);
   for(let l=0;l<NSYM;l++){
    const s=start(l)+cpl(l)-off,A=new Float64Array(NF),B=new Float64Array(NF);for(let i=0;i<NF;i++){const j=(i-off+NF)%NF;A[j]=re[s+i];B[j]=im[s+i]}
    fft(A,B);let c=new Float64Array(K),d=new Float64Array(K);for(let k=0;k<K;k++){const j=(k-K/2+NF)%NF;c[k]=A[j];d[k]=B[j]}
    if(T.w==='dfts')[c,d]=dft(c,d,true);rr.set(c,l*K);ri.set(d,l*K);
   }
  }
  fft(re,im);
  if(T.w==='sc'){rr=new Float64Array(NS);ri=new Float64Array(NS);for(let k=-NS;k<NS;k++){const h=rrc(k);if(h){const j=(k+N)%N,q=(k+2*NS)%NS;rr[q]+=re[j]*h;ri[q]+=im[j]*h}}fft(rr,ri,true)}
  /* remove one common gain and phase (least squares), as a receiver does, then EVM */
  let gr=0,gi=0,e0=0;const n=rr.length;
  for(let i=0;i<n;i++){const s=T.sr[i],t=T.si[i];gr+=rr[i]*s+ri[i]*t;gi+=ri[i]*s-rr[i]*t;e0+=s*s+t*t}
  const g2=(gr*gr+gi*gi)/e0,c=gr/g2,d=-gi/g2;let e=0;
  for(let i=0;i<n;i++){const x=rr[i]*c-ri[i]*d,y=rr[i]*d+ri[i]*c;rr[i]=x;ri[i]=y;e+=(x-T.sr[i])**2+(y-T.si[i])**2}
  R.evm=100*Math.sqrt(e/e0);
  const pwr=(f0,f1)=>{let s=0;for(let k=bin(f0);k<=bin(f1);k++){const j=(k+N)%N;s+=re[j]*re[j]+im[j]*im[j]}return s},P0=pwr(-MB/2,MB/2),lv=f=>Math.min(99,10*Math.log10(P0/(pwr(f-MB/2,f+MB/2)+1e-30*P0)));
  R.lo=lv(-CH);R.up=lv(CH);R.aclr=Math.min(R.lo,R.up);R.alt=Math.min(lv(-2*CH),lv(2*CH));
  if(o.psd)R.psd=psd(re,im,P0);
  if(o.con){R.rr=rr;R.ri=ri;R.ser=ser(T,rr,ri)}
  return R;
 }
 /* spectrum in dB relative to the mean in-channel density, 0.25 MHz bins, ±50 MHz */
 function psd(re,im,P0){
  const out=[],w=bin(.25),ref=P0/(2*bin(MB/2)+1);
  for(let f=-50;f<=50.001;f+=.25){let s=0;const c=bin(f)-(w>>1);for(let k=c;k<c+w;k++){const j=(k+N)%N;s+=re[j]*re[j]+im[j]*im[j]}out.push([f,10*Math.log10(s/w/ref+1e-12)])}
  return out;
 }
 function inPsd(T){if(!T.psd){const a=T.re.slice(),b=T.im.slice();fft(a,b);let p=0;const h=bin(MB/2);for(let k=-h;k<=h;k++){const j=(k+N)%N;p+=a[j]*a[j]+b[j]*b[j]}T.psd=psd(a,b,p)}return T.psd}
 /* symbols that land nearest to a wrong point, with no noise added */
 function ser(T,x,y){
  const P=points(T.m),n=x.length;let bad=0;
  if(T.m[0]==='a'){for(let i=0;i<n;i++){let b=9,w=null;for(const p of P){const d=(x[i]-p[0])**2+(y[i]-p[1])**2;if(d<b){b=d;w=p}}if(Math.abs(w[0]-T.sr[i])+Math.abs(w[1]-T.si[i])>1e-6)bad++}}
  else{const L=Math.sqrt(P.length),D=L>1?P[1][1]-P[0][1]:1,q=v=>Math.max(0,Math.min(L-1,Math.round((v-P[0][1])/D)));for(let i=0;i<n;i++)if(q(x[i])!==q(T.sr[i])||q(y[i])!==q(T.si[i]))bad++}
  return bad/n;
 }
 /* smallest input back-off for the EVM limit (e) and for the ACLR limit (a), found separately by bisection; w is the stricter one.
    undefined = no limit, null = even MAXB dB is not enough, sat = already met at the lowest setting */
 const MAXB=26,MINB=-3;
 function need(T,pa,dpd,ev,ac){
  const seen=new Map(),at=i=>{if(!seen.has(i))seen.set(i,{ibo:i,...run(T,{pa,ibo:i,dpd})});return seen.get(i)};
  const find=ok=>{let lo=MINB,hi=MAXB;if(!ok(at(hi)))return null;if(ok(at(lo)))return{...at(lo),sat:true};for(let i=0;i<8;i++){const m=(lo+hi)/2;ok(at(m))?hi=m:lo=m}return at(hi)};
  const e=ev?find(q=>q.evm<=ev):undefined,a=ac?find(q=>q.aclr>=ac):undefined;
  return{e,a,w:e===null||a===null?null:!e?a:!a?e:e.ibo>a.ibo?e:a};
 }
 return {tx,run,amp,points,MODS,need,inPsd,fft,dft,CH,MB,N,FS,MAXB};
})();
if(typeof module!=='undefined')module.exports=NLmath;

function NLtab(H){
const {$,n,readouts,load,save}=H,M=NLmath,MODS=M.MODS;
const neg=s=>String(s).replace('-','−'),sb=(a,b)=>`${a}<sub>${b}</sub>`,db=v=>20*Math.log10(v);
const WV={ofdm:'CP-OFDM',dfts:'DFT-s-OFDM',sc:'Single carrier'};
$('nl').innerHTML=`<style>
.nlp{width:100%;display:block;height:clamp(250px,26vw,310px)}.nlp.h{height:170px}.nlp.m{height:260px}
.nlc{width:100%;aspect-ratio:1;display:block}
.nl1,.nl2,.nl3,.nl4{fill:none;stroke-width:2.2;stroke-linejoin:round}.nl1{stroke:var(--cob)}.nl2{stroke:var(--red)}.nl3{stroke:var(--ink);stroke-width:1.6;stroke-dasharray:6 5}.nl4{stroke:var(--ok)}
.nlr,.nlb,.nli{fill:none;stroke-linecap:round}.nlr{stroke:var(--red)}.nlb{stroke:var(--cob)}.nli{stroke:var(--ink)}
.nlh{fill:var(--line);opacity:.75}.nls{fill:var(--pale)}
.nlt{font:600 13px Inter,"IBM Plex Sans Thai",system-ui,sans-serif;fill:var(--ink);paint-order:stroke;stroke:var(--bg);stroke-width:4px;stroke-linejoin:round}
.nll{stroke:var(--mut);stroke-width:1.5;stroke-dasharray:3 4}
.nltop{display:grid;grid-template-columns:minmax(0,1.12fr) minmax(0,1fr);gap:16px;align-items:start}@media(max-width:560px){.nltop{grid-template-columns:minmax(0,1fr)}}
.nlk{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:14px;color:var(--mut);margin:4px 0 12px}.nlk svg{width:26px;height:10px;margin-right:6px;vertical-align:middle}
.nlg{font-size:18px;margin:0 0 6px}.nlg.t{margin-top:18px}
.nlsl{display:grid;grid-template-columns:minmax(0,1fr) 4.8em;gap:10px;align-items:center;margin:4px 0 10px}.nlsl output{font:600 18px "Space Grotesk",system-ui,sans-serif;text-align:right;font-variant-numeric:tabular-nums}
.nlsw{display:flex;gap:10px;align-items:center;min-height:44px;margin:0 0 14px;cursor:pointer}.nlsw input{width:22px;height:22px;flex:none;margin:0;accent-color:var(--cob)}
#nl .read{display:flex;flex-wrap:wrap}#nl .read div{flex:1 1 140px}
#nl .seg{margin-bottom:22px}#nl .seg .btn{flex:1 1 150px}
#nl table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:15px}#nl th{text-align:left;font-size:13px;color:var(--mut);font-weight:600;padding:6px 8px;vertical-align:bottom}#nl td{padding:8px;border-top:1px solid var(--line)}
.nln{background:var(--pale)}#nl td:not(:first-child){white-space:nowrap}.nlx{overflow-x:auto;margin-bottom:10px}.nlbar{height:10px;border-radius:0 4px 4px 0;background:var(--cob);margin-top:4px;min-width:2px}#nl td.nlw{min-width:120px}
</style>
<div class="wrap">
 <h2 style="font-size:clamp(24px,3vw,32px);margin-bottom:14px">PA Nonlinearity <small>ผลต่อ constellation และ spectral regrowth ของการมอดูเลตสมัยใหม่</small></h2>
 <div class="row seg" id="nl-seg">
  <button class="btn" data-p="sig">Constellation และสเปกตรัม<span>EVM, ACLR, AM/AM, AM/PM</span></button>
  <button class="btn" data-p="bo">Back-off และ DPD<span>EVM and ACLR vs output power</span></button>
  <button class="btn" data-p="cmp">เทียบการมอดูเลต<span>Compare modern modulations</span></button>
 </div>
 <div class="row" aria-label="Examples"><button class="btn" data-e="dl">5G downlink · 256QAM</button><button class="btn" data-e="ul">5G uplink · DFT-s-OFDM</button><button class="btn" data-e="wifi">Wi-Fi 7 · 4096QAM</button><button class="btn" data-e="sat">Satellite TWT · 16APSK</button></div>
 <div class="tool">
 <div>
  <div data-q="sig">
   <div class="nltop">
    <div><h3 class="nlg">Constellation ที่เครื่องรับ <small>Received</small></h3>
     <svg class="nlc" id="nl-con" role="img" aria-label="Received constellation after the power amplifier compared with the ideal points"></svg>
     <p class="nlk" id="nl-ck"></p></div>
    <div><h3 class="nlg">AM/AM <small>Output vs input level</small></h3>
     <svg class="nlp h" id="nl-am" role="img" aria-label="AM/AM curve with the distribution of the signal envelope"></svg>
     <h3 class="nlg" style="margin-top:8px">AM/PM <small>Phase shift vs input level</small></h3>
     <svg class="nlp h" id="nl-pm" role="img" aria-label="AM/PM curve"></svg>
     <p class="hint" style="text-align:left">พื้นสีอ่อน = สัดส่วนเวลาที่สัญญาณอยู่ที่ระดับนั้น <span class="en">Pale area: how often the signal is at each level</span></p></div>
   </div>
   <label class="nlsw"><input type="checkbox" id="nl-zm"><span>ขยายมุมนอกสุด <small>Zoom in on the outer corner, where peaks are compressed</small></span></label>
   <h3 class="nlg">Spectral regrowth <small>Output spectrum, 20 MHz channel</small></h3>
   <svg class="nlp" id="nl-sp" role="img" aria-label="Output spectrum with adjacent channel leakage"></svg>
   <p class="nlk" id="nl-sk"></p>
   <p class="hint" id="nl-sh" style="text-align:left;min-height:1.6em"></p>
  </div>
  <div data-q="bo">
   <h3 class="nlg">EVM <small>Error vector magnitude vs output back-off</small></h3>
   <svg class="nlp m" id="nl-b1" role="img" aria-label="EVM versus output back-off with and without predistortion"></svg>
   <h3 class="nlg t">ACLR <small>Adjacent channel leakage ratio vs output back-off</small></h3>
   <svg class="nlp m" id="nl-b2" role="img" aria-label="ACLR versus output back-off with and without predistortion"></svg>
   <p class="nlk" id="nl-bk"></p>
   <div class="read" id="nl-br"></div>
  </div>
  <div data-q="cmp">
   <h3 class="nlg">ต้องลดกำลังเท่าไรจึงผ่านเกณฑ์ <small>Output back-off needed to meet the limits, same PA</small></h3>
   <div class="nlx" id="nl-tb"></div>
   <p class="note" id="nl-tn" style="margin-top:0"></p>
   <h3 class="nlg t">ยอดของสัญญาณ (PAPR) <small>How often the power rises above average (CCDF)</small></h3>
   <svg class="nlp m" id="nl-cc" role="img" aria-label="CCDF of the instantaneous power for three waveforms"></svg>
  </div>
 </div>
 <div>
  <fieldset>
   <legend>สัญญาณ <small>Signal</small></legend>
   <label>รูปคลื่น <small>Waveform</small><select id="nl-w"><option value="ofdm">CP-OFDM (5G, Wi-Fi)</option><option value="dfts">DFT-s-OFDM (5G uplink)</option><option value="sc">Single carrier, RRC 0.2</option></select></label>
   <label>การมอดูเลต <small>Modulation</small><select id="nl-m">${Object.entries(MODS).map(([k,v])=>`<option value="${k}">${v.t}${v.ev?'':' (DVB-S2)'}</option>`).join('')}</select></label>
  </fieldset>
  <fieldset style="margin-bottom:8px">
   <legend>วงจรขยายกำลัง <small>Power amplifier model</small></legend>
   <label>แบบจำลอง <small>Model</small><select id="nl-k"><option value="rapp">Solid state (Rapp)</option><option value="saleh">TWT (Saleh)</option></select></label>
   <label>เกณฑ์ ACLR <small>Limit</small><select id="nl-al"><option value="45">45 dB · 5G base station</option><option value="30">30 dB · 5G handset</option><option value="0">ไม่กำหนด · None</option></select></label>
  </fieldset>
  <label for="nl-ibo">Input back-off, IBO <small>ลดกำลังขาเข้าเฉลี่ยจากจุดอ้างอิง · average input below reference</small></label>
  <div class="nlsl"><input id="nl-ibo" type="range" min="-3" max="26" step="0.5"><output id="nl-ibov"></output></div>
  <div id="nl-rp">
   <label for="nl-p">ความคมของการอิ่มตัว p <small>Rapp smoothness; higher is a sharper knee</small></label>
   <div class="nlsl"><input id="nl-p" type="range" min="0.8" max="6" step="0.1"><output id="nl-pv"></output></div>
   <label for="nl-ph">AM/PM ที่จุดอ้างอิง <small>Phase shift at the reference input</small></label>
   <div class="nlsl"><input id="nl-ph" type="range" min="-40" max="40" step="1"><output id="nl-phv"></output></div>
  </div>
  <label class="nlsw"><input type="checkbox" id="nl-d"><span>เปิด DPD <small>Ideal digital predistortion</small></span></label>
  <div class="verdict" id="nl-vd" role="status"></div>
  <div class="read" id="nl-r"></div>
  <div class="concept" data-q="sig">
   <h3>แนวคิด <small>Concept</small></h3>
   <p class="f">y = A(|x|)·e<sup>j(∠x + φ(|x|))</sup></p>
   <p class="f">Rapp: A = x/(1 + x<sup>2p</sup>)<sup>1/2p</sup> &nbsp;·&nbsp; Saleh: A = 2x/(1 + x²)</p>
   <p class="f">EVM = √(Σ|r − s|²/Σ|s|²) &nbsp;·&nbsp; ACLR = P<sub>channel</sub>/P<sub>adjacent</sub></p>
   <p><b>AM/AM</b> กดยอดสัญญาณ จุดวงนอกจึงหดเข้าหาศูนย์กลาง <b>AM/PM</b> หมุนจุดตามขนาด จุดวงนอกจึงบิดไปจากวงใน <span class="en">AM/AM pulls the outer points inwards. AM/PM turns them by an angle that depends on level.</span></p>
   <p><b>Single carrier</b>: เห็นการบิดของจุดโดยตรง <b>OFDM</b>: ความเพี้ยนของแต่ละยอดกระจายไปทุก subcarrier จึงเห็นเป็นกลุ่มหมอกคล้าย noise รอบทุกจุด <span class="en">With OFDM, each clipped peak spreads over all subcarriers, so every point gets a noise-like cloud instead of a warp.</span></p>
   <p>เทอมอันดับ 3 (IM3) กว้าง 3 เท่าของสัญญาณ และอันดับ 5 กว้าง 5 เท่า จึงรั่วไปช่องข้างเคียง <span class="en">Third-order products are three times as wide as the signal and fifth-order five times, so they fall in the adjacent channels. This is spectral regrowth.</span></p>
  </div>
  <div class="concept" data-q="bo">
   <h3>แนวคิด <small>Concept</small></h3>
   <p class="f">OBO = P<sub>sat</sub>/P<sub>out,avg</sub> (dB) &nbsp;·&nbsp; class B: η = (π/4)·E[A²]/E[A]</p>
   <p>ลดกำลัง (back-off) ทำให้เชิงเส้นขึ้น แต่ประสิทธิภาพลดลง DPD ใส่ความเพี้ยนผกผันไว้ก่อน PA จึงใช้กำลังได้ใกล้จุดอิ่มตัวมากขึ้น <span class="en">Back-off buys linearity with efficiency. DPD applies the inverse curve before the PA, so the same limits are met closer to saturation.</span></p>
   <p>DPD แก้ส่วนที่เกินจุดอิ่มตัวไม่ได้ ยอดที่สูงกว่านั้นยังถูกตัด <span class="en">DPD cannot create power above saturation: peaks beyond it are still clipped. The DPD here is ideal, so real results will be worse.</span></p>
  </div>
  <div class="concept" data-q="cmp">
   <h3>แนวคิด <small>Concept</small></h3>
   <p>QAM อันดับสูงส่งบิตต่อสัญลักษณ์ได้มากขึ้น แต่จุดอยู่ชิดกัน จึงยอม EVM ได้น้อยลงและต้อง back-off มากขึ้น (คอลัมน์ OBO for EVM) <span class="en">Higher-order QAM carries more bits per symbol, but its points are closer together, so it allows less EVM and needs more back-off.</span></p>
   <p>ACLR ขึ้นกับรูปคลื่นมากกว่าอันดับของ QAM เมื่อเกณฑ์ ACLR เข้ม เกณฑ์นี้จะเป็นตัวกำหนด back-off <span class="en">ACLR depends on the waveform, hardly on the QAM order. When the ACLR limit is strict, it sets the back-off instead. Switch the limit to compare.</span></p>
   <p>OFDM มี PAPR สูงแทบเท่ากันทุก modulation เพราะรวมหลาย subcarrier เข้าด้วยกัน ส่วน DFT-s-OFDM มี PAPR ต่ำกว่า จึงใช้ใน uplink ของ 5G เพื่อประหยัดแบตเตอรี่ <span class="en">OFDM has nearly the same high PAPR for every modulation. DFT-s-OFDM has a lower one, which is why 5G handsets can use it to save power.</span></p>
   <p>16APSK และ 32APSK วางจุดเป็นวงแหวน มีระดับขนาดน้อยกว่า QAM จึงเหมาะกับ TWT ที่ทำงานใกล้จุดอิ่มตัว <span class="en">APSK puts its points on a few rings, so it has fewer amplitude levels than square QAM. That suits satellite amplifiers run near saturation.</span></p>
  </div>
  <p class="note" style="margin:12px 0 0">แบบจำลองเพื่อการสอน ไม่มี memory effect และไม่มี noise · <span>Teaching model: no memory effects and no receiver noise. All signals use one 20 MHz channel with 15 kHz subcarriers, so the Wi-Fi and satellite examples show the modulation, not the exact standard waveform. EVM limits: 5G NR, 3GPP TS 38.104 (1024QAM up to 4.2 GHz); 4096QAM, Wi-Fi 7 (−38 dB). APSK has no such limit here. Saleh curve: his 1981 TWT values.</span></p>
 </div>
 </div>
</div>`;

const D0={sub:'sig',w:'ofdm',m:'256',k:'rapp',p:2,ph:10,ibo:9,dpd:false,al:45,zm:false};
const S=load('mw16',{...D0});
for(const [k,o] of [['w',WV],['m',MODS]])if(!o[S[k]])S[k]=D0[k];
if(!['sig','bo','cmp'].includes(S.sub))S.sub='sig';
const EX={dl:{w:'ofdm',m:'256',k:'rapp',p:2,ph:10,ibo:9,al:45},ul:{w:'dfts',m:'qpsk',k:'rapp',p:2,ph:10,ibo:4,al:30},wifi:{w:'ofdm',m:'4096',k:'rapp',p:2,ph:10,ibo:12,al:0},sat:{w:'sc',m:'apsk16',k:'saleh',p:2,ph:10,ibo:3,al:0}};
const pa=()=>({k:S.k,p:S.p,ph:S.ph}),pkey=()=>S.k==='saleh'?'saleh':`r${S.p},${S.ph}`;

/* line plot: o = {x:[a,b], y:[a,b], xt, yt, xl, yl, yf, under, s:[{c,p}], over(X,Y)} */
function plot(id,o){
 const g=$(id),W=g.clientWidth,Ht=g.clientHeight;if(!W)return null;g.setAttribute('viewBox',`0 0 ${W} ${Ht}`);
 const l=46,r=W-12,t=24,b=Ht-38,X=v=>l+(v-o.x[0])/(o.x[1]-o.x[0])*(r-l),Y=v=>b-(v-o.y[0])/(o.y[1]-o.y[0])*(b-t),f=v=>neg(+v.toFixed(3));
 let s=`<clipPath id="${id}c"><rect x="${l}" y="${t}" width="${r-l}" height="${b-t}"/></clipPath>`+(o.under?`<g clip-path="url(#${id}c)">${o.under(X,Y,t,b)}</g>`:'');
 for(const v of o.yt)s+=`<line class="ax" x1="${l}" x2="${r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="lb" x="${l-7}" y="${Y(v)+4}" text-anchor="end">${(o.yf||f)(v)}</text>`;
 for(const v of o.xt)s+=`<line class="ax" x1="${X(v)}" x2="${X(v)}" y1="${t}" y2="${b}"/><text class="lb" x="${X(v)}" y="${b+16}" text-anchor="middle">${f(v)}</text>`;
 s+=`<text class="lb" x="${l}" y="13">${o.yl}</text><text class="lb" x="${(l+r)/2}" y="${Ht-6}" text-anchor="middle">${o.xl}</text><g clip-path="url(#${id}c)">`;
 for(const q of o.s)if(q.p.length)s+=`<path class="${q.c}" d="M${q.p.map(p=>X(p[0]).toFixed(1)+' '+Y(p[1]).toFixed(1)).join('L')}"/>`;
 g.innerHTML=s+'</g>'+(o.over?o.over(X,Y,t,b):'');return {X,Y,l,r};
}
const key=(c,t)=>`<span><svg viewBox="0 0 26 10" aria-hidden="true"><path class="${c}" d="M1 5H25"/></svg>${t}</span>`,kd=(c,t)=>`<span><svg viewBox="0 0 26 10" aria-hidden="true"><path class="${c}" style="stroke-width:7" d="M13 5h0"/></svg>${t}</span>`;
const rg=(a,b,s)=>{const o=[];for(let v=a;v<=b+1e-9;v+=s)o.push(+v.toFixed(6));return o};

function constel(T,R){
 const g=$('nl-con'),W=g.clientWidth;if(!W)return;g.setAttribute('viewBox',`0 0 ${W} ${W}`);
 const P=M.points(S.m),mx=Math.max(...P.map(p=>Math.max(Math.abs(p[0]),Math.abs(p[1])))),d=2/Math.sqrt(P.length)*mx;
 let c=0,h=mx*1.22+.12;if(S.zm){h=Math.max(mx*.17,Math.min(mx*.55,d*2.6));c=mx-h*.62}
 const X=v=>(W/2+(v-c)/h*W/2),Y=v=>(W/2-(v-c)/h*W/2),lim=c+h,lo=c-h,st=S.zm?1:Math.max(1,Math.ceil(R.rr.length/7000));
 let a='',k=0;for(let i=0;i<R.rr.length;i+=st){const x=R.rr[i],y=R.ri[i];if(x>lo&&x<lim&&y>lo&&y<lim){a+=`M${X(x).toFixed(1)} ${Y(y).toFixed(1)}h0`;k++}}
 const id=P.filter(p=>p[0]>lo&&p[0]<lim&&p[1]>lo&&p[1]<lim).map(p=>`M${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}h0`).join(''),dp=W/h/2*d,w=Math.max(1.3,Math.min(3,dp*.16)),wi=Math.max(1.2,Math.min(6,dp*.24));
 g.innerHTML=`<rect class="disk" x="1" y="1" width="${W-2}" height="${W-2}" rx="6" style="stroke:var(--line)"/>${S.zm?'':`<path class="ax" d="M${W/2} 4V${W-4}M4 ${W/2}H${W-4}"/><text class="lb" x="${W-10}" y="${W/2-6}" text-anchor="end">I</text><text class="lb" x="${W/2+7}" y="17">Q</text>`}<path class="${S.dpd?'nlb':'nlr'}" style="stroke-width:${w.toFixed(1)};opacity:.7" d="${a||'M0 0'}"/><path class="nli" style="stroke-width:${wi.toFixed(1)}" d="${id||'M0 0'}"/>`;
 $('nl-ck').innerHTML=kd(S.dpd?'nlb':'nlr',S.dpd?'หลัง DPD + PA · received':'หลัง PA · received')+kd('nli','จุดอุดมคติ · ideal');
}
function curves(T,R){
 const a=pa(),x0=-20,x1=8,xs=rg(x0,x1,.25),H0=new Float64Array(57),out=v=>[v,db(M.amp(a,10**(v/20),false)[0])],g0=S.k==='saleh'?db(2):0;
 let tot=0;for(let i=0;i<T.re.length;i+=4){const q=10*Math.log10(T.re[i]**2+T.im[i]**2+1e-12)-S.ibo,j=Math.round((q-x0)*2);if(j>=0&&j<57)H0[j]++;tot++}
 const hm=Math.max(...H0),shade=(X,Y,t,b)=>hm?`<path class="nlh" d="M${X(x0)} ${b}L${[...H0].map((v,j)=>X(x0+j/2).toFixed(1)+' '+(b-v/hm*(b-t)*.55).toFixed(1)).join('L')}L${X(x1)} ${b}Z"/>`:'';
 const xt=[-20,-15,-10,-5,0,5];
 plot('nl-am',{x:[x0,x1],y:[-20,3],xt,yt:[-20,-15,-10,-5,0],xl:'Input (dB)',yl:'Output (dB, 0 = P<tspan baseline-shift="sub" font-size="10">sat</tspan>)',under:shade,s:[{c:'nl3',p:xs.map(v=>[v,v+(S.dpd?0:g0)])},...(S.dpd?[{c:'nl1',p:xs.map(v=>[v,Math.min(v,0)])}]:[]),{c:'nl2',p:xs.map(out)}]});
 const ph=xs.map(v=>[v,M.amp(a,10**(v/20),false)[1]*180/Math.PI]),m=Math.max(10,...ph.map(p=>Math.abs(p[1])))*1.1,sg=S.k==='rapp'&&S.ph<0,k=m>40?20:m>20?10:5;
 plot('nl-pm',{x:[x0,x1],y:sg?[-m,m*.12]:[-m*.12,m],xt,yt:sg?rg(-Math.floor(m/k)*k,0,k):rg(0,m,k),xl:'Input (dB)',yl:'φ (°)',under:shade,s:[...(S.dpd?[{c:'nl1',p:xs.map(v=>[v,0])}]:[]),{c:'nl2',p:ph}]});
}
let spec=null;
function spectrum(T,R,U){
 const nar=$('nl-sp').clientWidth<460,L=S.dpd?U:R;
 spec={inp:M.inPsd(T),pa:L.psd,dpd:S.dpd?R.psd:null};
 spec.g=plot('nl-sp',{x:[-50,50],y:[-80,8],xt:nar?[-40,-20,0,20,40]:rg(-50,50,10),yt:rg(-80,0,20),xl:'ความถี่จากพาหะ · Offset from carrier (MHz)',yl:'dB',
  under:(X,Y,t,b)=>[-20,20].map(f=>`<rect class="nls" x="${X(f-M.MB/2)}" y="${t}" width="${X(M.MB)-X(0)}" height="${b-t}"/>`).join(''),
  s:[{c:'nl3',p:spec.inp},{c:'nl2',p:spec.pa},...(spec.dpd?[{c:'nl1',p:spec.dpd}]:[])],
  over:(X,Y,t)=>[[-20,R.lo],[20,R.up]].map(([f,v])=>`<text class="nlt" x="${X(f)}" y="${t+17}" text-anchor="middle">${nar?'':'ACLR '}${ac(v)}</text>`).join('')});
 $('nl-sk').innerHTML=key('nl2','ออกจาก PA · PA output')+(S.dpd?key('nl1','DPD + PA'):'')+key('nl3','ขาเข้า · input')+'<span>แถบสี = ช่องข้างเคียง · shaded: adjacent channels</span>';
 $('nl-sh').textContent='ชี้ที่กราฟเพื่ออ่านค่า · Point at the graph to read values';
}
const pe=v=>n(v,v<2?2:1),ac=v=>v>80?'> 80 dB':n(v,1)+' dB';
$('nl-sp').addEventListener('pointermove',e=>{if(!spec||!spec.g)return;const b=$('nl-sp').getBoundingClientRect(),i=Math.round((-50+(e.clientX-b.left-spec.g.l)/(spec.g.r-spec.g.l)*100+50)*4);if(i<0||i>=spec.pa.length)return;
 const v=q=>q[i][1]<-80?'< −80':neg(n(q[i][1],1));$('nl-sh').textContent=`${neg(n(spec.pa[i][0],2))} MHz: PA ${v(spec.pa)} dB${spec.dpd?`, DPD + PA ${v(spec.dpd)} dB`:''}, input ${v(spec.inp)} dB`});

/* ---------- back-off sweep and comparison: many runs, done in small steps so the page stays responsive ---------- */
let job=0;const memo=new Map();
const visible=()=>!$('nl').hidden;
async function steps(list,fn,done){const me=++job;for(const q of list){await new Promise(r=>setTimeout(r,0));if(me!==job||!visible())return;fn(q);done()}}
const GRID=rg(-3,26,1);
function sweepUi(){
 const kk=d=>`s${S.w}${S.m}|${d?'dpd':pkey()}`,get=d=>{const k=kk(d);if(!memo.has(k))memo.set(k,[]);return memo.get(k)};
 const A=get(false),B=get(true),T=M.tx(S.w,S.m),todo=[];
 for(const x of GRID)for(const [d,a] of [[false,A],[true,B]])if(!a.some(q=>q.ibo===x))todo.push([x,d,a]);
 const cur=M.run(T,{pa:pa(),ibo:S.ibo,dpd:S.dpd}),ev=MODS[S.m].ev;
 const draw=()=>{
  const s=a=>[...a].sort((p,q)=>p.ibo-q.ibo),sa=s(A),sbb=s(B),x=[0,24],xt=rg(0,24,4),xl='Output back-off, OBO (dB)',dot=(X,Y,v)=>cur.obo<=24?`<circle class="dot ${S.dpd?'c':'r'}" cx="${X(cur.obo)}" cy="${Y(v)}" r="7"/>`:'';
  const top=ev>=12?30:ev>=8?20:12,line=(X,Y,v,t,up)=>v?`<line class="nll" x1="${X(0)}" x2="${X(24)}" y1="${Y(v)}" y2="${Y(v)}"/><text class="nlt" x="${X(24)-4}" y="${Y(v)-6}" text-anchor="end">${t}</text>`:'';
  plot('nl-b1',{x,y:[0,top],xt,yt:rg(0,top,top/6>4?5:top/6>2.5?4:2),xl,yl:'EVM (%)',s:[{c:'nl2',p:sa.map(q=>[q.obo,q.evm])},{c:'nl1',p:sbb.map(q=>[q.obo,q.evm])}],over:(X,Y)=>line(X,Y,ev,`${MODS[S.m].t} ≤ ${pe(ev)}%`)+(cur.evm<=top?dot(X,Y,cur.evm):'')});
  plot('nl-b2',{x,y:[10,80],xt,yt:rg(10,80,10),xl,yl:'ACLR (dB)',s:[{c:'nl2',p:sa.map(q=>[q.obo,q.aclr])},{c:'nl1',p:sbb.map(q=>[q.obo,q.aclr])}],over:(X,Y)=>line(X,Y,S.al,`≥ ${S.al} dB`)+dot(X,Y,Math.min(80,Math.max(10,cur.aclr)))});
 };
 $('nl-bk').innerHTML=key('nl2','PA อย่างเดียว · PA alone')+key('nl1','DPD + PA')+kd(S.dpd?'nlb':'nlr','จุดทำงานตอนนี้ · operating point');
 const ndKey=d=>`n${S.w}${S.m}|${d?'dpd':pkey()}|${S.al}`,rd=()=>{
  const a=memo.get(ndKey(false))?.w,b=memo.get(ndKey(true))?.w,none=!ev&&!S.al,f=v=>none?'—':v===undefined?'…':v===null?`> ${M.MAXB} dB`:(v.sat?'≤ ':'')+n(v.obo,1)+' dB',e=v=>v?n(v.eta*100,0)+'%':none||v===null?'—':'…';
  readouts($('nl-br'),[[f(a),'OBO ที่ต้องใช้ · PA','back-off needed'],[f(b),'OBO ที่ต้องใช้ · DPD','with DPD'],[e(a),'η คลาส B · PA','average at that point'],[e(b),'η คลาส B · DPD','average at that point']])};
 draw();rd();
 steps([...todo,...[false,true].filter(d=>!memo.has(ndKey(d))).map(d=>['need',d])],q=>{if(q[0]==='need')memo.set(ndKey(q[1]),M.need(T,pa(),q[1],ev,S.al));else q[2].push({ibo:q[0],...M.run(T,{pa:pa(),ibo:q[0],dpd:q[1]})})},()=>{draw();rd()});
}
const ROWS=[['sc','qpsk'],['sc','apsk16'],['sc','apsk32'],['dfts','qpsk'],['dfts','64'],['ofdm','64'],['ofdm','256'],['ofdm','1024'],['ofdm','4096']];
function cmpUi(){
 const k=(w,m)=>`n${w}${m}|${S.dpd?'dpd':pkey()}|${S.al}`,val=v=>v===undefined?'—':v===null?`> ${M.MAXB}`:`${v.sat?'≤ ':''}${n(v.obo,1)}`;
 const draw=()=>{
  $('nl-tb').innerHTML=`<table><tr><th>สัญญาณ<br>Signal</th><th>PAPR<br>(dB)</th><th>เกณฑ์ EVM<br>Limit</th><th>OBO for<br>EVM (dB)</th><th>OBO for<br>ACLR (dB)</th><th>OBO ที่ต้องใช้<br>Needed for both (dB)</th><th>η<br>class B</th></tr>${ROWS.map(([w,m])=>{const c=MODS[m],v=memo.get(k(w,m)),t=memo.get('p'+w+m),x=v&&v.w;
   return `<tr><td><b>${c.t}</b><br><small>${WV[w]} · ${c.b} bits</small></td><td>${t?n(t,1):'…'}</td><td>${c.ev?pe(c.ev)+'%':'—'}</td><td>${v?val(v.e):'…'}</td><td>${v?val(v.a):'…'}</td><td class="nlw">${v?`<b>${val(x)}</b>`:'…'}${x?`<div class="nlbar" style="width:${Math.min(100,x.obo/22*100).toFixed(0)}%"></div>`:''}</td><td>${x?n(x.eta*100,0)+'%':v?'—':'…'}</td></tr>`}).join('')}</table>`;
 };
 $('nl-tn').innerHTML=`PA: ${S.k==='saleh'?'TWT (Saleh)':`Rapp p = ${n(S.p,1)}, AM/PM ${neg(S.ph)}°`}${S.dpd?' + DPD':''} · ACLR ${S.al?'≥ '+S.al+' dB':'ไม่กำหนด · no limit'} · <span>η is the average efficiency of an ideal class B stage at that back-off. PAPR is the level exceeded 0.1% of the time. Bits are per symbol. These rows do not depend on the waveform and modulation chosen beside them.</span>`;
 const cc=()=>{const W=[['ofdm','256','nl1','OFDM'],['dfts','64','nl4','DFT-s-OFDM · 64QAM'],['sc','qpsk','nl3','Single carrier · QPSK']].map(([w,m,c,t])=>({T:M.tx(w,m),c,t}));
  const cu=T=>rg(-5,0,.1).reverse().map(q=>[T.ccdf(10**Math.min(-1e-6,q)),q]).filter(p=>p[0]>=0&&p[1]>=-4),at=(T,q)=>T.ccdf(10**q);
  const nar=$('nl-cc').clientWidth<460;
  plot('nl-cc',{x:[0,13],y:[-4,0],xt:rg(0,12,2),yt:rg(-4,0,1),yf:v=>['100%','10%','1%','0.1%','0.01%'][-v],xl:'dB เหนือค่าเฉลี่ย · above average power',yl:'สัดส่วนเวลา · share of time',s:W.map(q=>({c:q.c,p:cu(q.T)}))});
  $('nl-cck').innerHTML=W.map(q=>key(q.c,`${q.t}: ${n(at(q.T,-3),1)} dB @ 0.1%`)).join('')};
 draw();cc();
 steps(ROWS.filter(([w,m])=>!memo.has(k(w,m))||!memo.has('p'+w+m)),([w,m])=>{const T=M.tx(w,m);memo.set('p'+w+m,T.papr);if(!memo.has(k(w,m)))memo.set(k(w,m),M.need(T,pa(),S.dpd,MODS[m].ev,S.al))},draw);
}
$('nl-cc').insertAdjacentHTML('afterend','<p class="nlk" id="nl-cck"></p>');

/* ---------- main ---------- */
function ui(){
 job++;if(memo.size>300)memo.clear();
 const T=M.tx(S.w,S.m),R=M.run(T,{pa:pa(),ibo:S.ibo,dpd:S.dpd,psd:true,con:true}),ev=MODS[S.m].ev;
 for(const b of $('nl-seg').children)b.setAttribute('aria-pressed',b.dataset.p===S.sub);
 for(const e of document.querySelectorAll('#nl [data-q]'))e.hidden=e.dataset.q!==S.sub;
 $('nl-rp').hidden=S.k!=='rapp';$('nl-ibov').textContent=neg(n(S.ibo,1))+' dB';$('nl-pv').textContent=n(S.p,1);$('nl-phv').textContent=neg(S.ph)+'°';
 const eOk=!ev||R.evm<=ev,aOk=!S.al||R.aclr>=S.al,vd=$('nl-vd'),none=!ev&&!S.al;vd.className='verdict '+(none?'nln':eOk&&aOk?'ok':'bad');
 const l=[];if(ev)l.push(`EVM ${pe(R.evm)}% ${eOk?'≤':'>'} ${pe(ev)}%`);if(S.al)l.push(`ACLR ${ac(R.aclr)} ${aOk?'≥':'<'} ${S.al} dB`);
 vd.innerHTML=none?`${MODS[S.m].t}: ไม่มีเกณฑ์กำหนดไว้ · No limit set. EVM ${n(R.evm,1)}%, ACLR ${ac(R.aclr)}`:`${eOk&&aOk?'ผ่าน · Pass':'ไม่ผ่าน · Fail'}: ${l.join(' · ')}${eOk&&aOk?'':'<br>เพิ่ม back-off หรือเปิด DPD · Add back-off'+(S.dpd?'':' or turn on DPD')}`;
 readouts($('nl-r'),[[n(R.evm,2)+'%','EVM',neg(n(db(R.evm/100),1))+' dB'],[ac(R.aclr),'ACLR','adjacent, ±20 MHz'],[n(R.obo,1)+' dB','OBO','average output below P<sub>sat</sub>'],[n(R.eta*100,0)+'%','η class B','average, ideal'],[n(T.papr,1)+' dB','PAPR','exceeded 0.1% of the time'],[R.ser?(R.ser*100).toPrecision(2)+'%':'0%','จุดที่ตัดสินผิด','symbol errors, no noise']]);
 if(S.sub==='sig'){const U=S.dpd?M.run(T,{pa:pa(),ibo:S.ibo,dpd:false,psd:true}):R;constel(T,R);curves(T,R);spectrum(T,R,U)}
 else if(S.sub==='bo')sweepUi();else cmpUi();
 save('mw16',S);
}
let q=0;const soon=()=>{if(!q)q=requestAnimationFrame(()=>{q=0;ui()})};
function fill(){for(const [i,k] of [['w','w'],['m','m'],['k','k'],['al','al'],['ibo','ibo'],['p','p'],['ph','ph']])$('nl-'+i).value=S[k];$('nl-d').checked=S.dpd;$('nl-zm').checked=S.zm}
$('nl-seg').addEventListener('click',e=>{const b=e.target.closest('button');if(b){S.sub=b.dataset.p;ui()}});
for(const b of document.querySelectorAll('#nl [data-e]'))b.addEventListener('click',()=>{Object.assign(S,EX[b.dataset.e],{dpd:false});fill();ui()});
for(const k of ['w','m','k'])$('nl-'+k).addEventListener('change',e=>{S[k]=e.target.value;ui()});
$('nl-al').addEventListener('change',e=>{S.al=+e.target.value;ui()});
for(const k of ['ibo','p','ph'])$('nl-'+k).addEventListener('input',e=>{S[k]=+e.target.value;soon()});
$('nl-d').addEventListener('change',e=>{S.dpd=e.target.checked;ui()});
$('nl-zm').addEventListener('change',e=>{S.zm=e.target.checked;ui()});
fill();
let w=0;new ResizeObserver(()=>{const c=$('nl').clientWidth;if(c&&c!==w){const first=!w;w=c;if(!first)ui()}}).observe($('nl'));
return ui;
}
