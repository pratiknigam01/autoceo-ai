import './compat.mjs'
import {rank,review,matchField} from './review.mjs'
const $=id=>document.getElementById(id)
const h=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const link=(url,label)=>`<a target="_blank" rel="noopener noreferrer" href="${h(url)}">${h(label)} ↗</a>`
const date=s=>new Date(s).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})+' IST'
const labels={ref:'Bid reference',title:'Tender title',turnover:'Average annual turnover (₹)',years:'Relevant experience (years)',company:'Legal business name',address:'Registered address',person:'Contact person',email:'Email address',phone:'Phone number',gst:'GSTIN',pan:'PAN'}
const keys=Object.keys(labels)
keys.forEach((k,i)=>$(i<2?'reference':i<5?'profile':'contact').insertAdjacentHTML('beforeend',`<label>${labels[k]}<input id="${k}" maxlength="420" autocomplete="off" ${['years','turnover'].includes(k)?'type="number" min="0" step="any"':''}></label>`))
let records=[],limit=10,loading=false,selected=null,analysis=null,version=0,pdfLib,formPDF,formToken=0
function tab(n){
 document.querySelectorAll('nav button').forEach((x,i)=>{x.classList.toggle('active',i===n);$('pane'+i).hidden=n!==i})
 if(n>1&&!analysis)$('pane'+n).innerHTML='<article><h2>Start with a tender</h2><p>Import the notice and check your bidder profile first.</p><button data-tab="1">Check eligibility →</button></article>'
 window.scrollTo(0,0)
}
function render(){
 const query=$('query').value.trim().toLowerCase()
 const source=$('source').value,when=$('when').value
 const valid=records.filter(r=>(!source||r.source===source)&&(!r.close||Date.parse(r.close)>Date.now())&&(when==='all'||(when==='dated')===!!r.close))
 const matches=!query?valid:$('smart').checked?rank(valid,query):valid.filter(r=>[r.title,r.org,r.ref].join(' ').toLowerCase().includes(query))
 $('matches').textContent=matches.length+' matching notices · '+matches.filter(x=>x.close).length+' with future deadlines. Verify scope before bidding.'
 $('results').innerHTML=matches.slice(0,limit).map(r=>`<article><span class="tag">${r.source}</span><span class="tag ${r.close?'green':'gold'}">${r.close?'Listed close · '+date(r.close):'Deadline unknown · verify first'}</span>${r.snapshot?'<span class="tag gold">Saved listing</span>':''}
 <h3>${h(r.title)}</h3><p>${h([r.ref,r.org].filter(Boolean).join(' · '))}</p>
 <div class="row">${link(r.url,'Official source')}<button data-pick="${records.indexOf(r)}">${r.id?'Read notice':'Use reference'} →</button></div></article>`).join('')||'<article>No matches. Try broader keywords or import a notice.</article>'
 $('more').hidden=matches.length<=limit
}
async function scan(){
 if(loading)return
 loading=true;$('scan').disabled=true;$('sources').textContent='Checking official listings…'
 const status=[],items=[]
 await Promise.all(['NTPC','CPPP','SAMARTH'].map(async source=>{
  try{
   const r=await fetch('/feed/'+source,{signal:AbortSignal.timeout(18000)})
   if(!r.ok)throw Error()
   const data=await r.json()
   status.push(source+(data.snapshot?' · saved snapshot ':' · checked ')+date(data.at))
   items.push(...data.items.map(x=>({...x,snapshot:data.snapshot})))
  }catch{status.push(source+' unavailable')}
 }))
 records=items.sort((a,b)=>(a.close||'z').localeCompare(b.close||'z'))
 $('sources').textContent=status.join(' • ')
 loading=false;$('scan').disabled=false;render()
}
$('scan').onclick=scan
for(const id of ['query','source','when','smart'])$(id).oninput=()=>{limit=10;render()}
$('fuel').onclick=()=>{$('smart').checked=true;$('query').value='biomass pellets briquettes agro residue';$('when').value='all';$('source').value='';render()}
$('more').onclick=()=>{limit+=15;render()}
setInterval(()=>{if(!document.hidden)scan()},1800000)
tab(0);scan()
async function openPDF(buffer){
 if(buffer.byteLength>12000000)throw Error()
 if(!pdfLib){pdfLib=await import('./pdf.min.mjs');pdfLib.GlobalWorkerOptions.workerSrc='/pdf-worker.mjs'}
 const doc=await pdfLib.getDocument({data:new Uint8Array(buffer),isEvalSupported:false,disableFontFace:true,useSystemFonts:false,enableXfa:false}).promise
 if(doc.numPages>160){await doc.destroy();throw Error()}
 return doc
}
function invalidate(){
 analysis=null;formToken++;formPDF?.destroy();formPDF=null
 for(const id of ['checks','pane2','pane3'])$(id).replaceChildren()
}
function blank(){
 version++;invalidate();selected=null
 for(const k of ['title','ref','terms','file'])$(k).value=''
 $('chosen').replaceChildren();$('info').textContent=''
}
const replace=()=>!$('terms').value||confirm('Replace the current tender and draft paperwork?')
$('blank').onclick=()=>{if(replace())blank()}
$('clear').onclick=()=>{keys.slice(2).forEach(k=>$(k).value='');$('role').selectedIndex=0;invalidate()}
$('pane1').oninput=e=>{
 if(e.target.id==='file')return
 if(e.target.id==='terms'){version++;$('info').textContent='Check edited text against the original.'}
 invalidate()
}
async function read(loader){
 const token=++version
 invalidate()
 const info=msg=>{if(token===version)$('info').textContent=msg}
 info('Reading document…')
 let doc
 try{
  const data=await loader()
  if(token!==version)return
  let text='',missing=0
  if(typeof data==='string')text=data
  else{
   doc=await openPDF(data)
   const pages=[]
   for(let i=1;i<=doc.numPages;i++){
    if(token!==version)return
    info('Reading page '+i+' of '+doc.numPages+'…')
    const page=await doc.getPage(i),content=await page.getTextContent()
    const t=content.items.map(x=>(x.str||'')+(x.hasEOL?'\n':'')).join('').replace(/[ \t]+/g,' ').trim()
    if(t.length<20)missing++
    pages.push(t)
   }
   text=pages.join('\n\n--- Page break ---\n\n')
  }
  if(token!==version)return
  if(text.length>600000||!text.split('--- Page break ---').join('').trim())throw Error()
  $('terms').value=text
  info('Text extracted. '+(missing?missing+' page(s) have little or no text. Transcribe missing clauses. ':'')+'Check tables and amendments before using.')
 }catch{info('Could not read the notice. Open the official source and choose a text PDF (up to 160 pages) or paste its text.')}
 finally{await doc?.destroy()}
}
$('file').onchange=async e=>{
 const file=e.target.files[0]
 if(!file||!replace())return
 $('terms').value='';invalidate();version++
 if(file.size>12000000){$('info').textContent='Choose a file below 12 MB.';return}
 await read(()=>/\.txt$/i.test(file.name)?file.text():file.arrayBuffer())
}
async function pick(r){
 if(!replace())return
 blank();selected=r;tab(1)
 $('chosen').innerHTML=link(r.url,r.source+' · verify notice and amendments')
 $('ref').value=r.ref;$('title').value=r.title
 if(r.id)await read(async()=>{
  const result=await fetch('/notice/'+r.id,{signal:AbortSignal.timeout(26000)})
  if(!result.ok)throw Error()
  return result.arrayBuffer()
 })
 else $('info').textContent='Open the source and add the full notice. The reference alone cannot determine eligibility.'
}
$('demo').onclick=()=>{
 if(!replace())return
 blank();$('title').value='Fictional example · Supply of biomass pellets';$('ref').value='DEMO-001'
 $('terms').value='Only manufacturers may participate. Minimum average annual turnover: ₹50 lakh over the last three financial years. At least 2 years of relevant experience is required. Submit GST certificate, PAN card, audited financial statements and purchase orders. Bid security: ₹25,000. Check for MSME exemptions. Upload BOQ in the prescribed format.'
 $('info').textContent='Fictional example only.'
}
const quote=x=>x.text?`<details><summary>View clause · section ${x.page}</summary><blockquote>${h(x.text)}</blockquote></details>`:''
$('assess').onclick=()=>{
 const terms=$('terms').value
 if(terms.trim().length<35){$('checks').innerHTML='<div class="notice">Add the full notice first.</div>';return}
 const invalid=$('pane1').querySelector('input:invalid')
 if(invalid){invalid.reportValidity();return}
 invalidate()
 const p=Object.fromEntries([...keys,'role'].map(k=>[k,$(k).value.trim()]))
 analysis=review(terms,p)
 const gaps=analysis.checks.filter(x=>x.status==='Potential gap').length
 $('checks').innerHTML=`<article><h2>${gaps?gaps+' potential eligibility gap(s)':'Manual checks still required'}</h2>
 <p>Preliminary rule-based screening. “Meets figure” compares one number. It does not confirm eligibility. Review all exceptions and amendments. Sections follow PDF pages or your pasted text.</p>
 ${analysis.checks.map(x=>`<div class="line"><div class="row"><strong>${x.name}</strong><span class="tag ${x.status==='Review'?'gold':x.status==='Potential gap'?'bad':'green'}">${x.status}</span></div><p>${h(x.detail)}</p>${quote(x)}</div>`).join('')}
 <button class="primary stack" data-tab="2">Prepare paperwork →</button></article>`
 paperwork(p);forms(p);$('checks').scrollIntoView()
}
function download(name,content,type){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function paperwork(p){
 const docs=analysis.docs,subject=[p.ref,p.title].filter(Boolean).join(' — ')||'[Tender reference and title]'
 $('pane2').innerHTML=`<article><div class="row"><h2>Document checklist</h2><span id="progress" class="tag"></span></div>
 <p>${h(subject)}</p><p>These items are mentioned in the text. Confirm applicability and use the exact annexures. Check each item after verifying your evidence.</p>
 ${docs.map((x,i)=>`<div class="line"><label><input type="checkbox" id="doc${i}">${x.name}</label>${quote(x)}</div>`).join('')||'<p>No recognised documents. Review the full tender manually.</p>'}
 <label>Additional requirements and notes<textarea id="notes" placeholder="Include annexure numbers, missing evidence and questions"></textarea></label></article>
 <article><h2>Cover letter draft</h2><p>This letter does not certify compliance, claim exemptions or replace official forms.</p>
 <textarea id="letter" aria-label="Cover letter"></textarea><div hidden id="print"></div>
 <div class="row stack"><button id="pack">Download draft pack</button><button id="save">Print / save PDF</button><button class="primary" data-tab="3">Fill forms →</button></div></article>`
 $('letter').value=`DRAFT — FOR REVIEW\n[Date]\nTo the Tender Inviting Authority\n[Department / address]\n\nSubject: ${subject}\n\nDear Sir/Madam,\n\nOn behalf of ${p.company||'[legal business name]'}, I am writing regarding the above tender. Please find the following documents for your consideration:\n\n[Insert only the annexures actually enclosed.]\n\nFor any clarification, please contact ${p.person||'[contact person]'} at ${p.email||'[email]'} / ${p.phone||'[phone]'}.\n\nYours faithfully,\n[Authorised signatory and designation]\n${p.company||'[legal business name]'}\n${p.address||'[registered address]'}`
 const count=()=>$('progress').textContent=docs.filter((x,i)=>$('doc'+i).checked).length+' / '+docs.length+' checked'
 $('pane2').onchange=count;count()
 $('pack').onclick=()=>{
  const report=[$('letter').value,'BIDDER WORKSHEET',...Object.entries(p).map(([k,v])=>(labels[k]||'Role')+': '+(v||'[check]')),
   'SOURCE: '+(selected?.url||'Example or supplied document'),'PRELIMINARY REVIEW — verify the original and all amendments',
   ...analysis.checks.map(x=>[x.name,x.status,x.detail,x.text].join(' | ')),
   'CHECKLIST — verify applicability',...docs.map((x,i)=>($('doc'+i).checked?'[x] ':'[ ] ')+x.name+' | '+x.text),$('notes').value]
  download('AutoCEO-bid-draft.txt',report.join('\n\n'),'text/plain;charset=utf-8')
 }
 $('save').onclick=()=>{$('print').textContent=$('letter').value;window.print()}
}
function forms(p){
 $('pane3').innerHTML=`<article><h2>Portal field assistant</h2>
 <p>Check these values and copy them into the official form. Changes here apply only to copied values and newly imported forms.</p>
 ${keys.map(k=>`<label>${labels[k]}<span class="copy"><input id="guide-${k}" value="${h(p[k])}" placeholder="Enter manually" autocomplete="off"><button data-field="${k}">Copy</button></span></label>`).join('')}</article>
 <article><h2>Fill a blank PDF</h2><p>Choose an unsigned fillable PDF. Review all text fields before saving. Scanned pages, locked fields and signatures are unsupported. Use the official format if edits are restricted.</p>
 <input type="file" aria-label="Blank PDF" id="pdf" accept=".pdf"><div id="map" role="status"></div></article>
 <article><h2>Final review</h2><p>Verify the latest deadline, evidence, original price schedule, fees and signatures. Complete declarations and submit on the official portal yourself. Keep the acknowledgement.</p></article>`
 $('pdf').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  const token=++formToken,map=$('map')
  map.textContent='Inspecting text fields…'
  try{
   if(file.size>12000000)throw Error()
   const pdf=await openPDF(await file.arrayBuffer())
   if(token!==formToken){pdf.destroy();return}
   formPDF?.destroy();formPDF=pdf
   const fields=await pdf.getFieldObjects()
   if(token!==formToken)return
   const values=Object.fromEntries(keys.map(k=>[k,$('guide-'+k).value]))
   const widgets=Object.entries(fields||{}).filter(([key,list])=>list.every(x=>x.type==='text'&&!x.readOnly&&!x.password)&&!/signatur|password|declar|otp|agree|certif/i.test(key)).slice(0,100)
   if(!widgets.length){map.textContent='No editable text fields. Use the copy assistant.';return}
   map.innerHTML='<p>First 100 supported fields. Review suggestions and character limits.</p>'+widgets.map(([key,list],i)=>{
    const value=list[0].value||matchField(key,values)
    return `<label>${h(key)}<input id="pdf${i}" autocomplete="off" value="${h(value)}" maxlength="${list[0].charLimit>0?list[0].charLimit:1000}"></label>`
   }).join('')+'<button id="savePdf">Save reviewed draft PDF</button><p id="pdfError"></p>'
   $('savePdf').onclick=async()=>{
    try{
     widgets.forEach(([,list],i)=>{
      const value=$('pdf'+i).value
      for(const field of list){
       if(field.charLimit>0&&value.length>field.charLimit)throw Error()
       pdf.annotationStorage.setValue(field.id,{value})
      }
     })
     const bytes=await pdf.saveDocument()
     if(token===formToken)download('AutoCEO-review-copy.pdf',bytes,'application/pdf')
    }catch{if(token===formToken)$('pdfError').textContent='Check field limits or use an official PDF editor.'}
   }
  }catch{map.textContent='Choose an unlocked fillable form up to 12 MB or copy fields manually.'}
 }
}
document.addEventListener('click',async e=>{
 const button=e.target.closest('button')
 if(!button)return
 const {tab:n,pick:i,field}=button.dataset
 if(n!=null)tab(+n)
 if(i!=null)await pick(records[+i])
 if(field){
  const input=$('guide-'+field)
  if(!input.value){input.focus();return}
  try{await navigator.clipboard.writeText(input.value);button.textContent='Copied';setTimeout(()=>button.textContent='Copy',1500)}
  catch{input.select();button.textContent='Selected'}
 }
})
