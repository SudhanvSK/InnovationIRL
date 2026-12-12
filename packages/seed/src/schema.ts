// Seed data contract (Track D task D1). customers.json and products.json are arrays of these.
import { z } from 'zod';

export const SeedCustomer = z.object({
  key: z.string().regex(/^c\d{2}$/),
  name: z.string().min(2).max(60),
  phone: z.string().regex(/^9000000\d{3}$/).nullable(),
  note: z.string().max(200).nullable(),
  creditLimitRupees: z.number().int().min(0).max(100000).nullable(),
  profile: z.enum(['regular', 'occasional', 'bulk', 'slow_payer']),
  area: z.string().min(2).max(40),
});
export const SeedProduct = z.object({
  key: z.string().regex(/^p\d{2}$/),
  name: z.string().min(2).max(60),
  unit: z.enum(['pcs', 'kg', 'g', 'l', 'ml', 'pack', 'dozen']),
  priceRupees: z.number().positive().max(100000),
  openingStock: z.number().min(0),
  lowStock: z.number().min(0),
  category: z.enum(['Grains', 'Pulses', 'Oil', 'Essentials', 'Spices', 'Dairy', 'Snacks', 'Household', 'Personal care', 'Vegetables', 'Other']),
  popularity: z.number().int().min(1).max(5),
});
export type SeedCustomer = z.infer<typeof SeedCustomer>;
export type SeedProduct = z.infer<typeof SeedProduct>;
