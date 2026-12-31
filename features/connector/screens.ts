import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { boardRender, CARD_STYLE, goalRender, requestsRender } from './cards-screens.ts';

/**
 * Pono's screens in the chat (spec 012, MCP Apps): HTML resources the assistant shows in a sandboxed
 * frame. They read the tool's `structuredContent`, follow the host's theme and language, and send the
 * person's click (« yes », « change ») back as a `decide` call. No outside resource, no token.
 */
export const SCREEN_MIME = 'text/html;profile=mcp-app';
export const PROGRESS_SCREEN = 'ui://pono/progress';
export const PREVIEW_SCREEN = 'ui://pono/preview';

/** The console's own words the cards say too (spec 058): one text for one thing. */
const SHARED =
  /^(screen_|board_lane_|inbox_kind_|goals_wait_|goals_(start|now|at_end)$|ask_(at|no|no_value|done|failed|unknown|unknown_note|refused)$)/;

const require = createRequire(import.meta.url);
const messages = (locale: 'fr' | 'en'): Record<string, string> => {
  const all = JSON.parse(
    readFileSync(require.resolve(`@pono/i18n/messages/${locale}.json`), 'utf8'),
  ) as Record<string, string>;
  return Object.fromEntries(Object.entries(all).filter(([key]) => SHARED.test(key)));
};
/** The screens' texts, from the same messages as the console (French and English). */
const TEXTS = JSON.stringify({ fr: messages('fr'), en: messages('en') }).replace(/</g, '\\u003c');

const STYLE = `
:root{--bg:#f6f5f2;--panel:#fff;--text:#1c1b19;--text-2:#55524d;--text-3:#8a867f;--b1:#e5e2dc;--acc:#4f46e5;--on-acc:#fff;--green:#1f7a45;--red:#b8402c;--orange:#b7701a;color-scheme:light}
:root.dark{--bg:#151413;--panel:#1d1c1a;--text:#efede8;--text-2:#b9b5ad;--text-3:#8b877f;--b1:#2f2d2a;--acc:#8b85ff;--on-acc:#101014;--green:#4cb67a;--red:#e07a64;--orange:#e0a040;color-scheme:dark}
*{box-sizing:border-box}html,body{margin:0}
body{font:14px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--text);background:var(--panel)}
.top{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid var(--b1)}
.top b{flex:1;min-width:0;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.no{font:500 12px ui-monospace,Menlo,Consolas,monospace;color:var(--text-3)}
.st{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:var(--text-2);white-space:nowrap}
.st i{width:8px;height:8px;background:var(--orange)}.st.ok i{background:var(--green)}.st.wait i{background:var(--acc)}.st.idle i{background:var(--text-3)}.st.bad i{background:var(--red)}
.sec{padding:12px 14px;border-bottom:1px solid var(--b1)}.sec:last-child{border-bottom:0}
h2{margin:0 0 8px;font-size:12px;font-weight:600;color:var(--text-3)}
h3{margin:12px 0 6px;font-size:12.5px;font-weight:600;color:var(--text-2)}
.steps{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin:0;padding:0;list-style:none}
.steps figure{margin:0}.steps img{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;object-position:top;border:1px solid var(--b1);background:var(--bg)}
.steps figcaption{font-size:12px;color:var(--text-2);margin-top:4px;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.txt{margin:0;font-size:13px;color:var(--text-2);white-space:pre-wrap;max-height:9.5em;overflow:hidden}
.mute{color:var(--text-3);font-size:13px}
.acts{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
button{font:inherit;font-size:13px;font-weight:550;height:34px;padding:0 14px;border:1px solid var(--b1);border-radius:3px;background:var(--panel);color:var(--text);cursor:pointer}
button.pri{background:var(--acc);border-color:var(--acc);color:var(--on-acc)}
button:disabled{opacity:.5;cursor:default}
button:focus-visible,textarea:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
a{color:var(--text);text-underline-offset:3px}
textarea{display:block;width:100%;min-height:64px;margin:6px 0 8px;padding:8px 10px;font:inherit;font-size:13px;color:var(--text);background:var(--bg);border:1px solid var(--b1);border-radius:3px;resize:vertical}
label{font-size:12px;color:var(--text-3)}
.note{font-size:12.5px;color:var(--text-2);margin-top:8px}
.items{margin:0;padding-left:20px;display:grid;gap:4px;font-size:13.5px;line-height:1.45}
.vd{display:flex;flex-wrap:wrap;gap:2px 8px;font-size:12.5px;color:var(--text-2);margin-top:2px}
.items .proof{display:block;max-width:100%;max-height:320px;margin:6px 0 4px;border:1px solid var(--b1)}
.shot{margin:0}.shot img{display:block;width:100%;max-height:520px;object-fit:cover;object-position:top;border:1px solid var(--b1);background:var(--bg)}
.shot figcaption{font-size:12.5px;color:var(--text-2);margin-top:6px}
.band-h{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:8px}
.band-h b{font-size:13px;font-weight:600}
.band{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);margin:0;padding:0;list-style:none;border:1px solid var(--b1)}
.band li{padding:8px 10px;min-width:0}.band li+li{border-left:1px solid var(--b1)}
.band li.now{background:var(--bg);box-shadow:inset 0 2px 0 var(--acc)}
.band small{display:block;font-size:11px;color:var(--text-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.band strong{display:block;font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cells{display:flex;flex-wrap:wrap;gap:3px;margin-top:6px}.cells i{width:12px;height:7px;background:var(--b1)}
.cells .doing{background:var(--orange)}.cells .decide{background:var(--acc)}.cells .done{background:var(--green)}.cells .abandoned{background:transparent;box-shadow:inset 0 0 0 1px var(--b1)}
@media (max-width:420px){.band{grid-auto-flow:row}.band li+li{border-left:0;border-top:1px solid var(--b1)}}
`;

/** The host bridge and the shared helpers, then the screen's own rendering. */
const bridge = (screen: string) => `
const TEXTS=${TEXTS};
let lang='fr',id=0;const pending={};
const t=(k,v)=>{let s=(TEXTS[lang]||TEXTS.fr)[k]||k;for(const [a,b] of Object.entries(v||{}))s=s.split('{'+a+'}').join(String(b));return s;};
const send=(m)=>window.parent.postMessage(Object.assign({jsonrpc:'2.0'},m),'*');
const request=(method,params)=>new Promise((r)=>{const i=++id;pending[i]=r;send({id:i,method,params});});
// The agent writes markdown; the screen shows plain text (no bold stars, no code ticks).
const plain=(v)=>String(v==null?'':v).replace(/\\*\\*|__|\\x60/g,'').replace(/^#{1,6}\\s+/gm,'');
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
const resize=()=>send({method:'ui/notifications/size-changed',params:{width:document.body.scrollWidth,height:document.body.scrollHeight}});
const STATE={proposed:'wait',validated:'wait',in_progress:'',to_review:'wait',on_staging:'ok',abandoned:'idle',stuck:'bad'};
function stateTag(state){const s=el('span','st '+(STATE[state]??''));s.append(el('i'));s.append(t('screen_state_'+state));return s;}
function head(data){const top=el('div','top');if(data.spec){top.append(el('span','no',data.spec.number));}top.append(el('b',null,data.spec?data.spec.title:data.project.name));if(data.spec)top.append(stateTag(data.spec.gate==='stuck'?'stuck':data.spec.state));return top;}
function stepsOf(steps){const ul=el('ul','steps');for(const s of steps){if(!s.image)continue;const li=el('li');const f=el('figure');const img=el('img');img.onload=resize;img.src=s.image;img.alt=t('screen_capture_alt',{text:s.text});f.append(img,el('figcaption',null,plain(s.text)));li.append(f);ul.append(li);}return ul;}
const open=(url)=>request('ui/open-link',{url});
let current=null;
window.addEventListener('message',(e)=>{const m=e.data;if(!m||m.jsonrpc!=='2.0')return;
  if(m.id&&pending[m.id]){pending[m.id](m.result||{error:m.error});delete pending[m.id];return;}
  if(m.method==='ui/notifications/tool-result'){current=m.params&&m.params.structuredContent;if(current&&current.screen===${JSON.stringify(screen)})render(current);else{current=null;document.getElementById('app').replaceChildren();resize();}}
  if(m.method==='ui/notifications/host-context-changed')context(m.params||{});
});
function context(c){if(c.theme)document.documentElement.classList.toggle('dark',c.theme==='dark');const l=String(c.locale||c.language||'').slice(0,2);if(l==='en'||l==='fr')lang=l;if(current)render(current);}
request('ui/initialize',{protocolVersion:'2026-01-26',appInfo:{name:'pono-${screen}',version:'1'},appCapabilities:{}}).then((r)=>{context((r&&r.hostContext)||{});send({method:'ui/notifications/initialized',params:{}});});
`;

const progressRender = `
// An assistant may never answer a card: the wait ends, and null says so.
const within=(asked,ms)=>Promise.race([asked,new Promise((r)=>setTimeout(()=>r(null),ms))]);
const failed=(r)=>!r||r.error||r.isError;
// Under the buttons, or under what the card became.
function note(words){const app=document.getElementById('app');let n=app.querySelector('.said');if(!n){n=el('p','sec note said');n.setAttribute('role','status');app.append(n);}n.textContent=words;resize();}
async function decide(answer,comment,box){
  const asked=current;const {gate,state}=asked.spec;
  for(const b of box.querySelectorAll('button'))b.disabled=true;
  const r=await within(request('tools/call',{name:'decide',arguments:{project:asked.project.slug,spec:asked.spec.number,answer,...(comment?{comment}:{})}}),20000);
  const moved=!failed(r)&&r.structuredContent&&r.structuredContent.decided;
  if(moved){Object.assign(asked.spec,{state:moved.state,gate:moved.gate});if(current===asked)render(asked);note(t('screen_sent'));return;}
  if(!failed(r)){note(t('screen_sent'));return;}
  // It may have been decided by another way (the chat, the console), or have passed without its
  // answer coming back: what Pono holds now is read before anything is said (spec 060).
  const read=await within(request('tools/call',{name:'project_status',arguments:{project:asked.project.slug,spec:asked.spec.number}}),15000);
  const now=!failed(read)&&read.structuredContent;
  if(now&&now.spec&&now.spec.number===asked.spec.number&&(now.spec.gate!==gate||now.spec.state!==state)){current=now;render(now);note(t('screen_already',{state:t('screen_state_'+(now.spec.gate==='stuck'?'stuck':now.spec.state))}));return;}
  for(const b of box.querySelectorAll('button'))b.disabled=false;
  const why=((r&&r.isError&&r.content&&r.content[0]&&r.content[0].text)||'').replace(/^Pono refused: /,'').trim();
  const words=answer==='change'?t('screen_say_change',{number:asked.spec.number,comment}):t('screen_say_yes',{number:asked.spec.number});
  note(why?t('screen_refused',{reason:why}):t('screen_no_answer',{words}));
}
function band(p){
  const box=el('div','sec');const h=el('div','band-h');
  h.append(el('b',null,p.current?t('screen_phase_of',{n:p.current,m:p.total}):t('screen_phases_done')));
  if(p.url){const a=el('a',null,t('screen_open_roadmap'));a.href=p.url;a.onclick=(e)=>{e.preventDefault();open(p.url);};h.append(a);}
  const ol=el('ol','band');
  for(const ph of p.phases){
    const li=el('li',ph.status==='current'?'now':null);
    const when=ph.milestone?' · '+t('screen_phase_until',{date:new Date(ph.milestone+'T00:00:00Z').toLocaleDateString(lang,{day:'numeric',month:'short',timeZone:'UTC'})}):'';
    li.append(el('small',null,t('screen_phase_n',{n:ph.number})+' · '+t('screen_phase_'+ph.status)+when),el('strong',null,ph.title));
    const cells=el('span','cells');for(const c of ph.cells)cells.append(el('i',c));li.append(cells);ol.append(li);
  }
  box.append(h,ol);return box;
}
function verdictSec(spec){
  const v=spec.verdict;const s=el('div','sec');s.append(el('h2',null,t('screen_verdict')));
  if(v.state!=='done'){s.append(el('p','mute',t(v.state==='running'?'screen_verdict_running':'screen_verdict_unreadable')));return s;}
  const by=new Map(v.items.map((i)=>[i.criterion,i]));const ol=el('ol','items');
  (spec.criteria||[]).forEach((c,n)=>{const li=el('li',null,plain(c));const j=by.get(n+1);if(j){const p=el('span','vd');const tag=el('span','st '+(j.verdict==='pass'?'ok':j.verdict==='fail'?'bad':'idle'));tag.append(el('i'));tag.append(t('screen_verdict_'+j.verdict));p.append(tag);if(j.reason)p.append(el('span',null,plain(j.reason)));li.append(p);if(j.image){const img=el('img','proof');img.onload=resize;img.src=j.image;img.alt=t('screen_proof_alt',{n:n+1});li.append(img);}}ol.append(li);});
  s.append(ol,el('p','note',t('screen_verdict_note')));return s;
}
function reviewSec(r){
  const s=el('div','sec');s.append(el('h2',null,t('screen_review')));
  if(r.state!=='done'){s.append(el('p','mute',t(r.state==='running'?'screen_review_running':'screen_review_unreadable')));return s;}
  if(r.summary)s.append(el('p',null,plain(r.summary)));
  if(r.planChanges&&r.planChanges.length){s.append(el('h3',null,t('screen_review_plan')));const ol=el('ol','items');for(const x of r.planChanges)ol.append(el('li',null,plain(x)));s.append(ol);}
  if(r.lessons&&r.lessons.length){s.append(el('h3',null,t('screen_review_lessons')));const ol=el('ol','items');for(const x of r.lessons)ol.append(el('li',null,plain(x)));s.append(ol);}
  s.append(el('p','note',r.next?t('screen_review_next',{number:r.next.number,title:r.next.title}):t('screen_review_no_next')));return s;
}
function listSec(title,items){const s=el('div','sec');s.append(el('h2',null,title));const ol=el('ol','items');for(const x of items)ol.append(el('li',null,plain(x)));s.append(ol);return s;}
const at=(x)=>({day:new Date(x).toLocaleDateString(lang,{weekday:'long'}),hour:new Date(x).toLocaleTimeString(lang,{hour:'numeric',minute:'2-digit'})});
function startText(a,by,who){if(by==='member')return who?t('screen_proposed_by_member',{login:who}):t('screen_proposed_by_former');return a&&a.at?t('screen_autostart',at(a.at)):t(a&&a.held?'screen_held_'+a.held:by==='routine'?'screen_proposed_by_routine':by==='production'?'screen_proposed_by_production':by==='loop'?'screen_proposed_by_loop':by==='instruction'?'screen_proposed_by_instruction':by==='goal'?'screen_proposed_by_goal':by==='issue'?'screen_proposed_by_issue':by==='bell'?'screen_proposed_by_bell':by==='check'?'screen_proposed_by_check':'screen_proposed_by_review');}
function quotaText(q){return q.resumesAt?t('screen_quota_planned',at(q.resumesAt)):q.until?t('screen_quota',at(q.until)):t('screen_quota_unknown');}
function render(d){
  const app=document.getElementById('app');app.replaceChildren(head(d));
  if(d.spec&&d.spec.quota){app.append(el('p','sec note',quotaText(d.spec.quota)));}
  if(d.spec&&d.spec.gate==='review'&&d.spec.verdict){app.append(verdictSec(d.spec));}
  if(d.spec&&d.spec.review){app.append(reviewSec(d.spec.review));}
  if(d.spec&&d.spec.proposedBy!=='person'&&d.spec.gate==='validate'){app.append(el('p','sec note',startText(d.spec.autostart,d.spec.proposedBy,d.spec.proposer)));}
  if(d.spec&&d.spec.failure==='ci_red'){app.append(el('p','sec note',t('screen_ci_red')));}
  if(d.spec&&d.spec.gate==='validate'){
    app.append(listSec(t('screen_criteria'),d.spec.criteria&&d.spec.criteria.length?d.spec.criteria:[t('screen_none')]));
    app.append(listSec(t('screen_tasks'),d.spec.tasks&&d.spec.tasks.length?d.spec.tasks:[t('screen_none')]));
    if(d.gaps&&d.gaps.length)app.append(listSec(t('screen_gaps'),d.gaps));
    if(d.unframed)app.append(el('p','sec note',t('screen_unframed')));
  }
  if(d.plan)app.append(band(d.plan));
  const steps=el('div','sec');steps.append(el('h2',null,t('screen_steps')));
  if(d.steps.some((s)=>s.image))steps.append(stepsOf(d.steps));else steps.append(el('p','mute',t(d.spec?'screen_no_steps':'screen_no_spec')));
  app.append(steps);
  if(d.summary){const s=el('div','sec');s.append(el('h2',null,t('screen_summary')),el('p','txt',plain(d.summary)));app.append(s);}
  if(d.spec){
    const box=el('div','sec');const acts=el('div','acts');
    if(d.spec.prUrl){const a=el('a',null,t('screen_pr',{number:d.spec.prNumber}));a.href=d.spec.prUrl;a.onclick=(e)=>{e.preventDefault();open(d.spec.prUrl);};acts.append(a);}
    if(d.links&&d.links.spec){const b=el('button',null,t('screen_open_spec'));b.onclick=()=>open(d.links.spec);acts.append(b);}
    box.append(acts);
    if(d.spec.gate==='validate'){const yes=el('button','pri',t('screen_validate_yes'));yes.onclick=()=>decide('yes',null,box);acts.prepend(yes);box.append(el('p','mute',t('screen_validate_note')));}
    if(d.spec.gate==='review'||d.spec.gate==='stuck'){
      if(d.spec.gate==='review'){const yes=el('button','pri',t('screen_yes'));yes.onclick=()=>decide('yes',null,box);acts.prepend(yes);}
      const lab=el('label',null,t('screen_change_label'));lab.htmlFor='change';const ta=el('textarea');ta.id='change';ta.maxLength=8000;
      const go=el('button',null,t('screen_change'));go.onclick=()=>{if(ta.value.trim().length>=3)decide('change',ta.value.trim(),box);};
      box.append(el('div'),lab,ta,go);
    }
    app.append(box);
  }
  resize();
}
`;

const previewRender = `
function render(d){
  const app=document.getElementById('app');app.replaceChildren(head(d));
  // No frame: the host's preview cookie is refused inside another site's frame (013b, seen in E8).
  const shots=d.steps.filter((s)=>s.image);const last=shots[shots.length-1];
  const top=el('div','sec');
  if(last){const f=el('figure','shot');const img=el('img');img.onload=resize;img.src=last.image;img.alt=t('screen_capture_alt',{text:last.text});f.append(img,el('figcaption',null,plain(last.text)));top.append(f);}
  top.append(el('p',last?'note':'mute',t(d.preview?'screen_preview_live':'screen_no_preview')));app.append(top);
  if(shots.length>1){const s=el('div','sec');s.append(el('h2',null,t('screen_steps')),stepsOf(shots.slice(-4,-1)));app.append(s);}
  const acts=el('div','sec acts');
  if(d.preview){const b=el('button','pri',t('screen_open_preview'));b.onclick=()=>open(d.preview);acts.append(b);}
  if(d.links&&d.links.spec){const b=el('button',null,t('screen_open_spec'));b.onclick=()=>open(d.links.spec);acts.append(b);}
  app.append(acts);resize();
}
`;

const RENDER = {
  progress: progressRender,
  preview: previewRender,
  board: boardRender,
  requests: requestsRender,
  goal: goalRender,
};
const NAME: Record<keyof typeof RENDER, string> = {
  progress: 'Pono: work',
  preview: 'Pono: preview',
  board: 'Pono: all projects',
  requests: 'Pono: requests of the agent',
  goal: 'Pono: goal',
};

function page(screen: keyof typeof RENDER): string {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${STYLE}${CARD_STYLE}</style></head><body><div id="app"><p class="sec mute" id="wait"></p></div><script>${bridge(screen)}${RENDER[screen]}document.getElementById('wait').textContent=t('screen_loading');</script></body></html>`;
}

/** The screens as MCP resources: nothing loaded from outside, no frame. */
export function screenResources() {
  return (Object.keys(RENDER) as (keyof typeof RENDER)[]).map((screen) => ({
    uri: `ui://pono/${screen}`,
    name: NAME[screen],
    mimeType: SCREEN_MIME,
    text: page(screen),
    _meta: {
      ui: {
        csp: { frameDomains: [], resourceDomains: [], connectDomains: [] },
        prefersBorder: true,
      },
    },
  }));
}
