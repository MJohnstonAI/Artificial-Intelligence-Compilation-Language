import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

for (const variant of ['persistent', 'session']) {
  const { createTodo, toggleTodo, deleteTodo, decodeTodos } = await import(`./${variant}/state.mjs`);
  const { loadTodos, saveTodos, storageKind, storageKey } = await import(`./${variant}/storage.mjs`);

  test(`${variant}: create, toggle both ways, delete, preserve other tasks and input`, () => {
    const empty = [];
    const first = createTodo(empty, '  First task  ', 'a');
    const second = createTodo(first, 'Second task', 'b');
    assert.deepEqual(empty, []);
    assert.deepEqual(first, [{ id: 'a', title: 'First task', completed: false }]);
    const toggled = toggleTodo(second, 'a');
    assert.equal(toggled[0].completed, true);
    assert.equal(second[0].completed, false);
    assert.deepEqual(toggled[1], second[1]);
    assert.deepEqual(toggleTodo(toggled, 'a'), second);
    assert.deepEqual(deleteTodo(toggled, 'a'), [second[1]]);
    assert.deepEqual(toggleTodo(second, 'missing'), second);
    assert.deepEqual(deleteTodo(second, 'missing'), second);
  });

  test(`${variant}: blank, overlong, duplicate IDs and corrupt stored records are rejected`, () => {
    assert.throws(() => createTodo([], '   ', 'a'));
    assert.throws(() => createTodo([], 'x'.repeat(201), 'a'));
    assert.throws(() => createTodo(createTodo([], 'One', 'a'), 'Two', 'a'));
    for (const invalid of ['bad json', '{}', '[null]', '[{"id":"a","title":"A","completed":"false"}]', '[{"id":"a","title":"A","completed":false},{"id":"a","title":"B","completed":true}]']) {
      assert.throws(() => decodeTodos(invalid));
    }
    assert.deepEqual(decodeTodos(null), []);
  });

  test(`${variant}: exact storage selection, roundtrip and storage errors`, () => {
    const expectedKind = variant === 'persistent' ? 'localStorage' : 'sessionStorage';
    assert.equal(storageKind, expectedKind);
    const values = new Map();
    const host = { [expectedKind]: { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) } };
    assert.deepEqual(loadTodos(host), []);
    const tasks = toggleTodo(createTodo([], '<img src=x onerror=alert(1)>', 'a'), 'a');
    saveTodos(tasks, host);
    assert.deepEqual(loadTodos(host), tasks);
    assert.equal(values.size, 1);
    assert.ok(values.has(storageKey));
    assert.throws(() => saveTodos(tasks, { [expectedKind]: { setItem() { throw new Error('quota'); } } }), /quota/);
  });
}

test('requirement change preserves all unrelated UI and state bytes', async () => {
  for (const file of ['index.html', 'styles.css', 'app.mjs', 'state.mjs']) {
    assert.deepEqual(await readFile(new URL(`./persistent/${file}`, import.meta.url)), await readFile(new URL(`./session/${file}`, import.meta.url)));
  }
  const before = await readFile(new URL('./persistent/storage.mjs', import.meta.url), 'utf8');
  const after = await readFile(new URL('./session/storage.mjs', import.meta.url), 'utf8');
  assert.equal(after, before.replace("'localStorage'", "'sessionStorage'"));
});
