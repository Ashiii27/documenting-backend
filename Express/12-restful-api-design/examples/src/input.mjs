// Everything that comes from outside passes through here first.
import { ApiError } from './errors.mjs';

const RULES = {
  title: (v) => (typeof v === 'string' && v.trim() !== '' && v.length <= 200 ? null : 'must be a text of 1 to 200 characters'),
  done: (v) => (typeof v === 'boolean' ? null : 'must be true or false'),
};

export function readTask(req, { partial }) {
  if (!req.is('application/json')) throw new ApiError(415, 'json_please', 'send content-type: application/json');
  const body = req.body;
  if (body === undefined || Array.isArray(body)) throw new ApiError(400, 'object_please', 'the body must be a JSON object');

  const fields = [];
  for (const [name, value] of Object.entries(body)) {
    const problem = Object.hasOwn(RULES, name) ? RULES[name](value) : 'is not known';
    if (problem) fields.push({ name, problem });
  }
  if (!partial && !Object.hasOwn(body, 'title')) fields.push({ name: 'title', problem: 'is missing' });
  if (partial && Object.keys(body).length === 0) fields.push({ name: 'title', problem: 'send at least one field' });
  if (fields.length) throw new ApiError(422, 'invalid', 'please correct these fields', fields);
  return body.title === undefined ? { ...body } : { ...body, title: body.title.trim() };
}

export function readList(query) {
  const allowed = ['after', 'limit', 'done'];
  const unknown = Object.keys(query).filter((name) => !allowed.includes(name));
  if (unknown.length) throw new ApiError(400, 'unknown_filter', `allowed are: ${allowed.join(', ')}`);
  if (query.done !== undefined && !['true', 'false'].includes(query.done)) throw new ApiError(400, 'bad_filter', 'done must be true or false');
  return {
    after: number('after', query.after ?? '0', 0),
    limit: Math.min(number('limit', query.limit ?? '20', 1), 100),
    done: query.done === undefined ? undefined : query.done === 'true',
  };
}

export function number(name, text, min) {
  const value = /^\d{1,9}$/.test(text) ? Number(text) : NaN;
  if (!(value >= min)) throw new ApiError(400, 'bad_number', `${name} must be a whole number from ${min}`);
  return value;
}
