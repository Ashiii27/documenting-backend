// The rules of our library. No SQL, no HTTP. That's why they can be tested without either.
import { RuleError } from '../errors.mjs';

const MAX_LOANS = 3;
const DAYS = 14;

// `transaction` runs a function with a repository. All or nothing.
export function loansService({ repository, transaction, today = () => new Date() }) {
  return {
    borrow({ bookId, memberId }) {
      const due = today();
      due.setUTCDate(due.getUTCDate() + DAYS);

      return transaction(async (repo) => {
        const member = await repo.lockMember(memberId);
        if (!member) throw new RuleError('not_found', 'there is no such member');
        if (await repo.countOpen(memberId) >= MAX_LOANS) throw new RuleError('too_many_loans', `at most ${MAX_LOANS} books at a time`);
        if (!await repo.takeCopy(bookId)) {
          if (!await repo.bookExists(bookId)) throw new RuleError('not_found', 'there is no such book');
          throw new RuleError('no_copy_left', 'all copies are on loan');
        }
        try {
          return await repo.insert({ bookId, memberId, dueOn: due.toISOString().slice(0, 10) });
        } catch (err) {
          if (err.constraint === 'one_open_loan') throw new RuleError('already_borrowed', 'this member has the book already');
          throw err;
        }
      });
    },

    giveBack(id) {
      return transaction(async (repo) => {
        const loan = await repo.close(id);
        if (!loan) {
          if (!await repo.find(id)) throw new RuleError('not_found', 'there is no such loan');
          throw new RuleError('already_returned', 'this book is back already');
        }
        await repo.putBack(loan.book_id);
        return loan;
      });
    },

    async get(id) {
      const loan = await repository.find(id);
      if (!loan) throw new RuleError('not_found', 'there is no such loan');
      return loan;
    },
  };
}
