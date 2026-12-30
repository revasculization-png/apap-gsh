'use strict';
const HZ=200, BASE=6.25;
function schedule(p){
  let time=Math.round(p.start*HZ)
  return p.phases.map(([multiple,h])=>{
    let start=time;time+=Math.round(h*HZ)
    return {start,end:time,rate:multiple*BASE}
  })
}
function simulate(p,noNac=false){
  const t0=p.mode?4:0,k=Math.LN2/p.h,a=Math.LN2/p.a,V=p.w*p.v,
    mass=p.mode?p.c*V:p.d*p.w, oral=!p.mode&&!p.instant,
    limit=p.g*(1-p.cut/100),phases=noNac?[]:schedule(p)
  let G=p.g*p.init/100,previousN=0,burden=0,dose=0,min=G,tm=t0,hit=G<=limit+1e-10?t0:null,rows=[]
  const rate=i=>phases.find(z=>i>=z.start&&i<z.end)?.rate||0
  for(let i=t0*HZ;i<=48*HZ;i++){
    const t=i/HZ,dt=t-t0,u=mass*Math.exp(-k*dt),gut=oral?mass*Math.exp(-a*dt):0,
      A=oral?(k===a?u*k*dt:a*(u-gut)/(a-k)):u,
      E=Math.max(0,mass-gut-A),N=E*p.f/15116,
      R=k*A*p.f/15116,old=G
    if(i>t0*HZ){
      const r=rate(i-1),add=(p.b*(p.g-G)+r*p.w*p.eff/16320)/HZ,
        available=G+add-(N-previousN)
      burden+=Math.max(0,-available)
      G=Math.max(0,Math.min(p.g,available))
      dose+=r/HZ
      if(hit===null&&G<=limit)hit=(i-1+(old-limit)/(old-G))/HZ
      if(G<min){min=G;tm=t}
    }
    const nac=rate(i),endogenous=p.b*(p.g-G),extra=nac*p.w*p.eff/16320
    rows[i]={t,A,gut,E,N,G,y:G/p.g*100,C:A/V,R,burden,nac,dose,endogenous,extra,total:extra+endogenous}
    previousN=N
  }
  return {p,t0,rows,phases,hit,min,tm,limit}
}
