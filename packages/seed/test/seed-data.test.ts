import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import customers from '../data/customers.json';
import products from '../data/products.json';
import { SeedCustomer, SeedProduct } from '../src/schema';

describe('seed data', () => {
  it.skipIf(customers.length === 0)('customers.json matches the schema', () => {
    expect(z.array(SeedCustomer).safeParse(customers).success).toBe(true);
  });

  it.skipIf(products.length === 0)('products.json matches the schema', () => {
    expect(z.array(SeedProduct).safeParse(products).success).toBe(true);
  });

  it('files are arrays', () => {
    expect(Array.isArray(customers)).toBe(true);
    expect(Array.isArray(products)).toBe(true);
  });
});
