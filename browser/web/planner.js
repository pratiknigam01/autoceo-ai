const model = {"words": ["balance", "best", "buyers", "closest", "concentration", "distance", "diversification", "diversify", "earnings", "evenly", "exposure", "freight", "highest", "local", "margin", "maximize", "minimize", "nearby", "orders", "prefer", "profit", "profitability", "reduce", "returns", "revenue", "risk", "shipping", "shortest", "spread", "transport"], "idf": [2.6094379124341005, 2.6094379124341005, 2.203972804325936, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005, 2.6094379124341005], "labels": ["nearby", "profit", "spread"], "weights": [[-3.575911418409059, -3.575911418409059, -3.2124472236535437, -3.120165024000733, -3.575911418409059, -3.120165024000733, -3.575911418409059, -3.575911418409059, -3.575911418409059, -3.575911418409059, -3.575911418409059, -3.1704463103008944, -3.575911418409059, -3.1578999646863037, -3.575911418409059, -3.575911418409059, -3.1704463103008944, -3.1578999646863037, -3.575911418409059, -3.1578999646863037, -3.575911418409059, -3.575911418409059, -3.575911418409059, -3.575911418409059, -3.575911418409059, -3.575911418409059, -3.1704463103008944, -3.120165024000733, -3.575911418409059, -3.1704463103008944], [-3.5595183357935865, -3.154053227685422, -3.5595183357935865, -3.5595183357935865, -3.5595183357935865, -3.5595183357935865, -3.5595183357935865, -3.5595183357935865, -3.154053227685422, -3.5595183357935865, -3.5595183357935865, -3.5595183357935865, -3.024718339054016, -3.5595183357935865, -3.1037719413852605, -3.1037719413852605, -3.5595183357935865, -3.5595183357935865, -3.5595183357935865, -3.5595183357935865, -3.024718339054016, -3.1037719413852605, -3.5595183357935865, -3.154053227685422, -3.154053227685422, -3.5595183357935865, -3.5595183357935865, -3.5595183357935865, -3.5595183357935865, -3.5595183357935865], [-3.205371261669061, -3.5750113110715596, -3.161083216897786, -3.5750113110715596, -3.205371261669061, -3.5750113110715596, -3.10059324302442, -3.10059324302442, -3.5750113110715596, -3.1192649166632336, -3.205371261669061, -3.5750113110715596, -3.5750113110715596, -3.5750113110715596, -3.5750113110715596, -3.5750113110715596, -3.5750113110715596, -3.5750113110715596, -3.1192649166632336, -3.5750113110715596, -3.5750113110715596, -3.5750113110715596, -3.205371261669061, -3.5750113110715596, -3.5750113110715596, -3.205371261669061, -3.5750113110715596, -3.5750113110715596, -3.1192649166632336, -3.5750113110715596]], "prior": [-1.0986122886681098, -1.0986122886681098, -1.0986122886681098]}
const sampleCSV = "buyer,city,sector,demand,price,distance\nNorthstar Foods,Rajkot,Food processing,550,8850,48\nWillow Paper,Morbi,Paper,460,8600,32\nHarbor Textiles,Ahmedabad,Textiles,480,9100,198\nJuniper Dairy,Surendranagar,Dairy,360,8750,116\nOrchid Ceramics,Wankaner,Ceramics,420,8350,12\nMeadow Oils,Jamnagar,Edible oils,260,8650,141\nSummit Mills,Surat,Textiles,630,8300,448\nElm Packaging,Vadodara,Packaging,300,8400,306\n"
function priority(goal){
 const tokens=goal.toLowerCase().match(/\w+/g)||[]
 const vector=model.words.map((w,i)=>model.idf[i]*tokens.filter(t=>t===w).length)
 const length=Math.hypot(...vector)
 if(!length)return 'profit'
 const scores=model.weights.map((row,i)=>row.reduce((sum,w,j)=>sum+w*vector[j]/length,model.prior[i]))
 return model.labels[scores.indexOf(Math.max(...scores))]
}
function parseCSV(text){
 const records=[]
 let line=[],field='',quoted=false,closed=false
 text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')+'\n'
 for(let i=0;i<text.length;i++){
  const c=text[i]
  if(quoted){
   if(c==='"' && text[i+1]==='"'){field+='"';i++}
   else if(c==='"'){quoted=false;closed=true}
   else field+=c
  }else if(c===','||c==='\n'){
   line.push(field.trim());field='';closed=false
   if(c==='\n'){if(line.some(Boolean))records.push(line);line=[]}
  }else if(closed||c==='"'&&field)throw Error('Check CSV quotation marks.')
  else if(c==='"')quoted=true
  else field+=c
 }
 if(quoted)throw Error('Unclosed CSV quotation mark.')
 if(records.shift()?.join(',')!=='buyer,city,sector,demand,price,distance')throw Error('Use the template header and column order.')
 if(!records.length||records.length>200)throw Error('Include 1–200 buyers.')
 const names=new Set()
 return records.map((row,i)=>{
  const [buyer,city,sector,demand,price,distance]=row
  if(row.length!==6||row.slice(0,3).some((x,j)=>!x||x.length>[70,50,50][j]||/^[=+@-]|[\x00-\x1f]/.test(x))||
    row.slice(3).some((x,j)=>!/^\d+$/.test(x)||+x<(j===2?0:1)||+x>[100000,1000000,10000][j])||
    names.has(buyer.toLowerCase()))throw Error('Invalid or duplicate buyer in CSV row '+(i+2)+'. Check names and whole numbers.')
  names.add(buyer.toLowerCase())
  return {buyer,city,sector,demand:+demand,price:+price,distance:+distance}
 })
}
function calculate(b){
 if(!b.goal.trim()||!b.product.trim())throw Error('Enter an objective and product.')
 const data=b.leads||parseCSV(sampleCSV)
 const rows=data.map(x=>({...x,freight:x.distance*b.rate,margin:x.price-b.cost-x.distance*b.rate}))
 const eligible=rows.filter(x=>x.margin>=b.floor),excluded=rows.filter(x=>x.margin<b.floor)
 const trace=[['Research',`Read ${rows.length} leads across ${new Set(rows.map(x=>x.city)).size} cities.`],
 ['Logistics',`Priced ${rows.length} routes at ₹${b.rate} per tonne-km.`],
 ['Finance',`${eligible.length} buyers meet the floor. Eligible demand is ${fmt(eligible.reduce((s,x)=>s+x.demand,0))} t.`]]
 const strategy=b.mode==='offline'?priority(b.goal):b.mode
 const scenarios=[],plans={}
 for(const type of new Set([strategy,'profit','spread','nearby'])){
  const sorted=[...eligible].sort((a,z)=>z.margin-a.margin||a.distance-z.distance||a.buyer.localeCompare(z.buyer))
  if(type==='nearby')sorted.sort((a,z)=>a.distance-z.distance)
  if(type==='spread')sorted.sort((a,z)=>a.demand-z.demand)
  let remaining=b.target
  const plan=[]
  sorted.forEach((x,i)=>{
   const qty=Math.min(x.demand,type==='spread'?Math.ceil(remaining/(sorted.length-i)):remaining)
   if(qty)plan.push({...x,qty,contribution:qty*x.margin})
   remaining-=qty
  })
  plans[type]=plan.sort((a,z)=>z.contribution-a.contribution)
  const sum=f=>plan.reduce((s,x)=>s+f(x),0)
  scenarios.push({strategy:type,volume:b.target-remaining,buyers:plan.length,largest:Math.max(0,...plan.map(x=>x.qty)),
    contribution:sum(x=>x.contribution),freight:sum(x=>x.qty*x.freight),revenue:sum(x=>x.qty*x.price)})
 }
 const plan=plans[strategy], totals=scenarios[0],gap=b.target-totals.volume
 trace.push(['Sales',`Compared three strategies. The ${strategy} plan allocates ${fmt(totals.volume)} t to ${plan.length} buyers.`])
 let residual=gap
 const recovery=[]
 for(const x of [...excluded].sort((a,z)=>z.margin-a.margin)){
  if(!residual)break
  const delta=b.floor-x.margin,qty=Math.min(residual,x.demand)
  recovery.push({buyer:x.buyer,qty,delta,price:x.price+delta,max_freight:x.freight-delta})
  residual-=qty
 }
 if(gap)trace.push(['Procurement',`Found ${recovery.length} renegotiation options. Even if accepted, ${fmt(residual)} t would still need new buyers.`])
 for(const x of plan)x.draft=`Hello ${x.buyer} team,\n\nWould you be interested in discussing a monthly supply of ${fmt(x.qty)} tonnes of ${b.product} delivered to ${x.city} at an indicative ₹${fmt(x.price)} per tonne? Please share your specifications, delivery schedule and payment terms. Pricing is subject to confirmation.\n\nRegards,\n[Your name]`
 trace.push(['Outreach',`Prepared ${plan.length} drafts. Nothing sent.`])
 return {brief:b,demo:!b.leads,created:new Date().toISOString(),status:plan.length?'Review':'Blocked',plan,totals,strategy,
   recovery,gap,residual,excluded,trace,scenarios,engine:b.mode==='offline'?'Browser ML':'Manual priority'}
}
const plansInTab=[]
async function api(path,data){
 if(path==='import')return parseCSV(await data.text())
 if(path==='plans'&&!data)return [...plansInTab].reverse().map(p=>({...p,goal:p.brief.goal}))
 if(path==='plans'){
  const result=calculate(data)
  result.id=plansInTab.push(result)
  return result
 }
 const plan=plansInTab[Number(path.split('/')[1])-1]
 if(path.endsWith('/approve')&&plan.status==='Review')plan.status='Approved'
 return plan
}
