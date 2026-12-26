const $ = id => document.getElementById(id)
const fmt = n => n.toLocaleString('en-IN')
const money = n => '₹' + fmt(n)
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const palette=['#117e66','#58b9a3','#8070ce','#ecae49','#4f86c6','#cf758f']
const paths={
 home:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 agent:'M3 12h4l3-8 4 16 3-8h4',mail:'M3 5h18v14H3z M3 6l9 7 9-7',
 time:'M4 5v5h5 M4 10a9 9 0 1 1 1 7 M12 7v5l4 2',
 download:'M12 3v12m-5-5 5 5 5-5 M4 16v5h16v-5',
 box:'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M8 4l9 5',
 chart:'M3 18l6-7 4 4 8-10 M14 5h7v7', rupee:'M6 4h13M6 9h13M7 4h4a5 5 0 1 1 0 10H7l8 7'
}
function icon(k){return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`}
document.querySelectorAll('[data-icon]').forEach(i=>i.innerHTML=icon(i.dataset.icon))
let current, historyRows=[], view='Overview'
async function api(path, data){
 const options=data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-AutoCEO':'1'},body:JSON.stringify(data)}
 if(data instanceof File){options.body=data;options.headers['Content-Type']='text/csv'}
 const response=await fetch('/api/'+path,options)
 const result=await response.json()
 if(!response.ok)throw Error(Array.isArray(result.detail)?result.detail[0].msg:result.detail)
 return result
}
function formData(){
 const obj=Object.fromEntries(new FormData($('brief')))
 for(const k of ['cost','rate','target','floor'])obj[k]=Number(obj[k])
 return obj
}
async function load(id){
 current=await api('plans/'+id)
 show('Overview')
}
function card(label,value,detail,k){
 return `<article><div class="row muted">${label}<i>${icon(k)}</i></div><div class="number">${value}</div><p>${detail}</p></article>`
}
function table(headers,rows){
 return '<div class="scroll"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
}
function trace(limit){
 return current.trace.slice(0,limit).map(([name,msg])=>`<div class="step"><div class="tick">✓</div><div><strong>${esc(name)}</strong><p>${esc(msg)}</p></div></div>`).join('')
}
function actions(){
 return `<div class="row"><button data-action="export">Export report</button>${current.status==='Review'?'<button class="primary" data-view="Drafts">Review drafts →</button>':''}</div>`
}
function overview(){
 const {brief:b,plan,excluded,totals:t,gap}=current
 const segments=plan.slice(0,5).map(x=>[x.buyer,x.qty])
 if(plan.length>5)segments.push(['Other buyers',plan.slice(5).reduce((a,x)=>a+x.qty,0)])
 return `<div class="row"><div><span class="tag">${current.demo?'Demo · fictional buyers':'Imported CSV'}</span><span class="tag ${current.status==='Approved'?'green':'gold'}">${current.status==='Review'?'Awaiting review':current.status}</span></div>${actions()}</div>
 <h1>${esc(b.product)} sales plan</h1>
 <p>${esc(b.goal)} · ${current.engine} · Strategy: ${current.strategy}</p>
 ${gap?`<div class="notice">Short by <strong>${fmt(gap)} t</strong>. Add qualifying buyers or revisit the target. The margin floor was preserved.</div>`:''}
 ${current.recovery.length?`<article class="stack"><h2>Options to close the gap</h2><p>These changes require negotiation and are excluded from the plan. Meet either the minimum price or the freight cap, holding other costs fixed.</p>
 ${table(['Buyer','Potential volume','Improvement / t','Min. price / t','Freight cap / t'],current.recovery.map(x=>[esc(x.buyer),fmt(x.qty)+' t',money(x.delta),money(x.price),x.max_freight<0?'Insufficient alone':money(x.max_freight)]))}
 <p>Remaining gap if all changes are accepted: ${fmt(current.residual)} t</p></article>`:''}
 <div class="cards">
 ${card('Allocated volume',fmt(t.volume)+' t',fmt(b.target)+' t target · '+t.buyers+' buyers','box')}
 ${card('Projected revenue',money(t.revenue),'Monthly · before costs','rupee')}
 ${card('Gross contribution',money(t.contribution),t.volume?money(Math.round(t.contribution/t.volume))+' per tonne · after freight':'No qualifying orders','chart')}
 </div>
 <div class="grid"><article><div class="row"><h2>Volume allocation</h2><span class="tag green">${(100*t.volume/b.target).toFixed(1)}% covered</span></div>
 <div class="bar">${segments.map((x,i)=>`<div style="flex:${x[1]};background:${palette[i]}"></div>`).join('')}${gap?`<div style="flex:${gap}"></div>`:''}</div>
 ${segments.map(([name,qty],i)=>`<div class="legend"><span style="background:${palette[i]}"></span><span>${esc(name)}</span><strong>${fmt(qty)} t</strong><span class="muted">${(qty*100/b.target).toFixed(1)}%</span></div>`).join('')}
 ${gap?`<p>Unallocated · ${fmt(gap)} t</p>`:''}
 </article><article><div class="row"><h2>Agent activity</h2><button class="link" data-view="Agent activity">View all →</button></div>${trace(4)}</article></div>
 <article><div class="row"><h2>Buyer breakdown</h2><p>Minimum margin · ${money(b.floor)}/t</p></div>
 ${table(['Buyer','City','Volume','Price / t','Freight / t','Margin / t','Contribution'],plan.map(x=>[esc(x.buyer),esc(x.city),fmt(x.qty)+' t',money(x.price),money(x.freight),money(x.margin),money(x.contribution)]))}
 <details><summary>Below margin floor (${excluded.length})</summary>${table(['Buyer','Price / t','Freight / t','Margin / t'],excluded.map(x=>[esc(x.buyer),money(x.price),money(x.freight),money(x.margin)]))}</details>
 </article>`
}
function activity(){
 return `<h1>Agent activity</h1><p>${esc(current.brief.goal)} · ${current.engine}</p>
 <article class="stack"><h2>Decision log</h2>${trace()}</article>
 <article class="stack"><h2>Strategies evaluated</h2>${table(['Strategy','Buyers','Largest order','Freight','Contribution'],current.scenarios.map(x=>[x.strategy+(x.strategy===current.strategy?' ✓':''),x.buyers,fmt(x.largest)+' t',money(x.freight),money(x.contribution)]))}
 <p>Profit prioritises high margins. Nearby prioritises short routes. Spread distributes tonnes as evenly as demand permits.</p></article>`
}
function drafts(){
 return `<div class="row"><h1>Outreach drafts</h1>${current.status==='Review'?'<button class="primary" data-action="approve">Approve plan</button>':esc(current.status)}</div>
 <p>Approval records your review locally. No messages will be sent. ${current.demo?'These buyers are fictional.':''}</p>
 ${current.gap?'<div class="notice">Plan has a shortfall of '+fmt(current.gap)+' t.</div>':''}
 ${current.plan.map((x,i)=>`<article class="stack"><div class="row"><h2>${esc(x.buyer)}</h2><button data-copy="${i}">Copy draft</button></div><textarea aria-label="Draft ${i+1}" readonly>${esc(x.draft)}</textarea></article>`).join('')}`
}
function historyView(){
 return '<h1>Plan history</h1><p>Saved on this computer</p>'+historyRows.map(x=>`<article class="row stack"><div><h3>${esc(x.goal)}</h3><p>#${x.id} · ${new Date(x.created).toLocaleString()} · ${x.status}</p></div><button data-id="${x.id}">Open plan</button></article>`).join('')
}
function show(page){
 view=page
 $('alert').textContent=''
 $('page').textContent=page
 $('count').textContent=current.plan.length
 document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('active',x.dataset.view===page))
 $('content').innerHTML=({'Overview':overview,'Agent activity':activity,'Drafts':drafts,'History':historyView})[page]()
 window.scrollTo(0,0)
}
async function refresh(){
 historyRows=await api('plans')
 if(!historyRows.length)current=await api('plans',formData())
 else current=await api('plans/'+historyRows[0].id)
 show('Overview')
}
document.addEventListener('click',async e=>{
 const button=e.target.closest('button')
 if(!button)return
 const d=button.dataset
 try{
  if(d.view){
   if(d.view==='History')historyRows=await api('plans')
   show(d.view)
  }
  if(d.id)await load(d.id)
  if(d.copy!==undefined){await navigator.clipboard.writeText(current.plan[d.copy].draft);button.textContent='Copied'}
  if(d.action==='approve'&&confirm('Mark this plan as reviewed? No messages will be sent.')){
   current=await api('plans/'+current.id+'/approve',{})
   show('Drafts')
  }
  if(d.action==='export'){
   const link=document.createElement('a')
   link.href=URL.createObjectURL(new Blob([JSON.stringify(current,null,2)],{type:'application/json'}))
   link.download='sales-plan-'+current.id+'.json'
   link.click()
   setTimeout(()=>URL.revokeObjectURL(link.href),5000)
  }
 }catch(err){$('alert').textContent=err.message}
})
$('new').onclick=()=>{
 $('error').textContent=''
 $('modal').showModal()
}
$('close').onclick=()=>$('modal').close()
$('dataset').onchange=()=>{$('csv').hidden=$('dataset').value==='sample'}
$('brief').onsubmit=async e=>{
 e.preventDefault()
 const submit=$('submit')
 submit.disabled=true
 submit.textContent='Planning…'
 $('error').textContent=''
 try{
  const body=formData()
  if($('dataset').value==='csv'){
   const file=$('csv').files[0]
   if(!file||file.size>150000)throw Error('Choose a CSV up to 150 KB')
   body.leads=await api('import',file)
  }
  current=await api('plans',body)
  $('modal').close()
  show('Overview')
 }catch(err){$('error').textContent=err.message}
 finally{submit.disabled=false;submit.textContent='Run agents →'}
}
refresh().catch(err=>{$('alert').textContent=err.message})
