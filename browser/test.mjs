import assert from 'node:assert/strict'
import {review,matchField,rank} from './web/review.mjs'
import {extract} from './feeds.mjs'
import worker from './dist/server/index.js'
import './check.cjs'
const p={role:'Trader',years:'1',turnover:'1000000',company:'Example'}
const text='Only manufacturers are eligible. Minimum annual turnover: ₹50 lakh. At least 2 years of relevant experience. Submit GST certificate and PAN.'
const r=review(text,p)
assert.deepEqual(r.checks.map(x=>x.status),Array(3).fill('Potential gap'))
assert.equal(r.docs.length,5)
assert.equal(review('Minimum turnover: Rs 1.5 crore.',{turnover:15000000}).checks[1].status,'Meets figure')
assert.equal(review('Minimum annual turnover: 20 lakh. Minimum turnover: 3 crore.',p).checks[1].status,'Review')
assert.equal(review('Check annexures.',p).checks[0].status,'Review')
assert.equal(review('Only manufacturers or authorised dealers can apply.',p).checks[0].status,'Review')
assert.equal(matchField('Name of Bidder',p),'Example')
assert.equal(matchField('Buyer company name',p),'')
assert.equal(matchField('Signature',p),'')
assert.equal(rank([{title:'Supply of pellets',org:'NTPC'},{title:'Repairs',org:'NTPC'}],'pellets')[0].title,'Supply of pellets')
assert.equal(extract('NTPC','<tr data-title="Example" data-close-at="2027-01-01T11:00:00"><td><a href="/NITDetails/NITs/123"></a></td></tr>')[0].close,'2027-01-01T11:00:00+05:30')
assert.equal(extract('CPPP','<tr><td><a id="DirectLink">1. Test</a></td><td>EX</td><td>01-Jan-2027 02:00 PM</td><td>unused</td></tr>')[0].close,'2027-01-01T14:00:00+05:30')
for(const path of ['/','/tenders','/tenders.mjs','/pdf.min.mjs','/pdf-worker.mjs'])assert.equal((await worker.fetch(new Request('https://test'+path))).status,200)
globalThis.fetch=async()=>{throw Error()}
assert.equal((await (await worker.fetch(new Request('https://test/feed/NTPC'))).json()).snapshot,true)
console.log('Tender checks passed')
