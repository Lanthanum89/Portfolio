type Mode = 'lines' | 'mainIn';

interface Language {
  name: string;
  lines: number;
  mainIn: number;
  repos: { name: string; lines: number; main: boolean }[];
}

const MAX_REPOS = 6;
const format = (value: number): string => value.toLocaleString('en-GB');

export function initLanguageChart(): void {
  const root = document.querySelector<HTMLElement>('[data-lang-chart]');
  const summary = root?.querySelector<HTMLElement>('[data-lang-summary]');
  const repoList = root?.querySelector<HTMLElement>('[data-lang-repos]');
  if (!root || !summary || !repoList) return;

  const languages = JSON.parse(root.dataset.languages ?? '[]') as Language[];
  const modeButtons = root.querySelectorAll<HTMLButtonElement>('[data-lang-mode]');
  const rows = [...root.querySelectorAll<HTMLElement>('[data-lang-row]')];
  let mode: Mode = 'lines';
  let selected = languages[0]?.name;

  const render = (): void => {
    const visible = languages.filter((l) => l[mode] > 0).sort((a, b) => b[mode] - a[mode]);
    if (visible.length === 0) return;
    const current = visible.find((l) => l.name === selected) ?? visible[0];
    selected = current.name;

    modeButtons.forEach((button) =>
      button.setAttribute('aria-pressed', String(button.dataset.langMode === mode))
    );

    const focused = document.activeElement;
    visible.forEach((language) => {
      const row = rows.find((el) => el.dataset.langRow === language.name);
      if (!row) return;
      row.hidden = false;
      row.parentElement?.append(row);
      row.querySelector('button')?.setAttribute('aria-pressed', String(language === current));
      const bar = row.querySelector<HTMLElement>('[data-lang-bar]');
      if (bar) bar.style.width = `${Math.max(1, (language[mode] / visible[0][mode]) * 100).toFixed(1)}%`;
      const value = row.querySelector('[data-lang-value]');
      if (value) value.textContent = format(language[mode]);
    });
    rows
      .filter((row) => !visible.some((l) => l.name === row.dataset.langRow))
      .forEach((row) => (row.hidden = true));
    // Re-appending a row drops focus from the button inside it.
    if (focused instanceof HTMLElement && root.contains(focused)) focused.focus({ preventScroll: true });

    const uses = current.repos.length;
    summary.textContent =
      `${current.name}: ${format(current.lines)} lines in ${uses} ${uses === 1 ? 'repo' : 'repos'}, ` +
      `main language in ${current.mainIn}.`;

    repoList.replaceChildren(
      ...current.repos.slice(0, MAX_REPOS).map((repo) => {
        const item = document.createElement('li');
        const link = document.createElement('a');
        link.href = `https://github.com/Lanthanum89/${repo.name}`;
        link.target = '_blank';
        link.rel = 'noreferrer';
        link.textContent = repo.name;
        const lines = document.createElement('span');
        lines.textContent = format(repo.lines);
        item.append(link, lines);
        return item;
      })
    );
    if (uses > MAX_REPOS) {
      const more = document.createElement('li');
      more.textContent = `and ${uses - MAX_REPOS} more`;
      repoList.append(more);
    }
  };

  modeButtons.forEach((button) =>
    button.addEventListener('click', () => {
      mode = button.dataset.langMode as Mode;
      render();
    })
  );
  rows.forEach((row) =>
    row.querySelector('button')?.addEventListener('click', () => {
      selected = row.dataset.langRow ?? selected;
      render();
    })
  );
  render();
}
