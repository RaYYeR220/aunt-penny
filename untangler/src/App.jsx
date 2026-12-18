import React, { useEffect, useMemo, useState } from 'react';
import './App.css';

const uid = () => Math.random().toString(36).slice(2, 9);
const EXAMPLE_PEOPLE = ['Ava', 'Ben', 'Cleo', 'Dan', 'Eve', 'Finn', 'Gus'];
const exampleExpenses = people => [
  { id: uid(), description: 'Cabin deposit', payer: people[1], amount: 28000, sharers: people },
  { id: uid(), description: 'Groceries', payer: people[5], amount: 2000, sharers: [people[3], people[1]] },
  { id: uid(), description: 'Hot chocolate', payer: people[4], amount: 7000, sharers: people },
  { id: uid(), description: 'Dinner', payer: people[2], amount: 24000, sharers: [people[0], people[4], people[3], people[5], people[1], people[6]] },
  { id: uid(), description: 'Fuel', payer: people[4], amount: 24000, sharers: [people[2], people[4], people[3], people[1], people[6], people[5]] },
  { id: uid(), description: 'Ski wax', payer: people[0], amount: 3500, sharers: people }
];

function splitCents(amount, names) {
  const base = Math.floor(amount / names.length), remainder = amount % names.length;
  return Object.fromEntries(names.map((name, i) => [name, base + (i < remainder ? 1 : 0)]));
}
function balances(people, expenses) {
  const out = Object.fromEntries(people.map(p => [p, 0]));
  expenses.forEach(e => { out[e.payer] += e.amount; const split = splitCents(e.amount, e.sharers); e.sharers.forEach(p => { out[p] -= split[p]; }); });
  return out;
}
function oneByOne(expenses) {
  return expenses.flatMap(e => { const split = splitCents(e.amount, e.sharers); return e.sharers.filter(p => p !== e.payer && split[p] > 0).map(p => ({ from: p, to: e.payer, amount: split[p] })); });
}
function greedy(balance) {
  const debtors = Object.entries(balance).filter(([, v]) => v < 0).map(([name, amount]) => ({ name, amount: -amount }));
  const creditors = Object.entries(balance).filter(([, v]) => v > 0).map(([name, amount]) => ({ name, amount }));
  const result = [];
  while (debtors.some(d => d.amount) && creditors.some(c => c.amount)) {
    debtors.sort((a, b) => b.amount - a.amount); creditors.sort((a, b) => b.amount - a.amount);
    const d = debtors.find(x => x.amount) , c = creditors.find(x => x.amount);
    const amount = Math.min(d.amount, c.amount); result.push({ from: d.name, to: c.name, amount }); d.amount -= amount; c.amount -= amount;
  }
  return result;
}
function fewest(balance) {
  const names = Object.keys(balance), active = names.map((name, i) => ({ name, i, value: balance[name] })).filter(x => x.value !== 0);
  if (active.length > 12) return greedy(balance); // exact search is exponential: never run it past the 8-person cap
  const n = active.length, full = (1 << n) - 1, sums = Array(1 << n).fill(0);
  for (let mask = 1; mask <= full; mask++) { const bit = mask & -mask, i = Math.log2(bit); sums[mask] = sums[mask ^ bit] + active[i].value; }
  const groups = Array(1 << n).fill(null); groups[0] = [];
  for (let mask = 1; mask <= full; mask++) {
    let best = null;
    for (let sub = mask; sub; sub = (sub - 1) & mask) if (sums[sub] === 0 && groups[mask ^ sub]) { const candidate = [...groups[mask ^ sub], sub]; if (!best || candidate.length > best.length) best = candidate; }
    groups[mask] = best;
  }
  const zeroGroups = groups[full] || [];
  const result = [];
  zeroGroups.forEach(mask => { const local = {}; for (let i = 0; i < n; i++) if (mask & (1 << i)) local[active[i].name] = active[i].value; result.push(...greedy(local)); });
  return result;
}
// A shared link is untrusted input: keep only well-formed state within the app's own limits.
function sanitize(saved) {
  if (!saved || typeof saved !== 'object') return null;
  const people = [...new Set((Array.isArray(saved.people) ? saved.people : []).filter(p => typeof p === 'string' && p.trim() && p.length <= 40))].slice(0, 8);
  const known = new Set(people);
  const expenses = (Array.isArray(saved.expenses) ? saved.expenses : []).slice(0, 200)
    .filter(e => e && known.has(e.payer) && Number.isInteger(e.amount) && e.amount > 0 && e.amount <= 1e10 && Array.isArray(e.sharers) && e.sharers.length > 0 && e.sharers.every(x => known.has(x)))
    .map(e => ({ id: String(e.id ?? uid()).slice(0, 24), description: String(e.description ?? '').slice(0, 120), payer: e.payer, amount: e.amount, sharers: [...new Set(e.sharers)] }));
  const step = ['people', 'expenses', 'plans', 'settle'].includes(saved.step) ? saved.step : 'people';
  const selectedPlan = ['one', 'biggest', 'fewest'].includes(saved.selectedPlan) ? saved.selectedPlan : 'fewest';
  return { people, expenses, step, selectedPlan };
}
function money(cents) { return `$${(Math.abs(cents) / 100).toFixed(2)}`; }
function encode(data) { try { return btoa(unescape(encodeURIComponent(JSON.stringify(data)))); } catch { return ''; } }
function decode(value) { try { return JSON.parse(decodeURIComponent(escape(atob(value)))); } catch { return null; } }

export default function App() {
  const [step, setStep] = useState('people');
  const [people, setPeople] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [selectedPlan, setSelectedPlan] = useState('fewest');
  const [paid, setPaid] = useState([]);
  const [draftName, setDraftName] = useState('');
  const [error, setError] = useState('');
  const [expenseDraft, setExpenseDraft] = useState({ description: '', payer: '', amount: '', sharers: [] });
  const [editing, setEditing] = useState(null);
  const [editingPerson, setEditingPerson] = useState(null);
  const [editingPersonValue, setEditingPersonValue] = useState('');

  useEffect(() => { const saved = sanitize(decode(location.hash.slice(1))); if (saved) { setPeople(saved.people || []); setExpenses(saved.expenses || []); setStep(saved.step || 'people'); setSelectedPlan(saved.selectedPlan || 'fewest'); } }, []);
  useEffect(() => { const payload = encode({ people, expenses, step, selectedPlan }); if (payload && window.location.hash.slice(1) !== payload) window.location.hash = payload; }, [people, expenses, step, selectedPlan]);
  const balance = useMemo(() => balances(people, expenses), [people, expenses]);
  const plans = useMemo(() => ({ one: oneByOne(expenses), biggest: greedy(balance), fewest: fewest(balance) }), [balance, expenses]);
  const currentTransfers = plans[selectedPlan];

  const loadExample = () => { const p = [...EXAMPLE_PEOPLE]; setPeople(p); setExpenses(exampleExpenses(p)); setPaid([]); setError(''); setStep('plans'); };
  const addPerson = e => { e.preventDefault(); const name = draftName.trim(); if (!name) return; if (people.length >= 8) return setError('A group can have at most 8 people.'); if (people.some(p => p.toLowerCase() === name.toLowerCase())) return setError('Names must be unique.'); setPeople([...people, name]); setDraftName(''); setError(''); };
  const removePerson = name => { if (people.length <= 2) return setError('Keep at least 2 people.'); setPeople(people.filter(p => p !== name)); setExpenses(expenses.filter(e => e.payer !== name).map(e => ({ ...e, sharers: e.sharers.filter(p => p !== name) })).filter(e => e.sharers.length)); };
  const beginRename = name => { setEditingPerson(name); setEditingPersonValue(name); setError(''); };
  const cancelRename = () => { setEditingPerson(null); setEditingPersonValue(''); };
  const saveRename = name => { const next = editingPersonValue.trim(); if (!next) return setError('Names must be non-empty.'); if (people.some(p => p !== name && p.toLowerCase() === next.toLowerCase())) return setError('Names must be unique.'); if (next !== name) { setPeople(people.map(p => p === name ? next : p)); setExpenses(expenses.map(e => ({ ...e, payer: e.payer === name ? next : e.payer, sharers: e.sharers.map(p => p === name ? next : p) }))); } cancelRename(); setError(''); };
  const startExpense = () => { setEditing(null); setExpenseDraft({ description: '', payer: people[0], amount: '', sharers: [...people] }); };
  const saveExpense = e => { e.preventDefault(); const amount = Math.round(Number(expenseDraft.amount) * 100); if (!expenseDraft.description.trim() || !expenseDraft.payer || !Number.isFinite(amount) || amount <= 0) return setError('Add a description, payer, and an amount greater than $0.'); if (!expenseDraft.sharers.length) return setError('Choose at least one person sharing this expense.'); const item = { id: editing || uid(), description: expenseDraft.description.trim(), payer: expenseDraft.payer, amount, sharers: expenseDraft.sharers }; setExpenses(editing ? expenses.map(x => x.id === editing ? item : x) : [...expenses, item]); setExpenseDraft({ description: '', payer: people[0], amount: '', sharers: [...people] }); setEditing(null); setError(''); };
  const editExpense = x => { setEditing(x.id); setExpenseDraft({ description: x.description, payer: x.payer, amount: (x.amount / 100).toFixed(2), sharers: x.sharers }); };
  const chooseStep = next => { if (next !== 'people' && people.length < 2) return setError('Add at least 2 people first.'); if (next === 'plans' && !expenses.length) return setError('Add at least one expense first.'); setError(''); setStep(next); };

  return <div className="app-shell"><header className="topbar"><div><span className="eyebrow">Aunt Penny's sidekick</span><h1>Penny's <em>Untangler</em></h1></div><div className="header-actions"><a className="penny-link" href="https://aunt-penny.vercel.app">Aunt Penny</a><button className="example-button" onClick={loadExample}>Load example: ski cabin <span>↗</span></button></div></header>
    <main><nav className="stepper" aria-label="Progress">{[['people', '01', 'People'], ['expenses', '02', 'Expenses'], ['plans', '03', 'Plans'], ['settle', '04', 'Settle']].map(([key, num, label]) => <button key={key} className={step === key ? 'active' : ''} onClick={() => chooseStep(key)}><span>{num}</span>{label}</button>)}</nav>
      {error && <div className="notice" role="alert">{error}<button onClick={() => setError('')}>Dismiss</button></div>}
      {step === 'people' && <section><div className="section-intro"><div><span className="eyebrow">Start with your group</span><h2>Who's in the tab?</h2><p>Add everyone who needs to square up. You can change this later.</p></div><strong className="count">{people.length}<small>/ 8</small></strong></div><form className="add-row" onSubmit={addPerson}><input value={draftName} onChange={e => setDraftName(e.target.value)} placeholder="e.g. Maya" aria-label="Person name" /><button className="primary">Add person</button></form>{!people.length ? <Empty text="No people yet. Add at least two to get started." /> : <div className="people-list">{people.map((person, i) => <div className="person-row" key={person}><span className="avatar">{person[0]}</span>{editingPerson === person ? <input className="person-name-input" autoFocus value={editingPersonValue} onChange={e => setEditingPersonValue(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') saveRename(person); if (e.key === 'Escape') cancelRename(); }} aria-label={`Rename ${person}`} /> : <button className="person-name person-name-button" onClick={() => beginRename(person)}>{person}</button>}<span className="row-actions">{editingPerson === person ? <><button onClick={() => saveRename(person)}>Save</button><button onClick={cancelRename}>Cancel</button></> : <button onClick={() => beginRename(person)}>Rename</button>}<button onClick={() => removePerson(person)} disabled={people.length <= 2}>Remove</button></span></div>)}</div>}<Footer next={() => chooseStep('expenses')} label="Continue to expenses" disabled={people.length < 2} /></section>}
      {step === 'expenses' && <section><div className="section-intro"><div><span className="eyebrow">What did everyone spend?</span><h2>Shared expenses</h2><p>Every split is rounded in cents, so nothing gets lost.</p></div><strong className="count">{expenses.length}<small> expenses</small></strong></div><form className="expense-form" onSubmit={saveExpense}><div className="form-grid"><label>Description<input value={expenseDraft.description} onChange={e => setExpenseDraft({ ...expenseDraft, description: e.target.value })} placeholder="Cabin deposit" /></label><label>Amount (USD)<div className="money-input"><span>$</span><input type="number" min="0.01" step="0.01" value={expenseDraft.amount} onChange={e => setExpenseDraft({ ...expenseDraft, amount: e.target.value })} placeholder="0.00" /></div></label><label>Paid by<select value={expenseDraft.payer} onChange={e => setExpenseDraft({ ...expenseDraft, payer: e.target.value })}>{people.map(p => <option key={p}>{p}</option>)}</select></label></div><fieldset><legend>Shared by <small>({expenseDraft.sharers.length} selected)</small></legend><div className="checks">{people.map(p => <label key={p}><input type="checkbox" checked={expenseDraft.sharers.includes(p)} onChange={() => setExpenseDraft({ ...expenseDraft, sharers: expenseDraft.sharers.includes(p) ? expenseDraft.sharers.filter(x => x !== p) : [...expenseDraft.sharers, p] })} />{p}</label>)}</div></fieldset><div className="form-actions"><button type="button" onClick={() => { setEditing(null); setExpenseDraft({ description: '', payer: people[0], amount: '', sharers: [...people] }); }}>Clear</button><button className="primary">{editing ? 'Update expense' : 'Add expense'}</button></div></form>{!expenses.length ? <Empty text="No expenses yet. Add the first shared cost above." /> : <div className="expense-list">{expenses.map(x => <article className="expense-card" key={x.id}><div><h3>{x.description}</h3><p>Paid by {x.payer} · shared by {x.sharers.join(', ')}</p></div><strong>{money(x.amount)}</strong><div className="row-actions"><button onClick={() => editExpense(x)}>Edit</button><button onClick={() => { setExpenses(expenses.filter(e => e.id !== x.id)); setError('Expense removed. Add it back with the form if that was a mistake.'); }}>Delete</button></div></article>)}</div>}<Footer back={() => chooseStep('people')} next={() => chooseStep('plans')} label="See plans" disabled={!expenses.length} /></section>}
      {step === 'plans' && <section><div className="section-intro"><div><span className="eyebrow">Make it even</span><h2>Three ways to untangle</h2><p>Pick a plan, then send the group into the clear.</p></div></div><div className="balance-strip">{people.map(p => <div key={p}><span>{p}</span><strong className={balance[p] >= 0 ? 'positive' : 'negative'}>{balance[p] >= 0 ? '+' : '−'}{money(balance[p])}</strong></div>)}</div><div className="plan-grid">{[['one', 'One by one', 'Every shared item', 'The literal route'], ['biggest', 'Biggest first', 'Largest balances', 'A practical shortcut'], ['fewest', 'Fewest possible', 'Mathematically minimal', 'Penny-approved']].map(([key, title, sub, note]) => <button className={`plan-card ${selectedPlan === key ? 'selected' : ''}`} onClick={() => { setSelectedPlan(key); setPaid([]); }} key={key}><span className="plan-note">{note}</span><h3>{title}</h3><p>{sub}</p><strong className="plan-count">{plans[key].length}<small> transfers</small></strong><span className="select-mark">{selectedPlan === key ? 'Selected ✓' : 'Choose plan →'}</span></button>)}</div><TransferGraph people={people} transfers={currentTransfers} selectedPlan={selectedPlan} balance={balance} /><Footer back={() => chooseStep('expenses')} next={() => chooseStep('settle')} label="Start settling" /></section>}
      {step === 'settle' && <section><div className="section-intro"><div><span className="eyebrow">{selectedPlan === 'fewest' ? 'Penny-approved plan' : 'Your selected plan'}</span><h2>Square the tab</h2><p>Tick each payment as it lands. No one gets left behind.</p></div><strong className="count">{paid.length}<small> / {currentTransfers.length}</small></strong></div>{currentTransfers.length === 0 ? <Empty text="Nothing to settle yet. Add expenses and choose a plan." /> : <div className="settle-list">{currentTransfers.map((t, i) => <label className={`settle-row ${paid.includes(i) ? 'settled' : ''}`} key={`${t.from}-${t.to}-${i}`}><input type="checkbox" checked={paid.includes(i)} onChange={() => setPaid(paid.includes(i) ? paid.filter(x => x !== i) : [...paid, i])} /><span><strong>{t.from}</strong> pays <strong>{t.to}</strong></span><b>{money(t.amount)}</b></label>)}{paid.length === currentTransfers.length && <div className="done-message"><span>✓</span><div><h3>Everyone's square</h3><p>The tab is officially untangled.</p></div></div>}</div>}<Footer back={() => chooseStep('plans')} next={() => { setPaid([]); chooseStep('people'); }} label="Start a new tab" /></section>}
    </main><footer className="site-footer">Built for group chats, by someone who has been asked “who owes what?” one too many times.</footer></div>;
}
function Empty({ text }) { return <div className="empty"><span>—</span><p>{text}</p></div>; }
function Footer({ back, next, label, disabled }) { return <div className="footer-actions"><button onClick={back}>← Back</button><button className="primary" onClick={next} disabled={disabled}>{label} <span>→</span></button></div>; }
function zeroSumGroups(balance) { const active = Object.entries(balance).filter(([, value]) => value !== 0); const groups = []; const remaining = new Set(active.map(([name]) => name)); while (remaining.size) { const group = []; let sum = 0; active.forEach(([name, value]) => { if (remaining.has(name) && sum + value === 0) { group.push(name); sum += value; } }); if (!group.length) break; group.forEach(name => remaining.delete(name)); groups.push(group); } return groups; }
function TransferGraph({ people, transfers, selectedPlan, balance }) { const cx = 320, cy = 190, r = 132, groups = selectedPlan === 'fewest' ? zeroSumGroups(balance) : []; const groupFor = name => groups.findIndex(group => group.includes(name)); return <div className="graph-wrap"><div className="graph-heading"><div><span className="eyebrow">The map</span><h3>Who pays whom</h3></div><span>{transfers.length} connections</span></div><svg viewBox="0 0 640 380" className="graph" role="img" aria-label="Transfer graph"><defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#2f6df6" /></marker></defs>{transfers.map((t, i) => { const a = people.indexOf(t.from) * Math.PI * 2 / people.length - Math.PI / 2, b = people.indexOf(t.to) * Math.PI * 2 / people.length - Math.PI / 2; const x1 = cx + Math.cos(a) * r, y1 = cy + Math.sin(a) * r, x2 = cx + Math.cos(b) * r, y2 = cy + Math.sin(b) * r; const lx = (x1 + x2) / 2, ly = (y1 + y2) / 2; return <g key={i}><line className="transfer-line" x1={x1} y1={y1} x2={x2} y2={y2} markerEnd="url(#arrow)" /><text className="transfer-amount" x={lx} y={ly - 7} textAnchor="middle">{money(t.amount)}</text></g>; })}{people.map((p, i) => { const a = i * Math.PI * 2 / people.length - Math.PI / 2; const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; const group = groupFor(p); return <g key={p}><circle cx={x} cy={y} r="27" className={`graph-node ${group >= 0 ? `group-${group % 4}` : ''}`} /><text className="graph-name" x={x} y={y + 4} textAnchor="middle">{p}</text></g>; })}</svg></div>; }
