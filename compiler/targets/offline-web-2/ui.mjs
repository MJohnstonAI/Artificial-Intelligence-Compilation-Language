// Reviewed offline-web/2 runtime template (owned-template/2). Renders any contract's UI projection.
// Safety by construction: values reach the DOM only through textContent and setAttribute, never as HTML.
import { app } from './app.mjs';
import { step } from './model.mjs';
import { load, save } from './storage.mjs';

const root = document.querySelector('#app'), status = document.querySelector('#status');
const entities = new Map(app.entities.map(e => [e.name, e]));
let state;
{ const loaded = load(); state = loaded.state; if (!loaded.ok) status.textContent = 'Some stored data was invalid and has been ignored.'; }

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined && v !== false) node.setAttribute(k, v === true ? '' : String(v));
  for (const c of children) node.append(c);
  return node;
}

function control(param, scope) {
  const id = `${scope}-${param.name}`, t = param.type;
  let input, read;
  if (t.kind === 'bool') { input = el('input', { id, name: param.name, type: 'checkbox' }); read = () => input.checked; }
  else if (t.kind === 'enum') { input = el('select', { id, name: param.name }, ...t.values.map(v => el('option', { value: v }, v))); read = () => input.value; }
  else if (t.kind === 'int') { input = el('input', { id, name: param.name, type: 'number', step: 1, min: t.min, max: t.max, required: true }); read = () => (input.value.trim() === '' ? null : Number(input.value)); }
  else { input = el('input', { id, name: param.name, type: 'text', maxlength: t.maxLength, autocomplete: 'off' }); read = () => input.value; }
  const wrap = el('div', { class: `control control-${t.kind}` }, el('label', { for: id }, param.label), input);
  return { wrap, read, reset: () => { if (t.kind === 'text' || t.kind === 'int') input.value = ''; else if (t.kind === 'bool') input.checked = false; } };
}

function operationForm(op, row, rowLabel) {
  const scope = row === null ? `op-${op.name}` : `op-${op.name}-${row}`;
  const controls = op.params.map(p => control(p, scope));
  // A parameterless action's availability is known now: step() is pure. Unavailable actions stay focusable
  // (aria-disabled, not disabled) so activating one still explains why it is not allowed.
  const unavailable = op.params.length === 0 && !step(state, op.name, {}, row).ok;
  const button = el('button', { type: 'submit', 'aria-label': rowLabel ? `${op.label} ${rowLabel}` : null, 'aria-disabled': unavailable ? 'true' : null }, op.label);
  const form = el('form', { 'data-op': op.name, class: row === null ? 'operation' : 'row-operation' }, ...controls.map(c => c.wrap), button);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const args = Object.fromEntries(op.params.map((p, i) => [p.name, controls[i].read()]));
    if (act(op, args, row) && row === null) controls.forEach(c => c.reset());
    // Keep keyboard focus where the person was working (names are schema-restricted, safe in selectors).
    const again = root.querySelector(row === null ? `form.operation[data-op="${op.name}"]` : `li[data-index="${row}"] form[data-op="${op.name}"]`) ?? root.querySelector('form');
    again?.querySelector('input,select,button')?.focus();
  });
  return form;
}

const display = (t, v) => (t.kind === 'bool' ? (v ? 'Yes' : 'No') : String(v));
function render() {
  root.replaceChildren();
  for (const op of app.operations.filter(o => o.row === null)) root.append(operationForm(op, null, null));
  for (const s of app.state) {
    const entity = entities.get(s.entity), rows = state[s.name];
    const titleField = entity.fields.find(f => f.type.kind === 'text');
    const list = el('ul', { 'aria-label': s.label });
    rows.forEach((record, i) => {
      const rowLabel = titleField ? record[titleField.name] : `${entity.label} ${i + 1}`;
      const fields = el('dl', { class: 'fields' }, ...entity.fields.flatMap(f => [el('dt', {}, f.label), el('dd', { 'data-field': f.name, 'data-value': JSON.stringify(record[f.name]) }, display(f.type, record[f.name]))]));
      const actions = el('div', { class: 'actions' }, ...app.operations.filter(o => o.row === s.name).map(o => operationForm(o, i, rowLabel)));
      list.append(el('li', { 'data-index': i }, fields, actions));
    });
    root.append(el('section', { 'data-state': s.name }, el('h2', {}, `${s.label} (${rows.length})`), rows.length ? list : el('p', { class: 'empty' }, 'Nothing here yet.')));
  }
}

const reasons = { precondition: op => `“${op.label}” is not allowed right now.`, argument: () => 'Please check the values entered.', capacity: () => 'This list is full.', row: () => 'That item no longer exists.', refinement: () => 'Rejected: the change would break a contract rule.', invariant: () => 'Rejected: the change would break a contract rule.', operation: () => 'Unknown action.' };
function act(op, args, row) {
  const result = step(state, op.name, args, row);
  if (result.ok) { state = result.state; status.textContent = save(state) ? 'Saved.' : 'Storage unavailable. Changes remain in this page only.'; }
  else status.textContent = reasons[result.reason](op);
  status.setAttribute('data-result', result.ok ? 'ok' : result.reason);
  render();
  return result.ok;
}
render();
