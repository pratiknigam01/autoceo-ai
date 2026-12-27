const cache=new Map()
async function remote(url){
 const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(12000)})
 if(!response.ok)throw Error('Portal unavailable')
 return response
}
async function feed(name){
 const old=cache.get(name)
 if(old&&Date.now()-Date.parse(old.at)<900000)return old
 try{
  const items=extract(name,await (await remote(portals[name])).text())
  if(!items.length)throw Error()
  const result={items,at:new Date().toISOString(),snapshot:false}
  cache.set(name,result)
  return result
 }catch{return {...(old||snapshot[name]),snapshot:true}}
}
async function notice(id){
 const base='https://ntpctender.ntpc.co.in'
 const html=await (await remote(base+'/NITDetails/NITs/'+id)).text()
 const link=html.match(/href="(\/Uploads\/[\w.-]+\.pdf)"/i)?.[1]
 if(!link)throw Error()
 const pdf=await remote(base+link)
 if(+pdf.headers.get('Content-Length')>12000000)throw Error()
 const bytes=await pdf.arrayBuffer()
 if(bytes.byteLength>12000000||new Uint8Array(bytes)[0]!==37)throw Error()
 return new Response(bytes,{headers:{'Content-Type':'application/pdf','Cache-Control':'public,max-age=600'}})
}
export default {async fetch(request){
 const path=new URL(request.url).pathname
 if(!['GET','HEAD'].includes(request.method))return new Response('',{status:405})
 const name=path.match(/^\/feed\/(CPPP|NTPC|SAMARTH)$/)?.[1]
 if(name)return Response.json(await feed(name),{headers:{'Cache-Control':'public,max-age=300'}})
 const id=path.match(/^\/notice\/(\d{1,8})$/)?.[1]
 if(id){try{return await notice(id)}catch{return new Response('Import the notice manually.',{status:502})}}
 const asset=assets[path==='/'?'/index.html':path==='/tenders'?'/tenders.html':path]
 if(!asset)return new Response('Not found',{status:404})
 return new Response(asset[0],{headers:{'Content-Type':asset[1]+'; charset=utf-8','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cache-Control':'no-cache'}})
}}
