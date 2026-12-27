import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  MONGODB_URI: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
});
export function getConfig() { return schema.parse(process.env); }
