import assert from 'node:assert/strict';
import test from 'node:test';
import { serverPageInfo } from './server-pagination.ts';

test('reads Laravel paginator metadata from the response envelope', () => {
  assert.deepEqual(serverPageInfo({
    data: [{ id: 1 }],
    meta: { current_page: 2, last_page: 4, total: 31 },
    links: { prev: '/?page=1', next: '/?page=3' },
  }), {
    currentPage: 2,
    lastPage: 4,
    total: 31,
    hasPrevious: true,
    hasNext: true,
  });
});

test('supports nested paginator payloads and missing totals', () => {
  assert.deepEqual(serverPageInfo({
    data: {
      data: [{ id: 1 }],
      meta: { current_page: '1', last_page: '2' },
      links: { next: '/?page=2' },
    },
  }), {
    currentPage: 1,
    lastPage: 2,
    total: null,
    hasPrevious: false,
    hasNext: true,
  });
});

test('returns no page controls for non-paginated responses', () => {
  assert.equal(serverPageInfo({ data: [{ id: 1 }] }), null);
  assert.equal(serverPageInfo([{ id: 1 }]), null);
  assert.equal(serverPageInfo(null), null);
});
