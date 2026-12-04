import { media } from './marvel-data.js';
import { telemetry } from './marvel-telemetry.js';

export function element(tag, css, content) {
  const node = document.createElement(tag);
  if (css) node.className = css;
  if (content !== undefined) node.textContent = content;
  return node;
}

export function control(label, action, css = 'shield-button') {
  const button = element('button', css, label);
  button.type = 'button';
  button.addEventListener('click', action);
  return button;
}

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', '#i-' + name);
  svg.append(use);
  return svg;
}

function title(tag, text) {
  const heading = element(tag, '', text);
  heading.tabIndex = -1;
  return heading;
}

const groups = [
  'Avengers', 'Independent operatives', 'Guardians', 'Fantastic Four', 'Persons of interest', 'Restricted records',
];

export function portrait(subject, thumbnail = false) {
  const frame = element('span', 'shield-portrait' + (thumbnail ? ' shield-thumbnail' : ''));
  const image = document.createElement('img');
  image.src = media(subject.id, thumbnail ? '-tile.webp' : '.webp');
  image.alt = thumbnail ? '' : subject.name;
  image.loading = thumbnail ? 'lazy' : 'eager';
  image.decoding = 'async';
  image.onerror = () => {
    if (thumbnail && image.src !== media(subject.id)) image.src = media(subject.id);
    else image.hidden = true;
  };
  frame.append(image);
  return frame;
}

function pill(label, kind) {
  const mark = element('span', 'shield-pill', label);
  mark.dataset.tone = kind;
  return mark;
}

const threatTones = { HIGH: 'neutral', EXTREME: 'amber', CRITICAL: 'red' };

function fileRow(subject, lost, active, onOpen) {
  const row = lost ? element('div', 'shield-file shield-redacted') : control('', onOpen, 'shield-file');
  if (lost) row.setAttribute('aria-label', subject.name + ', signal lost');
  else row.dataset.subject = subject.id;
  const identity = element('span', 'shield-file-identity');
  identity.append(element('b', '', lost ? 'Signal lost' : subject.name), element('small', '', lost ? subject.file : subject.identity));
  const info = element('span', 'shield-file-subject');
  info.append(portrait(subject, true), identity);
  const threat = threatTones[subject.threat] ? subject.threat : 'Unrated';
  row.append(element('span', 'shield-file-id', subject.file), info, element('span', 'shield-file-group', groups[subject.group]),
    pill(active ? 'Live' : lost ? 'Lost' : threat, active ? 'live' : lost ? 'red' : threatTones[threat]),
    element('span', 'shield-file-arrow', lost ? '—' : '›'));
  return row;
}

const intercepted = {
  'hail hydra': {
    id: 'red-skull', file: 'INT–019', name: 'HYDRA transmission',
    detail: 'A cipher recorded inside a compromised S.H.I.E.L.D. relay matches Johann Schmidt’s wartime network. The original transmission remains sealed.',
  },
  'project pegasus': {
    id: 'captain-marvel', file: 'ARC–089', name: 'Project P.E.G.A.S.U.S.',
    detail: 'Recovered flight recorder from Dr. Wendy Lawson’s test aircraft. The energy spike matches the first documented photon event involving Carol Danvers.',
  },
};

export function archive(catalog, session, activeId, actions) {
  const page = element('section', 'shield-archive');
  const rail = element('aside', 'shield-rail');
  const main = element('div', 'shield-index');
  const heading = title('h3', 'Intelligence archive');
  const summary = element('div', 'shield-archive-intro');
  const active = catalog.byId.get(activeId)?.name || (activeId === catalog.assembly.script ? 'Avengers' : '');
  summary.append(heading, element('p', '', 'Enhanced individuals, affiliations and field recordings.'));
  const collection = element('nav', 'shield-collections');
  collection.setAttribute('aria-label', 'Record collections');
  const operations = element('div', 'shield-operations');
  const dispatch = control('Avengers Assemble', actions.assemble, 'shield-button shield-primary');
  dispatch.prepend(icon('effects'));
  const random = control('Random dossier', actions.random);
  random.prepend(icon('shuffle'));
  operations.append(dispatch, random);
  if (session.missing.size || session.snapPending) {
    operations.append(control('Gamma recovery', actions.restore, 'shield-button shield-danger'));
  }
  const status = element('div', 'shield-archive-status');
  status.append(element('span', 'shield-status-dot'),
    element('span', '', session.missing.size ? session.missing.size + ' records offline' : active ? active + ' active' : 'Archive online'));
  status.dataset.tone = session.missing.size ? 'red' : active ? 'live' : 'neutral';
  rail.append(element('h4', '', 'Collections'), collection, element('h4', '', 'Operations'), operations, status,
    control('Reset session', actions.reset, 'shield-button shield-text-button'));
  const tools = element('div', 'shield-index-tools');
  const search = element('label', 'shield-search');
  const input = element('input');
  input.type = 'search';
  input.placeholder = 'Search by name, alias or file ID';
  input.setAttribute('aria-label', 'Search archive');
  input.value = session.search;
  search.append(icon('search'), input);
  const total = element('span', 'shield-count');
  total.setAttribute('aria-live', 'polite');
  tools.append(search, total);
  const readout = element('p', 'shield-scan-readout', session.warning);
  readout.setAttribute('role', 'status');
  const grid = element('div', 'shield-index-rows');
  main.append(summary, tools, readout, grid);
  page.append(rail, main);

  const visible = catalog.subjects.filter(subject => subject.group !== 5 || session.unlocked.has(subject.id));
  const choices = ['All records', ...groups];
  const selectors = choices.map((label, index) => {
    const count = index === 0 ? visible.length : index === 6 && !session.unlocked.has('deadpool')
      ? 1 : visible.filter(subject => subject.group === index - 1).length;
    const button = control('', () => {
      session.collection = index - 1;
      update();
    }, 'shield-collection');
    button.append(element('span', '', label), element('b', '', count));
    collection.append(button);
    return button;
  });

  function update() {
    const term = session.search.trim().toLowerCase();
    const evidence = intercepted[term];
    const rows = visible.filter(subject => (session.collection < 0 || session.collection === subject.group) &&
      [subject.name, subject.identity, subject.origin, subject.file, groups[subject.group]].some(value => value.toLowerCase().includes(term)));
    selectors.forEach((button, index) => button.setAttribute('aria-pressed', String(index === session.collection + 1)));
    const columns = element('div', 'shield-file shield-table-heading');
    for (const label of ['File', 'Subject', 'Classification', 'Threat', '']) columns.append(element('span', '', label));
    total.textContent = evidence ? '01 intercept' : String(rows.length).padStart(2, '0') + ' records';
    if (evidence) {
      const record = element('article', 'shield-intercept');
      const button = control('Open linked dossier', () => actions.open(evidence.id));
      button.disabled = session.missing.has(evidence.id);
      record.append(element('span', 'shield-code', evidence.file), element('h4', '', evidence.name), element('p', '', evidence.detail), button);
      grid.replaceChildren(record);
      return;
    }
    const corrupted = session.collection === 5 && !term && !session.unlocked.has('deadpool');
    grid.replaceChildren(columns, ...rows.map(subject =>
      fileRow(subject, session.missing.has(subject.id), subject.id === activeId, () => actions.open(subject.id))));
    if (corrupted) {
      const record = control('', actions.recover, 'shield-file shield-corrupt');
      record.append(element('span', 'shield-file-id', 'ERR–███'), element('b', '', 'Corrupted record'), element('span', 'shield-file-group', 'Restricted'),
        pill('Error', 'red'), element('span', 'shield-file-arrow', '›'));
      grid.append(record);
    } else if (!rows.length) grid.append(element('p', 'shield-empty', 'No records match this search.'));
  }
  input.addEventListener('input', () => {
    session.search = input.value;
    update();
  });
  update();
  return page;
}

function metadata(subject, group) {
  const table = element('dl', 'shield-metadata');
  for (const [label, value] of [
    ['Legal identity', subject.identity], ['Affiliation', group], ['Classification / origin', subject.origin],
    ['Threat rating', pill(subject.threat, threatTones[subject.threat])],
  ]) {
    const entry = element('div');
    const data = element('dd');
    data.append(value);
    entry.append(element('dt', '', label), data);
    table.append(entry);
  }
  return table;
}

export function dossier(subject, catalog, session, active, actions) {
  const page = element('article', 'shield-dossier');
  const toolbar = element('div', 'shield-dossier-bar');
  toolbar.append(control('← Intelligence archive', actions.back, 'shield-button shield-text-button'),
    element('span', 'shield-code', subject.file + ' / ' + groups[subject.group]));
  const body = element('div', 'shield-dossier-body');
  const visual = element('div', 'shield-projection');
  const image = portrait(subject);
  image.classList.add('shield-dossier-portrait');
  visual.append(image);
  const ledger = element('div', 'shield-ledger');
  const heading = title('h3', subject.name);
  const markers = element('div', 'shield-dossier-markers');
  markers.append(element('span', 'shield-code', 'SUBJECT ' + subject.file));
  if (active) markers.append(pill('Signature active', 'live'));
  ledger.append(markers, heading, metadata(subject, groups[subject.group]), element('p', 'shield-analysis', subject.intel));

  const controls = element('div', 'shield-dossier-actions');
  const replicate = control(subject.id === 'deadpool' ? 'Push the big red button' : 'Activate signature', actions.activate, 'shield-button shield-primary');
  replicate.prepend(icon('play'));
  controls.append(replicate);
  if (subject.recording) {
    const recording = control('Play recording', actions.recording, 'shield-button shield-recording-control');
    recording.prepend(icon('sound'));
    controls.append(recording);
  }
  const status = element('p', 'shield-signal-status');
  status.setAttribute('role', 'status');
  ledger.append(controls, status);
  if (subject.recording) {
    const source = element('a', 'shield-recording-source', subject.recording.production);
    source.href = subject.recording.source;
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    const entry = element('p', 'shield-recording-source');
    entry.append('Archive audio · ', source);
    if (subject.recording.duration) entry.append(' · ' + subject.recording.duration + ' s');
    ledger.append(entry);
  }
  body.append(visual, ledger);
  page.append(toolbar, body, telemetry(subject, subject.signature));

  if (subject.id === 'thanos') {
    const panel = element('section', 'shield-stone-panel');
    panel.append(element('h4', '', 'Gauntlet telemetry'));
    const stones = element('div', 'shield-stones');
    for (const [name, color] of catalog.stones) {
      const stone = element('span', '', name);
      stone.style.setProperty('--stone', '#' + color);
      stone.dataset.charged = String(session.stoneCount > stones.children.length);
      stones.append(stone);
    }
    const signal = element('p', 'shield-cosmic-status', session.warning);
    signal.setAttribute('role', 'status');
    panel.append(stones, signal);
    page.append(panel);
  }
  if (subject.id === 'deadpool') {
    const note = element('aside', 'shield-field-note');
    note.append(pill('Annotation rejected', 'red'), element('p', '', 'They left the Canadian out of the archive. I left you a copy.'),
      control('Open attached file', actions.logan));
    page.append(note);
  }
  return page;
}

export function assembly(catalog, session, message, actions) {
  const page = element('section', 'shield-assembly');
  const toolbar = element('div', 'shield-dossier-bar');
  toolbar.append(control(session.assemblyRunning ? '← Abort operation' : '← Intelligence archive', actions.back, 'shield-button shield-text-button'),
    element('span', 'shield-code', 'OPERATIONS / AVENGERS INITIATIVE'));
  const banner = element('div', 'shield-assembly-banner');
  const branding = element('div');
  branding.append(pill('Priority one', 'amber'), title('h3', 'Avengers Assemble'),
    element('p', 'shield-link-count', session.assembled + ' / ' + catalog.team.length + ' signatures linked'));
  const emblem = element('img', 'shield-assembly-emblem');
  emblem.src = media('avengers-emblem', '.svg');
  emblem.alt = '';
  banner.append(branding, emblem);
  const team = element('ol', 'shield-assembly-team');
  for (const [index, subject] of catalog.team.entries()) {
    const agent = element('li');
    agent.dataset.linked = String(index < session.assembled);
    const name = element('div');
    name.append(element('b', '', subject.name), element('span', 'shield-code', subject.file));
    agent.append(portrait(subject, true), name, element('span', 'shield-team-status', index < session.assembled ? 'Online' : 'Standby'));
    team.append(agent);
  }
  const status = element('p', 'shield-signal-status', message || 'Authenticating field response');
  status.setAttribute('role', 'status');
  page.append(toolbar, banner, team, status);
  if (message === 'ALL SYSTEMS SYNCHRONIZED') page.classList.add('shield-assembled');
  return page;
}
