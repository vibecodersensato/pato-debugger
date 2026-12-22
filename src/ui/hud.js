function createElement(tag, className, attrs = {}) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
  return el;
}

function createIcon(name) {
  const span = createElement('span', 'material-symbols-outlined', { 'aria-hidden': 'true' });
  span.textContent = name;
  return span;
}

function getEffectiveTheme() {
  const attr = document.documentElement.getAttribute('data-theme');
  if (attr === 'light' || attr === 'dark') return attr;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function mountHud(boardScene) {
  const layer = createElement('div', 'hud-layer', { role: 'region', 'aria-label': 'Controles do jogo' });

  // Top bar
  const top = createElement('header', 'hud-top');

  const leftGroup = createElement('div', 'hud-group');
  const brand = createElement('div', 'brand-pill');
  const logo = createElement('img', '', { src: './assets/logo.png', alt: 'Pato Debugger' });
  const brandLabel = createElement('span');
  brandLabel.textContent = 'Pato Debugger';
  brand.append(logo, brandLabel);

  const ducksBadge = createElement('div', 'hud-stat hud-stat-duck', {
    'aria-live': 'polite',
    'aria-label': 'Patos restantes',
  });
  const ducksText = createElement('span');
  ducksText.textContent = '5 patos';
  ducksBadge.append(ducksText);

  const forceBadge = createElement('div', 'hud-stat', {
    'aria-live': 'polite',
    'aria-label': 'Nível de força',
  });
  forceBadge.textContent = 'Força 12/20';

  leftGroup.append(brand, ducksBadge, forceBadge);

  const rightGroup = createElement('div', 'hud-group');

  const size10Btn = createElement('button', 'btn btn-pill', {
    type: 'button',
    'aria-pressed': 'true',
    'aria-label': 'Usar placa 10 por 10',
  });
  size10Btn.textContent = '10×10';
  size10Btn.addEventListener('click', () => {
    boardScene.setBoardKey('10x10');
    size10Btn.blur();
  });

  const size14Btn = createElement('button', 'btn btn-pill', {
    type: 'button',
    'aria-pressed': 'false',
    'aria-label': 'Usar placa 14 por 14',
  });
  size14Btn.textContent = '14×14';
  size14Btn.addEventListener('click', () => {
    boardScene.setBoardKey('14x14');
    size14Btn.blur();
  });

  const resetBtn = createElement('button', 'btn btn-primary', {
    type: 'button',
    'aria-label': 'Recomeçar placa (tecla R)',
  });
  resetBtn.append(createIcon('refresh'));
  const resetLabel = createElement('span');
  resetLabel.textContent = 'Recomeçar';
  resetBtn.append(resetLabel);
  resetBtn.addEventListener('click', () => {
    boardScene.resetBoard();
    resetBtn.blur();
  });

  const themeBtn = createElement('button', 'btn btn-icon', {
    type: 'button',
    'aria-label': 'Alternar tema claro e escuro',
  });
  themeBtn.append(createIcon('light_mode'));
  themeBtn.addEventListener('click', () => {
    const next = getEffectiveTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    themeBtn.blur();
  });

  rightGroup.append(size10Btn, size14Btn, resetBtn, themeBtn);
  top.append(leftGroup, rightGroup);

  // Bottom bar
  const bottom = createElement('footer', 'hud-bottom');
  const hint = createElement('div', 'hud-hint');
  hint.innerHTML =
    '<strong>Mouse/toque:</strong> arraste para trás e solte · ' +
    '<strong>Teclado:</strong> ←/→ ângulo, ↑/↓ força, Shift fino, Espaço/Enter lança, R recomeça';

  const statusBadge = createElement('div', 'hud-status-badge', { 'aria-live': 'polite' });
  statusBadge.textContent = 'Pronto para lançar';

  bottom.append(hint, statusBadge);
  layer.append(top, bottom);
  document.body.append(layer);

  // Keyboard controls
  const onKeyDown = (event) => {
    const targetTag = event.target?.tagName;
    if (targetTag === 'INPUT' || targetTag === 'TEXTAREA' || targetTag === 'SELECT') {
      return;
    }

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      boardScene.adjustKeyboard(-0.08, 0, event.shiftKey);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      boardScene.adjustKeyboard(0.08, 0, event.shiftKey);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      boardScene.adjustKeyboard(0, 1, event.shiftKey);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      boardScene.adjustKeyboard(0, -1, event.shiftKey);
    } else if (event.key === ' ' || event.key === 'Enter') {
      if (targetTag === 'BUTTON') return;
      event.preventDefault();
      boardScene.launchFromKeyboard();
    } else if (event.key === 'r' || event.key === 'R') {
      event.preventDefault();
      boardScene.resetBoard();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  boardScene.onStateChange = (state) => {
    ducksText.textContent = state.ducksRemaining === 1 ? '1 pato' : `${state.ducksRemaining} patos`;
    forceBadge.textContent =
      state.forceLevel > 0 ? `Força ${state.forceLevel}/20` : 'Força mínima';

    size10Btn.setAttribute('aria-pressed', String(state.boardKey === '10x10'));
    size14Btn.setAttribute('aria-pressed', String(state.boardKey === '14x14'));

    if (state.lastEventLabel) {
      statusBadge.textContent = state.lastEventLabel;
      statusBadge.classList.toggle('is-gold', state.phase === 'flying');
    } else if (state.phase === 'flying') {
      statusBadge.textContent = `Em movimento · ${state.bounces} quique(s)`;
      statusBadge.classList.add('is-gold');
    } else if (state.phase === 'empty') {
      statusBadge.textContent = 'Sem patos — toque em Recomeçar';
      statusBadge.classList.remove('is-gold');
    } else {
      statusBadge.textContent = state.hasLastAim
        ? 'Marca da última mira visível'
        : 'Pronto para lançar';
      statusBadge.classList.remove('is-gold');
    }
  };

  return () => {
    window.removeEventListener('keydown', onKeyDown);
    layer.remove();
  };
}
