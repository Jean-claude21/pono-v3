/**
 * The three cards of spec 058 as the assistant shows them: every project, what the agent asks, the
 * goal. They run after the shared bridge of `screens.ts` and use its helpers.
 */
export const CARD_STYLE = `
:root{--soft:#eeedfb}:root.dark{--soft:#26243d}
.top .pj{flex:1;min-width:0;font-weight:400;color:var(--text-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.top .brand{flex:none}
.lanes{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));margin:0;padding:0;list-style:none}
.lanes li{padding:12px 14px;font-size:12.5px;line-height:1.35;color:var(--text-2)}.lanes li+li{border-left:1px solid var(--b1)}
.lanes b{display:block;font-size:18px;font-weight:600;color:var(--text);font-variant-numeric:tabular-nums}.lanes .l-you{background:var(--soft)}
.rows{margin:0;padding:0;list-style:none}.rows li{display:flex;align-items:center;gap:12px;padding:10px 14px;border-top:1px solid var(--b1)}
.rows div{flex:1;min-width:0}.rows b{font-weight:600;overflow-wrap:anywhere}.rows small{display:block;font-size:12px;color:var(--text-2)}
.body{padding:14px;border-top:1px solid var(--b1)}.top+.body{border-top:0}.body>b{font-weight:600}.body p{margin:4px 0 0;color:var(--text-2)}
.foot{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:12px 14px;border-top:1px solid var(--b1)}.foot .note{margin:0;flex-basis:100%}
.top+p.mute{margin:0;border-bottom:0}
.ask+.ask{border-top:1px solid var(--b1)}
dl{display:grid;gap:6px;margin:10px 0 0;font-size:13px}dl div{display:grid;grid-template-columns:minmax(70px,auto) minmax(0,1fr);gap:12px}
dt{color:var(--text-3);overflow-wrap:anywhere}dd{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}
.fig{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px}.fig strong{font-size:20px;font-weight:600;color:var(--text);font-variant-numeric:tabular-nums}.fig svg{display:block;width:16px;height:16px;fill:none;stroke:var(--text-3);stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
@media (max-width:420px){.lanes li{padding:10px 7px;font-size:11.5px}dl div{grid-template-columns:minmax(0,1fr);gap:0}}
@media (pointer:coarse){button{min-height:44px}}
`;

/** What the three share: the head, a link to the console, and a sentence written for the person. */
const shared = `
const bar=(name)=>{const h=el('div','top');h.append(el('b','brand','Pono'),el('span','pj',name));return h;};
const link=(label,url)=>{const a=el('a',null,label);a.href=url;a.target='_blank';a.onclick=(e)=>{e.preventDefault();open(url);};return a;};
const note=(box,words)=>{let n=box.querySelector('.note');if(!n){n=el('p','note');n.setAttribute('role','status');box.append(n);}n.textContent=words;resize();};
// The sentence goes into the chat for the person; an assistant that does not take it leaves it to be typed.
async function say(words,button,box){
  button.disabled=true;
  const late=new Promise((r)=>setTimeout(()=>r(null),4000));
  const r=await Promise.race([request('ui/message',{role:'user',content:[{type:'text',text:words}]}),late]);
  button.disabled=false;
  if(!r||r.error||r.isError)note(box,t('screen_say',{words}));
}
`;

export const boardRender = `${shared}
function render(d){
  const app=document.getElementById('app');app.replaceChildren(bar(t('screen_board')));
  const ul=el('ul','lanes');
  for(const x of d.lanes){const li=el('li','l-'+x.lane);li.append(el('b',null,x.count),t('board_lane_'+x.lane));ul.append(li);}
  const rows=el('ul','rows');const foot=el('div','foot');
  for(const w of d.waiting){
    const li=el('li');const div=el('div');div.append(el('b',null,(w.number?w.number+' ':'')+plain(w.title)),el('small',null,w.project.name+' · '+t('inbox_kind_'+w.kind)));li.append(div);
    const words=w.kind==='ask'?t('screen_say_asks',{project:w.project.name}):t('screen_say_spec',{number:w.number,title:plain(w.title),project:w.project.name});
    const label=w.kind==='validate'?'screen_read_plan':w.kind==='review'?'screen_look':w.kind==='ask'?'screen_see_ask':null;
    if(label||w.url){
      const b=el('button',null,t(label||'screen_open'));b.setAttribute('aria-label',t(label||'screen_open')+' : '+(w.number?w.number+' ':'')+plain(w.title));
      b.onclick=label?()=>say(words,b,foot):()=>open(w.url);li.append(b);
    }
    rows.append(li);
  }
  app.append(ul);if(d.waiting.length)app.append(rows);
  if(d.url)foot.append(link(t('screen_open_board'),d.url));
  foot.append(el('span','mute',d.waiting.length?(d.more?t('screen_more_waiting',{count:d.more}):''):t('screen_nothing_waits')));
  app.append(foot);resize();
}
`;

export const requestsRender = `${shared}
// What was answered here stays said, even when the theme changes and the card is drawn again.
const said={};
const TONE={done:'ok',failed:'bad',unknown:'',refused:'idle'};
function answered(foot,state){const s=el('span','st '+TONE[state]);s.setAttribute('role','status');s.append(el('i'),t('ask_'+state));foot.replaceChildren(s);if(state==='unknown')foot.append(el('p','note',t('ask_unknown_note')));resize();}
async function answer(ask,yes,foot){
  for(const b of foot.querySelectorAll('button'))b.disabled=true;
  const r=await request('tools/call',{name:'answer_request',arguments:{project:ask.project.slug,request:ask.id,yes}});
  const state=r&&!r.error&&!r.isError&&r.structuredContent&&r.structuredContent.state;
  if(state&&state in TONE){said[ask.id]=state;answered(foot,state);return;}
  note(foot,t('screen_ask_gone'));
}
function render(d){
  const app=document.getElementById('app');app.replaceChildren();
  if(!d.asks.length){app.append(bar(t('screen_asks')),el('p','sec mute',t('screen_no_ask')));resize();return;}
  for(const ask of d.asks){
    const box=el('section','ask');const body=el('div','body');body.append(el('b',null,t('ask_at',{gesture:ask.gesture,server:ask.server})));
    if(ask.reason)body.append(el('p',null,plain(ask.reason)));
    if(ask.long)body.append(el('p',null,t('screen_ask_long')));
    else if(!ask.values.length)body.append(el('p',null,t('ask_no_value')));
    else{const dl=el('dl');for(const v of ask.values){const row=el('div');row.append(el('dt',null,v.name),el('dd',null,v.value));dl.append(row);}body.append(dl);}
    const foot=el('div','foot');
    if(said[ask.id])answered(foot,said[ask.id]);
    else{
      const no=el('button',null,t('ask_no'));no.onclick=()=>answer(ask,false,foot);
      if(ask.long){if(ask.url)foot.append(link(t('screen_ask_read'),ask.url));}
      else{const yes=el('button','pri',t('screen_ask_yes'));yes.onclick=()=>answer(ask,true,foot);foot.append(yes);}
      foot.append(no);
    }
    box.append(bar(ask.project.name),body,foot);app.append(box);
  }
  if(d.more)app.append(el('p','sec mute',t('screen_more_asks',{count:d.more})));
  resize();
}
`;

export const goalRender = `${shared}
const ARROW='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8h11M9.5 4l4 4-4 4"/></svg>';
function render(d){
  const app=document.getElementById('app');app.replaceChildren(bar(d.project.name));const g=d.goal;
  if(!g){app.append(el('p','sec mute',t('screen_no_goal')));if(d.url){const f=el('div','foot');f.append(link(t('screen_open_goal'),d.url));app.append(f);}resize();return;}
  const body=el('div','body');body.append(el('b',null,t(g.outcome?'screen_goal_'+g.outcome:'screen_goal_running',{name:g.name[lang]})));
  const fig=el('p','fig');const arrow=el('span');arrow.innerHTML=ARROW;
  const before=el('strong');before.append(el('span','sr',t('goals_start')+' : '),g.start[lang]);const now=el('strong');now.append(el('span','sr',t(g.outcome?'goals_at_end':'goals_now')+' : '),g.now[lang]);
  const tried=g.tries===null?'':g.outcome==='reached'?t(g.done===1?'screen_goal_in_one':'screen_goal_in',{done:g.done,most:g.tries}):t('screen_goal_count',{done:g.done,most:g.tries});
  fig.append(before,arrow,now,el('small','mute',(g.outcome==='reached'?[tried]:[t('screen_goal_aim',{aim:g.aim[lang]}),tried]).filter(Boolean).join(' · ')));body.append(fig);
  if(!g.outcome)body.append(el('p',null,t('goals_wait_'+g.waits,{date:new Date(g.waitsUntil).toLocaleDateString(lang,{day:'numeric',month:'long'})})));
  const foot=el('div','foot');
  if(g.outcome==='reached'){const b=el('button',null,t(g.down?'screen_aim_lower':'screen_aim_higher'));b.onclick=()=>say(t(g.down?'screen_say_lower':'screen_say_higher',{name:g.name[lang],project:d.project.name}),b,foot);foot.append(b);}
  if(d.url)foot.append(link(t('screen_open_goal'),d.url));
  app.append(body);if(foot.childNodes.length)app.append(foot);resize();
}
`;
