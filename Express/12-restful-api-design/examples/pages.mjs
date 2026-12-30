// Newest first, 3 per page. While you're reading page 1, somebody adds a task.
const byNewest = (list) => [...list].sort((a, b) => b - a);
const page = (list, { offset = 0, before = Infinity }) => byNewest(list).filter((id) => id < before).slice(offset, offset + 3);

const tasks = [1, 2, 3, 4, 5, 6];
const first = page(tasks, {});
tasks.push(7); // here it is
console.log('page 1:             ', first);
console.log('page 2 with offset: ', page(tasks, { offset: 3 }));
console.log('page 2 with "after":', page(tasks, { before: first.at(-1) }));
