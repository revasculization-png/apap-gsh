'use strict'
const $=id=>document.getElementById(id),fmt=(x,n=2)=>x.toFixed(n),cfg=[
['w','體重 kg',20,150,1,70,'pk'],['d','攝入 APAP mg/kg',0,1000,.01,150,'pk'],['c','第 4 小時 APAP µg/mL',0,1500,.1,300,'pk'],['v','Vd L/kg',.2,2,.01,1,'pk'],['f','轉為 NAPQI 的比例 f (%)',0,50,.01,10,'pk'],['h','消除半衰期 h',1,16,.1,4,'pk'],['a','吸收半衰期 h',.1,6,.1,.5,'ka'],['g','最大 GSH 存量 mmol',1,15,.1,6,'pool'],['init','起始剩餘比例 %',0,100,.1,100,'pool'],['cut','消耗門檻 %',1,100,.1,70,'pool'],['b','內生恢復常數 /h',0,.5,.001,0,'pool'],['start','攝入後開始輸注 h',0,48,.05,4,'nacTime'],['eff','NAC 假設有效比例 %',0,100,.1,5,'yieldBox']]
let mode=0,span=24,model,ref,base,frame,playing=false,plots=[],preset='base'
const set=(id,x)=>{$(id+'s').value=x;$(id).value=$(id+'s').value}
function dirty(){preset='';$('message').textContent=''}
for(const [id,title,lo,hi,step,val,box] of cfg){
const div=document.createElement('div');div.className='control';div.id=id+'Box'
const attr=' min="'+lo+'" max="'+hi+'" step="'+step+'" value="'+val+'"'
div.innerHTML='<div class="flex"><label for="'+id+'">'+title+'</label><input type="number" id="'+id+'"'+attr+'></div><input type="range" aria-label="'+title+'" id="'+id+'s"'+attr+'>'
$(box).append(div)
let n=$(id),s=$(id+'s')
s.oninput=()=>{n.value=s.value;dirty();update()}
n.oninput=()=>{if(n.value!==''&&n.validity.valid){s.value=n.value;dirty();update()}}
n.onchange=()=>{set(id,n.value===''?s.value:n.value);dirty();update()}
}
for(let j=0;j<3;j++){
$('phaseRows').insertAdjacentHTML('beforeend','<div class="ph" id="phase'+j+'"><span>'+['首段','第二段','末段'][j]+'</span><input aria-label="第'+(j+1)+'段倍率" type="number" id="m'+j+'" min="0" max="32" step="1"><span id="rate'+j+'"></span><input aria-label="第'+(j+1)+'段時長" type="number" id="l'+j+'" min="0" max="48" step=".05"></div>')
$('phase'+j).insertAdjacentHTML('beforeend','<input type="range" aria-label="第'+(j+1)+'段倍率滑桿" min="0" max="32" step="1" id="mult'+j+'" style="grid-column:1/-1;margin:0">')
$('mult'+j).oninput=()=>{$('m'+j).value=$('mult'+j).value;$('m'+j).oninput()}
for(let id of ['m'+j,'l'+j]){
let n=$(id)
n.oninput=()=>{if(n.validity.valid&&n.value!==''){if($('protocol').value!=='single')$('protocol').value='custom';dirty();update()}}
n.onchange=()=>{n.value=fmt(Math.min(+n.max,Math.max(0,Math.round((+n.value||0)/n.step)*n.step)),id[0]==='m'?0:2);n.oninput()}
}}
function protocol(x){
$('protocol').value=x
let steps=x==='single'?[[1,16],[0,0],[0,0]]:[[24,1],[2,4],[+x||1,16]]
if(x==='custom'&&!+$('l1').value&&!+$('l2').value)steps=[[24,1],[2,4],[1,16]];else if(x==='custom')return;steps.forEach(([m,h],i)=>{$('m'+i).value=m;$('l'+i).value=h})
}
function switchMode(x){
mode=x
$('start').min=$('starts').min=$('time').min=x*4
if(+$('starts').value<4&&x)set('start',4)
$('start').value=$('starts').value
$('time').value=4
}
function loadCase(x){
stop();preset=x
cfg.forEach(entry=>set(entry[0],entry[5]));$('abs').selectedIndex=0
switchMode(+(x==='hend'||x==='max'))
if(mode){set('v',.9);set('init',0);set('f',x==='max'?50:25);set('eff',100);protocol('off')}
else if(x==='rum'){set('d',227.14);set('f',4);$('abs').selectedIndex=1;protocol('off')}
else protocol('single')
$('message').textContent=mode?'Hendrickson 延伸情境：從 C₄ = 300 µg/mL 起算，不計既有 GSH。預設先看無 NAC 負荷，切換輸注時以 1:1 理論上限試算。':x==='rum'?'Rumack 延伸情境：70 kg、約 15.9 g、f = 4%。這是總量估計，接近門檻時，達標時間對劑量四捨五入非常敏感。':''
update()
}
function params(){
let p=Object.fromEntries(cfg.map(([id])=>[id,+$(id+'s').value]))
p.mode=mode;p.instant=$('abs').selectedIndex===1;p.proto=$('protocol').value
p.phases=[]
for(let i=0;i<3;i++){
let m=+$('m'+i).value,h=+$('l'+i).value
$('rate'+i).textContent=fmt(BASE*m);$('mult'+i).value=m
$('phase'+i).hidden=i>0&&p.proto==='single'
if(p.proto!=='off'&&!$('phase'+i).hidden)p.phases.push([m,h])
}
return p
}
function desc(p){return [p.mode?'C₄ '+p.c+' µg/mL':p.d+' mg/kg · '+(p.instant?'瞬吸':'吸收半衰期 '+p.a+' h'),p.w+' kg','Vd '+p.v+' L/kg','f '+p.f+'%','消除半衰期 '+p.h+' h','GSH '+p.g+' mmol × '+p.init+'%','門檻 '+p.cut+'%','恢復 '+p.b+'/h',p.phases.length?'NAC '+p.start+' h 起 '+p.phases.map(([m,h])=>m+'× '+h+'h').join(' → ')+'，有效 '+p.eff+'%':'無 NAC'].join(' · ')}
function hit(m){return m.hit===null?'48 h 未達':m.hit===m.t0?'起始已達':fmt(m.hit)+' h'}
function row(m,t){return m?.rows[Math.round(t*HZ)]}
function update(){
const p=params()
model=simulate(p);base=simulate(p,true)
$('fromD').classList.toggle('active',!mode);$('fromC').classList.toggle('active',!!mode)
for(let bt of document.querySelectorAll('[data-case]'))bt.classList.toggle('active',bt.dataset.case===preset)
$('dBox').hidden=$('absLabel').hidden=!!mode;$('ka').hidden=mode||p.instant;$('cBox').hidden=!mode
$('pkNote').textContent=mode?'第 4 小時體內量 '+fmt(p.w*p.v*p.c/1000)+' g。假設此後不再吸收，0–4 h 不回推。':'總劑量 '+fmt(p.d*p.w/1000)+' g · 模擬 C₄ '+fmt(row(model,4).C,1)+' µg/mL'
$('poolNote').textContent='起始 '+fmt(p.g*p.init/100)+' mmol · 門檻 '+fmt(model.limit)+' mmol。最大存量獨立設定，恢復常數 0 表示無內生淨補充。'
$('schedule').hidden=!p.phases.length
$('plan').textContent='全程 '+fmt(p.phases.reduce((s,[m,h])=>s+BASE*m*h,0))+' mg/kg，預計於 '+fmt(p.start+p.phases.reduce((s,[m,h])=>s+h,0))+' h 結束。時長設為 0 可略過該段。'
draw()
}
const green='#007c70',orange='#b84619',blue='#295dc0',purple='#8058ad',grey='#667785',gold='#a76d11'
function plot(id,lines,scale,marks,log=false){
const box=$(id+'plot'),W=Math.max(260,box.clientWidth),L=47,R=W-19,T=16,B=id==='g'?248:206,
 X=t=>L+(R-L)*t/span,Y=v=>B-(B-T)*(log?Math.log10(Math.max(v,1))/Math.log10(scale):v/scale)
let s='<svg viewBox="0 0 '+W+' '+(B+33)+'" role="img" aria-label="'+({g:'GSH 剩餘量',r:'生成和供應速率',c:'APAP 對數濃度'})[id]+'"><defs><clipPath id="clip'+id+'"><rect x="'+L+'" y="'+(T-2)+'" width="'+(R-L)+'" height="'+(B-T+4)+'"/></clipPath></defs>'
const label=(x,y,t,anchor='middle')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" fill="#536c7a" font-size="12">'+t+'</text>'
function rect(x,w,color){s+='<rect x="'+x+'" width="'+w+'" y="'+T+'" height="'+(B-T)+'" fill="'+color+'"/>'}
if(mode){rect(L,X(4)-L,'#f1f3f4');if(W>520&&span<48)s+=label(X(2),B-12,'未模擬')}
for(let z of model.phases)if(z.rate>0&&z.start<span*HZ)rect(X(z.start/HZ),X(Math.min(z.end/HZ,span))-X(z.start/HZ),'#eaf1ff')
for(let y of marks)s+=label(L-7,Y(y)+4,Number(fmt(y,3))+(id==='g'&&!$('units').selectedIndex?'%':''),'end')+'<path d="M'+L+' '+Y(y)+'H'+R+'" stroke="#d9e6e8"/>'
for(let t=0;t<=span;t+=span===48?(W<480?12:8):span===12&&W>440?2:4)s+=label(X(t),B+22,t+'h')
for(let t of [4,8])s+='<path d="M'+X(t)+' '+T+'V'+B+'" stroke="#a9b8bf" stroke-dasharray="4 4"/>'
s+='<g clip-path="url(#clip'+id+')">'
let keys=''
for(let [name,color,m,field,dash] of lines){
let d='',pen=false
for(let i=m.t0*HZ;i<=span*HZ;i+=4){
const q=m.rows[i],v=typeof field==='function'?field(q):q[field]
if(v==null||log&&v<1){pen=false;continue}
d+=(pen?'L':'M')+fmt(X(q.t),1)+' '+fmt(Y(v),1);pen=true
}
s+='<path d="'+d+'" fill="none" stroke="'+color+'" stroke-linejoin="round" stroke-width="'+(dash?1.8:2.6)+'" stroke-dasharray="'+(dash||'none')+'"/>'
keys+='<span><i style="border-top:3px '+(dash?'dashed':'solid')+' '+color+'"></i>'+name+'</span>'
}
if(id==='g'&&model.hit!==null&&model.hit>model.t0&&model.hit<=span)s+='<circle cx="'+X(model.hit)+'" cy="'+Y($('units').selectedIndex?model.limit:100-model.p.cut)+'" r="5" fill="'+orange+'" stroke="white"/>'
s+='</g><g id="'+id+'cursor"></g></svg>'
box.innerHTML=s;$(id+'key').innerHTML=keys
plots.push(t=>{let q=row(model,t),v=q[{g:$('units').selectedIndex?'G':'y',c:'C',r:'R'}[id]]
$(id+'cursor').innerHTML='<path d="M'+X(t)+' 16V'+B+'" stroke="#163847"/>'+(log&&v<1?'':'<circle cx="'+X(t)+'" cy="'+Y(v)+'" r="4.5" fill="#15384b" stroke="white" stroke-width="1.5"/>')})
function seek(e){let b=box.getBoundingClientRect();jump(((e.clientX-b.left)*W/b.width-L)*span/(R-L))}
box.onpointermove=e=>{if(!playing&&e.pointerType==='mouse')seek(e)}
box.onpointerdown=seek
}
function draw(){
let p=model.p,unit=$('units').selectedIndex,field=unit?'G':'y',top=unit?Math.max(p.g,ref?.p.g||0):100,end=row(model,span)
plots=[]
$('metrics').innerHTML=[['首次消耗 '+p.cut+'%',hit(model)],['4 h 剩餘',fmt(row(model,4).y,1)+'%'],['8 h 剩餘',fmt(row(model,8).y,1)+'%'],[span+' h 未中和量',fmt(end.burden)+' mmol']].map(([l,v])=>'<div><small>'+l+'</small><b>'+v+'</b></div>').join('')
$('pin').textContent=ref?'移除比較':'保留曲線比較'
$('saved').hidden=!ref
if(ref)$('saved').textContent='紫色虛線 · '+desc(ref.p)+' · '+hit(ref)
Array.from($('period').children).forEach(b=>b.classList.toggle('active',parseInt(b.textContent)===span))
$('time').max=span
let g=[['門檻 '+fmt(model.limit)+' mmol',orange,model,()=>unit?model.limit:100-p.cut,'6 4']]
if($('baseline').checked&&p.phases.length)g.push(['無 NAC',grey,base,field,'4 4'])
if(ref)g.push(['保留組',purple,ref,field,'8 4'])
g.push(['目前 GSH',green,model,field]);plot('g',g,top,[0,.25,.5,.75,1].map(z=>z*top))
let rates=[['NAPQI 生成',orange,model,'R'],['內生恢復',gold,model,'endogenous','3 4'],['NAC 額外供應',blue,model,'extra','6 4']]
if(ref)rates.push(['保留組總供應',purple,ref,'total','8 4'])
rates.push(['總供應',green,model,'total'])
let max=.01
for(let [,,,f] of rates)for(let m of [model,...(ref?[ref]:[])])for(let i=m.t0*HZ;i<=span*HZ;i++)if(m===model||f==='total')max=Math.max(max,m.rows[i][f])
max=Number((max*1.06).toPrecision(3))
rates.unshift(rates.pop())
plot('r',rates,max,[0,.25,.5,.75,1].map(z=>z*max))
let c=[150,200,300,450,600].map((v,i)=>[v+' 線',[blue,grey,orange,gold,'#9f486b'][i],model,q=>q.t<4||q.t>24?null:v*2**((4-q.t)/4),'5 4'])
if(ref)c.push(['保留組',purple,ref,'C','8 4'])
c.push(['APAP',green,model,'C'])
let hi=1000
for(let m of [model,...(ref?[ref]:[])])for(let i=m.t0*HZ;i<=span*HZ;i++)if(m.rows[i].C>1000)hi=10000
plot('c',c,hi,hi===1000?[1,3,10,30,100,300,1000]:[1,10,100,1000,10000],true)
let n48=row(model,8).N-row(model,4).N
$('mean').textContent='4–8 h 平均 NAPQI 生成 '+fmt(n48/4,3)+' mmol/hr，按 1:1 莫耳比相當於 NAC '+fmt(n48/4*163.2/p.w)+' mg/kg/hr。此為化學計量對照，未套用有效比例，並非建議劑量。'
let nadir=row(model,model.t0)
for(let i=model.t0*HZ;i<=span*HZ;i++)if(model.rows[i].G<nadir.G)nadir=model.rows[i]
$('note').textContent='藍底為 NAC 輸注時段。圖示期間最低 GSH '+fmt(nadir.G)+' mmol（'+fmt(nadir.t)+' h）。'+(model.hit===model.t0?'起始已達門檻，無法判斷先前何時跨過。':'')+(mode?'未中和量自 4 h 起累計。':'')+($('baseline').checked&&p.phases.length?'無 NAC 時首次達門檻：'+hit(base)+'。':'')
$('balance').innerHTML=[[0,4],[4,8],[8,span],[model.t0,span]].map(([a,b])=>{let l=row(model,a),r=row(model,b);return '<tr><td>'+a+'–'+b+' h</td>'+(l?[(r.E-l.E)/1000,r.N-l.N,l.G-r.G,r.G,r.burden-l.burden].map(v=>'<td>'+fmt(v)+'</td>').join(''):'<td colspan="5">未模擬，起始 GSH 由第 4 小時設定</td>')+'</tr>'}).join('')
cursor()
}
function cursor(){
let t=+$('time').value,q=row(model,t),r=row(ref,t)
plots.forEach(fn=>fn(t))
$('live').innerHTML='<strong>'+fmt(t)+' h</strong><span>剩餘 '+fmt(q.G)+' mmol</span><span>消耗 '+fmt(100-q.y,1)+'%</span><span>NAC '+fmt(q.nac)+' mg/kg/hr</span>'+(r?'<span>保留組 '+fmt(r.y,1)+'%</span>':'')
$('rlive').innerHTML=[fmt(t)+' h','生成 '+fmt(q.R,3),'內生 '+fmt(q.endogenous,3),'NAC '+fmt(q.extra,3),'總供應 '+fmt(q.total,3),'累積未中和 '+fmt(q.burden,3)+' mmol'].map(x=>'<span>'+x+'</span>').join('')
$('clive').innerHTML=[fmt(t)+' h','APAP '+fmt(q.C)+' µg/mL','累積 NAPQI '+fmt(q.N)+' mmol','累積 NAC '+fmt(q.dose)+' mg/kg'].map(x=>'<span>'+x+'</span>').join('')
}
function stop(){cancelAnimationFrame(frame);playing=false;$('play').textContent='▶ 播放'}
function jump(t){stop();$('time').value=t;cursor()}
$('time').oninput=()=>jump($('time').value)
$('play').onclick=()=>{if(playing)return stop();let t=+$('time').value;if(t>=span)t=model.t0
let t0=performance.now();playing=true;$('play').textContent='Ⅱ 暫停'
function tick(now){let v=t+Math.max(0,now-t0)*span/18000;$('time').value=v;cursor();if(v>=span)stop();else frame=requestAnimationFrame(tick)}
frame=requestAnimationFrame(tick)}
$('four').onclick=()=>jump(4);$('eight').onclick=()=>jump(8)
$('fromD').onclick=()=>{stop();dirty();switchMode(0);update()}
$('fromC').onclick=()=>{stop();dirty();switchMode(1);update()}
$('abs').onchange=()=>{dirty();update()}
$('protocol').onchange=()=>{dirty();protocol($('protocol').value);update()}
$('pin').onclick=()=>{ref=ref?null:model;draw()}
$('units').onchange=$('baseline').onchange=draw
$('reset').onclick=()=>{ref=null;span=24;$('units').selectedIndex=0;$('baseline').checked=true;loadCase('base')}
for(let b of document.querySelectorAll('[data-case]'))b.onclick=()=>loadCase(b.dataset.case)
for(let b of $('period').children)b.onclick=()=>{stop();span=parseInt(b.textContent);draw()}
$('csv').onclick=()=>{
let lines=['scenario,time_h,APAP_ug_mL,GI_mg,body_mg,eliminated_mg,NAPQI_mmol_h,NAPQI_cumulative_mmol,GSH_mmol,GSH_remaining_pct,GSH_endo_mmol_h,GSH_NAC_mmol_h,GSH_total_mmol_h,unneutralized_cumulative_mmol,NAC_mg_kg_hr,NAC_multiplier,NAC_cumulative_mg_kg,start_h,weight_kg,dose_mg_kg,C4_input,vd_L_kg,f_pct,elim_half_h,abs_half_h,GSH_max_mmol,initial_pct,threshold_pct,recovery_per_h,NAC_eff_pct,NAC_start_h,NAC_phases_multiplier_x_hours']
for(let [name,m] of [['current',model],['saved',ref],['without_NAC',$('baseline').checked&&model.p.phases.length?base:null]]){
if(!m)continue
let p=m.p
for(let i=m.t0*HZ;i<=span*HZ;i+=10){let q=m.rows[i];lines.push([name,q.t,...[q.C,q.gut,q.A,q.E,q.R,q.N,q.G,q.y,q.endogenous,q.extra,q.total,q.burden,q.nac,q.nac/BASE,q.dose].map(v=>fmt(v,6)),m.t0,p.w,p.mode?'':p.d,p.mode?p.c:'',p.v,p.f,p.h,p.mode?'':p.instant?0:p.a,p.g,p.init,p.cut,p.b,p.eff,p.start,m===base?'':p.phases.map(l=>l.join('x')).join('|')].join(','))}}
let link=document.createElement('a');link.href=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/csv'}));link.download='GSH-'+span+'h.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1500)}
loadCase('base');window.onresize=draw
