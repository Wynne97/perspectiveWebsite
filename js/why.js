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

function start(catalog) {
  const id = location.hash.slice(1);
  const q = Object.hasOwn(catalog, id) && catalog[id];
  game.replaceChildren();
  message.textContent = '';
  if (!q) {
    document.querySelector('#topic').textContent = 'Guess why';
    document.querySelector('#prompt').textContent = 'Choose a situation';
    for (const [key, item] of Object.entries(catalog)) {
      button(item.topic, () => { location.hash = key; });
    }
    return;
  }
  document.querySelector('#topic').textContent = q.topic;
  document.querySelector('#prompt').textContent = q.prompt;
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
