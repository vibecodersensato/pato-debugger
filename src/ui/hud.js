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
  const layer = createElement('div', 'hud-layer', {
    role: 'region',
    'aria-label': 'Controles do jogo',
  });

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

  const bugsBadge = createElement('div', 'hud-stat hud-stat-bug', {
    'aria-live': 'polite',
    'aria-label': 'Bugs restantes',
  });
  bugsBadge.append(createIcon('bug_report'));
  const bugsText = createElement('span');
  bugsText.textContent = '3 bugs';
  bugsBadge.append(bugsText);

  const scoreBadge = createElement('div', 'hud-stat hud-stat-score', {
    'aria-live': 'polite',
    'aria-label': 'Pontuação atual',
  });
  scoreBadge.textContent = '0 pts';

  const forceBadge = createElement('div', 'hud-stat', {
    'aria-live': 'polite',
    'aria-label': 'Nível de força',
  });
  forceBadge.textContent = 'Força 14/20';

  const perfBadge = createElement('div', 'hud-stat', {
    'aria-live': 'polite',
    hidden: 'true',
  });
  perfBadge.textContent = 'Partículas reduzidas';

  leftGroup.append(brand, ducksBadge, bugsBadge, scoreBadge, forceBadge, perfBadge);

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

  // Result overlay card (victory / defeat)
  const resultBackdrop = createElement('div', 'result-backdrop', {
    role: 'dialog',
    'aria-modal': 'true',
    'aria-labelledby': 'result-title',
    hidden: 'true',
  });
  const resultCard = createElement('div', 'result-card');
  const resultTitle = createElement('h2', 'result-title', { id: 'result-title' });
  const resultStars = createElement('div', 'result-stars', { 'aria-live': 'polite' });
  const resultSummary = createElement('div', 'result-summary');
  const resultGoals = createElement('div', 'result-goals');
  const resultQuote = createElement('p', 'result-quote');
  const resultRetryBtn = createElement('button', 'btn btn-primary result-action', {
    type: 'button',
  });
  resultRetryBtn.append(createIcon('refresh'));
  const retryText = createElement('span');
  retryText.textContent = 'Jogar novamente';
  resultRetryBtn.append(retryText);
  resultRetryBtn.addEventListener('click', () => {
    boardScene.resetBoard();
    resultRetryBtn.blur();
  });

  resultCard.append(
    resultTitle,
    resultStars,
    resultSummary,
    resultGoals,
    resultQuote,
    resultRetryBtn
  );
  resultBackdrop.append(resultCard);

  layer.append(top, bottom, resultBackdrop);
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
    bugsText.textContent = state.remainingBugs === 1 ? '1 bug' : `${state.remainingBugs} bugs`;
    scoreBadge.textContent = `${state.score} pts`;
    forceBadge.textContent =
      state.forceLevel > 0 ? `Força ${state.forceLevel}/20` : 'Força mínima';
    perfBadge.hidden = state.qualityMode !== 'reduced';

    size10Btn.setAttribute('aria-pressed', String(state.boardKey === '10x10'));
    size14Btn.setAttribute('aria-pressed', String(state.boardKey === '14x14'));

    statusBadge.classList.toggle('is-error', Boolean(state.featureHitNotice));

    if (state.lastEventLabel) {
      statusBadge.textContent = state.lastEventLabel;
      statusBadge.classList.toggle('is-gold', state.phase === 'flying' && !state.featureHitNotice);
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

    const showResult = (state.phase === 'won' || state.phase === 'lost') && state.boardResult;
    if (showResult) {
      const res = state.boardResult;
      resultBackdrop.hidden = false;
      resultTitle.textContent = res.cleared ? 'Placa limpa!' : 'Patos esgotados';

      resultStars.innerHTML = '';
      resultStars.setAttribute('aria-label', `${res.stars} de 3 estrelas`);
      for (let i = 1; i <= 3; i++) {
        const star = createIcon('star');
        star.classList.add('result-star', i <= res.stars ? 'is-earned' : 'is-empty');
        resultStars.append(star);
      }

      if (res.cleared) {
        resultSummary.innerHTML =
          `<div><span>Pontos das jogadas</span><strong>${state.score} pts</strong></div>` +
          `<div><span>Bônus de patos (${res.ducksRemaining} × 250)</span><strong>+${res.ducksBonus} pts</strong></div>` +
          `<div class="result-total"><span>Total final</span><strong>${res.finalScore} pts</strong></div>`;
        resultQuote.textContent = '"Sem bugs na placa. Pode subir pra produção."';
      } else {
        const leftLabel =
          state.remainingBugs === 1 ? 'Faltou 1 bug na placa.' : `Faltaram ${state.remainingBugs} bugs na placa.`;
        resultSummary.innerHTML =
          `<div><span>Situação</span><strong>${leftLabel}</strong></div>` +
          `<div class="result-total"><span>Pontos acumulados</span><strong>${res.finalScore} pts</strong></div>`;
        resultQuote.textContent = '"Na minha máquina passava. Tenta de novo!"';
      }

      if (state.goals) {
        resultGoals.textContent = `Metas: limpar a placa · até ${state.goals.ducksUsedMax} patos · mínimo ${state.goals.scoreMin} pts`;
      } else {
        resultGoals.textContent = '';
      }
    } else {
      resultBackdrop.hidden = true;
    }
  };

  return () => {
    window.removeEventListener('keydown', onKeyDown);
    layer.remove();
  };
}
