const owner = 'spacefarergames';
const github = 'https://github.com/' + owner;
const api = 'https://api.github.com';
const repoList = document.querySelector('#catalog');
const search = document.querySelector('#search');
const feed = document.querySelector('#feed');
const catalogStatus = document.querySelector('#catalog-status');
const activityStatus = document.querySelector('#activity-status');
const home = owner + '.github.io';
let repos = [];
let media = {};

function node(tag, value, parent) {
  const el = document.createElement(tag);
  if (value) el.textContent = value;
  if (parent) parent.append(el);
  return el;
}
function link(title, url, parent) {
  const el = node('a', title, parent);
  el.href = url;
  return el;
}
function date(value, parent) {
  const el = node('time', new Date(value).toLocaleDateString(), parent);
  el.dateTime = value;
}
async function read(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  return response.json();
}
function commitList(repo, details) {
  const summary = node('summary', 'Recent commits', details);
  const list = node('ul', '', details);
  details.addEventListener('toggle', async () => {
    if (!details.open || details.dataset.loaded) return;
    details.dataset.loaded = 'true';
    list.replaceChildren(node('li', 'Loading commits…'));
    try {
      const commits = await read(api + '/repos/' + owner + '/' + encodeURIComponent(repo.name) + '/commits?per_page=6');
      list.replaceChildren();
      for (const commit of commits) {
        const item = node('li', '', list);
        link(commit.commit.message.split('\n')[0], commit.html_url, item);
      }
    } catch {
      list.replaceChildren();
      link('Open the full commit history on GitHub', repo.html_url + '/commits', node('li', '', list));
      delete details.dataset.loaded;
    }
  });
  return summary;
}
function renderCatalog() {
  const query = search.value.trim().toLowerCase();
  const visible = repos.filter(repo => (repo.name + ' ' + (repo.description || '')).toLowerCase().includes(query));
  repoList.replaceChildren();
  for (const repo of visible) {
    const card = node('article', '', repoList);
    card.className = 'card';
    const art = node('img', '', card);
    art.alt = '';
    art.loading = 'lazy';
    const pictures = media[repo.name] || [];
    art.src = pictures[0] || 'https://opengraph.githubassets.com/1/' + owner + '/' + encodeURIComponent(repo.name);
    art.addEventListener('error', () => art.remove(), { once: true });
    const body = node('div', '', card);
    body.className = 'card-body';
    node('small', repo.archived ? 'Archived' : repo.fork ? 'Fork' : 'Public project', body);
    node('h3', repo.name, body);
    node('p', repo.description || 'See the project README for details.', body);
    date(repo.pushed_at, body);
    const actions = node('div', '', body);
    actions.className = 'links';
    link('Project & setup', repo.html_url, actions);
    link('Releases & downloads', repo.html_url + '/releases', actions);
    if (repo.name === 'RedTunic') link('Project website', 'https://spacefarergames.github.io/RedTunic/', actions);
    if (pictures.length > 1) {
      const gallery = node('details', '', body);
      node('summary', 'Project gallery', gallery);
      gallery.addEventListener('toggle', () => {
        if (!gallery.open || gallery.dataset.loaded) return;
        gallery.dataset.loaded = 'true';
        for (const url of pictures) {
          const anchor = link('', url, gallery);
          const image = node('img', '', anchor);
          image.alt = repo.name + ' project artwork or screenshot';
          image.loading = 'lazy';
          image.src = url;
        }
      });
    }
    commitList(repo, node('details', '', body));
  }
  catalogStatus.textContent = visible.length ? visible.length + ' projects shown' : 'No matching projects.';
}
function renderEvents(events, snapshot) {
  feed.replaceChildren();
  const pushes = events.filter(e => e.type === 'PushEvent' || e.type === 'Commit').slice(0, 15);
  activityStatus.textContent = (snapshot ? 'Saved feed. ' : 'Fetched from GitHub. ') +
    (pushes.length ? 'Recent public activity shown.' : 'No public activity returned.');
  for (const e of pushes) {
    const item = node('li', '', feed);
    const url = 'https://github.com/' + e.repo.name;
    link(e.repo.name.replace(owner + '/', ''), url, item);
    const ref = (e.payload.ref || '').replace('refs/heads/', '');
    item.append(' · ' + (ref || (e.type === 'Commit' ? 'Commit' : 'Push')) + ' · ');
    date(e.created_at, item);
    if (e.payload.head) {
      item.append(' · ');
      link(e.payload.head.slice(0, 8), url + '/commit/' + e.payload.head, item);
    }
  }
}
search.addEventListener('input', renderCatalog);
async function start() {
  try { media = await read('project-media.json'); } catch { /* GitHub previews still work. */ }
  try {
    const snapshot = await read('snapshot.json');
    repos = snapshot.repos;
    renderCatalog();
    renderEvents(snapshot.events, true);
  } catch {
    catalogStatus.textContent = 'The catalog is temporarily unavailable.';
  }
  const [catalog, events] = await Promise.allSettled([
    read(api + '/users/' + owner + '/repos?per_page=100&sort=pushed'),
    read(api + '/users/' + owner + '/events/public?per_page=100'),
  ]);
  if (catalog.status === 'fulfilled') {
    repos = catalog.value.filter(repo => repo.name !== home);
    renderCatalog();
  }
  if (events.status === 'fulfilled' && events.value.some(e => e.type === 'PushEvent')) renderEvents(events.value, false);
  else if (!feed.children.length) activityStatus.textContent = 'Live activity is temporarily unavailable.';
}
start();
