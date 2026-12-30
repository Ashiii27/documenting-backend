// Keeps the tasks. Knows nothing about HTTP. A database would go here (topic 16).
export function createStore() {
  const tasks = new Map();
  let nextId = 1;

  return {
    // The `limit` tasks after the one with the id `after`.
    list({ after, limit, done }) {
      const found = [...tasks.values()].filter((t) => t.id > after && (done === undefined || t.done === done));
      return { items: found.slice(0, limit), more: found.length > limit };
    },
    find: (id) => tasks.get(id),
    create(fields) {
      const task = { id: nextId++, ...fields, version: 1, createdAt: new Date().toISOString() };
      tasks.set(task.id, task);
      return task;
    },
    update(id, fields) {
      const old = tasks.get(id);
      const task = { ...old, ...fields, version: old.version + 1 };
      tasks.set(id, task);
      return task;
    },
    remove: (id) => tasks.delete(id),
  };
}
