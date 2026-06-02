const statusText = document.getElementById('statusText');
const resultsEl = document.getElementById('results');
const runListEl = document.getElementById('runList');
const boughtListEl = document.getElementById('boughtList');
const searchInput = document.getElementById('searchInput');
const yearInput = document.getElementById('yearInput');
const listNameInput = document.getElementById('listNameInput');
const limitSelect = document.getElementById('limitSelect');
const searchButton = document.getElementById('searchButton');

function showStatus(message, tone = 'info') {
  statusText.textContent = message;
  statusText.dataset.tone = tone;
}

function formatDescription(text) {
  return text?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() || 'No summary available yet.';
}

function renderResults(items) {
  if (!items.length) {
    resultsEl.innerHTML = '<p class="empty-state">No comics found. Try a different title.</p>';
    return;
  }

  resultsEl.innerHTML = items
    .map((item) => `
      <article class="comic-card">
        <img src="${item.image || 'https://via.placeholder.com/300x450?text=No+Cover'}" alt="${item.title}" />
        <div class="comic-copy">
          <h3>${item.title}</h3>
          <p class="meta">Issue #${item.issueNumber}</p>
          <p class="meta">${item.publisher}</p>
          <p class="meta">${item.coverDate}</p>
          <p class="summary">${formatDescription(item.description)}</p>
          <div class="actions">
            <button class="ghost" data-detail="${item.detailUrl}">View details</button>
            <button data-add="${encodeURIComponent(JSON.stringify(item))}">Add to run list</button>
          </div>
        </div>
      </article>
    `)
    .join('');
}

function groupBy(items, key) {
  return items.reduce((groups, item) => {
    const name = item[key] || 'Main Run List';
    groups[name] = groups[name] || [];
    groups[name].push(item);
    return groups;
  }, {});
}

function renderList(items, target, title) {
  if (!items.length) {
    target.innerHTML = '<p class="empty-state">Nothing here yet.</p>';
    return;
  }

  target.innerHTML = items
    .map((item) => `
      <article class="mini-card">
        <img src="${item.image_url || item.cover || 'https://via.placeholder.com/180x270?text=No+Cover'}" alt="${item.title || 'Cover'}" />
        <div class="mini-copy">
          <h3>${item.title || 'Untitled issue'}</h3>
          <p>${item.issue_number || 'Issue N/A'} · ${item.publisher || 'Unknown publisher'}</p>
          <p class="tiny">${item.description ? formatDescription(item.description) : 'No summary available.'}</p>
        </div>
        ${title === 'Run Lists' ? `<button data-buy="${item.id}">Bought it</button>` : '<span class="badge">Bought</span>'}
      </article>
    `)
    .join('');
}

async function loadLists() {
  try {
    const response = await fetch('/api/run-list');
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Unable to load the run list.');
    }

    const runItems = data.filter((item) => item.status === 'Run List');
    const boughtItems = data.filter((item) => item.status === 'Bought');
    const groupedLists = groupBy(runItems, 'list_name');

    if (!Object.keys(groupedLists).length) {
      runListEl.innerHTML = '<p class="empty-state">No run lists yet.</p>';
    } else {
      runListEl.innerHTML = Object.entries(groupedLists)
        .map(([name, items]) => `
          <section class="list-group">
            <h3 class="group-title">${name}</h3>
            <div class="stack compact-stack">${items.map((item) => `
              <article class="mini-card">
                <img src="${item.image_url || item.cover || 'https://via.placeholder.com/180x270?text=No+Cover'}" alt="${item.title || 'Cover'}" />
                <div class="mini-copy">
                  <h3>${item.title || 'Untitled issue'}</h3>
                  <p>${item.issue_number || 'Issue N/A'} · ${item.publisher || 'Unknown publisher'}</p>
                  <p class="tiny">${item.description ? formatDescription(item.description) : 'No summary available.'}</p>
                </div>
                <button data-buy="${item.id}">Bought it</button>
              </article>
            `).join('')}</div>
          </section>
        `)
        .join('');
    }

    renderList(boughtItems, boughtListEl, 'Bought');
  } catch (error) {
    showStatus(error.message, 'error');
  }
}

async function searchComics() {
  const query = searchInput.value.trim();
  if (!query) {
    showStatus('Enter a comic title or issue name first.', 'error');
    return;
  }

  showStatus('Searching Comic Vine…');

  try {
    const limit = limitSelect.value;
    const year = yearInput.value.trim();
    const response = await fetch(`/api/comicvine/search?q=${encodeURIComponent(query)}&limit=${limit}${year ? `&year=${encodeURIComponent(year)}` : ''}`);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Comic Vine search failed.');
    }

    renderResults(data.results || []);
    const yearLabel = year ? ` in ${year}` : '';
    showStatus(`Found ${data.results?.length || 0} matches for “${query}${yearLabel}” (up to ${limit} results).`);
  } catch (error) {
    resultsEl.innerHTML = '<p class="empty-state">Unable to fetch results right now.</p>';
    showStatus(error.message, 'error');
  }
}

async function addToRunList(item) {
  try {
    const listName = listNameInput.value.trim() || 'Main Run List';
    const response = await fetch('/api/run-list', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...item,
        list_name: listName,
        comicvineId: item.id,
        image: item.image || item.image_url || '',
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Could not add the comic.');
    }

    showStatus(`${item.title} was added to “${listName}”.`, 'success');
    await loadLists();
  } catch (error) {
    showStatus(error.message, 'error');
  }
}

async function markBought(id) {
  try {
    const response = await fetch(`/api/run-list/${id}`, { method: 'PATCH' });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Could not mark as bought.');
    }

    showStatus('Marked as bought and moved to your checked-off list.', 'success');
    await loadLists();
  } catch (error) {
    showStatus(error.message, 'error');
  }
}

searchButton.addEventListener('click', searchComics);
searchInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    searchComics();
  }
});

resultsEl.addEventListener('click', (event) => {
  const addButton = event.target.closest('[data-add]');
  const detailButton = event.target.closest('[data-detail]');

  if (addButton) {
    const item = JSON.parse(decodeURIComponent(addButton.dataset.add));
    addToRunList(item);
  }

  if (detailButton) {
    window.open(detailButton.dataset.detail, '_blank', 'noopener');
  }
});

runListEl.addEventListener('click', (event) => {
  const buyButton = event.target.closest('[data-buy]');
  if (buyButton) {
    markBought(buyButton.dataset.buy);
  }
});

loadLists();
