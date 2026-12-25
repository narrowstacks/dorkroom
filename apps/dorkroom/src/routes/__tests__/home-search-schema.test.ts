import { SITE_SEARCH_MAX_LENGTH } from '@dorkroom/logic';
import { describe, expect, it } from 'vitest';
import { parseSearch, stringifySearch } from '../search-params';
import { homeSearchSchema } from '../search-schemas';

const read = (search: string) => homeSearchSchema.parse(parseSearch(search)).q;

describe('homeSearchSchema', () => {
  it.each([
    ['a number', '?q=400', '400'],
    ['a boolean', '?q=true', 'true'],
    ['JSON', '?q=%7B%22a%22%3A1%7D', '{"a":1}'],
    ['a quoted string', '?q=%22hp5%22', '"hp5"'],
    ['plus signs as spaces', '?q=tri-x+30s', 'tri-x 30s'],
    ['a bad escape', '?q=100%', '100%'],
    ['a repeated param, taking the last', '?q=hp5&q=fp4', 'fp4'],
    ['white space around and within', '?q=%20hp5%0A%20%20800+', 'hp5 800'],
    ['nothing', '?q=', undefined],
    ['only white space', '?q=+%09+', undefined],
    ['no param', '', undefined],
  ])('reads %s', (_name, search, expected) => {
    expect(read(search)).toBe(expected);
  });

  it.each([
    'f/8 1/125 to f/2.8',
    '12s +1/3',
    'hp5 & dd-x #2 = "50%" ?',
    "24 °C ½ 感度 🎞️ o'neill",
    '<img src=x onerror=alert(1)>',
  ])('round-trips %s', (q) => {
    expect(read(stringifySearch({ q }))).toBe(q);
  });

  it('writes a readable address for an ordinary search', () => {
    expect(stringifySearch({ q: 'tri-x 30s' })).toBe('?q=tri-x+30s');
  });

  it('cuts a long search, never through an emoji', () => {
    const max = SITE_SEARCH_MAX_LENGTH;
    expect(homeSearchSchema.parse({ q: 'x'.repeat(5000) }).q).toHaveLength(max);
    expect(homeSearchSchema.parse({ q: `${'x'.repeat(max - 1)}🎞` }).q).toBe(
      'x'.repeat(max - 1)
    );
  });

  it('keeps other params', () => {
    expect(homeSearchSchema.parse({ q: 'hp5', utm_source: 'x' })).toEqual({
      q: 'hp5',
      utm_source: 'x',
    });
  });
});
