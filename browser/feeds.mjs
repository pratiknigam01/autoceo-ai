export const portals={NTPC:'https://ntpctender.ntpc.co.in/Index/Search',CPPP:'https://eprocure.gov.in/epublish/app',SAMARTH:'https://samarth.powermin.gov.in/home/tenders'}
const clean=s=>(s||'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim()
export function extract(source,html){
 const items=[]
 if(source==='CPPP')html=html.split('latestcorrigendums_title')[0]
 for(const row of html.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)||[]){
  const cells=Array.from(row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi),m=>clean(m[1]))
  let title,ref='',close='',url=portals[source],org='',id=''
  if(source==='NTPC'){
   const attr=k=>clean(row.match(new RegExp('data-'+k+'="([^"]*)"'))?.[1])
   id=row.match(/href="\/NITDetails\/NITs\/(\d+)"/)?.[1]
   if(!id)continue
   title=attr('title');ref=attr('ref');org=attr('source')
   url='https://ntpctender.ntpc.co.in/NITDetails/NITs/'+id
   if(/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?$/.test(attr('close-at')))close=attr('close-at')+'+05:30'
  }else if(source==='CPPP'){
   if(cells.length!==4||!row.includes('DirectLink')||!/^\d+\./.test(cells[0]))continue
   const m=cells[2].match(/^(\d\d)-(\w{3})-(\d{4}) (\d\d):(\d\d) (AM|PM)/)
   if(!m)continue
   const mon='JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(m[2])/3+1
   const two=n=>String(n).padStart(2,'0')
   close=m[3]+'-'+two(mon)+'-'+m[1]+'T'+two(+m[4]%12+(m[6]==='PM'?12:0))+':'+m[5]+':00+05:30'
   title=cells[0].replace(/^\d+\.\s*/,'');ref=cells[1]
  }else{
   if(cells.length!==4||!row.includes('tender-action-view'))continue
   title=cells[1];ref=title.match(/GEM\/\d{4}\/B\/\d+/i)?.[0]||''
  }
  if(title)items.push({source,title:title.slice(0,350),ref,close,url,org,id})
 }
 return items
}
