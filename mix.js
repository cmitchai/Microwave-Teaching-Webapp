/* Mixer design tab of the Microwave Engineering Learning Platform: frequency plan, harmonic balance, rat-race diode mixer.
   MIXtab(H) fills <section id="mix"> and returns its redraw function. H holds helpers from index.html.
   The maths is in MIXmath (no DOM), so it can be tested on its own. It uses the microstrip formulas of COUPmath (coup.js).
   State is kept in localStorage under "mw17".
   Harmonic balance: the unknowns are the junction-voltage phasors V[k] (peak values) at the mixing products
     f = m·fLO + n1·fRF1 + n2·fRF2.  Each tone has its own phase axis, so one FFT per axis moves between time and frequency.
   Balance equation at every product and diode:  F = V + Z·(I + jωQ) − Voc = 0, solved by Newton with the exact Jacobian. */
const MIXmath=(()=>{
 const CM=typeof COUPmath!=='undefined'?COUPmath:require('./coup.js');
 const PI=Math.PI,VT=.025852,c0=299.792458;                               /* VT at 300 K; c0 in mm·GHz */
 /* chip SPICE values from the makers' data sheets. cj in pF */
 const DIODE={
  sms7621:{t:'SMS7621 (Skyworks)',is:4e-8,rs:12,n:1.05,cj:.1,vj:.51,m:.35,bv:3,ibv:1e-5},
  hsms286:{t:'HSMS-286x (Avago)',is:5e-8,rs:6,n:1.08,cj:.18,vj:.65,m:.5,bv:7,ibv:1e-5},
  hsms282:{t:'HSMS-282x (Avago)',is:2.2e-8,rs:6,n:1.08,cj:.7,vj:.65,m:.5,bv:15,ibv:1e-4},
  sms7630:{t:'SMS7630 (Skyworks)',is:5e-6,rs:20,n:1.05,cj:.14,vj:.34,m:.4,bv:2,ibv:1e-4}};
 /* junction current, conductance, charge, capacitance. Straight-line extension above 1 A keeps early iterations finite */
 function junction(D,v){
  const nv=D.n*VT,vm=nv*Math.log(1/D.is);let i,g;
  if(v>vm){g=1/nv;i=1+(v-vm)*g}else{const e=D.is*Math.exp(v/nv);i=e-D.is;g=e/nv}
  const u=-(v+D.bv)/VT;if(u>-40){const w=Math.min(u,Math.log(1/D.ibv)),e=D.ibv*Math.exp(w),s=u>w?1+(u-w):1;i-=e*s;g+=e/VT}
  const cj=D.cj*1e-12,h=.5*D.vj;let q,c;
  if(v<h){const x=1-v/D.vj;c=cj*x**-D.m;q=cj*D.vj/(1-D.m)*(1-x**(1-D.m))}
  else{const f=.5**-D.m,q0=cj*D.vj/(1-D.m)*(1-.5**(1-D.m)),k=D.m/(2*.5*D.vj),y=v-h;c=cj*f*(1+2*k*y);q=q0+cj*f*(y+k*y*y)}
  return [i,g,q,c];
 }
 /* ---- FFT along one axis of a flat complex array ---- */
 const TW={};
 function fftAxis(re,im,n,st,inv){
  const T=TW[n]||(TW[n]=(()=>{const c=[],s=[],r=[],b=Math.log2(n);for(let i=0;i<n;i++){c.push(Math.cos(2*PI*i/n));s.push(Math.sin(2*PI*i/n));let x=0;for(let k=0;k<b;k++)if(i>>k&1)x|=1<<(b-1-k);r.push(x)}return{c,s,r}})());
  const g=inv?1:-1,A=new Float64Array(n),B=new Float64Array(n),tot=re.length;
  for(let o=0;o<tot;o+=st*n)for(let z=0;z<st;z++){
   const p=o+z;for(let i=0;i<n;i++){const j=p+T.r[i]*st;A[i]=re[j];B[i]=im[j]}
   for(let L=2,h=1,q=n/2;L<=n;L*=2,h*=2,q/=2)for(let k=0;k<h;k++){const wr=T.c[k*q],wi=g*T.s[k*q];
    for(let i=k;i<n;i+=L){const j=i+h,a=A[j]*wr-B[j]*wi,b=A[j]*wi+B[j]*wr;A[j]=A[i]-a;B[j]=B[i]-b;A[i]+=a;B[i]+=b}}
   for(let i=0;i<n;i++){re[p+i*st]=A[i];im[p+i*st]=B[i]}
  }
 }
 /* list of products. K: LO harmonics; R: highest total RF order; tones: 0, 1 or 2 RF tones */
 function basis(K,R,tones){
  const r1=tones>0?R:0,r2=tones>1?R:0,P=[[0,0,0]];
  for(let a=-r1;a<=r1;a++)for(let b=-r2;b<=r2;b++){if(Math.abs(a)+Math.abs(b)>R)continue;
   for(let m=-K;m<=K;m++)if(a>0||a===0&&(b>0||b===0&&m>0))P.push([m,a,b])}
  const p2=x=>{let n=1;while(n<x)n*=2;return n},N=[p2(4*K+2),r1?p2(4*R+2):1,r2?p2(4*R+2):1];
  const at=new Map(P.map((p,i)=>[p.join(),i]));
  return {P,N,K,R,tones,at,idx:(m,a=0,b=0)=>at.get([m,a,b].join())??at.get([-m,-a,-b].map(x=>x||0).join())};
 }
 const slot=(B,m,a,b)=>((m+4*B.N[0])%B.N[0])+B.N[0]*(((a+4*B.N[1])%B.N[1])+B.N[1]*((b+4*B.N[2])%B.N[2]));
 function toTime(B,x,off){                                                 /* x: [V0, Re1, Im1, Re2, …] */
  const tot=B.N[0]*B.N[1]*B.N[2],re=new Float64Array(tot),im=new Float64Array(tot);re[0]=x[off];
  for(let k=1;k<B.P.length;k++){const j=slot(B,...B.P[k]);re[j]+=x[off+2*k-1];im[j]+=x[off+2*k]}
  fftAxis(re,im,B.N[0],1,true);if(B.N[1]>1)fftAxis(re,im,B.N[1],B.N[0],true);if(B.N[2]>1)fftAxis(re,im,B.N[2],B.N[0]*B.N[1],true);
  return re;                                                               /* real part of the one-sided sum */
 }
 function toFreq(B,w){                                                     /* two-sided coefficients */
  const re=Float64Array.from(w),im=new Float64Array(w.length),f=1/w.length;
  fftAxis(re,im,B.N[0],1);if(B.N[1]>1)fftAxis(re,im,B.N[1],B.N[0]);if(B.N[2]>1)fftAxis(re,im,B.N[2],B.N[0]*B.N[1]);
  for(let i=0;i<re.length;i++){re[i]*=f;im[i]*=f}return[re,im];
 }
 function lu(A,b,n){                                                       /* dense real solve, in place */
  for(let i=0;i<n;i++){
   let p=i,m=Math.abs(A[i][i]);for(let k=i+1;k<n;k++){const v=Math.abs(A[k][i]);if(v>m){m=v;p=k}}
   if(p!==i){[A[i],A[p]]=[A[p],A[i]];const t=b[i];b[i]=b[p];b[p]=t}
   const ri=A[i],d=1/ri[i];
   for(let k=i+1;k<n;k++){const rk=A[k],f=rk[i]*d;if(f===0)continue;for(let j=i+1;j<n;j++)rk[j]-=f*ri[j];b[k]-=f*b[i]}
  }
  for(let i=n-1;i>=0;i--){let s=b[i];const r=A[i];for(let j=i+1;j<n;j++)s-=r[j]*b[j];b[i]=s/r[i]}
  return b;
 }
 /* problem = {B, f:[tones GHz], D:[diodes], Z:[k][a][b]=[re,im], Vo:[k][a]=[re,im]}  (Z includes Rs) */
 function residual(p,x){
  const {B,D}=p,n=2*B.P.length-1,M=D.length,F=new Float64Array(n*M),I=[],spec=[],wave=[];
  for(let a=0;a<M;a++){
   const v=toTime(B,x,a*n),T=v.length,i=new Float64Array(T),g=new Float64Array(T),q=new Float64Array(T),c=new Float64Array(T);
   for(let t=0;t<T;t++){const j=junction(D[a],v[t]);i[t]=j[0];g[t]=j[1];q[t]=j[2];c[t]=j[3]}
   const [ir,ii]=toFreq(B,i),[qr,qi]=toFreq(B,q),J=new Float64Array(n);J[0]=ir[0];
   for(let k=1;k<B.P.length;k++){const j=slot(B,...B.P[k]),w=p.w[k];J[2*k-1]=2*(ir[j]-w*qi[j]);J[2*k]=2*(ii[j]+w*qr[j])}
   I.push(J);spec.push([g,c]);wave.push({v,i});
  }
  for(let a=0;a<M;a++){
   F[a*n]=x[a*n]-p.Vo[0][a][0];for(let b=0;b<M;b++)F[a*n]+=p.Z[0][a][b][0]*I[b][0];
   for(let k=1;k<B.P.length;k++){let r=x[a*n+2*k-1]-p.Vo[k][a][0],s=x[a*n+2*k]-p.Vo[k][a][1];
    for(let b=0;b<M;b++){const [zr,zi]=p.Z[k][a][b],u=I[b][2*k-1],w=I[b][2*k];r+=zr*u-zi*w;s+=zr*w+zi*u}
    F[a*n+2*k-1]=r;F[a*n+2*k]=s}
  }
  return {F,I,spec,wave};
 }
 const norm=F=>{let m=0;for(const v of F)m=Math.max(m,Math.abs(v));return m};
 function jacobian(p,R){
  const {B,D}=p,P=B.P,n=2*P.length-1,M=D.length,A=Array.from({length:n*M},()=>new Float64Array(n*M));
  for(let i=0;i<n*M;i++)A[i][i]=1;
  for(let b=0;b<M;b++){
   const [gr,gi]=toFreq(B,R.spec[b][0]),[cr,ci]=toFreq(B,R.spec[b][1]),jr=new Float64Array(n),js=new Float64Array(n);
   for(let k=0;k<P.length;k++){
    const w=p.w[k],[m,u,v]=P[k];jr.fill(0);js.fill(0);
    for(let l=0;l<P.length;l++){
     const [m2,u2,v2]=P[l],s=slot(B,m-m2,u-u2,v-v2),ar=gr[s]-w*ci[s],ai=gi[s]+w*cr[s];
     if(!l){const f=k?2:1;jr[0]=f*ar;js[0]=k?f*ai:0;continue}
     const t=slot(B,m+m2,u+u2,v+v2),br=gr[t]-w*ci[t],bi=gi[t]+w*cr[t],h=k?1:.5;
     jr[2*l-1]=h*(ar+br);jr[2*l]=h*(bi-ai);if(k){js[2*l-1]=ai+bi;js[2*l]=ar-br}
    }
    for(let a=0;a<M;a++){const [zr,zi]=p.Z[k][a][b];
     if(!k){const r=A[a*n];for(let j=0;j<n;j++)r[b*n+j]+=zr*jr[j]}
     else{const r=A[a*n+2*k-1],s=A[a*n+2*k];for(let j=0;j<n;j++){r[b*n+j]+=zr*jr[j]-zi*js[j];s[b*n+j]+=zr*js[j]+zi*jr[j]}}}
   }
  }
  return A;
 }
 /* one Newton step with step halving; returns the new state */
 function step(p,s){
  const d=lu(jacobian(p,s.R),s.R.F.slice(),s.R.F.length),e0=norm(s.R.F);let k=1,x,R,e,best=null;
  for(let i=0;i<12;i++,k/=2){x=s.x.map((v,j)=>v-k*d[j]);R=residual(p,x);e=norm(R.F);if(isFinite(e)&&(!best||e<best.err))best={x,R,err:e,it:s.it+1,damp:k};if(e<e0*(1-.1*k))break}
  return best;
 }
 const start=(p,x)=>{x=x||new Float64Array((2*p.B.P.length-1)*p.D.length);const R=residual(p,x);return{x,R,err:norm(R.F),it:0,damp:1}};
 const TOL=1e-9;
 function solve(p,x0,hist){
  let s=start(p,x0);if(hist)hist.push(s);
  for(let i=0;i<80&&s.err>TOL;i++){const t=step(p,s);if(!t||t.err>=s.err*(1-1e-6)&&s.err<1e-7)break;s=t;if(hist)hist.push(s)}
  if(s.err>=1e-6&&!hist&&!p.sub){                                          /* rare: raise the sources in steps instead */
   let x;for(const g of [.05,.1,.2,.35,.5,.65,.8,.9,1]){s=solve({...p,sub:1,Vo:p.Vo.map(a=>a.map(z=>[z[0]*g,z[1]*g]))},x);x=s.x}
  }
  s.ok=s.err<1e-6;return s;
 }
 const amp=(dBm,Z)=>Math.sqrt(8*Z*1e-3*10**(dBm/10));                      /* open-circuit peak voltage of a source with that available power */
 const dbm=(v2,Z)=>10*Math.log10(Math.max(v2/(2*Z)/1e-3,1e-30));           /* |V|² peak across Z */

 /* ---- step 2 circuit: one diode between a 50 Ω RF/LO source and the IF load, with ideal filters ----
    DC: short. RF, LO and all high products: Z0. IF and other low products: Z0 (the load). */
 function single(o){                                                       /* o: {fl, fr, plo, prf, D, K, tones, Z0} */
  const B=basis(o.K,o.tones?(o.R||1):0,o.tones?1:0),f=B.P.map(([m,a])=>m*o.fl+a*(o.fr||0)),w=f.map(x=>2*PI*x*1e9),rs=o.D.rs;
  const kl=B.idx(1),kr=o.tones?B.idx(0,1):-1,p={B,D:[o.D],w,f,Z:f.map((x,k)=>[[[k?o.Z0+rs:rs,0]]]),Vo:f.map(()=>[[0,0]])};
  p.Vo[kl][0][0]=amp(o.plo,o.Z0);if(kr>0)p.Vo[kr][0][0]=amp(o.prf,o.Z0);
  return p;
 }

 /* ---- step 3 circuit: rat-race, λ/4 shorted stub, matching sections, two diodes, IF low-pass ----
    nodes: 0 = Σ port, 1 and 2 = ring outputs, 3 = Δ port, 4 and 5 = diode pads, 6 = IF node, 7 = IF output */
 const ESL=.6e-9,ESR=.2,CPL=.15e-12;                                       /* assumed chip parasitics of the low-pass parts */
 function circuit(o){                                                      /* o: {fr, fl, er, h, tan, loss, Z0, d, l, fc} d, l in degrees at f0 */
  const f0=(o.fr+o.fl)/2,sd={f0,z0:o.Z0,er:o.er,h:o.h,tan:o.tan,loss:o.loss,dw:0,de:0},L=(z,q)=>CM.line(z,q,sd),q=o.Z0*Math.SQRT2;
  const c={f0,sd,Z0:o.Z0,ring:L(q,1),ring3:L(q,3),feed:L(o.Z0,1),sh:L(o.Z0,1),ifs:o.nostub?null:L(o.Z0,1),d:o.d>.01?L(o.Z0,o.d/90):null,l:o.l>.01?L(o.Z0,o.l/90):null};
  const wc=2*PI*o.fc*1e9;c.C=1/(wc*o.Z0);c.L=2*o.Z0/wc;                    /* 3rd-order Butterworth: g = 1, 2, 1 */
  return c;
 }
 function gline(s,f,d){                                                    /* attenuation (Np) and phase (rad) of a section, as in COUPmath */
  const k0=2*PI*f/c0,b=k0*Math.sqrt(s.e2)*s.L;let a=1e-7;
  if(d.loss){const ad=s.er2>1?k0*s.er2*(s.e2-1)*d.tan/(2*Math.sqrt(s.e2)*(s.er2-1)):0;a+=(ad+Math.sqrt(PI*f*1e9*4e-7*PI/5.8e7)/(s.Zr*s.W2))*s.L}
  return[a,b];
 }
 /* complex 8 × 8 solve: columns = injected currents. Returns node voltages X[node][col] */
 function nodal(c,f){
  const s=f<0,x=Math.abs(f),n=8,C=5,M=Array.from({length:n},()=>new Float64Array(2*(n+C))),ad=(i,j,a,b)=>{M[i][2*j]+=a;M[i][2*j+1]+=b};
  const yl=e=>{const [a,b]=gline(e,x,c.sd),sr=Math.sinh(a)*Math.cos(b),si=Math.cosh(a)*Math.sin(b),cr=Math.cosh(a)*Math.cos(b),ci=Math.sinh(a)*Math.sin(b),q=(sr*sr+si*si)*e.Zr;return{t:[(cr*sr+ci*si)/q,(ci*sr-cr*si)/q],m:[-sr/q,si/q],c:[cr,ci],q}};
  const ln=(i,j,e)=>{const y=yl(e);ad(i,i,...y.t);ad(j,j,...y.t);ad(i,j,...y.m);ad(j,i,...y.m)};
  const open=(i,e)=>{const [a,b]=gline(e,x,c.sd),t=Math.tanh(a),u=Math.tan(b),d=1+t*t*u*u;ad(i,i,t*(1+u*u)/d/e.Zr,u*(1-t*t)/d/e.Zr)};   /* tanh(a+jb)/Z */
  ln(0,1,c.ring);ln(2,3,c.ring);ln(0,2,c.ring);ln(1,3,c.ring3);
  ad(0,0,...yl(c.sh).t);                                                   /* shorted λ/4 stub: DC and IF return */
  for(const [i,j] of [[1,4],[2,5]]){if(c.d)ln(i,j,c.d);else{ad(i,i,1e4,0);ad(j,j,1e4,0);ad(i,j,-1e4,0);ad(j,i,-1e4,0)}if(c.l)open(i,c.l)}
  if(c.ifs)open(6,c.ifs);const w=2*PI*x*1e9,y0=1/c.Z0;
  if(w){const X=w*ESL-1/(w*c.C),d=ESR*ESR+X*X;ad(6,6,ESR/d,-X/d);ad(7,7,ESR/d,-X/d)}          /* C with series L and R */
  {const R=.3,d=R*R+(w*c.L)**2,g=R/d,b=w*CPL-w*c.L/d;ad(6,6,g,b);ad(7,7,g,b);ad(6,7,-g,-b);ad(7,6,-g,-b)} /* L with parallel C */
  ad(0,0,y0,0);ad(3,3,y0,0);ad(7,7,y0,0);
  /* columns: diode 1 (4 → 6), diode 2 (6 → 5), source at Σ, Δ, IF */
  ad(4,n,-1,0);ad(6,n,1,0);ad(6,n+1,-1,0);ad(5,n+1,1,0);ad(0,n+2,y0,0);ad(3,n+3,y0,0);ad(7,n+4,y0,0);
  for(let i=0;i<n;i++){let p=i;for(let k=i+1;k<n;k++)if(Math.hypot(M[k][2*i],M[k][2*i+1])>Math.hypot(M[p][2*i],M[p][2*i+1]))p=k;[M[i],M[p]]=[M[p],M[i]];
   const a=M[i][2*i],b=M[i][2*i+1],m=a*a+b*b;for(let j=i;j<n+C;j++){const u=M[i][2*j],v=M[i][2*j+1];M[i][2*j]=(u*a+v*b)/m;M[i][2*j+1]=(v*a-u*b)/m}
   for(let k=0;k<n;k++)if(k!==i){const u=M[k][2*i],v=M[k][2*i+1];if(u||v)for(let j=i;j<n+C;j++){const e=M[i][2*j],g=M[i][2*j+1];M[k][2*j]-=u*e-v*g;M[k][2*j+1]-=u*g+v*e}}}
  return M.map(r=>Array.from({length:C},(_,j)=>[r[2*(n+j)],s?-r[2*(n+j)+1]:r[2*(n+j)+1]]));
 }
 const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],mul=(a,b)=>[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]];
 /* o: {c: circuit, fl, fr, fr2, plo, prf, D, mis: forward-voltage difference in mV, lo: 3 = Δ or 0 = Σ, K, R, tones} */
 function balanced(o){
  const B=basis(o.K,o.tones?(o.R||1):0,o.tones||0),f=B.P.map(([m,a,b])=>m*o.fl+a*o.fr+b*(o.fr2||0)),w=f.map(x=>2*PI*x*1e9);
  const D=[o.D,{...o.D,is:o.D.is*Math.exp((o.mis||0)/1000/(o.D.n*VT))}],net=f.map(x=>nodal(o.c,x)),rs=o.D.rs;
  const u=(X,c)=>[sub(X[4][c],X[6][c]),sub(X[6][c],X[5][c])];              /* forward voltage of each diode */
  const Z=net.map(X=>{const a=u(X,0),b=u(X,1);return[[[rs-a[0][0],-a[0][1]],[-b[0][0],-b[0][1]]],[[-a[1][0],-a[1][1]],[rs-b[1][0],-b[1][1]]]]});
  const p={B,D,w,f,Z,Vo:f.map(()=>[[0,0],[0,0]]),net,src:[],o};
  const drive=(k,port,dB)=>{const E=amp(dB,o.c.Z0),v=u(net[k],port===3?3:2);for(let a=0;a<2;a++){p.Vo[k][a][0]+=v[a][0]*E;p.Vo[k][a][1]+=v[a][1]*E}p.src.push({k,port,E})};
  drive(B.idx(1),o.lo,o.plo);const rf=o.lo===3?0:3;p.rf=rf;
  if(o.tones)drive(B.idx(0,1),rf,o.prf);if(o.tones>1)drive(B.idx(0,0,1),rf,o.prf);
  return p;
 }
 /* phasor of node q at product k (peak volts) */
 function node(p,s,q,k){
  const X=p.net[k][q],r=[0,0];for(let a=0;a<2;a++){const J=s.R.I[a],i=k?[J[2*k-1],J[2*k]]:[J[0],0],z=mul(X[a],i);r[0]+=z[0];r[1]+=z[1]}
  for(const g of p.src)if(g.k===k){const z=X[g.port===3?3:2];r[0]+=z[0]*g.E;r[1]+=z[1]*g.E}
  return r;
 }
 const pw=(p,s,q,k)=>{const v=node(p,s,q,k);return dbm(v[0]**2+v[1]**2,p.o.c.Z0)};
 const refl=(p,s,g)=>{const v=node(p,s,g.port,g.k);return Math.hypot(2*v[0]/g.E-1,2*v[1]/g.E)};
 /* how far the wanted LO current of one diode is cancelled at the IF node by the other one, dB */
 function cancel(p,s,k){const [a,b]=s.R.I,d=Math.hypot(a[2*k-1]-b[2*k-1],a[2*k]-b[2*k]);return 20*Math.log10(Math.max(d/Math.hypot(a[2*k-1],a[2*k]),1e-9))}
 /* impedance at the diode pad (V/I at the RF product) seen from the ring side; average of both diodes */
 function zpad(p,s,k){
  let r=0,i=0;for(let a=0;a<2;a++){const n=2*p.B.P.length-1,J=s.R.I[a],I=[J[2*k-1],J[2*k]],v=[s.x[a*n+2*k-1]+p.D[a].rs*I[0],s.x[a*n+2*k]+p.D[a].rs*I[1]],m=I[0]**2+I[1]**2;r+=(v[0]*I[0]+v[1]*I[1])/m/2;i+=(v[1]*I[0]-v[0]*I[1])/m/2}
  return[r,i];
 }
 /* single open stub: line d from the diode to the ring, stub l at the ring side. Both solutions, degrees at the design frequency */
 function stub(Z,Z0){
  const [R,X]=Z;if(!(R>0))return[];
  const ts=Math.abs(R-Z0)<1e-9*Z0?[-X/(2*Z0)]:[1,-1].map(s=>(X+s*Math.sqrt(R*((Z0-R)**2+X*X)/Z0))/(R-Z0));
  return ts.map(t=>{let d=Math.atan(t);if(d<0)d+=PI;const B=(R*R*t-(Z0-X*t)*(X+Z0*t))/(Z0*(R*R+(X+Z0*t)**2));let l=-Math.atan(B*Z0);if(l<0)l+=PI;return{d:d*180/PI,l:l*180/PI}}).sort((a,b)=>a.d+a.l-b.d-b.l);
 }
 /* find the stub match with the lowest conversion loss while the LO return loss stays above 10 dB: both textbook solutions, then a pattern search */
 function tune(g,o){
  const cost=(d,l)=>{const c=circuit({...g,d,l}),p=balanced({...o,c,fl:g.fl,fr:g.fr,K:8,R:1,tones:1,prf:-30}),s=solve(p);if(!s.ok)return{v:99,d,l};
   const rl=-20*Math.log10(refl(p,s,p.src[0])+1e-9);return{v:-30-pw(p,s,7,p.B.idx(-1,1))+Math.max(0,10-rl)*.3,d,l,z:zpad(p,s,p.B.idx(0,1))}};
  const a=cost(0,0);let best=a;
  for(const q of stub(a.z||[100,0],g.Z0)){let b=cost(q.d,q.l);
   for(let h=16;h>=1;h/=2)for(let n=0,ok=true;ok&&n<8;n++){ok=false;for(const [x,y] of [[h,0],[-h,0],[0,h],[0,-h]]){const d=b.d+x,l=b.l+y;if(d<0||l<0||d>170||l>170)continue;const c=cost(d,l);if(c.v<b.v-.002){b=c;ok=true}}}
   if(b.v<best.v)best=b}
  return{d:Math.round(best.d),l:Math.round(best.l)};
 }
 /* complex IF output (peak volts) for one RF level, starting from an earlier state when the size matches */
 function point(o,prf,x0,R){const p=balanced({...o,prf,R,tones:1}),s=solve(p,x0&&x0.length===(2*p.B.P.length-1)*2?x0:null);return{prf,y:node(p,s,7,p.B.idx(-1,1)),x:s.x,ok:s.ok}}
 /* Two equal tones close together are one carrier with the envelope 2a·cos θ. The IF follows that envelope through the single-tone curve
    y(A), so the tones and their IM3 are the θ and 3θ terms of y(2a·cos θ). Exact when the spacing is small against every filter bandwidth.
    pts: rising list from point(). Returns IIP3 per tone from the lowest levels, and the curves against the power of each tone */
 function twoTone(pts,Z0){
  const A=pts.map(q=>amp(q.prf,Z0)/2),G=pts.map((q,i)=>[q.y[0]/A[i],q.y[1]/A[i]]),n=pts.length;           /* complex gain */
  const u=A.map(a=>a*a),d=sub(G[1],G[0]).map(v=>v/(u[1]-u[0])),g0=[G[0][0]-d[0]*u[0],G[0][1]-d[1]*u[0]];    /* y = g0·A + d·A³ */
  const iip3=dbm(Math.hypot(...g0)/Math.hypot(...d),Z0),gain=a=>{const x=a*a;if(x<=u[0])return[g0[0]+d[0]*x,g0[1]+d[1]*x];let i=1;while(i<n-1&&u[i]<x)i++;const t=(x-u[i-1])/(u[i]-u[i-1]);return[G[i-1][0]+t*(G[i][0]-G[i-1][0]),G[i-1][1]+t*(G[i][1]-G[i-1][1])]};
  const at=dBm=>{const a=amp(dBm,Z0)/2,T=64,F=[0,0],I=[0,0];for(let k=0;k<T;k++){const th=2*PI*(k+.5)/T,e=2*a*Math.cos(th),g=gain(Math.abs(e));for(let c=0;c<2;c++){F[c]+=g[c]*e*Math.cos(th)*2/T;I[c]+=g[c]*e*Math.cos(3*th)*2/T}}return{f:dbm((F[0]**2+F[1]**2)/4,Z0),i:dbm((I[0]**2+I[1]**2)/4,Z0)}};
  return{iip3,cl:-20*Math.log10(Math.hypot(...g0)),at,max:pts[n-1].prf-6.02};
 }
 return{CM,DIODE,junction,basis,toTime,toFreq,residual,jacobian,step,start,solve,norm,single,circuit,nodal,balanced,node,pw,refl,cancel,zpad,stub,tune,point,twoTone,amp,dbm,TOL,VT,slot};
})();
if(typeof module!=='undefined')module.exports=MIXmath;

function MIXtab(H){
const {$,n,readouts,load,save}=H,M=MIXmath;
const neg=s=>String(s).replace('-','−'),db1=(v,d=1)=>neg(n(v,d))+' dB',rg=(a,b,s)=>{const o=[];for(let v=a;v<=b+1e-9;v+=s)o.push(+v.toFixed(6));return o};
const fq=f=>Math.abs(f)<.9995?`${+(f*1e3).toFixed(1)} MHz`:`${+f.toFixed(4)} GHz`;
const SUB={ro:{t:'RO4003C · 0.813 mm',er:3.55,h:.813,tan:.0027},fr4:{t:'FR-4 · 1.6 mm',er:4.4,h:1.6,tan:.02},du:{t:'RT/duroid 5880 · 0.787 mm',er:2.2,h:.787,tan:.0009}};
const K=8;                                                                 /* LO harmonics in steps 3 and 4 */
$('mix').innerHTML=`<style>
.mxp{width:100%;display:block;height:clamp(240px,25vw,290px)}.mxp.s{height:200px}.mxp.f{height:210px}
.mx1,.mx2,.mx3,.mx4{fill:none;stroke-width:2.4;stroke-linejoin:round}.mx1{stroke:var(--cob)}.mx2{stroke:var(--red)}.mx3{stroke:var(--ink);stroke-width:1.6;stroke-dasharray:6 5}.mx4{stroke:var(--ok)}
.mxb1{fill:var(--cob)}.mxb2{fill:var(--red)}.mxb3{fill:var(--mut)}.mxb4{fill:var(--ok)}
.mxt{font:600 13px Inter,"IBM Plex Sans Thai",system-ui,sans-serif;fill:var(--ink);paint-order:stroke;stroke:var(--bg);stroke-width:4px;stroke-linejoin:round}.mxt.p{stroke:var(--pale)}.mxt.m{fill:var(--mut);font-weight:400}
.mxl{stroke:var(--mut);stroke-width:1.5;stroke-dasharray:3 4}
.mxh{font-size:18px;margin:0 0 6px}.mxh.t{margin-top:20px}
.mxk{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:14px;color:var(--mut);margin:4px 0 12px}.mxk svg{width:26px;height:10px;margin-right:6px;vertical-align:middle}
.mxsl{display:grid;grid-template-columns:minmax(0,1fr) 5.2em;gap:10px;align-items:center;margin:4px 0 10px}.mxsl output{font:600 18px "Space Grotesk",system-ui,sans-serif;text-align:right;font-variant-numeric:tabular-nums}
.mxsw{display:flex;gap:10px;align-items:center;min-height:44px;margin:0 0 8px;cursor:pointer}.mxsw input{width:22px;height:22px;flex:none;margin:0;accent-color:var(--cob)}
.mx2c{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px}@media(max-width:560px){.mx2c{grid-template-columns:minmax(0,1fr)}}
.mxsch{width:100%;min-width:520px;display:block;background:var(--pale);border-radius:12px}
#mix .read{display:flex;flex-wrap:wrap}#mix .read div{flex:1 1 140px}
#mix .seg{margin-bottom:22px}#mix .seg .btn{flex:1 1 150px}#mix input[aria-invalid=true]{border-color:var(--red)}
#mix .bptb td{white-space:normal}#mix .bptb tr.on td{background:var(--redbg)}
.mxn{background:var(--pale)}
</style>
<div class="wrap">
 <h2 style="font-size:clamp(24px,3vw,32px);margin-bottom:14px">Mixer Design <small>ออกแบบมิกเซอร์ไดโอดแบบ single-balanced ด้วย rat-race และ harmonic balance</small></h2>
 <div class="row seg" id="mx-seg">
  <button class="btn" data-p="plan">1 · Frequency Plan<span>RF, LO, IF, image และ spur</span></button>
  <button class="btn" data-p="hb">2 · Harmonic Balance<span>ไดโอดตัวเดียว · Single diode</span></button>
  <button class="btn" data-p="bal">3 · Balanced Mixer<span>Rat-race + ไดโอด 2 ตัว</span></button>
  <button class="btn" data-p="perf">4 · Performance<span>Conversion loss, P1dB, IP3</span></button>
 </div>
 <div class="tool">
 <div>
  <div data-q="plan">
   <h3 class="mxh">ตำแหน่งของสัญญาณบนแกนความถี่ <small>Where the signals sit</small></h3>
   <svg class="mxp f" id="mx-fp" role="img" aria-label="Frequency axis with IF, LO, RF band and image band"></svg>
   <p class="mxk" id="mx-fk"></p>
   <h3 class="mxh t">ความถี่ขาเข้าอื่นที่ตกลงบน IF เดียวกัน <small>Other inputs that also land on the IF (spurious responses)</small></h3>
   <div class="bptb" id="mx-sp" style="margin-bottom:8px"></div>
   <p class="note" style="margin:0 0 14px">แถวสีแดง = อยู่ในย่าน RF ที่ตั้งไว้ ตัวกรองขาเข้าจึงช่วยไม่ได้ · <span>Red row: inside your RF band, so the input filter cannot remove it. Only products up to 4 × 4 are listed, nearest to the RF first.</span></p>
  </div>
  <div data-q="hb">
   <h3 class="mxh">แรงดันและกระแสของรอยต่อไดโอด <small>Junction voltage and current, LO only</small></h3>
   <div class="mx2c"><svg class="mxp" id="mx-wv" role="img" aria-label="Diode junction voltage against time at this iteration"></svg><svg class="mxp" id="mx-wi" role="img" aria-label="Diode current against time at this iteration"></svg></div>
   <p class="mxk" id="mx-wk"></p>
   <div class="row" style="align-items:center"><button class="btn" id="mx-i0">เริ่มใหม่ · Start at 0 V</button><button class="btn pri" id="mx-i1">รอบถัดไป · Next iteration</button><button class="btn" id="mx-i2">แก้จนลู่เข้า · Solve</button><span id="mx-is" role="status" style="font-weight:600"></span></div>
   <div class="mx2c">
    <div><h3 class="mxh">Harmonics ของกระแส <small>Current at k·f<sub>LO</sub> (mA)</small></h3><svg class="mxp s" id="mx-wh" role="img" aria-label="Diode current harmonics"></svg></div>
    <div><h3 class="mxh">ความคลาดเคลื่อน <small>Balance error per iteration</small></h3><svg class="mxp s" id="mx-we" role="img" aria-label="Harmonic balance error against iteration"></svg></div>
   </div>
   <h3 class="mxh t">เมื่อใส่ RF เข้าไปด้วย <small>Add the RF: the mixing products m·f<sub>LO</sub> ± n·f<sub>RF</sub></small></h3>
   <svg class="mxp" id="mx-ws" role="img" aria-label="Spectrum of the diode current with LO and RF applied"></svg>
   <p class="hint" style="text-align:left">กำลังที่กระแสแต่ละความถี่จะให้กับ 50 Ω <span class="en">Power each current component would deliver to 50 Ω</span></p>
  </div>
  <div data-q="bal">
   <h3 class="mxh">วงจร <small>Circuit</small></h3>
   <div style="overflow-x:auto"><svg class="mxsch" id="mx-sc" role="img" aria-label="Rat-race single-balanced mixer circuit with two diodes, matching stubs and low-pass filter"></svg></div>
   <h3 class="mxh t">ความสมดุลตัดอะไรทิ้งบ้าง <small>What the balance cancels at the IF node</small></h3>
   <svg class="mxp" id="mx-bb" role="img" aria-label="Level of each mixing product from one diode and after the two diodes combine"></svg>
   <p class="mxk" id="mx-bk"></p>
   <h3 class="mxh t">ขนาดสำหรับทำแผ่นวงจร <small>Dimensions</small></h3>
   <div class="bptb" id="mx-dt" style="margin-bottom:8px"></div>
   <p class="note" style="margin:0">Rat-race: ดูลายวงจรตามขนาดจริงได้ใน<a href="#coup" style="color:var(--cob)">แท็บ 3</a> · <span>See the ring drawn to scale in tab 3; use f<sub>0</sub> = <b id="mx-f0"></b>.</span></p>
  </div>
  <div data-q="perf">
   <h3 class="mxh">Conversion loss กับกำลัง LO <small>Small RF signal</small></h3>
   <svg class="mxp" id="mx-p1" role="img" aria-label="Conversion loss against LO power"></svg>
   <p class="mxk" id="mx-pk"></p>
   <h3 class="mxh t">IF, P1dB และ IP3 <small>Output against RF power, two equal tones for IM3</small></h3>
   <svg class="mxp" id="mx-p2" style="height:clamp(290px,32vw,370px)" role="img" aria-label="IF output and third-order intermodulation against RF input power"></svg>
   <p class="mxk" id="mx-pk2"></p>
  </div>
 </div>
 <div>
  <fieldset style="margin-bottom:8px">
   <legend>ความถี่ <small>Frequencies</small></legend>
   <label>RF (GHz)<input id="mx-fr" type="number" step="any" inputmode="decimal"></label>
   <label>IF (MHz)<input id="mx-fi" type="number" step="any" inputmode="decimal"></label>
   <label>LO <small>เทียบกับ RF</small><select id="mx-side"><option value="-1">Low side</option><option value="1">High side</option></select></label>
  </fieldset>
  <p class="note" id="mx-fn" style="margin:0 0 14px"></p>
  <div data-q="plan">
   <fieldset>
    <legend>ตัวกรองขาเข้า <small>Input filter</small></legend>
    <label>ย่าน RF (MHz) <small>RF band</small><input id="mx-bw" type="number" step="any" inputmode="decimal"></label>
    <label>ลด image (dB) <small>Rejection</small><input id="mx-ir" type="number" step="any" inputmode="decimal"></label>
   </fieldset>
   <div class="verdict" id="mx-v1" role="status"></div>
   <div class="read" id="mx-r1"></div>
   <div class="concept">
    <h3>แนวคิด <small>Concept</small></h3>
    <p class="f">f<sub>IF</sub> = |f<sub>RF</sub> − f<sub>LO</sub>| &nbsp;·&nbsp; f<sub>image</sub> = 2f<sub>LO</sub> − f<sub>RF</sub></p>
    <p class="f">f<sub>spur</sub> = (m·f<sub>LO</sub> ± f<sub>IF</sub>)/n</p>
    <p>Image อยู่อีกฝั่งของ LO และห่างจาก RF เท่ากับ 2f<sub>IF</sub> มิกเซอร์แยกสองสัญญาณนี้ไม่ออก จึงต้องกรองก่อนเข้ามิกเซอร์ <span class="en">The image sits on the other side of the LO, 2f<sub>IF</sub> away from the RF. The mixer cannot tell them apart, so a filter must remove it first.</span></p>
    <p>IF สูง: image อยู่ไกล กรองง่าย · IF ต่ำ: วงจร IF ทำง่ายกว่า แต่ตัวกรอง RF ต้องชันขึ้น <span class="en">A high IF moves the image away and eases the filter. A low IF makes the IF stage easier but the RF filter steeper. Try 140 MHz, then 40 MHz.</span></p>
    <p>ออกแบบตัวกรองนี้ต่อได้ใน<a href="#filt" style="color:var(--cob)">แท็บ 4</a> <span class="en">Design that filter in tab 4.</span></p>
   </div>
  </div>
  <div data-q="hb bal perf">
   <label>ไดโอด Schottky <small>Diode</small><select id="mx-dd">${Object.entries(M.DIODE).map(([k,v])=>`<option value="${k}">${v.t}</option>`).join('')}</select></label>
   <p class="note" id="mx-dn" style="margin:6px 0 12px"></p>
   <label for="mx-plo">กำลัง LO <small>LO power</small></label>
   <div class="mxsl"><input id="mx-plo" type="range" min="-5" max="15" step="0.5"><output id="mx-plov"></output></div>
  </div>
  <div data-q="hb">
   <label for="mx-k">จำนวน harmonics, K <small>Harmonics kept in the solution</small></label>
   <div class="mxsl"><input id="mx-k" type="range" min="1" max="16" step="1"><output id="mx-kv"></output></div>
   <div class="verdict" id="mx-v2" role="status"></div>
   <label for="mx-prf">กำลัง RF <small>RF power, for the spectrum</small></label>
   <div class="mxsl"><input id="mx-prf" type="range" min="-40" max="0" step="1"><output id="mx-prfv"></output></div>
   <div class="read" id="mx-r2"></div>
   <div class="concept">
    <h3>แนวคิด <small>Concept</small></h3>
    <p class="f">i(v) = I<sub>s</sub>(e<sup>v/nV<sub>T</sub></sup> − 1) &nbsp;·&nbsp; F<sub>k</sub> = V<sub>k</sub> + Z(kω)·I<sub>k</sub> − V<sub>s,k</sub> = 0</p>
    <p><b>Harmonic balance ทีละรอบ</b> <span class="en">One iteration:</span></p>
    <p>1. เดาแรงดันทุก harmonic แล้วแปลงเป็นรูปคลื่น (inverse FFT) <span class="en">Guess the voltage at every harmonic and turn it into a waveform.</span><br>
     2. หากระแสไดโอดในโดเมนเวลา <span class="en">Find the diode current in the time domain, where i(v) is simple.</span><br>
     3. แปลงกลับด้วย FFT แล้วเทียบกับวงจรเชิงเส้นที่แต่ละความถี่ <span class="en">FFT back and compare with the linear circuit, which is simple at each frequency.</span><br>
     4. ปรับแรงดันด้วยวิธี Newton จน F<sub>k</sub> ≈ 0 ทุก harmonic <span class="en">Correct the voltages with Newton’s method until every F<sub>k</sub> is near zero.</span></p>
    <p>LO เปิดปิดไดโอดเหมือนสวิตช์ ค่าความนำจึงแกว่งที่ f<sub>LO</sub> และคูณกับ RF เกิดเป็น IF <span class="en">The LO opens and closes the diode like a switch. Its conductance swings at f<sub>LO</sub> and multiplies the RF, which creates the IF.</span></p>
   </div>
   <p class="note" style="margin:12px 0 0">วงจรในขั้นนี้เป็นอุดมคติ: แหล่งจ่าย 50 Ω ที่ RF, LO และความถี่สูง, โหลด IF 50 Ω, DC ลัดวงจร · <span>Ideal circuit in this step: 50 Ω source at the RF, LO and higher products, 50 Ω load at the IF, DC short. The dashed reference uses 24 harmonics.</span></p>
  </div>
  <div data-q="bal">
   <label>ป้อน LO ที่พอร์ต <small>LO enters the ring at</small><select id="mx-lo"><option value="3">Δ (RF ที่ Σ)</option><option value="0">Σ (RF ที่ Δ)</option></select></label>
   <fieldset style="margin-top:12px">
    <label>แผ่นวงจร <small>Substrate</small><select id="mx-sub">${Object.entries(SUB).map(([k,v])=>`<option value="${k}">${v.t}</option>`).join('')}<option value="t3">จากแท็บ 3 · From tab 3</option></select></label>
    <label>LPF f<sub>c</sub> (MHz)<input id="mx-fc" type="number" step="any" inputmode="decimal"></label>
   </fieldset>
   <label for="mx-d">สายแมตช์ d <small>Series line, diode to stub</small></label>
   <div class="mxsl"><input id="mx-d" type="range" min="0" max="170" step="1"><output id="mx-dv"></output></div>
   <label for="mx-l">สตับปลายเปิด ℓ <small>Open stub at the ring side</small></label>
   <div class="mxsl"><input id="mx-l" type="range" min="0" max="170" step="1"><output id="mx-lv"></output></div>
   <div class="row"><button class="btn pri" id="mx-au">หาค่า d, ℓ ให้ · Tune the match</button><button class="btn" id="mx-un">ไม่แมตช์ · No match</button></div>
   <label for="mx-mis">ไดโอดไม่เท่ากัน, ΔV<sub>F</sub> <small>Diode mismatch</small></label>
   <div class="mxsl"><input id="mx-mis" type="range" min="0" max="50" step="1"><output id="mx-misv"></output></div>
   <label class="mxsw"><input type="checkbox" id="mx-st"><span>สตับเปิด λ/4 ที่จุด IF <small>Open λ/4 stub grounds the RF and LO at the IF node</small></span></label>
   <div class="verdict" id="mx-v3" role="status"></div>
   <div class="read" id="mx-r3"></div>
   <div class="concept">
    <h3>แนวคิด <small>Concept</small></h3>
    <p class="f">i<sub>IF</sub> = i(v<sub>LO</sub> + v<sub>RF</sub>) − i(v<sub>LO</sub> − v<sub>RF</sub>) &nbsp;(LO ที่ Δ · LO at Δ)</p>
    <p>LO เข้าที่ Δ จึงถึงไดโอดสองตัวแบบเฟสตรงข้าม แต่ไดโอดกลับขั้วกัน จึงเปิดพร้อมกัน กระแส LO ของสองตัวหักล้างกันที่จุด IF ส่วน IF เสริมกัน <span class="en">The LO enters at Δ and reaches the diodes in antiphase. The diodes also point opposite ways, so they conduct together: their LO currents cancel at the IF node, while the IF currents add.</span></p>
    <p>LO ที่ Δ: ตัดผลคูณที่ RF เป็นอันดับคู่ เช่น 2f<sub>RF</sub> − 2f<sub>LO</sub> · LO ที่ Σ: ตัดผลคูณที่ LO เป็นอันดับคู่ <span class="en">LO at Δ cancels products with an even RF order. LO at Σ cancels those with an even LO order, but then the LO itself no longer cancels at the IF node.</span></p>
    <p>วงแหวนแยกพอร์ต LO กับ RF ออกจากกัน แต่ได้ผลดีเฉพาะใกล้ f<sub>0</sub> <span class="en">The ring isolates the LO port from the RF port, but only near its centre frequency. A high IF pulls the LO and RF apart and the isolation falls.</span></p>
   </div>
  </div>
  <div data-q="perf">
   <div class="verdict" id="mx-v4" role="status"></div>
   <div class="read" id="mx-r4"></div>
   <div class="concept">
    <h3>แนวคิด <small>Concept</small></h3>
    <p class="f">L<sub>c</sub> = P<sub>RF</sub>/P<sub>IF</sub> &nbsp;·&nbsp; สวิตช์อุดมคติ · ideal switch: (2/π)² = −3.9 dB</p>
    <p class="f">OIP3 = IIP3 − L<sub>c</sub> &nbsp;·&nbsp; P<sub>IM3</sub> = 3P<sub>in</sub> − 2·IIP3 − L<sub>c</sub> (dBm)</p>
    <p>LO อ่อนเกินไป ไดโอดเปิดไม่เต็มที่ loss จึงสูง เมื่อ LO แรงพอ เส้นโค้งจะแบน และเหลือ loss จาก R<sub>s</sub>, C<sub>j</sub> และการไม่แมตช์ <span class="en">With too little LO the diodes never switch fully and the loss is high. With enough LO the curve flattens, leaving the loss from R<sub>s</sub>, C<sub>j</sub> and mismatch.</span></p>
    <p>เมื่อ RF แรงเข้าใกล้ LO สัญญาณ RF จะเริ่มสวิตช์ไดโอดเอง จึงเกิดการบีบอัด ต้องการ P1dB สูงก็ต้องใช้ LO แรงขึ้น <span class="en">When the RF comes near the LO level it starts to switch the diodes itself, and the IF compresses. A higher P1dB needs more LO power.</span></p>
    <p>ค่าทั่วไปของมิกเซอร์ไดโอด: loss 4.5–9 dB, P1dB ต่ำกว่ากำลัง LO 4–7 dB <span class="en">Typical diode mixers: 4.5–9 dB loss, and P1dB 4–7 dB below the LO drive (Marki Microwave, Mixer Basics Primer).</span></p>
   </div>
  </div>
  <p class="note" data-q="bal perf" style="margin:12px 0 0">Harmonic balance ใช้ LO ${K} harmonics กับวงจรจริงของขั้นที่ 3 · <span>Harmonic balance with ${K} LO harmonics on the step 3 circuit, including line loss. Diode values are chip SPICE data from the data sheets; package parasitics, T-junctions and ground vias are not modelled. The low-pass parts use assumed parasitics (0.6 nH in series with C, 0.15 pF across L). A real board will show more loss and less isolation, so finish the design in ADS.</span></p>
 </div>
 </div>
</div>`;

/* ---------- state ---------- */
const D0={sub:'plan',fr:2.45,fi:140,side:-1,bw:100,ir:40,dd:'sms7621',plo:7,k:8,prf:-10,lo:3,ms:'ro',fc:300,d:118,l:45,mis:10,st:true};
const LIM={fr:[.4,12],fi:[1,1500],bw:[1,2000],ir:[5,80],fc:[2,3000]},RNG={plo:[-5,15],k:[1,16],prf:[-40,0],d:[0,170],l:[0,170],mis:[0,50]};
const S=load('mw17',{...D0});
for(const k in {...LIM,...RNG}){const [a,b]=LIM[k]||RNG[k];if(!(S[k]>=a&&S[k]<=b))S[k]=D0[k]}
if(!['plan','hb','bal','perf'].includes(S.sub))S.sub='plan';if(!M.DIODE[S.dd])S.dd=D0.dd;if(!SUB[S.ms]&&S.ms!=='t3')S.ms='ro';if(S.lo!==0)S.lo=3;if(S.side!==1)S.side=-1;
const fl=()=>+(S.fr+S.side*S.fi/1e3).toFixed(6),fOk=()=>S.fi/1e3<=.3*S.fr&&S.fc>=S.fi&&S.fc/1e3<=.6*S.fr;
const mat=()=>{if(S.ms!=='t3')return SUB[S.ms];const q=load('mw12',{d:{}}).d||{};return q.er>=1.05&&q.h>0?{er:q.er,h:q.h,tan:q.tan||0}:{er:4.4,h:1.6,tan:.02}};
const geo=()=>{const m=mat();return{fr:S.fr,fl:fl(),er:m.er,h:m.h,tan:m.tan,loss:true,Z0:50,d:S.d,l:S.l,fc:S.fc/1e3,nostub:!S.st}};
const opt=(x={})=>({c:M.circuit(geo()),D:M.DIODE[S.dd],mis:S.mis,lo:S.lo,plo:S.plo,fl:fl(),fr:S.fr,K,...x});

/* ---------- drawing helpers ---------- */
function plot(id,o){
 const g=$(id),W=g.clientWidth,Ht=g.clientHeight;if(!W)return null;g.setAttribute('viewBox',`0 0 ${W} ${Ht}`);
 const l=46,r=W-12,t=24,b=Ht-38,X=v=>l+(v-o.x[0])/(o.x[1]-o.x[0])*(r-l),Y=v=>b-(v-o.y[0])/(o.y[1]-o.y[0])*(b-t),f=v=>neg(+v.toFixed(3));
 let s=`<clipPath id="${id}c"><rect x="${l}" y="${t}" width="${r-l}" height="${b-t}"/></clipPath>`;
 for(const v of o.yt)s+=`<line class="ax" x1="${l}" x2="${r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="lb" x="${l-7}" y="${Y(v)+4}" text-anchor="end">${(o.yf||f)(v)}</text>`;
 for(const v of o.xt)s+=`${o.nox?'':`<line class="ax" x1="${X(v)}" x2="${X(v)}" y1="${t}" y2="${b}"/>`}<text class="lb" x="${X(v)}" y="${b+16}" text-anchor="middle">${(o.xf||f)(v)}</text>`;
 s+=`<text class="lb" x="${l-34}" y="13">${o.yl}</text><text class="lb" x="${(l+r)/2}" y="${Ht-6}" text-anchor="middle">${o.xl}</text><g clip-path="url(#${id}c)">`;
 for(const q of o.s||[])if(q.p.length)s+=`<path class="${q.c}" d="M${q.p.map(p=>X(p[0]).toFixed(1)+' '+Y(p[1]).toFixed(1)).join('L')}"/>`;
 g.innerHTML=s+'</g>'+(o.over?o.over(X,Y,t,b,l,r):'');return{X,Y,W};
}
const key=(c,t)=>`<span><svg viewBox="0 0 26 10" aria-hidden="true"><path class="${c}" d="M1 5H25"/></svg>${t}</span>`,kb=(c,t)=>`<span><svg viewBox="0 0 26 10" aria-hidden="true"><rect class="${c}" x="6" width="14" height="10" rx="2"/></svg>${t}</span>`;
const nice=(v,m)=>{const p=10**Math.floor(Math.log10(v/m)),q=[1,2,5,10].find(k=>k*p*m>=v);return q*p};
const sb=(a,b)=>`${a}<tspan baseline-shift="sub" font-size="10">${b}</tspan>`;

/* ---------- step 1: frequency plan ---------- */
function spurs(){
 const L=fl(),F=S.fi/1e3,o=[];
 for(let q=1;q<=4;q++)for(let m=0;m<=4;m++)for(const s of m?[1,-1]:[1]){
  const f=(m*L+s*F)/q;if(f<=0||Math.abs(f-S.fr)<1e-9||o.some(z=>Math.abs(z.f-f)<1e-9))continue;
  o.push({f,m,q,s,im:m===1&&q===1});
 }
 return o.sort((a,b)=>Math.abs(a.f-S.fr)-Math.abs(b.f-S.fr));
}
function plan(){
 const L=fl(),F=S.fi/1e3,im=2*L-S.fr,bw=S.bw/1e3,g=$('mx-fp'),W=g.clientWidth;if(!W)return;
 g.setAttribute('viewBox',`0 0 ${W} 210`);
 /* two panels, because the IF is far below the RF */
 const nar=W<460,a0=14,a1=W*(nar?.24:.2),b0=a1+30,b1=W-14,lo=Math.min(im,S.fr)-bw/2-F*.35-bw*.15,hi=Math.max(im,S.fr)+bw/2+F*.35+bw*.15,X=f=>b0+(f-lo)/(hi-lo)*(b1-b0),y=148;
 const arrow=(x,h,k,t,u,an='middle')=>`<path d="M${x} ${y}V${y-h}" style="stroke:var(${k});stroke-width:3"/><path d="M${x-6} ${y-h+9}L${x} ${y-h}L${x+6} ${y-h+9}" style="fill:none;stroke:var(${k});stroke-width:3"/><text class="mxt" x="${x}" y="${y-h-10}" text-anchor="${an}">${t}</text><text class="lb" x="${x}" y="${y+18}" text-anchor="middle">${u}</text>`;
 const band=(f,k)=>`<rect x="${X(f-bw/2)}" y="${y-62}" width="${X(f+bw/2)-X(f-bw/2)}" height="62" style="fill:var(${k});opacity:.16"/>`,sh=f=>nar?(+f.toFixed(3))+'':fq(f);
 let s=`<path class="wire" d="M${a0} ${y}H${a1}M${b0} ${y}H${b1}"/><path class="wire" d="M${a1+8} ${y+8}l6 -16M${a1+16} ${y+8}l6 -16"/>`+band(S.fr,'--cob')+band(im,'--red');
 s+=arrow((a0+a1)/2,70,'--ok','IF',nar?S.fi+'M':fq(F))+arrow(X(L),118,'--ink','LO',sh(L))+arrow(X(S.fr),86,'--cob','RF',sh(S.fr))+arrow(X(im),86,'--red','Image',sh(im));
 const p=Math.min(X(L),X(S.fr)),q=Math.max(X(L),X(S.fr)),p2=Math.min(X(L),X(im)),q2=Math.max(X(L),X(im));
 for(const [u,v] of [[p,q],[p2,q2]])s+=`<path d="M${u+3} ${y+34}H${v-3}M${u+3} ${y+29}v10M${v-3} ${y+29}v10" style="stroke:var(--mut);stroke-width:1.5;fill:none"/><text class="lb" x="${(u+v)/2}" y="${y+48}" text-anchor="middle">${sb('f','IF')}</text>`;
 g.innerHTML=s;
 $('mx-fk').innerHTML=kb('mxb1','ย่าน RF ที่ต้องการ · wanted RF band')+kb('mxb2','ย่าน image · image band')+(nar?'<span>GHz</span>':'');
 /* Chebyshev filter order, 0.1 dB ripple, centred on the RF, for the worst image frequency across the band */
 const f1=S.fr-bw/2,f2=S.fr+bw/2,f0=Math.sqrt(f1*f2),edge=im<S.fr?Math.max(0,im+bw/2):im-bw/2,gap=im<S.fr?f1-edge:edge-f2,Om=Math.abs(edge/f0-f0/edge)/(bw/f0),eps=Math.sqrt(10**.01-1);
 const N=f1>0&&gap>0&&Om>1?Math.ceil(Math.acosh(Math.sqrt(10**(S.ir/10)-1)/eps)/Math.acosh(Om)-1e-9):null,T=N?10*Math.log10(1+(eps*Math.cosh(N*Math.acosh(Om)))**2):0;
 const v=$('mx-v1'),ok=N&&N<=6;v.className='verdict '+(ok?'ok':'bad');
 v.innerHTML=!N?'ย่าน image ทับหรือชิดย่าน RF กรองไม่ได้ · The image band touches the RF band, so no filter can separate them. Raise the IF or narrow the band.'
  :ok?`กรอง image ได้ด้วยตัวกรอง Chebyshev N = ${N} · A Chebyshev filter with N = ${N} gives ${n(T,0)} dB at the nearest image`
  :`ต้องใช้ N = ${N} ซึ่งทำยาก · This needs N = ${N}, which is hard to build. Raise the IF.`;
 const all=spurs(),inb=all.filter(q=>Math.abs(q.f-S.fr)<=bw/2+1e-9);
 readouts($('mx-r1'),[[fq(L),'f<sub>LO</sub>',S.side<0?'low side':'high side'],[fq(im),'f<sub>image</sub>','2f<sub>LO</sub> − f<sub>RF</sub>'],[fq(S.fr+L),'f<sub>RF</sub> + f<sub>LO</sub>','sum, removed by the IF filter'],[inb.length+'','spur ในย่าน RF','inside the RF band']]);
 $('mx-sp').innerHTML=`<table><tr><th>ขาเข้า · Input</th><th>เกิดจาก · Product</th><th>LO ที่ Δ<br>LO at Δ</th><th>LO ที่ Σ<br>LO at Σ</th></tr>${all.slice(0,8).map(z=>{
  const p=`${z.q>1?z.q:''}f<sub>in</sub>`,r=z.m?`${z.m>1?z.m:''}f<sub>LO</sub>`:'',e=!z.m?`${p} = f<sub>IF</sub>`:z.s>0?`${p} − ${r}`:`${r} − ${p}`,c=b=>b?'หักล้าง · cancels':'ผ่าน · passes';
  return `<tr class="${inb.includes(z)?'on':''}"><td>${fq(z.f)}${z.im?' <b>image</b>':''}</td><td>${e}</td><td>${c(z.q%2===0)}</td><td>${c(z.m%2===0)}</td></tr>`}).join('')}</table>`;
}

/* ---------- step 2: harmonic balance ---------- */
let hist=null,hk='',it=1e9,ref=null,lk='';
function hbRun(){
 const base=[S.dd,S.plo,fl()].join(),k=base+'|'+S.k;
 if(k!==hk){const end=!hist||it>=hist.length-1;hk=k;hist=[];M.solve(M.single({fl:fl(),plo:S.plo,D:M.DIODE[S.dd],K:S.k,tones:0,Z0:50}),null,hist);it=end?hist.length-1:0}
 if(base!==lk){lk=base;const p=M.single({fl:fl(),plo:S.plo,D:M.DIODE[S.dd],K:24,tones:0,Z0:50});ref={p,s:M.solve(p)}}
 it=Math.max(0,Math.min(it,hist.length-1));
}
function wavePlot(id,cur,rf,yl,m){
 const T=1e3/fl(),N=cur.length,R=rf.length,pt=(a,L)=>rg(0,2*L,L/64).map(i=>[i/L*T,a[i%L]*m]);
 const A=pt(cur,N),B=pt(rf,R),v=[...A,...B].map(p=>p[1]),lo=Math.min(0,...v),hi=Math.max(...v),st=nice((hi-lo)*1.1||1,4),y0=Math.floor(lo/st)*st,y1=Math.ceil(hi/st-1e-9)*st,xs=nice(2*T,4);
 plot(id,{x:[0,2*T],y:[y0,Math.max(y1,y0+st)],xt:rg(0,2*T,xs),yt:rg(y0,Math.max(y1,y0+st),st),xl:'t (ps)',yl,s:[{c:'mx3',p:B},{c:id==='mx-wv'?'mx1':'mx2',p:A}]});
}
const fine=(p,s,q)=>{                                                      /* waveform on 256 points, from the harmonics */
 const x=s.x,O=new Float64Array(256),D=p.D[0];for(let t=0;t<256;t++){let v=x[0];for(let k=1;k<p.B.P.length;k++){const a=2*Math.PI*k*t/256;v+=x[2*k-1]*Math.cos(a)-x[2*k]*Math.sin(a)}O[t]=q?M.junction(D,v)[0]:v}return O};
function hb(){
 hbRun();const cur=hist[it],p={B:M.basis(S.k,0,0),D:[M.DIODE[S.dd]]},last=hist.length-1;
 wavePlot('mx-wv',fine(p,cur,0),fine(ref.p,ref.s,0),'v (V)',1);wavePlot('mx-wi',fine(p,cur,1),fine(ref.p,ref.s,1),'i (mA)',1e3);
 $('mx-wk').innerHTML=key('mx1','แรงดัน · voltage')+key('mx2','กระแส · current')+key('mx3','คำตอบอ้างอิง · reference, 24 harmonics');
 $('mx-is').textContent=`รอบ ${it} จาก ${last} · Iteration ${it} of ${last}`;$('mx-i1').disabled=it>=last;$('mx-i0').disabled=it===0;$('mx-i2').disabled=it>=last;
 const mag=(I,k)=>k?Math.hypot(I[2*k-1]||0,I[2*k]||0)*1e3:Math.abs(I[0])*1e3,I=cur.R.I[0],Q=ref.s.R.I[0],nh=16,top=Math.max(...rg(0,nh,1).map(k=>Math.max(k<=S.k?mag(I,k):0,mag(Q,k)))),st=nice(top*1.05,4),yt=rg(0,st*Math.ceil(top*1.05/st),st);
 plot('mx-wh',{x:[-.7,nh+.7],y:[0,yt[yt.length-1]],xt:rg(0,nh,2),nox:1,yt,xl:'k (0 = DC)',yl:'mA',over:(X,Y)=>{const w=(X(1)-X(0))*.62;return rg(0,nh,1).map(k=>`${k<=S.k?`<rect class="mxb2" x="${X(k)-w/2}" y="${Y(mag(I,k))}" width="${w}" height="${Math.max(0,Y(0)-Y(mag(I,k)))}"/>`:''}<path class="mx3" style="stroke-dasharray:none" d="M${X(k)-w/2-1} ${Y(mag(Q,k))}h${w+2}"/>`).join('')}});
 const E=hist.map((h,i)=>[i,Math.max(-9,Math.log10(h.err))]);
 plot('mx-we',{x:[0,Math.max(4,last)],y:[-9,1],xt:rg(0,Math.max(4,last),last>8?2:1),yt:[-9,-6,-3,0],yf:v=>v===0?'1 V':v===-3?'1 mV':v===-6?'1 µV':'1 nV',xl:'รอบ · iteration',yl:'max |F|',s:[{c:'mx3',p:E},{c:'mx4',p:E.slice(0,it+1)}],over:(X,Y)=>`<circle class="dot" style="fill:var(--ok)" cx="${X(it)}" cy="${Y(E[it][1])}" r="6"/>`});
 /* accuracy of the harmonic count, from the converged solution */
 const f=hist[last],a=fine(p,f,1),b=fine(ref.p,ref.s,1);let e=0,m=0;for(let i=0;i<256;i++){e+=(a[i]-b[i])**2;m+=b[i]**2}e=100*Math.sqrt(e/m);
 const v=$('mx-v2'),ok=e<=10;v.className='verdict '+(ok?'ok':'bad');v.innerHTML=`${ok?'K พอแล้ว · Enough harmonics':'K น้อยเกินไป · Too few harmonics'}: กระแสผิดจากค่าอ้างอิง ${n(e,e<10?1:0)}% · current error (rms) once converged`;
 /* two-tone spectrum */
 const R=3,D=M.DIODE[S.dd],q=M.single({fl:fl(),fr:S.fr,plo:S.plo,prf:S.prf,D,K:Math.max(S.k,8),R,tones:1,Z0:50}),z=M.solve(q),J=z.R.I[0],L=fl(),P=q.B.P.map(([m,a],k)=>({m,a,f:Math.abs(q.f[k]),d:M.dbm((J[2*k-1]**2+J[2*k]**2)*2500,50)})).slice(1).filter(w=>w.f<3.35*L&&w.d>-90);
 const nm=w=>{const a=Math.abs(w.a),b=Math.abs(w.m),o=w.a*w.m<0;return a===1&&b===1&&o?['IF','--ok']:a===1&&!b?['RF','--cob']:!a&&b===1?['LO','--ink']:a===1&&b===2&&o?['image','--red']:!a&&b===2?['2LO','--ink']:!a&&b===3?['3LO','--ink']:a===1&&b===1?['LO+RF','--mut']:['','--mut']};
 const nar=$('mx-ws').clientWidth<460;
 plot('mx-ws',{x:[0,3.4*L],y:[-90,20],xt:rg(0,3.4*L,nice(3.4*L,nar?4:7)),yt:[-80,-60,-40,-20,0,20],xl:'GHz',yl:'dBm',over:(X,Y,t,b)=>{const c=P.map(w=>[w,nm(w)]);return c.map(([w,[,k]])=>`<path d="M${X(w.f)} ${b}V${Y(w.d)}" style="stroke:var(${k});stroke-width:3"/>`).join('')+c.filter(([w,[t]])=>t&&!(nar&&(t==='LO+RF'))).map(([w,[t]])=>{const dx=t==='RF'||t==='LO+RF'?(S.side<0?6:-6):t==='image'?(S.side<0?-6:6):0;return `<text class="mxt" x="${X(w.f)+dx}" y="${Y(w.d)-7}" text-anchor="${dx>0?'start':dx<0?'end':'middle'}">${t}</text>`}).join('')}});
 const kI=q.B.idx(-1,1),pI=M.dbm((J[2*kI-1]**2+J[2*kI]**2)*2500,50),vmin=Math.min(...fine(ref.p,ref.s,0));
 readouts($('mx-r2'),[[db1(S.prf-pI),'Conversion loss','single diode, not matched'],[n(Math.abs(ref.s.R.I[0][0])*1e3,2)+' mA','กระแส DC','rectified by the LO'],[neg(n(vmin,2))+' V','แรงดันย้อนต่ำสุด',`breakdown ${D.bv} V`],[neg(n(pI,1))+' dBm','กำลัง IF','into 50 Ω']]);
}

/* ---------- step 3: balanced mixer ---------- */
function schematic(c){
 const g=$('mx-sc'),k=S.lo===3,sg=k?'RF':'LO',dl=k?'LO':'RF',t=(x,y,s,a='middle',m='')=>`<text class="mxt p ${m}" x="${x}" y="${y}" text-anchor="${a}">${s}</text>`;
 g.setAttribute('viewBox','0 0 640 330');
 const cx=165,cy=165,R=78;
 const w='class="wire"',diode=(x,y,r)=>`<path d="M${x-9} ${y-10}L${x+9} ${y}L${x-9} ${y+10}Z" transform="${r?`rotate(180 ${x} ${y})`:''}" style="fill:var(--red)"/><path d="M${x+(r?-10:10)} ${y-11}v22" style="stroke:var(--red);stroke-width:3"/>`;
 /* angles from the top, clockwise around the 1.5λ ring: Δ(3), 3, Σ, 2 are λ/4 = 60° apart */
 const P=a=>[cx+R*Math.sin(a*Math.PI/180),cy-R*Math.cos(a*Math.PI/180)];
 const [x2,y2]=P(30),[xs,ys]=P(90),[x3,y3]=P(150),[xd,yd]=P(210);
 /* Σ sits between the two diode ports; Δ is λ/4 past port 3 */
 let s=`<circle cx="${cx}" cy="${cy}" r="${R}" style="fill:none;stroke:var(--cob);stroke-width:9"/>`;
 s+=`<path ${w} d="M${x2} ${y2}V48H290M${x3} ${y3}V282H290"/><path ${w} d="M${xs} ${ys}H272"/><path ${w} d="M${xd} ${yd}V300H40"/>`;
 s+=t(cx,cy-4,'Rat-race')+t(cx,cy+14,`√2·Z₀ = ${n(c.ring.Z,1)} Ω`,'middle','m')+t(xs-12,ys+5,'Σ','end')+t(xd+12,yd-14,'Δ','middle')+t(cx-R-8,cy-34,'3λ/4','end','m');
 s+=t(277,ys+5,sg,'start')+t(40,292,dl,'start');
 /* shorted stub at the Σ port */
 s+=`<path ${w} d="M258 ${ys}V200"/><rect x="253" y="${ys+10}" width="10" height="30" rx="2" class="box"/><path ${w} d="M249 212h18M252 216h12M255 220h6M258 205v7"/>`+t(271,196,'λ/4 ลงกราวด์','start','m')+t(271,212,'shorted stub','start','m');
 for(const [y,u] of [[48,1],[282,-1]]){
  s+=`<rect class="box" x="290" y="${y-8}" width="64" height="16" rx="2"/><path ${w} d="M354 ${y}H404M424 ${y}H470V165"/>`+t(322,y+(u>0?-16:26),`d = ${S.d}°`);
  s+=`<path ${w} d="M262 ${y}V${y+u*20}"/><rect class="box" x="256" y="${u>0?y+14:y-46}" width="12" height="32" rx="2"/>`+t(274,y+u*36+(u>0?4:4),`ℓ = ${S.l}°`,'start');
 }
 s+=diode(414,48,false)+diode(414,282,true)+t(414,78,'D₁')+t(414,262,'D₂');
 /* IF side */
 s+=`<circle cx="470" cy="165" r="5" style="fill:var(--ink)"/><path ${w} d="M470 165H500"/>`+t(462,160,'IF node','end');
 if(S.st)s+=`<rect class="box" x="478" y="98" width="12" height="44" rx="2"/><path ${w} d="M484 142V165"/>`+t(496,112,'λ/4 เปิด','start','m')+t(496,128,'open stub','start','m');
 const cap=x=>`<path ${w} d="M${x} 165V198M${x-10} 198h20M${x-10} 205h20M${x} 205v20M${x-9} 225h18M${x-6} 229h12M${x-3} 233h6"/>`;
 s+=`${cap(512)}${cap(596)}<path ${w} d="M500 165H528a6 6 0 0 1 13 0a6 6 0 0 1 13 0a6 6 0 0 1 13 0a6 6 0 0 1 13 0H628"/>`+t(554,150,`${n(c.L*1e9,1)} nH`)+t(554,190,`2 × ${n(c.C*1e12,1)} pF`)+t(628,150,'IF','end')+t(554,254,'IF low-pass','middle','m');
 g.innerHTML=s;
}
const NAMES=[[1,0,'LO'],[2,0,'2LO'],[0,1,'RF'],[-1,1,'IF'],[-2,2,'2RF−2LO'],[2,-1,'2LO−RF']];
function bal(){
 const o=opt({prf:-20,R:2,tones:1}),c=o.c,p=M.balanced(o),s=M.solve(p),B=p.B,kI=B.idx(-1,1),kL=B.idx(1),kR=B.idx(0,1),mm=x=>n(x,2);
 schematic(c);$('mx-f0').textContent=fq(c.f0);
 const cl=-20-M.pw(p,s,7,kI),iso=S.plo-M.pw(p,s,p.rf,kL),leak=S.plo-M.pw(p,s,7,kL),rr=-20*Math.log10(M.refl(p,s,p.src[1])+1e-9),rl=-20*Math.log10(M.refl(p,s,p.src[0])+1e-9),z=M.zpad(p,s,kR),can=M.cancel(p,s,kL);
 /* balance chart: current of one diode, and what is left at the IF node */
 const [a,b]=s.R.I,lv=(x,y)=>M.dbm((x*x+y*y)*2500,50),rows=NAMES.map(([m,q,t])=>{const k=B.idx(m,q);return[t,lv(a[2*k-1],a[2*k]),lv(a[2*k-1]-b[2*k-1],a[2*k]-b[2*k])]});
 const nar=$('mx-bb').clientWidth<460;
 plot('mx-bb',{x:[-.5,5.5],y:[-100,20],nox:1,xt:rg(0,5,1),xf:v=>nar&&v===4?'2R−2L':rows[v][0],yt:rg(-100,20,20),xl:'RF −20 dBm',yl:'dBm (50 Ω)',over:(X,Y,t,bt)=>{const w=(X(1)-X(0))*.32;return rows.map(([,u,v],i)=>`<rect class="mxb3" x="${X(i)-w-1}" y="${Y(Math.max(u,-100))}" width="${w}" height="${bt-Y(Math.max(u,-100))}"/><rect class="${v>u?'mxb4':'mxb1'}" x="${X(i)+1}" y="${Y(Math.max(v,-100))}" width="${w}" height="${bt-Y(Math.max(v,-100))}"/><text class="mxt" x="${X(i)}" y="${Y(Math.max(u,v,-100))-6}" text-anchor="middle">${v>u?'+':'−'}${n(Math.abs(v-u),0)}</text>`).join('')}});
 $('mx-bk').innerHTML=kb('mxb3','ไดโอดตัวเดียว · one diode')+kb('mxb1','รวมสองตัวแล้วเหลือ · left after combining (cancels)')+kb('mxb4','รวมแล้วเสริมกัน · adds')+'<span>ตัวเลข = dB ที่เปลี่ยน · change in dB</span>';
 const sec=[['วงแหวน λ/4 · ring, 3 pieces',c.ring],['วงแหวน 3λ/4 · ring, long side',c.ring3],['สตับลงกราวด์ λ/4 · shorted stub',c.sh]];if(S.st)sec.push(['สตับเปิด λ/4 ที่ IF · open stub',c.ifs]);if(c.d)sec.push(['สายแมตช์ d · match line',c.d]);if(c.l)sec.push(['สตับแมตช์ ℓ · match stub',c.l]);
 $('mx-dt').innerHTML=`<table><tr><th>ช่วง · Section</th><th>Z (Ω)</th><th>W (mm)</th><th>ℓ (mm)</th></tr>${sec.map(([t,q])=>`<tr><td>${t}</td><td>${n(q.Z,1)}</td><td>${mm(q.W)}</td><td>${mm(q.L)}</td></tr>`).join('')}</table>`;
 const bad=[];if(cl>7)bad.push(`loss ${db1(cl)} > 7 dB`);if(rl<10)bad.push(`LO return loss ${db1(rl)} < 10 dB`);if(iso<20)bad.push(`LO–RF isolation ${db1(iso)} < 20 dB`);
 const v=$('mx-v3');v.className='verdict '+(!s.ok||bad.length?'bad':'ok');
 v.innerHTML=!s.ok?'คำนวณไม่ลู่เข้าที่ค่านี้ · The solver did not converge at these values. Change the LO power or the match a little.':bad.length?`ยังไม่ผ่านเป้าหมาย · Misses the target: ${bad.join(', ')}${cl>7&&S.st?'. ลองแมตช์ใหม่ หรือปิดสตับที่จุด IF · Tune the match, or try the IF-node stub off.':''}`:'ผ่านเป้าหมายของแล็บ · Meets the lab targets: loss ≤ 7 dB, LO return loss ≥ 10 dB, LO–RF isolation ≥ 20 dB';
 readouts($('mx-r3'),[[db1(cl,2),'Conversion loss','RF to IF'],[db1(iso),'LO–RF isolation',''],[neg(n(can,0))+' dB','LO ที่จุด IF','left from one diode’s LO current'],[leak>70?'> 70 dB':db1(leak),'LO–IF isolation','after the low-pass'],[db1(rr),'Return loss, RF',''],[db1(rl),'Return loss, LO',''],[`${n(z[0],0)} ${z[1]<0?'−':'+'} j${n(Math.abs(z[1]),0)} Ω`,'Z ของไดโอดที่ RF','mean of both, LO on']]);
}

/* ---------- step 4: performance, computed in small pieces so the page stays responsive ---------- */
let job=0;const memo=new Map(),visible=()=>!$('mix').hidden&&S.sub==='perf';
const ckey=()=>JSON.stringify([geo(),S.dd,S.mis,S.lo]);
function perf(){
 const me=++job,k1=ckey(),k2=k1+S.plo;if(memo.size>40)memo.clear();
 const A=memo.get(k1)||memo.set(k1,{p:[],x:null}).get(k1),C=memo.get(k2)||memo.set(k2,{p:[],x:null}).get(k2),LO=rg(-5,15,1),RF=[-26,-22,-18,-14,-11,-9,-7,-5,-4,-3,-2,-1,0,1].map(v=>v+S.plo);
 const base=opt();
 const draw=()=>{
  const cur=C.p.length>1?M.twoTone(C.p,50):null,nar=$('mx-p1').clientWidth<460,g=A.p.filter(q=>q.ok);
  plot('mx-p1',{x:[-5,15],y:[2,14],xt:rg(-5,15,5),yt:rg(2,14,2),xl:'กำลัง LO · LO power (dBm)',yl:'Conversion loss (dB)',s:[{c:'mx1',p:g.map(q=>[q.plo,q.cl])}],over:(X,Y,t,b,l,r)=>`<path class="mxl" d="M${l} ${Y(3.92)}H${r}"/><text class="mxt" x="${r-4}" y="${Y(3.92)+17}" text-anchor="end">${nar?'3.9 dB':'สวิตช์อุดมคติ · ideal switch 3.9 dB'}</text>`+(cur&&cur.cl<15?`<circle class="dot r" cx="${X(S.plo)}" cy="${Y(cur.cl)}" r="7"/>`:'')});
  const done=C.p.length===RF.length,okC=C.p.every(q=>q.ok);
  /* P1dB, single tone, relative to the small-signal gain */
  const out=C.p.map(q=>[q.prf,M.dbm(q.y[0]**2+q.y[1]**2,50)]);let p1=null;if(cur)for(let i=1;i<out.length&&p1===null;i++){const e=j=>out[j][0]-out[j][1]-cur.cl,a=e(i-1),b=e(i);if(b>=1&&a<1)p1=out[i-1][0]+(1-a)/(b-a)*(out[i][0]-out[i-1][0])}
  const x0=S.plo-30,x1=Math.max(S.plo+8,cur&&done?Math.min(S.plo+22,Math.ceil(cur.iip3)+4):0),im=cur&&done?rg(x0,cur.max,.5).map(q=>[q,cur.at(q).i]):[],xt=rg(Math.ceil(x0/10)*10,x1,10),L3=cur?q=>3*q-2*cur.iip3-cur.cl:null,y1=Math.max(10,cur?Math.ceil((cur.iip3-cur.cl+4)/10)*10:10);
  plot('mx-p2',{x:[x0,x1],y:[-100,y1],xt,yt:rg(-100,y1,20),xl:'กำลัง RF · RF power, per tone (dBm)',yl:'IF (dBm)',s:cur&&done?[{c:'mx3',p:[[x0,x0-cur.cl],[x1,x1-cur.cl]]},{c:'mx3',p:[[x0,L3(x0)],[x1,L3(x1)]]},{c:'mx1',p:[[x0,x0-cur.cl],...out]},{c:'mx2',p:im}]:[{c:'mx1',p:out}],
   over:(X,Y)=>!cur||!done?'':(p1!==null?`<circle class="dot c" cx="${X(p1)}" cy="${Y(p1-cur.cl-1)}" r="7"/><text class="mxt" x="${X(p1)+10}" y="${Y(p1-cur.cl-1)+20}">P1dB</text>`:'')+(cur.iip3<=x1?`<circle class="dot" cx="${X(cur.iip3)}" cy="${Y(cur.iip3-cur.cl)}" r="7"/><text class="mxt" x="${X(cur.iip3)-10}" y="${Y(cur.iip3-cur.cl)-10}" text-anchor="end">IP3</text>`:'')});
  $('mx-pk').innerHTML=key('mx1','Conversion loss')+kb('mxb2','LO ที่ตั้งไว้ · your LO power')+(A.p.length<LO.length?'<span>กำลังคำนวณ… · calculating…</span>':'');
  $('mx-pk2').innerHTML=key('mx1','IF, หนึ่งโทน · one tone')+key('mx2','IM3, สองโทน · two tones')+key('mx3','เส้นตรงต่อออกไป · straight-line extension');
  const best=A.p.length===LO.length&&g.length?g.reduce((a,b)=>b.cl<a.cl?b:a):null,flat=best?g.find(q=>q.cl<=best.cl+.5):null,w='…';
  const v=$('mx-v4');v.className='verdict '+(!done||!best?'mxn':!okC?'bad':cur.cl<=7?'ok':'bad');
  v.innerHTML=!done||!best?'กำลังคำนวณ harmonic balance… · Running harmonic balance…':!okC?'บางจุดคำนวณไม่ลู่เข้า · Some points did not converge. Change the LO power or the match a little.'
   :S.plo<flat.plo-.01?`LO ยังอ่อนไป · More LO helps: loss is within 0.5 dB of its best from ${neg(flat.plo)} dBm`:`LO พอแล้ว · Enough LO: loss is within 0.5 dB of its best from ${neg(flat.plo)} dBm${cur.cl>7?', but it is above 7 dB. Tune the match in step 3':''}`;
  readouts($('mx-r4'),[[cur?db1(cur.cl,2):w,'Conversion loss','small signal'],[done?(p1===null?`> ${neg(n(S.plo+1,0))} dBm`:neg(n(p1,1))+' dBm'):w,'Input P1dB',done&&p1!==null?`${n(Math.abs(S.plo-p1),1)} dB ${p1<S.plo?'below':'above'} the LO`:'one tone'],[done?neg(n(cur.iip3,1))+' dBm':w,'IIP3','per tone, small signal'],[done?neg(n(cur.iip3-cur.cl,1))+' dBm':w,'OIP3','at the IF output']]);
 };
 draw();
 (async()=>{
  const wait=()=>new Promise(r=>setTimeout(r,0));let t=performance.now();
  const go=async()=>{if(performance.now()-t>60){draw();await wait();t=performance.now()}return me===job&&visible()};
  while(C.p.length<RF.length){if(!await go())return;const q=RF[C.p.length],r=M.point(base,q,C.x,q<S.plo-10?3:5);C.x=r.x;delete r.x;C.p.push(r)}
  draw();
  while(A.p.length<LO.length){if(!await go())return;const plo=LO[A.p.length],r=M.point({...base,plo},-40,A.x,1);A.x=r.ok?r.x:null;A.p.push({plo,cl:-40-M.dbm(r.y[0]**2+r.y[1]**2,50),ok:r.ok})}
  if(me===job&&visible())draw();
 })();
}

/* ---------- main ---------- */
const FI=['fr','fi','bw','ir','fc'],SL=['plo','k','prf','d','l','mis'],SE=['side','dd','lo','ms'];
const eid=k=>'mx-'+({ms:'sub'}[k]||k);
function ui(){
 job++;
 for(const b of $('mx-seg').children)b.setAttribute('aria-pressed',b.dataset.p===S.sub);
 for(const e of document.querySelectorAll('#mix [data-q]'))e.hidden=!e.dataset.q.split(' ').includes(S.sub);
 const u={plo:' dBm',k:'',prf:' dBm',d:'°',l:'°',mis:' mV'};for(const k of SL)$(eid(k)+'v').textContent=neg(S[k])+u[k];
 const D=M.DIODE[S.dd],ok=fOk();
 $('mx-fn').innerHTML=ok?`f<sub>LO</sub> = ${fq(fl())} · ค่าเริ่มต้นเป็นค่าตัวอย่าง · sample values`:`<span style="color:var(--red)">${S.fi/1e3>.3*S.fr?'IF ต้องไม่เกิน 30% ของ RF · Keep the IF below 30% of the RF':`f<sub>c</sub> ของ LPF ต้องอยู่ระหว่าง ${S.fi} และ ${n(600*S.fr,0)} MHz · Set the low-pass f<sub>c</sub> (step 3) between these`}</span>`;
 $('mx-dn').innerHTML=`I<sub>s</sub> = ${D.is.toExponential(1).replace('e-','×10<sup>−')}</sup> A · R<sub>s</sub> = ${D.rs} Ω · n = ${D.n} · C<sub>j0</sub> = ${D.cj} pF · BV = ${D.bv} V`;
 save('mw17',S);
 if(S.fi/1e3>.3*S.fr||(!ok&&(S.sub==='bal'||S.sub==='perf')))return;
 ({plan,hb,bal,perf})[S.sub]();
}
let raf=0;const soon=()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;ui()})};
function fill(){for(const k of [...FI,...SL,...SE]){const e=$(eid(k));e.value=S[k];e.removeAttribute('aria-invalid')}$('mx-st').checked=S.st}
$('mx-seg').addEventListener('click',e=>{const b=e.target.closest('button');if(b){S.sub=b.dataset.p;ui()}});
for(const k of FI)$(eid(k)).addEventListener('input',e=>{const v=parseFloat(e.target.value),[a,b]=LIM[k];if(!(v>=a&&v<=b)){e.target.setAttribute('aria-invalid','true');return}e.target.removeAttribute('aria-invalid');
 S[k]=v;if(k==='fi'&&S.fc<1.5*v){S.fc=Math.min(3000,Math.round(2*v));$('mx-fc').value=S.fc;$('mx-fc').removeAttribute('aria-invalid')}soon()});
for(const k of SL)$(eid(k)).addEventListener('input',e=>{S[k]=+e.target.value;soon()});
for(const k of SE)$(eid(k)).addEventListener('change',e=>{S[k]=k==='dd'||k==='ms'?e.target.value:+e.target.value;ui()});
$('mx-st').addEventListener('change',e=>{S.st=e.target.checked;ui()});
$('mx-i0').addEventListener('click',()=>{it=0;ui()});$('mx-i1').addEventListener('click',()=>{it++;ui()});$('mx-i2').addEventListener('click',()=>{it=1e9;ui()});
$('mx-un').addEventListener('click',()=>{S.d=S.l=0;fill();ui()});
$('mx-au').addEventListener('click',()=>{if(!fOk())return;const b=$('mx-au'),t=b.textContent;b.disabled=true;b.textContent='กำลังหา… · Tuning…';setTimeout(()=>{const o=opt();const r=M.tune(geo(),{D:o.D,mis:S.mis,lo:S.lo,plo:S.plo});S.d=r.d;S.l=r.l;b.disabled=false;b.textContent=t;fill();ui()},30)});
fill();
let w=0;new ResizeObserver(()=>{const c=$('mix').clientWidth;if(c&&c!==w){const first=!w;w=c;if(!first)ui()}}).observe($('mix'));
return ui;
}
