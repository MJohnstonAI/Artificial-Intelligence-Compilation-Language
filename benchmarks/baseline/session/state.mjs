export function createTodo(todos, title, id) {
  const text = typeof title === 'string' ? title.trim() : '';
  if (!text || text.length > 200) throw new Error('Enter a task of 1 to 200 characters.');
  if (typeof id !== 'string' || !id || todos.some(todo => todo.id === id)) throw new Error('Task ID must be unique.');
  return [...todos, { id, title: text, completed: false }];
}

export function toggleTodo(todos, id) {
  return todos.map(todo => todo.id === id ? { ...todo, completed: !todo.completed } : todo);
}

export function deleteTodo(todos, id) {
  return todos.filter(todo => todo.id !== id);
}

export function decodeTodos(serialized) {
  if (serialized === null) return [];
  const data = JSON.parse(serialized);
  const ids = new Set();
  if (!Array.isArray(data) || !data.every(todo => {
    if (todo === null || typeof todo !== 'object' || typeof todo.id !== 'string' || !todo.id || ids.has(todo.id)
      || typeof todo.title !== 'string' || !todo.title.trim() || todo.title.length > 200 || typeof todo.completed !== 'boolean') return false;
    ids.add(todo.id);
    return true;
  })) throw new Error('Stored tasks are invalid.');
  return data.map(({ id, title, completed }) => ({ id, title, completed }));
}
