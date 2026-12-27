import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const users=new Map<string,any>();let counter=0;
vi.mock('../src/models.js',()=>({User:{
  exists:vi.fn(async({email})=>[...users.values()].some(u=>u.email===email)),
  create:vi.fn(async(data)=>{const id=(++counter).toString(16).padStart(24,'0');const u={...data,id,allergens:data.allergens??[]};users.set(id,u);return u;}),
  findOne:vi.fn(({email})=>({select:async()=>[...users.values()].find(u=>u.email===email)})),
  findById:vi.fn(async(id)=>users.get(id)),
  findByIdAndUpdate:vi.fn(async(id,{$set})=>{const u=users.get(id);Object.assign(u,$set);return u;}),
}}));
process.env.JWT_SECRET='test-secret-that-is-at-least-32-characters';process.env.MONGODB_URI='mongodb://localhost:27017/test';
const {app}=await import('../src/app.js');
const base={diet:'veg',allergens:[],city:'Pune',budget:500};
beforeEach(()=>{users.clear();counter=0;});
describe('authentication and profiles',()=>{
 it('signs up, logs in, and rejects wrong credentials',async()=>{const s=await request(app).post('/api/auth/signup').send({...base,email:'a@example.com',password:'password123'});expect(s.status).toBe(201);expect(s.body.token).toBeTruthy();expect((await request(app).post('/api/auth/login').send({email:'a@example.com',password:'password123'})).status).toBe(200);expect((await request(app).post('/api/auth/login').send({email:'a@example.com',password:'wrong'})).status).toBe(401);});
 it('validates profile values and derives identity from token',async()=>{const a=(await request(app).post('/api/eval/token').send(base)).body.token;const b=(await request(app).post('/api/eval/token').send(base)).body.token;expect((await request(app).patch('/api/profile').set('Authorization',`Bearer ${a}`).send({diet:'invalid'})).status).toBe(400);expect((await request(app).patch('/api/profile').set('Authorization',`Bearer ${a}`).send({city:'Delhi',userId:jwt.decode(b)?.sub})).status).toBe(400);expect((await request(app).patch('/api/profile').set('Authorization',`Bearer ${a}`).send({city:'Delhi'})).body.city).toBe('Delhi');expect((await request(app).get('/api/profile').set('Authorization',`Bearer ${b}`)).body.city).toBe('Pune');});
 it('creates fresh isolated eval users for all four diets',async()=>{for(const diet of ['veg','jain','eggetarian','nonveg']){const a=await request(app).post('/api/eval/token').send({...base,diet});const b=await request(app).post('/api/eval/token').send({...base,diet});expect(a.status).toBe(201);expect(Object.keys(a.body)).toEqual(['token']);expect(jwt.decode(a.body.token)?.sub).not.toBe(jwt.decode(b.body.token)?.sub);expect((await request(app).get('/api/profile').set('Authorization',`Bearer ${a.body.token}`)).body.diet).toBe(diet);}});
 it('rejects invalid eval input and unauthenticated profile access',async()=>{expect((await request(app).post('/api/eval/token').send({...base,diet:'other'})).status).toBe(400);expect((await request(app).get('/api/profile')).status).toBe(401);});
});
