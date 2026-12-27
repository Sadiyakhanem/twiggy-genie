import assert from 'node:assert/strict'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js'
const api=new URL(process.env.API_ORIGIN)
const ui=new URL(process.env.FRONTEND_ORIGIN)
if([api,ui].some(u=>u.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(u.hostname)))throw Error('HTTPS required')
const client=new Client({name:'submission-check',version:'1'})
try{
const health=await fetch(new URL('/api/health',api))
assert.equal((await health.json()).database,'connected')
const endpoint=new URL('/mcp',api)
assert.equal((await fetch(endpoint,{method:'POST'})).status,401)
const preflight=await fetch(endpoint,{method:'OPTIONS',headers:{Origin:ui.origin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,content-type'}})
assert.equal(preflight.headers.get('access-control-allow-origin'),ui.origin)
assert.equal((await fetch(endpoint,{method:'OPTIONS',headers:{Origin:'https://example.invalid'}})).status,403)
const profile={city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:300}
const create=await fetch(new URL('/api/eval/token',api),{method:'POST',headers:{Origin:ui.origin,'Content-Type':'application/json'},body:JSON.stringify(profile)})
assert.equal(create.status,201)
const {token}=await create.json()
const headers={Authorization:'Bearer '+token}
await client.connect(new StreamableHTTPClientTransport(endpoint,{requestInit:{headers}}))
const {tools}=await client.listTools()
assert.deepEqual(tools.map(t=>t.name).sort(),['add_to_cart','cancel_order','get_menu','place_order','preview_order','search_restaurants','track_order','view_cart'])
const cart=await client.callTool({name:'view_cart',arguments:{}})
assert.equal(cart.structuredContent.items.length,0)
console.log(api.origin,'health, CORS, token, discovery and isolated cart passed')
if(process.argv.includes('--chat')){
const res=await fetch(new URL('/api/genie',api),{method:'POST',headers:{...headers,Origin:ui.origin,'Content-Type':'application/json'},body:JSON.stringify({message:'Find spicy vegetarian food under 300 without peanuts',history:[]}),signal:AbortSignal.timeout(55000)})
assert.equal(res.status,200)
let chunks=0,body=''
for await(const part of res.body){chunks++;body+=new TextDecoder().decode(part,{stream:true})}
const events=body.trim().split('\n').map(JSON.parse)
console.log(events.filter(e=>e.trace||e.error).map(e=>e.trace||e.error),chunks);assert(events.some(e=>e.trace==='search_restaurants')&&events.some(e=>e.text)&&!events.some(e=>e.error))
console.log('Live search and answer, HTTP chunks',chunks)
}
} catch(e){console.error('Smoke check failed',e.name,e.statusCode||e.code||'');process.exitCode=1}
finally{await client.close()}
