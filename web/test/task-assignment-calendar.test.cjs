const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const file = path.join(__dirname, '../src/lib/task-assignment-calendar.ts');
const compiled = new Module(file, module);
compiled._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, file);
const { assignmentDayKey: key, groupTaskAssignments: group, assignmentYearDays: year, assignmentLevel: level } = compiled.exports;
const task = (id, day, extra = {}) => ({ id, title: `Task ${id}`, createdAt: new Date(2026, 10, day, 12).toISOString(), ...extra });

test('groups by assignment date, independently of deadline and completion', () => {
  const a = task('a', 2, { dueAt: new Date(2026, 10, 5).toISOString(), completedAt: new Date(2026, 10, 7).toISOString() });
  const grouped = group([a, task('b', 2), task('c', 3)]);
  assert.equal(grouped.get('2026-11-02').length, 2);
  assert.equal(grouped.get('2026-11-03').length, 1);
  assert.equal(grouped.has('2026-11-05'), false);
  assert.equal(grouped.has('2026-11-07'), false);
  assert.equal(grouped.get('2026-11-02')[0], a);
});
test('all tasks on a day remain available, in assignment order', () => {
  const early = task('early', 2, { createdAt: new Date(2026, 10, 2, 9).toISOString() });
  const late = task('late', 2, { createdAt: new Date(2026, 10, 2, 18).toISOString() });
  assert.deepEqual(group([late, early]).get('2026-11-02').map(t => t.id), ['early', 'late']);
});
test('invalid timestamps and repeated task ids do not inflate the calendar', () => {
  const a = task('a', 2);
  const grouped = group([a, a, { ...a, id: 'bad', createdAt: 'invalid' }]);
  assert.equal(grouped.size, 1);
  assert.equal(grouped.get('2026-11-02').length, 1);
});
test('Monday-first full years include every date, leap days and trailing padding', () => {
  for (const value of [2012, 2024, 2025, 2026]) {
    const grid = year(value), dates = grid.filter(Boolean);
    assert.equal(grid.length % 7, 0);
    assert.equal(dates.length, value % 4 === 0 ? 366 : 365);
    assert.equal(new Set(dates.map(key)).size, dates.length);
    dates.forEach(date => assert.equal(date.getFullYear(), value));
    grid.forEach((date, index) => { if (date) assert.equal(index % 7, (date.getDay() + 6) % 7); });
    assert.equal(key(dates[0]), `${value}-01-01`);
    assert.equal(key(dates.at(-1)), `${value}-12-31`);
  }
  assert.equal(year(2012).length / 7, 54);
});
test('midnight assignment uses the same local day as the displayed dates', () => {
  const original = process.env.TZ;
  try {
    const a = { id: 'midnight', createdAt: '2026-01-01T00:30:00Z' };
    process.env.TZ = 'America/Los_Angeles';
    assert.equal(group([a]).has('2025-12-31'), true);
    process.env.TZ = 'Europe/Riga';
    assert.equal(group([a]).has('2026-01-01'), true);
  } finally { if (original === undefined) delete process.env.TZ; else process.env.TZ = original; }
});
test('colour intensity increases with assignments, never completion status', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 6, 7, 100].map(level), [0, 1, 2, 2, 3, 3, 4, 4]);
});

const {assignmentMonthDays:month,groupCalendarEntries:events}=compiled.exports;
test('month view has six Monday-first rows and contains every day exactly once',()=>{
 for(let y=2024;y<=2027;y++)for(let m=0;m<12;m++){
  const grid=month(y,m),dates=grid.filter(Boolean);
  assert.equal(grid.length,42);assert.equal(dates.length,new Date(y,m+1,0).getDate());
  assert.equal(new Set(dates.map(key)).size,dates.length);
  grid.forEach((date,i)=>{if(date){assert.equal(date.getFullYear(),y);assert.equal(date.getMonth(),m);assert.equal((date.getDay()+6)%7,i%7);}});
 }
 assert.equal(month(2024,1).filter(Boolean).length,29);
});
test('schedule days use local dates, ignore invalid events, deduplicate and sort',()=>{
 const entry=(id,hour)=>({id,title:id,at:new Date(2026,10,3,hour).toISOString(),type:'Task',wedding:'Preview'});
 const a=entry('a',9),b=entry('b',15),grouped=events([b,a,a,{...a,id:'invalid',at:'bad-date'}]);
 assert.equal(grouped.size,1);assert.deepEqual(grouped.get('2026-11-03').map(e=>e.id),['a','b']);
});
