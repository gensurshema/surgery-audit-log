/* Presenter mode: combine the six unit files, check them, and fill last month's presentation. */
(()=>{
const A=window.AUDIT;if(!A)return;
const {compute,gaps,delay,late,mins,UNITS,OT_CLASSES,SCOPIES,RESOURCES,PACKAGES,MN,mLabel,esc,toast,dialog,saveFile,fmtD,fmtT,rupee,ym,lyFor}=A;
const $=s=>document.querySelector(s);
const PK='sal.pres';
let P=null;try{P=JSON.parse(localStorage.getItem(PK))}catch(e){}
if(!P)P={month:A.today().slice(0,7),units:{}};
const saveP=()=>{try{localStorage.setItem(PK,JSON.stringify(P))}catch(e){toast('Phone storage is full: unit files are kept only until you close the app')}};
let tpl=null,tplFile=null,tplInfo=null,lyInfo=null,photos={},result=null,busy='';
UNITS.forEach(u=>photos[u]={dis:[],who:[]});

/* ---------- view only until the presenter key is entered (each time the app is opened) ---------- */
let edit=false;
const EDIT='#pF,#pT,#pY,[data-ph],[data-man],[data-rmu],[data-ns],[data-oa],[data-ox],[data-oi],#rosB';
const WHY='Presenter mode is view only. To load, type, add or remove anything, enter the presenter key.';
const unlock=then=>A.cloud.ask(()=>{edit=true;result=null;A.render();toast('Editing is on');then&&then()},WHY);
['click','drop','change'].forEach(ev=>document.addEventListener(ev,e=>{
  if(edit||!$('#pM')||!e.target.closest)return;
  const l=e.target.closest('label'),t=e.target.closest(EDIT)||(l&&l.querySelector(EDIT));if(!t)return;
  e.preventDefault();e.stopImmediatePropagation();if(ev==='change'){t.value='';return}
  const m=t.dataset.man;unlock(()=>{const b=m&&document.querySelector(`[data-man="${m}"]`);b&&b.click()});   // files: the person taps again, a phone does not open its picker by itself
},true));

/* ---------- numbers per unit ---------- */
P.manual=P.manual||{};
let manualU=null;const openSecs=new Set(['Morbidity']);
const RU0=u=>P.units[u]?compute(P.month,P.units[u]):P.manual[u]?manualR(P.manual[u]):null;
/* standard lymph node numbers: the presenter's choice changes the slide only, never the unit's entry */
const lnKey=(u,p)=>[P.month,u,p.dx,p.caP,p.caS].map(x=>String(x||'').trim()).join('|');
const RU=u=>{const r=RU0(u);if(r&&r.ca&&r.ca.length&&P.lnStd)r.ca=r.ca.map(p=>{const v=P.lnStd[lnKey(u,p)],m=v&&lyFor(p.dx,p.caP,p.caS);return m&&!m.ok?{...p,caS:m.n}:p});return r};
const lnOdd=()=>UNITS.flatMap(u=>((RU0(u)||{}).ca||[]).map(p=>({u,p,k:lnKey(u,p),s:String(p.caS||'').trim(),m:lyFor(p.dx,p.caP,p.caS)}))).filter(x=>x.m&&!x.m.ok&&(x.s||/\d/.test(x.p.caY||''))).filter((x,i,a)=>a.findIndex(y=>y.k===x.k)===i);
const has=u=>!!(P.units[u]||P.manual[u]);

/* ---------- manual entry (for units that don't use the app) ---------- */
const MORB_T=A.MORB;
const blankM=()=>({scopy:{},ot:{},minor:{},gw:{},opd:{},res:{},morb:[],pan:[],ca:[],pkg:{}});
const nv=v=>+v||0;
const mNeed=t=>!!t&&A.mgr(t).includes(2),mN=x=>nv(x.n)||(mNeed(x.t)&&x.n!=='0'?1:0);   // a morbidity with grades is entered one patient at a time
function manualR(m){
  const r={manual:true,morb:{},morbNote:{},scopy:{},ot:{},res:{},pkg:{},pan:[],ca:[],dis:[],gaps:[]};
  (m.morb||[]).filter(x=>x.t&&mN(x)).forEach(x=>{const free=!x.cd&&!x.sh&&/clav|south|grade/i.test(x.g||'');   // grades typed as text, as older entries have them
    r.morb[x.t]=(r.morb[x.t]||[]).concat(Array(mN(x)).fill({cd:x.cd,sh:x.sh,free}));if(x.g)r.morbNote[x.t]=[r.morbNote[x.t],x.g].filter(Boolean).join(' ')});
  SCOPIES.forEach(k=>r.scopy[k]={ip:0,op:0,total:nv(m.scopy[k])});
  OT_CLASSES.forEach(k=>r.ot[k]=nv(m.ot[k]));r.otTotal=OT_CLASSES.reduce((a,k)=>a+r.ot[k],0);r.otUnclassified=0;
  r.minor={ip:nv(m.minor.ip),op:nv(m.minor.op)};
  r.gwAdm=nv(m.gw.adm);r.gwOt=nv(m.gw.ot);r.srpE=nv(m.gw.srpE);r.srpD=nv(m.gw.srpD);
  r.opdDays=nv(m.opd.days);r.opdPts=nv(m.opd.pts);r.adm=nv(m.opd.adm);r.gwOpd=m.opd.gw===undefined||m.opd.gw===''?r.gwAdm:nv(m.opd.gw);
  RESOURCES.forEach(k=>r.res[k]=nv(m.res[k]));
  r.pan=(m.pan||[]).filter(x=>x.ip||x.dx).map(x=>({ip:x.ip,panT:x.dx,dx:x.dx,panA:x.a,panAb:x.ab}));
  r.ca=(m.ca||[]).filter(x=>x.dx||x.p).map(x=>({dx:x.dx,caP:x.p,caY:x.y,caS:x.s}));
  A.PACKAGES.slice(1).forEach(k=>{r.pkg[k]=String(m.pkg[k]||'').split('\n').map(l=>l.trim()).filter(Boolean).map(l=>{
    const amt=(l.match(/^[^(]*?([\d,]+)/)||[])[1],note=(l.match(/\((.*)\)/)||[])[1]||l.replace(/^[^(]*?[\d,]+/,'').replace(/^[\s\-–:]+/,'').trim();
    return {p:{bill:amt?amt.replace(/,/g,''):'',billN:note||''}}})});
  return r;
}
function morbRows(L){const pick=(i,f,l,opts,v)=>`<label class="f">${l}<select data-r="morb.${i}.${f}" ${f==='t'?'data-mt':''}>${opts.map(o=>`<option value="${esc(o)}" ${o===(v||'')?'selected':''}>${esc(o||'—')}</option>`).join('')}</select></label>`,gp=(i,f,l,q,opts,v)=>`<div style="grid-column:1/-1">${A.gpF(f,l,q,pick(i,f,'',opts,v).replace(/^<label class="f">|<\/label>$/g,''),v)}</div>`;
  return `<p style="margin:0 0 8px"><b>Total morbidities: <span id="mTot">${mTot(L)}</span></b></p>
  ${L.map((x,i)=>{const g=x.t?A.mgr(x.t):[0,0],one=mNeed(x.t)&&mN(x)<2;return `<div class="sub-item mgi">${pick(i,'t',`<b>${i+1}. Morbidity</b>`,['',...MORB_T],x.t)}
    ${x.t?`<div class="grid" style="margin-top:8px">${one?'':`<label class="f">Number of patients<input type="number" inputmode="numeric" min="0" data-r="morb.${i}.n" value="${esc(x.n||'')}"></label>`}${g[0]?gp(i,'cd','Clavien-Dindo classification',g[0]===2?'':'(if any)',A.CD,x.cd):''}${g[1]?gp(i,'sh','Southampton score',g[1]===2?'':'(wounds only)',A.SOUTH,x.sh):''}
    <label class="f" style="grid-column:1/-1">Details on the slide (optional)<input data-r="morb.${i}.g" value="${esc(x.g||'')}" placeholder="${x.t==='Intra-op change of plan'?'e.g. (Whipple’s to triple bypass)':'e.g. (Right groin wound)'}"></label></div>`:''}
    <button class="sm dan" style="margin-top:8px" data-rdel="morb.${i}">Remove</button></div>`}).join('')}<button class="sm" data-radd="morb">+ Add morbidity</button>
  <p class="note keep">Superficial thrombophlebitis needs only the number. For wound infection, dehiscence and seroma, add each patient separately with the grades.</p>`}
const mTot=L=>String(L.filter(x=>x.t).reduce((a,x)=>a+mN(x),0)).padStart(2,'0');
function manualView(u){
  const m=P.manual[u]=P.manual[u]||blankM();
  const num=(path,label,ph)=>{const [a,b]=path.split('.');return `<label class="f mf"><span>${esc(label)}</span><input type="number" inputmode="numeric" min="0" data-m="${esc(path)}" placeholder="${esc(ph||'')}" value="${esc(m[a][b]==null?'':m[a][b])}"></label>`};
  const sec=(t,inner)=>`<details class="sub-item" data-sec="${t}" ${openSecs.has(t)?'open':''}><summary><b>${t}</b></summary><div style="margin-top:8px">${inner}</div></details>`;
  const rows=(key,fields)=>`${(m[key]||[]).map((x,i)=>`<div class="sub-item mgi"><b>Patient ${i+1}</b><div class="grid" style="margin-top:8px">${fields.map(([f,l,o,wide])=>`<label class="f mf"${wide?' style="grid-column:1/-1"':''}><span>${l}</span>${Array.isArray(o)?`<select data-r="${key}.${i}.${f}">${o.map(o=>`<option value="${esc(o)}" ${o===(x[f]||'')?'selected':''}>${esc(o||'—')}</option>`).join('')}</select>`:`<input data-r="${key}.${i}.${f}" placeholder="${esc(o)}" value="${esc(x[f]||'')}">`}</label>`).join('')}</div><button class="sm dan" style="margin-top:8px" data-rdel="${key}.${i}">Remove</button></div>`).join('')}<button class="sm" data-radd="${key}">+ Add patient</button>`;
  return `<div class="row"><button id="mBack">← Presenter</button><h2 class="grow" style="margin:0">Unit ${u} · enter manually</h2></div>
  <p class="note">For a unit that gave paper sheets instead of an app file. Type the counts from their sheet; leave blank for zero. Saves as you type.</p>
  <div class="sub-item" id="aiBox">${aiBox(u)}</div>
  ${sec('Morbidity',morbRows(m.morb||[]),true)}
  ${sec('Endoscopies',`<div class="grid">${SCOPIES.map(k=>num('scopy.'+k,k)).join('')}</div>`)}
  ${sec('OT cases by classification',`<div class="grid">${OT_CLASSES.map(k=>num('ot.'+k,k)).join('')}</div>`)}
  ${sec('Minor cases, general ward &amp; OPD',`<h4 class="mh">Minor cases slide</h4><div class="grid">${num('minor.ip','IP patients')}${num('minor.op','OPD patients')}</div>
    <h4 class="mh">General ward slide</h4><div class="grid">${num('gw.adm','General ward cases')}${num('gw.ot','OT cases')}${num('gw.srpE','Eligible for SRP')}${num('gw.srpD','SRP cases done')}</div>
    <h4 class="mh">OPD slide</h4><div class="grid">${num('opd.days','Number of OPDs')}${num('opd.pts','OPD patients')}${num('opd.adm','Admissions')}${num('opd.gw','General ward admissions',m.gw.adm)}</div>
    <p class="note keep">Count the unit’s Sunday duty in the number of OPDs. General ward admissions follows General ward cases: type it only if the sheet gives a different number.</p>`)}
  ${sec('New resources',`<div class="grid">${RESOURCES.map(k=>num('res.'+k,k)).join('')}</div>`)}
  ${sec('Pancreatitis',rows('pan',[['ip','IP number','8 digits'],['a','Revised Atlanta',['','Mild','Moderate','Severe']],['dx','Diagnosis','e.g. Acute pancreatitis',1],['ab','Antibiotics used and why (blank = Nil)','e.g. Piptaz 4.5 g (fever)',1]]))}
  ${sec('Lymph node yield',rows('ca',[['dx','Case: the cancer and its site','e.g. Carcinoma left breast',1],['p','Procedure','e.g. Left MRM',1],['y','LN yield (positive/total)','e.g. 5/24'],['s','Standard yield'+A.lyB(),'e.g. 12']]))}
  ${sec('Cost slides (general ward)',`<p class="note keep">One patient per line: amount, then a note in brackets if needed, e.g. <b>26685 (ABARK)</b></p>${A.PACKAGES.slice(1).map(k=>`<label class="f">${esc(k)}<textarea data-pk="${esc(k)}" rows="2" placeholder="${esc({'Other GI surgery':'e.g. 39515 (Ileostomy closure)','Revised surgery package list':'e.g. 18000 (Right open inguinal hernioplasty)'}[k]||'none')}">${esc(m.pkg[k]||'')}</textarea></label>`).join('')}`)}
  <div class="row" style="margin:14px 0"><button class="pri" id="mDone">Done</button><button class="dan" id="mDel">Delete manual data for Unit ${u}</button></div>`;
}
function bindManual(u){
  const m=P.manual[u],re=()=>A.render(),touch=()=>{m.updated=new Date().toISOString();saveP();result=null};
  document.querySelectorAll('[data-sec]').forEach(d=>d.ontoggle=()=>{d.open?openSecs.add(d.dataset.sec):openSecs.delete(d.dataset.sec)});
  $('#mBack').onclick=$('#mDone').onclick=()=>{manualU=null;aiFiles=[];aiMsg='';aiNotes=[];re()};
  $('#mDel').onclick=()=>A.confirmBox(`Delete everything entered manually for Unit ${u}?`,()=>{delete P.manual[u];saveP();manualU=null;re()});
  document.querySelectorAll('[data-m]').forEach(i=>i.oninput=()=>{const[a,b]=i.dataset.m.split('.');m[a][b]=i.value;touch();if(i.dataset.m==='gw.adm'){const g=document.querySelector('[data-m="opd.gw"]');if(g)g.placeholder=i.value}});
  document.querySelectorAll('[data-pk]').forEach(i=>i.oninput=()=>{m.pkg[i.dataset.pk]=i.value;touch()});
  document.querySelectorAll('[data-r]').forEach(i=>i.oninput=i.onchange=()=>{const[k,n,f]=i.dataset.r.split('.');m[k][+n][f]=i.value;touch();if(k==='morb')$('#mTot').textContent=mTot(m.morb)});
  document.querySelectorAll('[data-mt]').forEach(i=>i.onchange=()=>{const x=m.morb[+i.dataset.r.split('.')[1]],was=x.t;x.t=i.value;if(x.t!==was){const g=x.t?A.mgr(x.t):[0,0];if(!g[0])x.cd='';if(!g[1])x.sh='';if(mNeed(x.t))x.n='1';else if(mNeed(was))x.n=''}touch();re()});
  document.querySelectorAll('[data-radd]').forEach(b=>b.onclick=()=>{m[b.dataset.radd].push({});touch();re()});
  document.querySelectorAll('[data-rdel]').forEach(b=>b.onclick=()=>{const[k,n]=b.dataset.rdel.split('.');m[k].splice(+n,1);touch();re()});
}
/* ---------- read a unit's sheets with Claude ---------- */
const CLAUDE_APP='https://claude.ai/artifact/3iKmuuzPb2mhcPEnemFhHg';
let sampleFn,maxImg=0,aiFiles=[],aiBusy=null,aiMsg='',aiNotes=[],aiUndo={};
(async()=>{try{sampleFn=window.claude&&claude.use?await claude.use('sample'):null}catch(e){sampleFn=null}
  if(sampleFn){try{const l=await sampleFn.limits();maxImg=l.images?l.images.maxCount:0}catch(e){maxImg=0}}
  refreshAI()})();
const isImg=f=>/^image\//.test(f.type)||/\.(jpe?g|png|webp|gif|heic)$/i.test(f.name);
const NAME_COL=/^\s*(patient'?s?\s*)?name\s*$/i;
async function xlsxText(file){
  const z=await JSZip.loadAsync(file);
  const X=async p=>z.file(p)?new DOMParser().parseFromString(await z.file(p).async('string'),'application/xml'):null;
  const tags=(d,t)=>d?[...d.getElementsByTagName(t)]:[];
  const strs=tags(await X('xl/sharedStrings.xml'),'si').map(si=>tags(si,'t').map(t=>t.textContent).join(''));
  const st=await X('xl/styles.xml'),fmt={};tags(st,'numFmt').forEach(n=>fmt[n.getAttribute('numFmtId')]=n.getAttribute('formatCode'));
  const xf=st&&st.getElementsByTagName('cellXfs')[0]?tags(st.getElementsByTagName('cellXfs')[0],'xf').map(x=>+x.getAttribute('numFmtId')):[];
  const isDate=id=>(id>=14&&id<=22)||(id>=45&&id<=47)||(fmt[id]&&/[dmyh]/i.test(fmt[id].replace(/"[^"]*"|\[[^\]]*\]/g,'')));
  const rel={};tags(await X('xl/_rels/workbook.xml.rels'),'Relationship').forEach(r=>rel[r.getAttribute('Id')]=r.getAttribute('Target'));
  const out=[];
  for(const s of tags(await X('xl/workbook.xml'),'sheet')){
    const tg=rel[s.getAttribute('r:id')];if(!tg)continue;
    const d=await X(tg.startsWith('/')?tg.slice(1):'xl/'+tg);const rows=[];
    tags(d,'row').forEach(r=>{const row=[];tags(r,'c').forEach(c=>{
      const col=(c.getAttribute('r')||'').replace(/\d+/g,'').split('').reduce((a,ch)=>a*26+ch.charCodeAt(0)-64,0)-1;
      const t=c.getAttribute('t'),v=c.getElementsByTagName('v')[0];let x=v?v.textContent:'';
      if(t==='s')x=strs[+x]||'';else if(t==='inlineStr')x=tags(c,'t').map(e=>e.textContent).join('');
      else if(t==='b')x=x==='1'?'yes':'';
      else if(x!==''&&!t&&isDate(xf[+c.getAttribute('s')||0])){const n=+x,dt=new Date(Math.round((n-25569)*864e5));
        x=n<1?dt.toISOString().slice(11,16):dt.toISOString().slice(0,10)+(n%1?' '+dt.toISOString().slice(11,16):'')}
      if(!t&&/^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(x)){const n=+x;x=Number.isInteger(n)?String(n):String(+n.toFixed(4))}
      if(col>=0)row[col]=String(x).trim().slice(0,160)});
      if(row.some(Boolean))rows.push(row)});
    if(!rows.length)continue;
    const head=rows.find(r=>r.filter(Boolean).length>1)||[];const drop=new Set(head.map((h,i)=>NAME_COL.test(h||'')?i:-1).filter(i=>i>=0));
    out.push(`### Sheet "${s.getAttribute('name')}"\n`+rows.map(r=>[...r].map((v,i)=>drop.has(i)?'':v||'').join('\t').replace(/\t+$/,'')).join('\n'));
  }
  return out.join('\n\n');
}
async function docxText(file){
  const z=await JSZip.loadAsync(file),d=new DOMParser().parseFromString(await z.file('word/document.xml').async('string'),'application/xml');
  const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',txt=n=>[...n.getElementsByTagNameNS(W,'t')].map(t=>t.textContent).join('');
  const out=[];[...d.getElementsByTagNameNS(W,'body')[0].children].forEach(b=>{
    if(b.localName==='tbl')[...b.getElementsByTagNameNS(W,'tr')].forEach(tr=>out.push([...tr.getElementsByTagNameNS(W,'tc')].map(txt).join('\t')));
    else{const t=txt(b);if(t.trim())out.push(t)}});
  return out.join('\n');
}
async function pptxText(file){
  const z=await JSZip.loadAsync(file),A1='http://schemas.openxmlformats.org/drawingml/2006/main',txt=n=>[...n.getElementsByTagNameNS(A1,'t')].map(t=>t.textContent).join(''),out=[];
  const L=Object.keys(z.files).map(k=>/^ppt\/slides\/slide(\d+)\.xml$/.exec(k)).filter(Boolean).sort((a,b)=>a[1]-b[1]);
  for(const [k,n] of L){const d=new DOMParser().parseFromString(await z.file(k).async('string'),'application/xml'),rows=[];
    [...d.getElementsByTagNameNS(A1,'tr')].forEach(tr=>rows.push([...tr.getElementsByTagNameNS(A1,'tc')].map(txt).join('\t')));
    [...d.getElementsByTagNameNS(A1,'p')].forEach(q=>{let e=q;while(e&&e.localName!=='tc')e=e.parentElement;const t=txt(q);if(!e&&t.trim())rows.unshift(t)});
    if(rows.length)out.push(`### Slide ${n}\n`+rows.join('\n'))}
  return out.join('\n\n').slice(0,150000)}
/* ---------- PDFs: each page is turned into a picture on this device. The reader (pdf.js, Mozilla) is fetched only when a PDF is used ---------- */
const isPdf=f=>f.type==='application/pdf'||/\.pdf$/i.test(f.name);
const PDF_MAX=40;let pdfLib=null;
const script=src=>new Promise((ok,no)=>{const e=document.createElement('script');e.src=src;e.onload=ok;e.onerror=()=>{e.remove();no(new Error('The PDF reader could not be loaded. Check the internet and try again.'))};document.head.appendChild(e)});
const pdfReady=()=>pdfLib||(pdfLib=(async()=>{await script('pdf/pdf.worker.min.js');await script('pdf/pdf.min.js');const L=window.pdfjsLib;L.GlobalWorkerOptions.workerSrc='pdf/pdf.worker.min.js';return L})().catch(e=>{pdfLib=null;throw e}));
/* isEvalSupported:false: a PDF must never be able to run code here */
async function pdfRead(file,{pics=true,text=true,max=PDF_MAX,signal,step}={}){
  const L=await pdfReady();let doc;
  try{doc=await L.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,enableXfa:false}).promise}
  catch(e){throw new Error(e.name==='PasswordException'?'locked with a password':'damaged, or not a PDF')}
  const out={pages:doc.numPages,imgs:[],text:''},T=[];
  try{for(let i=1;i<=Math.min(doc.numPages,max);i++){
    if(signal&&signal.aborted)throw {code:'cancelled'};
    step&&step(i,Math.min(doc.numPages,max));
    const pg=await doc.getPage(i);
    if(text){const rows=[];(await pg.getTextContent()).items.forEach(t=>{if(!t.str.trim())return;const x=t.transform[4],y=t.transform[5],w=rows.find(r=>Math.abs(r.y-y)<4);w?w.c.push([x,t.str]):rows.push({y,c:[[x,t.str]]})});
      const s=rows.sort((a,b)=>b.y-a.y).map(r=>r.c.sort((a,b)=>a[0]-b[0]).map(c=>c[1].trim()).join('\t')).join('\n');if(s)T.push(`### Page ${i}\n${s}`)}
    if(pics){const v=pg.getViewport({scale:1}),vp=pg.getViewport({scale:Math.min(4,1800/Math.max(v.width,v.height))}),c=document.createElement('canvas');c.width=Math.round(vp.width);c.height=Math.round(vp.height);
      await pg.render({canvasContext:c.getContext('2d',{alpha:false}),viewport:vp,background:'#fff'}).promise;
      const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.88));c.width=c.height=0;if(!b)throw new Error('this phone ran out of memory');
      out.imgs.push(new File([b],file.name.replace(/\.pdf$/i,'')+' p'+i+'.jpg',{type:'image/jpeg'}))}
    pg.cleanup()}}finally{doc.destroy()}
  out.text=T.join('\n\n').slice(0,100000);return out}
const canRead=f=>isImg(f)||isPdf(f)||/\.(xlsx|docx|pptx|csv|txt|tsv)$/i.test(f.name);
const saveAs=f=>/\.xls[bm]?$|\.ods$|\.numbers$/i.test(f.name)?'save it as .xlsx or PDF':'save it as PDF';
async function fileTexts(){
  const parts=[],skipped=[];
  for(const f of aiFiles){if(isImg(f)||isPdf(f))continue;
    try{if(/\.xlsx$/i.test(f.name))parts.push(`## File "${f.name}" (Excel; name columns removed)\n`+await xlsxText(f));
      else if(/\.docx$/i.test(f.name))parts.push(`## File "${f.name}" (Word)\n`+await docxText(f));
      else if(/\.pptx$/i.test(f.name))parts.push(`## File "${f.name}" (PowerPoint)\n`+await pptxText(f));
      else if(/\.(csv|txt|tsv)$/i.test(f.name))parts.push(`## File "${f.name}"\n`+(await f.text()).slice(0,150000));
      else skipped.push(`${f.name} (${saveAs(f)})`)}catch(e){skipped.push(f.name+' (could not be opened)')}}
  return {text:parts.join('\n\n'),skipped};
}
function aiPrompt(u,text,nImg,sofar){
  const L=a=>a.map(x=>JSON.stringify(x)).join(', ');
  return `You are helping the presenter of a General Surgery department's monthly morbidity and audit meeting. Read Unit ${u}'s sheets for ${mLabel(P.month)} and turn them into the counts below.

The files may hold more than one unit (for example Units III and VII together). Use only Unit ${u}: rows whose UNIT column is ${u}, or sheets/sections titled for Unit ${u} (e.g. "MISC-${u}"). If nothing says which unit, treat everything as Unit ${u}. Ignore entries outside ${mLabel(P.month)} when dates are shown.

Reply with only one JSON object of this shape. Leave a key out when the sheets don't give it; never guess a number.
{
 "ot": {OT cases by classification; keys exactly from: ${L(OT_CLASSES)}},
 "scopy": {totals (IP + OP); keys exactly from: ${L(SCOPIES)}. "Endoscopy", "OGD" and "UGI" mean "UGI scopy"},
 "minor": {"ip": minor OT cases for in-patients, "op": minor OT cases for OPD patients},
 "gw": {"adm": general ward admissions, "ot": OT cases in the general ward, "srpE": cases eligible for SRP, "srpD": SRP done},
 "opd": {"days": number of OPD days, "pts": total OPD patients, "adm": total admissions on the unit's OPD days, "gw": how many of those were general ward, only if given separately},
 "res": {new resources used; keys exactly from: ${L(RESOURCES)}},
 "morb": [{"t": one of ${L(MORB_T)}, "n": number of patients, "cd": Clavien-Dindo grade, one of ${L(A.CD.slice(1))}, "sh": Southampton grade, one of ${L(A.SOUTH.slice(1))}, "g": short detail for the slide if any, without names}]; for Surgical site infection, Wound dehiscence and Seroma give one entry per patient with n 1; leave "cd" and "sh" out when the sheet does not give them; Superficial thrombophlebitis has no grades,
 "pan": [{"ip": 8-digit IP number, "dx": diagnosis, "a": "Mild" | "Moderate" | "Severe" (revised Atlanta), "ab": antibiotics used and reason}],
 "ca": [{"dx": carcinoma case, "p": procedure, "y": lymph node yield like "5/24", "s": the standard}],
 "pkg": {general ward package bills, only when per-patient amounts are listed; keys exactly from: ${L(PACKAGES.slice(1))}; each value a list like ["26685 (ABARK)", "19850"]},
 "notes": [short notes on anything unreadable, unclear, contradictory or assumed]
}
Rules: whole numbers only. Never put patient names in the reply. If a ready-made summary (such as a MISC sheet) and a patient-level list disagree, use the summary and say so in "notes". Superficial thrombophlebitis and other complications listed as counts go in "morb".
${sofar?`\nThese counts were already read from the earlier pages of the same sheets. Return the complete, updated object: add what the new pages show and do not count anything twice.\n${JSON.stringify(sofar)}\n`:''}${nImg?`\n${typeof nImg==='string'?nImg:nImg+' photo(s) or page(s) of the sheets are attached.'} If a page is given both as a picture and as text, it is the same page: count it once.`:''}${text?`\n\nThe sheets as text (tables may have lost their exact columns):\n${text}`:''}`;
}
function parseLoose(t){if(t&&typeof t==='object')return t;const s=String(t||''),a=s.indexOf('{'),b=s.lastIndexOf('}');if(a<0||b<a)throw new Error('no JSON');return JSON.parse(s.slice(a,b+1))}
function applyAI(u,j){
  const m=P.manual[u];aiUndo[u]=JSON.stringify(m);let n=0;
  const pick=(list,k)=>list.find(x=>x.toLowerCase()===String(k).toLowerCase().trim());
  const nums=(k,keys)=>{const o=j[k];if(!o||typeof o!=='object')return;Object.entries(o).forEach(([kk,v])=>{const key=pick(keys,kk);if(key&&v!==null&&v!==''&&isFinite(+v)){m[k][key]=String(Math.round(+v));n++}})};
  nums('ot',OT_CLASSES);nums('scopy',SCOPIES);nums('minor',['ip','op']);nums('gw',['adm','ot','srpE','srpD']);nums('opd',['days','pts','adm','gw']);nums('res',RESOURCES);
  if(Array.isArray(j.morb)&&j.morb.length){m.morb=j.morb.map(x=>({t:pick(MORB_T,x.t||'')||'Other',n:String(Math.round(+x.n)||''),cd:pick(A.CD.slice(1),x.cd||'')||'',sh:pick(A.SOUTH.slice(1),x.sh||'')||'',g:String(x.g||'')+(pick(MORB_T,x.t||'')?'':` ${x.t||''}`)}));n+=m.morb.length}
  if(Array.isArray(j.pan)&&j.pan.length){m.pan=j.pan.map(x=>({ip:String(x.ip||'').replace(/\D/g,''),dx:String(x.dx||''),a:pick(['Mild','Moderate','Severe'],x.a||'')||'',ab:String(x.ab||'')}));n+=m.pan.length}
  if(Array.isArray(j.ca)&&j.ca.length){m.ca=j.ca.map(x=>({dx:String(x.dx||''),p:String(x.p||''),y:String(x.y||''),s:String(x.s||'')}));n+=m.ca.length}
  if(j.pkg&&typeof j.pkg==='object')Object.entries(j.pkg).forEach(([k,v])=>{const key=pick(PACKAGES.slice(1),k);const arr=Array.isArray(v)?v:String(v||'').split('\n');if(key&&arr.filter(Boolean).length){m.pkg[key]=arr.map(String).filter(Boolean).join('\n');n++}});
  m.updated=new Date().toISOString();saveP();result=null;
  aiNotes=Array.isArray(j.notes)?j.notes.map(String):[];
  ['Morbidity','Endoscopies','OT cases by classification','Minor cases, general ward &amp; OPD','New resources','Pancreatitis','Lymph node yield','Cost slides (general ward)'].forEach(s=>openSecs.add(s));
  return n;
}
function aiBox(u){
  const list=aiFiles.map((f,i)=>`<li>${esc(f.name)}${!sampleFn&&(isImg(f)||isPdf(f)||!canRead(f))?' <b>(attach)</b>':sampleFn&&!canRead(f)?` <b>(cannot be read here: ${saveAs(f)})</b>`:''} <button class="sm" data-aix="${i}">Remove</button></li>`).join('');
  const nImg=aiFiles.filter(f=>isImg(f)||isPdf(f)).length,nAtt=aiFiles.filter(f=>isImg(f)||isPdf(f)||!canRead(f)).length;
  return `<b>Fill this form from Unit ${esc(u)}'s sheets with Claude</b>
  <p class="note">Add the unit's sheets in any form: PDF, clear photos (one sheet per photo), Excel, Word or PowerPoint. Claude reads them and fills the form below. <b>Check every section before making the presentation.</b></p>
  <label class="f">Sheets (PDF, photos, Excel, Word, PowerPoint or CSV)<input type="file" id="aiF" multiple></label>
  ${list?`<ul style="margin:6px 0">${list}</ul>`:''}
  <p class="note"><b>Needs your own Claude account:</b> reading uses the Claude account of the person signed in, never anyone else's, and counts toward that person's own usage.</p>
  <p class="note keep"><b>Privacy:</b> the sheets go to Claude (Anthropic) under your Claude account. Name columns are removed from Excel files before sending; photos, PDFs and other files are sent as they are, so cover or crop out patient names if your department requires it. Claude is told not to return names.</p>
  ${sampleFn?`<div class="row"><button class="pri" id="aiGo" ${aiBusy||!aiFiles.length?'disabled':''}>Read with Claude</button>${aiBusy?'<button id="aiStop">Stop</button>':''}</div>
    ${nImg&&!maxImg?'<p class="warn">Photos and scanned PDFs cannot be sent from this view. Use Excel or a typed PDF, or the copy-and-paste way below.</p>':''}`:
  sampleFn===undefined?'<p class="note">Checking whether Claude is available here…</p>':
  `<p>Claude can read the sheets for you when this app is opened inside Claude: <a href="${CLAUDE_APP}" target="_blank" rel="noopener">open the app in Claude</a> (do the presenter work there). It asks for the same presenter key.</p>`}
  <details ${sampleFn?'':'open'}><summary>Or copy and paste with any Claude chat</summary>
    <ol class="note" style="padding-left:20px"><li>Tap <b>Copy instructions</b>, open a Claude chat, paste them, and attach ${nAtt?(nAtt===1?'the file':`the ${nAtt} files`)+' marked “attach”':'the sheets: PDFs, photos or any other file'}.</li><li>Copy Claude's whole answer and paste it here.</li></ol>
    <div class="row"><button id="aiCopy">Copy instructions</button></div>
    <label class="f">Claude's answer<textarea id="aiPaste" rows="3" placeholder="Paste the answer (it starts with {)"></textarea></label>
    <button id="aiApply">Fill the form from this answer</button></details>
  ${aiMsg?`<p id="aiSt" aria-live="polite">${esc(aiMsg)}</p>`:'<p id="aiSt" aria-live="polite"></p>'}
  ${aiNotes.length?`<div class="warn"><b>Claude's notes:</b><ul>${aiNotes.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:''}
  ${aiUndo[u]?'<button class="sm" id="aiUndo">Undo what Claude filled</button>':''}`;
}
function refreshAI(){const b=$('#aiBox');if(b&&manualU){b.innerHTML=aiBox(manualU);bindAI(manualU)}}
function bindAI(u){
  const g=id=>document.getElementById(id),st=t=>{aiMsg=t;const e=g('aiSt');if(e)e.textContent=t};
  if(g('aiF'))g('aiF').onchange=e=>{aiFiles.push(...e.target.files);aiMsg='';refreshAI()};
  document.querySelectorAll('[data-aix]').forEach(b=>b.onclick=()=>{aiFiles.splice(+b.dataset.aix,1);refreshAI()});
  if(g('aiStop'))g('aiStop').onclick=()=>aiBusy&&aiBusy.abort();
  if(g('aiGo'))g('aiGo').onclick=async()=>{
    const ctl=aiBusy=new AbortController();aiNotes=[];refreshAI();
    try{
      st('Preparing the files…');let {text,skipped}=await fileTexts();const imgs=maxImg?aiFiles.filter(isImg):[];
      for(const f of aiFiles.filter(isPdf)){try{const left=PDF_MAX-(maxImg?imgs.length:0);if(left<1){skipped.push(f.name+' (too many pages at once)');continue}
          const x=await pdfRead(f,{pics:!!maxImg,max:left,signal:ctl.signal,step:(i,n)=>st(`Opening ${f.name}: page ${i} of ${n}…`)});
          imgs.push(...x.imgs);if(x.text)text+=`${text?'\n\n':''}## File "${f.name}" (PDF)\n${x.text}`;
          if(!maxImg&&!x.text)skipped.push(f.name+' (a scan: its pages cannot be sent from this view)');else if(x.pages>left)skipped.push(`${f.name} from page ${left+1}`)}
        catch(e){if(e.code==='cancelled')throw e;skipped.push(`${f.name} (${e.message||'could not be opened'})`)}}
      const per=Math.max(1,maxImg||1);
      const batches=[];for(let i=0;i<imgs.length;i+=per)batches.push(imgs.slice(i,i+per));if(!batches.length)batches.push([]);
      if(!text&&!imgs.length)throw {code:'nothing',why:skipped.join(', ')};
      let sofar=null;
      for(let b=0;b<batches.length;b++){
        st(batches.length>1?`Claude is reading part ${b+1} of ${batches.length}… (this can take a minute or two)`:'Claude is reading the sheets… (this can take a minute or two)');
        const opts={signal:ctl.signal,modelTier:'complex',cache:false};if(batches[b].length)opts.images=batches[b];
        sofar=await sampleFn.json(aiPrompt(u,b===0?text:'',batches[b].length,sofar),opts);
      }
      const n=applyAI(u,parseLoose(sofar));aiBusy=null;
      aiMsg=`Done: ${n} field(s) filled from the sheets${skipped.length?`. Not read: ${skipped.join(', ')}`:''}. Check each section below.`;A.render();
    }catch(e){aiBusy=null;
      aiMsg=e.code==='cancelled'?'Stopped.':e.code==='nothing'?(e.why?'Nothing could be read: '+e.why+'.':'Add the sheets first.'):e.code==='not_granted'?'Claude was not allowed to read the sheets. Use the copy-and-paste way instead.':
        e.code==='rate_limited'?'Your Claude usage limit was reached. Try again later.':e.code==='invalid_json'?"Claude's answer could not be read. Try again, or use fewer photos or pages at a time.":
        e.code==='image_rejected'?'One of the photos or pages could not be used. Try a clearer or smaller one.':e.code==='prompt_too_large'?'The files are too large. Remove sheets that are not needed.':
        'Claude could not finish ('+(e.code||e.message||'error')+'). Try again.';refreshAI()}};
  if(g('aiCopy'))g('aiCopy').onclick=async()=>{const {text}=await fileTexts(),n=aiFiles.filter(f=>isImg(f)||isPdf(f)||!canRead(f)).length,t=aiPrompt(u,text,n||!text?'The sheets are attached to this message as files.':0,null);
    try{await navigator.clipboard.writeText(t);toast('Copied – paste it in a Claude chat')}catch(e){dialog(`<textarea style="min-height:220px">${esc(t)}</textarea><button id="dx">Close</button>`,d=>$('#dx').onclick=()=>d.close())}};
  if(g('aiApply'))g('aiApply').onclick=()=>{try{const n=applyAI(u,parseLoose(g('aiPaste').value));aiMsg=`Filled ${n} field(s). Check each section below.`;A.render()}catch(e){st("That doesn't look like Claude's answer. Copy the whole reply, including the { and }.")}};
  if(g('aiUndo'))g('aiUndo').onclick=()=>{P.manual[u]=JSON.parse(aiUndo[u]);delete aiUndo[u];aiNotes=[];aiMsg='Undone.';saveP();result=null;A.render()};
}
const prevMonth=m=>{let[y,mm]=m.split('-').map(Number);mm--;if(!mm){mm=12;y--}return y+'-'+String(mm).padStart(2,'0')};

/* ---------- checks ---------- */
function checks(u){
  const D=P.units[u];if(!D)return P.manual[u]?{r:manualR(P.manual[u]),L:[['info','Entered manually by the presenter from the unit\'s sheets (only the OPD days are checked)'],...opdRow(u).L.map(t=>['warn',t])]}:null;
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
  opdRow(u).L.forEach(t=>L.push(['warn',t]));
  return {r,L};
}
/* ---------- are all OPD days accounted for? ----------
   Units I to VI have Monday to Saturday; each Sunday belongs to one unit, as per the roster. So every day of the month is one unit's OPD day. */
const over=()=>P.month<ym(A.today());   // the month is finished
function opdRow(u){const D=P.units[u],M=P.manual[u],pl=A.opdPlan(u,P.month),L=[],W=l=>l.map(A.fmtW).join(', ');
  if(D){const E=(D.opd||[]).filter(x=>ym(x.date)===P.month&&!x.off),has=E.filter(A.opdHas),du=A.sunDuty({...D,unit:u},P.month),sun=du.act,miss=A.opdMiss({...D,unit:u},P.month);
    const odd=has.filter(x=>A.wdOf(x.date)!==0&&!pl.fixed.includes(x.date)).map(x=>x.date),dup=[...new Set(has.filter((x,i)=>has.findIndex(y=>y.date===x.date)!==i).map(x=>x.date))];
    if(miss.length)L.push(`OPD: no number for ${W(miss)}`);if(odd.length)L.push(`OPD: ${W(odd)} entered, but the unit's day is ${pl.wd}`);if(dup.length)L.push(`OPD: ${W(dup)} entered twice`);if(sun.length>1)L.push(`OPD: more than one Sunday duty (${W(sun)})`);const gone=!!pl.sun&&!du.days.includes(pl.sun);
    return {u,pl,sun,sw:du.sw,gone,days:has.length,past:has.filter(x=>over()||x.date<A.today()).length,pts:has.reduce((a,x)=>a+(+x.n||0),0),L}}
  if(M){const n=nv(M.opd.days),on=pl.sun,want=pl.fixed.length+(on?1:0);
    if(over()&&n!==want)L.push(`OPD: ${n} days typed, but ${pl.fixed.length} ${pl.wd}s${on?` and ${A.fmtW(on)}`:', with no Sunday,'} make ${want}`);
    return {u,pl,sun:on?[on]:[],hand:true,gone:false,days:n,past:n,pts:nv(M.opd.pts),L}}
  return {u,pl,sun:[],days:null,past:0,pts:0,L}}
function opdTally(){const T=UNITS.map(opdRow);T.filter(x=>x.hand).forEach(x=>{if(T.some(y=>!y.hand&&y.sun.includes(x.sun[0])))x.sun=[]});   // only a total was typed: the Sunday is the roster's, unless another unit entered it
  const L=[],pl=T[0].pl,none=T.filter(x=>x.days===null).map(x=>x.u),done=over();
  const S=pl.sundays.map(d=>({d,u:T.filter(x=>x.sun.includes(d)).map(x=>x.u)}));
  S.filter(x=>x.u.length>1).forEach(x=>L.push(`${A.fmtW(x.d)}: Units ${x.u.join(' and ')} both say it was their Sunday duty`));
  S.forEach(x=>{x.by=A.sunUnit(x.d)});const R=Object.fromEntries(T.map(x=>[x.u,x]));
  /* changes of the roster, one sentence each. Agreed = the other unit's own entry says the same */
  const swaps=[];T.forEach(x=>{const act=x.sun.find(d=>d!==x.pl.sun)||'';if(x.sw){const y=R[x.sw.by],other=!x.sw.of||(y&&y.sun.includes(x.sw.of)),yours=!act||!A.sunUnit(act)||(R[A.sunUnit(act)]||{}).gone;
      swaps.push({t:A.sunSay(x.u,x.sw,act),ok:!!(other&&yours),who:[...new Set([x.u,x.sw.by,act&&A.sunUnit(act)])].filter(Boolean)})}
    else if(act&&A.sunUnit(act)&&!T.some(y=>y.sw&&y.sw.by===x.u&&y.sw.of===act))swaps.push({t:`Unit ${x.u} entered ${A.fmtW(act)}, which is Unit ${A.sunUnit(act)}’s by the roster.`,ok:false,who:[x.u,A.sunUnit(act)]})});
  swaps.filter(x=>!x.ok).forEach(x=>L.push(`${x.t} Verify with the PGs of Units ${x.who.join(' and ')}`));
  const free=S.filter(x=>!x.u.length&&(done||x.d<A.today())&&(!x.by||R[x.by].gone)).map(x=>x.d);if(free.length&&!none.length)L.push(`No unit has entered a duty for ${free.map(A.fmtW).join(', ')}`);
  T.forEach(x=>x.L.forEach(t=>L.push(`Unit ${x.u}: ${t.replace(/^OPD: /,'')}`)));
  const due=pl.all.filter(d=>done||d<A.today()).length,got=T.reduce((a,x)=>a+x.past,0);
  if(!none.length&&got!==due)L.push(`${got} OPD days are entered in all, but ${done?'the month has':'so far there should be'} ${due}`);
  return {T,S,L,due,got,none,done,free,swaps}}
/* the month as a calendar: one column for each unit's day, so a gap or an overlap stands out */
let calD='';
function opdCal(t){const T=Object.fromEntries(t.T.map(x=>[x.u,x])),lead=(A.wdOf(T.I.pl.all[0])+6)%7,past=d=>t.done||d<A.today();
  const on=(u,d)=>P.units[u]?(P.units[u].opd||[]).filter(x=>x.date===d&&!x.off):[];
  const cell=d=>{const wd=A.wdOf(d),own=wd?[UNITS[wd-1]]:(l=>{const by=A.sunUnit(d);return l.length||!by||T[by].gone?l:[by]})(UNITS.filter(u=>T[u].sun.includes(d))),also=UNITS.filter(u=>!own.includes(u)&&on(u,d).some(A.opdHas)),all=[...own,...also],hand=u=>!P.units[u]&&!!P.manual[u];
    let k='ok',m='',q='';const nums=all.map(u=>{const l=on(u,d).filter(A.opdHas);return hand(u)?`Unit ${u}: only its total was typed`:T[u].days===null?`Unit ${u}: not loaded`:l.length?`Unit ${u}: ${l.map(x=>x.n).join(' and ')} patients`:`Unit ${u}: no number`});
    if(all.length>1){k='two';m='Two units on one day. '}
    else if(!own.length){k=past(d)?'gap':'no';const by=t.S.find(x=>x.d===d).by;m=(past(d)?(t.none.length?'No unit so far.':'No unit has entered this Sunday.'):'No unit yet.')+(by?` By the roster it is Unit ${by}’s, but it said no.`:'');q=by?by+'?':''}
    else{const u=own[0],l=on(u,d).filter(A.opdHas);if(T[u].days===null)k='no';else if(hand(u))k=T[u].L.length?'ask':'ok';else if(l.length>1){k='two';m='Entered twice. '}else if(!l.length)k=past(d)?'gap':'no';}
    const sum=all.reduce((a,u)=>a+on(u,d).filter(A.opdHas).reduce((b,x)=>b+(+x.n||0),0),0);
    return {d,k,t:`${A.fmtW(d)}: ${m}${nums.join(', ')}`,u:all.join('+')||q||'?',n:k==='gap'?'missing':k==='two'?'overlap':k==='ask'?'check':k==='no'?'':all.some(hand)?'✓':sum}};
  const L=T.I.pl.all.map(cell),cur=L.find(x=>x.d===calD)||null,has=k=>L.some(x=>x.k===k);
  return `<div class="ocal" role="grid" aria-label="OPD days of ${esc(mLabel(P.month))}">${UNITS.map((u,i)=>`<span class="och">${['Mon','Tue','Wed','Thu','Fri','Sat'][i]}<b>${u}</b></span>`).join('')}<span class="och sun">Sun<b>roster</b></span>${'<span></span>'.repeat(lead)}${L.map(x=>`<button class="oc ${x.k}${A.wdOf(x.d)===0?' sun':''}" data-cd="${x.d}" aria-label="${esc(x.t)}" aria-pressed="${x.d===calD}"><i>${+x.d.slice(8)}</i><b>${x.u}</b><small>${x.n}</small></button>`).join('')}</div>
    <p class="note keep" id="calT" aria-live="polite">${cur?esc(cur.t):'Tap a day for details. The small number is the patients seen.'}</p>
    <p class="ockey note keep">${[['ok','entered'],['gap','missing'],['two','overlap'],['ask','total does not match'],['no','not yet, or unit not loaded']].filter(x=>has(x[0])).map(([k,l])=>`<span><i class="oc ${k}"></i>${l}</span>`).join('')}</p>`}
/* the presenter changes the roster: one Sunday and its unit; every later Sunday follows, on every phone */
function rosterAsk(){const S=A.opdPlan('I',P.month).sundays,ros=()=>A.cloud.state().C.ros||[],w=calD&&S.includes(calD)?calD:'';
  A.dialog(`<h3 style="margin-top:0">Change the Sunday roster</h3><p class="note keep">Only if the order itself has changed. If two units just swapped, their PGs note it in their OPD tab and the order stays.</p>
    <p><b>From which Sunday?</b></p><div class="chk yn">${S.map(d=>`<label><input type="radio" name="rsD" value="${d}" ${d===w?'checked':''}>${A.fmtW(d)}<small class="sut">now ${A.sunUnit(d)||'–'}</small></label>`).join('')}</div>
    <p><b>Which unit has that Sunday?</b></p><div class="chk yn">${UNITS.map(u=>`<label><input type="radio" name="rsU" value="${u}">Unit ${u}</label>`).join('')}</div>
    <p class="note keep" id="rsT" aria-live="polite"></p><p id="rsE" class="note keep" style="color:var(--bad);font-weight:700" aria-live="polite"></p>
    <div class="row"><button class="pri" id="rsG">Change it for all units</button><button id="rsX">Cancel</button></div>
    ${ros().length?`<p style="margin-top:14px"><b>Changes made so far</b></p>${ros().slice(-4).reverse().map(([d,u])=>`<div class="row" style="justify-content:space-between"><span>From ${d.slice(8)}/${d.slice(5,7)}/${d.slice(2,4)}: Unit ${esc(u)}</span><button class="sm" data-rs="${esc(d)}">Take back</button></div>`).join('')}`:''}`,dl=>{
    const v=n=>{const e=document.querySelector(`[name=${n}]:checked`);return e?e.value:''},next=d=>{const x=new Date(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8)+7),p=n=>String(n).padStart(2,'0');return x.getFullYear()+'-'+p(x.getMonth()+1)+'-'+p(x.getDate())};
    const show=()=>{const d=v('rsD'),u=v('rsU');$('#rsE').textContent='';if(!d||!u){$('#rsT').textContent='';return}const r=[...ros().filter(x=>x[0]!==d),[d,u]],later=ros().filter(x=>x[0]>d);let z=d,o=[];for(let i=0;i<6;i++){o.push(`${A.fmtW(z)} Unit ${A.sunUnit(z,r)}`);z=next(z)}$('#rsT').textContent='Then: '+o.join(', ')+', and so on.'+(later.length?' An earlier change from '+A.fmtW(later[0][0])+' still applies after that.':'')};
    document.querySelectorAll('[name=rsD],[name=rsU]').forEach(e=>e.onchange=show);$('#rsX').onclick=()=>dl.close();
    const go=async(b,d,u,ok)=>{const t=b.textContent;b.disabled=true;b.textContent='Saving…';try{await A.cloud.roster(d,u);dl.close();result=null;A.render();toast(ok)}catch(e){if($('#rsE'))$('#rsE').textContent=e.message;b.disabled=false;b.textContent=t}};
    $('#rsG').onclick=e=>{const d=v('rsD'),u=v('rsU');if(!d||!u){$('#rsE').textContent='Choose the Sunday and the unit.';return}if(A.sunUnit(d)===u){$('#rsE').textContent=`${A.fmtW(d)} is already Unit ${u}’s.`;return}go(e.target,d,u,'Roster changed for all units')};
    document.querySelectorAll('[data-rs]').forEach(b=>b.onclick=()=>go(b,b.dataset.rs,'','Taken back'))})}
function opdBox(){const t=opdTally(),bad=t.L.length;if(t.none.length===6)return '';
  return `<details class="sub-item" id="pOpd" data-acc="chk" data-k="opd" ${chkOpen('opd',bad)}><summary><b>OPD days: ${t.got} of ${t.due}</b> · ${bad?`${bad} to check`:t.none.length?`waiting for Unit ${t.none.join(', ')}`:'all accounted for ✓'}</summary>
    ${t.swaps.some(x=>x.ok)?`<p class="note keep"><b>Sunday swaps, entered the same way by the units:</b> ${t.swaps.filter(x=>x.ok).map(x=>esc(x.t)).join(' ')}</p>`:''}
    ${bad?`<ul>${t.L.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}
    ${opdCal(t)}
    <p><button class="txt" id="rosB">Change the Sunday roster</button></p>
    <div class="scroll"><table class="slt"><thead><tr><th>Unit</th><th>OPD day</th><th class="n">In month</th><th>Sunday</th><th class="n">Entered</th></tr></thead><tbody>
    ${t.T.map(x=>`<tr><td><b>${x.u}</b></td><td>${x.pl.wd}</td><td class="n">${x.pl.fixed.length}</td><td>${x.sun.length?x.sun.map(d=>A.fmtW(d).slice(4)).join(', '):x.days===null||(x.pl.sun&&!x.gone)?(x.pl.sun?A.fmtW(x.pl.sun).slice(4):'–'):'–'}</td><td class="n">${x.days===null?'?':x.L.length?`<span class="tag w">${x.days}</span>`:x.days}</td></tr>`).join('')}</tbody></table></div>
    </details>`}
/* one row open at a time: the one last opened, else the first that needs attention */
let chkSeen=false;
const chkOpen=(k,bad)=>{const a=A.acOpen.chk;if(a?a===k:bad&&!chkSeen){chkSeen=true;return 'open'}return ''};

/* ---------- the slides' tables, as they will be filled: same numbers and words as in the presentation ---------- */
/* the numbers in brackets: the same month last year, read from that month's own presentation */
let lyPrev={};const lastYear=m=>(+m.slice(0,4)-1)+m.slice(4),lyOf=k=>k in lyPrev?lyPrev[k]:'?';
function readPrev(deck){const o={};deck.slides.forEach(sl=>{const T=norm([titleOf(sl),shapeText(sl)].join(' '));An(sl.doc,'tbl').forEach(tbl=>{const rows=rowsOf(tbl);if(!rows.length)return;const H=rows[0].map(textOf),c=norm(H.join(' | ')).includes('CLASSIFICATION');if(!c&&!T.includes('ENDOSCOP'))return;
  rows.slice(1).forEach(r=>{const l=norm(textOf(r[0])),k=(c?'c|':'e|')+(isTotal(l)?'T':c?l:scKey(l)||l);r.forEach((x,i)=>{const u=i&&(isTotal(H[i])?'T':unitOf(H[i]));if(u)o[k+'|'+u]=firstNum(textOf(x))})})})});return o}
const scKey=l=>l.includes('UGI')||l.includes('ENDO')?'UGI scopy':l.includes('COLON')?'Colonoscopy':l.includes('SIGMOID')?'Sigmoidoscopy':null;
function morbLines(u,r){const L=[];A.mgSort(Object.entries(slideMorb(u,r.morb))).forEach(([t,l],i)=>L.push(...(i?['']:[]),...A.mgLines(t,l,r.morbNote&&r.morbNote[t])));return L}
function slideTables(){const R={};UNITS.forEach(u=>R[u]=RU(u));const has1=UNITS.filter(u=>R[u]),tot=f=>has1.reduce((a,u)=>a+f(R[u]),0),val=(u,f)=>R[u]?f(R[u]):'?',morbN=r=>Object.values(r.morb).reduce((a,x)=>a+x.length,0);
  const pv=(n,k)=>tpl||lyInfo?`${n} (${lyOf(k)})`:n,cols=(L,p,f)=>L.map(([k,lab])=>[lab,...UNITS.map(u=>R[u]?pv(f(R[u],k),`${p}|${k==='T'?'T':p==='c'?norm(k):k}|${u}`):'?'),pv(tot(r=>f(r,k)),`${p}|${k==='T'?'T':p==='c'?norm(k):k}|T`)]);
  const rows=fs=>[...UNITS.map(u=>[u,...fs.map(f=>val(u,f))]),['Total',...fs.map(tot)]],num=n=>n===1?'1':String(n),uh=['Unit'];
  const inc=usgIn()&&(usgN().length||tplUsg),RS=RESOURCES.filter(k=>k!==USG||inc),pn=(r,ks)=>ks.reduce((a,k)=>a+(r.pkg[k]||[]).length,0);
  const T=[{k:'mo',t:'Morbidity',n:tot(morbN),head:['Unit','Morbidities','Total'],rows:UNITS.map(u=>[u,R[u]?morbLines(u,R[u]).filter(Boolean).join('\n')||'NIL':'?',val(u,morbN)])},
    {k:'en',t:'Endoscopies',n:tot(r=>SCOPIES.reduce((a,s)=>a+r.scopy[s].total,0)),head:['',...UNITS,'Total'],rows:cols([...SCOPIES.map(s=>[s,s]),['T','Total']],'e',(r,k)=>k==='T'?SCOPIES.reduce((a,s)=>a+r.scopy[s].total,0):r.scopy[k].total)},
    {k:'ot',t:'OT cases by classification',n:tot(r=>r.otTotal-r.otUnclassified),head:['',...UNITS,'Total'],rows:cols([...OT_CLASSES.map(c=>[c,c]),['T','Total']],'c',(r,k)=>k==='T'?r.otTotal-r.otUnclassified:r.ot[k])},
    {k:'mi',t:'Minor cases',n:tot(r=>r.minor.ip+r.minor.op),head:[...uh,'IP patients','OPD patients','Total'],rows:rows([r=>r.minor.ip,r=>r.minor.op,r=>r.minor.ip+r.minor.op])},
    {k:'gw',t:'General ward cases',n:tot(r=>r.gwAdm),head:[...uh,'General ward cases','OT cases','Eligible for SRP','SRP done'],rows:rows([r=>r.gwAdm,r=>r.gwOt,r=>r.srpE,r=>r.srpD])},
    {k:'op',t:'OPD and admissions',n:tot(r=>r.opdPts),head:[...uh,'OPD days','OPD patients','Admissions','General ward admissions'],rows:rows([r=>r.opdDays,r=>r.opdPts,r=>r.adm,r=>r.gwOpd])},
    {k:'pa',t:'Antibiotics in acute pancreatitis',n:tot(r=>r.pan.length),head:['Unit','Case','Revised Atlanta','Antibiotics'],rows:UNITS.map(u=>{const p=R[u]&&R[u].pan;return [u,...(!p?['?','?','?']:!p.length?['Nil','Nil','Nil']:[numbered(p.map(x=>`IP- ${x.ip} ${x.panT||x.dx}`)),numbered(p.map(x=>x.panA||'-')),numbered(p.map(x=>x.panAb||'Nil'))])]})},
    {k:'ln',t:'Lymph node yield',n:tot(r=>r.ca.length),head:['Unit','Case','Procedure','LN yield','Standard'],rows:UNITS.map(u=>{const c=R[u]&&R[u].ca;return [u,...['dx','caP','caY','caS'].map(k=>!c?'?':!c.length?'Nil':numbered(c.map(x=>x[k]||'-')))]})},
    {k:'rs',t:'New resources',n:tot(r=>RS.reduce((a,k)=>a+r.res[k],0)),head:[...uh,...RS,'Total'],rows:rows([...RS.map(k=>r=>r.res[k]),r=>RS.reduce((a,k)=>a+r.res[k],0)])}];
  const cost=PKMAP.map(([,ks])=>({t:ks[0].replace(/ –.*/,''),n:tot(r=>pn(r,ks)),head:['Unit','Patients',...(ks.length===2?['Unilateral','Bilateral']:['Cost'])],rows:UNITS.map(u=>{if(!R[u])return [u,'?',...ks.map(()=>'?')];const l=ks.map(k=>R[u].pkg[k]||[]);return [u,pn(R[u],ks)||'Nil',...l.map(costLines)]})}));
  T.splice(8,0,{k:'co',t:'Cost slides',n:cost.reduce((a,x)=>a+x.n,0),sub:cost});return T}
let tplUsg=false;
function slidesBox(){const tb=x=>`<div class="scroll"><table class="slt ${x.head.length===8&&!x.head[0]?'wd':''}"><thead><tr>${x.head.map((h,i)=>`<th class="${x.rows.every(r=>/^\d+( \((\d+|\?)\))?$|^\?$/.test(String(r[i])))?'n':''}">${esc(h)}</th>`).join('')}</tr></thead><tbody>${x.rows.map(r=>`<tr>${r.map(c=>`<td class="${/^\d+( \((\d+|\?)\))?$|^\?$/.test(String(c))?'n':''}">${esc(x.head.length>7?String(c).replace(' (','\n('):String(c))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const issue={op:opdTally().L.length};
  return `<div id="pSl">${slideTables().map(x=>`<details class="sub-item" data-acc="sl" data-k="${x.k}" ${A.acOpen.sl===x.k?'open':''}><summary><b>${x.t}</b> · ${x.n}${issue[x.k]?' <span class="tag w">OPD days to check</span>':''}</summary>
    ${x.sub?(x.sub.filter(c=>c.n).map(c=>`<h4>${esc(c.t)} · ${c.n}</h4>${tb({...c,rows:c.rows.filter(r=>r[1]!=='Nil')})}`).join('')||'<p>Nil</p>')+(x.sub.some(c=>!c.n)?`<p class="note keep"><b>None in any unit so far:</b> ${x.sub.filter(c=>!c.n).map(c=>esc(c.t)).join(', ')}</p>`:''):tb(x)}
    ${x.k==='rs'&&usgN().length&&(P.usg||{})[P.month]===undefined?'<p class="note keep">You will be asked whether to include Intra op USG before the presentation is made.</p>':''}</details>`).join('')}</div>`}

/* patients who may be the same person, in one unit or across units */
const pairs=()=>{const N=new Set(P.notSame||[]);return A.same?A.same.list(UNITS.filter(u=>P.units[u]).map(u=>({...P.units[u],unit:u})),P.month).filter(x=>!N.has(x.ids.join('|'))):[]};
const pairLine=x=>`${A.same.title(x)}: ${[x.a,x.b].filter(Boolean).map(z=>A.same.who(z,1)).join(' and ')}. ${x.why.join(', ')}.`;
function sameBox(){const L=pairs();if(!L.length)return UNITS.some(u=>P.units[u])?'<p><span class="tag ok">OK</span> No patient seems to be entered twice.</p>':'';
  const cross=L.filter(x=>x.b&&x.a.u!==x.b.u).length;
  return `<details class="sub-item" id="pSame" data-acc="chk" data-k="same" ${chkOpen('same',true)}><summary><b>${L.length} possible double ${L.length>1?'entries':'entry'}</b>${cross?` · ${cross} between units`:''}</summary>
    <p class="note keep">Similar names, dates, operations or IP numbers. Ask the unit to check the file. Nothing is changed by itself.</p>
    ${L.map(x=>`<div class="sub-item"><b>${esc(A.same.title(x))}</b> ${x.lvl===3?'<span class="tag w">likely</span>':''}${[x.a,x.b].filter(Boolean).map(z=>`<div>${esc(A.same.who(z,1))}</div>`).join('')}<div class="note keep">${esc(x.why.join(', '))}</div>${x.b?`<button class="sm" data-ns="${esc(x.ids.join('|'))}">Checked: hide this</button>`:''}</div>`).join('')}
    <button class="sm" id="pSameC">Copy this list</button></details>`}
/* morbidities the units typed themselves: the presenter decides whether each goes on the slide by name */
const othKey=(u,t)=>`${P.month}|${u}|${A.morbNorm(t)}`;
const othList=()=>UNITS.filter(u=>P.units[u]).flatMap(u=>{const G={};(RU(u).morb.Other||[]).forEach(x=>{const t=String(x.note||'').trim();if(!t)return;const k=othKey(u,t);(G[k]=G[k]||{k,u,t,n:0}).n++});return Object.values(G)});
const othSet=k=>(P.morbAdd||{})[k];   // the name for the slide, '' to keep as Other, undefined not decided
function othBox(){const L=othList();if(!L.length)return '';const w=L.filter(x=>othSet(x.k)===undefined).length;
  return `<details class="sub-item" id="pOth" data-acc="chk" data-k="oth" ${chkOpen('oth',w)}><summary><b>${L.length} other ${L.length>1?'morbidities':'morbidity'} typed by the units</b>${w?` · ${w} to decide`:''}</summary>
    <p class="note keep">Not in the usual list. Add each to its unit’s morbidity slide by name, or keep it counted as Other. You can correct the wording first.</p>
    ${L.map((x,i)=>{const v=othSet(x.k);return `<div class="sub-item"><b>Unit ${x.u}</b> · ${x.n} patient${x.n>1?'s':''}${v?` <span class="tag ok">on the slide</span>`:v===''?' <span class="tag">kept as Other</span>':''}
      <label class="f">Name on the slide<input data-oi="${i}" maxlength="60" value="${esc(v||x.t)}"></label>
      <div class="row" style="margin-top:8px"><button class="sm ${v===undefined?'pri':''}" data-oa="${i}">${v?'Save the wording':'Add to the slide'}</button>${v===''?'':`<button class="sm" data-ox="${i}">Keep as Other</button>`}</div></div>`}).join('')}</details>`}
/* the unit's morbidities as they go on its slide */
function slideMorb(u,mo){const O={},rest=[];Object.entries(mo).forEach(([t,l])=>{if(t!=='Other'||!P.units[u])O[t]=(O[t]||[]).concat(l)});
  if(P.units[u])(mo.Other||[]).forEach(x=>{const v=String(x.note||'').trim()&&othSet(othKey(u,x.note));if(!v){rest.push(x);return}
    const t=A.morbKnown(v)||Object.keys(O).find(k=>A.morbNorm(k)===A.morbNorm(v))||v;(O[t]=O[t]||[]).push(x)});
  if(rest.length)O.Other=rest;return O}
/* asked just before the presentation is made, only if there is something to decide */
const USG='Intra op USG',usgN=()=>UNITS.map(u=>{const r=RU(u);return [u,r?r.res[USG]:0]}).filter(x=>x[1]);
const usgIn=()=>!usgN().length||(P.usg||{})[P.month]!==false;
function askFirst(then){const N=usgN(),L=othList().filter(x=>othSet(x.k)===undefined);const Y=lnOdd();if(!N.length&&!L.length&&!Y.length)return then();
  const n=N.reduce((a,x)=>a+x[1],0),yn=(k,a,b,v)=>`<div class="chk yn"><label><input type="radio" name="${k}" value="1" ${v===true?'checked':''}>${a}</label><label><input type="radio" name="${k}" value="0" ${v===false?'checked':''}>${b}</label></div>`;
  dialog(`<h3 style="margin-top:0">${N.length||L.length?'Include in the presentation?':'Check the standard lymph node yield'}</h3>
    ${n?`<div class="sub-item"><b>Intra op USG</b> · ${n} patient${n>1?'s':''}<div class="note keep">New resources slide. ${N.map(([u,k])=>`Unit ${u}: ${k}`).join(', ')}</div>${yn('usg','Include','Leave out',(P.usg||{})[P.month])}</div>`:''}
    ${L.map((x,i)=>`<div class="sub-item"><b>${esc(x.t)}</b> · ${x.n} patient${x.n>1?'s':''}<div class="note keep">Morbidity typed by Unit ${x.u}</div>${yn('ot'+i,'Include by name','Show as Other')}</div>`).join('')}
    ${Y.length&&(N.length||L.length)?'<h4 class="lnh">Check the standard lymph node yield</h4>':''}
    ${Y.map((x,i)=>`<div class="sub-item"><b>${esc(x.p.dx||x.p.caP)}</b> · Unit ${x.u}<div class="note keep">${x.p.dx&&x.p.caP?esc(x.p.caP)+'. ':''}${x.s?`Unit entered ${esc(x.s)}`:'Unit left it empty'}. ${x.m.w} standard: ${x.m.n}. ${A.lyA(x.m.d)}</div>${yn('ly'+i,`Use ${x.m.n}`,x.s?`Keep ${esc(x.s)}`:'Leave empty',(P.lnStd||{})[x.k])}</div>`).join('')}
    ${Y.length?'<p class="note keep">Read the paper before you use its number, so you can justify it when staff ask.</p>':''}
    <p class="warn" id="afE" hidden>Choose one for each.</p>
    <div class="row popf"><button class="pri" id="afG">Make the presentation</button><button id="afX">Cancel</button></div>`,d=>{
    const val=k=>{const e=d.querySelector(`input[name="${k}"]:checked`);return e?e.value==='1':undefined};
    d.querySelectorAll('input[type=radio]').forEach(r=>r.onchange=()=>{$('#afE').hidden=true});
    $('#afX').onclick=()=>d.close();
    $('#afG').onclick=()=>{const inc=n?val('usg'):null,O=L.map((x,i)=>val('ot'+i));const S=Y.map((x,i)=>val('ly'+i));if(inc===undefined||O.includes(undefined)||S.includes(undefined)){$('#afE').hidden=false;return}
      if(n)P.usg={...(P.usg||{}),[P.month]:inc};P.lnStd={...(P.lnStd||{})};Y.forEach((x,i)=>{P.lnStd[x.k]=S[i]});P.morbAdd={...(P.morbAdd||{})};L.forEach((x,i)=>{P.morbAdd[x.k]=O[i]?x.t:''});saveP();d.close();then()};
    setTimeout(()=>{d.scrollTop=0},60)})}
const isUsg=t=>/^INTRA[ -]?OP(ERATIVE)? USG$/.test(norm(t));
/* put the column in before the total, or take it out; the table keeps its width */
function usgColumn(tbl,inc){const rows=rowsOf(tbl),H=rows[0],at=H.findIndex(c=>isUsg(textOf(c))),grid=An(tbl,'tblGrid')[0],G=kids(grid,'gridCol'),W=G.reduce((a,g)=>a+ +g.getAttribute('w'),0);
  if(inc===(at>0)||rows.some(r=>r.length!==G.length))return inc===(at>0);
  if(inc){const t=H.findIndex((h,i)=>i&&isTotal(textOf(h))),b=t<0?H.length:t,src=b-1;
    rows.forEach((r,i)=>{const c=r[src].cloneNode(true);r[src].parentNode.insertBefore(c,r[src].nextSibling);if(!i)setCell(c,'INTRA OP USG')});
    const g=G[src].cloneNode(true);while(g.firstChild)g.removeChild(g.firstChild);grid.insertBefore(g,G[src].nextSibling)}
  else{rows.forEach(r=>r[at].parentNode.removeChild(r[at]));grid.removeChild(G[at])}
  const N=kids(grid,'gridCol'),S=N.reduce((a,g)=>a+ +g.getAttribute('w'),0);let sum=0;
  N.forEach((g,i)=>{const w=i===N.length-1?W-sum:Math.round(+g.getAttribute('w')*W/S);sum+=w;g.setAttribute('w',w)});return true}
/* last year's own figures become the bracketed ones: do its rows and columns add up? */
function addUp(deck){const out=[],num=c=>{const t=norm(textOf(c));return /^\d/.test(t)?firstNum(t):/^(NIL|-|)$/.test(t)?0:null},say=(sl,what,a,b)=>out.push(`Slide ${deck.slides.indexOf(sl)+1}, ${what}: the units add up to ${a}, but the total says ${b}.`);
  let col=null;
  const down=(sl,H,r)=>{if(!col)return;H.forEach((h,i)=>{if(i&&col[i]!==null&&num(r[i])!==null&&num(r[i])!==col[i])out.push(`Slide ${deck.slides.indexOf(sl)+1}, ${isTotal(h)?'grand total':unitOf(h)?'Unit '+unitOf(h):h.trim()}: the rows add up to ${col[i]}, but the total says ${num(r[i])}.`)});col=null};
  deck.slides.forEach(sl=>{const T=norm([titleOf(sl),shapeText(sl)].join(' '));An(sl.doc,'tbl').forEach(tbl=>{const rows=rowsOf(tbl);if(!rows.length)return;
    const H=rows[0].map(textOf),cls=norm(H.join(' | ')).includes('CLASSIFICATION');if(!cls&&!T.includes('ENDOSCOP'))return;
    const ti=H.findIndex((h,i)=>i&&isTotal(h));if(!cls||!col)col=H.map(()=>0);
    rows.slice(1).forEach(r=>{const lab=textOf(r[0]).replace(/\s+/g,' ').trim();if(!lab||r.length!==H.length)return;const v=r.map(num),us=H.map((h,i)=>i&&i!==ti&&h.trim()?i:0).filter(Boolean);
      if(ti>0&&v[ti]!==null&&us.every(i=>v[i]!==null)){const a=us.reduce((x,i)=>x+v[i],0);if(a!==v[ti])say(sl,isTotal(lab)?'total row':lab,a,v[ti])}
      if(isTotal(lab))down(sl,H,r);else if(col)v.forEach((x,i)=>{if(col[i]!==null&&col[i]!==undefined)col[i]=x===null?null:col[i]+x})})})});
  return out}
const lvlTag={bad:'Error',warn:'Check',info:'Info'};

/* ---------- view ---------- */
function view(){
  if(manualU&&!edit)manualU=null;
  if(manualU)return manualView(manualU);
  const loaded=UNITS.filter(has);chkSeen=false;
  const C={};loaded.forEach(u=>C[u]=checks(u));
  const nIssues=u=>C[u]?C[u].L.filter(x=>x[0]!=='info').length:0;
  const sum=(f)=>loaded.reduce((a,u)=>a+f(C[u].r),0);
  const morbN=r=>Object.values(r.morb).reduce((a,x)=>a+x.length,0);
  const scN=r=>SCOPIES.reduce((a,s)=>a+r.scopy[s].total,0);
  return `
  <h2>Presenter <button type="button" class="info hp" data-tour="pres" aria-label="How to use presenter mode">?</button></h2>
  <p class="note">Load each unit's month file, review the checks, then fill last month's presentation. Nothing leaves this phone.</p>
  ${edit?`<div class="sub-item row" style="justify-content:space-between"><span><b>Editing is on</b> until you lock it or close the app.</span><button class="sm" id="pLock">Lock</button></div>`:
    `<div class="warn" id="pView"><b>View only.</b> To load or change anything, enter the presenter key. It is <b>different from your unit’s master key</b>. Don’t have it? Contact the app developer.<div style="margin-top:8px"><button class="sm" id="pUn">Enter the presenter key</button></div></div>`}
  <label class="f" style="max-width:260px">Month being presented<input type="month" id="pM" value="${esc(P.month)}"></label>

  <h3>1 · Unit files (${loaded.length} of 6)</h3>
  ${A.cloud&&A.cloud.ready()?`<p><button class="pri" id="pDr" ${busy?'disabled':''}>Load all units</button></p><p class="note keep">${A.cloud.on()?'':'You will be asked for the presenter key. '}Or add files sent by units that have not joined with a PIN:</p>`:'<p class="note">Load the files the units sent you.</p>'}
  <label class="f">Add unit files<input type="file" id="pF" multiple accept=".json,application/json"></label>
  <table class="stack"><thead><tr><th>Unit</th><th>Status</th><th>Checks</th><th></th></tr></thead><tbody>
  ${UNITS.map(u=>{const D=P.units[u];return `<tr><td><b>${u}</b></td><td>${D?`${D.patients.length} patients · exported ${esc(new Date(D.exported).toLocaleDateString('en-IN'))}${D.signedBy?' · signed: '+esc(D.signedBy):''}`:P.manual[u]?'<span class="tag">Entered manually</span>':'<span class="tag w">Not loaded</span>'}</td>
    <td>${C[u]?(nIssues(u)?`<span class="tag w">${nIssues(u)} to check</span>`:'<span class="tag ok">OK</span>'):''}</td>
    <td>${D?`<button class="sm dan" data-rmu="${u}">Remove</button>`:`<button class="sm" data-man="${u}">${P.manual[u]?'Edit':'Enter manually'}</button>`}</td></tr>`}).join('')}
  </tbody></table>

  ${loaded.length?`<h3>2 · Checks</h3>
  ${opdBox()}
  ${sameBox()}
  ${othBox()}
  ${loaded.map(u=>`<details class="sub-item" data-acc="chk" data-k="u${u}" ${chkOpen('u'+u,false)}><summary><b>Unit ${u}</b> · ${nIssues(u)?nIssues(u)+' item(s) to check':'no problems found'}</summary>
    <ul>${C[u].L.map(([l,t])=>`<li><b style="color:${l==='bad'?'var(--bad)':l==='warn'?'inherit':'var(--mut)'}">${lvlTag[l]}:</b> ${esc(t)}</li>`).join('')}</ul>
    <button class="sm" data-cpu="${u}">Copy list to send to Unit ${u}</button></details>`).join('')}

  <h3>3 · Totals</h3>
  <div class="scroll"><table><thead><tr><th></th>${loaded.map(u=>`<th class="n">${u}</th>`).join('')}<th class="n">Total</th></tr></thead><tbody>
  ${[['Morbidities',morbN],['OT cases',r=>r.otTotal],['Scopies',scN],['Minor cases',r=>r.minor.ip+r.minor.op],['Admissions on OPD days',r=>r.adm],['Discharges',r=>r.dis.length]].map(([l,f])=>`<tr><td>${l}</td>${loaded.map(u=>`<td class="n">${f(C[u].r)}</td>`).join('')}<td class="n"><b>${sum(f)}</b></td></tr>`).join('')}
  </tbody></table></div>
  <p class="note keep"><b>Every table as it will be on the slides.</b> Tap one to open it.${lyInfo?` ${esc(mLabel(lastYear(P.month)))} is in brackets.`:` Load the ${esc(mLabel(lastYear(P.month)))} presentation below to see its numbers in brackets.`}</p>
  ${slidesBox()}`:''}

  <h3>4 · Two earlier presentations</h3>
  <label class="f"><b>Last month: ${esc(mLabel(prevMonth(P.month)))}</b><span class="note keep" style="display:block;margin:2px 0 6px">For the layout, which is kept exactly.</span><input type="file" id="pT" accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"></label>
  ${tplInfo?`<p style="overflow-wrap:anywhere">✓ ${esc(tplInfo.name)} · ${tplInfo.slides} slides · title says <b>${esc(tplInfo.title)}</b></p>${tplInfo.warn?`<div class="warn"><p>${esc(tplInfo.warn)}</p></div>`:''}`:''}
  <label class="f" style="margin-top:14px"><b>Same month last year: ${esc(mLabel(lastYear(P.month)))}</b><span class="note keep" style="display:block;margin:2px 0 6px">For the numbers in brackets (endoscopies and OT cases).</span><input type="file" id="pY" accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"></label>
  ${lyInfo?`<p style="overflow-wrap:anywhere">✓ ${esc(lyInfo.name)} · title says <b>${esc(lyInfo.title)}</b></p>${lyInfo.warn||lyInfo.sums.length?`<div class="warn" id="pSum">${lyInfo.warn?`<p>${esc(lyInfo.warn)}</p>`:''}${lyInfo.sums.length?`<b>${lyInfo.sums.length} total${lyInfo.sums.length>1?'s':''} in last year’s presentation ${lyInfo.sums.length>1?'do':'does'} not add up.</b> These become the bracketed numbers. Correct them in that file and load it again, or correct the brackets afterwards.<details><summary>Show them</summary><ul>${lyInfo.sums.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></details>`:''}</div>`:''}`:tpl?`<p class="note keep">Not loaded: the brackets will show (?).</p>`:''}

  <h3>5 · Photos of signed sheets</h3>
  <p class="note">Optional. Add each unit's photos of the signed Discharge time and WHO checklist sheets, and they replace last month's photos. A unit without new photos keeps last month's, and you are warned.</p>
  <table class="stack"><thead><tr><th>Unit</th><th>Discharge sheets</th><th>WHO checklist sheets</th></tr></thead><tbody>
  ${UNITS.map(u=>`<tr><td><b>${u}</b></td>
    <td><label class="f">${photos[u].dis.length?photos[u].dis.length+' page(s)':'Add photos or PDF'}<input type="file" ${PH_ACC} multiple data-ph="${u}|dis"></label></td>
    <td><label class="f">${photos[u].who.length?photos[u].who.length+' page(s)':'Add photos or PDF'}<input type="file" ${PH_ACC} multiple data-ph="${u}|who"></label></td></tr>`).join('')}
  </tbody></table>

  <h3>6 · Make the presentation</h3>
  ${loaded.length<6?`<div class="warn">Only ${loaded.length} of 6 units have data. Missing units show “?” in the tables.</div>`:''}
  <button class="pri" id="pGo" ${tpl&&loaded.length&&!busy?'':'disabled'}>${busy?esc(busy):`Make ${esc(MN[+P.month.slice(5)-1])} presentation`}</button>
  ${result?`<div class="sub-item"><b>Done.</b> ${result.changed} slides updated.${result.warn.length?`<ul>${result.warn.map(w=>`<li>${esc(w)}</li>`).join('')}</ul>`:''}<button id="pSave" class="pri">Save presentation</button></div>`:''}
  <p class="note keep" style="margin-top:24px">Always open the result and look through it before presenting.</p>`;
}

function bind(){
  if(manualU){bindManual(manualU);bindAI(manualU);return}
  const re=()=>A.render();
  if($('#rosB'))$('#rosB').onclick=rosterAsk;
  document.querySelectorAll('[data-cd]').forEach(b=>b.onclick=()=>{calD=b.dataset.cd;document.querySelectorAll('[data-cd]').forEach(x=>x.setAttribute('aria-pressed',x===b));$('#calT').textContent=b.getAttribute('aria-label')});
  if($('#pUn'))$('#pUn').onclick=()=>unlock();if($('#pLock'))$('#pLock').onclick=()=>{edit=false;re();toast('View only')};
  document.querySelectorAll('[data-man]').forEach(b=>b.onclick=()=>{manualU=b.dataset.man;re();scrollTo(0,0)});
  $('#pM').onchange=e=>{if(e.target.value){if(e.target.value!==P.month&&(tpl||lyInfo)){tpl=tplFile=tplInfo=lyInfo=null;lyPrev={};tplUsg=false;toast('Load the two earlier presentations for this month')}P.month=e.target.value;saveP();result=null;re()}};
  $('#pF').onchange=async e=>{
    let n=0;const bad=[];
    for(const f of e.target.files){try{const d=JSON.parse(await f.text());if(d.kind!=='surgery-audit-month'){bad.push(f.name);continue}
      if(P.units[d.unit]&&P.units[d.unit].exported>d.exported){bad.push(f.name+' (older than the one loaded)');continue}
      P.units[d.unit]=d;n++}catch(err){bad.push(f.name)}}
    saveP();result=null;re();toast(`${n} unit file(s) loaded`+(bad.length?`. Skipped: ${bad.join(', ')}`:''));
  };
  const dr=$('#pDr');if(dr)dr.onclick=async()=>{if(!A.cloud.on()){A.cloud.ask(()=>{edit=true;re();const b=$('#pDr');b&&b.click()});return}busy='Loading all units…';dr.disabled=true;dr.textContent=busy;
    try{const r=await A.cloud.month(P.month),got=[],empty=[];
      Object.entries(r.units).forEach(([u,d])=>{if(d.patients.length||d.opd.length||d.scopies.length){P.units[u]=d;got.push(u)}else empty.push(u)});
      saveP();result=null;busy='';re();
      dialog(`<p><b>Loaded:</b> ${got.length?got.map(u=>'Unit '+u).join(', '):'none'}.</p>${empty.length?`<p>No entries for ${esc(mLabel(P.month))} yet: ${empty.map(u=>'Unit '+u).join(', ')}.</p>`:''}${r.bad.length?`<p class="warn">${r.bad.map(esc).join('<br>')}</p>`:''}<button id="dx">OK</button>`,d=>$('#dx').onclick=()=>d.close());
    }catch(e){busy='';re();toast(e.message)}};
  document.querySelectorAll('[data-rmu]').forEach(b=>b.onclick=()=>{delete P.units[b.dataset.rmu];saveP();result=null;re()});
  const oth=(i,v)=>{const x=othList()[i];if(!x)return;P.morbAdd={...(P.morbAdd||{}),[x.k]:v};result=null;saveP();re()};
  document.querySelectorAll('[data-oa]').forEach(b=>b.onclick=()=>{const v=$(`[data-oi="${b.dataset.oa}"]`).value.trim();if(!v){toast('Type a name first');return}oth(+b.dataset.oa,v);toast('Will be on the slide')});
  document.querySelectorAll('[data-ox]').forEach(b=>b.onclick=()=>oth(+b.dataset.ox,''));
  document.querySelectorAll('[data-ns]').forEach(b=>b.onclick=()=>{P.notSame=[...(P.notSame||[]),b.dataset.ns];saveP();re();toast('Hidden')});
  if($('#pSameC'))$('#pSameC').onclick=async()=>{const t=`Audit ${mLabel(P.month)}: please check these\n`+pairs().map((x,i)=>`${i+1}. ${pairLine(x)}`).join('\n');try{await navigator.clipboard.writeText(t);toast('Copied – paste it in WhatsApp')}catch(e){dialog(`<textarea style="min-height:220px">${esc(t)}</textarea><button id="dx">Close</button>`,d=>$('#dx').onclick=()=>d.close())}};
  document.querySelectorAll('[data-cpu]').forEach(b=>b.onclick=async()=>{const u=b.dataset.cpu,c=checks(u);
    const t=`Audit ${mLabel(P.month)} – Unit ${u}: please fix\n`+c.L.filter(x=>x[0]!=='info').map(([l,t],i)=>`${i+1}. ${t}`).join('\n');
    try{await navigator.clipboard.writeText(t);toast('Copied – paste it in WhatsApp')}catch(e){dialog(`<textarea style="min-height:220px">${esc(t)}</textarea><button id="dx">Close</button>`,d=>$('#dx').onclick=()=>d.close())}});
  $('#pT').onchange=async e=>{const f=e.target.files[0];if(!f)return;busy='Reading presentation…';re();
    try{tpl=await JSZip.loadAsync(f);tplFile=f;const deck=await openDeck(tpl);
      const title=deck.slides[0]?norm(textOf(deck.slides[0].doc)):'';
      const pm=prevMonth(P.month),want=MN[+pm.slice(5)-1].toUpperCase();
      tplUsg=deck.slides.some(sl=>An(sl.doc,'tbl').some(t=>rowsOf(t)[0].some(c=>isUsg(textOf(c)))));tplInfo={name:f.name,slides:deck.slides.length,title,warn:title.includes(want)?'':`The title slide doesn't mention ${want}. This should be last month's final presentation.`};
    }catch(err){tpl=null;tplInfo=null;tplUsg=false;toast('Could not open that presentation')}
    busy='';result=null;re()};
  $('#pY').onchange=async e=>{const f=e.target.files[0];if(!f)return;busy='Reading presentation…';re();
    try{const deck=await openDeck(await JSZip.loadAsync(f)),title=deck.slides[0]?norm(textOf(deck.slides[0].doc)):'',ly=lastYear(P.month),want=MN[+ly.slice(5)-1].toUpperCase()+' '+ly.slice(0,4),o=readPrev(deck);
      if(!Object.keys(o).length)throw new Error('no tables');
      lyPrev=o;lyInfo={month:P.month,name:f.name,sums:addUp(deck),title,warn:title.includes(want.split(' ')[0])&&title.includes(ly.slice(0,4))?'':`The title slide doesn't say ${want}. The numbers in brackets are copied from this file, so check that it is the right one.`};
    }catch(err){lyPrev={};lyInfo=null;toast('Could not read the endoscopy and OT tables in that presentation')}
    busy='';result=null;re()};
  document.querySelectorAll('[data-ph]').forEach(i=>i.onchange=()=>{const[u,k]=i.dataset.ph.split('|');picsOf(i.files).then(L=>{photos[u][k]=L;result=null;re()})});
  const go=$('#pGo');if(go)go.onclick=()=>askFirst(async()=>{busy='Working…';re();
    try{result=await build()}catch(err){console.error(err);toast('Something went wrong: '+err.message);result=null}
    busy='';re()});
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
const withPrev=(n,k)=>`${n} (${lyOf(k)})`;

/* ---------- what each slide needs ---------- */
const PKMAP=[[/ROBOTIC CHOLECYSTECTOMY/,['Robotic cholecystectomy']],[/LAPAROSCOPIC CHOLECYSTECTOMY/,['Laparoscopic cholecystectomy']],
  [/LAPAROSCOPIC VENTRAL/,['Laparoscopic ventral hernioplasty']],[/OPEN VENTRAL/,['Open ventral hernioplasty']],
  [/LAPAROSCOPIC (INGUINAL )?HERNIOPLASTY/,['Laparoscopic hernioplasty – unilateral','Laparoscopic hernioplasty – bilateral']],
  [/OPEN (INGUINAL )?HERNIOPLASTY/,['Open hernioplasty – unilateral','Open hernioplasty – bilateral']],
  [/APPENDICECTOMY/,['Appendicectomy']],[/FISTULECTOMY/,['Fistulectomy']],[/MASTECTOMY/,['Modified radical mastectomy']],
  [/HEMORRHOIDECTOMY|HAEMORRHOIDECTOMY/,['Hemorrhoidectomy']],[/AMPUTATION/,['Amputations']],[/\bSSG\b/,['SSG']],
  [/OTHER GI/,['Other GI surgery']],[/REVISED SURGERY PACKAGE/,['Revised surgery package list']]];
const costLines=l=>l.length?l.map((x,i)=>`${l.length>1?(i+1)+') ':''}${x.p.bill?rupee(x.p.bill):'Rs. ?'}${x.p.billN?' ('+x.p.billN+')':''}`).join('\n'):'Nil';
const numbered=a=>a.length>1?a.map((x,i)=>`${i+1}) ${x}`).join('\n'):(a[0]||'Nil');

async function build(){
  const zip=await JSZip.loadAsync(tplFile),deck=await openDeck(zip),warn=[];
  const R={};UNITS.forEach(u=>R[u]=RU(u));
  const missing=UNITS.filter(u=>!R[u]);if(missing.length)warn.push(`No data for Unit ${missing.join(', ')}: shown as “?”.`);
  othList().filter(x=>othSet(x.k)===undefined).forEach(x=>warn.push(`Unit ${x.u}: “${x.t}” is on the slide as Other. To show it by name, choose it under Checks.`));
  opdTally().L.forEach(x=>warn.push(`OPD days: ${x}.`));
  if(!lyInfo)warn.push(`The ${mLabel(lastYear(P.month))} presentation was not loaded, so the brackets show (?). Load it above, or type them by hand.`);
  else{if(lyInfo.warn)warn.push(lyInfo.warn);lyInfo.sums.forEach(x=>warn.push(`Brackets, last year's file: ${x}`))}
  const noLy=new Set(),pr=(n,k)=>{if(lyInfo&&!(k in lyPrev))noLy.add(k.split('|')[1]==='T'?'Total':k.split('|')[1]);return withPrev(n,k)};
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
    else{const tot=Object.values(R[u].morb).reduce((a,x)=>a+x.length,0);lines=morbLines(u,R[u]);if(lines.length)lines.push('');
      if(lines.some(x=>/Grade \?/.test(x)))warn.push(`Unit ${u}: a morbidity has no Clavien Dindo or Southampton grade. The slide shows “?” there.`);
      if(!lines.length)lines.push('NIL','');lines.push(`TOTAL NUMBER OF MORBIDITIES: ${tot}`)}
    setParas(Pn(body,'txBody')[0],lines);mark(sl);
  });

  /* tables. Whatever the app cannot fill is named in the warnings: last month's figures must never stay unnoticed */
  const pkSeen=new Set(),left=(sl,what)=>warn.push(`Slide ${deck.slides.indexOf(sl)+1}: ${what} is not something the app records, so last month's figures are still there. Correct it by hand.`);
  deck.slides.forEach(sl=>{
    const T=norm([titleOf(sl),shapeText(sl)].join(' '));
    An(sl.doc,'tbl').forEach(tbl=>{
      const rows=rowsOf(tbl);if(!rows.length)return;
      const H=norm(rows[0].map(textOf).join(' | '));
      const cols=rows[0].map(c=>isTotal(textOf(c))?'T':unitOf(textOf(c)));
      const byUnitRows=fill=>{let did=false;rows.forEach(r=>{const u=unitOf(textOf(r[0]));if(u){fill(r,u);did=true}else if(isTotal(textOf(r[0]))){fill(r,'T');did=true}});if(did)mark(sl)};
      if(H.includes('CLASSIFICATION')){
        rows.slice(1).forEach(r=>{const lab=norm(textOf(r[0]));
          const key=isTotal(lab)?'T':OT_CLASSES.find(c=>norm(c)===lab);if(!key){if(lab)left(sl,`“${lab}”`);return}
          const f=key==='T'?(x=>x.otTotal-x.otUnclassified):(x=>x.ot[key]);
          r.forEach((c,i)=>{if(!i)return;const u=cols[i];const k=`c|${key==='T'?'T':lab}|${u}`;if(u==='T')setCell(c,pr(tot(f),k));else if(u)setCell(c,R[u]?pr(f(R[u]),k):'?')})});mark(sl);
      }else if(T.includes('ENDOSCOP')){
        rows.slice(1).forEach(r=>{const lab=norm(textOf(r[0]));
          const key=isTotal(lab)?'T':lab.includes('UGI')||lab.includes('ENDO')?'UGI scopy':lab.includes('COLON')?'Colonoscopy':lab.includes('SIGMOID')?'Sigmoidoscopy':null;if(!key){if(lab)left(sl,`“${lab}”`);return}
          const f=key==='T'?(x=>SCOPIES.reduce((a,s)=>a+x.scopy[s].total,0)):(x=>x.scopy[key].total);
          r.forEach((c,i)=>{if(!i)return;const u=cols[i];const k=`e|${key}|${u}`;if(u==='T')setCell(c,pr(tot(f),k));else if(u)setCell(c,R[u]?pr(f(R[u]),k):'?')})});mark(sl);
      }else if(H.includes('IP PATIENTS')){
        const fs=[x=>x.minor.ip,x=>x.minor.op,x=>x.minor.ip+x.minor.op];
        byUnitRows((r,u)=>fs.forEach((f,i)=>r[i+1]&&setCell(r[i+1],u==='T'?tot(f):val(u,f))));
      }else if(H.includes('GENERAL WARD CASES')){
        const fs=[x=>x.gwAdm,x=>x.gwOt,x=>x.srpE,x=>x.srpD];
        byUnitRows((r,u)=>fs.forEach((f,i)=>r[i+1]&&setCell(r[i+1],u==='T'?tot(f):val(u,f))));
      }else if(H.includes('NUMBER OF OPD')){
        const fs=[x=>x.opdDays,x=>x.opdPts,x=>x.adm,x=>x.gwOpd];
        byUnitRows((r,u)=>fs.forEach((f,i)=>r[i+1]&&setCell(r[i+1],u==='T'?tot(f):val(u,f))));
      }else if(H.includes('RFA')){
        const some=usgN().length,inc=usgIn();if(some&&!usgColumn(tbl,inc))warn.push(`Slide ${deck.slides.indexOf(sl)+1}: the Intra op USG column could not be ${inc?'added':'taken out'}. Do it by hand.`);
        const RW=rowsOf(tbl),all=x=>RESOURCES.reduce((a,k)=>a+(k===USG&&!inc?0:x.res[k]),0);
        const fs=RW[0].slice(1).map(c=>{const h=norm(textOf(c)),f=isTotal(h)?all:null,k=isUsg(h)?USG:RESOURCES.find(k=>norm(k)===h);if(!f&&!k&&h)left(sl,`the column “${h}”`);
          const g=f||(k?x=>x.res[k]:null);return g?(u=>u==='T'?tot(g):val(u,g)):null});
        RW.slice(1).forEach(r=>{const u=isTotal(textOf(r[0]))?'T':unitOf(textOf(r[0]));if(u)fs.forEach((f,i)=>f&&r[i+1]&&setCell(r[i+1],f(u)))});mark(sl);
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
        const pk=PKMAP.find(([re])=>re.test(T));if(!pk){if(rows.some(r=>unitOf(textOf(r[0]))))left(sl,`“${(titleOf(sl)||H).slice(0,60)}”`);return}
        const keys=pk[1];keys.forEach(k=>pkSeen.add(k));const ncol=rows[0].length;
        byUnitRows((r,u)=>{if(u==='T'){const n=tot(x=>keys.reduce((a,k)=>a+(x.pkg[k]||[]).length,0));r.slice(1).forEach(c=>{if(textOf(c).trim())setCell(c,n)});return}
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

  if(noLy.size)warn.push(`Last year's presentation has no number for some boxes in: ${[...noLy].join(', ')}. Those brackets show (?).`);
  A.PACKAGES.slice(1).filter(k=>!pkSeen.has(k)).forEach(k=>{const n=tot(x=>(x.pkg[k]||[]).length);if(n)warn.push(`${k}: ${n} patient${n>1?'s':''}, but last month's presentation has no slide for it. Add one by hand.`)});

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
/* signed sheets: photos as they are, PDFs page by page. Anything else is refused by name */
const PH_ACC=window.AndroidBridge?'':'accept="image/*,application/pdf,.pdf"';   // the Android app shows only photos when a list is given
async function picsOf(files){const out=[],bad=[];
  for(const f of files){if(isImg(f)){out.push(f);continue}
    if(!isPdf(f)){bad.push(f.name+' (only photos and PDFs)');continue}
    try{toast('Opening '+f.name+'…');const x=await pdfRead(f,{text:false,max:10});out.push(...x.imgs);if(x.pages>10)bad.push(f.name+' from page 11')}catch(e){bad.push(`${f.name} (${e.message})`)}}
  if(bad.length)dialog(`<p><b>Not added:</b> ${esc(bad.join(', '))}</p><button class="pri" id="dx">OK</button>`,d=>$('#dx').onclick=()=>d.close());return out}
async function shrink(file){
  const bmp=await createImageBitmap(file);const k=Math.min(1,1800/Math.max(bmp.width,bmp.height));
  const w=Math.round(bmp.width*k),h=Math.round(bmp.height*k),c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(bmp,0,0,w,h);
  const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',0.85));return {bytes:new Uint8Array(await blob.arrayBuffer()),w,h};
}

window.PRES={view,bind};
})();
