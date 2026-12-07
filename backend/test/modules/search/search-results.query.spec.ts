import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { SearchQuery } from '../../../src/modules/search/dto/search.query';
import { SearchResultsQuery } from '../../../src/modules/search/dto/search-results.query';

const ID = '01a22b1b-9773-7d6b-983a-b4f35615afb2';
const errorsOf = (query: Record<string, string>) =>
  validateSync(plainToInstance(SearchResultsQuery, query));

describe('SearchQuery', () => {
  it('normalizes the keyword and rejects empty or too long ones', () => {
    const query = plainToInstance(SearchQuery, { q: '  kim   đồng ' });

    expect(query.q).toBe('kim đồng');
    expect(validateSync(query)).toHaveLength(0);
    expect(
      validateSync(plainToInstance(SearchQuery, { q: '   ' })),
    ).not.toHaveLength(0);
    expect(validateSync(plainToInstance(SearchQuery, {}))).not.toHaveLength(0);
    expect(
      validateSync(plainToInstance(SearchQuery, { q: 'a'.repeat(101) })),
    ).not.toHaveLength(0);
  });
});

describe('SearchResultsQuery', () => {
  it.each([
    [{ q: 'd' }],
    [{ q: 'đi', afterText: 'di bo', afterId: ID }],
    [{ q: 'kim' }],
    [{ q: 'kim', afterScore: '0.6666667', afterCount: '3', afterId: ID }],
    [{ q: 'kim', afterScore: '1', afterCount: '0', afterId: ID }],
  ])('accepts %j', (query) => {
    expect(errorsOf(query)).toHaveLength(0);
  });

  it.each([
    // tiền tố mà thiếu afterId / gửi con trỏ trigram
    [{ q: 'd', afterText: 'd' }],
    [{ q: 'd', afterId: ID }],
    [{ q: 'di', afterScore: '1', afterCount: '0', afterId: ID }],
    // trigram mà gửi con trỏ tiền tố / thiếu phần
    [{ q: 'kim', afterText: 'kim', afterId: ID }],
    [{ q: 'kim', afterScore: '1', afterId: ID }],
    [{ q: 'kim', afterScore: '2', afterCount: '0', afterId: ID }],
    [{ q: 'kim', afterScore: '1', afterCount: '-1', afterId: ID }],
    [{ q: 'kim', afterScore: '1', afterCount: '0', afterId: 'x' }],
  ])('rejects %j', (query) => {
    expect(errorsOf(query).length).toBeGreaterThan(0);
  });
});
