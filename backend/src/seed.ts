import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import { getConfig } from './config.js';
import { Restaurant, Dish } from './models.js';
import { restaurantSchema, dishSchema } from './validation.js';

const dir=path.resolve(process.cwd(),'../dataset/twiggy_genie_v1');
async function main(){
 const restaurants=restaurantSchema.array().parse(JSON.parse(await fs.readFile(path.join(dir,'restaurants.json'),'utf8')));
 const dishes=dishSchema.array().parse(JSON.parse(await fs.readFile(path.join(dir,'dishes.json'),'utf8')));
 if(restaurants.length!==120||dishes.length!==3000)throw Error('Unexpected source counts');
 const restaurantIds=new Set(restaurants.map(r=>r.id));if(restaurantIds.size!==120||new Set(dishes.map(d=>d.id)).size!==3000||dishes.some(d=>!restaurantIds.has(d.restaurant_id)))throw Error('Duplicate ID or orphan dish in source');
 await mongoose.connect(getConfig().MONGODB_URI);
 try{
  await Restaurant.bulkWrite(restaurants.map(r=>({updateOne:{filter:{id:r.id},update:{$set:r},upsert:true}})));
  await Dish.bulkWrite(dishes.map(({price,...d})=>({updateOne:{filter:{id:d.id},update:{$set:{...d,pricePaise:price*100}},upsert:true}})));
  const [rc,dc,linked]=await Promise.all([Restaurant.countDocuments({id:{$in:[...restaurantIds]}}),Dish.countDocuments({id:{$in:dishes.map(d=>d.id)}}),Dish.countDocuments({restaurant_id:{$nin:[...restaurantIds]}})]);
  if(rc!==120||dc!==3000||linked!==0)throw Error(`Seed verification failed: ${rc} restaurants, ${dc} dishes, ${linked} orphan dishes`);
  console.log(`Verified ${rc} restaurants, ${dc} dishes, no orphan dishes. Repeated seed updates the same IDs.`);
 }finally{await mongoose.disconnect();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
