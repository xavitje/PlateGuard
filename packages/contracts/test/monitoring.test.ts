import { describe, expect, it } from 'vitest';
import { ClientErrorZ, usageArea } from '../src/index.js';

describe('usageArea', () => {
  it('turns an address into an area without labels, slugs or ids', () => {
    expect(usageArea('/')).toBe('landing');
    expect(usageArea('/tables')).toBe('tables');
    expect(usageArea('/tables/12')).toBe('table');
    expect(usageArea('/menu/bistro-noord')).toBe('guest-menu');
    expect(usageArea('/admin/recipes')).toBe('admin');
    expect(usageArea('/kitchen')).toBe('kitchen');
    expect(usageArea('/nope/1')).toBe('other');
  });
});

describe('ClientErrorZ', () => {
  it('cuts a long message short instead of refusing it', () => {
    const e = ClientErrorZ.parse({ area: 'kitchen', message: 'x'.repeat(1000) });
    expect(e.message).toHaveLength(300);
    expect(ClientErrorZ.safeParse({ area: 'nowhere', message: 'x' }).success).toBe(false);
  });
});
