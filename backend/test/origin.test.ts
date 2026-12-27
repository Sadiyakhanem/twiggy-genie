import {it,expect} from 'vitest'
import request from 'supertest'
import {app} from '../src/app.js'
it('denies unknown origins before bearer processing',async()=>{
 expect((await request(app).options('/mcp').set('Origin','https://example.invalid')).status).toBe(403)
 expect((await request(app).get('/api/health').set('Origin','http://localhost:5173')).headers['access-control-allow-origin']).toBe('http://localhost:5173')
})
