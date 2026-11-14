import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Booking, Me, Trip, Tokens } from '@/lib/api-types';

const read = (rel: string) => readFileSync(path.resolve(__dirname, rel), 'utf8');

describe('Types de l’API', () => {
  it('sont identiques à ceux du mobile (aucune dérive entre les deux applications)', () => {
    const web = read('../lib/api-types.ts');
    const mobile = read('../../../mobile/src/api/types.ts');
    expect(web.endsWith(mobile)).toBe(true);
    expect(web.slice(0, web.length - mobile.length)).toMatch(/^\/\*[\s\S]*\*\/\n$/);
  });

  it('décrivent les objets principaux', () => {
    const tokens: Tokens = { accessToken: 'a', refreshToken: 'r', expiresIn: '15m' };
    const keys: Array<keyof Me | keyof Trip | keyof Booking> = ['id'];
    expect(tokens.expiresIn).toBe('15m');
    expect(keys).toContain('id');
  });
});
