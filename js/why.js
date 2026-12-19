// A fragment identifies the prompt only. Answers never leave this tab automatically.
const game = document.querySelector('#game');
const message = document.querySelector('#message');
const steps = ['What would you do?', 'Why would you choose it?', 'What would the other person do?', 'What might matter to them?'];

function add(tag, text, style = '') {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = style;
  game.append(element);
  return element;
}
function button(text, click, style) {
  const el = add('button', text, style);
  el.onclick = click;
}

// Calendar days match Dart's dailySituation across daylight-saving changes.
function questionToday(catalog, now = new Date()) {
  const publicTopics = Object.keys(catalog).filter(key => !catalog[key].trusted);
  const date = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const index = (date - Date.UTC(2026,0,1)) / 86400000;
  return publicTopics[((index % publicTopics.length) + publicTopics.length) % publicTopics.length];
}

function atTable(q) {
  let action, reason;
  const clear = () => {
    game.replaceChildren();
    message.textContent = '';
  };
  function title(text) {
    const el = add('h2', text);
    el.tabIndex = -1;
    el.focus({preventScroll:true});
  }
  function choose() {
    clear();
    action = reason = undefined;
    add('p', 'Two taps. Play privately or compare with someone at your table.');
    q.actions.forEach((label, i) => button(label, () => {
      action = i;
      motives();
    }));
    button('Pick another question', () => { location.hash = 'table'; }, 'back');
  }
  function motives() {
    clear();
    title(q.actions[action]);
    add('p', 'Which reason feels closer?');
    q.reasons[action].forEach((label, i) => button(label, () => {
      reason = i;
      reflect();
    }));
    button('Change my choice', choose, 'back');
  }
  function reflect() {
    clear();
    title('Same choice, another reason');
    add('p', 'You picked “' + q.actions[action] + '” because “' + q.reasons[action][reason] + '”.');
    add('p', 'Someone else might pick it because “' + q.reasons[action][1 - reason] + '”.');
    add('div', q.followUp, 'reply');
    button('Compare face to face', cover, 'primary');
    button('Change reason', motives, 'back');
    button('Done', finish, 'back');
  }
  function cover() {
    clear();
    title('Keep your screen hidden for a moment.');
    add('p', 'Guess each other’s reason out loud. When you both want to, turn your phones around together.');
    button('Show my choice', reveal, 'primary');
    button('Done', finish, 'back');
  }
  function reveal() {
    clear();
    title(q.actions[action]);
    add('div', q.reasons[action][reason], 'reply');
    add('p', q.followUp);
    button('Cover my answer', cover);
    button('Done', finish, 'back');
  }
  function finish() {
    clear();
    action = reason = undefined;
    title('Your picks are cleared.');
    button('Play again', choose);
    button('Pick another question', () => { location.hash = 'table'; }, 'back');
  }
  choose();
}

function start(catalog) {
  const fragment = location.hash.slice(1);
  const table = fragment === 'today' || fragment === 'table' || fragment.startsWith('table/');
  const id = fragment === 'today' ? questionToday(catalog) : table ? fragment.slice(6) : fragment;
  const q = Object.hasOwn(catalog, id) && catalog[id];
  game.replaceChildren();
  message.textContent = '';
  if (!q || (table && q.trusted)) {
    document.querySelector('#topic').textContent = 'Guess why';
    document.querySelector('#prompt').textContent = 'Choose a situation';
    for (const [key, item] of Object.entries(catalog)) {
      if (table && item.trusted) continue;
      button(item.topic, () => { location.hash = table ? 'table/' + key : key; });
    }
    return;
  }
  document.querySelector('#topic').textContent = q.topic;
  document.querySelector('#prompt').textContent = q.prompt;
  if (table) {
    atTable(q);
    return;
  }
  const picks = [];
  function render() {
    game.replaceChildren();
    message.textContent = '';
    const step = picks.length;
    if (step < steps.length) {
      if (!step) {
        add('p', 'Make your choice, then guess theirs. Compare your reasons together.');
        if (q.trusted) add('p', 'Play this one with someone you know and trust.');
      }
      const heading = add('h2', steps[step]);
      heading.tabIndex = -1;
      if (step) heading.focus();
      const answers = step % 2 ? q.reasons[picks[step - 1]] : q.actions;
      answers.forEach((answer, i) => button(answer, () => { picks.push(i); render(); }));
    } else {
      const [own, why, other, guess] = picks;
      const reply = [q.prompt, 'My choice — ' + q.actions[own], 'My reason — ' + q.reasons[own][why],
        'My guess for you — ' + q.actions[other] + ' · “' + q.reasons[other][guess] + '”', q.followUp].join('\n\n');
      add('h2', 'How close did you get?');
      add('p', 'Here’s your reply. Send it to the person you played with to find out.');
      add('div', reply, 'reply');
      if (navigator.share) button('Share my reply', async () => {
        try { await navigator.share({text:reply}); }
        catch (e) { if (e.name !== 'AbortError') message.textContent = 'Try copying the reply instead.'; }
      }, 'primary');
      button('Copy my reply', async () => {
        try { await navigator.clipboard.writeText(reply); message.textContent = 'Copied. Paste it into your conversation.'; }
        catch { message.textContent = 'Select the reply above and copy it.'; }
      });
    }
    if (step) button('Back', () => { picks.pop(); render(); }, 'back');
    button('Choose a different topic', () => { location.hash = ''; }, 'back');
  }
  render();
}

fetch('js/situations.json').then(response => response.json()).then(catalog => {
  start(catalog);
  window.addEventListener('hashchange', () => start(catalog));
}).catch(() => {
  game.replaceChildren();
  add('p', 'We couldn’t load this question.');
  button('Try again', () => location.reload());
});
