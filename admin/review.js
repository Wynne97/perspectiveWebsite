// Only reads the versioned weekly summary. Review suggestions navigate to
// workspaces. They never invoke editing or publishing endpoints.
window.connectionReview = (call, esc, navigate) => {
  const el = id => document.getElementById('review'+id);
  const count = n => Number(n).toLocaleString('en-US');
  const pct = n => n == null ? '—' : count(n) + '%';
  const date = day => new Date(day+'T12:00:00Z').toLocaleDateString('en-US',
    {timeZone:'UTC',month:'short',day:'numeric'});
  const period = w => date(w.start) + ' – ' + date(w.last);
  const destinations = {activity:'View activity', matching:'View matching', questions:'Review questions', plans:'Open schedule'};
  let report, generation=0, pending=false;
  function delta(a,b) {
    if (a == null || b == null) return 'No comparison yet';
    const diff = Math.round((a-b)*10)/10;
    return diff === 0 ? 'Unchanged' : (diff>0?'+':'') + diff + ' pp';
  }
  function render(d) {
    const w=d.current, prev=d.previous, max=Math.max(1,...d.days.map(r=>r.tables));
    const history = d.days.map(r => {
      const day = new Date(r.day+'T12:00Z').toLocaleDateString('en-US',{weekday:'short',timeZone:'UTC'});
      const caption = date(r.day) + ' · ' + r.twoPlus + ' of ' + r.tables + ' tables with two or more contributors';
      return `<div class="reviewDay" role="img" aria-label="${esc(caption)}" title="${esc(caption)}">
        <b>${r.twoPlus}/${r.tables}</b><div class="reviewTrack">
          <div style="height:${100*r.tables/max}%"></div><div style="height:${100*r.twoPlus/max}%"></div>
        </div><span>${day}</span></div>`;
    }).join('');
    const tasks=d.actions.map(a=>`<div class="task">
      <h4>${esc(a.title)}</h4><p>${esc(a.detail)}</p>
      <button data-open="${esc(a.destination)}">${esc(destinations[a.destination])} →</button>
    </div>`).join('');
    const breakdown=d.formats.map(f=>`<tr><td>${esc(f.name)}</td><td>${count(f.tables)}</td>
      <td>${count(f.twoPlus)}</td><td>${pct(f.participation)}</td></tr>`).join('');
    const kpi = (title,value,hint) => `<article class="card metric"><h3>${title}</h3>
      <strong>${value}</strong><p>${hint}</p></article>`;
    return `<div class="reviewDates">${period(w)} UTC <span>compared with ${period(prev)}</span></div>
      <div class="metricGrid">
        ${kpi('Returning pairs',pct(w.returnRate), w.eligiblePairs ?
          count(w.returningPairs)+' of '+count(w.eligiblePairs)+' pairs posted together again. <b>'+delta(w.returnRate,prev.returnRate)+'</b>' :
          'No active pairs in the previous week.')}
        ${kpi('Two or more contributors',pct(w.participation),w.tables ?
          count(w.twoPlus)+' of '+count(w.tables)+' tables. <b>'+delta(w.participation,prev.participation)+'</b>' :
          'No tables to measure yet.')}
        ${kpi('Active pairs',count(w.activePairs),'Both people posted at the same table. '+count(prev.activePairs)+' last week.')}
      </div>
      <div class="reviewGrid">
        <article class="card"><h3>Participation by day</h3>
          <div class="reviewLegend"><span>Two or more contributors</span><span>All tables</span></div>
          <div class="reviewChart">${history}</div>
          <p>${count(w.solo)} tables had one contributor. ${count(w.silent)} had none.</p>
        </article>
        <article class="card"><p class="kicker">Suggested next steps</p>${tasks}</article>
      </div>
      <article class="card"><h3>Which formats brought people together?</h3>
        ${breakdown ? `<div class="reviewTable"><table class="t"><thead><tr>
          <th>Format</th><th>Tables</th><th>2+ contributors</th><th>Share</th></tr></thead>
          <tbody>${breakdown}</tbody></table></div>` : '<p>Results appear after the first tables have had a full day to run.</p>'}
        <details><summary>How we measure connection</summary>
          <p>Each table belongs to the UTC day it opened. We allow 24 hours for seated members to send a chat message. An opening reason or a seat alone does not count.</p>
          <p>A pair counts once per week when both members post in the same table. Returning pairs are the previous week’s pairs who did so again. People may have spoken to others in the group. This does not measure direct replies, private conversations or in-person meetings.</p>
          <p>Changes are in percentage points (pp). A dash means no denominator. Small samples can move sharply. Review suggestions use fixed rules and never change the app.</p>
        </details>
        <small>Updated ${esc(new Date(d.generatedAt).toLocaleString())} · Review rules v${Number(d.rulesVersion)}</small>
      </article>`;
  }
  async function load() {
    if(pending)return;
    const id=++generation;
    pending=el('Refresh').disabled=el('Export').disabled=true;
    el('Status').textContent='Checking the last three weeks of tables…';
    el('Status').className='';
    el('Body').replaceChildren();
    report=null;
    try {
      const data=await call({action:'connection_review'});
      if(generation!==id)return;
      if(data.schema!==1)throw new Error('The weekly review requires the updated admin service.');
      el('Body').innerHTML=render(data);
      report=data;
      el('Status').textContent='';
      el('Export').disabled=false;
    } catch(e) {
      if(generation!==id)return;
      el('Status').className='note err';
      el('Status').textContent='Review unavailable. '+e.message;
    } finally {
      if(generation===id)pending=el('Refresh').disabled=false;
    }
  }
  el('Body').onclick=e=>{
    const target=e.target.closest('[data-open]')?.dataset.open;
    if(Object.hasOwn(destinations,target))navigate(target);
  };
  el('Export').onclick=()=>{
    if(!report)return;
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
    a.download='connection-review-'+report.current.last+'.json';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  el('Refresh').onclick=load;
  return {
    open(){if(!report)load();},
    reset(){
      generation++;
      report=null;
      pending=el('Refresh').disabled=false;
      el('Export').disabled=true;
      el('Status').textContent='';
      el('Body').replaceChildren();
    }
  };
};
