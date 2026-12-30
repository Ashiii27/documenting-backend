// Translates between HTTP and the service. If there's an `if` in here, it's probably in the wrong place.
import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../validate.mjs';

const Id = z.object({ id: z.coerce.number().int().positive().max(2_147_483_647) });
const NewLoan = z.strictObject({ bookId: z.int().positive().max(2_147_483_647), memberId: z.int().positive().max(2_147_483_647) });

// What a loan looks like from outside. A new column doesn't get out by accident.
const show = (loan) => ({
  id: loan.id,
  bookId: loan.book_id,
  memberId: loan.member_id,
  dueOn: loan.due_on,
  returnedAt: loan.returned_at,
  ...(loan.title && { title: loan.title }),
});

export function loansRoutes(service) {
  const router = Router();
  router.post('/', validate({ body: NewLoan }), async (req, res) => {
    const loan = await service.borrow(req.input.body);
    res.status(201).location(`${req.baseUrl}/${loan.id}`).json(show(loan));
  });
  router.get('/:id', validate({ params: Id }), async (req, res) => {
    res.json(show(await service.get(req.input.params.id)));
  });
  router.post('/:id/return', validate({ params: Id }), async (req, res) => {
    res.json(show(await service.giveBack(req.input.params.id)));
  });
  return router;
}
