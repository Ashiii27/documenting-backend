// SQL, and nothing but SQL. `db` is a pool, or one connection inside a transaction.
export const loansRepository = (db) => ({
  async lockMember(id) { // whoever comes second for the same member waits here
    const { rows } = await db.query('SELECT id, name FROM members WHERE id = $1 FOR UPDATE', [id]);
    return rows[0] ?? null;
  },
  async countOpen(memberId) {
    const { rows } = await db.query('SELECT count(*)::int AS n FROM loans WHERE member_id = $1 AND returned_at IS NULL', [memberId]);
    return rows[0].n;
  },
  async takeCopy(bookId) { // checking and taking in one step
    const { rowCount } = await db.query('UPDATE books SET copies = copies - 1 WHERE id = $1 AND copies > 0', [bookId]);
    return rowCount === 1;
  },
  async putBack(bookId) {
    await db.query('UPDATE books SET copies = copies + 1 WHERE id = $1', [bookId]);
  },
  async bookExists(id) {
    return (await db.query('SELECT 1 FROM books WHERE id = $1', [id])).rowCount === 1;
  },
  async insert({ bookId, memberId, dueOn }) {
    const { rows } = await db.query(
      'INSERT INTO loans (book_id, member_id, due_on) VALUES ($1, $2, $3) RETURNING *', [bookId, memberId, dueOn]);
    return rows[0];
  },
  async close(id) { // null if it doesn't exist or has been returned already
    const { rows } = await db.query('UPDATE loans SET returned_at = now() WHERE id = $1 AND returned_at IS NULL RETURNING *', [id]);
    return rows[0] ?? null;
  },
  async find(id) {
    const { rows } = await db.query(
      `SELECT l.*, b.title, m.name AS member_name, m.internal_note
         FROM loans l JOIN books b ON b.id = l.book_id JOIN members m ON m.id = l.member_id
        WHERE l.id = $1`, [id]);
    return rows[0] ?? null;
  },
});
