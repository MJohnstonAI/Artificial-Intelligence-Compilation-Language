import { createTodo, toggleTodo, deleteTodo } from './state.mjs';
import { loadTodos, saveTodos } from './storage.mjs';

const form = document.querySelector('#add-form');
const input = document.querySelector('#todo-title');
const list = document.querySelector('#todos');
const status = document.querySelector('#status');
let todos = [];
try { todos = loadTodos(); } catch (error) { status.textContent = `Unable to restore tasks: ${error.message}`; }

function render() {
  list.replaceChildren();
  for (const todo of todos) {
    const row = document.createElement('li');
    row.className = todo.completed ? 'done' : '';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.id = `todo-${todo.id}`;
    checkbox.checked = todo.completed;
    checkbox.addEventListener('change', () => commit(toggleTodo(todos, todo.id)));
    const label = document.createElement('label');
    label.htmlFor = checkbox.id;
    label.textContent = todo.title;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Delete';
    remove.setAttribute('aria-label', `Delete ${todo.title}`);
    remove.addEventListener('click', () => commit(deleteTodo(todos, todo.id)));
    row.append(checkbox, label, remove);
    list.append(row);
  }
}

function commit(next) {
  try {
    saveTodos(next);
    todos = next;
    status.textContent = `${todos.length} task${todos.length === 1 ? '' : 's'}`;
    render();
    return true;
  } catch (error) {
    status.textContent = `Unable to save tasks: ${error.message}`;
    render();
    return false;
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  try {
    if (commit(createTodo(todos, input.value, crypto.randomUUID()))) input.value = '';
  } catch (error) { status.textContent = error.message; }
});
render();
