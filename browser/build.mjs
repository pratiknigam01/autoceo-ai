import fs from 'node:fs'
const read=file=>fs.readFileSync(file,'utf8')
const assets={}
fs.mkdirSync('vendor',{recursive:true})
for(const file of ['pdf.min.mjs','pdf.worker.min.mjs'])fs.copyFileSync('node_modules/pdfjs-dist/build/'+file,'vendor/'+file)
fs.copyFileSync('node_modules/pdfjs-dist/LICENSE','vendor/pdf-LICENSE.txt')
for(const dir of ['web','vendor'])for(const file of fs.readdirSync(dir)){
 const type={mjs:'text/javascript',js:'text/javascript',html:'text/html',css:'text/css',csv:'text/csv',txt:'text/plain'}[file.split('.').pop()]
 if(type)assets['/'+file]=[read(dir+'/'+file),type]
}
const code='const assets='+JSON.stringify(assets)+';\nconst snapshot='+read('snapshot.json')+';\n'+read('feeds.mjs')+'\n'+read('worker.mjs')
fs.mkdirSync('dist/server',{recursive:true})
fs.writeFileSync('dist/server/index.js',code)
