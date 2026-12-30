import express from 'express';

class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    Object.assign(this, { status, code, details });
  }
}
const badRequest = (message) => new ApiError(400, 'bad_request', message);
const notFound = (message) => new ApiError(404, 'not_found', message);

// ---- storage ---------------------------------------------------------------
// No lock needed: JavaScript runs one piece of code at a time, and there is no
// `await` between checking the title and saving the book.
const books = new Map();
let nextId = 1;

function addBook(input) {
  for (const book of books.values()) {
    if (book.title === input.title) {
      throw new ApiError(409, 'conflict', `a book called "${input.title}" already exists`);
    }
  }
  const book = { id: nextId++, ...input };
  books.set(book.id, book);
  return book;
}

// ---- checking input --------------------------------------------------------
function parseBook(body) {
  const { title, author, pages } = body ?? {};
  const details = [];
  const isText = (value) => typeof value === 'string' && value.trim() !== '';
  if (!isText(title)) details.push({ field: 'title', message: 'must be text and not empty' });
  if (!isText(author)) details.push({ field: 'author', message: 'must be text and not empty' });
  if (!Number.isInteger(pages) || pages < 1) {
    details.push({ field: 'pages', message: 'must be a whole number, 1 or more' });
  }
  if (details.length) throw new ApiError(422, 'validation_failed', 'the book is not valid', details);
  return { title: title.trim(), author: author.trim(), pages };
}

function parseNumber(name, text, { min, max = Number.MAX_SAFE_INTEGER }) {
  const value = /^\d+$/.test(text) ? Number(text) : NaN;
  if (!(value >= min && value <= max)) throw badRequest(`${name} must be a number from ${min} to ${max}`);
  return value;
}

// ---- routes ----------------------------------------------------------------
const app = express();
app.use(express.json());

app.get('/health', (req, res) => res.json({ status: 'ok' }));

app.get('/books', (req, res) => {
  const limit = parseNumber('limit', req.query.limit ?? '20', { min: 1, max: 100 });
  const offset = parseNumber('offset', req.query.offset ?? '0', { min: 0 });
  const all = [...books.values()]; // a Map keeps the order things were added
  res.json({ data: all.slice(offset, offset + limit), total: all.length });
});

app.post('/books', (req, res) => {
  const book = addBook(parseBook(req.body));
  res.status(201).location(`/books/${book.id}`).json(book);
});

app.get('/books/:id', (req, res) => {
  const book = books.get(parseNumber('id', req.params.id, { min: 0 }));
  if (!book) throw notFound('no such book');
  res.json(book);
});

app.delete('/books/:id', (req, res) => {
  if (!books.delete(parseNumber('id', req.params.id, { min: 0 }))) throw notFound('no such book');
  res.status(204).end();
});

app.use(() => {
  throw notFound('no such URL');
});

// Every error in the app ends up here, so they all have the same shape.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.parse.failed') err = badRequest('the body is not valid JSON');
  if (!(err instanceof ApiError)) {
    console.error(err);
    err = new ApiError(500, 'internal_error', 'something went wrong');
  }
  const { status, code, message, details } = err;
  res.status(status).json({ error: { code, message, details } });
});

const port = Number(process.env.PORT ?? 3000);
app.listen(port, (err) => {
  if (err) throw err; // Express 5 calls this even if the port was taken
  console.log(`listening on http://localhost:${port}`);
});
