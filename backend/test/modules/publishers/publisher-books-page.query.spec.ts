import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { PublisherBooksPageQuery } from '../../../src/modules/publishers/dto/publisher-books-page.query';

const ID = '01a22b1b-9773-7d6b-983a-b4f35615afb2';
const errorsOf = (query: Record<string, string>) =>
  validateSync(plainToInstance(PublisherBooksPageQuery, query));

describe('PublisherBooksPageQuery', () => {
  it('defaults to newest', () => {
    const query = plainToInstance(PublisherBooksPageQuery, {});

    expect(query.sort).toBe('newest');
    expect(validateSync(query)).toHaveLength(0);
  });

  it.each([
    [{ afterDate: '2026-01-01', afterId: ID }],
    [{ sort: 'oldest', afterDate: '2026-01-01', afterId: ID }],
    [{ sort: 'top-rated' }],
    [{ sort: 'top-rated', afterScore: '4.50', afterCount: '3', afterId: ID }],
  ])('accepts %j', (query) => {
    expect(errorsOf(query)).toHaveLength(0);
  });

  it.each([
    [{ sort: 'popular' }],
    [{ afterDate: '2026-01-01' }],
    [{ afterId: ID }],
    [{ afterScore: '4.50', afterCount: '3', afterId: ID }],
    [{ sort: 'top-rated', afterDate: '2026-01-01', afterId: ID }],
    [{ sort: 'top-rated', afterScore: '4.50', afterId: ID }],
    [{ sort: 'top-rated', afterScore: '5.10', afterCount: '3', afterId: ID }],
    [{ afterDate: '2026-13-01', afterId: ID }],
  ])('rejects %j', (query) => {
    expect(errorsOf(query).length).toBeGreaterThan(0);
  });
});
