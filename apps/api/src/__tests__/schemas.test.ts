import { describe, expect, it } from 'vitest';
import { claimInputSchema, itemInputSchema, itemQuerySchema, registerSchema } from '@lf/shared';

const validItem = {
  type: 'Found',
  category: 'Electronics',
  title: 'Black calculator',
  description: 'Found a black scientific calculator on a desk in Lab 3.',
  block: 'New IT',
  location: 'Software Lab 3',
  occurredOn: '2026-11-15',
  contactEmail: 'someone@campus.edu',
  isUrgent: false,
  photoUrls: [],
};

describe('item input', () => {
  it('accepts a well-formed report', () => {
    expect(itemInputSchema.safeParse(validItem).success).toBe(true);
  });

  it('rejects an unknown block', () => {
    const result = itemInputSchema.safeParse({ ...validItem, block: 'Basement' });
    expect(result.success).toBe(false);
  });

  it('rejects a description that is too short', () => {
    expect(itemInputSchema.safeParse({ ...validItem, description: 'short' }).success).toBe(false);
  });

  it('rejects more than three photos', () => {
    const urls = ['https://a.test/1.jpg', 'https://a.test/2.jpg', 'https://a.test/3.jpg', 'https://a.test/4.jpg'];
    expect(itemInputSchema.safeParse({ ...validItem, photoUrls: urls }).success).toBe(false);
  });

  it('defaults pagination sensibly', () => {
    const query = itemQuerySchema.parse({});
    expect(query.page).toBe(1);
    expect(query.limit).toBe(20);
    expect(query.sort).toBe('newest');
  });

  it('caps the page size at 50', () => {
    expect(itemQuerySchema.safeParse({ limit: '500' }).success).toBe(false);
  });
});

describe('auth and claims', () => {
  it('rejects a password under 8 characters', () => {
    const result = registerSchema.safeParse({ name: 'Asha', email: 'a@b.co', password: 'short' });
    expect(result.success).toBe(false);
  });

  it('lowercases the email', () => {
    const parsed = registerSchema.parse({ name: 'Asha', email: 'ASHA@Campus.EDU', password: 'longenough' });
    expect(parsed.email).toBe('asha@campus.edu');
  });

  it('requires 15 characters of proof', () => {
    expect(claimInputSchema.safeParse({ itemId: 'x', proof: 'too short' }).success).toBe(false);
    expect(
      claimInputSchema.safeParse({ itemId: 'x', proof: 'it has a blue sticker on the lid' }).success,
    ).toBe(true);
  });
});
