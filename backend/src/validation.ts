import { z } from 'zod';

export const citySchema = z.enum(['Bengaluru','Mumbai','Delhi','Hyderabad','Chennai','Pune']);
export const dietSchema = z.enum(['veg','jain','eggetarian','nonveg']);
export const allergenSchema = z.enum(['gluten','tree_nut','peanut','soy','dairy','egg','shellfish']);
export const profileSchema = z.object({
  diet: dietSchema,
  allergens: z.array(allergenSchema).max(7),
  city: citySchema,
  budget: z.number().int().nonnegative().finite().optional(), // rupees at API boundary
}).strict();
export const signupSchema = profileSchema.extend({email:z.email(),password:z.string().min(8).max(128),address:z.string().trim().min(1).max(500).optional(),lat:z.number().min(-90).max(90).optional(),lng:z.number().min(-180).max(180).optional()}).strict();
export const loginSchema = z.object({email:z.email(),password:z.string()}).strict();
export const updateSchema = profileSchema.partial().extend({address:z.string().trim().min(1).max(500).nullable().optional(),lat:z.number().min(-90).max(90).nullable().optional(),lng:z.number().min(-180).max(180).nullable().optional()}).strict();
export const restaurantSchema = z.object({id:z.string().regex(/^R\d{3}$/),name:z.string(),city:citySchema,cuisine:z.string(),description:z.string(),lat:z.number(),lng:z.number(),rating:z.number(),open_hours:z.string().regex(/^\d{2}:\d{2}-\d{2}:\d{2}$/),is_open:z.boolean(),price_band:z.number().int().min(1).max(4)}).strict();
export const dishSchema = z.object({id:z.string().regex(/^D\d{4}$/),restaurant_id:z.string().regex(/^R\d{3}$/),name:z.string(),veg_type:z.enum(['veg','egg','nonveg']),jain_friendly:z.boolean(),spice_level:z.number().int().min(0).max(5),allergens:z.array(allergenSchema),price:z.number().int().nonnegative(),prep_minutes:z.number().int().nonnegative(),rating:z.number()}).strict();
