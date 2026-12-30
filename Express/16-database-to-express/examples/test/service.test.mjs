// The rules, without a database and without HTTP. Takes milliseconds.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loansService } from '../src/loans/loans.service.mjs';

function setup(answers = {}) {
  const calls = [];
  const repo = {
    lockMember: async () => ({ id: 1 }), countOpen: async () => 0, takeCopy: async () => true, bookExists: async () => true,
    insert: async (loan) => { calls.push(loan); return { id: 1, ...loan }; }, ...answers,
  };
  return { calls, service: loansService({ repository: repo, transaction: (work) => work(repo), today: () => new Date('2026-12-30T23:30:00Z') }) };
}
const borrow = { bookId: 1, memberId: 1 };

test('a loan lasts 14 days, also over New Year', async () => {
  const { service, calls } = setup();
  await service.borrow(borrow);
  assert.equal(calls[0].dueOn, '2027-01-13');
});

for (const [open, allowed] of [[2, true], [3, false]]) {
  test(`with ${open} books at home, borrowing is ${allowed ? 'allowed' : 'refused'}`, async () => {
    const { service, calls } = setup({ countOpen: async () => open });
    if (allowed) await service.borrow(borrow);
    else await assert.rejects(service.borrow(borrow), { code: 'too_many_loans' });
    assert.equal(calls.length, allowed ? 1 : 0);
  });
}

test('an unknown error is not disguised as a rule', async () => {
  const { service } = setup({ insert: async () => { throw new Error('connection lost'); } });
  await assert.rejects(service.borrow(borrow), { message: 'connection lost' });
});
