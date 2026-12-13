import {test,afterEach,after} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {loadEditor,cleanupEditor} from '../bed-editor/helpers.mjs';
import { patternArea, patternPlan } from '../planting/pattern-fixtures.mjs';
import { areaV2, planV5 } from '../planting/fixtures.mjs';
import { mulchArea, mulchPlan } from '../mulch/fixtures.mjs';
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost/'});
for(const key of ['window','document','HTMLElement','Element','HTMLInputElement','HTMLTextAreaElement','HTMLSelectElement','Event','MouseEvent','KeyboardEvent'])globalThis[key]=dom.window[key];
window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
globalThis.ResizeObserver=class{observe(){}disconnect(){}};
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const{act,createElement:h}=await import('react'),{createRoot}=await import('react-dom/client');
const{GardenTimelinePage,GardensWorkspace,I18nProvider,WorkspaceNavigation,dayInMonth,shiftDay,latestRecorded}=await loadEditor();
let root;
afterEach(async()=>{if(root)await act(async()=>root.unmount());root=null;window.localStorage.clear();window.sessionStorage.clear();});after(()=>{dom.window.close();cleanupEditor();});
const day=()=>{const d=new Date();return`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const garden={id:'garden-a',ownerId:'owner-a',name:'Garden',dimensions:{widthCm:500,lengthCm:500},beds:[{id:'bed-a',name:'Herbs',xCm:0,yCm:0,widthCm:100,lengthCm:100}],version:1,updatedAt:'2026-11-24'};
const documentOf=({name,dimensions,beds,composters})=>structuredClone({name,dimensions,beds,...(composters ? {composters} : {})});
const draft=(id='draft-a',title='Spring',doc=garden)=>({id,title,gardenId:garden.id,createdBy:'owner-a',version:1,createdAt:'2026-11-10T12:00:00Z',updatedAt:'2026-11-24',document:documentOf(doc)});
const formatDate=(date,locale='en')=>new Date(date).toLocaleDateString(locale,{day:'numeric',month:'short',year:'numeric'});
const record=(id,date,doc=garden)=>({id,gardenId:garden.id,date,title:`Record ${id}`,notes:'',order:1,status:'completed',kind:'layout',eventVersion:1,sourceVersion:1,recordedAt:date,document:documentOf(doc)});
const f=()=>globalThis.__editorFixture;
const visible=selector=>[...document.querySelectorAll(selector)].filter(item=>!item.closest('[hidden]'));
const button=label=>{
 const dialog=document.querySelector('dialog[open]');
 return visible(dialog?'dialog[open] button':'button').find(item=>item.textContent.trim()===label||item.getAttribute('aria-label')===label);
};
async function click(label){const target=button(label);assert.ok(target,'Missing '+label);assert.equal(target.disabled,false,label+' disabled');await act(async()=>target.click());}
const stateSelector = () => visible('header select[aria-label="Garden state"],header select[aria-label="Stato dell’orto"]')[0];
const viewSelector = () => visible('header [aria-label="Garden or seedbed"],header [aria-label="Orto o semenzaio"]')[0];
const selectedGardenView = () => viewSelector()?.querySelector('button[aria-pressed="true"]')?.textContent;
async function switchPage(value) {
 const control = stateSelector();
 assert.ok(control, 'The garden state selector must be available');
 assert.equal(control.disabled, false);
 await change(control, value);
}
async function switchView(value) {
 const control = viewSelector()?.querySelectorAll('button')[value === 'layout' ? 0 : 1];
 assert.ok(control, 'The garden view selector must be available');
 assert.equal(control.disabled, false);
 await act(async () => control.click());
}
async function editDraft(id='draft-a'){
 if(selectedPage()!=='drafts')await switchPage('drafts');
 const choice=visible('#garden-draft-choice')[0];
 if(choice){
   await change(choice,id);
   await click(button('Go to draft') ? 'Go to draft' : 'Vai alla bozza');
 }
}
async function calendar(){if(!visible('aside[aria-label="Calendar"]').length)await click('Calendar');}
async function chooser(){if(!document.getElementById('garden-draft-choice'))await click(button('Choose draft')?'Choose draft':'Scegli bozza');}
async function closeCalendar(){if(visible('aside[aria-label="Calendar"]').length)await click('Calendar');}
const historyPanel = () => visible('aside[aria-label="History"]')[0];
async function closeHistory(){if(historyPanel())await click('History');}
async function closeDialog(){if(document.querySelector('dialog'))await click(button('Close')?'Close':'Chiudi');}
async function inspectAction(label){await closeDialog();await click('More');await click(label);}
async function draftAction(label){await closeDialog();await click('Draft actions');await click(label);}
async function change(element,value){assert.ok(element);await act(async()=>{Object.getOwnPropertyDescriptor(element.tagName==='SELECT'?window.HTMLSelectElement.prototype:element.tagName==='TEXTAREA'?window.HTMLTextAreaElement.prototype:window.HTMLInputElement.prototype,'value').set.call(element,value);element.dispatchEvent(new Event(element.tagName==='SELECT'?'change':'input',{bubbles:true}));});}
const currentForm=()=>document.querySelector('dialog[open] form, [data-notes-page] form')??visible('form[data-timeline-form], #garden-settings-panel form')[0];
const field=label=>[...(currentForm()?.querySelectorAll('label')??[])].find(item=>item.textContent.startsWith(label))?.querySelector('input,textarea,select');
const planRows = () => [...currentForm().querySelectorAll('[data-draft-activity-list] > details[data-draft-activity-group] > ul > li > fieldset')];
const activityRow = prefix => planRows().find(row => row.querySelector('legend').textContent.startsWith(prefix));
const transplantAndSowing = () => [activityRow('Transplant'), activityRow('Seedbed sowing')];
const startInSeedbed = (root = document) => [...root.querySelectorAll('fieldset')].find(fieldset =>
  fieldset.querySelector(':scope > legend')?.textContent === 'Start in seedbed')?.querySelector('input[type="checkbox"]');
const draftCalendar = () => currentForm().querySelector('section[aria-label="Draft calendar"]');
const planCalendar = row => row.querySelector('section[aria-label="Month calendar"]');
const planDay = (row, date) => {
  const label = new Intl.DateTimeFormat('en', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(date));
  return [...planCalendar(row).querySelectorAll('button[data-month-day]')].find(item => item.getAttribute('aria-label').startsWith(label));
};
const rowButton = (row, label) => [...row.querySelectorAll('button')].find(item => item.textContent.startsWith(label));
async function stageSowingCropRemoval(row = planRows().find(item => rowButton(item, 'Remove crops from draft'))) {
  const action = rowButton(row, 'Remove crops from draft');
  const details = action.closest('details');
  if (!details.open) await act(async () => details.querySelector('summary').click());
  await act(async () => action.click());
}
async function choosePlanDate(row, date) {
  const calendar = planCalendar(row);
  assert.ok(calendar, 'Missing activity calendar');
  const shown = new Date(`1 ${calendar.querySelector('h2').textContent}`);
  const [year, month] = date.split('-').map(Number);
  const months = (year - shown.getFullYear()) * 12 + month - 1 - shown.getMonth();
  const step = calendar.querySelector(`[aria-label="${months < 0 ? 'Previous' : 'Next'} work month"]`);
  for (let index = 0; index < Math.abs(months); index++) await act(async () => step.click());
  const target = planDay(row, date);
  assert.ok(target, `Missing calendar date ${date}`);
  await act(async () => target.click());
}
async function submit(){assert.ok(currentForm(),'Missing form');await act(async()=>currentForm().dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));}
const canvas=()=>visible('button').find(item=>item.textContent==='Select fixture bed')?.fixtureProps;
const selectedPage=()=>visible('[data-garden-page]')[0].dataset.gardenPage;
async function open(options={}){
 globalThis.__editorFixture={saves:[],save:async()=>{},drafts:[draft()],tasks:[],historyEvents:[record('existing','2026-01-01')],catalogue:{families:[],plants:[],rules:[],isAdmin:false},...options};
 root=createRoot(document.getElementById('root'));await act(async()=>root.render(h(I18nProvider,{locale:options.locale??'en'},h(WorkspaceNavigation,{destination:'gardens',onNavigate:options.onNavigate??(()=>{}),user:{id:'owner-a'}},h(GardenTimelinePage,{user:{id:'owner-a'},garden:structuredClone(options.garden ?? garden),onSaved:value=>{f().metadata=value;},onChooseGardens:()=>{f().choseGardens=true;},pickerOpen:false,onReload:async()=>{},onDiscardChanges:()=>{},onCurrentState:options.onCurrentState})))));
}
async function move(x){await act(async()=>canvas().onMoveBed('bed-a',{xCm:x,yCm:0}));}
async function create(title='New design'){if(!button('New draft'))await chooser();await click('New draft');await change(field('Draft name'),title);await submit();}
async function plan(){
 await click('Plan draft');
 if (!planRows().length) await click('Add activity');
 for (const row of planRows()) await choosePlanDate(row, day());
 await submit();
}
async function manualPlan(){
 f().activityProposals = [];
 await click('Plan draft');
 await click('Add activity');
}
const agenda=()=>visible('aside[aria-label="Calendar"] ol > li button');

function emulatePhone() {
  const previous = window.matchMedia;
  window.matchMedia = query => ({
    matches: query.startsWith('(max-width: 639px)'),
    addEventListener() {},
    removeEventListener() {},
  });
  return () => { window.matchMedia = previous; };
}

test('phone recap leads to dated work, its instructions, and the existing completion flow', async () => {
  const restore = emulatePhone();
  const task = {
    id: 'phone-task', gardenId: garden.id, bedId: 'bed-a', bedName: 'Herbs',
    activityType: 'care', plannedDate: day(), title: 'Water the herbs',
    notes: 'Bring the watering can', workItems: [{ id: 'water', text: 'Water near the roots', done: false }],
    status: 'planned', version: 1, order: 1, hasSnapshot: true, plannedSnapshot: documentOf(garden),
  };
  try {
    await open({ tasks: [task, { ...task, id: 'overdue', plannedDate: shiftDay(day(), -1), title: 'Clear weeds' }] });
    assert.equal(visible('h1')[0].textContent, garden.name);
    assert.ok(button('Add note'));
    assert.equal(stateSelector(), undefined);
    await click('Activities');
    assert.ok(visible('button').some(item => item.textContent.startsWith('Clear weeds')));
    const activity = visible('button').find(item => item.textContent.startsWith(task.title));
    activity.focus();
    await act(async () => activity.click());
    assert.match(visible('details[open]')[0].textContent, /Water near the roots/);
    assert.ok(button('More').closest('[data-phone-top-row]'));
    await click('Record done');
    await act(async () => currentForm().querySelector('input[type="checkbox"]').click());
    await submit();
    assert.equal(f().completionWrites.length, 1);
    assert.equal(button('Record done'), undefined);
    await click('Back to activities');
    assert.ok(!visible('button').some(item => item.textContent.startsWith(task.title)));
    await click('Completed');
    assert.ok(visible('button').some(item => item.textContent.startsWith(task.title)));
  } finally { restore(); }
});

test('phone notes remain usable after the activity feed fails to load', async () => {
  const restore = emulatePhone();
  try {
    await open({ timelineLoad: async () => { throw Error('Could not load work'); } });
    await click('Add note');
    assert.equal(field('Location').selectedOptions[0].textContent, 'Whole garden');
    await change(field('Note'), 'New leaves after rain');
    await submit();
    assert.match(visible('[role="status"]').map(item => item.textContent).join(' '), /Note saved/);
    assert.deepEqual(f().noteWrites[0].note.target, { kind: 'garden' });
    await click('Notes');
    const article = visible('[data-notes-page] article')[0];
    const edit = [...article.querySelectorAll('button')].find(item => item.textContent === 'Edit note');
    edit.focus();
    await act(async () => edit.click());
    await click('Back to notes');
    assert.equal(document.activeElement, edit);
  } finally { restore(); }
});

test('phone garden and bed notes open the matching scope from paired actions', async () => {
  const restore = emulatePhone();
  const bed = garden.beds[0];
  const saved = (id, target, body) => ({
    id, target, body, date: day(), createdAt: day(), revision: 1, category: null, imagePath: null,
  });
  const cards = () => visible('[data-notes-page] article').map(item => item.textContent);
  try {
    await open({ notes: [
      saved('garden-note', { kind: 'garden' }, 'Garden observation'),
      saved('bed-note', { kind: 'bed', id: bed.id, label: bed.name }, 'Bed observation'),
      saved('area-note', { kind: 'area', id: 'area', bedId: bed.id, label: 'Herbs › Basil' }, 'Area observation'),
    ] });
    const gardenView = button('View notes');
    assert.equal(gardenView.parentElement, button('Add note').parentElement);
    await click('View notes');
    assert.deepEqual(f().noteQueries.at(-1).target, { kind: 'garden' });
    assert.equal(cards().length, 1);
    assert.match(cards()[0], /Garden observation/);
    await click('Back to recap');
    assert.equal(document.activeElement, gardenView);
    await click('Herbs');
    const bedView = button('View notes');
    assert.equal(bedView.parentElement, button('Add note').parentElement);
    await click('View notes');
    assert.deepEqual(f().noteQueries.at(-1).target, { kind: 'bed', id: bed.id, label: bed.name });
    assert.equal(cards().length, 1);
    assert.match(cards()[0], /Bed observation/);
    await click('Back to bed');
    assert.equal(document.activeElement, bedView);
    await click('Add note');
    assert.equal(field('Location').value, JSON.stringify(['bed', null, bed.id]));
  } finally { restore(); }
});

test('phone seedbed can add and view notes even with an empty seedbed and no recorded layout', async () => {
  const restore = emulatePhone();
  const target = { kind: 'seedbed' };
  const note = { id: 'seedbed-note', target, body: 'Seedbed observation', date: day(), createdAt: day(),
    revision: 1, category: null, imagePath: null };
  try {
    await open({ historyEvents: [], seedbedEvents: [], notes: [note,
      { ...note, id: 'garden-note', target: { kind: 'garden' }, body: 'Garden observation' },
      { ...note, id: 'crop-note', target: { kind: 'seedbed_crop', id: 'basil', label: 'Basil' }, body: 'Crop observation' },
    ] });
    await click('Seedbed');
    const seedbed = visible('[data-recorded-seedbed]')[0];
    const viewNotes = button('View notes');
    assert.ok(seedbed.contains(viewNotes));
    assert.equal(viewNotes.parentElement, button('Add note').parentElement);
    await click('View notes');
    assert.deepEqual(f().noteQueries.at(-1).target, target);
    const feed = visible('[data-notes-page]')[0].textContent;
    assert.match(feed, /Seedbed observation/);
    assert.match(feed, /Crop observation/);
    assert.doesNotMatch(feed, /Garden observation/);
    await click('Back to seedbed');
    assert.equal(document.activeElement, viewNotes);
    await click('Add note');
    assert.equal(field('Location').value, 'seedbed');
    await change(field('Note'), 'Seed trays misted');
    await submit();
    assert.deepEqual(f().noteWrites.at(-1).note.target, target);
    assert.match(visible('[data-notes-page]')[0].textContent, /Seed trays misted/);
    await click('Back to seedbed');
    assert.equal(visible('[data-recorded-seedbed]')[0], seedbed);
  } finally { restore(); }
});

test('phone recap sorts beds and keeps the desktop menu items separate from the header theme toggle', async () => {
  const restore = emulatePhone();
  const layout = { ...garden, beds: [
    { ...garden.beds[0], name: 'Bed 10' },
    { ...garden.beds[0], id: 'bed-b', name: 'Bed 2', xCm: 150 },
  ] };
  try {
    await open({ garden: layout, historyEvents: [record('existing', '2026-01-01', layout)] });
    const buttons = visible('[data-phone-workspace] li button').map(item => item.textContent.trim());
    assert.ok(buttons.indexOf('Bed 2') < buttons.indexOf('Bed 10'));
    assert.ok(button('Switch to dark mode').closest('header'));
    const recapHeader = visible('[data-phone-workspace] [data-phone-top-row]')[0];
    assert.ok(recapHeader.contains(button('Back to gardens')));
    assert.ok(recapHeader.contains(button('More')));
    assert.equal(recapHeader.parentElement.children.length, 1);
    assert.ok(button('Garden actions'));
    assert.equal(recapHeader.querySelector('h1').textContent, layout.name);
    await click('More');
    assert.deepEqual(visible('dialog nav button').map(item => item.textContent.trim()), ['Gardens', 'Catalogue', 'Calendar', 'Help', 'Account']);
    await click('Close');
    await click('Activities'); await click('Back to recap');
    await click('Garden actions'); await click('Drafts');
    assert.equal(button('Draft actions'), undefined);
    await click('Go to draft');
    assert.equal(visible('[data-page-header] h1')[0].nextElementSibling, stateSelector().parentElement);
    assert.equal(button('Plan draft').nextElementSibling, button('Draft actions'));
    assert.equal(button('Draft actions').nextElementSibling, button('Choose draft'));
    await click('Choose draft');
    assert.equal(visible('#garden-draft-heading')[0].textContent, 'Choose draft');
    assert.equal(button('Rename draft'), undefined);
    await click('Go to draft');
    await click('Draft actions');
    assert.equal(document.querySelector('dialog[open] h2').textContent, 'Draft actions');
    assert.equal(visible('#garden-draft-choice').length, 0);
    assert.ok(button('Rename draft'));
    await closeDialog();
    assert.equal(button('Draft activities'), undefined);
    await click('Back to recap');
    await click('Back to gardens');
    assert.equal(f().choseGardens, true);
  } finally { restore(); }
});

test('phone account and help share the main header and can navigate through More', async () => {
  const restore = emulatePhone();
  try {
    const destinations = [];
    await open({ onNavigate: destination => destinations.push(destination) });
    await click('More');
    await click('Account');
    const activeDialog = () => [...document.querySelectorAll('dialog[open]')].at(-1);
    const press = async label => {
      const control = [...activeDialog().querySelectorAll('button')]
        .find(item => (item.getAttribute('aria-label') ?? item.textContent.trim()) === label);
      assert.ok(control, label);
      await act(async () => control.click());
    };
    const checkHeader = title => {
      const row = activeDialog().querySelector('[data-phone-top-row]');
      assert.equal(row.querySelector('h2').textContent, title);
      assert.equal(row.querySelectorAll('button').length, 3);
      assert.equal(row.querySelector('button:last-child').getAttribute('aria-label'), 'More');
    };
    checkHeader('Account');
    await press('More');
    await press('Help');
    checkHeader('How to use Myco');
    const topicIndex = [...activeDialog().querySelectorAll('button')].find(item => item.textContent.trim() === 'Topic index');
    assert.ok(topicIndex);
    assert.equal(topicIndex.closest('header'), null);
    await press('More');
    await press('Catalogue');
    assert.deepEqual(destinations, ['catalogue']);
    assert.equal(activeDialog(), undefined);
  } finally { restore(); }
});

test('phone notes filters apply only when confirmed and clear together', async () => {
  const restore = emulatePhone();
  try {
    await open();
    await click('Notes');
    await click('Filters');
    const select = () => document.querySelector('dialog[open] #notes-category-filter');
    assert.equal(document.querySelector('dialog[open]').dataset.phoneOverlay, 'compact');
    await change(select(), 'uncategorized');
    await click('Close');
    await click('Filters');
    assert.equal(select().value, '');
    await change(select(), 'uncategorized');
    await click('Apply filters');
    await click('Filters (1)');
    assert.equal(select().value, 'uncategorized');
    await click('Clear filters');
    assert.equal(select().value, '');
    await click('Apply filters');
    assert.ok(button('Filters'));
  } finally { restore(); }
});

test('phone bed recap lists recorded planting, sowing and legacy cover areas', async () => {
  const restore = emulatePhone();
  const row = patternArea('single', { lengthCm: 50 });
  const broadcast = {
    id: 'sowing', name: '', kind: 'broadcast', purpose: 'crop', xCm: 0, yCm: 50, widthCm: 100, lengthCm: 50,
    sowing: { kind: 'crop', plant: row.pattern.plant }, density: 14, densityUnit: 'g_m2', mulch: [],
  };
  const legacyRows = areaV2({ lengthCm: 50, rowCount: 1 });
  const legacy = { ...garden.beds[0], id: 'legacy', name: 'Legacy bed', xCm: 150,
    plantingPlan: planV5({ areas: [legacyRows] }),
    mulchPlan: mulchPlan({ areas: [
      mulchArea({ lengthCm: 50 }),
      mulchArea({ id: 'extra', name: 'Back cover', yCm: 50, lengthCm: 50,
        layers: [{ ...mulchArea().layers[0], id: 'extra-layer' }] }),
    ] }),
  };
  const layout = { ...garden, beds: [
    { ...garden.beds[0], areaPlan: patternPlan(row, broadcast) },
    legacy,
    { ...garden.beds[0], id: 'empty', name: 'Empty bed', xCm: 300 },
  ] };
  const areas = () => visible('section[aria-label="Areas"]')[0];
  try {
    await open({ historyEvents: [record('recorded-beds', '2026-01-01', layout)] });
    assert.ok(button('View garden map'));
    await click('Herbs');
    assert.ok(button('View bed map'));
    assert.equal(button('View garden map'), undefined);
    assert.ok(visible('summary').some(summary => summary.textContent === 'Bed details'));
    assert.ok(!visible('summary').some(summary => summary.textContent === 'Garden details'));
    const [rows, sowing] = areas().querySelectorAll('details');
    assert.match(rows.querySelector('summary').textContent, /Area 1/);
    await act(async () => rows.querySelector('summary').click());
    assert.equal(rows.open, true);
    assert.match(rows.textContent, /Saved row spacing/);
    assert.match(rows.textContent, /\d+ plants in \d+ rows/);
    await act(async () => sowing.querySelector('summary').click());
    assert.equal(sowing.open, true);
    assert.match(sowing.textContent, /Broadcast sowing/);
    assert.match(sowing.textContent, /14 g\/m²/);
    const addAreaNote = sowing.querySelector('button[aria-label="Add note · Area 2"]');
    assert.ok(addAreaNote);
    await act(async () => addAreaNote.click());
    assert.equal(field('Location').selectedOptions[0].textContent, 'Herbs');
    assert.deepEqual(JSON.parse(field('Area').value), ['area', garden.beds[0].id, broadcast.id]);
    const areaLabel = field('Area').selectedOptions[0].textContent;
    assert.ok(button('Back to bed'));
    await change(field('Note'), 'Seedlings emerging in this area');
    await submit();
    assert.deepEqual(f().noteWrites[0].note.target, {
      kind: 'area', bedId: garden.beds[0].id, id: broadcast.id,
      label: `Herbs › ${areaLabel}`,
    });
    assert.equal(sowing.open, true);
    assert.equal(document.activeElement, addAreaNote);

    await click('Back to recap');
    await click('Legacy bed');
    const legacyAreas = areas().querySelectorAll('details');
    assert.equal(legacyAreas.length, 2, 'matched mulch appears with the planting that it covers');
    assert.match(legacyAreas[0].textContent, /Plant rows.*Straw.*Wood chips/);
    assert.match(legacyAreas[1].textContent, /Back cover.*Straw/);

    await click('Back to recap');
    await click('Empty bed');
    assert.match(areas().textContent, /No areas are recorded for this bed/);
    assert.equal(f().saves.length, 0);
    assert.equal(f().draftWrites, undefined);
  } finally { restore(); }
});

test('phone area notes show only the selected bed and area and return to the expanded details', async () => {
  const restore = emulatePhone();
  const row = patternArea('single', { lengthCm: 50 });
  const second = { ...row, id: 'second-area', yCm: 50 };
  const bed = { ...garden.beds[0], areaPlan: patternPlan(row, second) };
  const otherBed = { ...bed, id: 'bed-b', name: 'Greens', xCm: 150 };
  const target = { kind: 'area', bedId: bed.id, id: row.id, label: 'Herbs › Greens' };
  const savedNote = { id: 'area-note', revision: 1, date: day(), createdAt: day(), target,
    body: 'Watered this area', category: null, imagePath: null };
  const renderedNotes = () => visible('[data-notes-page] article').map(item => item.textContent).join(' ');
  try {
    await open({
      historyEvents: [record('recorded-beds', '2026-01-01', { ...garden, beds: [bed, otherBed] })],
      notes: [savedNote,
        { ...savedNote, id: 'other-bed-note', target: { ...target, bedId: otherBed.id }, body: 'Note from another bed' },
        { ...savedNote, id: 'whole-bed-note', target: { kind: 'bed', id: bed.id, label: bed.name }, body: 'Note for the whole bed' },
      ],
    });
    await click('Herbs');
    const [first, empty] = visible('section[aria-label="Areas"] details');
    const scroll = first.closest('.phone-page-scroll');
    await act(async () => first.querySelector('summary').click());
    scroll.scrollTop = 90;
    const viewNotes = button('View notes · Area 1');
    assert.equal(viewNotes.parentElement, button('Add note · Area 1').parentElement);
    await act(async () => viewNotes.click());
    const queryTarget = f().noteQueries.at(-1).target;
    assert.deepEqual([queryTarget.kind, queryTarget.bedId, queryTarget.id], ['area', bed.id, row.id]);
    assert.match(renderedNotes(), /Watered this area/);
    assert.doesNotMatch(renderedNotes(), /Note from another bed|Note for the whole bed/);
    scroll.scrollTop = 0;
    await click('Back to bed');
    assert.equal(first.open, true);
    assert.equal(scroll.scrollTop, 90);
    assert.equal(document.activeElement, viewNotes);

    await click('Add note · Area 1');
    await change(field('Note'), 'New leaves here');
    await submit();
    await click('View notes · Area 1');
    assert.match(renderedNotes(), /New leaves here/);
    await click('Back to bed');
    await act(async () => empty.querySelector('summary').click());
    await click('View notes · Area 2');
    assert.equal(renderedNotes(), '');
    assert.match(visible('[data-notes-page]')[0].textContent, /No matching notes/);
  } finally { restore(); }
});

test('phone bed editing rejects a draft without that bed, then opens and reuses a draft from the recorded layout', async () => {
  const restore = emulatePhone();
  const draftWithoutBed = draft('draft-a', 'Different layout', { ...garden, beds: [] });
  const catalogue = {
    families: [{ id: 'herbs', name: 'Herbs', notes: '', version: 1, plantSpacingCm: 20, rowSpacingCm: 25 }],
    plants: [{ id: 'basil', familyId: 'herbs', name: 'Basil', notes: '', version: 1, plantSpacingCm: null, rowSpacingCm: null }],
    rules: [], isAdmin: false,
  };
  try {
    await open({ drafts: [draftWithoutBed], catalogue });
    await click('Herbs'); await click('Edit bed');
    assert.equal(button('Tools'), undefined);
    await click('Go to draft');
    assert.match(visible('[role="alert"]')[0].textContent, /does not contain Herbs/);
    assert.equal(visible('#garden-draft-choice').length, 1);
    await click('New draft from recorded layout');
    await change(field('Draft name'), 'Phone layout');
    await submit();
    assert.equal(visible('[data-page-header] h1')[0].textContent, 'Herbs');
    const header = visible('[data-page-header]')[0];
    assert.equal(header.children.length, 1);
    assert.equal(header.querySelectorAll('button').length, 3);
    assert.equal(header.querySelector('h1').nextElementSibling, stateSelector().parentElement);
    assert.equal(button('Tools').closest('header'), null);
    await click('Tools');
    assert.equal(button('Choose draft'), undefined);
    assert.equal(document.querySelector('dialog[open] select[aria-label="Garden state"]'), null);
    await closeDialog();
    await click('Choose draft');
    assert.ok(visible('#garden-draft-choice').length);
    assert.equal(button('Tools'), undefined);
    await click('Go to draft');
    assert.ok(button('Tools'));
    assert.equal(button('Plan draft').nextElementSibling, button('Draft actions'));
    await click('Draft actions');
    assert.equal(visible('#garden-draft-choice').length, 0);
    assert.ok(button('Rename draft'));
    assert.equal(button('Draft actions'), undefined);
    await closeDialog();
    assert.ok(button('Add area'));
    await click('Add area');
    assert.equal(document.querySelector('dialog[open]').dataset.phoneOverlay, 'full');
    assert.ok(button('Back to bed').closest('[data-phone-top-row]'));
    assert.equal(visible('footer nav button').some(item => item.textContent === 'Edit area'), false);
    await click('Back to bed');
    assert.ok(button('Edit area').classList.contains('w-auto'));
    await click('Edit area');
    assert.equal(document.querySelector('dialog[open]').dataset.phoneOverlay, 'full');
    await click('Back to bed');
    await click('History');
    const historyScope = document.getElementById('bed-history-area');
    assert.equal(historyScope.value, globalThis.__areaCanvas.selectedId);
    await change(historyScope, '');
    assert.equal(globalThis.__areaCanvas.selectedId, null);
    await click('Hide controls');
    await click('Back to bed recap');
    assert.equal(visible('h1')[0].textContent, 'Herbs');
    await click('Edit bed');
    assert.equal(visible('[data-page-header] h1')[0].textContent, 'Herbs');
    assert.equal(visible('#garden-draft-choice').length, 0);
    assert.equal(f().drafts.find(item => item.title === 'Phone layout').document.beds[0].areaPlan.areas.length, 1);
    assert.equal(f().historyEvents[0].document.beds[0].areaPlan, undefined);
  } finally { restore(); }
});

test('composter geometry and fill are saved in Actual State without changing the draft', async () => {
  await open();
  await editDraft();
  assert.equal(button('Add composter'), undefined);
  assert.equal(canvas().onMoveComposter, undefined);
  await switchPage('inspect');
  await click('Add composter');
  const composterForm = () => visible('aside form').find(form => form.querySelector('#composter-name'));
  assert.doesNotMatch(composterForm().textContent, /steps/);
  await change(document.getElementById('composter-side'), '101');
  await act(async () => composterForm().dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  assert.match(visible('aside [role="alert"]')[0].textContent, /5 cm steps/);
  assert.equal(f().historyEvents.length, 1);
  await change(document.getElementById('composter-side'), '105');
  assert.match(composterForm().querySelector('output').textContent, /^1,158\s*L \(154\s*kg\)$/);
  await change(document.getElementById('composter-side'), '100');
  assert.match(composterForm().querySelector('output').textContent, /1,000/);
  await act(async () => composterForm().dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  const actual = () => f().historyEvents.at(-1).document;
  const bin = actual().composters[0];
  assert.deepEqual([bin.xCm, bin.yCm, bin.shape, bin.sideCm], [100, 0, 'cube', 100]);
  assert.deepEqual(actual().beds, garden.beds);
  assert.equal(f().drafts[0].document.composters, undefined);
  await act(async () => canvas().onSelect(bin.id, true));
  await click('Edit composter');
  assert.equal(button('Save composter').disabled, true, 'the newly saved form starts clean');
  assert.equal(visible('button[aria-label="Edit bed"]').length, 0);
  assert.equal(visible('button[aria-label="Resize bed"]').length, 0);
  await change(document.getElementById('composter-shape'), 'cylinder');
  await change(document.getElementById('composter-radius'), '25');
  await change(document.getElementById('composter-height'), '80');
  assert.match(composterForm().querySelector('output').textContent, /^157\s*L \(21\s*kg\)$/);
  await change(document.getElementById('composter-layer-depth'), '12.564');
  const entry = visible('section[aria-labelledby="composter-coverage"] li')[0];
  assert.equal(entry.querySelector('span').textContent, 'Herbs');
  assert.match(entry.textContent, /126\s*L \(17\s*kg\) needed/);
  assert.match(entry.textContent, /100% covered/);
  assert.match(entry.closest('section').textContent, /Remaining compost0\s*L \(0\s*kg\)/);
  await click('Save composter');
  assert.match(f().historyEvents.at(-1).notes, /Shape · Cube → Cylinder/);
  assert.match(f().historyEvents.at(-1).notes, /Dimensions · Side length 100 cm → Radius 25 cm, Height 80 cm/);
  await act(async () => canvas().onSelect(bin.id, true));
  await click('Edit composter');
  assert.equal(button('Save composter').disabled, true);
  await change(document.getElementById('composter-height'), '90');
  assert.equal(button('Save composter').disabled, false);
  await change(document.getElementById('composter-height'), '80');
  assert.equal(button('Save composter').disabled, true);
  await click('Hide controls');
  await act(async () => canvas().onMoveComposter(bin.id, { xCm: 17, yCm: 0 }));
  assert.equal(actual().composters[0].xCm, 100, 'an occupied drop is rejected');
  await act(async () => canvas().onMoveComposter(bin.id, { xCm: 172, yCm: 0 }));
  assert.equal(actual().composters[0].xCm, 170);
  assert.equal(f().fillWrites, undefined);
  const geometryWrites = f().historyEvents.length;
  await act(async () => canvas().onSelect(bin.id, true));
  const level = document.getElementById('composter-fill-level');
  const coverageBeforeFill = document.getElementById('composter-coverage').parentElement.textContent;
  assert.deepEqual(Array.from(level.options, option => option.value), ['0', '20', '40', '60', '80', '100']);
  await change(level, '60');
  await click('Save fill level');
  assert.equal(f().fillWrites[0].percent, 60);
  assert.equal(document.getElementById('composter-coverage').parentElement.textContent, coverageBeforeFill);
  assert.equal(f().historyEvents.length, geometryWrites);
  assert.match(visible('aside').find(sidebar => sidebar.getAttribute('aria-label') === bin.name).textContent, /Fill history.*60%/s);
  await click('Edit composter');
  await click('Remove composter');
  assert.deepEqual(actual().composters, []);
  assert.equal(f().historyEvents.at(-1).title, 'Composter removed · Composter');
  assert.equal(f().draftWrites, undefined);
  await calendar();
  assert.deepEqual(agenda().map(item => item.querySelector('strong').textContent), [
    'Composter added · Composter', 'Composter edited · Composter', 'Composter removed · Composter',
  ]);
  await click('Previous record');
  assert.match(visible('section[aria-label="Selected version"]')[0].textContent, /Composter edited/);
  assert.equal(canvas().composters[0].xCm, 100);
  await click('Next record');
  assert.match(visible('section[aria-label="Selected version"]')[0].textContent, /Composter removed/);
});

test('composter coverage uses actual bed sizes and the layout being viewed', async () => {
  const bin = { id: crypto.randomUUID(), name: 'Full bin', shape: 'cube', sideCm: 50, xCm: 450, yCm: 450 };
  const otherBin = { ...bin, id: crypto.randomUUID(), name: 'Second bin', xCm: 400 };
  const large = { ...garden.beds[0], id: 'large', name: 'Tomatoes', widthCm: 250, lengthCm: 200 };
  const small = { ...garden.beds[0], name: 'Herbs', xCm: 250 };
  const medium = { ...garden.beds[0], id: 'medium', name: 'Beans', yCm: 200, lengthCm: 200 };
  const draftLayout = { ...garden, beds: [large, small, medium], composters: [bin, otherBin] };
  const previous = record('smaller-beds', '2026-01-03', {
    ...garden, beds: [{ ...small, name: 'Old bed', widthCm: 125, lengthCm: 125 }], composters: [{ ...bin, sideCm: 35 }],
  });
  const empty = record('before-beds', '2026-01-02', { ...garden, beds: [], composters: [bin] });
  await open({ historyEvents: [previous, empty, { ...record('current-bins', day(), draftLayout), order: 3 }] });
  await act(async () => canvas().onSelect(bin.id, true));
  await click('Edit composter');

  const coverage = () => document.getElementById('composter-coverage').parentElement;
  const depth = () => document.getElementById('composter-layer-depth');
  const layerUnit = () => document.getElementById('composter-layer-unit');
  const rows = () => [...coverage().querySelectorAll('li')];
  const names = () => rows().map(item => item.querySelector('span').textContent);
  const litres = () => rows().map(item => parseFloat(item.querySelector(':scope > div > span:first-child').textContent));
  const percentages = () => rows().map(item => item.querySelector(':scope > div > span:last-child').textContent);
  const remaining = () => coverage().textContent.match(/Remaining compost([\d.]+)\s*L/)?.[1];
  const total = () => coverage().textContent.match(/Compost needed for all beds([\d,.]+)\s*L/)?.[1];
  assert.equal(depth().value, '3');
  assert.equal(total(), '240');
  assert.match(coverage().textContent, /Compost needed for all beds240\s*L \(32\s*kg\)/);
  assert.deepEqual(litres(), [30, 60, 150]);
  assert.match(rows()[0].textContent, /30\s*L \(4\s*kg\) needed/);
  assert.deepEqual(percentages(), ['100% covered', '100% covered', 'Optional · Up to 6% covered']);
  assert.equal(remaining(), '10');
  assert.match(coverage().textContent, /80% of maximum capacity/);
  for (const label of ['Save composter', 'Remove composter']) {
    assert.ok(coverage().compareDocumentPosition(button(label)) & window.Node.DOCUMENT_POSITION_FOLLOWING);
  }
  assert.equal(depth().form, null);
  assert.equal(layerUnit().form, null);
  assert.equal(button('Save composter').form.id, 'composter-dimensions');
  assert.equal(layerUnit().value, 'cm');
  await change(layerUnit(), 'kg_m2');
  assert.equal(depth().value, '4');
  assert.match(depth().labels[0].textContent, /kg\/m²/);
  assert.equal(total(), '240', '4 kg/m² gives the same estimate as 3 cm');
  await change(depth(), '2');
  assert.equal(total(), '120');
  assert.match(coverage().textContent, /Compost needed for all beds120\s*L \(16\s*kg\)/);
  await change(depth(), '32');
  assert.deepEqual(percentages(), ['Optional · Up to 41% covered']);
  await click('Try a 13.33 kg/m² layer');
  assert.equal(layerUnit().value, 'kg_m2');
  assert.equal(depth().value, '13.33');
  assert.equal(document.activeElement, depth());
  assert.deepEqual(percentages(), ['100% covered', 'Optional · Less than 1% covered']);
  await change(depth(), '0');
  assert.match(coverage().textContent, /Enter an amount greater than 0 kg\/m²/);
  assert.equal(total(), undefined);
  await change(layerUnit(), 'cm');
  assert.equal(depth().value, '3');
  await change(layerUnit(), 'kg_m2');
  assert.equal(depth().value, '4');
  await change(layerUnit(), 'cm');
  await change(depth(), '2');
  assert.equal(coverage().querySelector('#composter-coverage-list').textContent, 'You can cover these beds');
  assert.deepEqual(names(), ['Herbs', 'Beans', 'Tomatoes']);
  assert.deepEqual(litres(), [20, 40, 100]);
  assert.deepEqual(percentages(), ['100% covered', '100% covered', 'Optional · Up to 40% covered']);
  assert.equal(total(), '160');
  assert.equal(remaining(), '40');
  await change(depth(), '1.5');
  assert.deepEqual(names(), ['Herbs', 'Beans', 'Tomatoes']);
  assert.deepEqual(litres(), [15, 30, 75]);
  assert.deepEqual(percentages(), ['100% covered', '100% covered', 'Optional · Up to 73% covered']);
  assert.equal(remaining(), '55');
  await change(depth(), '4');
  assert.deepEqual(names(), ['Herbs', 'Beans']);
  assert.deepEqual(litres(), [40, 80]);
  assert.deepEqual(percentages(), ['100% covered', 'Optional · Up to 75% covered']);
  assert.equal(remaining(), '60', 'the partial bed has not used any of the remaining compost');
  await change(depth(), '10');
  assert.deepEqual(names(), ['Herbs']);
  assert.deepEqual(percentages(), ['100% covered']);
  assert.equal(remaining(), '0');
  await change(depth(), '20');
  assert.deepEqual(names(), ['Herbs']);
  assert.deepEqual(litres(), [200]);
  assert.deepEqual(percentages(), ['Optional · Up to 50% covered']);
  assert.equal(remaining(), '100');
  assert.equal(total(), '1,600');
  assert.match(coverage().textContent, /enough compost for part of Herbs/);
  assert.match(coverage().textContent, /Add 100\s*L \(13\s*kg\) to cover all of Herbs at this depth/);
  await click('Try a 10 cm layer');
  assert.equal(depth().value, '10');
  assert.equal(document.activeElement, depth());
  assert.deepEqual(percentages(), ['100% covered']);
  assert.equal(remaining(), '0');
  await change(depth(), '2000');
  assert.deepEqual(percentages(), ['Optional · Less than 1% covered']);
  assert.equal(remaining(), '100');
  await change(depth(), '0');
  assert.equal(depth().getAttribute('aria-invalid'), 'true');
  assert.deepEqual(names(), []);
  assert.equal(remaining(), undefined);
  assert.equal(total(), undefined);
  assert.equal(button('Save composter').disabled, true);
  assert.equal(f().draftWrites, undefined);
  await act(async () => canvas().onSelect(otherBin.id, true));
  await click('Edit composter');
  assert.equal(depth().value, '3');

  await switchPage('inspect');
  await calendar();
  await change(visible('aside[aria-label="Calendar"] input[type="date"]')[0], previous.date);
  await act(async () => canvas().onSelect(bin.id, true));
  assert.equal(depth().value, '3');
  assert.equal(total(), '47');
  await change(layerUnit(), 'kg_m2');
  assert.equal(depth().value, '4');
  assert.equal(total(), '47');
  await change(layerUnit(), 'cm');
  await change(depth(), '2');
  assert.deepEqual(names(), ['Old bed']);
  assert.deepEqual(litres(), [31]);
  assert.equal(remaining(), '3');
  await change(depth(), '2.1952');
  assert.deepEqual(names(), ['Old bed'], 'an exact decimal fit covers the whole bed');
  assert.equal(remaining(), '0');
  await change(depth(), '3');
  await click('Try a 2.19 cm layer');
  assert.equal(depth().value, '2.19');
  assert.deepEqual(percentages(), ['100% covered']);
  await calendar();
  await change(visible('aside[aria-label="Calendar"] input[type="date"]')[0], empty.date);
  await act(async () => canvas().onSelect(bin.id, true));
  assert.match(coverage().textContent, /This layout has no beds/);
  assert.equal(depth(), null);
});

test('phone recap opens alphabetized composters directly and keeps notes scoped to the selected bin', async () => {
  const restore = emulatePhone();
  const bin = { id: 'orchard-bin', name: 'Orchard bin', shape: 'cube', sideCm: 60, xCm: 120, yCm: 0 };
  const other = { ...bin, id: 'other-bin', name: 'Other bin', xCm: 240 };
  const target = { kind: 'composter', id: bin.id, label: bin.name };
  const saved = { id: 'bin-note', target, body: 'Added dry leaves', date: day(), createdAt: day(),
    revision: 1, category: null, imagePath: null };
  const details = () => document.querySelector('dialog[open] #garden-composter-inspection');
  try {
    await open({ historyEvents: [record('with-bins', day(), { ...garden, composters: [other, bin] })],
      notes: [saved, { ...saved, id: 'other-note', target: { kind: 'composter', id: other.id, label: other.name }, body: 'Other bin only' }] });
    assert.deepEqual(visible('section[aria-label="Compost bins"] button').map(item => item.textContent), [bin.name, other.name]);
    const recapButton = button(bin.name);
    await click(bin.name);
    assert.equal(details().getAttribute('aria-label'), bin.name);
    assert.equal(button('Add note').parentElement, button('View notes').parentElement);
    await click('View notes');
    assert.equal(document.querySelector('dialog[open]'), null);
    assert.deepEqual(f().noteQueries.at(-1).target, target);
    const articles = visible('[data-notes-page] article');
    assert.equal(articles.length, 1);
    assert.match(articles[0].textContent, /Added dry leaves/);
    await click('Back to composter');
    assert.equal(details().getAttribute('aria-label'), bin.name);
    await click('Add note');
    assert.equal(field('Location').value, JSON.stringify(['composter', null, bin.id]));
    await change(field('Note'), 'Turned the pile');
    await submit();
    assert.deepEqual(f().noteWrites.at(-1).note.target, target);
    assert.ok(visible('[data-notes-page] article').some(item => item.textContent.includes('Turned the pile')));
    await click('Back to composter');
    assert.equal(details().getAttribute('aria-label'), bin.name);
    await click('Back to recap');
    assert.equal(document.activeElement, recapButton);
    await click('View garden map');
    await act(async () => canvas().onSelect(bin.id, true));
    assert.equal(details().getAttribute('aria-label'), bin.name);
  } finally { restore(); }
});

test('phone Activities describe composter changes and skip position-only saves', async () => {
  const small = { ...garden, dimensions: { widthCm: 100, lengthCm: 100 } };
  const restore = emulatePhone();
  try {
    await open({ garden: small, currentGarden: small, historyEvents: [] });
    await click('View garden map');
    await click('Add composter');
    await change(document.getElementById('composter-name'), 'Orchard bin');
    await change(document.getElementById('composter-side'), '150');
    await click('Add composter');
    const bin = f().historyEvents[0].document.composters[0];
    assert.deepEqual([bin.xCm, bin.yCm], [100, 0]);
    await act(async () => canvas().onMoveComposter(bin.id, { xCm: -153, yCm: -17 }));
    assert.deepEqual(f().historyEvents.at(-1).document.composters[0], { ...bin, xCm: -155, yCm: -15 });
    assert.deepEqual(f().historyEvents.at(-1).document.dimensions, small.dimensions);
    assert.deepEqual(f().historyEvents.at(-1).document.beds, []);

    await act(async () => canvas().onSelect(bin.id, true));
    await click('Edit composter');
    await change(document.getElementById('composter-name'), 'Garden bin');
    await change(document.getElementById('composter-side'), '155');
    await click('Save composter');
    await click('Back to recap');
    await click('Activities');
    await click('Completed');
    assert.deepEqual(visible('button strong').map(title => title.textContent), [
      'Composter edited · Garden bin', 'Composter added · Orchard bin',
    ]);
    await act(async () => visible('button strong')[0].closest('button').click());
    const notes = 'Name · Orchard bin → Garden bin\nSide length · 150 cm → 155 cm';
    assert.ok(visible('p').some(paragraph => paragraph.textContent === notes));
  } finally { restore(); }
});

test('a past layout displays only the fill readings through the viewed day', async () => {
  const bin = { id: crypto.randomUUID(), name: 'Rear composter', shape: 'cube', sideCm: 60, xCm: 100, yCm: 0 };
  const past = record('past-bin', '2026-01-03', { ...garden, composters: [bin] });
  await open({ historyEvents: [past], fillReadings: [
    { id: 'later', gardenId: garden.id, binId: bin.id, order: 2, percent: 80, recordedAt: '2026-01-04T12:00:00Z' },
    { id: 'first', gardenId: garden.id, binId: bin.id, order: 1, percent: 20, recordedAt: '2026-01-03T12:00:00Z' },
  ] });
  await calendar();
  await change(visible('aside[aria-label="Calendar"] input[type="date"]')[0], past.date);
  assert.equal(button('Add composter'), undefined);
  await act(async () => canvas().onSelect(bin.id, true));
  const sidebar = visible('aside').find(item => item.getAttribute('aria-label') === bin.name);
  assert.match(sidebar.textContent, /Fill level · 20%/);
  assert.deepEqual(Array.from(sidebar.querySelectorAll('time'), item => item.parentElement.querySelector('span').textContent), ['20%']);
  assert.equal(document.getElementById('composter-fill-level'), null);
  assert.equal(button('Edit composter'), undefined);
});

test('Plan draft manages the seedbed buffer and updates linked area counts', async () => {
  const first = patternArea('single');
  const second = patternArea('single', { id: 'area-b', yCm: 200, lengthCm: 140 });
  const doc = { ...garden, beds: [{ ...garden.beds[0], lengthCm: 400, areaPlan: patternPlan(first, second) }] };
  const saved = draft('draft-a', 'Spring', doc);
  saved.document.seedbed = { links: [first, second].map(area => ({
    bedId: doc.beds[0].id, areaId: area.id, cropKey: area.pattern.plant.id,
  })), manual: [] };
  await open({ drafts: [saved, draft('draft-b', 'Summer')] });
  await editDraft();
  await click('Select fixture bed');
  await click('Edit bed');
  await act(async () => globalThis.__editorCanvas.onSelect(first.id));
  assert.equal(startInSeedbed(), undefined);
  await click('Back to garden');
  await click('Plan draft');
  await click('Seedbed planning');

  const tiles = () => [...document.querySelectorAll('[data-draft-seedbed] > div > ul > li')];
  const grid = () => tiles()[0].querySelector('[data-linked-cells]');
  assert.equal(tiles().length, 1);
  assert.equal(grid().dataset.linkedCells, '25');
  await click('Add buffer');
  await change(field('Extra seeds'), '4');
  await submit();
  assert.equal(grid().dataset.manualCells, '4');
  assert.match(tiles()[0].textContent, /29 seeds to sow/);
  assert.match(tiles()[0].textContent, /25 for garden areas/);
  assert.match(tiles()[0].textContent, /\+4 buffer/);
  assert.match(tiles()[0].querySelector('details').textContent, /Herbs · Area 2 · 10 seeds/);

  await click('Back to draft');
  await click('Select fixture bed');
  await click('Edit bed');
  await act(async () => globalThis.__areaCanvas.onBounds(second.id, { ...second, lengthCm: 200 }));
  await click('Back to garden');
  await click('Plan draft');
  await click('Seedbed planning');
  assert.equal(grid().dataset.linkedCells, '30');
  assert.equal(grid().dataset.manualCells, '4');
  await click('Back to draft');
  await click('Undo');
  await click('Plan draft');
  assert.equal(grid().dataset.linkedCells, '25');
  await click('Back to draft');
  await chooser();
  await editDraft('draft-b');
  await click('Plan draft');
  assert.equal(tiles().length, 0);
  assert.equal(f().saves.length, 0);
});

test('manual-only seedbed sowings use Italian Plan draft controls and duplicate independently', async () => {
  const family = { id: 'family', name: 'Famiglia', version: 1, notes: '', plantSpacingCm: 30, rowSpacingCm: 40 };
  const tomato = { ...family, id: 'tomato', familyId: family.id, name: 'Pomodoro' };
  await open({ locale: 'it', catalogue: { families: [family], plants: [tomato], cultivars: [], rules: [], isAdmin: false } });
  await editDraft();
  await click('Pianifica bozza');
  await click('Pianificazione del semenzaio');
  await click('Aggiungi semina manuale');
  await change(document.getElementById('seedbed-crop'), tomato.id);
  await change(document.getElementById('seedbed-manual-quantity'), '7');
  await submit();
  const seedbed = () => document.querySelector('[data-draft-seedbed]');
  assert.match(seedbed().textContent, /7 senza destinazione/);
  assert.equal(seedbed().querySelector('[data-manual-cells]').dataset.manualCells, '7');
  await click('Torna alla bozza');
  await click('Azioni della bozza');
  await click('Duplica bozza');
  await change(currentForm().querySelector('input[maxlength="120"]'), 'Altra bozza');
  await submit();
  await click('Pianifica bozza');
  await click('Pianificazione del semenzaio');
  await click('Modifica semina manuale');
  await change(document.getElementById('seedbed-manual-quantity'), '9');
  await submit();
  assert.equal(f().drafts.find(item => item.id === 'draft-a').document.seedbed.manual[0].seeds, 7);
  assert.equal(f().drafts.find(item => item.title === 'Altra bozza').document.seedbed.manual[0].seeds, 9);
});

test('Garden shows recorded seedbed stock by date after sowing, actual transplants, losses and discards', async () => {
  const row = patternArea('single');
  const plant = row.pattern.plant;
  const bed = { ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(row) };
  const withSeedbed = draft();
  withSeedbed.document = { ...withSeedbed.document, beds: [bed], seedbed: {
    links: [{ bedId: bed.id, areaId: row.id, cropKey: plant.id }], manual: [{ plant, seeds: 4 }],
  } };
  await open({ drafts: [withSeedbed], historyEvents: [] });
  const stock = () => document.querySelector('[data-recorded-seedbed]');
  const setDay = async date => change(visible('aside[aria-label="Calendar"] input[type="date"]')[0], date);
  const schedule = async (type, title, date) => {
    await editDraft();
    if (selectedGardenView() === 'Seedbed') await switchView('layout');
    f().activityProposals = plantingProposalsFor;
    if (!visible('#garden-advice').length) await click('Advice');
    const activityLabel = type === 'seedbed_sowing' ? 'Seedbed sowing' : 'Transplanting';
    const card = visible('#garden-advice article').find(item => item.querySelector('h3')?.textContent.startsWith(activityLabel));
    await act(async () => rowButton(card, 'Plan activity').click());
    await change(field('Title'), title);
    await choosePlanDate(planRows()[0], date);
    assert.match(currentForm().textContent, type === 'seedbed_sowing' ? /19 seeds to sow/ : /12 planned transplants/);
    await submit();
    await switchPage('inspect');
    await calendar();
    await setDay(date);
    const activity = agenda().find(item => item.textContent.includes(title));
    assert.ok(activity);
    await act(async () => activity.click());
  };
  const finish = async (date, label, amount) => {
    await click('Record done');
    await change(field('Date'), date);
    await change(field(label), amount);
    await act(async () => field('I confirm').click());
    await submit();
  };

  await schedule('seedbed_sowing', 'Sow spring crops', '2026-03-01');
  assert.match(visible('[aria-label="Planned quantities"]')[0].textContent, /19 seeds to sow/);
  await click('Back to day view');
  assert.equal(visible('[aria-label="Planned quantities"]').length, 0);
  assert.equal(stock(), null);
  await act(async () => agenda().find(item => item.textContent.includes('Sow spring crops')).click());
  await finish('2026-03-01', 'Actually sown', '16');
  assert.match(stock().textContent, /16 remaining/);
  assert.equal(f().historyEvents.length, 0);

  await schedule('transplant', 'Move spring crops', '2026-03-12');
  await finish('2026-03-12', 'Actually transplanted', '10');
  assert.equal(f().historyEvents.length, 1);
  if (button('Select fixture bed')) {
    await click('Select fixture bed');
    await click('Inspect bed');
  }
  if (!visible('aside[aria-label="Area details"]').length) await act(async () => globalThis.__areaCanvas.onSelect(row.id));
  assert.equal(visible('aside[aria-label="Calendar"]').length, 0);
  assert.match(visible('aside[aria-label="Area details"]')[0].textContent, /10 transplanted/);
  await click('Back to garden');
  await switchView('seedbed');
  assert.match(stock().textContent, /6 remaining/);

  async function adjust(kind, date, label, count) {
    await click('Record loss or discard');
    await change(field('Date'), date);
    await change(field('Activity'), kind);
    await change(field('Crop'), plant.id);
    await change(field(label), count);
    await submit();
  }
  await adjust('loss', '2026-03-14', 'Lost', '2');
  assert.match(stock().textContent, /4 remaining/);
  await calendar();
  assert.ok(agenda().some(item => item.textContent.includes('Seedbed loss')));
  await adjust('discard', '2026-03-15', 'Discarded', '1');
  assert.match(stock().textContent, /3 remaining/);
  assert.ok(agenda().some(item => item.textContent.includes('Seedbed discard')));
  await setDay('2026-03-01');
  assert.match(stock().textContent, /16 remaining/);
  await setDay('2026-02-28');
  assert.match(stock().textContent, /no recorded sowings remaining/);
  await click('Today');
  assert.match(stock().textContent, /3 remaining/);
  await editDraft(); await click('History');
  assert.equal(button('Calendar'), undefined);
  assert.match(historyPanel().textContent, /Recorded cropsType A/);
});

test('garden view controls sit beside the garden selector and draft state controls sit after the draft title', async () => {
  const first = draft();
  const second = draft('draft-b', 'Summer');
  await open({ drafts: [first, second] });
  assert.equal(selectedGardenView(), 'Garden');
  const header = stateSelector().closest('header');
  assert.equal(viewSelector().closest('header'), header);
  assert.equal(viewSelector().parentElement.parentElement, header);
  assert.equal(header.firstElementChild.querySelector('h1'), header.querySelector('h1'));
  assert.equal(header.querySelector('h1').nextElementSibling, viewSelector());
  assert.equal(viewSelector().parentElement.nextElementSibling, stateSelector().parentElement.parentElement);
  assert.deepEqual([...stateSelector().options].map(option => option.textContent), ['Actual state', 'Drafts']);
  await switchView('seedbed');
  await calendar();
  await change(visible('aside[aria-label="Calendar"] input[type="date"]')[0], '2026-01-02');
  await switchPage('drafts');
  assert.equal(viewSelector(), undefined);
  await editDraft(second.id);
  assert.equal(visible('[data-page-header] h1')[0].nextElementSibling, stateSelector().parentElement);
  assert.equal(visible('[data-draft-seedbed]').length, 0);
  await switchPage('inspect');
  assert.equal(selectedGardenView(), 'Seedbed');
  assert.equal(visible('[data-recorded-seedbed]').length, 1);
  assert.equal(visible('aside[aria-label="Calendar"] input[type="date"]')[0].value, '2026-01-02');

  await editDraft(first.id);
  assert.equal(visible('[data-draft-seedbed]').length, 0);
  assert.equal(canvas().readOnly, false);
  await switchPage('inspect');
  await switchView('layout');
  assert.equal(selectedGardenView(), 'Garden');
  assert.equal(canvas().readOnly, true);
});

test('the compact app menu gives drafts access to Undo and Redo', async () => {
  await open();
  await editDraft();
  await move(75);
  await click('App menu');
  await click('Undo');
  assert.equal(canvas().beds[0].xCm, 0);
  await click('Redo');
  assert.equal(canvas().beds[0].xCm, 75);
});

test('Garden opens Today as read-only recorded state with no draft selector or editing controls',async()=>{
 await open();assert.equal(selectedPage(),'inspect');assert.equal(stateSelector().selectedOptions[0].textContent,'Actual state');assert.match(visible('[data-inspection-kind]')[0].textContent,/Current state/);assert.equal(canvas().readOnly,true);
 assert.equal(visible('#garden-draft-choice').length,0);assert.equal(button('Undo'),undefined);assert.equal(button('Add bed'),undefined);
 await move(100);assert.equal(f().draftWrites,undefined);assert.equal(f().saves.length,0);assert.equal(f().historyEvents[0].document.beds[0].xCm,0);
 assert.equal(document.querySelector('aside input[type="date"]'),null);assert.equal(visible('[data-page-header]').length,1);await calendar();assert.equal(document.querySelector('aside input[type="date"]').value,day());
 assert.doesNotMatch(document.body.textContent,/Loading history|Saving…|All changes saved/);
});

test('reload restores Seedbed, the Drafts chooser, and the latest saved version of an open draft', async () => {
  const second = draft('draft-b', 'Summer');
  await open({ drafts: [draft(), second] });
  await switchView('seedbed');
  await act(async () => root.unmount());
  await open({ drafts: [draft(), second] });
  assert.equal(selectedGardenView(), 'Seedbed');
  await switchPage('drafts');
  await act(async () => root.unmount());
  await open({ drafts: [draft(), second] });
  assert.equal(selectedPage(), 'drafts');
  assert.ok(visible('#garden-draft-choice')[0]);
  await editDraft(second.id);
  await act(async () => root.unmount());
  const latest = { ...second, version: 2, document: { ...second.document, beds: [{ ...garden.beds[0], xCm: 150 }] } };
  await open({ drafts: [draft(), latest] });
  assert.equal(selectedPage(), 'drafts');
  assert.equal(canvas().readOnly, false);
  assert.equal(canvas().beds[0].xCm, 150);
  assert.equal(visible('#garden-draft-choice').length, 0);

  await act(async () => root.unmount());
  await open({ drafts: [draft(), { ...latest, closedAt: day() }] });
  assert.equal(selectedPage(), 'drafts');
  assert.ok(visible('#garden-draft-choice')[0]);
  assert.equal(canvas(), undefined);
  await editDraft();
  await act(async () => root.unmount());
  await open({ drafts: [] });
  assert.equal(selectedPage(), 'drafts');
  assert.ok(button('New draft'));
  assert.equal(canvas(), undefined);
});

test('reload restores the phone Seedbed page and its path back to the recap', async () => {
  const restore = emulatePhone();
  try {
    await open();
    await click('Seedbed');
    await act(async () => root.unmount());
    await open();
    assert.equal(visible('[data-recorded-seedbed]').length, 1);
    await click('Back to recap');
    assert.equal(visible('[data-recorded-seedbed]').length, 0);
    assert.ok(button('Seedbed'));
  } finally { restore(); }
});
test('empty history never shows a draft as actual state, and a fresh garden can create its first named draft',async()=>{
 await open({historyEvents:[],drafts:[]});assert.equal(canvas(),undefined);assert.match(document.body.textContent,/No completed garden state/);
 await switchPage('drafts');await create('First design');assert.equal(selectedPage(),'drafts');assert.equal(f().drafts.length,1);assert.deepEqual(f().drafts[0].document.beds,[]);assert.equal(f().historyEvents.length,0);
});
test('draft edits, incomplete bed fields and Undo survive inspection/calendar browsing without changing draft selection',async()=>{
 await open({historyEvents:[record('early','2026-01-01'),record('late','2026-02-01',{...garden,beds:[{...garden.beds[0],xCm:200}]})]});
 await editDraft();assert.equal(canvas().readOnly,false);await move(50);const writes=f().draftWrites.length;
 await switchPage('inspect');await calendar();await change(document.querySelector('aside input[type="date"]'),'2026-01-02');assert.equal(canvas().beds[0].xCm,0);assert.equal(f().draftWrites.length,writes);
 await switchPage('drafts');assert.equal(document.getElementById('garden-draft-choice').value,'draft-a');await editDraft();assert.equal(canvas().beds[0].xCm,50);await click('Undo');assert.equal(canvas().beds[0].xCm,0);
 await click('Select fixture bed');await click('Edit bed');await click('Settings');await change(document.getElementById('bed-name'),'Unapplied name');
 assert.equal(stateSelector().value,'drafts');await click('History');await closeHistory();
 assert.equal(document.getElementById('bed-name').value,'Unapplied name');
 assert.equal(document.querySelector('dialog'),null);
 await click('Back to garden');assert.match(document.querySelector('dialog').textContent,/Save and leave/);await click('Save and leave');assert.equal(f().drafts[0].document.beds[0].name,'Unapplied name');
});
test('all draft choices are ordinary named drafts; duplicate and rename preserve contents and future autosave revisions',async()=>{
 await open({drafts:[draft(),draft('draft-b','Summer',{...garden,beds:[{...garden.beds[0],xCm:150}]})]});await switchPage('drafts');
 await chooser();assert.deepEqual([...document.getElementById('garden-draft-choice').options].map(item=>item.textContent),['Choose draft',...f().drafts.map(value=>`${value.title} · You · ${formatDate(value.createdAt)}`)]);
 await editDraft('draft-b');assert.equal(canvas().beds[0].xCm,150);
 await draftAction('Rename draft');await change(field('Draft name'),'Renamed summer');await submit();assert.equal(f().drafts.find(value=>value.id==='draft-b').title,'Renamed summer');
 await move(175);assert.equal(f().drafts.find(value=>value.id==='draft-b').document.beds[0].xCm,175);
 await draftAction('Duplicate draft');await change(field('Draft name'),'Alternative summer');await submit();assert.equal(f().drafts.length,3);assert.equal(f().drafts[2].document.beds[0].xCm,175);assert.equal(f().saves.length,0);
});
test('scheduling stays on Drafts, continuing to edit never changes the frozen plan, and updates are explicit',async()=>{
 await open();await editDraft();await move(50);await plan();assert.equal(selectedPage(),'drafts');const task=f().tasks[0];assert.equal(task.plannedSnapshot.beds[0].xCm,50);
 await move(100);assert.equal(task.plannedSnapshot.beds[0].xCm,50);assert.equal(f().drafts[0].document.beds[0].xCm,100);
 await click('Plan draft');
 assert.match(currentForm().textContent, /Scheduled/);
 assert.equal(planRows().length, 0);
 await click('Add activity');await change(field('Title'),'Independent activity');await choosePlanDate(planRows()[0], day());await submit();
 assert.equal(f().tasks.length,2);assert.equal(f().tasks[0].plannedSnapshot.beds[0].xCm,50);
 assert.equal(f().tasks[1].plannedSnapshot.beds[0].xCm,100);
});
test('Garden inspects and completes the chosen planned snapshot while retaining its independently edited source draft',async()=>{
 await open();await editDraft();await move(75);await plan();await move(125);await switchPage('inspect');
 await calendar();await act(async()=>agenda().find(item=>item.querySelector('strong').textContent===f().tasks[0].title).click());assert.equal(canvas().readOnly,true);assert.equal(canvas().beds[0].xCm,75);
 assert.equal(button('Undo'),undefined);await click('Record done');assert.equal(field('Title').readOnly,true);await act(async()=>field('I confirm').click());await submit();
 assert.equal(selectedPage(),'inspect');assert.equal(f().historyEvents.at(-1).document.beds[0].xCm,75);assert.equal(f().drafts[0].document.beds[0].xCm,125);assert.equal(f().tasks[0].status,'completed');
 await editDraft();assert.equal(canvas().beds[0].xCm,125);assert.equal(f().saves.length,0);
});
test('a draft can be closed from the picker after its last scheduled activity and reopened with its edits', async () => {
 await open();
 await editDraft();
 await move(75);
 await plan();
 await chooser();
 assert.equal(button('Close draft'), undefined);
 await switchPage('inspect');
 await calendar();
 await act(async () => agenda().find(item => item.querySelector('strong').textContent === f().tasks[0].title).click());
 await click('Record done');
 await act(async () => field('I confirm').click());
 await submit();
 await switchPage('drafts');
 await click('Close draft');
 assert.equal(document.getElementById('garden-draft-choice'), null);
 assert.ok(f().drafts[0].closedAt);
 assert.equal(f().tasks[0].status, 'completed');
 await click('Closed drafts');
 assert.equal(document.getElementById('garden-draft-choice').value, 'draft-a');
 assert.equal(button('Go to draft'), undefined);
 await click('Reopen draft');
 await click('Go to draft');
 assert.equal(canvas().beds[0].xCm, 75);
 assert.equal(f().drafts[0].closedAt, undefined);
});
test('future plans require explicit selection and never become the current garden automatically',async()=>{
 const task={id:'future',gardenId:garden.id,bedId:'',activityType:'care',plannedDate:'2099-01-01',title:'Future plan',notes:'',version:1,order:1,status:'planned',hasSnapshot:true,plannedSnapshot:documentOf({...garden,beds:[{...garden.beds[0],xCm:250}]})};
 await open({tasks:[task]});assert.equal(canvas().beds[0].xCm,0);await calendar();await change(document.querySelector('aside input[type="date"]'),'2099-01-01');assert.equal(canvas().beds[0].xCm,0);
 await calendar();await act(async()=>agenda()[0].click());assert.equal(canvas().beds[0].xCm,250);await calendar();await click('Today');assert.equal(canvas().beds[0].xCm,0);
});
test('corrections use explicit editor mode, preserve normal draft Undo, and change only the selected record',async()=>{
 const early=record('early','2026-01-01'),later=record('later','2026-02-01');await open({historyEvents:[early,later]});
 await editDraft();await move(50);await switchPage('inspect');await calendar();await change(document.querySelector('aside input[type="date"]'),'2026-01-02');await inspectAction('Correct record');
 assert.equal(selectedPage(),'drafts');assert.ok(visible('[data-editor-mode="correction"]')[0]);assert.equal(visible('#garden-draft-choice').length,0);assert.equal(button('Draft actions'),undefined);
 await move(125);await switchPage('inspect');assert.match(document.querySelector('dialog').textContent,/Discard/);await click('Keep editing');await click('Save correction');await submit();
 assert.equal(selectedPage(),'inspect');assert.equal(f().historyEvents.find(value=>value.id==='early').document.beds[0].xCm,125);assert.deepEqual(f().historyEvents.find(value=>value.id==='later'),later);assert.equal(f().drafts[0].document.beds[0].xCm,50);
 await editDraft();assert.equal(canvas().beds[0].xCm,50);await click('Undo');assert.equal(canvas().beds[0].xCm,0);
});
test('creating a draft from history preserves the exact inspected arrangement and all existing versions',async()=>{
 const old=record('old','2026-01-01',{...garden,beds:[{...garden.beds[0],xCm:225}]});await open({historyEvents:[old]});await inspectAction('New draft from this version');await change(field('Draft name'),'From history');await submit();assert.equal(selectedPage(),'drafts');assert.equal(f().drafts.at(-1).document.beds[0].xCm,225);assert.deepEqual(f().historyEvents,[old]);assert.equal(f().drafts[0].title,'Spring');
});
test('failed saves preserve fields and save failures remain visible when switching to inspection',async()=>{
 await open();await editDraft();f().draftSave=async()=>{throw Error('Connection failed');};await move(75);await switchPage('inspect');assert.match(visible('[role="alert"]')[0].textContent,/Could not reach garden storage/);
 await editDraft();assert.equal(canvas().beds[0].xCm,75);f().draftSave=async()=>{};await click('Retry save');assert.equal(f().drafts[0].document.beds[0].xCm,75);
});
test('legacy activities require a named draft attachment without changing their reviewed instructions',async()=>{
 const task={id:'legacy',gardenId:garden.id,bedId:'',activityType:'care',plannedDate:day(),title:'Legacy task',notes:'Keep note',version:1,order:1,status:'planned',workItems:[{id:'old',text:'Keep this instruction',done:true}]};await open({tasks:[task]});await calendar();await act(async()=>agenda()[0].click());assert.match(document.body.textContent,/no saved garden arrangement/);
 await inspectAction('Attach draft to activity');await editDraft();assert.equal(field('Title').value,'Legacy task');await submit();assert.equal(f().tasks.length,1);assert.equal(f().tasks[0].id,'legacy');assert.equal(f().tasks[0].workItems[0].done,true);assert.equal(f().tasks[0].workItems[0].text,'Keep this instruction');
});
test('deleting a draft never deletes a plan snapshot, and deleting a history record preserves later states',async()=>{
 const old=record('old','2026-01-01'),later=record('later','2026-02-01');await open({historyEvents:[old,later]});await editDraft();await plan();await draftAction('Delete draft');await submit();assert.equal(f().drafts.length,0);assert.ok(f().tasks[0].plannedSnapshot);
 await switchPage('inspect');await calendar();await change(document.querySelector('aside input[type="date"]'),'2026-01-01');await inspectAction('Delete history record');await submit();assert.deepEqual(f().historyEvents,[later]);
});
test('read errors preserve the selected draft and late inspection responses cannot switch the editing page',async()=>{
 const old=record('old','2026-01-01');await open();await editDraft();await move(100);await switchPage('inspect');let release;f().historyLoad=()=>new Promise(resolve=>{release=resolve;});await calendar();await change(document.querySelector('aside input[type="date"]'),'2026-01-02');await editDraft();await act(async()=>release(old));assert.equal(selectedPage(),'drafts');assert.equal(canvas().beds[0].xCm,100);
});
test('Italian page labels, named drafts and date arithmetic preserve canonical saved contents',async()=>{
 await open({locale:'it'});assert.deepEqual([...stateSelector().options].map(option=>option.textContent),['Stato attuale','Bozze']);assert.equal(stateSelector().selectedOptions[0].textContent,'Stato attuale');await switchPage('drafts');assert.equal(document.getElementById('garden-draft-choice').value,'draft-a');await editDraft();assert.equal(f().draftWrites,undefined);
 assert.equal(dayInMonth('2026-01-31','2026-02'),'2026-02-28');assert.equal(dayInMonth('2028-01-31','2028-02'),'2028-02-29');assert.equal(shiftDay('0001-01-01',-1),null);assert.equal(shiftDay('9999-12-31',1),null);assert.equal(latestRecorded([record('past','2026-01-01'),record('future','2099-01-01')],'2026-11-24').id,'past');
});

test('inspection bed and area canvases remain read-only and cannot save or expose editor actions',async()=>{
 const doc={...garden,beds:[{...garden.beds[0],areaPlan:{version:6,respectAreaSpacing:true,areas:[]}}]};await open({historyEvents:[record('existing','2026-01-01',doc)]});
 await click('Select fixture bed');await click('Inspect bed');assert.equal(globalThis.__areaCanvas.readOnly,true);await act(async()=>globalThis.__areaCanvas.onBounds('missing',{xCm:50}));assert.equal(f().draftWrites,undefined);assert.equal(f().saves.length,0);assert.equal(button('Add area'),undefined);assert.equal(button('Undo'),undefined);
});
test('cancelling a local correction discards only that correction and restores the unchanged named draft',async()=>{
 await open();const before=structuredClone(f().historyEvents);await editDraft();await move(50);await switchPage('inspect');await inspectAction('Correct record');await move(125);await click('Cancel correction');assert.match(document.querySelector('dialog').textContent,/Discard/);await click('Discard changes');assert.equal(selectedPage(),'inspect');assert.deepEqual(f().historyEvents,before);await editDraft();assert.equal(canvas().beds[0].xCm,50);
});
test('a conflicted correction keeps local edits until an explicit reload and never overwrites a newer record',async()=>{
 await open();await inspectAction('Correct record');await move(125);f().historyEvents[0].eventVersion=2;f().historyEvents[0].document.beds[0].xCm=225;await click('Save correction');await submit();assert.match(document.querySelector('dialog').textContent,/History record changed/);await click('Cancel');assert.equal(canvas().beds[0].xCm,125);await click('More');await click('Reload version');await click('Discard changes');assert.equal(canvas().beds[0].xCm,225);assert.equal(f().historyEvents[0].eventVersion,2);
});
test('failed planning keeps reviewed fields and blocks duplicate submissions while a retry is pending',async()=>{
 await open();await editDraft();await manualPlan();await choosePlanDate(planRows()[0], day());await change(field('Title'),'Reviewed plan');f().planSave=async()=>{throw Error('Planning unavailable');};await submit();assert.match(currentForm().textContent,/Planning unavailable/);assert.equal(field('Title').value,'Reviewed plan');let release;f().planSave=()=>new Promise(resolve=>{release=resolve;});await act(async()=>{currentForm().dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));currentForm().dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));});assert.equal(button('Schedule activities').disabled,true);await act(async()=>release());assert.equal(f().tasks.length,1);assert.equal(f().tasks[0].title,'Reviewed plan');assert.equal(selectedPage(),'drafts');
});
test('hidden draft shortcuts cannot mutate the draft during inspection and Undo remains available on return',async()=>{
 await open();await editDraft();await move(75);await switchPage('inspect');await act(async()=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true})));await editDraft();assert.equal(canvas().beds[0].xCm,75);await click('Undo');assert.equal(canvas().beds[0].xCm,0);
});
test('garden identity settings preserve draft layout, title and Undo and current-state context ignores drafts',async()=>{
 await open({onCurrentState:value=>{f().actual=value;}});await editDraft();await move(75);await click('Garden settings');await click('Rename garden');await change(document.getElementById('garden-identity-name'),'Renamed garden');await submit();assert.equal(f().metadata.name,'Renamed garden');assert.equal(f().drafts[0].title,'Spring');assert.equal(canvas().beds[0].xCm,75);await click('Undo');assert.equal(canvas().beds[0].xCm,0);assert.equal(f().actual.name,'Renamed garden');assert.equal(f().actual.beds[0].xCm,0);
});

test('canvas-first chrome uses one header and opens Calendar and draft management only on demand',async()=>{
 await open();assert.equal(visible('[data-page-header]').length,1);assert.equal(document.querySelector('dialog'),null);assert.equal(visible('aside[aria-label="Calendar"]').length,0);
 assert.equal(button('Plan draft'), undefined);
 const before=structuredClone(f().historyEvents);await calendar();assert.equal(visible('aside[aria-label="Calendar"]').length,1);await closeCalendar();assert.deepEqual(f().historyEvents,before);assert.equal(f().saves.length,0);
 await switchPage('drafts');
 assert.equal(visible('[data-page-header]').length,1);
 assert.equal(visible('#garden-draft-choice')[0].value,'draft-a');
 assert.equal(button('Plan draft').disabled, true);
 assert.equal(canvas(),undefined);
 assert.equal(document.querySelector('dialog'),null);
 await editDraft();assert.equal(document.getElementById('garden-draft-choice'),null);
 assert.ok(button('Plan draft').closest('[data-page-header]'));
 await click('Plan draft');
 const planner = visible('[data-workspace-screen="draft-planner"]')[0];
 assert.ok(planner.contains(currentForm()));
 assert.equal(document.querySelector('dialog'), null);
 assert.equal(visible('[data-page-header]').length, 1);
 assert.equal(document.activeElement, planner.querySelector('h1'));
 assert.equal(planner.querySelector('h1').textContent, 'Plan draft');
 assert.equal(visible('aside[aria-label="Calendar"]').length, 0);
 const header = planner.querySelector('header');
 assert.ok(header.contains(button('App menu')));
 const theme = button('Switch to dark mode') ? 'Switch to dark mode' : 'Switch to light mode';
 assert.ok(header.contains(button(theme)));
 await click(theme);
 await click(theme === 'Switch to dark mode' ? 'Switch to light mode' : 'Switch to dark mode');
 await click('App menu');
 assert.ok(visible('dialog[open] [aria-label="App navigation"]')[0]);
 await click('Close');
 await click('Back to draft');
 assert.equal(visible('[data-workspace-screen="draft-planner"]').length, 0);
 await click('History');
 assert.ok(button('Plan draft').closest('[data-page-header]'));
 assert.ok(historyPanel());
 assert.equal(button('Calendar'), undefined);
 assert.equal(document.querySelector('dialog'),null);
 await closeHistory();await chooser();assert.ok(document.getElementById('garden-draft-choice'));
 await click('Go to draft');assert.equal(document.getElementById('garden-draft-choice'),null);assert.equal(f().draftWrites,undefined);
});
test('bed tools start with a desktop sidebar and preserve fields when it closes',async()=>{
 await open();await editDraft();await click('Select fixture bed');await click('Edit bed');assert.equal(visible('[data-page-header]').length,1);assert.equal(document.getElementById('bed-inspector').hidden,false);assert.match(document.getElementById('bed-inspector').className,/lg:static lg:flex/);
 await click('Settings');assert.equal(document.getElementById('bed-inspector').hidden,false);await change(document.getElementById('bed-name'),'Pending bed name');await click('Hide controls');assert.equal(document.getElementById('bed-inspector').hidden,true);assert.equal(document.activeElement,button('Settings'));await click('Settings');assert.equal(document.getElementById('bed-name').value,'Pending bed name');assert.equal(f().draftWrites,undefined);
});

test('bed headers retain measurements and focus, and History preserves the mounted editor',async()=>{
 await open();await editDraft();await move(50);await click('Select fixture bed');await click('Edit bed');
 const header=visible('[data-page-header]')[0];assert.match(header.textContent,/100 × 100 cm/);assert.match(header.textContent,/0 plants/);assert.equal(document.activeElement,header.querySelector('h1'));
 assert.equal(visible('[data-page-header] h1')[0].nextElementSibling, stateSelector().parentElement);assert.equal(button('Garden settings'),undefined);
 await click('History');assert.equal(selectedPage(),'drafts');assert.ok(historyPanel());assert.equal(document.querySelector('dialog'),null);await closeHistory();assert.ok(button('Back to garden'));await click('Back to garden');assert.equal(canvas().beds[0].xCm,50);await click('Undo');assert.equal(canvas().beds[0].xCm,0);
 await switchPage('inspect');assert.equal(document.querySelector('dialog'),null,'closing History must persist across view changes');
});

test('switching garden state in a bed keeps the bed open and preserves draft fields', async () => {
 const updatedBed = { ...garden.beds[0], name: 'Draft herbs' };
 await open({ drafts: [draft('draft-a', 'Spring', { ...garden, beds: [updatedBed] })] });
 await editDraft(); await click('Select fixture bed'); await click('Edit bed'); await click('Settings');
 const header = () => visible('[data-page-header] h1')[0].textContent;
 assert.equal(header(), 'Draft herbs');
 await change(document.getElementById('bed-name'), 'Unapplied name');
 await switchPage('inspect');
 assert.equal(selectedPage(), 'inspect');
 assert.equal(header(), 'Herbs');
 assert.equal(visible('aside[aria-label="Bed summary"]').length, 1);
 assert.equal(button('Add area'), undefined);
 await switchPage('drafts');
 assert.equal(selectedPage(), 'drafts');
 assert.equal(header(), 'Draft herbs');
 assert.equal(document.getElementById('bed-name').value, 'Unapplied name');
 assert.equal(visible('#garden-draft-choice').length, 0);
});

test('a bed without a recorded counterpart stays in context and can return directly to its draft', async () => {
 const newBed = { ...garden.beds[0], id: 'draft-only', name: 'New bed' };
 await open({ drafts: [draft('draft-a', 'Spring', { ...garden, beds: [newBed] })] });
 await editDraft(); await click('Select fixture bed'); await click('Edit bed');
 await switchPage('inspect');
 assert.equal(visible('[data-page-header] h1')[0].textContent, 'New bed');
 assert.match(visible('[data-garden-page="inspect"]')[0].textContent, /not present in this recorded layout/);
 await switchPage('drafts');
 assert.equal(visible('[data-page-header] h1')[0].textContent, 'New bed');
 assert.ok(button('Plan draft'));
});

test('choosing a draft from a recorded bed opens that bed in the selected draft', async () => {
 await open(); await click('Select fixture bed'); await click('Inspect bed');
 await switchPage('drafts');
 assert.ok(visible('#garden-draft-choice')[0]);
 await click('Go to draft');
 assert.equal(visible('[data-page-header] h1')[0].textContent, 'Herbs');
 assert.ok(button('Add area'));
 assert.equal(visible('[data-page-header] h1')[0].nextElementSibling, stateSelector().parentElement);
});

test('opening a different draft bed from Actual state protects unapplied edits in the previous bed', async () => {
 const other = { ...garden.beds[0], id: 'bed-b', name: 'Flowers', xCm: 150 };
 const documentWithBeds = { ...garden, beds: [...garden.beds, other] };
 await open({ drafts: [draft('draft-a', 'Spring', documentWithBeds)], historyEvents: [record('existing', '2026-01-01', documentWithBeds)] });
 await editDraft(); await click('Select fixture bed'); await click('Edit bed'); await click('Settings');
 await change(document.getElementById('bed-name'), 'New herb bed');
 await switchPage('inspect'); await click('Back to garden');
 await act(async () => canvas().onSelect(other.id));
 await click('Inspect bed');
 await switchPage('drafts');
 assert.equal(selectedPage(), 'inspect');
 await click('Save and leave');
 assert.equal(visible('[data-page-header] h1')[0].textContent, other.name);
 assert.equal(f().drafts[0].document.beds[0].name, 'New herb bed');
});
test('switching inspection ends garden resize mode without changing the saved layout',async()=>{
 await open();await editDraft();await click('Select fixture bed');await click('Resize bed');assert.equal(canvas().resizing,true);await switchPage('inspect');await editDraft();assert.equal(canvas().resizing,false);assert.equal(f().draftWrites,undefined);
});
test('preserved draft and correction panels have distinct IDs, help references and focus targets',async()=>{
 await open();await editDraft();await click('Select fixture bed');await click('Edit bed');await click('Settings');await click('Back to garden');await switchPage('inspect');await inspectAction('Correct record');await click('Select fixture bed');await click('Edit bed');await click('Settings');
 const ids=[...document.querySelectorAll('[id]')].map(element=>element.id);assert.equal(new Set(ids).size,ids.length,'hidden editors must not duplicate control IDs');
 const active=visible('[data-garden-page="drafts"]')[0];const panel=active.querySelector('#bed-inspector');assert.ok(panel);assert.equal(document.getElementById(button('Settings').getAttribute('aria-controls')),panel);
 for(const field of panel.querySelectorAll('[aria-describedby]'))for(const id of field.getAttribute('aria-describedby').split(' '))assert.ok(panel.contains(document.getElementById(id)),`Missing local help ${id}`);
});
test('Garden settings changes draft size with existing validation and Undo', async () => {
 await open(); await click('Garden settings');
 assert.equal(button('Garden size'), undefined);
 await click('Hide controls'); await editDraft(); await move(150);
 assert.equal(button('More garden actions'), undefined);
 await click('Select fixture bed');
 assert.ok(button('Garden settings').closest('footer'));
 await click('Garden settings');
 assert.ok(button('Rename garden'));
 await click('Garden size');
 const width = document.getElementById('garden-width');
 assert.equal(width.value, '500');
 await change(width, '200'); await click('Update garden');
 assert.ok(document.querySelector('#garden-settings-panel [role="alert"]').textContent);
 assert.equal(canvas().dimensions.widthCm, 500);
 await change(width, '620'); await click('Update garden');
 assert.equal(document.querySelector('dialog'), null);
 assert.equal(canvas().dimensions.widthCm, 620);
 assert.equal(f().drafts[0].document.dimensions.widthCm, 620);
 assert.equal(f().historyEvents[0].document.dimensions.widthCm, 500);
 await click('Undo');
 assert.equal(canvas().dimensions.widthCm, 500);
});

test('garden toolbar panels replace each other and return focus the same way in both states', async () => {
 await open();
 for (const activityTool of ['Calendar', 'History']) {
   if (activityTool === 'History') await editDraft();
   await click(activityTool);
   const activityButton = button(activityTool);
   const activityPanel = document.getElementById(activityButton.getAttribute('aria-controls'));
   assert.equal(activityPanel.getAttribute('aria-label'), activityTool);
   assert.equal(document.querySelector('dialog'), null);
   await click('Hide controls');
   assert.equal(document.activeElement, activityButton);
   assert.equal(activityButton.getAttribute('aria-pressed'), 'false');
   await click(activityTool);
   await click('Garden settings');
   const settingsButton = button('Garden settings');
   const settingsPanel = document.getElementById(settingsButton.getAttribute('aria-controls'));
   assert.equal(settingsPanel.getAttribute('aria-label'), 'Garden settings');
   assert.equal(visible(`aside[aria-label="${activityTool}"]`).length, 0);
   assert.equal(document.querySelector('dialog'), null);
   assert.ok(canvas());
   await click('Rename garden');
   assert.ok(settingsPanel.querySelector('#garden-identity-name'));
   await click('Back to garden settings');
   await click('Garden settings');
   assert.equal(visible('#garden-settings-panel').length, 0);
   await click('Garden settings'); await click('Hide controls');
   assert.equal(document.activeElement, settingsButton);
   await click('Garden settings'); await click('Summary');
   assert.equal(visible('#garden-settings-panel').length, 0);
   if (activityTool === 'History') await click('Select fixture bed');
   await click(activityTool === 'History' ? 'More bed actions' : 'More');
   assert.ok(document.querySelector('dialog[open]'));
   assert.equal(visible('aside[aria-label="Garden summary"]').length, 0);
   await closeDialog();
   if (activityTool === 'History') await act(async () => canvas().onSelect(null));
 }
 await click('Add bed');
 assert.equal(document.querySelector('dialog'), null);
 assert.ok(visible('#garden-add-bed form')[0]);
 await click('Hide controls');
 assert.equal(document.activeElement, button('Add bed'));
 assert.equal(f().draftWrites, undefined);
});

test('Garden and bed summaries open beside their drawings', async () => {
 const material = { id: 'straw', name: 'Straw', notes: '', version: 1, estimateMode: 'bulk', defaultDepthCm: 5 };
 const mulched = patternArea('single', { lengthCm: 100, mulch: [{ id: 'layer', material }] });
 const planned = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(mulched) }] };
 await open({ drafts: [draft('draft-a', 'Spring', planned)] }); await editDraft(); await click('Summary');
 const summary = button('Summary');
 const gardenRecap = document.getElementById(summary.getAttribute('aria-controls'));
 assert.equal(gardenRecap.getAttribute('aria-label'), 'Garden summary');
 assert.match(gardenRecap.querySelector('section[aria-label="Mulch estimates"]').textContent, /Straw50 L · 2 kg/);
 assert.equal(summary.getAttribute('aria-pressed'), 'true');
 assert.equal(document.querySelector('dialog'), null);
 assert.ok(canvas());
 await click('Summary');
 assert.equal(document.getElementById(gardenRecap.id), null);
 await click('Summary'); await click('Select fixture bed');
 assert.equal(document.getElementById(gardenRecap.id), null);
 await click('Bed summary');
 let toggle = button('Bed summary');
 let panel = document.getElementById(toggle.getAttribute('aria-controls'));
 assert.equal(panel.tagName, 'ASIDE');
 assert.match(panel.querySelector('section[aria-label="Mulch estimates"]').textContent, /Straw · 50 L · 2 kg/);
 assert.ok(panel.classList.contains('editor-calendar-panel'));
 assert.equal(toggle.getAttribute('aria-pressed'), 'true');
 assert.equal(document.querySelector('dialog'), null);
 assert.ok(canvas());
 await click('Bed summary');
 assert.equal(document.getElementById(panel.id), null);
 await click('Edit bed'); await click('Summary');
 toggle = button('Summary');
 panel = document.getElementById(toggle.getAttribute('aria-controls'));
 assert.equal(panel.tagName, 'ASIDE');
 assert.ok(panel.classList.contains('editor-calendar-panel'));
 assert.ok(!panel.classList.contains('absolute'));
 assert.equal(toggle.getAttribute('aria-pressed'), 'true');
 assert.equal(document.querySelector('dialog'), null);
 assert.ok(visible('[data-testid="bed-canvas"]')[0]);
 assert.equal(f().draftWrites, undefined);
});

test('garden Summary estimates compost needs and bin output for the displayed layout', async () => {
  const first = { ...garden.beds[0], widthCm: 200, lengthCm: 250 };
  const second = { ...first, id: 'bed-b', name: 'Beans', xCm: 200 };
  const beds = [first, second];
  const cube = { id: crypto.randomUUID(), name: 'Cube bin', shape: 'cube', sideCm: 40, xCm: -40, yCm: 0 };
  const cylinder = { id: crypto.randomUUID(), name: 'Round bin', shape: 'cylinder', radiusCm: 25, heightCm: 20, xCm: 500, yCm: 0 };
  const fullBin = { ...cube, sideCm: 50, xCm: -50 };
  const fullBins = [fullBin, ...[50, 100].map(yCm => ({ ...fullBin, id: crypto.randomUUID(), yCm }))];
  const layouts = [
    { date: '2026-03-01', beds, composters: fullBins, values: ['300 L (40 kg)', '300 L (40 kg)', '0 L (0 kg)'] },
    { date: '2026-03-02', beds: [first], composters: fullBins.slice(0, 2), values: ['150 L (20 kg)', '200 L (27 kg)', '0 L (0 kg)'] },
    { date: '2026-03-03', beds, values: ['300 L (40 kg)', '0 L (0 kg)', '300 L (40 kg)'] },
    { date: '2026-03-04', beds: [], composters: [fullBin], values: ['0 L (0 kg)', '100 L (13 kg)', '0 L (0 kg)'] },
  ];
  await open({
    drafts: [draft('draft-a', 'Spring', { ...garden, beds, composters: [cube, cylinder] })],
    historyEvents: layouts.map(({ date, beds, composters }) => record(date, date, { ...garden, beds, composters })),
  });

  function expectTotals(values) {
    const section = visible('aside[aria-label="Garden summary"] section[aria-label="Compost"]')[0];
    assert.ok(section);
    assert.deepEqual([...section.querySelectorAll('dt')].map(item => item.textContent),
      ['Needed for a 3 cm layer', 'Estimated compost from bins', 'Additional compost needed']);
    assert.deepEqual([...section.querySelectorAll('dd')].map(item => item.textContent), values);
    assert.match(section.textContent, /One batch per bin at 80% of maximum capacity/);
    assert.match(section.textContent, /Weight estimate based on 4 kg\/m² for a 3 cm layer/);
  }

  await editDraft();
  await click('Summary');
  expectTotals(['300 L (40 kg)', '83 L (11 kg)', '217 L (29 kg)']);
  await click('Select fixture bed');
  await click('Bed summary');
  assert.equal(visible('aside section[aria-label="Compost"]').length, 0);

  await switchPage('inspect');
  for (const { date, values } of layouts) {
    await calendar();
    await change(visible('aside[aria-label="Calendar"] input[type="date"]')[0], date);
    await click('Summary');
    expectTotals(values);
  }
  assert.equal(f().draftWrites, undefined);
});

test('Actual state uses the same summary sidebar and keeps the selected record', async () => {
 const material = { id: 'straw', name: 'Straw', notes: '', version: 1, estimateMode: 'bulk', defaultDepthCm: 5 };
 const documentaryBed = { ...garden.beds[0], mulchPlan: mulchPlan({ areas: [
   mulchArea({ lengthCm: 100, layers: [{ id: 'layer', material, depthCm: 2.5 }] }),
 ] }) };
 const past = record('past', '2026-01-01', { ...garden, beds: [documentaryBed], dimensions: { widthCm: 400, lengthCm: 500 } });
 await open({ historyEvents: [past, record('later', '2026-01-02')] });
 await calendar();
 await change(visible('aside[aria-label="Calendar"] input[type="date"]')[0], past.date);
 await click('Summary');
 const summary = button('Summary');
 const panel = document.getElementById(summary.getAttribute('aria-controls'));
 assert.equal(panel.getAttribute('aria-label'), 'Garden summary');
 assert.ok(panel.classList.contains('editor-calendar-panel'));
 assert.equal(summary.getAttribute('aria-pressed'), 'true');
 assert.equal(document.querySelector('dialog'), null);
 assert.match(panel.textContent, /400 × 500 cm/);
 assert.match(panel.querySelector('section[aria-label="Mulch estimates"]').textContent, /Straw25 L · 1 kg/);
 assert.equal(canvas().readOnly, true);
 assert.equal(canvas().dimensions.widthCm, 400);
 assert.equal(button('Calendar').getAttribute('aria-pressed'), 'false');
 await click('Hide controls');
 assert.equal(document.activeElement, summary);
 assert.equal(document.getElementById(panel.id), null);
 await click('Summary'); await calendar();
 assert.equal(document.getElementById(panel.id), null);
 assert.equal(visible('aside[aria-label="Calendar"] input[type="date"]')[0].value, past.date);
 await click('Summary'); await click('Select fixture bed');
 assert.equal(document.getElementById(panel.id), null);
 await click('Bed summary');
 const bedPanel = document.getElementById(button('Bed summary').getAttribute('aria-controls'));
 assert.match(bedPanel.textContent, /Herbs/);
 assert.match(bedPanel.textContent, /Bed surface/);
 assert.match(bedPanel.querySelector('section[aria-label="Mulch estimates"]').textContent, /Straw · 25 L · 1 kg/);
 assert.equal(document.querySelector('dialog'), null);
 await click('Inspect bed'); await click('Summary');
 assert.ok(document.getElementById(button('Summary').getAttribute('aria-controls')).classList.contains('editor-calendar-panel'));
 assert.equal(f().draftWrites, undefined);
 assert.equal(f().saves.length, 0);
});

test('area focus, selection and edits survive opening History while area resize mode ends',async()=>{
 const doc={...garden,beds:[{...garden.beds[0],areaPlan:{version:5,respectAreaSpacing:false,areas:[{id:'area-a',name:'Lettuce',kind:'rows',purpose:'crop',xCm:0,yCm:0,widthCm:100,lengthCm:100,mulch:[],rowDirection:'length',rowCount:2,rowSpacingCm:40,plantSpacingCm:30,plant:{id:'type-a',name:'Lettuce',familyId:'family-a',familyName:'Vegetables',typeVersion:1,familyVersion:1,plantSpacingCm:30,rowSpacingCm:40}}]}}]};
 await open({drafts:[draft('draft-a','Spring',doc)]});await editDraft();await click('Select fixture bed');await click('Edit bed');await act(async()=>globalThis.__areaCanvas.onSelect('area-a'));await click('Resize area');assert.equal(globalThis.__areaCanvas.resizing,true);
 await click('History');await closeHistory();assert.equal(globalThis.__areaCanvas.resizing,false);assert.equal(globalThis.__areaCanvas.selectedId,'area-a');
 await act(async()=>globalThis.__areaCanvas.onOpenArea({kind:'planting',id:'area-a'}));assert.equal(globalThis.__areaCanvas.cameraCommand.action,'focus');assert.equal(globalThis.__areaCanvas.cameraCommand.targetId,'area-a');assert.equal(f().draftWrites,undefined);
});

test('bed History follows the selected area and leaves the draft canvas editable', async () => {
 const first = patternArea('single', { id: 'first', lengthCm: 100 });
 const second = patternArea('single', { id: 'second', yCm: 100, lengthCm: 100 });
 const layout = { ...garden, beds: [{ ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(first, second) }] };
 first.pattern.plant = { ...first.pattern.plant, id: 'carrot', name: 'Carrot' };
 second.pattern.plant = { ...second.pattern.plant, id: 'pea', name: 'Pea' };
 const work = { bedId: layout.beds[0].id, gardenId: garden.id, draftActivity: true, recordsLayout: false,
   activityType: 'harvest', status: 'completed', completedDate: '2026-03-05', plannedDate: '2026-03-04', version: 1 };
 await open({ drafts: [draft('draft-a', 'Spring', layout)], historyEvents: [record('layout', '2026-01-01', layout)], tasks: [
   { ...work, id: 'first-work', order: 1, title: 'Carrot harvest', areaId: first.id },
   { ...work, id: 'second-work', order: 2, title: 'Pea harvest', areaId: second.id },
 ] });
 await editDraft(); await click('Select fixture bed'); await click('Edit bed'); await click('History');
 assert.ok(!globalThis.__areaCanvas.readOnly);
 const groundRows = [...historyPanel().querySelectorAll('details')];
 assert.match(groundRows[0].querySelector('summary').textContent, /Area 1.*Carrot/);
 assert.match(groundRows[1].querySelector('summary').textContent, /Area 2.*Pea/);
 assert.equal(groundRows[0].open, false);
 await act(async () => groundRows[0].querySelector('summary').click());
 assert.equal(groundRows[0].open, true);
 assert.match(groundRows[0].textContent, /Previous crops.*Recorded mulch/s);
 assert.match(historyPanel().textContent, /Carrot harvest/);
 assert.match(historyPanel().textContent, /Pea harvest/);
 await act(async () => globalThis.__areaCanvas.onSelect(first.id));
 const scope = document.getElementById('bed-history-area');
 assert.equal(scope.value, first.id);
 assert.match(historyPanel().textContent, /Carrot harvest/);
 assert.doesNotMatch(historyPanel().querySelector('section').textContent, /Pea|Area 2/);
 await change(scope, second.id);
 assert.equal(globalThis.__areaCanvas.selectedId, second.id);
 assert.match(historyPanel().textContent, /Pea harvest/);
 assert.doesNotMatch(historyPanel().textContent, /Carrot harvest/);
 await change(scope, '');
 assert.match(historyPanel().textContent, /Carrot harvest/);
 assert.equal(f().draftWrites, undefined);
});

test('garden History follows selection and preserves draft camera and Undo', async () => {
 await open(); await editDraft(); await move(150);
 const writes = f().draftWrites.length;
 await click('History');
 assert.equal(document.getElementById(button('History').getAttribute('aria-controls')), historyPanel());
 assert.equal(button('History').getAttribute('aria-pressed'), 'true');
 assert.ok(button('History').classList.contains('aria-pressed:bg-green-50'));
 assert.ok(button('History').classList.contains('dark:aria-pressed:bg-green-950'));
 assert.match(historyPanel().textContent, /Whole garden/);
 assert.equal(button('Calendar'), undefined);
 await click('Select fixture bed'); await click('Focus bed');
 const command = canvas().cameraCommand;
 assert.match(historyPanel().textContent, /Ground under this draft bed/);
 assert.equal(canvas().readOnly, false);
 assert.equal(canvas().beds[0].xCm, 150);
 await act(async () => canvas().onSelect(null));
 assert.match(historyPanel().textContent, /Whole garden/);
 await closeHistory();
 assert.equal(button('History').getAttribute('aria-pressed'), 'false');
 assert.deepEqual(canvas().cameraCommand, command);
 assert.equal(f().draftWrites.length, writes);
 await click('Undo');
 assert.equal(canvas().beds[0].xCm, 0);
});

test('draft bed crop history follows the proposed ground while completed work follows bed identity', async () => {
 const [herbs] = garden.beds;
 const east = { ...herbs, id: 'east', name: 'East bed', xCm: 150 };
 const layout = (left, right, mulch = []) => {
   const planted = (bed, name, layers) => {
     const area = patternArea('single', { lengthCm: 100, mulch: layers });
     area.pattern.plant = { ...area.pattern.plant, id: name, name, familyName: name === 'Pea' ? 'Legumes' : 'Vegetables' };
     if (name === 'Bean') Object.assign(area.pattern.plant, { cultivarId: 'runner', cultivarName: 'Runner', cultivarVersion: 1 });
     return { ...bed, areaPlan: patternPlan(area) };
   };
   return { ...garden, beds: [planted(herbs, left, []), planted(east, right, mulch)] };
 };
 const harvest = { id: 'harvest', title: 'Herb harvest', completedNotes: 'Left the roots in place', bedId: herbs.id,
   gardenId: garden.id, draftActivity: true, recordsLayout: false, activityType: 'harvest', status: 'completed',
   completedDate: '2026-03-05', plannedDate: '2026-03-04', version: 1, order: 2 };
 const first = record('early', '2026-01-01', layout('Carrot', 'Pea'));
 const latest = record('latest', '2026-03-01', layout('Rosemary', 'Bean', mulchArea().layers));
 await open({ historyEvents: [first, latest], tasks: [harvest,
   { ...harvest, id: 'east-work', title: 'East harvest', bedId: east.id },
   { ...harvest, id: 'pending', title: 'Future care', status: 'planned' },
   { ...harvest, id: 'cancelled', title: 'Cancelled work', status: 'cancelled' },
   { ...harvest, id: 'removed', title: 'Removed record', recordsLayout: true, completionEventId: 'missing' },
   { ...harvest, id: 'linked', title: 'Linked completion', recordsLayout: true, completionEventId: latest.id },
 ] });
 await editDraft(); await click('Select fixture bed'); await click('History');
 assert.match(historyPanel().textContent, /Rosemary.*Carrot/s);
 await move(150);
 const text = historyPanel().textContent;
 assert.match(text, /Bean · Runner.*Pea · Legumes.*Last recorded Jan 1, 2026.*Straw → Wood chips/s);
 assert.match(text, /Herb harvest.*Mar 5, 2026 · Harvest.*Left the roots in place/s);
 assert.doesNotMatch(text, /Rosemary|Carrot|East harvest|Future care|Cancelled work|Removed record/);
 assert.equal(text.match(/Record latest/g)?.length, 1);
});

test('History retries failed snapshots and refreshes after corrections and deletion', async () => {
 await open();
 f().suggestionHistoryLoad = async () => { throw Error('Unavailable'); };
 await editDraft(); await click('History');
 assert.match(historyPanel().textContent, /Could not load recorded layouts/);
 assert.doesNotMatch(historyPanel().textContent, /No garden layout/);
 f().suggestionHistoryLoad = undefined;
 await click('Try again');
 assert.match(historyPanel().textContent, /Record existing/);
 await switchPage('inspect'); await inspectAction('Correct record');
 await click('Save correction'); await change(field('Title'), 'Corrected layout'); await submit();
 await editDraft();
 assert.match(historyPanel().textContent, /Corrected layout/);
 await switchPage('inspect'); await inspectAction('Delete history record'); await submit();
 await editDraft();
 assert.match(historyPanel().textContent, /No garden layout has been recorded yet/);
 assert.doesNotMatch(historyPanel().textContent, /Corrected layout/);
 assert.equal(f().suggestionReads, 4);
});

test('bed History swaps the inspector without a leave prompt and retains incomplete fields', async () => {
 await open(); await editDraft(); await click('Select fixture bed'); await click('Edit bed'); await click('Settings');
 await change(document.getElementById('bed-name'), 'Pending');
 await click('History');
 assert.equal(document.querySelector('dialog'), null);
 assert.equal(visible('#bed-inspector').length, 0);
 await closeHistory();
 assert.equal(document.getElementById('bed-name').value, 'Pending');
 assert.equal(f().draftWrites, undefined);
});

test('reload restores Calendar and Back returns to the named draft underneath it', async () => {
  await open();
  globalThis.__page = { store: { gardens: [garden] } };
  f().currentGarden = garden;
  const mountWorkspace = async () => {
    await act(async () => root.unmount());
    root = createRoot(document.getElementById('root'));
    await act(async () => root.render(h(I18nProvider, { locale: 'en' }, h(GardensWorkspace, { user: { id: 'owner-a' } }))));
  };
  await mountWorkspace();
  await editDraft();
  await click('App menu');
  await click('Calendar');
  await mountWorkspace();
  assert.equal(visible('[data-workspace-screen="calendar"]').length, 1);
  await click('Back to garden');
  assert.equal(selectedPage(), 'drafts');
  assert.equal(canvas().readOnly, false);
  await click('App menu');
  await click('Calendar');
  globalThis.__page.store.gardens = [];
  await mountWorkspace();
  assert.equal(visible('[data-workspace-screen="calendar"]').length, 0);
  assert.ok(button('Create a garden'));
});

test('the signed-in workspace opens recorded Garden and lets the user choose a named draft',async()=>{
 await open();await act(async()=>root.unmount());
 globalThis.__page={store:{gardens:[garden]}};
 f().currentGarden=garden;
 root=createRoot(document.getElementById('root'));
 try {
   await act(async()=>root.render(h(I18nProvider,{locale:'en'},h(GardensWorkspace,{user:{id:'owner-a'}}))));
   assert.equal(selectedPage(),'inspect');assert.equal(canvas().readOnly,true);
   await switchPage('drafts');assert.equal(visible('#garden-draft-choice')[0].value,'draft-a');
   await editDraft();assert.equal(canvas().readOnly,false);
   await click('History');
   const draftHistory = historyPanel();
   await click('App menu'); await click('Help'); await click('Back to previous screen');
   assert.equal(historyPanel(), draftHistory);
   await click('App menu'); await click('Calendar');
   assert.equal(visible('[data-workspace-screen="calendar"]').length, 1);
   await click('Seasonal guidance');
   const calendarScreen = visible('[data-workspace-screen="calendar"]')[0];
   await click('App menu'); await click('Help'); await click('Back to previous screen');
   assert.equal(visible('[data-workspace-screen="calendar"]')[0], calendarScreen);
   assert.equal(button('Seasonal guidance').getAttribute('aria-pressed'), 'true');
   await click('Work');
   await click('Plan activity');
   assert.ok(visible('[data-workspace-screen="draft-planner"]')[0].contains(currentForm()));
   assert.equal(planRows()[0].closest('[data-draft-activity-group]').open, true);
   assert.equal(planDay(planRows()[0], day()).getAttribute('aria-pressed'), 'true');
   await click('Back to work calendar');
   await click('Back to garden'); assert.equal(selectedPage(), 'drafts');
   assert.ok(historyPanel());
   await closeHistory(); await click('Select fixture bed'); await click('Edit bed');
   await click('App menu'); await click('Calendar');
   assert.equal(visible('[data-workspace-screen="calendar"]').length, 1);
   await click('Back to bed');
   assert.equal(visible('[data-page-header] h1')[0].textContent, 'Herbs');
   assert.equal(f().draftWrites,undefined);
 } finally {delete globalThis.__page;}
});

test('the Italian guide finds translated details and keywords without accents', async () => {
 await open({ locale: 'it' });
 await click('Menu dell’app'); await click('Guida');
 const guide = document.querySelector('[data-workspace-screen="help"]');
 assert.equal(document.activeElement.textContent, 'Come usare Myco');
 assert.match(guide.querySelector('section').textContent, /diario dei lavori/);
 await change(document.getElementById('guide-search'), 'PROFONDITA botanica');
 assert.equal(guide.querySelector('[role="status"]').textContent, '1 argomento trovato');
 assert.equal(guide.querySelector('nav button').textContent, 'Consultare e gestire il catalogo');
 await click('Torna alla schermata precedente');
 assert.equal(document.activeElement.getAttribute('aria-label'), 'Menu dell’app');
});

test('bed History scopes completed work and Plan draft defaults new work to that bed', async () => {
 const activity = (id, bedId) => ({ id, gardenId: garden.id, bedId, title: id, notes: '', activityType: 'care',
   plannedDate: day(), completedDate: day(), status: 'completed', draftActivity: true, recordsLayout: false, version: 1, order: 1 });
 await open({ tasks: [activity('This bed', 'bed-a'), activity('Other bed', 'bed-b'), activity('Whole garden', '')] });
 await editDraft(); await click('Select fixture bed'); await click('Edit bed'); await click('History');
 assert.match(historyPanel().textContent, /This bed.*Whole garden/s);
 assert.doesNotMatch(historyPanel().textContent, /Other bed/);
 assert.ok(button('Plan draft').closest('[data-page-header]'));
 await click('Plan draft'); await click('Add activity'); assert.equal(field('Scope').value, 'bed-a');
 assert.match(visible('[data-page-header]')[0].textContent, /Spring · Herbs/);
 assert.equal(Number(!!historyPanel()), 0);
 await change(field('Title'), 'Unsaved activity');
 await click('Back to draft');
 assert.match(document.querySelector('dialog').textContent, /Unsaved changes/);
 await click('Stay');
 assert.equal(field('Title').value, 'Unsaved activity');
 await click('Back to draft');
 await click('Discard and leave');
 assert.equal(!!document.querySelector('dialog'), false);
 assert.equal(visible('form[data-timeline-form]').length, 0);
 assert.equal(visible('[data-page-header] h1')[0].textContent, 'Herbs');
 assert.equal(f().planWrites, undefined);
 assert.ok(historyPanel());
 await closeHistory();
 await click('Plan draft'); await click('Add activity'); assert.equal(field('Scope').value, 'bed-a');
 await choosePlanDate(planRows()[0], day()); await submit();
 assert.equal(visible('[data-workspace-screen="draft-planner"]').length, 0);
 assert.equal(visible('[data-page-header] h1')[0].textContent, 'Herbs');
 assert.equal(Number(!!historyPanel()), 0);
 assert.equal(f().planWrites[0].details.bedId, 'bed-a');
});

test('Actual state bed Calendar scopes the agenda and month grid to the bed and whole garden', async () => {
 const [herbs] = garden.beds;
 const flowers = { ...herbs, id: 'bed-b', name: 'Flowers', xCm: 150 };
 const layout = { ...garden, beds: [herbs, flowers] };
 const today = day();
 const activity = (title, bed) => ({
   id: title, gardenId: garden.id, bedId: bed?.id ?? '', bedName: bed?.name,
   activityType: 'care', plannedDate: today, title, notes: '', status: 'planned', version: 1, order: 1,
 });
 await open({
   tasks: [activity('Herb bed', herbs), { ...activity('Herb area', herbs), areaId: 'area-a' },
     activity('Flower bed', flowers), activity('Whole garden')],
   historyEvents: [{ ...record('herbs', today, layout), kind: 'bed', bedId: herbs.id },
     { ...record('flowers', today, layout), kind: 'bed', bedId: flowers.id }],
 });
 const titles = () => agenda().map(item => item.querySelector('strong').textContent).sort();
 const monthCount = () => visible('[aria-label="Month calendar"] button[aria-current="date"]')[0]
   .getAttribute('aria-label').split(', ', 2).join(', ');
 await calendar();
 assert.equal(monthCount(), `${today}, 6 activities`);
 await click('Filters');
 await change(visible('#timeline-bed')[0], flowers.id);
 assert.deepEqual(titles(), ['Flower bed', 'Record flowers']);
 await click('Select fixture bed'); await click('Inspect bed');
 assert.deepEqual(titles(), ['Herb area', 'Herb bed', 'Record herbs', 'Whole garden']);
 assert.equal(monthCount(), `${today}, 4 activities`);
 assert.equal(visible('#timeline-bed').length, 0);
 await click('Back to garden');
 assert.equal(visible('#timeline-bed')[0].value, flowers.id);
 assert.deepEqual(titles(), ['Flower bed', 'Record flowers']);
 await change(visible('#timeline-bed')[0], '');
 assert.equal(monthCount(), `${today}, 6 activities`);
});

function harvestFixture() {
  const references = adviceReferences();
  references.plant_calendar_entries = [{ ...references.plant_calendar_entries[0], activity: 'harvest' }];
  references.calendar_windows[0] = { ...references.calendar_windows[0], start_month: 12, end_month: 1 };
  const area = patternArea('single', { lengthCm: 100 });
  const plant = area.pattern.plant;
  Object.assign(plant, { cultivarId: 'winter', cultivarName: 'Winter', cultivarVersion: 1 });
  const rows = { ...garden.beds[0], name: 'Crop bed', areaPlan: patternPlan(area) };
  const cover = { ...garden.beds[0], id: 'cover-bed', name: 'Cover bed', xCm: 150, mulchPlan: mulchPlan({ areas: [
    mulchArea({ lengthCm: 100, layers: [{ id: 'living-layer', material: { id: 'living:cultivar:winter', name: 'Type A · Winter',
      plantTypeId: plant.id, cultivarId: plant.cultivarId, categoryCode: 'living', notes: '', version: 1 } }] }),
  ] }) };
  const saved = { ...garden, beds: [rows, cover], location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' } };
  return { saved, references, rows, historyEvents: [record('before', '2026-12-01', garden), record('installed', '2026-12-05', saved)] };
}

test('both calendars show daily harvest guidance with bed scope and future record context', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:00:00Z') });
  const { saved, references, rows, historyEvents } = harvestFixture();
  const uncovered = { ...saved, id: 'other-garden', name: 'Other garden', location: { countryCode: 'IT', regionCode: 'IT-62', displayName: 'Lazio' } };
  const snapshotReads = [];
  globalThis.__page = { store: { gardens: [saved, uncovered] } };
  try {
    await open({ garden: saved, references, historyEvents,
      historyLoad: id => { snapshotReads.push(id); return structuredClone(f().historyEvents.find(event => event.id === id)); },
      tasks: [{ id: 'future-planting', title: 'Plant another crop', gardenId: saved.id, bedId: rows.id, bedName: rows.name,
        activityType: 'planting', plannedDate: '2027-01-03', notes: '', status: 'planned', order: 1, version: 1 }],
    });
    snapshotReads.length = 0;
    await calendar();
    const harvest = () => visible('section[aria-label="In harvest season"]')[0];
    const dateButton = date => visible(`section[aria-label="Month calendar"] button[aria-label^="${date},"]`)[0];
    assert.deepEqual(snapshotReads, ['installed']);
    assert.match(dateButton('2026-12-04').getAttribute('aria-label'), /0 activities$/);
    assert.equal(dateButton('2026-12-05').getAttribute('aria-label'), '2026-12-05, 1 activities');
    assert.doesNotMatch(visible('section[aria-label="Month calendar"]')[0].textContent, /In harvest season|◆/);
    assert.equal(visible('section[aria-label="Activities"]')[0].nextElementSibling, harvest());
    assert.match(harvest().textContent, /Winter.*Crop bed.*Winter.*Living mulch.*Cover bed/);
    await act(async () => dateButton('2026-12-20').focus());
    await act(async () => dateButton('2026-12-20').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })));
    assert.equal(document.activeElement, dateButton('2026-12-21'));
    await act(async () => dateButton('2026-12-21').click());
    assert.match(harvest().textContent, /Based on the Dec 5, 2026 record, assuming these plants are still present/);
    await click('Filters');
    await change(visible('#timeline-bed')[0], 'cover-bed');
    assert.doesNotMatch(dateButton('2026-12-21').getAttribute('aria-label'), /in harvest season/);
    assert.doesNotMatch(harvest().textContent, /Crop bed/);
    await click('Open full calendar');
    const sync = button('Calendar sync');
    assert.ok(sync);
    assert.equal(button('Refresh calendar')?.nextElementSibling, sync);
    assert.match(dateButton('2026-12-21').getAttribute('aria-label'), /2 entries in harvest season$/);
    assert.equal(button('All dates').getAttribute('aria-pressed'), 'true');
    assert.match(visible('section[aria-label="Work agenda"]')[0].textContent, /Plant another crop/);
    await click('Whole month');
    assert.match(harvest().textContent, /Harvest guidance for December 2026/);
    assert.equal(harvest().querySelectorAll('li').length, 2);
    assert.doesNotMatch(document.body.textContent, /Plant another crop/);
    await click('All dates');
    assert.match(harvest().textContent, /Harvest guidance for December 2026/);
    assert.equal(harvest().querySelectorAll('li').length, 2);
    assert.match(document.body.textContent, /Plant another crop/);
    await click('Previous work month');
    assert.equal(harvest(), undefined);
    await click('Next work month');
    await act(async () => dateButton('2026-12-21').click());
    assert.doesNotMatch(harvest().textContent, /Harvest guidance for December 2026/);
    await click('Filters');
    await change(visible('#work-bed')[0], `${saved.id}:cover-bed`);
    await change(visible('#work-type')[0], 'care');
    await change(visible('#work-status')[0], 'completed');
    assert.match(harvest().textContent, /Living mulch.*Cover bed/);
    assert.doesNotMatch(harvest().textContent, /Crop bed/);
    await change(visible('#work-bed')[0], '');
    await click('Next work month');
    await act(async () => dateButton('2027-01-03').click());
    assert.equal(harvest().querySelectorAll('li').length, 2);
    assert.match(harvest().textContent, /Dec 5, 2026 record/);
    f().historyEvents[1] = { ...f().historyEvents[1], eventVersion: 2, document: documentOf({ ...saved, beds: [rows] }) };
    await click('Refresh calendar');
    assert.equal(harvest().querySelectorAll('li').length, 1);
    assert.doesNotMatch(harvest().textContent, /Living mulch/);
    f().historyEvents.push({ ...record('other-record', '2026-12-06', uncovered), gardenId: uncovered.id });
    await change(visible('#work-gardens')[0], 'all');
    assert.equal(harvest().querySelectorAll('li').length, 1);
    assert.match(harvest().textContent, /Regional harvest guidance is unavailable for Other garden/);
    await change(visible('#work-gardens')[0], 'selected');
    const gardens = visible('fieldset').find(fieldset => fieldset.querySelector('legend')?.textContent === 'Choose gardens');
    const [current, other] = gardens.querySelectorAll('input[type="checkbox"]');
    await act(async () => other.click());
    await act(async () => current.click());
    assert.equal(harvest().querySelectorAll('li').length, 0);
    assert.doesNotMatch(dateButton('2027-01-03').getAttribute('aria-label'), /in harvest season/);
    assert.ok([...visible('#work-bed')[0].options].some(option => option.value === `${uncovered.id}:cover-bed`));
  } finally {
    delete globalThis.__page;
  }
});

test('Italian harvest guidance works in the compact calendar and recovers when reference data becomes available', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:00:00Z') });
  const width = window.innerWidth;
  window.innerWidth = 390;
  t.after(() => { window.innerWidth = width; });
  const { saved, references, historyEvents } = harvestFixture();
  const snapshotReads = [];
  let canLoad = false;
  await open({ garden: saved, historyEvents, locale: 'it',
    historyLoad: id => { snapshotReads.push(id); return structuredClone(f().historyEvents.find(event => event.id === id)); },
    referenceLoad: async () => {
      if (!canLoad) throw Error('Fixture reference failure');
      return references;
    },
  });
  snapshotReads.length = 0;
  await click('Calendario');
  assert.equal(button('Inizio').nextElementSibling, button('Oggi'));
  assert.deepEqual(snapshotReads, ['installed']);
  assert.match(visible('aside[aria-label="Calendario"]')[0].textContent, /Alcune indicazioni sulla raccolta non sono state caricate/);
  assert.equal(visible('section[aria-label="Calendario del mese"]').length, 1);
  canLoad = true;
  await click('Aggiorna calendario');
  assert.match(visible('section[aria-label="In stagione di raccolta"]')[0].textContent, /Pacciamatura viva/);
  assert.doesNotMatch(visible('section[aria-label="Calendario del mese"]')[0].textContent, /In stagione di raccolta|◆/);
  assert.equal(button('Mostra il mese'), undefined);
});

test('garden and bed bottom toolbars keep inspection and garden settings in order', async () => {
 await open(); await editDraft();
 const labels = name => visible(`nav[aria-label="${name}"] button`).map(control =>
   control.getAttribute('aria-label') ?? control.textContent.trim());
 assert.deepEqual(labels('Garden tools'), ['Summary', 'Advice', 'History', 'Garden settings']);
 await click('Select fixture bed'); await click('Edit bed');
 assert.deepEqual(labels('Bed tools'), ['Summary', 'History', 'Suggestions']);
});

test('garden and bed headers have separate controls for choosing and managing drafts', async () => {
 await open({drafts:[draft(), draft('draft-b', 'Summer')]});
 assert.equal(button('Draft actions'), undefined);
 await editDraft();
 const plan = () => button('Plan draft');
 const group = () => [...plan().parentElement.querySelectorAll('button')];
 const gardenStyle = plan().className;
 assert.match(gardenStyle, /\bh-11\b/);
 assert.equal(group()[0], plan());
 assert.equal(group()[1], button('Draft actions'));
 assert.equal(group()[2], button('Choose draft'));
 assert.equal(button('Draft activities'), undefined);
 assert.ok(group().includes(button('App menu')));
 const draftActionsButton = button('Draft actions');
 draftActionsButton.focus();
 await click('Draft actions');
 assert.equal(visible('#garden-draft-choice').length, 0);
 assert.ok(canvas());
 assert.ok(button('Rename draft'));
 await closeDialog();
 assert.equal(document.activeElement, draftActionsButton);
 await click('Select fixture bed'); await click('More bed actions');
 assert.ok(button('Copy bed'));
 assert.ok(button('Delete bed'));
 assert.equal(button('Draft actions'), undefined);
 await closeDialog(); await click('Edit bed');
 assert.equal(plan().className, gardenStyle);
 assert.equal(group()[0], plan());
 assert.equal(group()[1], button('Draft actions'));
 assert.equal(group()[2], button('Choose draft'));
 assert.equal(button('Draft activities'), undefined);
 assert.ok(group().includes(button('App menu')));
 await click('Draft actions');
 assert.equal(visible('#garden-draft-choice').length, 0);
 assert.ok(button('Rename draft'));
 await closeDialog();
 assert.equal(visible('[data-page-header] h1')[0].textContent, 'Herbs');
 await click('Choose draft');
 assert.equal(visible('#garden-draft-heading')[0].textContent, 'Choose draft');
 assert.equal(button('Rename draft'), undefined);
 await change(visible('#garden-draft-choice')[0], 'draft-b');
 await click('Go to draft');
 assert.equal(visible('[data-page-header] h1')[0].textContent, 'Herbs');
 await draftAction('Rename draft');
 assert.equal(field('Draft name').value, 'Summer');
});

test('closing History while a read is pending leaves the draft editable and caches the result', async () => {
 await open(); await editDraft();
 let release;
 f().suggestionHistoryLoad = () => new Promise(resolve => { release = resolve; });
 await click('History');
 assert.ok(historyPanel().querySelector('[role="status"]'));
 await closeHistory();
 await act(async () => release(f().historyEvents));
 assert.equal(canvas().readOnly, false);
 assert.equal(historyPanel(), undefined);
 await click('History');
 assert.match(historyPanel().textContent, /Record existing/);
 assert.equal(f().suggestionReads, 1);
});

test('identical reviewed activities receive separate IDs', async () => {
 await open(); await editDraft();
 await plan(); await plan();
 assert.equal(f().tasks.length, 2);
 assert.notEqual(f().tasks[0].id, f().tasks[1].id);
});

test('Garden More leaves recorded-date copy in the calendar and keeps record actions', async () => {
 await open();
 await click('More');
 const menu = document.querySelector('dialog[open]');
 assert.doesNotMatch(menu.textContent, /Recorded on/);
 assert.ok(button('Correct record'));
 await closeDialog(); await calendar();
 const panel = visible('aside[aria-label="Calendar"]')[0];
 assert.match(panel.textContent, /Recorded on 2026-01-01/);
 assert.doesNotMatch(panel.textContent, /More|Close calendar/);
});

test('garden and bed camera toolbars use the same visible controls and route to the selected canvas', async () => {
 await open(); await editDraft(); await click('Select fixture bed');
 const controls = name => visible(`nav[aria-label="${name}"] button`).map(control => {
   assert.ok(control.querySelector('svg[aria-hidden="true"]'));
   assert.equal(control.textContent, '');
   assert.equal(control.nextElementSibling.textContent.trim(), control.getAttribute('aria-label'));
   return control.getAttribute('aria-label');
 });
 assert.deepEqual(controls('Garden view'), ['Zoom in', 'Zoom out', 'Fit garden', 'Focus bed', 'Pan view']);
 await click('Fit garden');
 assert.equal(canvas().cameraCommand.action, 'fit');
 await click('Edit bed');
 assert.deepEqual(controls('Bed view'), ['Zoom in', 'Zoom out', 'Fit bed', 'Focus area', 'Pan view']);
 await click('Zoom in'); assert.equal(globalThis.__areaCanvas.cameraCommand.action,'zoom-in');
 await click('Fit bed'); assert.equal(globalThis.__areaCanvas.cameraCommand.action,'fit');
});

test('entering Drafts requires an explicit selection and filters by the original creator', async () => {
 const collaborator={...draft('draft-b','Summer'),createdBy:'editor-b',creatorLabel:'Alex',createdAt:'2026-11-26T12:00:00Z'};
 const newest={...draft('draft-c','Winter'),createdAt:'2026-11-14T12:00:00Z',updatedAt:'2026-11-14'};
 // Spring is edited after Winter was created. Recent edits must leave Winter as the default.
 await open({drafts:[draft(),collaborator,newest]});await editDraft();await move(75);
 await switchPage('inspect');await switchPage('drafts');
 const author=document.getElementById('garden-draft-author');
 const choice=()=>document.getElementById('garden-draft-choice');
 assert.equal(author.value,'owner-a');assert.equal(choice().value,'draft-c');
 assert.equal(button('Choose draft'),undefined);assert.equal(visible('[data-page-header] h1')[0].textContent,'Garden');
 assert.deepEqual([...choice().options].map(option=>option.value),['','draft-c','draft-a']);
 assert.equal(choice().selectedOptions[0].textContent,`Winter · You · ${formatDate(newest.createdAt)}`);
 assert.equal(button('Go to draft').disabled,false);
 assert.equal(canvas(),undefined);
 assert.ok(visible('[aria-labelledby="garden-draft-heading"] p').some(item=>item.textContent===`Created by You · ${formatDate(newest.createdAt)}`));
 await change(author,'all');
 assert.deepEqual([...choice().options].map(option=>option.value),['','draft-b','draft-c','draft-a']);
 assert.match(choice().textContent,/Summer · Alex/);
 await change(author,'editor-b');assert.equal(choice().value,'');await change(choice(),'draft-b');
 assert.equal(canvas(),undefined);
 assert.ok(visible('[aria-labelledby="garden-draft-heading"] p').some(item=>item.textContent===`Created by Alex · ${formatDate(collaborator.createdAt)}`));
 await click('Go to draft');assert.equal(canvas().beds[0].xCm,0);
 await draftAction('Rename draft');
 assert.equal(field('Draft name').value,'Summer');
 await closeDialog();
 await switchPage('inspect');await editDraft();assert.equal(canvas().beds[0].xCm,75);
});

test('recorded bed opens area details from the canvas in the shared inspector', async () => {
 const plant={id:'lettuce',name:'Lettuce',typeVersion:1,familyId:'leaf',familyName:'Leaf',familyVersion:1,plantSpacingCm:15,rowSpacingCm:25};
 const rows={id:'rows',name:'Rows',xCm:0,yCm:0,widthCm:100,lengthCm:50,kind:'rows',purpose:'crop',rowDirection:'width',
   rowSpacingCm:25,plantSpacingCm:15,rowCount:1,plant,mulch:[]};
 const broadcast={id:'seeds',name:'Seed',xCm:0,yCm:50,widthCm:100,lengthCm:50,kind:'broadcast',purpose:'crop',
   density:13.2,densityUnit:'g_m2',sowing:{kind:'crop',plant},mulch:[]};
 const bed={...garden.beds[0],areaPlan:{version:5,respectAreaSpacing:false,areas:[rows,broadcast]}};
 await open({historyEvents:[record('layout','2026-01-01',{...garden,beds:[bed]})]});
 await click('Select fixture bed');await click('Inspect bed');
 const inspector=()=>visible('aside#bed-inspector')[0];
 assert.equal(inspector().getAttribute('aria-label'), 'Bed summary');
 assert.match(inspector().className, /^hidden .*lg:static lg:flex/);
 assert.equal(globalThis.__areaCanvas.selectedId, null);
 assert.equal(visible('#recorded-bed-area').length, 0);
 await click('Summary');
 assert.match(inspector().className, /^flex /);
 await act(async () => globalThis.__areaCanvas.onSelect(rows.id));
 const details = inspector();
 assert.equal(details.getAttribute('aria-label'), 'Area details');
 assert.equal(document.querySelector('dialog'), null);
 assert.match(details.textContent,/Plant rows/);assert.match(details.textContent,/Lettuce/);
 assert.match(details.textContent,/Along bed width/);assert.match(details.textContent,/15 cm/);
 await click('Hide controls');
 assert.equal(document.getElementById('bed-inspector').hidden, true);
 assert.equal(globalThis.__areaCanvas.selectedId, rows.id);
 assert.equal(document.activeElement.id, 'bed-area-canvas');
 await act(async () => globalThis.__areaCanvas.onSelect(rows.id));
 assert.match(inspector().className, /^flex /);
 await act(async () => globalThis.__areaCanvas.onSelect(broadcast.id));
 assert.equal(globalThis.__areaCanvas.selectedId,'seeds');
 assert.match(details.textContent,/Broadcast sowing/);assert.match(details.textContent,/13\.2 g\/m²/);assert.match(details.textContent,/7 g/);
 await act(async () => globalThis.__areaCanvas.onSelect(null));
 assert.equal(inspector().getAttribute('aria-label'), 'Bed summary');
 assert.equal(globalThis.__areaCanvas.selectedId, null);
 await click('More');assert.equal(button('Open drafts'),undefined);assert.equal(f().draftWrites,undefined);
});

test('Actual state area details replace Calendar and keep the recorded or planned version on screen', async () => {
 const area = patternArea('single', { lengthCm: 100 });
 const layout = rowSpacingCm => ({ ...garden,
   beds: [{ ...garden.beds[0], areaPlan: patternPlan({ ...area, rowSpacingCm }) }] });
 const task = { id: 'planned', gardenId: garden.id, bedId: garden.beds[0].id, activityType: 'planting',
   plannedDate: day(), title: 'Planned bed', notes: '', order: 1, version: 1, status: 'planned', hasSnapshot: true,
   plannedSnapshot: documentOf(layout(30)) };
 const areaTask = { ...task, id: 'scoped', title: 'Planned area', areaId: area.id, plannedSnapshot: documentOf(layout(35)) };
 const past = record('past', '2026-01-01', layout(25));
 await open({ historyEvents: [past, record('current', '2026-01-02', layout(40))], tasks: [task, areaTask] });
 const calendarPanel = () => visible('aside[aria-label="Calendar"]')[0];
 const selectArea = (id, activate) => act(async () => globalThis.__areaCanvas.onSelect(id, activate));
 const details = () => visible('aside[aria-label="Area details"]')[0];
 const openEntry = title => act(async () => agenda().find(item => item.querySelector('strong').textContent === title).click());
 const activityDate = () => calendarPanel().querySelector('input[type=date]');

 await click('Select fixture bed'); await click('Inspect bed'); await calendar();
 assert.equal(globalThis.__areaCanvas.selectedId, null);
 assert.equal(details(), undefined);
 await selectArea(area.id, false);
 assert.ok(calendarPanel());
 assert.equal(details(), undefined);
 await selectArea(area.id, true);
 assert.equal(calendarPanel(), undefined);
 assert.match(details().textContent, /Saved row spacing40 cm/);
 await calendar(); await closeCalendar();
 assert.match(details().textContent, /Saved row spacing40 cm/);

 await calendar();
 await change(activityDate(), past.date);
 assert.equal(globalThis.__areaCanvas.selectedId, null);
 await selectArea(area.id);
 assert.equal(calendarPanel(), undefined);
 assert.match(details().textContent, /Saved row spacing25 cm/);
 await calendar();
 assert.equal(activityDate().value, past.date);
 await click('Today');
 await openEntry(task.title);
 assert.equal(visible('[data-page-header] h1')[0].textContent, 'Herbs');
 assert.equal(globalThis.__areaCanvas.selectedId, null);
 await click('Edit planned activity');
 await change(field('Title'), 'Unsaved activity title');
 await selectArea(area.id);
 assert.equal(field('Title').value, 'Unsaved activity title');
 assert.equal(details(), undefined);
 await click('Cancel');
 await selectArea(area.id);
 assert.equal(calendarPanel(), undefined);
 assert.equal(visible('[data-inspection-kind]')[0].dataset.inspectionKind, 'planned');
 assert.match(details().textContent, /Saved row spacing30 cm/);
 await calendar();
 await openEntry(areaTask.title);
 assert.equal(globalThis.__areaCanvas.selectedId, area.id);
 assert.equal(details(), undefined);
 await selectArea(area.id);
 assert.equal(calendarPanel(), undefined);
 assert.match(details().textContent, /Saved row spacing35 cm/);
 assert.deepEqual(f().tasks, [task, areaTask]);
 assert.equal(f().draftWrites, undefined);
 assert.equal(f().planWrites, undefined);
 assert.equal(f().saves.length, 0);
});

test('recorded legacy beds show planting and mulch areas in the same read-only panel', async () => {
 const rows = areaV2({ lengthCm: 100, rowCount: 2 });
 const cover = mulchArea({ lengthCm: 100 });
 const bed = { ...garden.beds[0], plantingPlan: planV5({ areas: [rows] }), mulchPlan: mulchPlan({ areas: [cover] }) };
 await open({ historyEvents: [record('legacy', '2026-01-01', { ...garden, beds: [bed] })] });
 await click('Select fixture bed'); await click('Inspect bed'); await calendar();
 const canvas = () => globalThis.__editorCanvas;
 const details = () => visible('aside[aria-label="Area details"]')[0];
 assert.equal(canvas().readOnly, true);
 assert.equal(canvas().keyboardSelection, true);
 assert.equal(canvas().selectedId, null);
 await act(async () => canvas().onSelect(rows.id));
 assert.equal(visible('aside[aria-label="Calendar"]').length, 0);
 assert.match(details().textContent, /Plant rows/);
 await click('Mulch');
 assert.equal(details(), undefined);
 await calendar();
 assert.equal(canvas().mulch.selectedId, null);
 await act(async () => canvas().mulch.onSelect(cover.id));
 assert.equal(visible('aside[aria-label="Calendar"]').length, 0);
 assert.equal(canvas().mulch.selectedId, cover.id);
 assert.match(details().textContent, /Cover.*Straw.*Wood chips/);
 assert.equal(f().saves.length, 0);
});

test('garden calendar keeps the month grid open and offers record navigation', async () => {
 await open();await calendar();
 const grid = visible('aside[aria-label="Calendar"] [aria-label="Month calendar"]')[0];
 assert.ok(grid);
 assert.ok(grid.contains(button('Previous record')));
 assert.ok(grid.contains(button('Next record')));
 assert.equal(button('Hide month grid'), undefined);
 assert.equal(button('Show month grid'), undefined);
});

test('garden calendar marks the first completed activity and identifies the selected version', async t => {
 t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-02-05T12:00:00Z') });
 const first = record('first', '2026-01-02');
 const second = { ...record('second', first.date), order: 2 };
 const latest = record('latest', '2026-02-03');
 const layoutOnly = { ...record('setup', '2026-01-01'), layoutOnly: true };
 const task = { id: 'later-plan', gardenId: garden.id, bedId: '', activityType: 'care', plannedDate: first.date,
   title: 'Water the garden', notes: '', version: 1, order: 1, status: 'planned', hasSnapshot: true, plannedSnapshot: documentOf(garden) };
 await open({ historyEvents: [second, layoutOnly, latest, first], tasks: [task, { ...task, id: 'old-plan', plannedDate: layoutOnly.date }] });
 await calendar();
 const version = visible('section[aria-label="Selected version"]')[0];
 const date = visible('aside input[type="date"]')[0];
 const historyJump = () => button('Start');
 const monthDay = day => visible(`aside button[aria-label^="${day},"]`)[0];
 const row = title => agenda().find(item => item.querySelector('strong').textContent === title);
 assert.match(version.textContent, /Record latest.*Recorded on 2026-02-03/);
 assert.ok(version.compareDocumentPosition(date) & window.Node.DOCUMENT_POSITION_FOLLOWING);
 assert.equal(historyJump().nextElementSibling, button('Today'));
 await click('Filters');
 const status = visible('#timeline-status')[0];
 await change(status, 'cancelled');
 await act(async () => historyJump().click());
 assert.equal(date.value, first.date);
 assert.equal(monthDay(first.date).getAttribute('aria-pressed'), 'true');
 assert.match(monthDay(first.date).getAttribute('aria-label'), /First activity · Jan 2, 2026/);
 assert.equal(agenda().length, 0);
 assert.match(version.textContent, /Record first/);
 await click('Next record');
 assert.match(version.textContent, /Record second/);
 assert.equal(date.value, first.date);
 await click('Next record');
 assert.equal(date.value, latest.date);
 assert.equal(button('Next record').disabled, true);
 await click('Previous record');
 assert.match(version.textContent, /Record second/);
 await change(status, '');
 assert.equal(row(second.title).getAttribute('aria-current'), 'true');
 await act(async () => row(first.title).click());
 assert.match(version.textContent, /Record first/);
 assert.equal(row(first.title).getAttribute('aria-current'), 'true');
 assert.match(row(first.title).textContent, /Completed.*Selected/);
 assert.equal(row(second.title).hasAttribute('aria-current'), false);
 await click('Back to day view');
 assert.match(version.textContent, /Record second/);
 assert.equal(date.value, first.date);
 assert.equal(document.activeElement, version.querySelector('h3'));
 assert.equal(button('Back to day view'), undefined);
 await act(async () => row(task.title).click());
 assert.match(version.textContent, /Water the garden.*Planned · 2026-01-02/);
 assert.equal(row(task.title).getAttribute('aria-current'), 'true');
 assert.equal(date.value, first.date);
 assert.equal(monthDay(first.date).getAttribute('aria-pressed'), 'true');
 await click('Today');
 assert.equal(date.value, day());
 assert.match(version.textContent, /Record latest/);
 await change(date, '2025-12-31');
 assert.match(version.textContent, /No completed garden state/);
 assert.ok(historyJump());
});

test('garden calendar distinguishes an empty activity history from an available layout', async () => {
 await open({ historyEvents: [{ ...record('setup', '2026-01-01'), layoutOnly: true }] });
 await calendar();
 assert.match(visible('section[aria-label="Selected version"]')[0].textContent, /Garden layout/);
 assert.match(visible('aside[aria-label="Calendar"]')[0].textContent, /No completed activities yet/);
});

test('the draft garden header shows its name and original creation date after renaming', async () => {
 await open();
 await editDraft();
 const subtitle = () => visible('[data-page-header] h1 span').at(-1).textContent;
 const created = new Date(f().drafts[0].createdAt).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' });
 assert.equal(subtitle(), `Draft · Created ${created} · Spring`);
 await draftAction('Rename draft');
 await change(field('Draft name'), 'Updated spring');
 await submit();
 assert.equal(subtitle(), `Draft · Created ${created} · Updated spring`);
});

test('a failed draft list can be retried while the seedbed is still loading', async () => {
  let releaseSeedbed;
  const seedbed = new Promise(resolve => { releaseSeedbed = resolve; });
  try {
    await open({ seedbedLoad: () => seedbed, draftListLoad: async () => { throw Error('Could not load drafts'); } });
    await switchPage('drafts');
    const chooser = () => visible('section[aria-labelledby="garden-draft-heading"]')[0];
    assert.match(chooser().querySelector('[role="alert"]').textContent, /Could not load drafts/);
    assert.doesNotMatch(chooser().textContent, /Loading drafts/);
    f().draftListLoad = undefined;
    await click('Try again');
    assert.equal(document.getElementById('garden-draft-choice').value, 'draft-a');
    assert.equal(chooser().querySelector('[role="alert"]'), null);
    await click('Go to draft');
    assert.match(visible('h1')[0].textContent, /^Spring/);
    assert.equal(chooser(), undefined);
  } finally {
    await act(async () => releaseSeedbed());
  }
});

test('the selector has no default draft when the signed-in user owns none', async () => {
 await open({drafts:[{...draft(),createdBy:'editor-b',creatorLabel:'Alex'}]});
 await switchPage('drafts');
 assert.equal(document.getElementById('garden-draft-author').value,'owner-a');
 assert.equal(visible('#garden-draft-choice').length,0);
 assert.equal(button('Go to draft').disabled,true);
 await change(document.getElementById('garden-draft-author'),'all');
 assert.equal(visible('#garden-draft-choice')[0].value,'');
});

test('draft review schedules area planting and mulch on independently chosen dates', async () => {
  const crop = patternArea('single');
  const bed = { ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(crop) };
  await open({
    drafts: [draft('draft-a', 'Spring', { ...garden, beds: [bed] })],
    activityProposals: ['planting', 'mulch'].map(type => ({ type, bedId: bed.id, areaId: crop.id,
      changes: [{ facet: type === 'planting' ? 'crop' : 'mulch', bed: bed.id, area: crop.id, after: {} }] })),
  });
  await editDraft();
  await click('Plan draft');
  const [planting, mulch] = planRows();
  assert.ok(planting.querySelector('details[open] > section[aria-label="Month calendar"]'));
  assert.equal(planting.querySelector('input[type=date]'), null);
  assert.ok(planCalendar(mulch));
  assert.equal(planCalendar(mulch).querySelector('[aria-pressed="true"]'), null);
  const removeButtons = [...currentForm().querySelectorAll('fieldset button')]
    .filter(button => button.textContent === 'Remove from schedule');
  assert.equal(removeButtons.length, 2);
  for (const remove of removeButtons) {
    assert.ok(remove.classList.contains('bg-red-700'));
    assert.ok(remove.parentElement.classList.contains('justify-end'));
    assert.ok(remove.classList.contains('w-auto'));
  }
  assert.ok(button('Cancel').classList.contains('bg-red-700'));
  assert.equal(planting.querySelector('legend').textContent, 'Planting · Area 1');
  assert.equal(mulch.querySelector('legend').textContent, 'Mulch · Area 1');
  await choosePlanDate(planting, '2027-04-03');
  await choosePlanDate(mulch, '2027-04-04');
  await submit();
  assert.deepEqual(f().tasks.map(task => [task.activityType, task.areaId, task.plannedDate]),
    [['planting', crop.id, '2027-04-03'], ['mulch', crop.id, '2027-04-04']]);
  assert.deepEqual(f().tasks.map(task => task.title), ['Planting · Area 1', 'Mulch · Area 1']);
  await switchPage('inspect'); await calendar();
  await change(visible('aside input[type=date]')[0], '2027-04-03');
  assert.match(agenda()[0].textContent, /Herbs · Area 1/);
  await change(visible('aside input[type=date]')[0], '2027-04-04');
  assert.match(agenda()[0].textContent, /Mulch/);
});

test('Plan shortens existing default titles and preserves custom titles containing the bed name', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const area = patternArea('single', { lengthCm: 100 });
  const bed = { ...garden.beds[0], areaPlan: patternPlan(area) };
  const scoped = { bedId: bed.id, areaId: area.id, notes: '', plannedDate: '2026-03-15' };
  const key = `myco-draft-plan:${JSON.stringify(['owner-a', garden.id, 'draft-a'])}`;
  window.localStorage.setItem(key, JSON.stringify([{
    ...scoped, id: 'legacy-draft', activityType: 'planting',
    activityKey: JSON.stringify(['planting', bed.id, area.id, null, null]),
    title: 'Planting · Herbs · Area 1',
  }, {
    ...scoped, id: 'custom-draft', activityType: 'other', title: 'Water gently · Herbs · Area 1',
  }]));
  await open({
    drafts: [draft('draft-a', 'Spring', { ...garden, beds: [bed] })],
    activityProposals: [
      { type: 'planting', bedId: bed.id, areaId: area.id },
      { type: 'layout', bedId: bed.id, areaId: area.id },
    ],
    tasks: [{
      ...scoped, id: 'legacy-task', gardenId: garden.id, sourceDraftId: 'draft-a', activityType: 'mulch',
      status: 'planned', title: 'Mulch · Herbs · Area 1', version: 1, order: 1,
    }, {
      ...scoped, id: 'legacy-preparation', gardenId: garden.id, sourceDraftId: 'draft-a', activityType: 'prepare_ground',
      status: 'planned', title: 'Prepare ground · Area 1', version: 1, order: 2,
    }],
  });
  await editDraft();
  await click('Plan draft');
  assert.equal(document.querySelector('#legacy-draft legend').textContent, 'Planting · Area 1');
  assert.equal(document.querySelector('#custom-draft legend').textContent, 'Water gently · Herbs · Area 1');
  assert.equal(activityRow('Layout work').querySelector('legend').textContent, 'Layout work');
  assert.equal(document.querySelector('#legacy-preparation h4').textContent, 'Prepare ground');
  const preparationEntry = rowButton(draftCalendar(), 'Prepare ground');
  assert.equal(preparationEntry.textContent, 'Prepare ground');
  assert.equal(document.getElementById(preparationEntry.getAttribute('aria-describedby')).textContent, 'Herbs · Area 1');
  assert.equal(document.querySelector('#legacy-task h4').textContent, 'Mulch · Area 1');
  assert.equal(f().tasks[0].title, 'Mulch · Herbs · Area 1');
});

test('both calendars shorten previously scheduled default titles and show location separately', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  globalThis.__page = { store: { gardens: [fixture.garden] } };
  t.after(() => { delete globalThis.__page; });
  const titles = ['Prepare ground · Area 1', 'Layout work · Herbs · Area 1',
    'Transplant · Type A · Herbs · Area 1', 'Water gently · Herbs · Area 1'];
  const types = ['prepare_ground', 'layout', 'transplant', 'care'];
  await open({ ...fixture, tasks: titles.map((title, index) => ({
    id: `legacy-${index}`, title, gardenId: garden.id, sourceDraftId: 'draft-a', bedId: fixture.bed.id, bedName: fixture.bed.name,
    areaId: fixture.area.id, areaNumber: 1, activityType: types[index], plannedDate: day(), notes: '', status: 'planned', version: 1, order: index + 1,
    ...(index === 2 ? { seedbedPlan: [{ plant: fixture.plant, planned: 1, buffer: 0, sources: [] }] } : {}),
  })) });
  const expected = ['Prepare ground', 'Layout work', 'Transplant · Type A · Area 1', titles[3]];
  await calendar();
  assert.deepEqual(agenda().map(item => item.querySelector('strong').textContent), expected);
  await click('Open full calendar');
  const articles = visible('section[aria-label="Work agenda"] li > h3');
  assert.deepEqual(articles.map(node => node.textContent), [...expected, 'Record existing'], visible('section[aria-label="Work agenda"]')[0]?.textContent);
  assert.match(articles[0].closest('li').textContent, /Garden · Herbs · Area 1/);
  assert.deepEqual(f().tasks.map(task => task.title), titles);
});

test('Garden Advice opens a single reviewed activity and schedules a chosen day from the lunar calendar', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-06-17T10:00:00Z') });
  const area = patternArea('single', { lengthCm: 100 });
  const doc = { ...garden, location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' },
    beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
  const proposal = { type: 'planting', bedId: doc.beds[0].id, areaId: area.id, changes: [
    { facet: 'crop', bed: doc.beds[0].id, area: area.id, before: null, after: { pattern: area.pattern } },
  ] };
  await open({ garden: doc, drafts: [draft('draft-a', 'Spring', doc)], references: adviceReferences(),
    activityProposals: [proposal, { type: 'layout', bedId: doc.beds[0].id, changes: [
      { facet: 'bed', bed: doc.beds[0].id, area: null, before: null, after: doc.beds[0] },
    ] }] });
  await editDraft();
  await click('Advice');
  const panel = () => visible('#garden-advice')[0];
  assert.match(panel().textContent, /Direct planting · Type A/);
  assert.match(panel().textContent, /Regional window/);
  assert.match(panel().textContent, /planned layout work/);

  await click('Plan activity');
  assert.equal(planRows().length, 1, 'opening from Advice scopes Plan to this item');
  assert.equal(planRows()[0].closest('[data-draft-activity-group]').open, true);
  assert.equal(currentForm().querySelector('input[type=date]'), null);
  const monthCalendar = currentForm().querySelector('details[open] > section[aria-label="Month calendar"]');
  assert.ok(monthCalendar, 'the calendar opens immediately');
  assert.equal(monthCalendar.querySelector('[aria-pressed="true"]'), null, 'the recommendation waits for a choice');
  await submit();
  assert.match(currentForm().textContent, /Choose a date on the calendar/);
  const selectedPhase = () => currentForm().querySelector('p[aria-live="polite"]').textContent;
  assert.equal(selectedPhase(), '');
  const regional = currentForm().querySelector('button[aria-label*="Regional window"][aria-label*="Full moon"]');
  assert.ok(regional, 'the Rome full moon date is visible within the regional window');
  await act(async () => {
    regional.focus();
    regional.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
  });
  assert.match(document.activeElement.getAttribute('aria-label'), /Jun 29.*Possible days/);
  await act(async () => document.activeElement.click());
  assert.equal(selectedPhase(), 'Moon phase · Waxing gibbous');
  const recommended = [...currentForm().querySelectorAll('button')].find(item => item.textContent === 'Use suggested date · Jun 21, 2026');
  assert.equal(recommended?.disabled, false);
  await act(async () => recommended.click());
  assert.equal(recommended.disabled, true);
  assert.match(currentForm().textContent, /Selected date · Jun 21, 2026/);
  assert.equal(selectedPhase(), 'Moon phase · First quarter');
  await act(async () => regional.click());
  assert.equal(recommended.disabled, false);
  assert.equal(regional.getAttribute('aria-pressed'), 'true', 'calendar days outside the preferred phase remain selectable');
  assert.equal(selectedPhase(), 'Moon phase · Full moon');
  await submit();
  assert.equal(f().planWrites[0].details.plannedDate, '2026-06-30');
  assert.equal(f().planWrites[0].details.areaId, area.id);
  assert.match(panel().textContent, /No unscheduled planting/);
});

test('bed Advice updates Upcoming work and Crop ideas when the area changes', async () => {
  const first = patternArea('single', { id: 'first', lengthCm: 100 });
  const second = patternArea('single', { id: 'second', yCm: 100, lengthCm: 100 });
  second.pattern.plant = { ...second.pattern.plant, id: 'type-b', name: 'Type B' };
  const bed = { ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(first, second) };
  const doc = { ...garden, beds: [bed] };
  await open({ drafts: [draft('draft-a', 'Spring', doc)], references: adviceReferences(),
    activityProposals: [first, second].map(area => ({ type: 'planting', bedId: bed.id, areaId: area.id, changes: [
      { facet: 'crop', bed: bed.id, area: area.id, before: null, after: { pattern: area.pattern } },
    ] })) });
  await editDraft(); await click('Select fixture bed'); await click('Edit bed'); await click('Advice');
  const panel = () => visible('#bed-inspector')[0];
  const cards = () => [...panel().querySelectorAll('article h3')].map(heading => heading.textContent);
  assert.deepEqual(cards(), ['Direct planting · Type A', 'Direct planting · Type B']);
  await act(async () => globalThis.__areaCanvas.onSelect(second.id));
  assert.deepEqual(cards(), ['Direct planting · Type B']);
  await click('Crop ideas');
  assert.match(panel().querySelector('section[aria-label="Suggestions"] [data-draft-crop]').textContent, /Type B/);
  await change(document.getElementById('bed-advice-area'), first.id);
  assert.match(panel().querySelector('section[aria-label="Suggestions"] [data-draft-crop]').textContent, /Type A/);
  await change(document.getElementById('bed-advice-area'), '');
  await click('Upcoming work');
  assert.equal(cards().length, 2);
});

test('garden crop ideas carry the chosen area and date into Bed Advice', async () => {
  const area = patternArea('single', { lengthCm: 100 });
  const doc = { ...garden, location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' },
    beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
  const family = { id: 'family-a', name: 'Family A', notes: '', version: 1, plantSpacingCm: 30, rowSpacingCm: 40 };
  const crop = { ...family, id: 'type-a', name: 'Type A', familyId: family.id, borderDistanceCm: 15 };
  await open({ garden: doc, drafts: [draft('draft-a', 'Spring', doc)], references: adviceReferences(),
    catalogue: { families: [family], plants: [crop], cultivars: [], rules: [], isAdmin: false } });
  await editDraft();
  await click('Advice'); await click('Crop ideas');
  await change(visible('#garden-advice input[type=date]')[0], '2027-06-17');
  await change(document.getElementById('advice-bed'), doc.beds[0].id);
  await change(document.getElementById('advice-area'), area.id);
  assert.ok(visible('#garden-advice article[aria-label="Type A"]').length);
  assert.equal(button('Use this crop'), undefined);
  await click('Open bed Advice');
  const bedAdvice = visible('section[aria-label="Suggestions"]')[0];
  assert.equal(bedAdvice.querySelector('input[type=date]').value, '2027-06-17');
  assert.ok(bedAdvice.querySelector('article[aria-label="Type A"]'));
  await click('Back to garden');
  assert.equal(visible('#garden-advice input[type=date]')[0].value, '2027-06-17');
  assert.equal(document.getElementById('advice-area').value, area.id);
  assert.equal(f().draftWrites, undefined);
});

test('a stale activity from Garden Advice cannot be scheduled', async () => {
  const area = patternArea('single', { lengthCm: 100 });
  const doc = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
  await open({ drafts: [draft('draft-a', 'Spring', doc)], activityProposals: [{
    type: 'planting', bedId: doc.beds[0].id, areaId: area.id,
    changes: [{ facet: 'crop', bed: doc.beds[0].id, area: area.id, before: null, after: { pattern: area.pattern } }],
  }] });
  await editDraft();
  await click('Advice');
  f().activityProposals = [];
  await click('Plan activity');
  assert.match(currentForm().textContent, /activity has changed or is already scheduled/);
  assert.equal(button('Schedule activities').disabled, true);
  assert.equal(f().planWrites, undefined);
});

function adviceReferences() {
  return {
    plant_types: [{ id: 'type-a', moon_preference: 'waxing' }], plant_cultivars: [],
    calendar_profiles: [{ id: 'profile' }],
    calendar_coverage: [{ country_code: 'IT', region_code: 'IT-25', calendar_profile_id: 'profile' }],
    plant_calendar_entries: [{ id: 'entry', calendar_profile_id: 'profile', plant_type_id: 'type-a',
      activity: 'direct_sowing', planting_method: 'seed', notes: '' }],
    calendar_windows: [{ id: 'window', calendar_entry_id: 'entry', start_month: 6, end_month: 6 }],
    plant_guidance: [], plant_depths: [], rotation_rules: [], mulch_categories: [], plant_families: [], isAdmin: false,
  };
}

test('Garden Advice retains its order while Plan puts cultivar transplants before seedbed work', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const areas = ['Early', 'Late'].map((cultivarName, index) => {
    const area = patternArea('single', { id: `area-${index}`, yCm: index * 100, lengthCm: 100 });
    Object.assign(area.pattern.plant, { cultivarId: cultivarName.toLowerCase(), cultivarName, cultivarVersion: 1 });
    return area;
  });
  const bed = { ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(...areas) };
  const doc = { ...garden, beds: [bed], location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' } };
  const saved = draft('draft-a', 'Spring', doc);
  saved.document.seedbed = { links: areas.map(({ id, pattern: { plant } }) => ({
    bedId: bed.id, areaId: id, cropKey: `${plant.id}:${plant.cultivarId}`,
  })), manual: [] };
  const references = adviceReferences();
  references.plant_guidance.push(
    { plant_type_id: 'type-a', cultivar_id: null, seedbed_survival_percent: 60 },
    { plant_type_id: 'type-a', cultivar_id: 'early', seedbed_survival_percent: 100 },
    { plant_type_id: 'type-a', cultivar_id: 'late', seedbed_survival_percent: null },
  );
  for (const [cultivar, activity, month] of [
    ['early', 'seedbed_sowing', 5], ['early', 'transplant', 3], ['late', 'seedbed_sowing', 4], ['late', 'transplant', 6],
  ]) {
    const id = `${cultivar}-${activity}`;
    references.plant_calendar_entries.push({ ...references.plant_calendar_entries[0], id, cultivar_id: cultivar, activity });
    references.calendar_windows.push({ calendar_entry_id: id, start_month: month, end_month: month });
  }
  await open({ garden: doc, drafts: [saved], references, seedbedEvents: [], activityProposals: areas.map(area => ({
    type: 'planting', bedId: bed.id, areaId: area.id,
    changes: [{ facet: 'crop', bed: bed.id, area: area.id, before: null, after: { pattern: area.pattern } }],
  })) });
  await editDraft();
  await click('Advice');
  const cards = visible('#garden-advice article');
  assert.equal(cards.length, 4);
  assert.match(cards[0].textContent, /Seedbed sowing · Type A · Early.*May/s);
  assert.match(cards[1].textContent, /Transplanting · Type A · Early.*Mar.*0 recorded in the seedbed/s);
  assert.match(cards[2].textContent, /Seedbed sowing · Type A · Late.*Apr/s);
  assert.match(cards[3].textContent, /Transplanting · Type A · Late.*Jun/s);
  await click('Plan draft');
  const rows = planRows();
  assert.match(rows[0].textContent, /Transplant.*Type A · Early/s);
  assert.match(rows[1].textContent, /Transplant.*Type A · Late/s);
  assert.match(rows[2].querySelector('legend').textContent, /Seedbed sowing · Type A · Early/);
  assert.match(rows[3].querySelector('legend').textContent, /Seedbed sowing · Type A · Late/);
  assert.match(rows[2].textContent, /6 seedlings needed · 100% survival · 6 seeds suggested/);
  assert.match(rows[3].textContent, /6 seedlings needed · 60% survival · 10 seeds suggested/);
  assert.ok(rows.every(row => row.querySelector('details[open] > section[aria-label="Month calendar"]')));
  await act(async () => startInSeedbed(rows[0]).click());
  assert.equal(startInSeedbed(rows[0]).checked, false);
  assert.equal(startInSeedbed(rows[1]).checked, true);
  assert.deepEqual(planRows().filter(row => row.querySelector('legend').textContent.startsWith('Seedbed sowing'))
    .map(row => row.querySelector('legend').textContent), ['Seedbed sowing · Type A · Late']);
});

function transplantReadinessFixture() {
  const area = patternArea('single', { lengthCm: 100 });
  const plant = area.pattern.plant;
  const bed = { ...garden.beds[0], areaPlan: patternPlan(area) };
  const doc = { ...garden, beds: [bed], location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' } };
  const saved = draft('draft-a', 'Spring', doc);
  saved.document.seedbed = { links: [{ bedId: bed.id, areaId: area.id, cropKey: plant.id }], manual: [] };
  const references = adviceReferences();
  references.plant_types[0].moon_preference = 'any';
  references.plant_guidance.push({
    plant_type_id: plant.id, cultivar_id: null, seedbed_transplant_min_days: 30, seedbed_transplant_max_days: 45,
  });
  const entry = references.plant_calendar_entries[0];
  references.plant_calendar_entries.push({ ...entry, id: 'nursery', activity: 'seedbed_sowing' }, { ...entry, id: 'outdoor', activity: 'transplant' });
  references.calendar_windows.push({ calendar_entry_id: 'nursery', start_month: 3, end_month: 3 },
    { calendar_entry_id: 'outdoor', start_month: 4, end_month: 5 });
  const activityProposals = [{
    type: 'planting', bedId: bed.id, areaId: area.id,
    changes: [{ facet: 'crop', bed: bed.id, area: area.id, before: null, after: { pattern: area.pattern } }],
  }];
  return { garden: doc, drafts: [saved], references, activityProposals, plant, bed, area };
}

test('seedbed suggestions round up, allow persistent destination overrides, and leave scheduled sowings intact', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.area.lengthCm = 780;
  for (const doc of [fixture.garden, fixture.drafts[0].document]) {
    doc.dimensions.lengthCm = 900;
    doc.beds = [{ ...fixture.bed, lengthCm: 800, areaPlan: patternPlan(fixture.area) }];
  }
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const sowing = () => activityRow('Seedbed sowing');
  const count = () => sowing().querySelector('input[type="number"]');
  const reopen = async () => {
    await click('Back to draft');
    await click('Plan draft');
  };
  assert.match(sowing().textContent, /52 seedlings needed · 80% survival · 65 seeds suggested/);
  assert.equal(count().value, '65');
  await change(count(), '60');
  await click('Save draft changes');
  await reopen();
  assert.equal(count().value, '60');
  assert.equal(f().drafts[0].document.seedbed.links[0].sowCount, 60);
  await act(async () => rowButton(sowing(), 'Use suggested seed count').click());
  assert.equal(count().value, '65');
  await click('Save draft changes');
  assert.equal(f().drafts[0].document.seedbed.links[0].sowCount, undefined);
  await choosePlanDate(sowing(), '2026-03-22');
  await act(async () => rowButton(sowing(), 'Schedule').click());
  assert.equal(f().tasks[0].seedbedPlan[0].planned, 65);
  f().references.plant_guidance[0].seedbed_survival_percent = 100;
  await reopen();
  assert.equal(planRows().filter(row => row.querySelector('legend').textContent.startsWith('Seedbed sowing')).length, 0);
  assert.equal(f().tasks[0].seedbedPlan[0].planned, 65);
});

test('a transplant batch can be scheduled, reopened on a phone, and partially recorded', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const { garden, drafts, activityProposals } = fixture;
  const area = patternArea('single', { lengthCm: 125, rowCount: 5 });
  const bed = { ...fixture.bed, lengthCm: 150, areaPlan: patternPlan(area) };
  garden.beds = [bed];
  drafts[0].document.beds = [bed];
  drafts[0].document.seedbed.links[0].transplantOnly = true;
  activityProposals[0].changes[0].after = { pattern: area.pattern };
  await open({ ...fixture, transplantPositions: true });
  await editDraft();
  await click('Plan draft');
  const row = () => activityRow('Transplant');
  const selected = root => [...root.querySelectorAll('button[aria-pressed][aria-label^="Type A, row"]')];
  assert.equal(selected(row()).length, 20);
  assert.equal(selected(row())[0].type, 'button');
  await act(async () => selected(row())[0].focus());
  assert.equal(document.activeElement, selected(row())[0]);
  for (const button of selected(row()).slice(8)) await act(async () => button.click());
  await choosePlanDate(row(), '2026-03-09');
  await act(async () => rowButton(row(), 'Schedule').click());
  const first = f().tasks[0];
  assert.equal(first.transplantBatch.positions.length, 8);
  assert.equal(first.transplantBatch.source, 'external');
  assert.equal(selected(row()).length, 12);

  const stored = { ...f(), tasks: structuredClone(f().tasks) };
  await act(async () => root.unmount());
  root = null;
  t.after(emulatePhone());
  await open(stored);
  assert.equal(selectedPage(), 'drafts');
  assert.equal(canvas().readOnly, false);
  await click('Plan draft');
  assert.equal(selected(row()).length, 12);
  await choosePlanDate(row(), '2026-03-12');
  await act(async () => rowButton(row(), 'Schedule').click());
  assert.equal(f().tasks[1].transplantBatch.positions.length, 12);
  assert.equal(row(), undefined);

  const firstCard = document.getElementById(first.id);
  await act(async () => rowButton(firstCard, 'Record done').click());
  assert.equal(selected(currentForm()).length, 8);
  for (const button of selected(currentForm()).slice(-2)) await act(async () => button.click());
  assert.match(currentForm().textContent, /6 transplanted/);
  await act(async () => currentForm().querySelector('input[type="checkbox"][required]').click());
  await submit();
  assert.deepEqual(f().historyEvents.at(-1).document.beds[0].areaPlan.areas[0].occupiedPlantPositions,
    first.transplantBatch.positions.slice(0, 6).sort());
  assert.equal(selected(row()).length, 2);
  assert.equal(f().tasks[1].status, 'planned');
});

test('adding a transplant date saves separate position selections with the draft', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open({ ...transplantReadinessFixture(), transplantPositions: true });
  await editDraft();
  await click('Plan draft');
  const transplantRows = () => planRows().filter(row => row.querySelector('legend').textContent.startsWith('Transplant'));
  const selected = row => [...row.querySelectorAll('button[aria-label^="Type A, row"][aria-pressed="true"]')];
  const [first] = transplantRows();
  assert.equal(selected(first).length, 6);
  for (const button of selected(first).slice(2)) await act(async () => button.click());
  await act(async () => rowButton(first, 'Add transplant date').click());
  const [, second] = transplantRows();
  await choosePlanDate(first, '2026-03-11');
  await choosePlanDate(second, '2026-03-12');
  const initial = transplantRows().map(row => selected(row).map(button => button.getAttribute('aria-label')));
  assert.deepEqual(initial.map(selection => selection.length), [2, 4]);
  assert.equal(new Set(initial.flat()).size, 6);
  await click('Save draft changes');
  await click('Cancel');
  await click('Plan draft');
  assert.deepEqual(transplantRows().map(row => selected(row).map(button => button.getAttribute('aria-label'))), initial);
  const restored = transplantRows()[1];
  await act(async () => rowButton(restored, 'Schedule').click());
  assert.equal(f().tasks[0].transplantBatch.positions.length, 4);
  assert.equal(f().tasks[0].transplantBatch.source, 'seedbed');
  assert.equal(f().tasks[0].plannedDate, '2026-03-12');
});

test('one transplant card schedules multiple dates, edits in place and confirms both seedling sources', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const area = patternArea('single', { lengthCm: 125, rowCount: 5 });
  const bed = { ...fixture.bed, lengthCm: 150, areaPlan: patternPlan(area) };
  fixture.garden.beds = [bed];
  fixture.drafts[0].document.beds = [bed];
  fixture.drafts[0].document.seedbed.links[0].transplantOnly = true;
  await open({ ...fixture, transplantPositions: true, multiDateTransplants: true });
  await editDraft();
  await click('Plan draft');
  const cards = () => [...document.querySelectorAll('details[data-draft-activity-card]')]
    .filter(card => card.querySelector(':scope > summary').textContent.startsWith('Transplant'));
  const card = () => cards()[0];
  const positions = node => [...node.querySelectorAll('button[aria-label^="Type A, row"][aria-pressed]')];
  const shiftClick = control => act(async () => control.dispatchEvent(new window.MouseEvent('click', { bubbles: true, shiftKey: true })));
  const selected = node => positions(node).filter(button => button.getAttribute('aria-pressed') === 'true');
  const plannedSource = () => [...card().querySelectorAll('label')].find(label => label.textContent === 'Home-grown seedlings').querySelector('input');
  assert.equal(cards().length, 1);
  assert.equal(card().open, false);
  await act(async () => card().querySelector(':scope > summary').click());
  await choosePlanDate(card(), '2026-03-09');
  assert.equal(selected(card()).length, 0);
  await act(async () => positions(card())[2].click());
  await shiftClick(positions(card())[7]);
  assert.deepEqual(selected(card()), positions(card()).slice(2, 8));
  assert.equal(plannedSource().value, '0');
  await change(plannedSource(), '');
  assert.equal(plannedSource().value, '');
  await change(plannedSource(), '3');
  assert.match(card().textContent, /3 purchased/);
  await choosePlanDate(card(), '2026-03-12');
  await shiftClick(positions(card())[11]);
  assert.equal(selected(card()).length, 1);
  await shiftClick(positions(card())[0]);
  assert.deepEqual(selected(card()), positions(card()).slice(0, 12));
  await act(async () => positions(card())[8].click());
  await shiftClick(positions(card())[1]);
  assert.equal(selected(card()).length, 4);
  assert.deepEqual(selected(card()), [positions(card())[0], ...positions(card()).slice(9, 12)]);
  await act(async () => positions(card())[1].click());
  await shiftClick(positions(card())[8]);
  assert.deepEqual(selected(card()), positions(card()).slice(0, 12));
  await choosePlanDate(card(), '2026-03-09');
  assert.equal(positions(card()).filter(button => button.getAttribute('aria-pressed') === 'true').length, 6);
  assert.equal(plannedSource().value, '3');
  assert.equal(f().tasks.length, 0);
  assert.equal(f().drafts[0].document.seedbed.links[0].transplantOnly, true);
  await act(async () => rowButton(card(), 'Schedule').click());
  const first = f().tasks[0];
  assert.equal(first.transplantBatch.seedbedCount, 3);
  await choosePlanDate(card(), '2026-03-12');
  assert.equal(positions(card()).filter(button => button.getAttribute('aria-pressed') === 'true').length, 12);
  await act(async () => rowButton(card(), 'Schedule').click());
  assert.equal(cards().length, 1);
  assert.equal(card().querySelectorAll('section[aria-label="Month calendar"]').length, 1);

  const stored = { ...f(), tasks: structuredClone(f().tasks) };
  await act(async () => root.unmount());
  root = null;
  t.after(emulatePhone());
  await open(stored);
  assert.equal(selectedPage(), 'drafts');
  assert.equal(canvas().readOnly, false);
  await click('Plan draft');
  await act(async () => card().querySelector(':scope > summary').click());
  await choosePlanDate(card(), '2026-03-09');
  await act(async () => rowButton(card(), 'Edit scheduled batch').click());
  await change(plannedSource(), '');
  assert.equal(plannedSource().value, '');
  await change(plannedSource(), '3');
  for (const control of positions(card()).filter(button => button.getAttribute('aria-pressed') === 'false')) await act(async () => control.click());
  await act(async () => rowButton(card(), 'Save scheduled batch').click());
  assert.deepEqual(f().tasks.map(task => [task.id, task.transplantBatch.positions.length]),
    [[first.id, 8], [stored.tasks[1].id, 12]]);
  assert.equal(f().tasks[0].version, first.version + 1);
  await act(async () => rowButton(card(), 'Record done').click());
  await act(async () => positions(currentForm()).at(-2).click());
  await shiftClick(positions(currentForm()).at(-1));
  assert.equal(field('Home-grown seedlings transplanted').value, '');
  await change(field('Home-grown seedlings transplanted'), '2');
  assert.match(currentForm().textContent, /4 purchased seedlings transplanted/);
  await act(async () => field('I confirm').click());
  await submit();
  assert.equal(f().tasks[0].completedTransplantPositions.length, 6);
  assert.equal(f().tasks[1].status, 'planned');
  assert.equal(f().seedbedEvents[0].changes[0].transplanted, 2);
  assert.match(card().querySelector(':scope > summary').textContent, /12 scheduled · 6 transplanted · 2 awaiting a date/);
});

test('one bed preparation date follows the earliest assigned transplant in the bed', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const secondArea = patternArea('single', { id: 'second-area', yCm: 100, lengthCm: 100,
    pattern: { ...fixture.area.pattern, plant: { ...fixture.plant, id: 'second-crop', name: 'Second crop' } } });
  const bed = { ...fixture.bed, lengthCm: 200, areaPlan: patternPlan(fixture.area, secondArea) };
  fixture.garden.beds = [bed];
  fixture.drafts[0].document.beds = [bed];
  fixture.drafts[0].document.seedbed.links[0].transplantOnly = true;
  fixture.drafts[0].document.seedbed.links.push({
    bedId: bed.id, areaId: secondArea.id, cropKey: secondArea.pattern.plant.id, transplantOnly: true,
  });
  fixture.activityProposals.push({
    type: 'planting', bedId: bed.id, areaId: secondArea.id,
    changes: [{ facet: 'crop', bed: bed.id, area: secondArea.id, before: null, after: { pattern: secondArea.pattern } }],
  }, {
    type: 'prepare_ground', bedId: bed.id, preparationAreaChanges: true,
    changes: [{ facet: 'prepare-area', bed: bed.id, area: fixture.area.id, before: fixture.area, after: fixture.area }],
  });
  await open({ ...fixture, transplantPositions: true, multiDateTransplants: true });
  await editDraft();
  await click('Plan draft');
  const cards = prefix => [...document.querySelectorAll('details[data-draft-activity-card]')]
    .filter(card => card.querySelector(':scope > summary').textContent.startsWith(prefix));
  const preparation = () => cards('Prepare ground')[0];
  const firstCrop = () => cards('Transplant · Type A')[0];
  const secondCrop = () => cards('Transplant · Second crop')[0];
  const expand = card => act(async () => card.querySelector(':scope > summary').click());
  const selectPlant = card => act(async () => card.querySelector('button[aria-label*=", row "][aria-pressed="false"]').click());
  const clearPlants = card => act(async () => rowButton(card, 'Clear selection').click());
  const suggested = () => rowButton(preparation(), 'Use suggested date');
  await expand(preparation());
  await expand(firstCrop());
  await expand(secondCrop());
  assert.equal(cards('Prepare ground').length, 1);
  assert.equal(suggested(), undefined);
  await choosePlanDate(firstCrop(), '2026-05-05');
  assert.equal(suggested(), undefined);
  await selectPlant(firstCrop());
  assert.match(preparation().textContent, /Preparation window · Apr 20.*25/);
  await choosePlanDate(secondCrop(), '2026-04-22');
  await selectPlant(secondCrop());
  assert.match(preparation().textContent, /Preparation window · Apr 7.*12/);
  await choosePlanDate(firstCrop(), '2026-04-15');
  await selectPlant(firstCrop());
  assert.match(preparation().textContent, /Preparation window · Mar 31.*Apr 5/);
  assert.equal(cards('Prepare ground').length, 1);

  const date = '2026-04-04';
  assert.equal(suggested().textContent, 'Use suggested date · Apr 4, 2026');
  await choosePlanDate(draftCalendar(), date);
  const agenda = () => draftCalendar().querySelector('[aria-label="Activities"]');
  assert.equal(rowButton(agenda(), 'Prepare ground'), undefined);
  assert.doesNotMatch(firstCrop().textContent, /Use suggested date|Preparation window/);
  await act(async () => suggested().click());
  assert.ok(rowButton(agenda(), 'Prepare ground'));
  await clearPlants(firstCrop());
  assert.match(preparation().textContent, /Preparation window · Apr 7.*12/);
  assert.equal(planDay(preparation(), date).getAttribute('aria-pressed'), 'true');

  await click('Save draft changes');
  await click('Back to draft');
  await click('Plan draft');
  assert.match(preparation().textContent, /Preparation window · Apr 7.*12/);
  assert.equal(planDay(preparation(), date).getAttribute('aria-pressed'), 'true');
  await expand(secondCrop());
  await choosePlanDate(secondCrop(), '2026-04-22');
  await act(async () => rowButton(secondCrop(), 'Schedule').click());
  assert.deepEqual(f().tasks.map(task => [task.activityType, task.plannedDate]), [['transplant', '2026-04-22']]);
  assert.match(preparation().textContent, /Preparation window · Apr 7.*12/);
  await expand(firstCrop());
  await choosePlanDate(firstCrop(), '2026-05-05');
  await clearPlants(firstCrop());
  assert.match(preparation().textContent, /Preparation window · Apr 7.*12/);
  assert.equal(planDay(preparation(), date).getAttribute('aria-pressed'), 'true');
  await choosePlanDate(secondCrop(), '2026-04-22');
  await act(async () => rowButton(secondCrop(), 'Unplan').click());
  await clearPlants(secondCrop());
  assert.equal(suggested(), undefined);
  assert.equal(planDay(preparation(), date).getAttribute('aria-pressed'), 'true');
});

test('bed preparation for direct-sown crops follows a chosen sowing date', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.drafts[0].document.seedbed.links = [];
  fixture.activityProposals.push({ type: 'prepare_ground', bedId: fixture.bed.id });
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const sowing = activityRow('Planting');
  const preparation = activityRow('Prepare ground');
  assert.ok(rowButton(sowing, 'Use suggested date'));
  assert.equal(rowButton(preparation, 'Use suggested date'), undefined);
  await click('Add activity');
  const manual = activityRow('Other');
  await choosePlanDate(manual, '2026-04-04');
  await choosePlanDate(sowing, '2026-04-22');
  assert.match(preparation.textContent, /Preparation window · Apr 7.*12/);
  assert.equal(planDay(manual, '2026-04-04').getAttribute('aria-pressed'), 'true');
  await act(async () => rowButton(sowing, 'Clear date').click());
  assert.equal(rowButton(preparation, 'Use suggested date'), undefined);
});

test('one amendment for an undated transplant and manual products stay in the preparation checklist', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const tomato = { ...fixture.plant, name: 'Tomato' };
  const transplant = { ...fixture.area, pattern: { ...fixture.area.pattern, plant: tomato },
    pendingTransplantCropKeys: [tomato.id], occupiedPlantPositions: [] };
  const bean = { ...tomato, id: 'bean', name: 'Bean' };
  const nearby = patternArea('single', { id: 'beans', yCm: 100, lengthCm: 150,
    pattern: { ...transplant.pattern, plant: bean } });
  const bed = { ...fixture.bed, lengthCm: 250, areaPlan: patternPlan(transplant, nearby) };
  fixture.garden.beds = [bed];
  fixture.drafts[0].document.beds = [bed];
  fixture.references.plant_guidance[0].organic_feed_level = 'abundant';
  fixture.references.plant_guidance[0].feed_in_planting_hole = true;
  fixture.references.plant_guidance.push({ plant_type_id: bean.id, cultivar_id: null, organic_feed_level: 'low' });
  fixture.activityProposals[0].changes[0].after = { pattern: transplant.pattern };
  fixture.activityProposals.push({ type: 'layout', bedId: bed.id,
    changes: [{ facet: 'bed', bed: bed.id, area: null, before: null, after: bed }] });
  const catalogue = { products: [], rates: [], categories: [
    { id: 'compost', name: 'Compost', preparation_kind: 'compost', rate_amount: 1200, rate_unit: 'g' },
    { id: 'fertilizer', name: 'Fertilizer', preparation_kind: 'fertilizer', rate_amount: 100, rate_unit: 'g' },
  ] };
  await open({ ...fixture, groundCatalogue: catalogue });
  await editDraft();
  await click('Plan draft');
  const preparation = () => activityRow('Layout work');
  const amendments = () => preparation().querySelector('[aria-label="Soil amendments"]');
  const labelField = (root, label) => [...root.querySelectorAll('label')].find(item => item.textContent.startsWith(label))
    .querySelector('input,select');
  assert.equal(amendments().querySelectorAll('h5').length, 1);
  assert.match(amendments().textContent, /Compost for Herbs · Area 1 · 1 m²/);
  assert.match(amendments().textContent, /feeding in the planting hole for Tomato/);
  assert.equal(labelField(amendments(), 'Total amount').value, '1200');
  await act(async () => rowButton(amendments(), 'Apply suggestion').click());
  assert.match(amendments().textContent, /Suggestion added to the checklist/);
  const manual = amendments().querySelector('details');
  await act(async () => manual.querySelector('summary').click());
  await change(labelField(manual, 'Category'), 'fertilizer');
  await change(labelField(manual, 'Treatment area'), nearby.id);
  assert.equal(labelField(manual, 'Total amount').value, '150');
  await change(labelField(manual, 'Total amount'), '30');
  await change(labelField(manual, 'Product name'), 'Local blend');
  await act(async () => {
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    assert.equal(labelField(manual, 'Total amount').dispatchEvent(enter), false);
  });

  const work = () => preparation().querySelector('fieldset[aria-label="Work to do"]');
  const item = text => [...work().querySelectorAll('ol li textarea')].find(input => input.value.includes(text));
  assert.match(item('finished plant compost').value, /1,200 g.*Area 1/);
  assert.match(item('Local blend').value, /30 g.*Area 2/);
  const edited = 'Spread 1 kg of my compost in Area 1';
  await change(item('finished plant compost'), edited);
  await act(async () => item(edited).closest('li').querySelector('input').click());
  await act(async () => work().querySelector('button').click());
  assert.equal(item(edited).closest('li').querySelector('input').checked, true);
  assert.ok(item('Local blend'));

  await click('Save draft changes');
  await click('Back to draft');
  await click('Plan draft');
  assert.ok(item(edited));
  const date = '2026-03-10';
  await choosePlanDate(preparation(), date);
  await act(async () => rowButton(preparation(), 'Schedule').click());
  const [scheduled] = f().tasks;
  assert.ok(scheduled.workItems.some(item => item.text === edited && item.done));
  assert.ok(scheduled.workItems.some(item => item.text.includes('Local blend')));
  const scheduledCard = document.getElementById(scheduled.id);
  await act(async () => rowButton(scheduledCard, 'Unplan').click());
  assert.ok(item(edited));
  assert.ok(item('Local blend'));
  await act(async () => rowButton(preparation(), 'Record done').click());
  await act(async () => field('I confirm').click());
  await submit();
  assert.equal(f().tasks[0].status, 'completed');
  assert.deepEqual(f().tasks[0].workItems, scheduled.workItems);
});

test('Plan draft chooses establishment and plans only explicitly requested seedbed sowing', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.drafts[0].document.seedbed.links = [];
  await open({ ...fixture, transplantPositions: true, multiDateTransplants: true });
  await editDraft();
  await click('Plan draft');
  const cards = () => [...document.querySelectorAll('details[data-draft-activity-card]')];
  await act(async () => cards()[0].querySelector('summary').click());
  await change(cards()[0].querySelector('select'), 'transplant');
  const transplant = () => cards().find(card => card.querySelector('summary').textContent.startsWith('Transplant'));
  assert.ok(transplant());
  if (!transplant().open) await act(async () => transplant().querySelector('summary').click());
  await choosePlanDate(transplant(), '2026-03-10');
  await act(async () => rowButton(transplant(), 'Select all available').click());
  const input = [...transplant().querySelectorAll('label')].find(label => label.textContent === 'Home-grown seedlings').querySelector('input');
  assert.equal(input.value, '0');
  await change(input, '');
  assert.equal(input.value, '');
  await change(input, '3');
  assert.equal(cards().some(card => card.querySelector('summary').textContent.startsWith('Seedbed sowing')), false);
  await act(async () => rowButton(transplant(), 'Plan sowing').click());
  assert.ok(cards().some(card => card.querySelector('summary').textContent.startsWith('Seedbed sowing')));
  await click('Save draft changes');
  assert.equal(f().drafts[0].document.seedbed.links[0].sowTarget, 3);
  assert.equal(f().tasks.length, 0);
});

test('one seedbed card saves equal batches for two transplant dates and can share an existing sowing', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const area = patternArea('single', { lengthCm: 125, rowCount: 5 });
  const bed = { ...fixture.bed, lengthCm: 150, areaPlan: patternPlan(area) };
  fixture.garden.beds = [bed];
  fixture.drafts[0].document.beds = [bed];
  fixture.drafts[0].document.seedbed.links[0].transplantOnly = true;
  await open({ ...fixture, transplantPositions: true, multiDateTransplants: true, multiDateSowing: true });
  await editDraft();
  await click('Plan draft');
  const cards = prefix => [...document.querySelectorAll('details[data-draft-activity-card]')]
    .filter(card => card.querySelector(':scope > summary').textContent.startsWith(prefix));
  const transplant = () => cards('Transplant')[0];
  const sowing = () => cards('Seedbed sowing')[0];
  const sourceInput = () => [...transplant().querySelectorAll('label')]
    .find(label => label.textContent === 'Home-grown seedlings').querySelector('input');
  const selectTen = async date => {
    await choosePlanDate(transplant(), date);
    const positions = [...transplant().querySelectorAll('button[aria-label^="Type A, row"][aria-pressed]')];
    for (const control of positions.slice(0, 10)) await act(async () => control.click());
    await change(sourceInput(), '10');
    const suggestion = transplant().querySelector('section[aria-label="Seedbed sowing for this transplant"]').textContent;
    assert.match(suggestion, /Suggested sowing date/);
    await act(async () => rowButton(transplant(), 'Plan sowing').click());
    assert.equal(cards('Seedbed sowing').length, 1);
    assert.equal(sowing().open, true);
    const suggested = rowButton(sowing(), 'Use suggested date');
    assert.ok(suggested);
    const dateLabel = suggested.textContent;
    const suggestedDays = () => [...planCalendar(sowing()).querySelectorAll('button[aria-label*="Suggested sowing date"]')];
    assert.equal(suggestedDays().length, 1);
    const [day] = suggestedDays();
    assert.ok(dateLabel.includes(day.getAttribute('aria-label').split('. ')[0]));
    assert.ok(day.classList.contains('bg-amber-100'));
    assert.equal(day.getAttribute('aria-pressed'), 'false');
    assert.ok(planCalendar(sowing()).querySelector('button.bg-green-100'));
    await act(async () => suggested.click());
    assert.equal(suggestedDays().length, 1);
    assert.equal(suggestedDays()[0].getAttribute('aria-pressed'), 'true');
    assert.ok(suggestedDays()[0].classList.contains('ring-amber-600'));
    return dateLabel;
  };
  await act(async () => transplant().querySelector('summary').click());
  const firstDate = await selectTen('2026-04-15');
  const secondDate = await selectTen('2026-04-29');
  assert.notEqual(firstDate, secondDate);
  assert.equal(transplant().closest('li').nextElementSibling.querySelector('details'), sowing());
  assert.equal(sowing().querySelectorAll('section[aria-label="Month calendar"]').length, 1);
  assert.match(sowing().querySelector('summary').textContent, /2 sowing batches/);
  await click('Save draft changes');
  await click('Back to draft');
  await click('Plan draft');
  assert.equal(cards('Seedbed sowing').length, 1);
  assert.match(sowing().querySelector('summary').textContent, /2 sowing batches/);
  await submit();
  const sowings = f().tasks.filter(task => task.activityType === 'seedbed_sowing');
  const transplants = f().tasks.filter(task => task.activityType === 'transplant');
  assert.deepEqual(sowings.map(task => task.seedbedPlan[0].planned), [13, 13]);
  assert.notEqual(sowings[0].plannedDate, sowings[1].plannedDate);
  assert.deepEqual(transplants.map(task => task.transplantBatch.sowingBatchId), sowings.map(task => task.sowingBatchId));

  await click('Plan draft');
  await act(async () => transplant().querySelector('summary').click());
  await choosePlanDate(transplant(), '2026-04-29');
  const selector = [...transplant().querySelectorAll('label')].find(label => label.textContent.startsWith('Use existing sowing')).querySelector('select');
  await change(selector, sowings[0].sowingBatchId);
  assert.equal(f().tasks.find(task => task.id === transplants[1].id).transplantBatch.sowingBatchId, sowings[0].sowingBatchId);
  assert.match(transplant().textContent, /outside the estimated window/);
  assert.deepEqual(f().tasks.filter(task => task.activityType === 'seedbed_sowing').map(task => task.plannedDate),
    sowings.map(task => task.plannedDate));
  const suggested = () => transplant().querySelector('[aria-label="Seedbed sowing for this transplant"] p').textContent;
  const previous = suggested();
  const moved = { ...f(), tasks: f().tasks.map(task => task.id === transplants[1].id
    ? { ...task, plannedDate: '2026-04-16' } : task) };
  await act(async () => root.unmount());
  root = null;
  await open(moved);
  await editDraft();
  await click('Plan draft');
  await act(async () => transplant().querySelector('summary').click());
  await choosePlanDate(transplant(), '2026-04-16');
  assert.match(suggested(), /Suggested sowing date/);
  assert.notEqual(suggested(), previous);
  assert.deepEqual(f().tasks.filter(task => task.activityType === 'seedbed_sowing').map(task => task.plannedDate),
    sowings.map(task => task.plannedDate));
});

test('the draft lists each cultivar’s sowing immediately after its transplant card', async () => {
  const fixture = transplantReadinessFixture();
  const area = patternArea('alternating', { lengthCm: 100 });
  const bed = { ...fixture.bed, areaPlan: patternPlan(area) };
  fixture.garden.beds = [bed];
  fixture.drafts[0].document.beds = [bed];
  fixture.drafts[0].document.seedbed.links = area.pattern.entries.map(({ plant }) => ({
    bedId: bed.id, areaId: area.id, cropKey: plant.id,
  }));
  fixture.activityProposals[0].changes[0].after = { pattern: area.pattern };
  await open({ ...fixture, transplantPositions: true, multiDateTransplants: true, multiDateSowing: true });
  await editDraft();
  await click('Plan draft');
  const cards = [...document.querySelectorAll('[data-draft-activity-group] > ul > li > details')];
  assert.deepEqual(cards.map(card => card.querySelector('summary span span').textContent.split(' · ').slice(0, 2).join(' · ')),
    ['Transplant · Crop a', 'Seedbed sowing · Crop a', 'Transplant · Crop b', 'Seedbed sowing · Crop b']);
  assert.ok(cards.every(card => card.closest('[data-draft-activity-group]') === cards[0].closest('[data-draft-activity-group]')));
});

test('deselecting the last draft plant removes that date from the calendar and saved assignments', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.drafts[0].document.seedbed.links[0].transplantOnly = true;
  await open({ ...fixture, transplantPositions: true, multiDateTransplants: true, multiDateSowing: true });
  await editDraft();
  await click('Plan draft');
  const card = () => [...document.querySelectorAll('details[data-draft-activity-card]')]
    .find(item => item.querySelector('summary').textContent.startsWith('Transplant'));
  const position = () => card().querySelector('button[aria-label^="Type A, row"][aria-pressed]');
  const first = '2026-03-12', second = '2026-03-14';
  await act(async () => card().querySelector('summary').click());
  await choosePlanDate(card(), first);
  await act(async () => position().click());
  assert.match(planDay(card(), first).textContent, /○ 1/);
  await act(async () => position().click());
  await choosePlanDate(card(), second);
  assert.doesNotMatch(planDay(card(), first).textContent, /○ 0/);
  assert.equal(rowButton(card(), 'Schedule'), undefined);
  await act(async () => position().click());
  await click('Save draft changes');
  await click('Back to draft');
  await click('Plan draft');
  await act(async () => card().querySelector('summary').click());
  assert.doesNotMatch(planDay(card(), first).textContent, /○/);
  assert.match(planDay(card(), second).textContent, /○ 1/);
  await submit();
  assert.deepEqual(f().tasks.filter(task => task.activityType === 'transplant').map(task => task.plannedDate), [second]);
});

test('a linked sowing can be dated manually when the crop has no seedbed growing time', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.references.plant_guidance = [];
  fixture.drafts[0].document.seedbed.links[0].transplantOnly = true;
  await open({ ...fixture, transplantPositions: true, multiDateTransplants: true, multiDateSowing: true });
  await editDraft();
  await click('Plan draft');
  const card = prefix => [...document.querySelectorAll('details[data-draft-activity-card]')]
    .find(item => item.querySelector(':scope > summary').textContent.startsWith(prefix));
  const transplant = card('Transplant');
  await act(async () => transplant.querySelector('summary').click());
  await choosePlanDate(transplant, '2026-04-15');
  await act(async () => rowButton(transplant, 'Select all available').click());
  const input = [...transplant.querySelectorAll('label')].find(label => label.textContent === 'Home-grown seedlings').querySelector('input');
  await change(input, '3');
  assert.match(transplant.textContent, /Add a seedbed growing time/);
  await act(async () => rowButton(transplant, 'Plan sowing').click());
  const sowing = card('Seedbed sowing');
  assert.equal(rowButton(sowing, 'Use suggested date'), undefined);
  const seeds = sowing.querySelector('input[type="number"]');
  assert.equal(seeds.value, '4');
  await change(seeds, '6');
  await choosePlanDate(sowing, '2026-03-12');
  await click('Save draft changes');
  await click('Back to draft');
  await click('Plan draft');
  const restored = card('Seedbed sowing');
  await act(async () => restored.querySelector('summary').click());
  assert.equal(restored.querySelector('input[type="number"]').value, '6');
  await act(async () => rowButton(restored, 'Schedule').click());
  assert.equal(f().tasks[0].plannedDate, '2026-03-12');
  assert.equal(f().tasks[0].seedbedPlan[0].planned, 6);
  await act(async () => rowButton(card('Seedbed sowing'), 'Add sowing batch').click());
  assert.equal(card('Seedbed sowing').querySelector('input[type="number"]').value, '4');
});

test('transplants for one mixed area have independent dates, actions and seedbed controls', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const area = patternArea('alternating', { lengthCm: 100 });
  const plants = area.pattern.entries.map(({ plant }) => plant);
  const bed = { ...fixture.bed, areaPlan: patternPlan(area) };
  fixture.garden.beds = [bed];
  fixture.drafts[0].document.beds = [bed];
  fixture.activityProposals[0].changes[0].after = { pattern: area.pattern };
  fixture.drafts[0].document.seedbed.links = plants.map(plant => ({
    bedId: bed.id, areaId: area.id, cropKey: plant.id, transplantOnly: true,
  }));
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const cropA = () => activityRow('Transplant · Crop a');
  const cropB = () => activityRow('Transplant · Crop b');
  assert.ok(cropA() && cropB());
  assert.equal(cropA().querySelectorAll('input[type=checkbox]').length, 1);
  assert.equal(cropB().querySelectorAll('input[type=checkbox]').length, 1);
  await choosePlanDate(cropA(), '2026-05-04');
  await choosePlanDate(cropB(), '2026-05-08');
  await act(async () => startInSeedbed(cropA()).click());
  assert.ok(activityRow('Seedbed sowing · Crop a'));
  assert.equal(activityRow('Seedbed sowing · Crop b'), undefined);
  await click('Save draft changes');
  await act(async () => rowButton(cropA(), 'Schedule').click());
  assert.deepEqual(f().tasks.map(task => [task.transplantCropKey, task.plannedDate]), [[plants[0].id, '2026-05-04']]);
  assert.match(cropB().textContent, /Selected date · May 8, 2026/);
  await act(async () => rowButton(cropB(), 'Schedule').click());
  assert.deepEqual(f().tasks.map(task => [task.transplantCropKey, task.plannedDate]),
    [[plants[0].id, '2026-05-04'], [plants[1].id, '2026-05-08']]);
  await click('Unplan · Transplant · Crop a · Area 1');
  assert.match(cropA().textContent, /Selected date · May 4, 2026/);
  assert.equal(cropB(), undefined);
  assert.deepEqual(f().tasks.map(task => task.transplantCropKey), [plants[1].id]);
});

test('manually adding a transplant for a mixed area requires choosing one crop', async () => {
  const fixture = transplantReadinessFixture();
  const area = patternArea('alternating', { lengthCm: 100 });
  const bed = { ...fixture.bed, areaPlan: patternPlan(area) };
  fixture.garden.beds = [bed];
  fixture.drafts[0].document.beds = [bed];
  fixture.drafts[0].document.seedbed.links = [];
  fixture.activityProposals[0].changes[0].after = { pattern: area.pattern };
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  await click('Add activity');
  const manual = () => planRows().find(row => row.querySelector('select'));
  await change(manual().querySelector('select'), 'transplant');
  await change(manual().querySelectorAll('select')[1], bed.id);
  assert.equal(startInSeedbed(manual()), undefined);
  const picker = [...manual().querySelectorAll('select')].find(select => select.parentElement.textContent.startsWith('Transplant crop'));
  assert.equal(picker.value, '');
  await change(picker, [...picker.options].find(option => option.textContent.startsWith('Crop b')).value);
  assert.equal(startInSeedbed(manual()).checked, false);
  await click('Save draft changes');
  assert.deepEqual(f().drafts[0].document.seedbed.links.map(link => [link.cropKey, link.transplantOnly]), [['crop-b', true]]);
  assert.equal(planRows().length, 1);
});

test('unplanning an older grouped transplant restores one row per crop with the saved date and notes', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const area = patternArea('alternating', { lengthCm: 100 });
  const bed = { ...fixture.bed, areaPlan: patternPlan(area) };
  const plants = area.pattern.entries.map(({ plant }) => plant);
  fixture.garden.beds = [bed];
  fixture.drafts[0].document.beds = [bed];
  fixture.drafts[0].document.seedbed.links = plants.map(plant => ({ bedId: bed.id, areaId: area.id, cropKey: plant.id, transplantOnly: true }));
  fixture.activityProposals = [];
  await open({ ...fixture, tasks: [{
    id: 'legacy-transplant', gardenId: garden.id, sourceDraftId: 'draft-a', bedId: bed.id, areaId: area.id,
    title: 'Grouped transplant', notes: 'Water after planting', workItems: [], version: 1, order: 1,
    status: 'planned', activityType: 'transplant', plannedDate: '2026-05-04',
    seedbedPlan: plants.map(plant => ({ plant, planned: 3, buffer: 0,
      sources: [{ bedId: bed.id, areaId: area.id, count: 3, bedName: bed.name, areaNumber: 1 }] })),
  }] });
  await editDraft();
  await click('Plan draft');
  await click('Unplan · Grouped transplant');
  assert.equal(planRows().length, 2);
  for (const name of ['Crop a', 'Crop b']) {
    const row = activityRow(`Transplant · ${name}`);
    assert.match(row.textContent, /Selected date · May 4, 2026/);
    assert.equal(row.querySelector('textarea').value, 'Water after planting');
  }
});

test('Plan groups work by bed, puts transplants first and shows remaining and total activities', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const { bed, area, plant } = fixture;
  const secondArea = patternArea('single', { id: 'second-area', lengthCm: 100 });
  const secondBed = { ...bed, id: 'bed-b', name: 'Greens', xCm: 150, areaPlan: patternPlan(secondArea) };
  fixture.garden.beds.push(secondBed);
  fixture.drafts[0].document.beds.push(secondBed);
  fixture.drafts[0].document.seedbed.links.push({ bedId: secondBed.id, areaId: secondArea.id, cropKey: plant.id });
  fixture.activityProposals.unshift({
    type: 'planting', bedId: secondBed.id, areaId: secondArea.id,
    changes: [{ facet: 'crop', bed: secondBed.id, area: secondArea.id, before: null, after: { pattern: secondArea.pattern } }],
  }, { type: 'mulch', bedId: bed.id, areaId: area.id });
  fixture.activityProposals.push({ type: 'layout', bedId: secondBed.id }, { type: 'layout', bedId: bed.id });
  await open({ ...fixture, tasks: [{
    id: 'scheduled-care', gardenId: garden.id, sourceDraftId: 'draft-a', bedId: bed.id, activityType: 'care',
    status: 'planned', title: 'Water the herbs', notes: '', version: 1, order: 1, plannedDate: '2026-03-12',
  }] });
  await editDraft();
  await click('Plan draft');
  const groups = () => [...currentForm().querySelectorAll('[data-draft-activity-list] > details[data-draft-activity-group]')];
  const groupName = group => document.getElementById(group.getAttribute('aria-labelledby')).textContent;
  const toggleGroup = group => act(async () => group.querySelector('summary').click());
  const [seedbed, herbs, greens] = groups();
  assert.deepEqual(groups().map(groupName), ['Seedbed', 'Herbs', 'Greens']);
  assert.ok(groups().every(group => !group.open));
  assert.match(seedbed.querySelector('summary').textContent, /1 of 1 to plan/);
  const titles = group => [...group.querySelectorAll(':scope > ul > li')].map(item => item.querySelector('legend, h4').textContent);
  assert.deepEqual(titles(seedbed), ['Seedbed sowing · Type A']);
  assert.deepEqual(titles(herbs), ['Transplant · Area 1', 'Layout work', 'Mulch · Area 1', 'Water the herbs']);
  assert.deepEqual(titles(greens), ['Transplant · Area 1', 'Layout work']);
  assert.match(herbs.textContent, /Water the herbs.*Scheduled/s);
  assert.ok(planRows().every(row => planCalendar(row)));

  const preparation = [...greens.querySelectorAll('fieldset')].find(row => row.querySelector('legend').textContent.startsWith('Layout work'));
  await toggleGroup(greens);
  assert.equal(greens.open, true);
  assert.equal(herbs.open, false);
  await choosePlanDate(preparation, '2026-03-12');
  assert.equal(greens.open, true);
  assert.equal(planCalendar(herbs).querySelector('[aria-pressed="true"]'), null);
  await toggleGroup(greens);
  assert.equal(greens.open, false);
  assert.match(greens.querySelector('summary').textContent, /2 of 2 to plan/);
  assert.match(herbs.querySelector('summary').textContent, /3 of 4 to plan/);
  await submit();
  assert.equal(herbs.open, false);
  assert.equal(greens.open, true);
  assert.equal(document.activeElement, greens.querySelector('fieldset'));
  assert.match(greens.textContent, /Choose a date on the calendar/);
  assert.equal(planDay(preparation, '2026-03-12').getAttribute('aria-pressed'), 'true');
  await act(async () => rowButton(preparation, 'Clear date').click());
  assert.equal(planCalendar(preparation).querySelector('[aria-pressed="true"]'), null);
  await toggleGroup(greens);

  await click('Add activity');
  assert.equal(groupName(groups()[0]), 'Whole garden');
  assert.equal(greens.open, false);
  const manual = groups()[0].querySelector('fieldset');
  await choosePlanDate(manual, '2026-03-20');
  await change(field('Scope'), secondBed.id);
  assert.deepEqual(groups().map(groupName), ['Seedbed', 'Herbs', 'Greens']);
  assert.equal(greens.open, true);
  const moved = greens.querySelector(`fieldset[id="${manual.id}"]`);
  assert.equal(document.activeElement, moved);
  assert.equal(planDay(moved, '2026-03-20').getAttribute('aria-pressed'), 'true');
});

test('Plan works backwards from the chosen transplant date and keeps the selected sowing date', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(transplantReadinessFixture());
  await editDraft();
  await click('Plan draft');
  const [transplant, sowing] = transplantAndSowing();
  assert.equal(rowButton(sowing, 'Use suggested date'), undefined);
  assert.doesNotMatch(transplant.textContent, /Estimated sowing window/);
  await choosePlanDate(transplant, '2026-05-05');
  const fillDate = rowButton(transplant, 'Open seedbed sowing');
  assert.equal(fillDate?.textContent, 'Open seedbed sowing · Mar 28, 2026');
  const linkedBatch = transplant.querySelector('section[aria-label="Seedbed timing"]');
  const sowingAdvice = transplant.querySelector('section[aria-label="Seedbed sowing window"]');
  assert.ok(linkedBatch.parentElement.contains(startInSeedbed(transplant)));
  assert.equal(linkedBatch.parentElement.nextElementSibling, sowingAdvice);
  assert.ok(sowingAdvice.contains(fillDate));
  const dateControls = rowButton(transplant, 'Use suggested date').parentElement;
  assert.ok(dateControls.contains(rowButton(transplant, 'Clear date')));
  assert.match(dateControls.textContent, /Selected date · May 5, 2026/);
  await act(async () => fillDate.click());
  assert.equal(planRows().length, 2);
  assert.equal(document.activeElement, sowing);
  assert.match(sowing.textContent, /Selected date · Mar 28, 2026/);
  assert.equal(rowButton(sowing, 'Use suggested date')?.disabled, true);
  assert.equal(rowButton(transplant, 'Open seedbed sowing').textContent, 'Open seedbed sowing');
  await choosePlanDate(sowing, '2026-03-15');
  await change(sowing.querySelector('textarea'), 'Keep the tray indoors.');
  await act(async () => rowButton(transplant, 'Open seedbed sowing').click());
  assert.equal(document.activeElement, sowing);
  assert.equal(sowing.querySelector('textarea').value, 'Keep the tray indoors.');

  assert.match(transplant.textContent, /Estimated sowing window · Mar 21.*Apr 5/);
  assert.match(sowing.textContent, /Transplant date · May 5, 2026/);
  assert.match(sowing.textContent, /Selected date · Mar 15, 2026/);
  assert.match(sowing.textContent, /The selected date falls outside the current recommendation/);
  assert.doesNotMatch(planDay(sowing, '2026-03-20').getAttribute('aria-label'), /Possible days/);
  assert.equal(planDay(sowing, '2026-03-21').getAttribute('aria-label'), 'Mar 21, 2026 · Possible days');
  const suggested = planDay(sowing, '2026-03-28');
  assert.match(suggested.getAttribute('aria-label'), /Possible days · Suggested days/);
  assert.ok(suggested.classList.contains('bg-green-100') && suggested.classList.contains('ring-blue-500'));
  const suggestion = [...sowing.querySelectorAll('button')].find(item => item.textContent.startsWith('Use suggested date'));
  assert.equal(suggestion?.textContent, 'Use suggested date · Mar 28, 2026');
  await act(async () => suggestion.click());
  assert.match(sowing.textContent, /Selected date · Mar 28, 2026/);
  assert.match(transplant.textContent, /Selected date · May 5, 2026/);
  await submit();
  assert.deepEqual(f().planWrites.map(({ details }) => [details.activityType, details.plannedDate]),
    [['seedbed_sowing', '2026-03-28'], ['transplant', '2026-05-05']]);
});

test('the draft calendar keeps readable activity labels, compact counts and full agenda titles', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(transplantReadinessFixture());
  await editDraft();
  await click('Plan draft');
  const [transplant, sowing] = transplantAndSowing();
  await choosePlanDate(transplant, '2026-03-20');
  await choosePlanDate(sowing, '2026-03-20');
  const calendar = draftCalendar();
  const cell = [...calendar.querySelectorAll('[data-month-day]')]
    .find(button => button.getAttribute('aria-label').startsWith('Mar 20, 2026, 2 activities'));
  assert.ok(cell);
  assert.equal(cell.querySelector('abbr'), null);
  assert.match(cell.textContent, /2.*Transplant.*Seedbed sowing/s);
  assert.match(cell.getAttribute('aria-label'), /Transplant · Area 1 · Herbs.*Seedbed sowing · Type A/s);
  await act(async () => cell.click());
  const agenda = calendar.querySelector('[aria-label="Activities"]');
  assert.equal(rowButton(agenda, 'Transplant').textContent, 'Transplant · Area 1');
  assert.match(agenda.textContent, /Herbs · Area 1/);
  await act(async () => rowButton(agenda, 'Seedbed sowing · Type A').click());
  assert.equal(document.activeElement, sowing);
});

test('the phone planner lists activities above bed groups and schedules one with other rows undated', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const restore = emulatePhone();
  try {
    const fixture = transplantReadinessFixture();
    fixture.activityProposals.push({ type: 'layout', bedId: fixture.bed.id, areaId: fixture.area.id,
      changes: [{ facet: 'area', bed: fixture.bed.id, area: fixture.area.id, before: null, after: fixture.area }] });
    await open(fixture);
    await click('Garden actions');
    await click('Drafts');
    await click('Go to draft');
    await click('Plan draft');
    const calendar = draftCalendar();
    const list = currentForm().querySelector('[data-draft-activity-list]');
    assert.equal(calendar.nextElementSibling, list);
    const [transplant, sowing] = transplantAndSowing();
    const preparation = activityRow('Layout work');
    assert.doesNotMatch(preparation.textContent, /Preparation window/);
    assert.equal(rowButton(preparation, 'Use suggested date'), undefined);
    await choosePlanDate(preparation, '2026-04-19');
    await choosePlanDate(transplant, '2026-05-05');
    assert.match(preparation.textContent, /Preparation window · Apr 20.*25/);
    assert.match(preparation.textContent, /The selected date falls outside the current recommendation/);
    assert.equal(planDay(preparation, '2026-04-19').getAttribute('aria-pressed'), 'true');
    await change(sowing.querySelector('textarea'), 'Keep the tray indoors.');
    await act(async () => rowButton(transplant, 'Schedule').click());
    assert.deepEqual(f().tasks.map(task => [task.activityType, task.plannedDate]), [['transplant', '2026-05-05']]);
    assert.equal(sowing.querySelector('textarea').value, 'Keep the tray indoors.');
    assert.equal(planCalendar(sowing).querySelector('[aria-pressed="true"]'), null);
    assert.match(list.querySelector('summary').textContent, /2 of 3 to plan/);
    assert.match(list.textContent, /Transplant · Area 1Scheduled/);
    assert.ok(button('Schedule activities'));
    const scheduled = list.querySelector('h4')?.closest('li');
    assert.equal(rowButton(scheduled, 'Open seedbed sowing')?.textContent, 'Open seedbed sowing · Mar 28, 2026');
    await act(async () => rowButton(scheduled, 'Open seedbed sowing').click());
    assert.equal(document.activeElement, sowing);
    assert.equal(planDay(sowing, '2026-03-28').getAttribute('aria-pressed'), 'true');
    assert.equal(sowing.querySelector('textarea').value, 'Keep the tray indoors.');
    assert.equal(f().tasks.length, 1);
  } finally { restore(); }
});

test('Record done confirms seedbed quantities and keeps the planner open through a failed write and retry', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(transplantReadinessFixture());
  await editDraft();
  await click('Plan draft');
  const [transplant, sowing] = transplantAndSowing();
  await change(transplant.querySelector('textarea'), 'Keep these transplant notes.');
  await act(async () => rowButton(sowing, 'Record done').click());
  assert.ok(document.querySelector('dialog[open]'));
  assert.equal(field('Date').value, day());
  await change(field('Notes'), 'Sowed the nursery tray.');
  await act(async () => document.querySelector('dialog[open] input[type="checkbox"]').click());
  f().completionSave = () => { throw Error('Recording unavailable'); };
  await click('Record done');
  assert.match(currentForm().textContent, /Recording unavailable/);
  assert.equal(f().tasks.length, 0);
  assert.equal(field('Notes').value, 'Sowed the nursery tray.');
  delete f().completionSave;
  await click('Record done');
  assert.equal(document.querySelector('dialog[open]'), null);
  assert.deepEqual(f().tasks.map(task => [task.activityType, task.status, task.completedDate]), [['seedbed_sowing', 'completed', day()]]);
  assert.equal(f().seedbedEvents[0].changes[0].sown, 8);
  assert.equal(activityRow('Transplant').querySelector('textarea').value, 'Keep these transplant notes.');
  assert.equal(startInSeedbed(activityRow('Transplant')).disabled, true);
  assert.match(activityRow('Transplant').textContent, /This seedbed sowing has been recorded/);
  assert.match(currentForm().querySelector('[data-draft-activity-list] summary').textContent, /1 of 2 to plan/);
  assert.match(draftCalendar().textContent, /Seedbed sowing · Type ACompleted/);
});

function sharedSeedbedBatchFixture() {
  const fixture = transplantReadinessFixture();
  const { plant, bed, area } = fixture;
  const nextArea = patternArea('single', { id: 'next', yCm: 100, lengthCm: 100 });
  const bedPlan = patternPlan(area, nextArea);
  for (const document of [fixture.garden, fixture.drafts[0].document]) {
    document.beds = [{ ...bed, lengthCm: 200, areaPlan: bedPlan }];
  }
  fixture.drafts[0].document.seedbed.links.push({ bedId: bed.id, areaId: nextArea.id, cropKey: plant.id });
  fixture.activityProposals.push({
    type: 'planting', bedId: bed.id, areaId: nextArea.id,
    changes: [{ facet: 'crop', bed: bed.id, area: nextArea.id, before: null, after: { pattern: nextArea.pattern } }],
  });
  return { ...fixture, tasks: [{
    id: 'planned-transplant', gardenId: garden.id, sourceDraftId: 'draft-a', bedId: bed.id, areaId: area.id,
    activityType: 'transplant', status: 'planned', title: 'Move first planting', notes: '', version: 1, order: 1,
    plannedDate: '2026-04-25', activityChanges: fixture.activityProposals[0].changes, seedbedPlan: [{
      plant, planned: 5, buffer: 0, sources: [{ bedId: bed.id, bedName: bed.name, areaId: area.id, areaNumber: 1, count: 5 }],
    }],
  }] };
}

test('Plan combines a scheduled transplant and another chosen transplant date for a shared seedbed batch', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(sharedSeedbedBatchFixture());
  await editDraft();
  await click('Plan draft');
  const [transplant, sowing] = transplantAndSowing();
  assert.equal(planRows().length, 2);
  assert.match(sowing.textContent, /Transplant date · Apr 25, 2026/);
  assert.doesNotMatch(sowing.textContent, /Transplant date · May 2, 2026/);
  assert.match(planDay(sowing, '2026-03-20').getAttribute('aria-label'), /Possible days/);
  await choosePlanDate(transplant, '2026-05-05');
  assert.match(sowing.textContent, /Transplant date · May 5, 2026/);
  assert.doesNotMatch(planDay(sowing, '2026-03-20').getAttribute('aria-label'), /Possible days/);
  assert.match(planDay(sowing, '2026-03-21').getAttribute('aria-label'), /Possible days/);
  assert.match(planDay(sowing, '2026-03-22').getAttribute('aria-label'), /Possible days · Suggested days/);
  assert.match(planDay(sowing, '2026-03-26').getAttribute('aria-label'), /Possible days/);
  assert.doesNotMatch(planDay(sowing, '2026-03-27').getAttribute('aria-label'), /Possible days/);
  await choosePlanDate(transplant, '2026-05-15');
  assert.match(sowing.textContent, /There is no upcoming regional sowing date that fits all the linked transplant dates/);
  assert.doesNotMatch(sowing.textContent, /Use suggested date/);
  assert.doesNotMatch(planCalendar(sowing).textContent, /Suggested days/);
  assert.ok(!planDay(sowing, '2026-03-26').classList.contains('bg-blue-100'));
  assert.equal(rowButton(transplant, 'Open seedbed sowing')?.textContent, 'Open seedbed sowing');
  await act(async () => rowButton(transplant, 'Open seedbed sowing').click());
  assert.equal(document.activeElement, sowing);
  assert.equal(planCalendar(sowing).querySelector('[aria-pressed="true"]'), null);
  assert.equal(f().planWrites?.length ?? 0, 0);
});

test('an externally sourced transplant can use an existing scheduled sowing without duplicating it', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const { plant, bed, area } = fixture;
  fixture.drafts[0].document.seedbed.links[0].transplantOnly = true;
  await open({ ...fixture, tasks: [{
    id: 'existing-batch', gardenId: garden.id, sourceDraftId: 'draft-a', bedId: '', activityType: 'seedbed_sowing',
    status: 'planned', title: 'Earlier batch', notes: '', version: 1, order: 1, plannedDate: '2026-03-10',
    seedbedPlan: [{ plant, planned: 1, buffer: 0,
      sources: [{ bedId: bed.id, bedName: bed.name, areaId: area.id, areaNumber: 1, count: 1 }] }],
  }] });
  await editDraft();
  await click('Plan draft');
  const transplant = activityRow('Transplant');
  const checkbox = () => startInSeedbed(activityRow('Transplant'));
  assert.match(transplant.textContent, /Sowing date · Mar 10, 2026/);
  assert.equal(rowButton(transplant, 'Add seedbed sowing'), undefined);
  assert.equal(rowButton(transplant, 'Open seedbed sowing'), undefined);
  assert.equal(checkbox().checked, false);
  assert.equal(checkbox().disabled, false);
  await act(async () => checkbox().click());
  assert.equal(activityRow('Seedbed sowing'), undefined);
  await click('Save draft changes');
  assert.equal(checkbox().checked, true);
  assert.equal(checkbox().disabled, true);
  assert.equal(f().tasks.filter(task => task.activityType === 'seedbed_sowing').length, 1);
});

test('an externally sourced transplant can add seedbed sowing from the draft planner', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.drafts[0].document.seedbed.links[0].transplantOnly = true;
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const checkbox = () => startInSeedbed(activityRow('Transplant'));
  assert.equal(checkbox().checked, false);
  assert.equal(activityRow('Seedbed sowing'), undefined);
  await choosePlanDate(activityRow('Transplant'), '2026-05-05');
  await act(async () => checkbox().click());
  assert.equal(planDay(activityRow('Seedbed sowing'), '2026-03-28').getAttribute('aria-pressed'), 'true');
  await click('Save draft changes');
  assert.equal(f().drafts[0].document.seedbed.links[0].transplantOnly, undefined);
  assert.equal(checkbox().checked, true);
});

test('a manually added transplant can add sowing when the area editor has no seedbed link', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  delete fixture.drafts[0].document.seedbed;
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  assert.equal(startInSeedbed(planRows()[0]), undefined);
  await click('Add activity');
  const manual = () => planRows().find(row => row.querySelector('select'));
  await change(manual().querySelector('select'), 'transplant');
  await change(manual().querySelectorAll('select')[1], fixture.bed.id);
  assert.equal(startInSeedbed(manual()).checked, false);
  await choosePlanDate(manual(), '2026-05-05');
  await change(manual().querySelector('textarea'), 'Harden off the seedlings.');
  await act(async () => startInSeedbed(manual()).click());
  assert.equal(planDay(activityRow('Seedbed sowing'), '2026-03-28').getAttribute('aria-pressed'), 'true');
  await act(async () => startInSeedbed(manual()).click());
  assert.equal(activityRow('Seedbed sowing'), undefined);
  await act(async () => startInSeedbed(manual()).click());
  await click('Save draft changes');
  assert.deepEqual(f().drafts[0].document.seedbed.links.map(({ bedId, areaId, cropKey }) => [bedId, areaId, cropKey]),
    [[fixture.bed.id, fixture.area.id, fixture.plant.id]]);
  await click('Cancel');
  await click('Plan draft');
  assert.equal(planRows().length, 2);
  const transplant = activityRow('Transplant');
  assert.equal(startInSeedbed(transplant).checked, true);
  assert.match(transplant.textContent, /Selected date · May 5, 2026/);
  assert.equal(transplant.querySelector('textarea').value, 'Harden off the seedlings.');
  const sowing = activityRow('Seedbed sowing');
  await act(async () => rowButton(sowing, 'Schedule').click());
  assert.deepEqual(f().tasks.map(task => [task.activityType, task.plannedDate]), [['seedbed_sowing', '2026-03-28']]);
  assert.deepEqual(f().tasks[0].seedbedPlan[0].sources.map(source => source.areaId), [fixture.area.id]);
});

test('the transplant checkbox removes and restores seedbed sowing and saves the area setting', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const checkbox = () => startInSeedbed(activityRow('Transplant'));
  const savedLink = () => f().drafts[0].document.seedbed.links[0];
  assert.equal(checkbox().checked, true);
  await act(async () => checkbox().click());
  assert.equal(checkbox().checked, false);
  assert.equal(activityRow('Seedbed sowing'), undefined);
  assert.doesNotMatch(draftCalendar().textContent, /Seedbed sowing/);
  assert.equal(rowButton(activityRow('Transplant'), 'Schedule').disabled, true);
  assert.equal(rowButton(activityRow('Transplant'), 'Record done').disabled, true);
  assert.equal(savedLink().transplantOnly, undefined);
  await click('Save draft changes');
  assert.equal(savedLink().transplantOnly, true);
  assert.equal(rowButton(activityRow('Transplant'), 'Schedule').disabled, false);
  await click('Cancel');
  await click('Select fixture bed');
  await click('Edit bed');
  await act(async () => globalThis.__areaCanvas.onSelect(fixture.area.id));
  assert.equal(startInSeedbed(), undefined);
  await click('Back to garden');
  await click('Plan draft');
  assert.equal(checkbox().checked, false);
  await choosePlanDate(activityRow('Transplant'), '2026-05-05');
  await act(async () => checkbox().click());
  assert.equal(checkbox().checked, true);
  assert.equal(planRows().length, 2);
  assert.equal(planDay(activityRow('Seedbed sowing'), '2026-03-28').getAttribute('aria-pressed'), 'true');
  await click('Save draft changes');
  assert.equal(savedLink().transplantOnly, undefined);
  await click('Cancel');
  await click('Plan draft');
  assert.equal(checkbox().checked, true);
  assert.equal(planRows().length, 2);
  assert.equal(planDay(activityRow('Seedbed sowing'), '2026-03-28').getAttribute('aria-pressed'), 'true');
});

test('the transplant checkbox keeps a shared sowing and its buffer and leaves conflicting dates open', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = sharedSeedbedBatchFixture();
  fixture.drafts[0].document.seedbed.manual.push({ plant: fixture.plant, seeds: 2 });
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const sowing = () => activityRow('Seedbed sowing');
  const checkbox = () => startInSeedbed(activityRow('Transplant'));
  await choosePlanDate(activityRow('Transplant'), '2026-05-15');
  await act(async () => checkbox().click());
  assert.equal(checkbox().checked, false);
  assert.doesNotMatch(sowing().textContent, /Transplant date · May 15/);
  assert.match(sowing().textContent, /Transplant date · Apr 25/);
  await click('Save draft changes');
  await act(async () => checkbox().click());
  assert.match(sowing().textContent, /There is no upcoming regional sowing date that fits all the linked transplant dates/);
  assert.equal(planCalendar(sowing()).querySelector('[aria-pressed="true"]'), null);
  await act(async () => checkbox().click());
  await choosePlanDate(sowing(), '2026-03-20');
  await act(async () => rowButton(sowing(), 'Schedule').click());
  assert.equal(f().planWrites[0].details.seedbedPlan[0].buffer, 2);
  assert.deepEqual(f().planWrites[0].details.seedbedPlan[0].sources.map(source => source.areaId), [fixture.area.id]);
});

test('a scheduled sowing locks the transplant checkbox until Unplan', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(transplantReadinessFixture());
  await editDraft();
  await click('Plan draft');
  const [transplant, sowing] = transplantAndSowing();
  const checkbox = () => startInSeedbed(transplant);
  await choosePlanDate(sowing, '2026-03-20');
  await act(async () => rowButton(sowing, 'Schedule').click());
  assert.equal(checkbox().checked, true);
  assert.equal(checkbox().disabled, true);
  assert.match(transplant.textContent, /Unplan the sowing before turning this off/);
  await click('Unplan · Seedbed sowing · Type A');
  assert.equal(checkbox().disabled, false);
  await act(async () => checkbox().click());
  assert.equal(activityRow('Seedbed sowing'), undefined);
  assert.equal(checkbox().checked, false);
});

test('adding seedbed sowing for another transplant leaves an already scheduled destination out of the new batch', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = sharedSeedbedBatchFixture();
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const checkbox = () => startInSeedbed(activityRow('Transplant'));
  const sowing = () => activityRow('Seedbed sowing');
  await act(async () => checkbox().click());
  await click('Save draft changes');
  await choosePlanDate(sowing(), '2026-03-20');
  await act(async () => rowButton(sowing(), 'Schedule').click());
  assert.equal(checkbox().disabled, false);
  await act(async () => checkbox().click());
  assert.doesNotMatch(sowing().textContent, /Transplant date/);
  assert.equal(rowButton(sowing(), 'Use suggested date'), undefined);
  await choosePlanDate(activityRow('Transplant'), '2026-05-05');
  assert.doesNotMatch(sowing().textContent, /Transplant date · Apr 25/);
  assert.match(sowing().textContent, /Transplant date · May 5/);
  await act(async () => rowButton(sowing(), 'Use suggested date').click());
  await click('Save draft changes');
  await act(async () => rowButton(sowing(), 'Schedule').click());
  assert.deepEqual(f().planWrites.map(({ details }) => details.seedbedPlan[0].sources.map(source => source.areaId)),
    [[fixture.area.id], ['next']]);
});

test('a scheduled transplant can add its sowing without a pending crop change', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = sharedSeedbedBatchFixture();
  fixture.activityProposals = [];
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const checkbox = () => startInSeedbed(document.getElementById('planned-transplant'));
  assert.equal(checkbox().checked, true);
  assert.equal(activityRow('Seedbed sowing'), undefined);
  await act(async () => checkbox().click());
  await act(async () => checkbox().click());
  assert.match(activityRow('Seedbed sowing').textContent, /Transplant date · Apr 25/);
  await click('Save draft changes');
  await click('Cancel');
  await click('Plan draft');
  assert.equal(checkbox().checked, true);
  assert.equal(planRows().length, 1);
  assert.ok(planCalendar(activityRow('Seedbed sowing')).querySelector('[aria-pressed="true"]'));
});

test('a focused transplant adds the matching seedbed batch with the suggested day', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(transplantReadinessFixture());
  await editDraft();
  await click('Advice');
  const card = visible('#garden-advice article').find(item => item.querySelector('h3')?.textContent.startsWith('Transplanting'));
  await act(async () => card.querySelector('button').click());
  const [transplant] = planRows();
  assert.equal(planRows().length, 1);
  assert.equal(rowButton(transplant, 'Add seedbed sowing')?.textContent, 'Add seedbed sowing');
  await choosePlanDate(transplant, '2026-05-05');
  assert.match(transplant.textContent, /Estimated sowing window · Mar 21.*Apr 5/);
  const addSowing = [...transplant.querySelectorAll('button')].find(item => item.textContent.startsWith('Add seedbed sowing'));
  assert.equal(addSowing?.textContent, 'Add seedbed sowing · Mar 28, 2026');
  await act(async () => addSowing.click());
  const [sameTransplant, sowing] = transplantAndSowing();
  assert.equal(sameTransplant, transplant);
  assert.equal(document.activeElement, sowing);
  assert.match(sowing.querySelector('legend').textContent, /Seedbed sowing · Type A/);
  assert.match(sowing.textContent, /Selected date · Mar 28, 2026/);
  assert.match(transplant.textContent, /Sowing date · Mar 28, 2026/);
  assert.equal(rowButton(transplant, 'Add seedbed sowing'), undefined);
  assert.equal(rowButton(transplant, 'Open seedbed sowing')?.textContent, 'Open seedbed sowing');
  assert.equal(f().planWrites?.length ?? 0, 0);

  await submit();
  const [sowingWrite, transplantWrite] = f().planWrites.map(({ details }) => details);
  assert.deepEqual([sowingWrite.activityType, sowingWrite.plannedDate, sowingWrite.bedId], ['seedbed_sowing', '2026-03-28', '']);
  assert.equal(transplantWrite.plannedDate, '2026-05-05');
  assert.equal(transplantWrite.seedbedPlan[0].planned, 6);
  assert.equal(sowingWrite.seedbedPlan[0].planned, 8);
  assert.equal(sowingWrite.seedbedPlan[0].sources[0].transplantTarget, 6);
});

test('adding a shared seedbed batch from a focused transplant accounts for the other scheduled date', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = sharedSeedbedBatchFixture();
  fixture.drafts[0].document.seedbed.manual.push({ plant: fixture.plant, seeds: 2 });
  await open(fixture);
  await editDraft();
  await click('Advice');
  const card = visible('#garden-advice article').find(item => item.querySelector('h3')?.textContent.startsWith('Transplanting'));
  await act(async () => card.querySelector('button').click());
  const [transplant] = planRows();
  await choosePlanDate(transplant, '2026-05-15');
  assert.equal(rowButton(transplant, 'Add seedbed sowing')?.textContent, 'Add seedbed sowing');
  assert.match(transplant.textContent, /There is no upcoming regional sowing date that fits all the linked transplant dates/);
  await choosePlanDate(transplant, '2026-05-05');
  const addSowing = [...transplant.querySelectorAll('button')].find(item => item.textContent.startsWith('Add seedbed sowing'));
  assert.equal(addSowing?.textContent, 'Add seedbed sowing · Mar 22, 2026');
  await act(async () => addSowing.click());
  const sowing = activityRow('Seedbed sowing');
  assert.match(sowing.textContent, /Selected date · Mar 22, 2026/);
  assert.match(sowing.textContent, /Transplant date · Apr 25, 2026/);
  await submit();
  const [line] = f().planWrites[0].details.seedbedPlan;
  assert.equal(line.buffer, 2);
  assert.deepEqual(line.sources.map(source => source.areaId), [fixture.area.id, 'next']);
  assert.equal(line.planned, 2 + line.sources.reduce((total, source) => total + source.count, 0));
});

test('seedbed dates warn about readiness and leave the transplant suggestion and selection intact', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(transplantReadinessFixture());
  await editDraft();
  await click('Plan draft');
  const [transplant, sowing] = transplantAndSowing();
  const recommendation = () => rowButton(transplant, 'Use suggested date')?.textContent;
  assert.match(transplant.textContent, /Choose a sowing date to estimate/);
  assert.equal(recommendation(), 'Use suggested date · May 2, 2026');
  const suggested = planDay(transplant, '2026-05-02');
  assert.match(suggested.getAttribute('aria-label'), /Possible days · Suggested days/);
  assert.ok(suggested.classList.contains('bg-green-100') && suggested.classList.contains('ring-blue-500'));
  await choosePlanDate(sowing, '2026-03-10');
  assert.match(transplant.textContent, /Estimated seedling readiness · Apr 9.*24/);
  assert.equal(recommendation(), 'Use suggested date · May 2, 2026');
  assert.equal(planCalendar(transplant).querySelector('[aria-pressed="true"]'), null);

  await choosePlanDate(transplant, '2026-04-20');
  await choosePlanDate(sowing, '2026-03-29');
  assert.match(transplant.textContent, /Estimated seedling readiness · Apr 28.*May 13/);
  assert.match(transplant.textContent, /The selected date falls outside the current recommendation/);
  assert.equal(recommendation(), 'Use suggested date · May 2, 2026');
  assert.equal(planDay(transplant, '2026-04-20').getAttribute('aria-pressed'), 'true');
  await submit();
  assert.deepEqual(f().planWrites.map(({ details }) => [details.activityType, details.plannedDate]),
    [['seedbed_sowing', '2026-03-29'], ['transplant', '2026-04-20']]);
});

test('a late outdoor date reports an empty sowing window and keeps the selected sowing date', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.references.calendar_windows.push({ calendar_entry_id: 'outdoor', start_month: 8, end_month: 8 });
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const [transplant, sowing] = transplantAndSowing();
  await choosePlanDate(sowing, '2026-03-20');
  await choosePlanDate(transplant, '2026-08-20');
  assert.match(sowing.textContent, /There is no upcoming regional sowing date that fits all the linked transplant dates/);
  assert.equal(rowButton(sowing, 'Use suggested date'), undefined);
  assert.ok(!planDay(sowing, '2026-03-21').classList.contains('bg-blue-100'));
  assert.equal(planDay(sowing, '2026-03-20').getAttribute('aria-pressed'), 'true');
  assert.equal(planDay(transplant, '2026-08-20').getAttribute('aria-pressed'), 'true');
});

test('the draft calendar can reveal the outdoor activity from a focused sowing without setting its date', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  await open(fixture);
  await editDraft();
  await click('Advice');
  const card = visible('#garden-advice article').find(item => item.querySelector('h3')?.textContent.startsWith('Seedbed sowing'));
  await act(async () => card.querySelector('button').click());
  const sowing = activityRow('Seedbed sowing');
  assert.equal(planRows().length, 1);
  await choosePlanDate(sowing, '2026-03-20');
  await change(sowing.querySelector('textarea'), 'Cover the tray after sowing.');
  const calendar = draftCalendar();
  assert.match(calendar.textContent, /Seedbed sowing/);
  const next = calendar.querySelector('[aria-label="Next work month"]');
  await act(async () => next.click());
  await act(async () => next.click());
  const suggested = calendar.querySelector('button[aria-label*="Transplant · Area 1 · Herbs"][aria-label*="Suggested"]');
  assert.ok(suggested);
  await act(async () => suggested.click());
  const entry = rowButton(calendar, 'Transplant · Area 1');
  await act(async () => entry.click());
  const transplant = activityRow('Transplant');
  assert.equal(document.activeElement, transplant);
  assert.equal(planCalendar(transplant).querySelector('[aria-pressed="true"]'), null);
  assert.match(transplant.textContent, /Sowing date · Mar 20, 2026/);
  assert.equal(sowing.querySelector('textarea').value, 'Cover the tray after sowing.');
  assert.equal(f().planWrites, undefined);
});

test('choosing a sowing batch updates readiness without choosing an outdoor date', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const { plant, bed, area } = fixture;
  await open({ ...fixture, tasks: [{
    id: 'existing-batch', gardenId: garden.id, sourceDraftId: 'draft-a', bedId: '', activityType: 'seedbed_sowing',
    status: 'planned', title: 'Earlier batch', notes: '', version: 1, order: 1, plannedDate: '2026-03-10',
    seedbedPlan: [{ plant, planned: 1, buffer: 0,
      sources: [{ bedId: bed.id, bedName: bed.name, areaId: area.id, areaNumber: 1, count: 1 }] }],
  }] });
  await editDraft();
  await click('Plan draft');
  const [transplant, sowing] = transplantAndSowing();
  await choosePlanDate(sowing, '2026-03-20');
  const picker = transplant.querySelector('section[aria-label="Seedbed timing"] select');
  assert.equal(picker.value, '');
  assert.match(transplant.textContent, /Choose the sowing batch to estimate/);
  await change(picker, sowing.id);
  assert.equal(picker.value, sowing.id);
  assert.doesNotMatch(transplant.textContent, /Choose the sowing batch to estimate/);
  assert.match(transplant.textContent, /Sowing date · Mar 20, 2026/);
  assert.equal(planCalendar(transplant).querySelector('[aria-pressed="true"]'), null);
});

test('saving a removed sowing updates its draft object and keeps the transplant activity', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.drafts[0].document.seedbed.manual.push({ plant: fixture.plant, seeds: 3 });
  const original = structuredClone(fixture.drafts[0].document);
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const [transplant, sowing] = transplantAndSowing();
  await choosePlanDate(sowing, '2026-03-20');
  await act(async () => rowButton(sowing, 'Remove from schedule').click());
  assert.deepEqual(planRows(), [transplant]);
  assert.doesNotMatch(transplant.textContent, /Estimated seedling readiness|Sowing date ·/);
  assert.deepEqual(f().drafts[0].document, original);
  await click('Save draft changes');
  assert.equal(f().draftWrites.length, 1);
  assert.deepEqual(f().drafts[0].document.beds, original.beds);
  assert.deepEqual(f().drafts[0].document.seedbed, {
    links: [{ ...original.seedbed.links[0], transplantOnly: true }], manual: [],
  });
  assert.equal(f().planWrites, undefined);
  await click('Back to draft');
  await click('Plan draft');
  const [remaining] = planRows();
  assert.equal(planRows().length, 1);
  assert.match(remaining.querySelector('legend').textContent, /^Transplant/);
  await choosePlanDate(remaining, '2026-05-05');
  assert.equal(rowButton(remaining, 'Add seedbed sowing'), undefined);
  await click('Back to draft');
  await click('Discard and leave');
  await click('Advice');
  assert.ok(visible('#garden-advice article').every(card => !card.querySelector('h3')?.textContent.startsWith('Seedbed sowing')));
  await click('Plan draft');
  assert.deepEqual(planRows().map(row => row.querySelector('legend').textContent), ['Transplant · Area 1']);
  assert.doesNotMatch(currentForm().textContent, /Removed suggestions/);
  await click('Back to draft');
  assert.equal(document.querySelector('dialog[open]'), null);
  await click('Plan draft');
  assert.match(visible('[data-draft-seedbed]')[0].textContent, /0 seeds to sow/);
});

test('removing the only activity in focused Plan can save and leave', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(transplantReadinessFixture());
  await editDraft();
  await click('Advice');
  const card = visible('#garden-advice article').find(item => item.querySelector('h3')?.textContent.startsWith('Seedbed sowing'));
  await act(async () => card.querySelector('button').click());
  const [onlySowing] = planRows();
  await choosePlanDate(onlySowing, '2026-03-20');
  await act(async () => rowButton(onlySowing, 'Remove from schedule').click());
  assert.equal(planRows().length, 0);
  await click('Back to draft');
  await click('Save and leave');
  assert.equal(document.querySelector('dialog[open]'), null);
  assert.equal(currentForm(), undefined);
  assert.equal(f().planWrites, undefined);
  assert.ok(visible('#garden-advice article').every(card => !card.querySelector('h3')?.textContent.startsWith('Seedbed sowing')));
});

test('saved sowing removals survive a reload and apply only to their draft', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.drafts.push({ ...structuredClone(fixture.drafts[0]), id: 'draft-b', title: 'Summer' });
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const sowing = activityRow('Seedbed sowing');
  await act(async () => rowButton(sowing, 'Remove from schedule').click());
  await click('Back to draft');
  await click('Save and leave');
  fixture.drafts = structuredClone(f().drafts);
  await act(async () => root.unmount());
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  assert.deepEqual(planRows().map(row => row.querySelector('legend').textContent), ['Transplant · Area 1']);
  await click('Back to draft');
  await chooser();
  await editDraft('draft-b');
  await click('Plan draft');
  assert.ok(activityRow('Seedbed sowing'));
  assert.doesNotMatch(currentForm().textContent, /Removed suggestions/);
});

test('a dated transplant can be scheduled separately after saving its sowing removal', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(transplantReadinessFixture());
  await editDraft();
  await click('Plan draft');
  const [transplant, sowing] = transplantAndSowing();
  await choosePlanDate(sowing, '2026-03-10');
  await choosePlanDate(transplant, '2026-04-18');
  await act(async () => rowButton(sowing, 'Remove from schedule').click());
  assert.ok(planDay(transplant, '2026-04-18').classList.contains('bg-blue-100'));
  assert.doesNotMatch(transplant.textContent, /Estimated seedling readiness/);
  await click('Save draft changes');
  assert.equal(planDay(planRows()[0], '2026-04-18').getAttribute('aria-pressed'), 'true');
  await submit();
  assert.equal(document.querySelector('dialog[open]'), null);
  assert.equal(currentForm(), undefined);
  assert.deepEqual(f().planWrites.map(({ details }) => [details.activityType, details.plannedDate]),
    [['transplant', '2026-04-18']]);
  assert.equal(f().draftWrites.length, 1);
  assert.equal(f().drafts[0].document.beds[0].areaPlan.areas[0].kind, 'rows');
  assert.equal(f().drafts[0].document.seedbed.links.length, 1);
  await click('Plan draft');
  assert.equal(planRows().length, 0);
  assert.doesNotMatch(currentForm().textContent, /Removed suggestions/);
});

test('removing a bed move saves the original position and retains other draft edits', async () => {
  const area = patternArea('single', { lengthCm: 100 });
  const originalBed = { ...garden.beds[0], areaPlan: patternPlan(area) };
  const recorded = { ...garden, beds: [originalBed] };
  const updatedArea = { ...area, mulch: mulchArea().layers };
  const draftBed = { ...originalBed, areaPlan: patternPlan(updatedArea) };
  await open({
    garden: recorded,
    drafts: [draft('draft-a', 'Spring', { ...recorded, beds: [draftBed] })],
    historyEvents: [record('existing', '2026-01-01', recorded)],
    activityProposals: ({ garden: current }) => {
      const currentBed = current.beds[0];
      return [
        ...(currentBed.xCm === originalBed.xCm ? [] : [{
          type: 'layout', bedId: currentBed.id,
          changes: [{ facet: 'bed', bed: currentBed.id, area: null, before: originalBed, after: currentBed }],
        }]),
        { type: 'mulch', bedId: currentBed.id, areaId: area.id, changes: [
          { facet: 'mulch', bed: currentBed.id, area: area.id, before: [], after: updatedArea.mulch },
        ] },
      ];
    },
  });
  await editDraft();
  await move(75);
  await click('Plan draft');
  const [layout, mulch] = planRows();
  assert.match(layout.querySelector('legend').textContent, /^Layout work/);
  await choosePlanDate(mulch, '2026-11-25');
  await change(mulch.querySelector('textarea'), 'Use the straw first.');
  await act(async () => rowButton(layout, 'Remove from schedule').click());
  assert.equal(f().drafts[0].document.beds[0].xCm, 75);
  assert.match(currentForm().textContent, /Pending activity removals/);
  await click('Save draft changes');
  assert.deepEqual(f().drafts[0].document.beds, [draftBed]);
  assert.equal(planRows().length, 1);
  assert.equal(planRows()[0].querySelector('textarea').value, 'Use the straw first.');
  assert.equal(planDay(planRows()[0], '2026-11-25').getAttribute('aria-pressed'), 'true');
  assert.doesNotMatch(currentForm().textContent, /Removed suggestions|Layout work/);
});

test('removing an add-bed activity deletes the new bed, its planned areas, and seedbed links', async () => {
  const row = patternArea('single', { lengthCm: 100 });
  const newBed = { ...garden.beds[0], id: 'new-bed', name: 'New bed', xCm: 150, areaPlan: patternPlan(row) };
  const saved = draft('draft-a', 'Spring', { ...garden, beds: [...garden.beds, newBed] });
  saved.document.seedbed = { links: [{ bedId: newBed.id, areaId: row.id, cropKey: row.pattern.plant.id }], manual: [] };
  await open({
    drafts: [saved],
    activityProposals: ({ garden: current }) => current.beds.some(bed => bed.id === newBed.id) ? [{
      type: 'layout', bedId: newBed.id, changes: [
        { facet: 'bed', bed: newBed.id, area: null, before: null, after: newBed },
        { facet: 'area', bed: newBed.id, area: row.id, before: null, after: row },
      ],
    }, ...plantingProposalsFor({ garden: current })] : [],
  });
  await editDraft();
  await click('Plan draft');
  const layout = activityRow('Layout work');
  assert.equal(planRows().length, 3);
  assert.equal(layout.querySelector('legend').textContent, 'Layout work');
  await act(async () => rowButton(layout, 'Remove from schedule').click());
  await click('Back to draft');
  await click('Save and leave');
  assert.deepEqual(f().drafts[0].document.beds, garden.beds);
  assert.deepEqual(f().drafts[0].document.seedbed, { links: [], manual: [] });
  assert.equal(f().planWrites, undefined);
  await click('Plan draft');
  assert.equal(planRows().length, 0);
  assert.doesNotMatch(currentForm().textContent, /Removed suggestions/);
});

test('removing planting and mulch activities restores only those editor objects', async () => {
  const original = patternArea('single', { lengthCm: 100, mulch: [mulchArea().layers[0]] });
  const edited = { ...original, mulch: mulchArea().layers, pattern: { ...original.pattern,
    plant: { ...original.pattern.plant, id: 'new-crop', name: 'New crop' } } };
  const recorded = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(original) }] };
  await open({
    garden: recorded, historyEvents: [record('existing', '2026-01-01', recorded)],
    drafts: [draft('draft-a', 'Spring', { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(edited) }] })],
    activityProposals: ({ garden: current }) => {
      const area = current.beds[0].areaPlan.areas[0];
      return [
        ...(area.pattern.plant.id !== original.pattern.plant.id ? [{
          type: 'planting', bedId: garden.beds[0].id, areaId: area.id,
          changes: [{ facet: 'crop', bed: garden.beds[0].id, area: area.id, before: { pattern: original.pattern }, after: { pattern: edited.pattern } }],
        }] : []),
        ...(area.mulch.length !== original.mulch.length ? [{
          type: 'mulch', bedId: garden.beds[0].id, areaId: area.id,
          changes: [{ facet: 'mulch', bed: garden.beds[0].id, area: area.id, before: original.mulch, after: edited.mulch }],
        }] : []),
      ];
    },
  });
  await editDraft();
  await click('Plan draft');
  const [planting, mulch] = planRows();
  await act(async () => rowButton(planting, 'Remove from schedule').click());
  await act(async () => rowButton(mulch, 'Remove from schedule').click());
  await click('Save draft changes');
  assert.deepEqual(f().drafts[0].document.beds[0].areaPlan.areas, [original]);
  assert.equal(planRows().length, 0);
});

test('removing a manual activity with no editor object preserves the selected bed', async () => {
  await open();
  await editDraft();
  await manualPlan();
  const [manual] = planRows();
  await change(field('Title'), 'Check the beds');
  await act(async () => rowButton(manual, 'Remove from schedule').click());
  await click('Save draft changes');
  assert.equal(planRows().length, 0);
  assert.equal(f().draftWrites, undefined);
  assert.equal(f().planWrites, undefined);
  assert.deepEqual(f().drafts[0].document.beds, garden.beds);
});

test('saving transplant removal deletes an empty area and keeps the sowing date, quantity, and notes', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.activityProposals = plantingProposalsFor;
  fixture.drafts[0].document.seedbed.manual.push({ plant: fixture.plant, seeds: 3 });
  const original = structuredClone(fixture.drafts[0].document);
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const [transplant, sowing] = transplantAndSowing();
  const planned = Number(sowing.textContent.match(/(\d+) seeds to sow/)[1]);
  await choosePlanDate(sowing, '2026-03-20');
  await change(sowing.querySelector('textarea'), 'Keep the spare seedlings.');
  await choosePlanDate(transplant, '2026-04-18');
  assert.match(sowing.textContent, /Transplant date · Apr 18, 2026/);
  await act(async () => rowButton(transplant, 'Remove from schedule').click());
  assert.deepEqual(planRows(), [sowing]);
  assert.equal(planDay(sowing, '2026-03-20').getAttribute('aria-pressed'), 'true');
  assert.doesNotMatch(sowing.textContent, /Transplant date ·|Add transplant/);
  assert.match(currentForm().textContent, /Pending crop removals.*An area is removed if it has no crops or mulch left/s);
  assert.equal(button('Schedule activities').disabled, true);
  assert.deepEqual(f().drafts[0].document, original);
  await click('Undo removal of Transplant · Area 1');
  const [restoredTransplant, sameSowing] = transplantAndSowing();
  assert.equal(sameSowing, sowing);
  assert.match(restoredTransplant.textContent, /Selected date · Apr 18, 2026/);
  await act(async () => rowButton(restoredTransplant, 'Remove from schedule').click());
  await click('Save draft changes');
  const saved = f().drafts[0].document;
  assert.deepEqual(saved.beds[0].areaPlan.areas, []);
  assert.equal(saved.beds[0].id, fixture.bed.id);
  assert.deepEqual(saved.seedbed, { links: [], manual: [{ plant: fixture.plant, seeds: planned }] });
  const [unassigned] = planRows();
  assert.equal(planRows().length, 1);
  assert.equal(planDay(unassigned, '2026-03-20').getAttribute('aria-pressed'), 'true');
  assert.equal(unassigned.querySelector('textarea').value, 'Keep the spare seedlings.');
  await submit();
  assert.deepEqual(f().planWrites.map(({ details }) => [details.activityType, details.plannedDate]),
    [['seedbed_sowing', '2026-03-20']]);
  const [line] = f().planWrites[0].details.seedbedPlan;
  assert.equal(line.plant.id, fixture.plant.id);
  assert.deepEqual([line.planned, line.buffer, line.sources], [planned, planned, []]);
  assert.equal(f().draftWrites.length, 1);
  await click('Plan draft');
  assert.equal(planRows().length, 0);
});

test('transplant removal retains a mulched area and its already scheduled sowing without proposing a second batch', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const area = fixture.drafts[0].document.beds[0].areaPlan.areas[0];
  area.mulch = mulchArea().layers;
  fixture.activityProposals = plantingProposalsFor;
  fixture.drafts[0].document.seedbed.manual.push({ plant: fixture.plant, seeds: 2 });
  await open(fixture);
  await editDraft();
  await click('Advice');
  const card = visible('#garden-advice article').find(item => item.querySelector('h3')?.textContent.startsWith('Seedbed sowing'));
  await act(async () => card.querySelector('button').click());
  await choosePlanDate(planRows()[0], '2026-03-15');
  await submit();
  assert.equal(f().tasks.length, 1);
  const scheduled = structuredClone(f().tasks[0]);
  await click('Plan draft');
  assert.equal(planRows().length, 1);
  await act(async () => rowButton(planRows()[0], 'Remove from schedule').click());
  await click('Save draft changes');
  const saved = f().drafts[0].document;
  assert.equal(saved.beds[0].areaPlan.areas[0].id, area.id);
  assert.equal(saved.beds[0].areaPlan.areas[0].kind, 'unplanted');
  assert.deepEqual(saved.beds[0].areaPlan.areas[0].mulch, area.mulch);
  assert.deepEqual(saved.seedbed, { links: [], manual: [{ plant: fixture.plant, seeds: 2 }] });
  assert.deepEqual(f().tasks, [scheduled]);
  assert.equal(planRows().length, 0);
  assert.match(currentForm().textContent, /Seedbed sowing.*Scheduled/s);
});

test('transplant removal keeps other crops in a mixed area and the sowing links for other destinations', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const mixed = patternArea('sections');
  mixed.pattern.entries[0].plant = fixture.plant;
  const second = patternArea('single', { id: 'keep', yCm: 200, lengthCm: 100 });
  const bed = { ...fixture.bed, lengthCm: 300, areaPlan: patternPlan(mixed, second) };
  fixture.drafts[0].document.beds = [bed];
  fixture.drafts[0].document.seedbed.links.push({ bedId: bed.id, areaId: second.id, cropKey: fixture.plant.id });
  fixture.activityProposals = plantingProposalsFor;
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const [first, sowing] = transplantAndSowing();
  const planned = Number(sowing.textContent.match(/(\d+) seeds to sow/)[1]);
  await act(async () => rowButton(first, 'Remove from schedule').click());
  await click('Save draft changes');
  const saved = f().drafts[0].document;
  const [retainedArea, unchanged] = saved.beds[0].areaPlan.areas;
  assert.equal(retainedArea.id, mixed.id);
  assert.deepEqual(retainedArea.pattern, { kind: 'single', plant: mixed.pattern.entries[1].plant, plantSpacingCm: 30 });
  assert.deepEqual(unchanged, second);
  assert.deepEqual(saved.seedbed.links, [{ bedId: bed.id, areaId: second.id, cropKey: fixture.plant.id }]);
  const pendingSowing = planRows().find(row => row.querySelector('legend').textContent.startsWith('Seedbed sowing'));
  assert.match(pendingSowing.textContent, new RegExp(`${planned} seeds to sow`));
  assert.match(pendingSowing.textContent, /Herbs · Area 2/);
  assert.doesNotMatch(pendingSowing.textContent, /Herbs · Area 1/);
  assert.ok(planRows().some(row => row.querySelector('legend').textContent === 'Transplant · Area 2'));
});

test('saving both removals deletes the empty destination and its sowing quantities', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.activityProposals = plantingProposalsFor;
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const [transplant, sowing] = transplantAndSowing();
  await act(async () => rowButton(sowing, 'Remove from schedule').click());
  await act(async () => rowButton(transplant, 'Remove from schedule').click());
  await click('Back to draft');
  await click('Save and leave');
  assert.equal(currentForm(), undefined);
  assert.deepEqual(f().drafts[0].document.beds[0].areaPlan.areas, []);
  assert.deepEqual(f().drafts[0].document.seedbed, { links: [], manual: [] });
  assert.equal(f().planWrites, undefined);
  await click('Plan draft');
  assert.equal(planRows().length, 0);
  assert.doesNotMatch(currentForm().textContent, /Removed suggestions/);
});

test('save and leave saves a removal and keeps an edited, undated transplant in Plan', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(transplantReadinessFixture());
  await editDraft();
  await click('Plan draft');
  const [transplant, sowing] = transplantAndSowing();
  await change(transplant.querySelector('textarea'), 'Water after transplanting.');
  await act(async () => rowButton(sowing, 'Remove from schedule').click());
  await click('Back to draft');
  assert.match(document.querySelector('dialog[open]').textContent, /apply the pending removals and keep the other activities as draft work/);
  await click('Save and leave');
  assert.equal(currentForm(), undefined);
  assert.equal(f().planWrites, undefined);
  assert.equal(f().draftWrites.length, 1);
  assert.equal(f().drafts[0].document.seedbed.links[0].transplantOnly, true);
  await click('Plan draft');
  assert.equal(planRows().length, 1);
  assert.equal(planRows()[0].querySelector('textarea').value, 'Water after transplanting.');
  assert.doesNotMatch(planRows()[0].textContent, /Selected date/);
  await click('Back to draft');
  assert.equal(document.querySelector('dialog[open]'), null);
});

test('save and leave keeps draft dates and manual activities without scheduling either', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  await choosePlanDate(planRows()[0], '2026-03-20');
  await click('Add activity');
  await change(planRows().find(row => row.querySelector('select')).querySelector('input[maxlength="120"]'), 'Check the greenhouse');
  await click('Back to draft');
  await click('Save and leave');
  assert.equal(currentForm(), undefined);
  assert.equal(f().planWrites, undefined);
  assert.equal(f().draftWrites, undefined);
  assert.deepEqual(f().tasks, []);
  await act(async () => root.unmount());
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const [manual, sowing] = planRows();
  assert.equal(planDay(sowing, '2026-03-20').getAttribute('aria-pressed'), 'true');
  assert.equal(planCalendar(manual).querySelector('[aria-pressed="true"]'), null);
  assert.match(manual.querySelector('legend').textContent, /Check the greenhouse/);
  await choosePlanDate(sowing, '2026-03-20');
  await click('Back to draft');
  assert.equal(document.querySelector('dialog[open]'), null);
});

for (const recorded of [false, true]) {
  test(`Plan shows Italian activity labels and colors by bed in the ${recorded ? 'recorded' : 'editable'} draft`, async t => {
    t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
    const [herbs] = garden.beds;
    const greens = { ...herbs, id: 'bed-b', name: 'Greens', xCm: 150 };
    const saved = { ...garden, beds: [herbs, greens] };
    const spring = draft('draft-a', 'Spring', saved);
    const task = { gardenId: saved.id, sourceDraftId: spring.id, plannedSourceVersion: spring.version,
      activityType: 'care', notes: '', version: 1, plannedDate: '2026-03-10' };
    const history = record('existing', '2026-03-10', saved);
    await open({ locale: 'it', garden: saved, drafts: [spring], activityProposals: [],
      historyEvents: [recorded ? { ...history, sourceDraftId: spring.id, sourceDraftVersion: spring.version } : history],
      tasks: [
        { ...task, id: 'water-herbs', bedId: herbs.id, order: 1, title: 'Water herbs', status: 'completed', completedDate: task.plannedDate },
        { ...task, id: 'weed-herbs', bedId: herbs.id, order: 2, title: 'Weed herbs', status: 'cancelled' },
        { ...task, id: 'water-greens', bedId: greens.id, order: 3, title: 'Water greens', status: 'completed', completedDate: task.plannedDate },
        { ...task, id: 'weed-greens', bedId: greens.id, order: 4, title: 'Weed greens', status: 'planned' },
      ],
    });
    await editDraft();
    await click('Pianifica bozza');
    assert.equal(Boolean(currentForm()), !recorded);
    const groups = [...document.querySelectorAll('[data-draft-activity-group]')];
    assert.deepEqual(groups.map(group => group.querySelector('summary h3 > span:nth-child(2)').textContent),
      ['Tutto eseguito', 'Tutto pianificato']);
    for (const [group, color, darkBorder, darkBackground] of [
      [groups[0], 'green', 800, 950],
      [groups[1], 'amber', 700, 900],
    ]) {
      assert.ok(group.classList.contains(`border-${color}-300`));
      assert.ok(group.classList.contains(`dark:border-${color}-${darkBorder}`));
      const { classList } = group.querySelector('summary');
      assert.ok(classList.contains(`bg-${color}-50`));
      assert.ok(classList.contains(`dark:bg-${color}-${darkBackground}`));
    }
  });
}

test('Unplan returns one activity to the editable draft and leaves the matching transplant scheduled', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const before = structuredClone(fixture.drafts[0]);
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const [transplant, sowing] = transplantAndSowing();
  await choosePlanDate(sowing, '2026-03-20');
  await choosePlanDate(transplant, '2026-04-25');
  await change(sowing.querySelector('textarea'), 'Keep the tray indoors.');
  await submit();
  const [original, partner] = structuredClone(f().tasks);
  await click('Plan draft');
  const group = currentForm().querySelector('[data-draft-activity-group]');
  assert.match(group.querySelector('summary').textContent, /All planned/);
  assert.ok(group.classList.contains('border-amber-300'));
  assert.ok(group.querySelector('summary').classList.contains('bg-amber-50'));
  await click('Unplan · Seedbed sowing · Type A');
  assert.match(group.querySelector('summary').textContent, /1 of 2 to plan/);
  assert.ok(group.classList.contains('border-stone-200'));
  assert.deepEqual(f().tasks, [partner]);
  assert.deepEqual(f().drafts[0], before);
  assert.equal(f().draftWrites, undefined);
  assert.equal(planRows().length, 1);
  assert.equal(planDay(planRows()[0], '2026-03-20').getAttribute('aria-pressed'), 'true');
  assert.equal(planRows()[0].querySelector('textarea').value, 'Keep the tray indoors.');
  assert.match(currentForm().textContent, /back in the draft and ready to edit/);
  await click('Back to draft');
  assert.equal(document.querySelector('dialog[open]'), null);
  const updatedFixture = f();
  await act(async () => root.unmount());
  await open(updatedFixture);
  await editDraft();
  await click('Plan draft');
  assert.equal(planRows().length, 1);
  assert.equal(planDay(planRows()[0], '2026-03-20').getAttribute('aria-pressed'), 'true');
  await choosePlanDate(planRows()[0], '2026-03-25');
  await change(planRows()[0].querySelector('input[maxlength="120"]'), 'Seedbed first batch');
  await click('Back to draft');
  await click('Save and leave');
  assert.deepEqual(f().tasks, [partner]);
  assert.equal(f().planWrites.length, 2);
  await click('Plan draft');
  assert.equal(planRows().length, 1);
  await submit();
  assert.equal(f().planWrites.length, 3);
  const replacement = f().tasks.find(task => task.id !== partner.id);
  assert.notEqual(replacement.id, original.id);
  assert.deepEqual([replacement.plannedDate, replacement.title, replacement.notes],
    ['2026-03-25', 'Seedbed first batch', 'Keep the tray indoors.']);
  assert.deepEqual(replacement.seedbedPlan, original.seedbedPlan);
  assert.deepEqual(f().tasks[0], partner);
});

test('a returned manual activity keeps its editable type and checklist after a lost response and reload', async () => {
  const fixture = transplantReadinessFixture();
  fixture.activityProposals = [];
  fixture.tasks = [{
    id: 'existing', gardenId: garden.id, sourceDraftId: 'draft-a', bedId: '', activityType: 'care',
    status: 'planned', title: 'Water seedlings', notes: 'Water in the morning', version: 1, order: 1,
    plannedDate: '2026-03-21', workRecap: 'Check the greenhouse', workItems: [{ id: 'water', text: 'Fill the watering can', done: true }],
  }];
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  f().unplanSave = () => { throw Error('Unplan failed'); };
  await click('Unplan · Water seedlings');
  assert.equal(f().tasks.length, 1);
  assert.equal(planRows().length, 0);
  await click('Back to draft');
  await click('Plan draft');
  assert.equal(planRows().length, 0);
  delete f().unplanSave;
  f().unplanResponse = () => { throw Error('Response lost'); };
  await click('Unplan · Water seedlings');
  assert.equal(f().tasks.length, 0);
  assert.equal(planRows().length, 0);
  const updatedFixture = f();
  await act(async () => root.unmount());
  await open(updatedFixture);
  await editDraft();
  await click('Plan draft');
  const [returned] = planRows();
  assert.equal(returned.querySelector('select').value, 'care');
  assert.equal(planDay(returned, '2026-03-21').getAttribute('aria-pressed'), 'true');
  assert.match(returned.textContent, /Fill the watering can/);
  assert.equal(returned.querySelector('input[type=checkbox]').checked, true);
  assert.equal(returned.querySelector('textarea').value, 'Water in the morning');
  assert.equal(f().planWrites, undefined);
});

test('recording the whole draft makes that Plan version read-only without scheduling draft edits', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.tasks = [{
    id: 'existing', gardenId: garden.id, sourceDraftId: 'draft-a', bedId: '', activityType: 'care',
    status: 'planned', title: 'Water seedlings', notes: '', version: 1, order: 1, plannedDate: '2026-03-21',
  }];
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  await choosePlanDate(planRows()[0], '2026-03-20');
  await click('Back to draft');
  await click('Save and leave');
  await draftAction('Record this draft without scheduling');
  await act(async () => field('I confirm').click());
  const date = currentForm().querySelector('input[type="date"]');
  const before = f().historyEvents.length;
  assert.equal(date.max, day());
  await change(date, '2026-03-20');
  assert.equal(date.validity.rangeOverflow, true);
  await submit();
  assert.match(currentForm().querySelector('[role="alert"]').textContent, /Choose today or an earlier date/);
  assert.equal(f().historyEvents.length, before);
  await change(date, day());
  await submit();
  assert.equal(f().historyEvents.length, before + 1);
  assert.equal(f().planWrites, undefined);
  assert.equal(f().tasks.length, 1);
  await editDraft();
  await click('Plan draft');
  const plan = visible('[data-workspace-screen="draft-planner"]')[0];
  assert.match(plan.textContent, /This draft version has been recorded/);
  assert.match(plan.textContent, /Water seedlings/);
  assert.equal(button('Unplan · Water seedlings'), undefined);
  assert.equal(button('Schedule activities'), undefined);
  assert.equal(currentForm(), undefined);
  await click('Back to draft');
  await move(75);
  await click('Plan draft');
  assert.ok(button('Unplan · Water seedlings'));
});

function plantingProposalsFor({ garden: { beds } }) {
  return beds.flatMap(bed => (bed.areaPlan?.areas ?? []).filter(area => area.kind === 'rows').map(area => ({
    type: 'planting', bedId: bed.id, areaId: area.id,
    changes: [{ facet: 'crop', bed: bed.id, area: area.id, before: null, after: { pattern: area.pattern } }],
  })));
}

test('staged sowing removal can be undone or discarded, and save and leave clears the crop in the draft', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const original = fixture.drafts[0].document.beds[0].areaPlan.areas[0];
  original.mulch = mulchArea().layers;
  const initialDocument = structuredClone(fixture.drafts[0].document);
  fixture.activityProposals = source => [...plantingProposalsFor(source), {
    type: 'mulch', bedId: fixture.bed.id, areaId: original.id,
    changes: [{ facet: 'mulch', bed: fixture.bed.id, area: original.id, before: [], after: original.mulch }],
  }];
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  await choosePlanDate(activityRow('Seedbed sowing'), '2026-03-20');
  assert.equal(rowButton(activityRow('Seedbed sowing'), 'Remove crops from draft').closest('details').open, false);
  await stageSowingCropRemoval();
  const summary = currentForm().querySelector('section[aria-labelledby]');
  assert.match(summary.textContent, /Pending sowing removals.*Type A.*Herbs · Area 1/s);
  assert.equal(document.activeElement, summary);
  assert.equal(button('Schedule activities').disabled, true);
  assert.equal(f().draftWrites, undefined);
  await click('Undo removal of Seedbed sowing · Type A');
  assert.equal(document.activeElement, activityRow('Seedbed sowing'));
  assert.match(activityRow('Seedbed sowing').textContent, /Selected date · Mar 20, 2026/);
  await stageSowingCropRemoval();
  await click('Back to draft');
  await click('Discard and leave');
  assert.deepEqual(f().drafts[0].document, initialDocument);
  assert.equal(f().draftWrites, undefined);

  await click('Plan draft');
  await stageSowingCropRemoval();
  await click('Back to draft');
  await click('Save and leave');
  assert.equal(currentForm(), undefined);
  assert.equal(f().draftWrites.length, 1);
  assert.equal(f().draftWrites[0].version, 1);
  assert.equal(f().planWrites, undefined);
  const updated = f().drafts[0].document;
  const { pattern, rowCount, rowSpacingCm, rowDirection, ...area } = original;
  assert.deepEqual(updated.beds[0].areaPlan.areas, [{ ...area, kind: 'unplanted', prepared: true }]);
  assert.deepEqual(updated.seedbed, { links: [], manual: [] });
  await click('Plan draft');
  assert.match(visible('[data-draft-seedbed]')[0].textContent, /Plan a sowing from a transplant card/);
  assert.deepEqual(planRows().map(row => row.querySelector('legend').textContent), ['Mulch · Area 1']);
});

test('saving a shared sowing removal preserves other cultivars, mulch, and unaffected activity edits', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const early = { ...fixture.plant, cultivarId: 'early', cultivarName: 'Early', cultivarVersion: 1 };
  const late = { ...fixture.plant, cultivarId: 'late', cultivarName: 'Late', cultivarVersion: 1 };
  const mixed = patternArea('sections', { mulch: mulchArea().layers });
  mixed.pattern.entries[0].plant = early;
  mixed.pattern.entries[1].plant = late;
  const second = patternArea('single', { id: 'second', yCm: 200, lengthCm: 100 });
  second.pattern.plant = early;
  const third = patternArea('single', { id: 'third', yCm: 300, lengthCm: 100 });
  const bed = { ...fixture.bed, lengthCm: 400, areaPlan: patternPlan(mixed, second, third) };
  fixture.garden.beds = [bed];
  fixture.drafts[0].document.beds = [bed];
  const earlyLinks = [mixed, second].map(area => ({ bedId: bed.id, areaId: area.id, cropKey: `${early.id}:early` }));
  const lateLink = { bedId: bed.id, areaId: mixed.id, cropKey: `${late.id}:late` };
  fixture.drafts[0].document.seedbed = {
    links: [...earlyLinks, lateLink],
    manual: [{ plant: early, seeds: 4 }, { plant: late, seeds: 3 }],
  };
  fixture.activityProposals = source => [...plantingProposalsFor(source), {
    type: 'mulch', bedId: bed.id, areaId: third.id,
    changes: [{ facet: 'mulch', bed: bed.id, area: third.id, before: [], after: mulchArea().layers }],
  }];
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const earlySowing = planRows().find(row => row.querySelector('legend').textContent === 'Seedbed sowing · Type A · Early');
  const mulch = planRows().find(row => row.querySelector('legend').textContent.startsWith('Mulch'));
  await choosePlanDate(mulch, '2026-03-25');
  await change(mulch.querySelector('textarea'), 'Cover the paths first.');
  await stageSowingCropRemoval(earlySowing);
  const summary = currentForm().querySelector('section[aria-labelledby]');
  assert.match(summary.textContent, /Early.*Herbs · Area 1.*Herbs · Area 2.*Extra seeds to remove · 4/s);
  assert.doesNotMatch(summary.textContent, /Late/);
  await click('Back to draft');
  assert.equal(button('Save and leave').disabled, false);
  await click('Stay');
  await click('Save draft changes');
  assert.equal(f().draftWrites.length, 1);
  assert.equal(f().planWrites, undefined);
  const saved = f().drafts[0].document;
  assert.deepEqual(saved.seedbed, { links: [lateLink], manual: [{ plant: late, seeds: 3 }] });
  const [trimmed, unplanted, untouched] = saved.beds[0].areaPlan.areas;
  const { pattern: oldPattern, ...mixedSettings } = mixed;
  assert.deepEqual(trimmed, { ...mixedSettings, pattern: { kind: 'single', plant: late, plantSpacingCm: 30 } });
  assert.equal(unplanted.kind, 'unplanted');
  assert.equal(unplanted.id, second.id);
  assert.deepEqual(untouched, third);
  const headings = planRows().map(row => row.querySelector('legend').textContent);
  assert.ok(headings.some(title => title.startsWith('Seedbed sowing') && title.includes('Late')));
  assert.ok(headings.every(title => !title.includes('Early') && title !== 'Transplant · Area 2'));
  assert.equal(planDay(mulch, '2026-03-25').getAttribute('aria-pressed'), 'true');
  assert.equal(mulch.querySelector('textarea').value, 'Cover the paths first.');
  for (const row of planRows().filter(row => row !== mulch)) await choosePlanDate(row, '2026-03-28');
  await submit();
  assert.ok(f().planWrites.every(write => write.source.version === 2));
  assert.equal(f().planWrites.find(write => write.details.activityType === 'mulch').details.notes, 'Cover the paths first.');
});

test('removing a manually added extras-only sowing clears the extra seeds and keeps the bed', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.drafts[0].document.seedbed = { links: [], manual: [{ plant: fixture.plant, seeds: 7 }] };
  fixture.activityProposals = [];
  const beds = structuredClone(fixture.drafts[0].document.beds);
  await open(fixture);
  await editDraft();
  await manualPlan();
  await change(field('Activity'), 'seedbed_sowing');
  await stageSowingCropRemoval(planRows().find(row => row.querySelector('select')));
  assert.match(currentForm().textContent, /Extra seeds to remove · 7/);
  await click('Save draft changes');
  assert.equal(f().draftWrites.length, 1);
  assert.deepEqual(f().drafts[0].document.seedbed, { links: [], manual: [] });
  assert.deepEqual(f().drafts[0].document.beds, beds);
  assert.equal(planRows().length, 0);
});

test('a stale draft leaves the removal staged and preserves the newer draft', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(transplantReadinessFixture());
  await editDraft();
  await click('Plan draft');
  await stageSowingCropRemoval();
  f().drafts[0].version += 1;
  f().drafts[0].document.seedbed.manual.push({ plant: f().plant, seeds: 5 });
  const latest = structuredClone(f().drafts[0]);
  await click('Save draft changes');
  assert.deepEqual(f().drafts[0], latest);
  assert.match(currentForm().querySelector('[role=alert]').textContent, /Draft changed/);
  assert.match(currentForm().textContent, /Pending sowing removals/);
  assert.equal(button('Schedule activities').disabled, true);
  assert.equal(f().planWrites, undefined);
});

test('a removal that produces invalid planting geometry keeps the existing draft intact', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const area = patternArea('in-row', { widthCm: 500, lengthCm: 1500, rowCount: 90, rowSpacingCm: 5 });
  area.pattern.entries[0].plantSpacingCm = 5;
  area.pattern.entries[1].plantSpacingCm = 80;
  const bed = { ...fixture.bed, widthCm: 500, lengthCm: 1500, areaPlan: patternPlan(area) };
  fixture.garden.beds = [bed];
  fixture.garden.dimensions = { widthCm: 500, lengthCm: 1500 };
  fixture.drafts[0].document.beds = [bed];
  fixture.drafts[0].document.dimensions = fixture.garden.dimensions;
  fixture.drafts[0].document.seedbed.links[0].cropKey = area.pattern.entries[1].plant.id;
  fixture.activityProposals = plantingProposalsFor;
  const initial = structuredClone(fixture.drafts[0]);
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  await stageSowingCropRemoval();
  await click('Save draft changes');
  assert.match(currentForm().querySelector('[role=alert]').textContent, /exceeds 20,000 candidate plants/);
  assert.equal(f().draftWrites, undefined);
  assert.deepEqual(f().drafts[0], initial);
  assert.match(currentForm().textContent, /Pending sowing removals/);
});

test('retrying a failed review after saving a crop removal reads the updated draft without writing it again', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  let canRead = false;
  fixture.activityProposals = source => {
    if (source.version > 1 && !canRead) throw Error('Review unavailable');
    return plantingProposalsFor(source);
  };
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  await stageSowingCropRemoval();
  await click('Save draft changes');
  assert.equal(f().draftWrites.length, 1);
  assert.equal(button('Schedule activities').disabled, true);
  assert.match(currentForm().textContent, /The draft was saved. Refresh Plan/);
  canRead = true;
  await click('Refresh calendar');
  assert.equal(f().draftWrites.length, 1);
  assert.equal(planRows().length, 0);
  assert.match(currentForm().textContent, /Draft changes saved/);
});

test('a focused transplant asks which previously scheduled sowing batch to use', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const { plant, bed, area } = fixture;
  const task = (id, plannedDate, crop = plant, destination = area.id) => ({
    id, gardenId: garden.id, sourceDraftId: 'draft-a', bedId: '', activityType: 'seedbed_sowing', status: 'planned',
    title: id, notes: '', version: 1, order: 1, plannedDate, seedbedPlan: [{
      plant: crop, planned: 5, buffer: 0, sources: [{ bedId: bed.id, bedName: bed.name, areaId: destination, areaNumber: 1, count: 5 }],
    }],
  });
  await open({ ...fixture, tasks: [
    task('First sowing', '2026-03-10'), task('Second sowing', '2026-03-20'),
    task('Different cultivar', '2026-03-10', { ...plant, cultivarId: 'other' }),
    task('Different area', '2026-03-10', plant, 'area-other'),
  ] });
  await editDraft();
  await click('Advice');
  const card = visible('#garden-advice article').find(item => item.querySelector('h3')?.textContent.startsWith('Transplanting'));
  await act(async () => card.querySelector('button').click());
  const [transplant] = planRows();
  const heading = transplant.querySelector('section[aria-label="Seedbed timing"]');
  const batch = heading.querySelector('select');
  assert.deepEqual([...batch.options].map(option => option.value), ['', 'First sowing', 'Second sowing']);
  assert.match(transplant.textContent, /Choose the sowing batch to estimate/);
  assert.match(transplant.textContent, /Use suggested date · May 2, 2026/);
  await change(batch, 'Second sowing');
  assert.match(transplant.textContent, /Sowing date · Mar 20, 2026/);
  assert.match(transplant.textContent, /Estimated seedling readiness · Apr 19.*May 4/);
  assert.match(transplant.textContent, /Use suggested date/);
  await choosePlanDate(transplant, '2026-05-05');
  assert.match(transplant.textContent, /Estimated sowing window · Mar 21.*Apr 5/);
  assert.doesNotMatch(transplant.textContent, /Add seedbed sowing/);
  assert.equal(planRows().length, 1);
});

test('green manure profiles suggest seasonal cutting checks and keep chosen dates when scheduling the linked work', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const firstCrop = patternArea('single').pattern.plant;
  const secondCrop = { ...firstCrop, id: 'cover-crop-b', name: 'Cover crop B' };
  const area = {
    id: 'green-area', xCm: 0, yCm: 0, widthCm: 100, lengthCm: 100, name: '', kind: 'broadcast',
    purpose: 'green_manure', density: 12, densityUnit: 'g_m2', mulch: [],
    sowing: { kind: 'mixture', mixture: { id: 'mix', name: 'Garden cover', notes: '', version: 1,
      components: [{ plant: firstCrop, percentage: 75 }, { plant: secondCrop, percentage: 25 }] } },
  };
  const bed = { ...garden.beds[0], areaPlan: patternPlan(area) };
  const doc = { ...garden, beds: [bed], location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' } };
  const after = { kind: area.kind, purpose: area.purpose, density: area.density, densityUnit: area.densityUnit, sowing: area.sowing };
  const proposal = { type: 'planting', bedId: bed.id, areaId: area.id,
    changes: [{ facet: 'crop', bed: bed.id, area: area.id, before: null, after }] };
  const references = adviceReferences();
  references.plant_types[0].moon_preference = null;
  references.calendar_windows[0].start_month = 4;
  references.calendar_windows[0].end_month = 10;
  references.plant_types.push({ id: secondCrop.id, moon_preference: null });
  references.plant_calendar_entries.push({ ...references.plant_calendar_entries[0], id: 'cover-b', plant_type_id: secondCrop.id });
  references.calendar_windows.push({ id: 'cover-b-window', calendar_entry_id: 'cover-b', start_month: 4, end_month: 5 });
  await open({ garden: doc, drafts: [draft('draft-a', 'Cover', doc)], references, greenManurePlanning: true, activityProposals: [proposal] });
  await editDraft();
  await click('Plan draft');
  const row = planRows()[0];
  assert.match(row.textContent, /Garden cover · 12 g total.*Type A · 9 g.*Cover crop B · 3 g/s);
  await choosePlanDate(row, '2026-10-01');
  await change(field('Green manure profile'), 'autumn');
  assert.match(activityRow('Cut green manure').textContent, /Apr 1.*May 31, 2027/);
  assert.match(row.textContent, /choose a date on the calendar/);
  await change(field('Green manure profile'), '');
  await choosePlanDate(row, '2026-04-01');
  await change(field('Green manure profile'), 'spring');
  assert.match(activityRow('Cut green manure').textContent, /May 13.*Jun 3, 2026/);
  assert.match(row.textContent, /Apr 1.*May 31, 2026/);
  const cutCalendar = () => activityRow('Cut green manure');
  await act(async () => planCalendar(cutCalendar()).querySelector('[aria-label="Previous work month"]').click());
  assert.equal(planDay(cutCalendar(), '2026-03-31').disabled, true);
  await choosePlanDate(cutCalendar(), '2026-05-17');
  await change(field('Next crop date'), '2026-05-16');
  assert.match(cutCalendar().textContent, /The next crop is planned before the green manure cut/);
  await click('Save draft changes');
  await click('Back to draft');
  await click('Plan draft');
  assert.equal(field('Green manure profile').value, 'spring');
  assert.equal(planDay(cutCalendar(), '2026-05-17').getAttribute('aria-pressed'), 'true');
  assert.equal(rowButton(cutCalendar(), 'Schedule').disabled, true);
  await act(async () => rowButton(activityRow('Sow green manure'), 'Schedule').click());
  assert.equal(f().tasks.length, 1);
  assert.equal(planDay(cutCalendar(), '2026-05-17').getAttribute('aria-pressed'), 'true');
  assert.equal(rowButton(cutCalendar(), 'Schedule').disabled, false);
  await act(async () => rowButton(cutCalendar(), 'Schedule').click());
  assert.equal(f().tasks.length, 2);
  await click('Back to draft');
  const [sowing, cut] = f().tasks;
  assert.equal(sowing.activityType, 'planting');
  assert.equal(sowing.plannedDate, '2026-04-01');
  assert.equal(cut.activityType, 'mulch');
  assert.equal(cut.plannedDate, '2026-05-17');
  assert.deepEqual(cut.greenManureCut, { profile: 'spring', sowingId: sowing.id, nextCropDate: '2026-05-16' });

  sowing.status = 'completed';
  sowing.completedDate = '2026-04-15';
  f().activityProposals = [];
  await editDraft();
  await click('Plan draft');
  assert.match(currentForm().textContent, /2026-05-17.*May 27.*Jun 17, 2026/s);
  assert.equal(planRows().length, 0);
  await click('Back to draft');
  cut.status = 'completed';
  cut.completedDate = '2026-06-01';
  f().activityProposals = [proposal];
  await click('Plan draft');
  assert.match(currentForm().textContent, /Completed.*2026-04-15.*Completed.*2026-06-01/s);
  assert.equal(planRows().length, 0);
});

test('garden Notes uses one form for garden, bed, area and compost-bin entries', async () => {
  const area = patternArea('single');
  const bed = { ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(area) };
  const bin = { id: crypto.randomUUID(), name: 'Rear composter', shape: 'cube', sideCm: 60, xCm: 100, yCm: 0 };
  await open({ historyEvents: [record('with-targets', day(), { ...garden, beds: [bed], composters: [bin] })] });
  const targets = [
    { label: 'Garden observation', kind: 'garden' },
    { label: 'Bed observation', kind: 'bed' },
    { label: 'Area observation', kind: 'area' },
    { label: 'Compost observation', kind: 'composter' },
  ];

  async function add(entry) {
    await click('Add note');
    assert.equal(field('Observation date').value, day());
    await change(field('Observation date'), '2020-06-05');
    await change(field('Category'), 'observation');
    await change(currentForm().querySelector('textarea'), entry.label);
    await submit();
    assert.match(document.querySelector('[data-notes-page]').textContent, new RegExp(entry.label));
    assert.deepEqual(f().noteWrites.at(-1).note.target.kind, entry.kind);
    await click('Back to garden');
  }

  await click('Notes');
  await add(targets[0]);
  await act(async () => canvas().onEditBed(bed.id));
  await click('Notes');
  await add(targets[1]);
  await act(async () => globalThis.__editorCanvas.onSelect(area.id));
  const openNotesIn = async panel => {
    const trigger = [...panel.querySelectorAll('button')].find(item => item.textContent.trim() === 'Notes');
    assert.ok(trigger);
    await act(async () => trigger.click());
  };
  await openNotesIn(visible('aside').find(item => item.textContent.includes('Area details')));
  await add(targets[2]);
  assert.equal(f().noteWrites.at(-1).note.target.bedId, bed.id);
  await click('Back to garden');
  await act(async () => canvas().onSelect(bin.id, true));
  await openNotesIn(visible('aside[aria-label="Rear composter"]')[0]);
  await add(targets[3]);

  await click('Notes');
  const dialog = document.querySelector('[data-notes-page]');
  assert.equal(dialog.querySelectorAll('article').length, 4);
  await change(dialog.querySelector('#notes-target-filter'), 'area');
  assert.equal(dialog.querySelectorAll('article').length, 1);
  assert.match(dialog.textContent, /Area observation/);
  await change(dialog.querySelector('#notes-category-filter'), 'uncategorized');
  assert.equal(dialog.querySelectorAll('article').length, 0);
  await change(dialog.querySelector('#notes-category-filter'), 'observation');
  await click('Edit note');
  await change(currentForm().querySelector('textarea'), 'Updated area observation');
  await submit();
  assert.equal(f().noteWrites.at(-1).expectedRevision, 1);
  assert.match(dialog.textContent, /Updated area observation/);
  await click('Delete note');
  await click('Delete note');
  assert.equal(dialog.querySelectorAll('article').length, 0);
});

test('garden Notes retains the draft and retries the same image after an upload error', async () => {
  const uploads = [];
  await open({ photoUpload: async file => { uploads.push(file); if (uploads.length === 1) throw Error('Upload failed'); } });
  await click('Notes');
  await click('Add note');
  await change(currentForm().querySelector('textarea'), 'First tomato');
  const input = currentForm().querySelector('input[type="file"]:not([capture])');
  const selectFile = file => act(async () => {
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await selectFile(new File(['unsupported'], 'notes.txt', { type: 'text/plain' }));
  assert.equal(button('Save note').disabled, true);
  await selectFile(new File(['photo'], 'tomato.png', { type: 'image/png' }));
  assert.ok(currentForm().querySelector('img'));
  await submit();
  assert.match(currentForm().textContent, /Could not save/);
  assert.equal(currentForm().querySelector('textarea').value, 'First tomato');
  assert.equal(f().noteWrites, undefined);
  await submit();
  assert.equal(uploads.length, 2);
  assert.equal(uploads[0].type, 'image/webp');
  assert.equal(uploads[0], uploads[1]);
  assert.match(f().noteWrites[0].note.imagePath, /^garden-a\//);
  assert.match(document.querySelector('[data-notes-page]').textContent, /First tomato/);
});

test('garden Notes stays in the top bar when reviewing the calendar or working in a draft', async () => {
  await open();
  const topBarNotes = () => visible('header[data-page-header] button').find(item => item.textContent.trim() === 'Notes');
  assert.ok(topBarNotes());
  await calendar();
  await change(visible('aside[aria-label="Calendar"] input[type="date"]')[0], '2026-01-01');
  assert.ok(topBarNotes());
  await click('Notes');
  assert.equal(f().noteQueries.at(-1).target, undefined);
  await click('Back to garden');
  await closeCalendar();
  await editDraft();
  assert.ok(topBarNotes());
  await click('Notes');
  assert.equal(f().noteQueries.at(-1).target, undefined);
});

test('Notes preselects the map selection and the selected recorded seedbed crop', async () => {
  const area = patternArea('single');
  const plant = area.pattern.plant;
  const bed = { ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(area) };
  const bin = { id: crypto.randomUUID(), name: 'Rear composter', shape: 'cube', sideCm: 60, xCm: 100, yCm: 0 };
  await open({
    historyEvents: [record('with-targets', day(), { ...garden, beds: [bed], composters: [bin] })],
    seedbedEvents: [{ id: 'sowing', taskId: 'task', date: day(), order: 1, kind: 'seedbed_sowing',
      changes: [{ plant, sown: 12, transplanted: 0, lost: 0, discarded: 0 }] }],
  });
  const openNotes = async () => {
    const trigger = visible('header[data-page-header] button').find(item => item.textContent.trim() === 'Notes');
    assert.ok(trigger);
    await act(async () => trigger.click());
    await click('Add note');
  };
  const verify = async (value, label, save = false) => {
    await openNotes();
    assert.equal(currentForm().querySelector('#note-target-within')?.value ?? field('Location').value, value);
    if (save) {
      await change(currentForm().querySelector('textarea'), label);
      await submit();
    } else await click('Cancel');
    await click('Back to garden');
  };
  await click('Select fixture bed');
  await verify(JSON.stringify(['bed', null, bed.id]));
  await act(async () => canvas().onSelect(bin.id, true));
  await verify(JSON.stringify(['composter', null, bin.id]));
  await act(async () => canvas().onEditBed(bed.id));
  await act(async () => globalThis.__editorCanvas.onSelect(area.id, false));
  await verify(JSON.stringify(['area', bed.id, area.id]));
  await click('Back to garden');
  await switchView('seedbed');
  await verify('seedbed', 'General seedbed note', true);
  await click(plant.name);
  await verify(JSON.stringify(['seedbed_crop', null, plant.id]), 'Crop observation', true);
  await click(plant.name);
  await click('Notes');
  assert.match(document.querySelector('[data-notes-page]').textContent, /General seedbed note/);
  assert.match(document.querySelector('[data-notes-page]').textContent, /Crop observation/);
});

test('the Notes page keeps the garden selection and offers only areas belonging to the chosen bed', async () => {
  const firstArea = patternArea('single', { id: 'first-area' });
  const secondArea = patternArea('single', { id: 'second-area' });
  const firstBed = { ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(firstArea) };
  const secondBed = { ...firstBed, id: 'second-bed', name: 'South bed', xCm: 150, areaPlan: patternPlan(secondArea) };
  await open({ historyEvents: [record('with-two-beds', day(), { ...garden, beds: [firstBed, secondBed] })] });
  await click('Select fixture bed');
  await click('Notes');
  assert.equal(visible('[data-notes-page]').length, 1);
  assert.equal(visible('[data-garden-page="inspect"]').length, 0);
  assert.equal(document.querySelector('dialog[open]'), null);
  await click('Add note');
  const location = field('Location');
  await change(location, JSON.stringify(['bed', null, secondBed.id]));
  const areas = field('Area');
  assert.deepEqual([...areas.options].map(option => option.value), [
    JSON.stringify(['bed', null, secondBed.id]), JSON.stringify(['area', secondBed.id, secondArea.id]),
  ]);
  await change(areas, JSON.stringify(['area', secondBed.id, secondArea.id]));
  await change(currentForm().querySelector('textarea'), 'The area is ready');
  await submit();
  assert.equal(f().noteWrites.at(-1).note.target.id, secondArea.id);
  const camera = await (async () => { await click('Add note'); return currentForm().querySelector('input[capture]'); })();
  assert.equal(camera.getAttribute('capture'), 'environment');
  let launched = false;
  camera.addEventListener('click', () => { launched = true; });
  await click('Take photo');
  assert.equal(launched, true);
  await click('Cancel');
  await click('Back to garden');
  assert.equal(canvas().selectedId, firstBed.id);
});

test('the left sidebar opens Add note immediately for the selected item', async () => {
  const area = patternArea('single');
  const plant = area.pattern.plant;
  const bed = { ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(area) };
  const bin = { id: crypto.randomUUID(), name: 'Rear composter', shape: 'cube', sideCm: 60, xCm: 100, yCm: 0 };
  await open({
    historyEvents: [record('with-targets', day(), { ...garden, beds: [bed], composters: [bin] })],
    seedbedEvents: [{ id: 'sowing', taskId: 'task', date: day(), order: 1, kind: 'seedbed_sowing',
      changes: [{ plant, sown: 12, transplanted: 0, lost: 0, discarded: 0 }] }],
  });
  const openItemForm = async (scope, location) => {
    const trigger = visible(`[data-canvas-sidebar="${scope}"] button[aria-label="Add note"]`)[0];
    assert.ok(trigger, 'Missing the sidebar Add note button');
    assert.equal(trigger.disabled, false);
    await act(async () => { trigger.focus(); trigger.click(); });
    assert.equal(document.querySelector('[data-notes-page] h1').textContent, 'Add note');
    assert.ok(currentForm());
    assert.equal(f().noteQueries, undefined, 'Opening the form should bypass the note list');
    assert.equal(currentForm().querySelector('#note-target-within')?.value ?? field('Location').value, typeof location === 'string' ? location : JSON.stringify(location));
  };
  await openItemForm('garden', 'garden');
  await click('Cancel');
  await click('Select fixture bed');
  assert.equal([...visible('footer button')].some(item => item.textContent.trim() === 'Add note'), false);
  await openItemForm('garden', ['bed', null, bed.id]);
  await click('Cancel');
  assert.equal(canvas().selectedId, bed.id);
  assert.equal(document.activeElement.getAttribute('aria-label'), 'Add note');

  await act(async () => canvas().onEditBed(bed.id));
  await act(async () => globalThis.__editorCanvas.onSelect(area.id));
  await openItemForm('bed', ['area', bed.id, area.id]);
  await click('Cancel');
  assert.equal(globalThis.__editorCanvas.selectedId, area.id);

  await click('Back to garden');
  await act(async () => canvas().onSelect(bin.id, true));
  await openItemForm('garden', ['composter', null, bin.id]);
  await click('Cancel');
  assert.equal(canvas().selectedId, bin.id);

  await switchView('seedbed');
  await openItemForm('seedbed', 'seedbed');
  await click('Cancel');
  await click(plant.name);
  await openItemForm('seedbed', ['seedbed_crop', null, plant.id]);
  await change(currentForm().querySelector('textarea'), 'Seedlings look healthy');
  await submit();
  assert.equal(f().noteWrites.at(-1).note.target.id, plant.id);
  assert.match(document.querySelector('[data-notes-page]').textContent, /Seedlings look healthy/);
});


test('a garden without a recorded layout can start a Whole garden note from the sidebar', async () => {
  await open({ historyEvents: [] });
  const control = visible('[data-canvas-sidebar="garden"] button[aria-label="Add note"]')[0];
  assert.ok(control);
  assert.equal(control.disabled, false);
  await act(async () => control.click());
  assert.equal(document.querySelector('[data-notes-page] h1').textContent, 'Add note');
  assert.equal(field('Location').value, 'garden');
});

const plantSelectionPanel = () => visible('aside[data-canvas-side="right"][aria-label="Select plants"]')[0];

test('phone bed map records mixed-crop picking, dated comments, and death, with bed and area recap totals', async () => {
  const restore = emulatePhone();
  try {
    const area = patternArea('alternating', { lengthCm: 100, occupiedPlantPositions: ['0:0:0', '0:0:1', '1:1:0'] });
    const recorded = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
    await open({ historyEvents: [record('plants', shiftDay(day(), -2), recorded)] });
    await click('Herbs');
    const areaSummary = visible('summary').find(summary => summary.textContent.includes('Area 1'));
    assert.ok(areaSummary);
    await act(async () => areaSummary.click());
    assert.equal(button('Mark harvested'), undefined);
    await click('View bed map');
    const mapTools = visible('[data-canvas-sidebar="bed"]')[0];
    assert.ok(mapTools.contains(button('Select plants')));
    assert.equal(plantSelectionPanel(), undefined);
    await click('Select plants');
    const toolbar = plantSelectionPanel();
    assert.ok(toolbar);
    assert.equal(mapTools.nextElementSibling.nextElementSibling, toolbar);
    assert.match(toolbar.textContent, /Choose a planted area/);
    assert.ok(mapTools.contains(button('Zoom in')));
    await act(async () => globalThis.__areaCanvas.onSelect(area.id));
    assert.equal(button('Clear selection').disabled, true);
    await click('Select all');
    assert.deepEqual([...globalThis.__areaCanvas.plantSelection.positions], ['0:0:0', '0:0:1', '1:1:0']);
    assert.equal(button('Select all').disabled, true);
    await click('Clear selection');
    assert.equal(globalThis.__areaCanvas.plantSelection.positions.size, 0);
    assert.equal(button('Mark harvested').disabled, true);
    assert.equal(button('Select crop').disabled, true);
    assert.equal(button('Deselect crop').disabled, true);
    await change(toolbar.querySelector('select'), 'crop-a');
    await click('Select crop');
    assert.deepEqual([...globalThis.__areaCanvas.plantSelection.positions], ['0:0:0', '0:0:1']);
    assert.equal(button('Select crop').disabled, true);
    for (const label of ['Select all', 'Clear selection', 'Select crop', 'Deselect crop', 'Select by row', 'Change area', 'Record picking', 'Mark harvested', 'Mark dead']) {
      assert.ok(toolbar.contains(button(label)), `Expected ${label} in the right sidebar`);
    }
    await click('Select by row');
    const second = visible('dialog[open] [role="group"] button[aria-pressed]').find(item => item.getAttribute('aria-label').includes('Crop b'));
    assert.ok(second);
    await act(async () => second.click());
    await click('Close');
    await act(async () => globalThis.__areaCanvas.plantSelection.onToggle('0:0:1'));
    await click('Select crop');
    assert.deepEqual([...globalThis.__areaCanvas.plantSelection.positions].sort(), ['0:0:0', '0:0:1', '1:1:0']);
    await click('Deselect crop');
    assert.deepEqual([...globalThis.__areaCanvas.plantSelection.positions], ['1:1:0']);
    assert.equal(button('Deselect crop').disabled, true);
    await click('Select crop');
    await click('Record picking');
    await change(field('Crop a'), '475');
    await change(field('Crop b'), '325');
    await change(field('Date of harvest or loss'), shiftDay(day(), -1));
    await change(field('Comment'), 'Picked before the rain.');
    await submit();
    const picked = f().historyEvents.at(-1);
    assert.deepEqual(picked.plantOutcome.groups.map(group => group.weightGrams), [475, 325]);
    assert.equal(picked.plantOutcome.occurredOn, shiftDay(day(), -1));
    assert.equal(picked.date, day());
    assert.equal(picked.notes, 'Picked before the rain.');
    assert.deepEqual(picked.document.beds[0].areaPlan.areas[0].occupiedPlantPositions, ['0:0:0', '0:0:1', '1:1:0']);
    assert.equal(plantSelectionPanel(), undefined);

    await click('Select plants');
    await act(async () => globalThis.__areaCanvas.plantSelection.onToggle('0:0:0'));
    await click('Mark dead');
    assert.equal(field('Crop a'), undefined);
    await submit();
    assert.deepEqual(f().historyEvents.at(-1).document.beds[0].areaPlan.areas[0].occupiedPlantPositions, ['0:0:1', '1:1:0']);
    assert.equal(button('Mark dead'), undefined);

    await click('Back to recap');
    const recaps = visible('section').filter(section => section.querySelector(':scope > h3')?.textContent === 'Plant statistics');
    assert.equal(recaps.length, 2);
    for (const recap of recaps) {
      assert.deepEqual([...recap.querySelectorAll('dt')].slice(0, 5).map(label => [label.textContent, label.nextElementSibling.textContent]), [
        ['Plants transplanted', '0'], ['Harvested', '0'], ['Dead', '1'], ['Picking records', '1'], ['Harvest weight', '800 g'],
      ]);
    }
    await click('Back to recap');
    await click('Activities');
    await click('Completed');
    const picking = visible('button').find(item => item.querySelector('strong')?.textContent === picked.title);
    assert.ok(picking);
    await act(async () => picking.click());
    assert.match(document.body.textContent, /Picked before the rain\./);
    assert.match(document.body.textContent, /Crop a.*475 g/s);
  } finally { restore(); }
});

test('desktop opens the right selection panel from the left toolbar and hides the tool in historical layouts', async () => {
  const area = patternArea('single', { lengthCm: 100, occupiedPlantPositions: ['0:0:0'] });
  const otherArea = patternArea('single', { id: 'other-area', yCm: 100, lengthCm: 100, occupiedPlantPositions: ['1:0:1'] });
  const recorded = { ...garden, beds: [{ ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(area, otherArea) }] };
  await open({ historyEvents: [record('plants', shiftDay(day(), -1), recorded)] });
  await click('Select fixture bed');
  await click('Inspect bed');
  const mapTools = visible('[data-canvas-sidebar="bed"]')[0];
  const selector = button('Select plants');
  assert.ok(mapTools.contains(selector));
  assert.equal(plantSelectionPanel(), undefined);
  assert.equal(selector.getAttribute('aria-expanded'), 'false');
  await act(async () => globalThis.__areaCanvas.onSelect(area.id));
  assert.equal(button('Mark harvested'), undefined);
  await click('Select plants');
  const toolbar = plantSelectionPanel();
  assert.ok(toolbar);
  assert.equal(mapTools.nextElementSibling.nextElementSibling, toolbar);
  assert.equal(selector.getAttribute('aria-expanded'), 'true');
  assert.equal(selector.getAttribute('aria-controls'), toolbar.id);
  for (const label of ['Zoom in', 'Zoom out', 'Fit bed', 'Focus area', 'Pan view']) {
    assert.ok(mapTools.contains(button(label)), `Expected ${label} in the left sidebar`);
  }
  assert.equal(button('Mark harvested').disabled, true);
  assert.equal(button('Select crop'), undefined);
  assert.ok(toolbar.contains(button('Mark harvested')));
  assert.equal(button('Select plants'), selector);
  await click('Select all');
  assert.deepEqual([...globalThis.__areaCanvas.plantSelection.positions], ['0:0:0']);
  assert.equal(button('Mark harvested').disabled, false);
  await click('Change area');
  await act(async () => globalThis.__areaCanvas.onSelect(otherArea.id));
  await click('Select all');
  assert.deepEqual([...globalThis.__areaCanvas.plantSelection.positions], ['1:0:1']);
  await click('Select plants');
  assert.equal(plantSelectionPanel(), undefined);
  assert.equal(selector.getAttribute('aria-expanded'), 'false');
  await calendar();
  await change(visible('aside[aria-label="Calendar"] input[type="date"]')[0], shiftDay(day(), -1));
  await closeCalendar();
  await act(async () => globalThis.__areaCanvas.onSelect(area.id));
  assert.equal(button('Select plants'), undefined);
});
