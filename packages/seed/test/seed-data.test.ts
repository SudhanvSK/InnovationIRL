import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import customers from '../data/customers.json';
import products from '../data/products.json';
import { SeedCustomer, SeedProduct } from '../src/schema';

describe('seed data', () => {
  it('files are arrays', () => {
    expect(Array.isArray(customers)).toBe(true);
    expect(Array.isArray(products)).toBe(true);
  });

  it('customers.json parses 25 valid synthetic customers with unique keys, names, and non-null phones', () => {
    const parsed = z.array(SeedCustomer).safeParse(customers);
    expect(parsed.success, parsed.success ? '' : z.prettifyError(parsed.error)).toBe(true);
    if (!parsed.success) return;

    expect(parsed.data).toHaveLength(25);
    expect(new Set(parsed.data.map((c) => c.key)).size).toBe(25);
    expect(new Set(parsed.data.map((c) => c.name.trim().toLowerCase())).size).toBe(25);

    const phones = parsed.data.map((c) => c.phone).filter((p): p is string => p !== null);
    expect(new Set(phones).size).toBe(phones.length);

    expect(parsed.data.find((c) => c.key === 'c01')?.name).toBe('Ramesh Kulkarni');
    expect(parsed.data.find((c) => c.key === 'c02')?.name).toBe('Lakshmi Hiremath');
  });

  it('products.json parses 40 valid products with unique keys and names', () => {
    const parsed = z.array(SeedProduct).safeParse(products);
    expect(parsed.success, parsed.success ? '' : z.prettifyError(parsed.error)).toBe(true);
    if (!parsed.success) return;

    expect(parsed.data).toHaveLength(40);
    expect(new Set(parsed.data.map((p) => p.key)).size).toBe(40);
    expect(new Set(parsed.data.map((p) => p.name.trim().toLowerCase())).size).toBe(40);
    expect(parsed.data.find((p) => p.key === 'p04')?.name).toBe('Sunflower Oil 1L');
  });
});
