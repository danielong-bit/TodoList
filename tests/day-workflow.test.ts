import assert from 'node:assert/strict';
import test from 'node:test';
import { parseNaturalTaskInput } from '../src/nlpParser';
import { buildDayQueue } from '../src/dayQueue';
import { CLIENT_STORAGE_KEYS, loadAppState, saveAppState } from '../src/storage';
import { createInitialAppState, type Task } from '../src/types';

const day = '2026-12-13';
const cats = createInitialAppState().categories;
const parse = (input: string, active = day) => parseNaturalTaskInput(input, day, active, cats);

test('captures bilingual wording, am/pm and independently scheduled date and deadline', () => {
 const a = parse('Call workshop tomorrow 3:30pm due:12/20 #car !');
 assert.equal(a.cleanTitle,'Call workshop');
 assert.equal(a.plannedDate,'2026-12-14');
 assert.equal(a.dueDate,'2026-12-20');
 assert.equal(a.startTime,'15:30');
 assert.equal(a.endTime,'16:30');
 assert.deepEqual(a.tags,['car']);
 assert.equal(a.isPriority,true);
 const b = parse('明天交文件 下午3点半 截止12/20');
 assert.equal(b.cleanTitle,'交文件');
 assert.equal(b.plannedDate,'2026-12-14');
 assert.equal(b.startTime,'15:30');
 assert.equal(b.dueDate,'2026-12-20');
});

test('keeps title text intact when tokens are not valid dates or standalone markers', () => {
 const a = parse('Plan Tomorrowland 2026-02-30 due:2026-04-31');
 assert.equal(a.hasSmartTokens,false);
 assert.equal(a.cleanTitle,'Plan Tomorrowland 2026-02-30 due:2026-04-31');
 assert.equal(a.plannedDate,undefined);
 assert.equal(a.dueDate,undefined);
 assert.equal(parse('Book studio 12/25').plannedDate,'2026-12-25');
 assert.equal(parse('Review 2月28日').plannedDate,'2026-02-28');
 const same = parse('Call today');
 assert.equal(same.hasSmartTokens,true);
 assert.equal(same.cleanTitle,'Call');
 assert.equal(same.plannedDate,day);
});

test('explicit morning/evening times and mixed meridiem ranges keep their minutes', () => {
 for (const [input,start,end] of [['Gym 10am-11am','10:00','11:00'],['Lunch 11:45 am to 1:15 pm','11:45','13:15'],['Reminder 12am','00:00','01:00'],['Lunch 12pm','12:00','13:00']]) {
  const r = parse(input);
  assert.equal(r.startTime,start,input);
  assert.equal(r.endTime,end,input);
 }
});

const task=(id:string, plannedDate:string, fields:Partial<Task>={}):Task=>({id,title:id,plannedDate,categoryId:'cat-life',status:'todo',order:0,isPriority:false,createdAt:day,...fields});
test('today triage shows late and due tasks even on other dates, with no duplicates', ()=>{
 const r=buildDayQueue([
  task('future','2026-12-20'),
  task('scheduled',day),
  task('late','2026-12-15',{dueDate:'2026-12-10'}),
  task('due', '2026-12-14',{dueDate:day,status:'pending'}),
  task('carry', '2026-12-12'),
  task('old routine','2026-12-12',{isDailyMustDo:true}),
  task('done',day,{status:'completed',dueDate:'2026-12-10'}),
  task('archived',day,{isArchived:true})
 ],day);
 assert.deepEqual(r.entries.map(x=>[x.task.id,x.reason]),[['late','overdue'],['due','due-today'],['scheduled','scheduled'],['carry','carryover']]);
 assert.deepEqual(r.counts,{overdue:1,'due-today':1,scheduled:1,carryover:1});
});

test('unreadable saved tasks stay byte-for-byte intact and are never auto-overwritten', t=>{
 const prior=(globalThis as any).window;
 t.after(()=>{if(prior===undefined)delete (globalThis as any).window;else(globalThis as any).window=prior;});
 const data=new Map<string,string>();
 (globalThis as any).window={localStorage:{getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v),removeItem:(k:string)=>data.delete(k)}};
 const key=CLIENT_STORAGE_KEYS['windows-desktop'];
 for (const raw of ['{"tasks":[','{"version":2,"tasks":{}}']) {
  data.set(key,raw);
  const read=loadAppState('windows-desktop');
  assert.equal(read.storageAvailable,false);
  assert.equal(saveAppState(createInitialAppState(),'windows-desktop').ok,false);
  assert.equal(data.get(key),raw);
 }
 data.delete(key);
 const good=createInitialAppState();
 good.tasks=[task('remember',day)];
 assert.equal(saveAppState(good,'windows-desktop').ok,true);
 assert.ok(loadAppState('windows-desktop').state.tasks.some(t=>t.id==='remember'));
});
