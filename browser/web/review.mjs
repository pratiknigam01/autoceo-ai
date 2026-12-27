// Fit TF-IDF to the notices in this scan, then score the buyer's search locally.
export function rank(rows,brief){
 const tokens=s=>s.toLowerCase().match(/[a-z0-9]{3,}/g)?.filter(t=>!['the','and','for','from','with','are','need','want','tenders','tender'].includes(t)).map(t=>t.replace(/s$/,''))||[]
 const corpus=rows.map(x=>tokens(x.title+' '+x.org+' '+x.ref))
 const freq=new Map()
 for(const doc of corpus)for(const t of new Set(doc))freq.set(t,(freq.get(t)||0)+1)
 const vector=doc=>{
  const v=new Map()
  for(const t of doc)if(freq.has(t))v.set(t,Math.log((1+rows.length)/(1+freq.get(t)))+1)
  const len=Math.hypot(...v.values())||1
  for(const [k,val] of v)v.set(k,val/len)
  return v
 }
 const q=vector(tokens(brief))
 return corpus.map((terms,i)=>{
  const v=vector(terms)
  return {item:rows[i],score:[...q].reduce((sum,[t,w])=>sum+w*(v.get(t)||0),0)}
 }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).map(x=>x.item)
}
const papers=[
 ['GST registration certificate',/\bGST(?:IN)?\b|goods and services tax/i],
 ['PAN card',/\bPAN\b|permanent account number/i],
 ['Udyam / MSME proof',/\b(?:udyam|msme|mse|nsic)\b/i],
 ['Financial statements / CA certificate',/turnover|audited|balance sheet|chartered accountant/i],
 ['Past orders and completion certificates',/work orders?|experience|completion certificate|purchase orders?|prior supply/i],
 ['Bid security or exemption evidence',/\bEMD\b|bid security|earnest money/i],
 ['OEM / manufacturer evidence',/\boem\b|manufacturer|authori[sz]ation letter/i],
 ['Technical compliance statement',/technical specifications?|compliance sheet|test certificate/i],
 ['Original price schedule',/bill of quantities|\bboq\b|price schedule/i],
 ['Declarations in official format',/declaration|undertaking|affidavit|non.blacklisting/i],
 ['Power of attorney / signatory proof',/power of attorney|board resolution|authorised signatory/i],
 ['Local content statement',/make in india|local content/i],
 ['Tender fee or exemption evidence',/tender fee|document fee/i],
 ['Digital signing requirements',/digital signature|\bdsc\b/i]
]
export function review(text,p){
 const lines=text.split('--- Page break ---').flatMap((s,i)=>s.split(/\n\s*\n|(?=\n\s*\d+\.\d+\s+[A-Za-z])|(?<=[.!?])\s+(?=[A-Z])/).flatMap(part=>{
  const t=part.replace(/\s+/g,' ').trim(),result=[]
  for(let j=0;j<t.length;j+=440)result.push({page:i+1,text:t.slice(j,j+600)})
  return result
 }))
 const find=re=>lines.find(x=>re.test(x.text))
 const docs=papers.flatMap(([name,re])=>find(re)?[{name,...find(re)}]:[])
 const checks=[]
 function add(name,status,detail,hit){checks.push({name,status,detail,...hit})}
 const role=find(/\b(?:only (?:the )?(?:original equipment )?manufacturers?|manufacturers? only|bidder (?:shall|should|must) be (?:a |the )?(?:manufacturer|OEM)\b|traders? (?:are )?not (?:eligible|allowed|permitted))/i)
 const alt=find(/authori[sz]ed (?:dealer|reseller|distributor|agent)|traders? (?:are )?(?:eligible|allowed)|or (?:dealer|supplier|trader)/i)
 const gap=role&&!alt&&!/\bor\b|unless|except/i.test(role.text)&&p.role==='Trader'
 add('Bidder type',gap?'Potential gap':'Review',gap?'This clause may exclude traders. Check exceptions.':alt?'Verify authorisation and dealer conditions.':role?'Check the manufacturer requirement.':'No clear restriction identified. Verify in the full bid.',role||alt)
 function compare(name,rows,value,key,provided,format){
  const hits=rows.map(row=>[row,value(row.text)]).filter(x=>x[1]>0&&Number.isFinite(x[1]))
  const n=new Set(hits.map(x=>x[1])).size===1?hits[0][1]:null
  const known=provided!==''&&provided!=null&&+provided>=0
  add(name,!n||!known?'Review':+provided>=n?'Meets figure':'Potential gap',
   n?'Detected '+format(n)+(known?' · Entered '+format(+provided):' · Add your figure')+'. Confirm units, periods and exemptions.':'No single clear threshold. Check all '+key+' clauses manually.',hits[0]?.[0]||rows[0])
 }
 compare('Annual turnover',lines.filter(x=>/turnover/i.test(x.text)),s=>{
  const tail=s.slice(s.search(/turnover/i)+8)
  const m=tail.match(/(?:not (?:be )?less than|at least|minimum of|minimum|not below|should be|shall be|must be|:|≥|^\s*of)?\s*(?:inr|rs\.?|₹)?\s*([\d,]+(?:\.\d+)?)\s*(crores?|cr\b|lakhs?|lacs?|million|thousand)\b/i)||tail.match(/(?:inr|rs\.?|₹)\s*([\d,]+(?:\.\d+)?)/i)
  if(!m)return
  const unit=(m[2]||'').toLowerCase()
  return Number(m[1].replaceAll(',',''))*(unit.startsWith('cr')?1e7:unit.startsWith('la')?1e5:unit==='million'?1e6:unit?1000:1)
 },'turnover',p.turnover,n=>'₹'+n.toLocaleString('en-IN'))
 compare('Experience',lines.filter(x=>/experience/i.test(x.text)),s=>{
  const m=s.match(/(?:minimum(?: of)?|at least|not less than)\s*(\d{1,2})\s*(?:\(\w+\)\s*)?years?['’ ]*(?:of )?(?:similar |relevant |prior )?experience|experience\s*(?:required)?\s*(?:of|:|at least|minimum)\s*(\d{1,2})\s*years?/i)
  return m&&Number(m[1]||m[2])
 },'experience',p.years,n=>n+' years')
 for(const [name,re] of [['Bid security',/earnest money|bid security|\bEMD\b/i],['Exemptions and alternatives',/exempt|relaxation|holding company|start[- ]?up/i],['Delivery and capacity',/delivery period|quantity required|supply capacity|delivery schedule/i],['Qualification clauses',/pre.?qualif|qualification requirement|eligibility criteria|qualifying requirement/i]]){
  if(find(re))add(name,'Review','Confirm applicability in the original document.',find(re))
 }
 return {checks,docs}
}
export function matchField(label,p){
 const key=label.replace(/[_\.\[\]-]/g,' ').toLowerCase().trim()
 if(/buyer|authority|purchaser|client|witness|bank|signature|stamp|price|password|otp|declaration|agree|date|amount|beneficiary/.test(key))return ''
 for(const [re,k] of [[/gstin|gst no|gst number/,'gst'],[/\bpan\b/,'pan'],[/email|e mail/,'email'],[/phone|mobile/,'phone'],[/registered address|bidder address|address of bidder|^address$/,'address'],[/contact person|representative name/,'person'],[/company name|legal name|firm name|bidder name|name of (?:the )?(?:bidder|firm|company|tenderer)|organisation name/,'company'],[/(?:tender|bid|nit) (?:no|number|reference|id)/,'ref']]){
  if(re.test(key))return p[k]||''
 }
 return ''
}
