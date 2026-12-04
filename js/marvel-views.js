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

function fileRow(subject, lost, active, onOpen, file = subject.file) {
  const row = lost ? element('div', 'shield-file shield-redacted') : control('', onOpen, 'shield-file');
  if (lost) row.setAttribute('aria-label', subject.name + ', signal lost');
  else row.dataset.subject = subject.id;
  const identity = element('span', 'shield-file-identity');
  identity.append(element('b', '', lost ? 'Signal lost' : subject.name), element('small', '', lost ? subject.file : subject.identity));
  const info = element('span', 'shield-file-subject');
  info.append(portrait(subject, true), identity);
  const threat = threatTones[subject.threat] ? subject.threat : 'Unrated';
  row.append(element('span', 'shield-file-id', file), info, element('span', 'shield-file-group', groups[subject.group]),
    pill(active ? 'Live' : lost ? 'Lost' : threat, active ? 'live' : lost ? 'red' : threatTones[threat]),
    element('span', 'shield-file-arrow', lost ? '—' : '›'));
  return row;
}

const evidence = {
  'iron-man': ['jarvis', 'Workshop continuity log', 'The workshop console retained an after-hours recording and the corresponding light test.', 'Power up console'],
  'captain-marvel': ['pegasus', 'Test flight recovery report', 'Dr. Lawson’s flight recorder picked up a second energy signature before the crash.', 'Decode flight recorder'],
  'captain-america': ['hydra', 'Quarantined Triskelion attachment', 'An unsigned attachment was intercepted on the internal relay during the Triskelion breach.', 'Inspect attachment'],
  'mister-fantastic': ['herbie', 'Baxter Building maintenance ticket', 'A service unit filed its own diagnostic between deep-space transmissions.', 'Run maintenance check'],
};

const restricted = [
  ['deadpool', 'Corrupted record'], ['wolverine', 'Attachment missing'], ['hydra', 'Relay quarantined'],
  ['red-skull', 'Identity sealed'], ['pegasus', 'Flight data classified'], ['jarvis', 'Console offline'],
  ['herbie', 'Service report encrypted'],
];

export function isRestricted(subject) {
  return restricted.some(([id]) => id === subject.id);
}

function sealedRecord(id, label, file, actions) {
  const corrupt = id === 'deadpool';
  const row = corrupt ? control('', actions.inspect, 'shield-file shield-corrupt') : element('div', 'shield-file shield-sealed');
  const identity = element('span', 'shield-file-identity');
  const bar = element('span', 'shield-redaction');
  bar.setAttribute('aria-hidden', 'true');
  identity.append(bar, element('small', '', label));
  row.append(element('span', 'shield-file-id', file), identity,
    element('span', 'shield-file-group', 'Restricted'), pill(corrupt ? 'Error' : 'Sealed', corrupt ? 'red' : 'neutral'),
    element('span', 'shield-file-arrow', corrupt ? '›' : '—'));
  return row;
}

function fileFolder(name, index, subjects, catalog, session, activeId, actions) {
  const folder = element('details', 'shield-folder');
  if (index === 5) folder.classList.add('shield-restricted');
  folder.dataset.collection = String(index);
  folder.open = session.folders.has(index);
  folder.addEventListener('toggle', () => {
    if (folder.open) session.folders.add(index);
    else session.folders.delete(index);
  });
  const summary = element('summary', 'shield-folder-summary');
  const count = index === 5 ? restricted.length : subjects.length;
  summary.append(icon('folder'), element('b', '', name), element('span', 'shield-count', count + (count === 1 ? ' file' : ' files')),
    element('span', 'shield-folder-chevron', '›'));
  const rows = element('div', 'shield-folder-files');
  const columns = element('div', 'shield-file shield-table-heading');
  for (const label of ['File', 'Subject', 'Classification', 'Threat', '']) columns.append(element('span', '', label));
  const record = (subject, file) => fileRow(subject, session.missing.has(subject.id), subject.id === activeId, () => actions.open(subject.id), file);
  rows.append(columns);
  if (index === 5) {
    for (const [slot, [id, label]] of restricted.entries()) {
      const file = 'RES–0' + (slot + 1);
      rows.append(session.unlocked.has(id) ? record(catalog.byId.get(id), file) : sealedRecord(id, label, file, actions));
      if (id === 'deadpool' && session.deadpoolPrompt && !session.unlocked.has(id)) {
        const prompt = element('div', 'shield-wade-prompt');
        prompt.append(element('p', '', 'They marked me for deletion. You’re going to press it, aren’t you?'),
          control('Purge corrupted record', () => actions.recover('deadpool'), 'shield-button shield-danger'));
        rows.append(prompt);
      }
    }
  } else rows.append(...subjects.map(subject => record(subject)));
  folder.append(summary, rows);
  return folder;
}

export function archive(catalog, session, activeId, actions) {
  const page = element('section', 'shield-archive');
  const header = element('header', 'shield-archive-intro');
  const identity = element('div');
  identity.append(title('h3', 'Intelligence archive'), element('p', '', 'Enhanced individuals, affiliations and field recordings.'));
  const active = catalog.byId.get(activeId)?.name || (activeId === catalog.assembly.script ? 'Avengers' : '');
  const status = element('div', 'shield-archive-status');
  status.append(element('span', 'shield-status-dot'),
    element('span', '', session.missing.size ? session.missing.size + ' records offline' : active ? active + ' active' : 'Archive online'));
  status.dataset.tone = session.missing.size ? 'red' : active ? 'live' : 'neutral';
  header.append(identity, status);

  const dispatch = control('', actions.assemble, 'shield-dispatch');
  const emblem = element('img');
  emblem.src = media('avengers-emblem', '.svg');
  emblem.alt = '';
  const directive = element('span', 'shield-dispatch-copy');
  directive.append(element('span', 'shield-code', 'Priority one operation'), element('b', '', 'Avengers Assemble'));
  dispatch.append(emblem, directive, element('span', 'shield-dispatch-run', 'Launch ›'));
  const tools = element('div', 'shield-archive-tools');
  const random = control('Random file', actions.random);
  random.prepend(icon('shuffle'));
  tools.append(random);
  if (session.missing.size || session.snapPending) {
    tools.append(control('Gamma recovery', actions.restore, 'shield-button shield-danger'));
  }
  tools.append(control('Reset session', actions.reset, 'shield-button shield-text-button'));
  const readout = element('p', 'shield-scan-readout', session.warning);
  readout.setAttribute('role', 'status');
  const visible = catalog.subjects.filter(subject => !isRestricted(subject));
  const collections = element('div', 'shield-folder-list');
  collections.append(...groups.map((name, index) => fileFolder(name, index, visible.filter(subject => subject.group === index), catalog, session, activeId, actions)));
  page.append(header, dispatch, tools, readout, collections);
  return page;
}

function relatedEvidence(subject, session, recover) {
  const entry = evidence[subject.id];
  if (!entry) return;
  const [id, label, description, action] = entry;
  const disclosure = element('details', 'shield-evidence');
  const summary = element('summary', '', label);
  summary.prepend(icon('folder'));
  const body = element('div');
  const button = control(session.unlocked.has(id) ? 'Open archived file' : action, () => recover(id));
  body.append(element('p', '', description), button);
  disclosure.append(summary, body);
  return disclosure;
}

const operations = {
  deadpool: ['Override', 'Hi. This is my app now.', 'You hit purge. Adorable.', 'I changed the admin password.', 'ADMIN OVERRIDDEN / Wade says hi.'],
  hydra: ['Triskelion relay', 'S.H.I.E.L.D. session intercepted', 'Internal credentials accepted', 'HYDRA protocol active', 'Schmidt dossier decrypted'],
  pegasus: ['Flight recorder', 'Light-speed test flight', 'Locate Lawson’s recorder', 'Reconstruct the flight path', 'Energy core identified'],
  jarvis: ['Stark workshop', 'Console coming online', 'Verify Stark credentials', 'Restore the workshop lighting bus', 'Workshop recording available'],
  herbie: ['Baxter Building', 'Maintenance uplink', 'Connect to service unit', 'Cycle optical and motor diagnostics', 'H.E.R.B.I.E. service log recovered'],
};

export function recovery(id, step, cancel) {
  const [label, name, ...steps] = operations[id];
  const page = element('section', 'shield-recovery');
  page.dataset.operation = id;
  page.style.setProperty('--recovery-progress', (step + 1) / steps.length);
  const graphic = element('div', 'shield-recovery-graphic');
  graphic.setAttribute('aria-hidden', 'true');
  graphic.append(element('i'), element('i'), element('i'));
  const text = element('div', 'shield-recovery-details');
  const status = element('p', 'shield-signal-status', steps[step]);
  status.setAttribute('role', 'status');
  text.append(element('span', 'shield-code', label), title('h3', name), status,
    control('← Return', cancel, 'shield-button shield-text-button'));
  page.append(graphic, text);
  return page;
}

export function advanceRecovery(page, id, step) {
  const steps = operations[id].slice(2);
  page.querySelector('.shield-signal-status').textContent = steps[step];
  page.style.setProperty('--recovery-progress', (step + 1) / steps.length);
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
  const attachment = relatedEvidence(subject, session, actions.recoverFile);
  if (attachment) page.append(attachment);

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
    note.append(pill('Annotation rejected', 'red'), element('strong', '', 'ADMIN OVERRIDDEN / Wade says hi.'),
      element('p', '', 'They left the Canadian out of the archive. I left you a copy.'),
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
  banner.style.setProperty('--assembly-impact', catalog.assemblyImpact + 's');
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
