/* Presenter mode: combine the six unit files, check them, and fill last month's presentation. */
(()=>{
const A=window.AUDIT;if(!A)return;
const {compute,gaps,delay,late,mins,UNITS,OT_CLASSES,SCOPIES,RESOURCES,MN,mLabel,esc,toast,dialog,saveFile,fmtD,fmtT,rupee,ym}=A;
const $=s=>document.querySelector(s);
const PK='sal.pres';
let P=null;try{P=JSON.parse(localStorage.getItem(PK))}catch(e){}
if(!P)P={month:A.today().slice(0,7),units:{}};
const saveP=()=>{try{localStorage.setItem(PK,JSON.stringify(P))}catch(e){toast('Phone storage is full: unit files are kept only until you close the app')}};
let tpl=null,tplFile=null,tplInfo=null,photos={},result=null,busy='';
UNITS.forEach(u=>photos[u]={dis:[],who:[]});

/* ---------- numbers per unit ---------- */
P.manual=P.manual||{};
let manualU=null;const openSecs=new Set(['Morbidity']);
const RU=u=>P.units[u]?compute(P.month,P.units[u]):P.manual[u]?manualR(P.manual[u]):null;
const has=u=>!!(P.units[u]||P.manual[u]);

/* ---------- manual entry (for units that don't use the app) ---------- */
const MORB_T=A.MORB;
const blankM=()=>({scopy:{},ot:{},minor:{},gw:{},opd:{},res:{},morb:[],pan:[],ca:[],pkg:{}});
const nv=v=>+v||0;
function manualR(m){
  const r={manual:true,morb:{},morbNote:{},scopy:{},ot:{},res:{},pkg:{},pan:[],ca:[],dis:[],gaps:[]};
  (m.morb||[]).filter(x=>x.t&&nv(x.n)).forEach(x=>{r.morb[x.t]=Array(nv(x.n)).fill({});if(x.g)r.morbNote[x.t]=x.g});
  SCOPIES.forEach(k=>r.scopy[k]={ip:0,op:0,total:nv(m.scopy[k])});
  OT_CLASSES.forEach(k=>r.ot[k]=nv(m.ot[k]));r.otTotal=OT_CLASSES.reduce((a,k)=>a+r.ot[k],0);r.otUnclassified=0;
  r.minor={ip:nv(m.minor.ip),op:nv(m.minor.op)};
  r.gwAdm=nv(m.gw.adm);r.gwOt=nv(m.gw.ot);r.srpE=nv(m.gw.srpE);r.srpD=nv(m.gw.srpD);
  r.opdDays=nv(m.opd.days);r.opdPts=nv(m.opd.pts);r.adm=nv(m.opd.adm);
  RESOURCES.forEach(k=>r.res[k]=nv(m.res[k]));
  r.pan=(m.pan||[]).filter(x=>x.ip||x.dx).map(x=>({ip:x.ip,panT:x.dx,dx:x.dx,panA:x.a,panAb:x.ab}));
  r.ca=(m.ca||[]).filter(x=>x.dx||x.p).map(x=>({dx:x.dx,caP:x.p,caY:x.y,caS:x.s}));
  A.PACKAGES.slice(1).forEach(k=>{r.pkg[k]=String(m.pkg[k]||'').split('\n').map(l=>l.trim()).filter(Boolean).map(l=>{
    const amt=(l.match(/^[^(]*?([\d,]+)/)||[])[1],note=(l.match(/\((.*)\)/)||[])[1]||l.replace(/^[^(]*?[\d,]+/,'').replace(/^[\s\-–:]+/,'').trim();
    return {p:{bill:amt?amt.replace(/,/g,''):'',billN:note||''}}})});
  return r;
}
function manualView(u){
  const m=P.manual[u]=P.manual[u]||blankM();
  const num=(path,label)=>{const [a,b]=path.split('.');return `<label class="f">${esc(label)}<input type="number" inputmode="numeric" min="0" data-m="${esc(path)}" value="${esc(m[a][b]??'')}"></label>`};
  const sec=(t,inner)=>`<details class="sub-item" data-sec="${t}" ${openSecs.has(t)?'open':''}><summary><b>${t}</b></summary><div style="margin-top:8px">${inner}</div></details>`;
  const rows=(key,fields)=>`${(m[key]||[]).map((x,i)=>`<div class="grid" style="margin:6px 0">${fields.map(([f,l,opts])=>opts?`<label class="f">${l}<select data-r="${key}.${i}.${f}">${opts.map(o=>`<option ${o===(x[f]||'')?'selected':''}>${esc(o)}</option>`).join('')}</select></label>`:`<label class="f">${l}<input data-r="${key}.${i}.${f}" value="${esc(x[f]||'')}"></label>`).join('')}<button class="sm dan" style="align-self:end;justify-self:start" data-rdel="${key}.${i}">Remove</button></div>`).join('')}<button class="sm" data-radd="${key}">+ Add</button>`;
  return `<div class="row"><button id="mBack">← Presenter</button><h2 class="grow" style="margin:0">Unit ${u} · enter manually</h2></div>
  <p class="note">For a unit that gave paper sheets instead of an app file. Type the counts from their sheet; leave blank for zero. Saves as you type. For morbidity grades, write them as they should appear, e.g. (Clavien Dindo Grade II, Southampton Grade IIIB).</p>
  ${sec('Morbidity',rows('morb',[['t','Type',['',...MORB_T]],['n','Number'],['g','Grades / details (optional)']]),true)}
  ${sec('Endoscopies',`<div class="grid">${SCOPIES.map(k=>num('scopy.'+k,k)).join('')}</div>`)}
  ${sec('OT cases by classification',`<div class="grid">${OT_CLASSES.map(k=>num('ot.'+k,k)).join('')}</div>`)}
  ${sec('Minor cases, general ward &amp; OPD',`<div class="grid">${num('minor.ip','Minor – IP patients')}${num('minor.op','Minor – OPD patients')}${num('gw.adm','General ward cases (admissions)')}${num('gw.ot','OT cases (general ward)')}${num('gw.srpE','Eligible for SRP')}${num('gw.srpD','SRP done')}${num('opd.days','OPD days')}${num('opd.pts','OPD patients')}${num('opd.adm','Total admissions')}</div>`)}
  ${sec('New resources',`<div class="grid">${RESOURCES.map(k=>num('res.'+k,k)).join('')}</div>`)}
  ${sec('Pancreatitis',rows('pan',[['ip','IP number'],['dx','Diagnosis'],['a','Revised Atlanta',['','Mild','Moderate','Severe']],['ab','Antibiotics used + reason']]))}
  ${sec('Lymph node yield',rows('ca',[['dx','Case'],['p','Procedure'],['y','LN yield, e.g. 5/24'],['s','Standard']]))}
  ${sec('Package costs (general ward)',`<p class="note">One patient per line: amount, then a note in brackets if needed, e.g. <b>26685 (ABARK)</b></p>${A.PACKAGES.slice(1).map(k=>`<label class="f">${esc(k)}<textarea data-pk="${esc(k)}" rows="2" placeholder="none">${esc(m.pkg[k]||'')}</textarea></label>`).join('')}`)}
  <div class="row" style="margin:14px 0"><button class="pri" id="mDone">Done</button><button class="dan" id="mDel">Delete manual data for Unit ${u}</button></div>`;
}
function bindManual(u){
  const m=P.manual[u],re=()=>A.render(),touch=()=>{m.updated=new Date().toISOString();saveP();result=null};
  document.querySelectorAll('[data-sec]').forEach(d=>d.ontoggle=()=>{d.open?openSecs.add(d.dataset.sec):openSecs.delete(d.dataset.sec)});
  $('#mBack').onclick=$('#mDone').onclick=()=>{manualU=null;re()};
  $('#mDel').onclick=()=>A.confirmBox(`Delete everything entered manually for Unit ${u}?`,()=>{delete P.manual[u];saveP();manualU=null;re()});
  document.querySelectorAll('[data-m]').forEach(i=>i.oninput=()=>{const[a,b]=i.dataset.m.split('.');m[a][b]=i.value;touch()});
  document.querySelectorAll('[data-pk]').forEach(i=>i.oninput=()=>{m.pkg[i.dataset.pk]=i.value;touch()});
  document.querySelectorAll('[data-r]').forEach(i=>i.oninput=i.onchange=()=>{const[k,n,f]=i.dataset.r.split('.');m[k][+n][f]=i.value;touch()});
  document.querySelectorAll('[data-radd]').forEach(b=>b.onclick=()=>{m[b.dataset.radd].push({});touch();re()});
  document.querySelectorAll('[data-rdel]').forEach(b=>b.onclick=()=>{const[k,n]=b.dataset.rdel.split('.');m[k].splice(+n,1);touch();re()});
}
const prevMonth=m=>{let[y,mm]=m.split('-').map(Number);mm--;if(!mm){mm=12;y--}return y+'-'+String(mm).padStart(2,'0')};

/* ---------- checks ---------- */
function checks(u){
  const D=P.units[u];if(!D)return P.manual[u]?{r:manualR(P.manual[u]),L:[['info','Entered manually by the presenter from the unit\'s sheets (no automatic checks)']]}:null;
  const m=P.month,im=d=>ym(d)===m,r=compute(m,D),L=[];
  const who=p=>`${p.name||'?'} (${p.ip||'no IP'})`;
  if(D.month!==m)L.push(['bad',`This file is for ${mLabel(D.month)}, not ${mLabel(m)}`]);
  if(!D.signedBy)L.push(['warn','Not signed off by a PG']);
  r.gaps.forEach(p=>L.push(['warn',`${who(p)}: needs ${gaps(p).join(', ')}`]));
  D.patients.forEach(p=>{
    (p.procs||[]).forEach(x=>{
      if(!x.minor&&x.who&&x.inc){const d=mins(x.inc)-mins(x.who);if(d<0&&d>-720)L.push(['bad',`${who(p)}: incision ${fmtT(x.inc)} is before WHO checklist ${fmtT(x.who)}`])}
      if(x.date&&p.doa&&x.date<p.doa)L.push(['bad',`${who(p)}: procedure on ${fmtD(x.date)} is before admission ${fmtD(p.doa)}`]);
      if(x.date&&p.discharged&&p.dod&&x.date>p.dod)L.push(['bad',`${who(p)}: procedure on ${fmtD(x.date)} is after discharge ${fmtD(p.dod)}`]);
    });
    if(p.discharged&&im(p.dod)&&late(p))L.push([p.drem?'info':'warn',`${who(p)}: T2 − T1 = ${delay(p)} min${p.drem?' (reason: '+p.drem+')':', no reason given'}`]);
  });
  const seen={};D.patients.forEach(p=>{if(p.ip&&seen[p.ip])L.push(['warn',`IP ${p.ip} appears twice in this unit (${seen[p.ip]} and ${p.name}). Readmission or duplicate?`]);seen[p.ip]=p.name});
  UNITS.forEach(v=>{if(v===u||!P.units[v])return;const ips=new Set(P.units[v].patients.map(p=>p.ip));D.patients.forEach(p=>{if(p.ip&&ips.has(p.ip))L.push(['warn',`IP ${p.ip} (${p.name}) is also in Unit ${v}'s file`])})});
  const st=D.patients.filter(p=>p.type!=='OP'&&im(p.doa));
  const stamped=st.filter(p=>p.createdAt);
  if(stamped.length){
    const ok=stamped.filter(p=>(new Date(p.createdAt)-new Date(p.doa+'T00:00'))/864e5<=2).length,pc=Math.round(ok*100/stamped.length);
    L.push([pc<60?'warn':'info',`${pc}% of admissions were entered within 2 days of admission (${ok} of ${stamped.length})`]);
  }
  return {r,L};
}
const lvlTag={bad:'Error',warn:'Check',info:'Info'};

/* ---------- view ---------- */
function view(){
  if(manualU)return manualView(manualU);
  const loaded=UNITS.filter(has);
  const C={};loaded.forEach(u=>C[u]=checks(u));
  const nIssues=u=>C[u]?C[u].L.filter(x=>x[0]!=='info').length:0;
  const sum=(f)=>loaded.reduce((a,u)=>a+f(C[u].r),0);
  const morbN=r=>Object.values(r.morb).reduce((a,x)=>a+x.length,0);
  const scN=r=>SCOPIES.reduce((a,s)=>a+r.scopy[s].total,0);
  return `
  <h2>Presenter</h2>
  <p class="note">Load each unit's month file, review the checks, then fill last month's presentation. Nothing leaves this phone.</p>
  <label class="f" style="max-width:260px">Month being presented<input type="month" id="pM" value="${esc(P.month)}"></label>

  <h3>1 · Unit files (${loaded.length} of 6)</h3>
  ${A.cloud&&A.cloud.on()?`<p><button class="pri" id="pDr" ${busy?'disabled':''}>Load all units from Drive</button></p><p class="note">Or add files sent by units that don't use Drive sync:</p>`:'<p class="note">Tip: with Drive sync on (Backup tab), all units can be loaded from Drive in one tap.</p>'}
  <label class="f">Add unit files<input type="file" id="pF" multiple accept=".json,application/json"></label>
  <table class="stack"><thead><tr><th>Unit</th><th>Status</th><th>Checks</th><th></th></tr></thead><tbody>
  ${UNITS.map(u=>{const D=P.units[u];return `<tr><td><b>${u}</b></td><td>${D?`${D.patients.length} patients · exported ${esc(new Date(D.exported).toLocaleDateString('en-IN'))}${D.signedBy?' · signed: '+esc(D.signedBy):''}`:P.manual[u]?'<span class="tag">Entered manually</span>':'<span class="tag w">Not loaded</span>'}</td>
    <td>${C[u]?(nIssues(u)?`<span class="tag w">${nIssues(u)} to check</span>`:'<span class="tag ok">OK</span>'):''}</td>
    <td>${D?`<button class="sm dan" data-rmu="${u}">Remove</button>`:`<button class="sm" data-man="${u}">${P.manual[u]?'Edit':'Enter manually'}</button>`}</td></tr>`}).join('')}
  </tbody></table>

  ${loaded.length?`<h3>2 · Checks</h3>
  ${loaded.map(u=>`<details class="sub-item"><summary><b>Unit ${u}</b> · ${nIssues(u)?nIssues(u)+' item(s) to check':'no problems found'}</summary>
    <ul>${C[u].L.map(([l,t])=>`<li><b style="color:${l==='bad'?'var(--bad)':l==='warn'?'inherit':'var(--mut)'}">${lvlTag[l]}:</b> ${esc(t)}</li>`).join('')}</ul>
    <button class="sm" data-cpu="${u}">Copy list to send to Unit ${u}</button></details>`).join('')}

  <h3>3 · Totals</h3>
  <div class="scroll"><table><thead><tr><th></th>${loaded.map(u=>`<th class="n">${u}</th>`).join('')}<th class="n">Total</th></tr></thead><tbody>
  ${[['Morbidities',morbN],['OT cases',r=>r.otTotal],['Scopies',scN],['Minor cases',r=>r.minor.ip+r.minor.op],['Admissions',r=>r.adm],['Discharges',r=>r.dis.length]].map(([l,f])=>`<tr><td>${l}</td>${loaded.map(u=>`<td class="n">${f(C[u].r)}</td>`).join('')}<td class="n"><b>${sum(f)}</b></td></tr>`).join('')}
  </tbody></table></div>`:''}

  <h3>4 · Last month's presentation</h3>
  <p class="note">Load the final presentation from last month (${esc(mLabel(prevMonth(P.month)))}). Its layout is kept exactly; only the numbers and text change, and last month's numbers become the ones in brackets.</p>
  <label class="f">Presentation file (.pptx)<input type="file" id="pT" accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"></label>
  ${tplInfo?`<p>${esc(tplInfo.name)} · ${tplInfo.slides} slides · title says <b>${esc(tplInfo.title)}</b></p>${tplInfo.warn?`<div class="warn">${esc(tplInfo.warn)}</div>`:''}`:''}

  <h3>5 · Photos of signed sheets</h3>
  <p class="note">Optional. Add each unit's photos of the signed Discharge time and WHO checklist sheets, and they replace last month's photos. A unit without new photos keeps last month's, and you are warned.</p>
  <table class="stack"><thead><tr><th>Unit</th><th>Discharge sheets</th><th>WHO checklist sheets</th></tr></thead><tbody>
  ${UNITS.map(u=>`<tr><td><b>${u}</b></td>
    <td><label class="f">${photos[u].dis.length?photos[u].dis.length+' photo(s)':'Add photos'}<input type="file" accept="image/*" multiple data-ph="${u}|dis"></label></td>
    <td><label class="f">${photos[u].who.length?photos[u].who.length+' photo(s)':'Add photos'}<input type="file" accept="image/*" multiple data-ph="${u}|who"></label></td></tr>`).join('')}
  </tbody></table>

  <h3>6 · Make the presentation</h3>
  ${loaded.length<6?`<div class="warn">Only ${loaded.length} of 6 units have data. Missing units show “?” in the tables.</div>`:''}
  <button class="pri" id="pGo" ${tpl&&loaded.length&&!busy?'':'disabled'}>${busy?esc(busy):`Make ${esc(MN[+P.month.slice(5)-1])} presentation`}</button>
  ${result?`<div class="sub-item"><b>Done.</b> ${result.changed} slides updated.${result.warn.length?`<ul>${result.warn.map(w=>`<li>${esc(w)}</li>`).join('')}</ul>`:''}<button id="pSave" class="pri">Save presentation</button></div>`:''}
  <p class="note" style="margin-top:24px">Always open the result and look through it before presenting.</p>`;
}

function bind(){
  if(manualU){bindManual(manualU);return}
  const re=()=>A.render();
  document.querySelectorAll('[data-man]').forEach(b=>b.onclick=()=>{manualU=b.dataset.man;re();scrollTo(0,0)});
  $('#pM').onchange=e=>{if(e.target.value){P.month=e.target.value;saveP();result=null;re()}};
  $('#pF').onchange=async e=>{
    let n=0;const bad=[];
    for(const f of e.target.files){try{const d=JSON.parse(await f.text());if(d.kind!=='surgery-audit-month'){bad.push(f.name);continue}
      if(P.units[d.unit]&&P.units[d.unit].exported>d.exported){bad.push(f.name+' (older than the one loaded)');continue}
      P.units[d.unit]=d;n++}catch(err){bad.push(f.name)}}
    saveP();result=null;re();toast(`${n} unit file(s) loaded`+(bad.length?`. Skipped: ${bad.join(', ')}`:''));
  };
  const dr=$('#pDr');if(dr)dr.onclick=async()=>{busy='Loading from Drive…';dr.disabled=true;dr.textContent=busy;
    try{const r=await A.cloud.month(P.month),got=[],empty=[];
      Object.entries(r.units).forEach(([u,d])=>{if(d.patients.length||d.opd.length||d.scopies.length){P.units[u]=d;got.push(u)}else empty.push(u)});
      saveP();result=null;busy='';re();
      dialog(`<p><b>Loaded from Drive:</b> ${got.length?got.map(u=>'Unit '+u).join(', '):'none'}.</p>${empty.length?`<p>No entries for ${esc(mLabel(P.month))} yet: ${empty.map(u=>'Unit '+u).join(', ')}.</p>`:''}${r.bad.length?`<p class="warn">${r.bad.map(esc).join('<br>')}</p>`:''}<button id="dx">OK</button>`,d=>$('#dx').onclick=()=>d.close());
    }catch(e){busy='';re();toast(e.message)}};
  document.querySelectorAll('[data-rmu]').forEach(b=>b.onclick=()=>{delete P.units[b.dataset.rmu];saveP();result=null;re()});
  document.querySelectorAll('[data-cpu]').forEach(b=>b.onclick=async()=>{const u=b.dataset.cpu,c=checks(u);
    const t=`Audit ${mLabel(P.month)} – Unit ${u}: please fix\n`+c.L.filter(x=>x[0]!=='info').map(([l,t],i)=>`${i+1}. ${t}`).join('\n');
    try{await navigator.clipboard.writeText(t);toast('Copied – paste it in WhatsApp')}catch(e){dialog(`<textarea style="min-height:220px">${esc(t)}</textarea><button id="dx">Close</button>`,d=>$('#dx').onclick=()=>d.close())}});
  $('#pT').onchange=async e=>{const f=e.target.files[0];if(!f)return;busy='Reading presentation…';re();
    try{tpl=await JSZip.loadAsync(f);tplFile=f;const deck=await openDeck(tpl);
      const title=deck.slides[0]?norm(textOf(deck.slides[0].doc)):'';
      const pm=prevMonth(P.month),want=MN[+pm.slice(5)-1].toUpperCase();
      tplInfo={name:f.name,slides:deck.slides.length,title,warn:title.includes(want)?'':`The title slide doesn't mention ${want}. Bracketed numbers are copied from this file, so it should be last month's final presentation.`};
    }catch(err){tpl=null;tplInfo=null;toast('Could not open that presentation')}
    busy='';result=null;re()};
  document.querySelectorAll('[data-ph]').forEach(i=>i.onchange=()=>{const[u,k]=i.dataset.ph.split('|');photos[u][k]=[...i.files];result=null;re()});
  const go=$('#pGo');if(go)go.onclick=async()=>{busy='Working…';re();
    try{result=await build()}catch(err){console.error(err);toast('Something went wrong: '+err.message);result=null}
    busy='';re()};
  const sv=$('#pSave');if(sv)sv.onclick=()=>saveFile(`${MN[+P.month.slice(5)-1]}_${P.month.slice(0,4)}_audit_and_morbidity.pptx`,result.blob);
}

/* ---------- PowerPoint file handling ---------- */
const NA='http://schemas.openxmlformats.org/drawingml/2006/main',NP='http://schemas.openxmlformats.org/presentationml/2006/main',
  NR='http://schemas.openxmlformats.org/officeDocument/2006/relationships',NPR='http://schemas.openxmlformats.org/package/2006/relationships',
  NCT='http://schemas.openxmlformats.org/package/2006/content-types';
const T_SLIDE='http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide',T_NOTES='http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide';
const parse=t=>new DOMParser().parseFromString(t,'application/xml'),ser=d=>new XMLSerializer().serializeToString(d);
const An=(el,n)=>[...el.getElementsByTagNameNS(NA,n)],Pn=(el,n)=>[...el.getElementsByTagNameNS(NP,n)];
const kids=(el,n)=>[...el.childNodes].filter(c=>c.localName===n);
const norm=s=>String(s||'').toUpperCase().replace(/\s+/g,' ').trim();
const textOf=el=>An(el,'p').map(p=>An(p,'t').map(t=>t.textContent).join('')).join('\n');
const relsOf=doc=>[...doc.getElementsByTagNameNS(NPR,'Relationship')];
const relsPath=p=>p.replace(/([^/]+)$/,'_rels/$1.rels');
const resolve=(base,t)=>{const parts=base.split('/');parts.pop();t.split('/').forEach(s=>{if(s==='..')parts.pop();else if(s!=='.')parts.push(s)});return parts.join('/')};

async function openDeck(zip){
  const pres=parse(await zip.file('ppt/presentation.xml').async('string'));
  const prels=parse(await zip.file('ppt/_rels/presentation.xml.rels').async('string'));
  const map={};relsOf(prels).forEach(r=>map[r.getAttribute('Id')]=r);
  const slides=[];
  for(const s of Pn(pres,'sldId')){
    const rel=map[s.getAttributeNS(NR,'id')];const path=resolve('ppt/presentation.xml',rel.getAttribute('Target'));
    const doc=parse(await zip.file(path).async('string'));
    const rp=relsPath(path);const rels=zip.file(rp)?parse(await zip.file(rp).async('string')):null;
    slides.push({path,doc,rels,sldId:s,rel,changed:false});
  }
  const ct=parse(await zip.file('[Content_Types].xml').async('string'));
  const sz=Pn(pres,'sldSz')[0];
  return {pres,prels,ct,slides,cx:+sz.getAttribute('cx'),cy:+sz.getAttribute('cy')};
}
const isTitle=sp=>{const ph=Pn(sp,'ph')[0];return ph&&/title/i.test(ph.getAttribute('type')||'')};
function titleOf(sl){const sp=Pn(sl.doc,'sp').find(isTitle);return norm(sp?textOf(sp):'')}
function shapeText(sl){return norm(Pn(sl.doc,'sp').map(textOf).join(' '))}
const hasPic=sl=>Pn(sl.doc,'pic').length>0;

/* replace the paragraphs of a text body, keeping the first paragraph's formatting */
function setParas(body,lines,plain=false){
  const doc=body.ownerDocument,ps=kids(body,'p');
  const tp=ps.find(p=>An(p,'r').length)||ps[0];
  let rPr=tp&&An(tp,'r')[0]?kids(An(tp,'r')[0],'rPr')[0]:null;
  const end=tp?kids(tp,'endParaRPr')[0]:null,pPr=tp?kids(tp,'pPr')[0]:null;
  if(!rPr&&end){rPr=doc.createElementNS(NA,'a:rPr');[...end.attributes].forEach(a=>rPr.setAttribute(a.name,a.value));[...end.childNodes].forEach(c=>rPr.appendChild(c.cloneNode(true)))}
  ps.forEach(p=>body.removeChild(p));
  lines.forEach(line=>{
    const p=doc.createElementNS(NA,'a:p');
    if(pPr){const q=pPr.cloneNode(true);if(plain)kids(q,'buAutoNum').forEach(b=>{const n=doc.createElementNS(NA,'a:buNone');q.replaceChild(n,b);q.setAttribute('marL','0');q.setAttribute('indent','0')});p.appendChild(q)}
    if(line!==''){const r=doc.createElementNS(NA,'a:r');if(rPr)r.appendChild(rPr.cloneNode(true));const t=doc.createElementNS(NA,'a:t');t.textContent=line;r.appendChild(t);p.appendChild(r)}
    if(end)p.appendChild(end.cloneNode(true));
    body.appendChild(p);
  });
}
const setCell=(tc,v)=>setParas(An(tc,'txBody')[0],String(v).split('\n'),true);
const rowsOf=tbl=>An(tbl,'tr').map(tr=>kids(tr,'tc'));
const RM={I:0,II:1,III:2,IV:3,V:4,VI:5};
function unitOf(s){s=norm(s).replace(/^UNITS?\s*[-:]?\s*/,'').replace(/[).]/g,'').trim();if(s in RM)return UNITS[RM[s]];if(/^[1-6]$/.test(s))return UNITS[+s-1];return null}
const isTotal=s=>/^TOTAL/.test(norm(s));
const firstNum=s=>{const m=String(s).match(/\d+/);return m?+m[0]:0};
const withPrev=(n,old)=>`${n} (${firstNum(old)})`;

/* ---------- what each slide needs ---------- */
const PKMAP=[[/ROBOTIC CHOLECYSTECTOMY/,['Robotic cholecystectomy']],[/LAPAROSCOPIC CHOLECYSTECTOMY/,['Laparoscopic cholecystectomy']],
  [/LAPAROSCOPIC VENTRAL/,['Laparoscopic ventral hernioplasty']],[/OPEN VENTRAL/,['Open ventral hernioplasty']],
  [/LAPAROSCOPIC HERNIOPLASTY/,['Laparoscopic hernioplasty – unilateral','Laparoscopic hernioplasty – bilateral']],
  [/OPEN HERNIOPLASTY/,['Open hernioplasty – unilateral','Open hernioplasty – bilateral']],
  [/APPENDICECTOMY/,['Appendicectomy']],[/FISTULECTOMY/,['Fistulectomy']],[/MASTECTOMY/,['Modified radical mastectomy']],
  [/HEMORRHOIDECTOMY|HAEMORRHOIDECTOMY/,['Hemorrhoidectomy']],[/AMPUTATION/,['Amputations']],[/\bSSG\b/,['SSG']],
  [/OTHER GI/,['Other GI surgery']],[/REVISED SURGERY PACKAGE/,['Revised surgery package list']]];
const costLines=l=>l.length?l.map((x,i)=>`${l.length>1?(i+1)+') ':''}${x.p.bill?rupee(x.p.bill):'Rs. ?'}${x.p.billN?' ('+x.p.billN+')':''}`).join('\n'):'Nil';
const numbered=a=>a.length>1?a.map((x,i)=>`${i+1}) ${x}`).join('\n'):(a[0]||'Nil');

async function build(){
  const zip=await JSZip.loadAsync(tplFile),deck=await openDeck(zip),warn=[];
  const R={};UNITS.forEach(u=>R[u]=RU(u));
  const missing=UNITS.filter(u=>!R[u]);if(missing.length)warn.push(`No data for Unit ${missing.join(', ')}: shown as “?”.`);
  const val=(u,f)=>R[u]?f(R[u]):'?';
  const tot=f=>UNITS.reduce((a,u)=>a+(R[u]?f(R[u]):0),0);
  const mark=sl=>sl.changed=true;
  const month=MN[+P.month.slice(5)-1].toUpperCase(),year=P.month.slice(0,4);

  /* title slide */
  const s0=deck.slides[0];
  An(s0.doc,'t').forEach(t=>{const o=t.textContent;const n=o.replace(/\b(JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER)\b/i,month).replace(/\b20\d\d\b/,year);if(n!==o){t.textContent=n;mark(s0)}});

  /* morbidity slides: before the AUDIT divider */
  const auditIdx=deck.slides.findIndex(sl=>titleOf(sl)==='AUDIT'||shapeText(sl)==='AUDIT');
  deck.slides.slice(1,auditIdx>0?auditIdx:8).forEach(sl=>{
    const u=unitOf(titleOf(sl));if(!u)return;
    const sps=Pn(sl.doc,'sp').filter(sp=>!isTitle(sp)&&Pn(sp,'txBody').length);
    if(!sps.length)return;
    const body=sps.reduce((a,b)=>textOf(b).trim().length>textOf(a).trim().length?b:a);
    sps.filter(sp=>sp!==body).forEach(sp=>{if(textOf(sp).trim())setParas(Pn(sp,'txBody')[0],[''])});
    let lines;
    if(!R[u])lines=['?'];
    else{const mo=R[u].morb,tot=Object.values(mo).reduce((a,x)=>a+x.length,0);lines=[];
      Object.entries(mo).forEach(([t,l])=>{const g=l.filter(x=>x.cd||x.sh).map(x=>`(Clavien Dindo Grade ${x.cd||'-'}${x.sh?', Southampton Grade '+x.sh:''})`);const note=R[u].morbNote&&R[u].morbNote[t];lines.push(`${t.toUpperCase()}: ${l.length}${g.length?' '+g.join(' '):''}${note?' '+note:''}`,'')});
      if(!lines.length)lines.push('NIL','');lines.push(`TOTAL NUMBER OF MORBIDITIES: ${tot}`)}
    setParas(Pn(body,'txBody')[0],lines);mark(sl);
  });

  /* tables */
  deck.slides.forEach(sl=>{
    const T=norm([titleOf(sl),shapeText(sl)].join(' '));
    An(sl.doc,'tbl').forEach(tbl=>{
      const rows=rowsOf(tbl);if(!rows.length)return;
      const H=norm(rows[0].map(textOf).join(' | '));
      const cols=rows[0].map(c=>isTotal(textOf(c))?'T':unitOf(textOf(c)));
      const byUnitRows=fill=>{let did=false;rows.forEach(r=>{const u=unitOf(textOf(r[0]));if(u){fill(r,u);did=true}else if(isTotal(textOf(r[0]))){fill(r,'T');did=true}});if(did)mark(sl)};
      if(H.includes('CLASSIFICATION')){
        rows.slice(1).forEach(r=>{const lab=norm(textOf(r[0]));
          const key=isTotal(lab)?'T':OT_CLASSES.find(c=>norm(c)===lab);if(!key)return;
          const f=key==='T'?(x=>x.otTotal-x.otUnclassified):(x=>x.ot[key]);
          r.forEach((c,i)=>{if(!i)return;const u=cols[i];if(u==='T')setCell(c,withPrev(tot(f),textOf(c)));else if(u)setCell(c,R[u]?withPrev(f(R[u]),textOf(c)):'?')})});mark(sl);
      }else if(T.includes('ENDOSCOP')){
        rows.slice(1).forEach(r=>{const lab=norm(textOf(r[0]));
          const key=isTotal(lab)?'T':lab.includes('UGI')||lab.includes('ENDO')?'UGI scopy':lab.includes('COLON')?'Colonoscopy':lab.includes('SIGMOID')?'Sigmoidoscopy':null;if(!key)return;
          const f=key==='T'?(x=>SCOPIES.reduce((a,s)=>a+x.scopy[s].total,0)):(x=>x.scopy[key].total);
          r.forEach((c,i)=>{if(!i)return;const u=cols[i];if(u==='T')setCell(c,withPrev(tot(f),textOf(c)));else if(u)setCell(c,R[u]?withPrev(f(R[u]),textOf(c)):'?')})});mark(sl);
      }else if(H.includes('IP PATIENTS')){
        const fs=[x=>x.minor.ip,x=>x.minor.op,x=>x.minor.ip+x.minor.op];
        byUnitRows((r,u)=>fs.forEach((f,i)=>r[i+1]&&setCell(r[i+1],u==='T'?tot(f):val(u,f))));
      }else if(H.includes('GENERAL WARD CASES')){
        const fs=[x=>x.gwAdm,x=>x.gwOt,x=>x.srpE,x=>x.srpD];
        byUnitRows((r,u)=>fs.forEach((f,i)=>r[i+1]&&setCell(r[i+1],u==='T'?tot(f):val(u,f))));
      }else if(H.includes('NUMBER OF OPD')){
        const fs=[x=>x.opdDays,x=>x.opdPts,x=>x.adm,x=>x.gwAdm];
        byUnitRows((r,u)=>fs.forEach((f,i)=>r[i+1]&&setCell(r[i+1],u==='T'?tot(f):val(u,f))));
      }else if(H.includes('RFA')){
        const fs=rows[0].slice(1).map(c=>{const h=norm(textOf(c));if(isTotal(h))return x=>RESOURCES.reduce((a,k)=>a+x.res[k],0);const k=RESOURCES.find(k=>norm(k)===h);return k?(x=>x.res[k]):null});
        byUnitRows((r,u)=>fs.forEach((f,i)=>f&&r[i+1]&&setCell(r[i+1],u==='T'?tot(f):val(u,f))));
      }else if(T.includes('PANCREATITIS')){
        const L=rows.map(r=>norm(textOf(r[0])));
        cols.forEach((u,i)=>{if(!u||u==='T')return;const pts=R[u]?R[u].pan:null;
          rows.forEach((r,ri)=>{if(!ri||!r[i])return;const lab=L[ri];
            const v=!pts?'?':!pts.length?'Nil':lab.includes('CASE')?numbered(pts.map(p=>`IP- ${p.ip} ${p.panT||p.dx}`)):lab.includes('ATLANTA')?numbered(pts.map(p=>p.panA||'-')):lab.includes('ANTIBIOTIC')?numbered(pts.map(p=>p.panAb||'Nil')):null;
            if(v!==null)setCell(r[i],v)})});mark(sl);
      }else if(H.includes('LN YIELD')){
        const fs=[p=>p.dx,p=>p.caP,p=>p.caY,p=>p.caS];
        byUnitRows((r,u)=>{if(u==='T')return;const c=R[u]?R[u].ca:null;fs.forEach((f,i)=>r[i+1]&&setCell(r[i+1],!c?'?':!c.length?'Nil':numbered(c.map(p=>f(p)||'-'))))});
      }else{
        const pk=PKMAP.find(([re])=>re.test(T));if(!pk)return;
        const keys=pk[1],ncol=rows[0].length;
        byUnitRows((r,u)=>{if(u==='T')return;
          if(!R[u]){r.slice(1).forEach(c=>setCell(c,'?'));return}
          const lists=keys.map(k=>R[u].pkg[k]||[]),n=lists.reduce((a,l)=>a+l.length,0);
          if(r[1])setCell(r[1],n||'Nil');
          if(ncol>=4&&keys.length===2){setCell(r[2],costLines(lists[0]));setCell(r[3],costLines(lists[1]))}
          else if(r[2])setCell(r[2],costLines(lists.flat()));
          lists.flat().filter(x=>!x.p.bill).forEach(x=>warn.push(`Unit ${u}: bill missing for ${x.p.name?x.p.name+' ('+x.p.ip+')':'a patient'}, ${keys[0].replace(/ –.*/,'')}`));
        });
      }
    });
  });

  /* photo sections */
  const idxOf=re=>deck.slides.findIndex(sl=>re.test(titleOf(sl)+' '+shapeText(sl)));
  const iD=idxOf(/DISCHARGE AUDIT/),iW=idxOf(/WHO CHECKLIST/),iE=idxOf(/THANK YOU/);
  const groups=(a,b,kind)=>{const G={};let cur=null;if(a<0)return G;
    deck.slides.slice(a+1,b<0?undefined:b).forEach(sl=>{const u=!hasPic(sl)&&unitOf(titleOf(sl)||shapeText(sl));if(u){cur=u;G[u]={title:sl,pics:[]}}else if(cur&&hasPic(sl))G[cur].pics.push(sl)});return G};
  const GD=groups(iD,iW),GW=groups(iW,iE);
  let order=deck.slides.slice();const removed=[];
  let maxN=Math.max(...Object.keys(zip.files).map(f=>(f.match(/^ppt\/slides\/slide(\d+)\.xml$/)||[])[1]||0).map(Number));
  for(const [G,k,label] of [[GD,'dis','Discharge'],[GW,'who','WHO checklist']]){
    for(const u of UNITS){
      const g=G[u];const ph=photos[u][k];
      if(!g){if(ph.length)warn.push(`Couldn't find the Unit ${u} ${label} section, so its photos were not added.`);continue}
      if(!ph.length){warn.push(`Unit ${u} ${label}: no new photos, so last month's are still in.`);continue}
      const tplSlide=g.pics[0]||Object.values(G).flatMap(x=>x.pics)[0];if(!tplSlide){warn.push(`No photo slide to copy for ${label}.`);continue}
      const news=[];
      for(const f of ph)news.push(await cloneWithPhoto(zip,deck,tplSlide,f,++maxN));
      g.pics.forEach(sl=>{order=order.filter(x=>x!==sl);removed.push(sl)});
      const at=order.indexOf(g.title)+1;order.splice(at,0,...news);
    }
  }
  /* write everything back */
  const lst=Pn(deck.pres,'sldIdLst')[0];kids(lst,'sldId').forEach(n=>lst.removeChild(n));
  let maxId=Math.max(256,...deck.slides.map(s=>+s.sldId.getAttribute('id')));
  for(const sl of order){if(!sl.sldId){sl.sldId=deck.pres.createElementNS(NP,'p:sldId');sl.sldId.setAttribute('id',++maxId);sl.sldId.setAttributeNS(NR,'r:id',sl.rel.getAttribute('Id'))}lst.appendChild(sl.sldId)}
  const ctRoot=deck.ct.documentElement;
  const dropPart=p=>{zip.remove(p);zip.remove(relsPath(p));[...ctRoot.getElementsByTagNameNS(NCT,'Override')].forEach(o=>{if(o.getAttribute('PartName')==='/'+p)ctRoot.removeChild(o)})};
  removed.forEach(sl=>{
    if(sl.rels)relsOf(sl.rels).filter(r=>r.getAttribute('Type')===T_NOTES).forEach(r=>dropPart(resolve(sl.path,r.getAttribute('Target'))));
    dropPart(sl.path);sl.rel.parentNode.removeChild(sl.rel);
  });
  let changed=0;
  for(const sl of order){if(sl.changed||sl.isNew){zip.file(sl.path,ser(sl.doc));changed++}if(sl.isNew)zip.file(relsPath(sl.path),ser(sl.rels))}
  zip.file('ppt/presentation.xml',ser(deck.pres));zip.file('ppt/_rels/presentation.xml.rels',ser(deck.prels));
  /* remove pictures no slide uses any more */
  const used=new Set();
  for(const f of Object.keys(zip.files).filter(f=>f.endsWith('.rels')))relsOf(parse(await zip.file(f).async('string'))).forEach(r=>{if(r.getAttribute('TargetMode')!=='External')used.add(resolve(f.replace(/_rels\/([^/]+)\.rels$/,'$1'),r.getAttribute('Target')))});
  Object.keys(zip.files).filter(f=>f.startsWith('ppt/media/')&&!zip.files[f].dir&&!used.has(f)).forEach(f=>zip.remove(f));
  zip.file('[Content_Types].xml',ser(deck.ct));
  busy='Saving file…';A.render();
  const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:4},mimeType:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
  return {blob,changed,warn};
}

/* copy a photo slide and swap in a new photo, fitted to the slide */
async function cloneWithPhoto(zip,deck,src,file,n){
  const img=await shrink(file);
  const path=`ppt/slides/slide${n}.xml`,doc=parse(ser(src.doc)),rels=parse(ser(src.rels));
  relsOf(rels).filter(r=>r.getAttribute('Type')===T_NOTES).forEach(r=>r.parentNode.removeChild(r));
  const pics=Pn(doc,'pic');pics.slice(1).forEach(p=>p.parentNode.removeChild(p));
  const pic=pics[0],blip=An(pic,'blip')[0],rid=blip.getAttributeNS(NR,'embed');
  const media=`ppt/media/audit_${n}.jpeg`;zip.file(media,img.bytes);
  relsOf(rels).find(r=>r.getAttribute('Id')===rid).setAttribute('Target','../media/'+media.split('/').pop());
  const src_=An(pic,'srcRect')[0];if(src_)[...src_.attributes].forEach(a=>src_.removeAttribute(a.name));
  const k=Math.min(deck.cx/img.w,deck.cy/img.h),cx=Math.round(img.w*k),cy=Math.round(img.h*k);
  const off=An(pic,'off')[0],ext=An(pic,'ext').find(e=>e.parentNode.localName==='xfrm');
  off.setAttribute('x',Math.round((deck.cx-cx)/2));off.setAttribute('y',Math.round((deck.cy-cy)/2));ext.setAttribute('cx',cx);ext.setAttribute('cy',cy);
  const ct=deck.ct.documentElement;
  if(![...ct.getElementsByTagNameNS(NCT,'Default')].some(d=>d.getAttribute('Extension').toLowerCase()==='jpeg')){const d=deck.ct.createElementNS(NCT,'Default');d.setAttribute('Extension','jpeg');d.setAttribute('ContentType','image/jpeg');ct.insertBefore(d,ct.firstChild)}
  const o=deck.ct.createElementNS(NCT,'Override');o.setAttribute('PartName','/'+path);o.setAttribute('ContentType','application/vnd.openxmlformats-officedocument.presentationml.slide+xml');ct.appendChild(o);
  const rel=deck.prels.createElementNS(NPR,'Relationship');rel.setAttribute('Id','rIdAudit'+n);rel.setAttribute('Type',T_SLIDE);rel.setAttribute('Target','slides/slide'+n+'.xml');deck.prels.documentElement.appendChild(rel);
  return {path,doc,rels,rel,sldId:null,isNew:true};
}
async function shrink(file){
  const bmp=await createImageBitmap(file);const k=Math.min(1,1800/Math.max(bmp.width,bmp.height));
  const w=Math.round(bmp.width*k),h=Math.round(bmp.height*k),c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(bmp,0,0,w,h);
  const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',0.85));return {bytes:new Uint8Array(await blob.arrayBuffer()),w,h};
}

window.PRES={view,bind};
})();
