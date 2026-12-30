export class InputError extends Error {
  name = 'InputError';
  constructor(issues) {
    super('invalid input');
    this.fields = issues.map((i) => ({ name: i.path.join('.') || i.keys?.join(', '), problem: i.message }));
  }
}

// validate({ params: …, body: … }) puts the checked values into req.input.
export const validate = (schemas) => (req, res, next) => {
  req.input = {};
  for (const [part, schema] of Object.entries(schemas)) {
    const result = schema.safeParse(req[part] ?? {});
    if (!result.success) throw new InputError(result.error.issues);
    req.input[part] = result.data;
  }
  next();
};
