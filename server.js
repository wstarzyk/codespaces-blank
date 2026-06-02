const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const SHEETDB_URL = 'https://sheetdb.io/api/v1/72seve0rznjrv';
const COMIC_VINE_API_KEY = 'e375eeb19ff654971e36e4754f6e4b3c1300a6b7';

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

async function fetchJson(url) {
  const response = await fetch(url, { headers: { 'Content-Type': 'application/json' } });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Request failed (${response.status}): ${text}`);
  }
  return response.json();
}

async function sheetDbFetch(pathname, options = {}) {
  const response = await fetch(`${SHEETDB_URL}${pathname}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`SheetDB request failed (${response.status}): ${text}`);
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return response.json();
  }

  return response.text();
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, message: 'Comic run list API is live.' });
});

app.get('/api/comicvine/search', async (req, res) => {
  try {
    const query = (req.query.q || '').trim();
    if (!query) {
      return res.status(400).json({ error: 'Please provide a search query.' });
    }

    const requestedLimit = Math.min(parseInt(req.query.limit || '100', 10) || 100, 100);
    const year = (req.query.year || '').trim();

    const url = new URL('https://comicvine.gamespot.com/api/issues/');
    url.searchParams.set('api_key', COMIC_VINE_API_KEY);
    url.searchParams.set('format', 'json');
    url.searchParams.set('limit', String(requestedLimit));
    url.searchParams.set('sort', 'name:asc');
    url.searchParams.set('field_list', 'id,name,issue_number,cover_date,publisher,description,image,site_detail_url');

    url.searchParams.set('filter', `name:${query}`);

    const data = await fetchJson(url.toString());
    let results = (data.results || []).map((item) => ({
      id: item.id,
      title: item.name || 'Untitled issue',
      issueNumber: item.issue_number || 'N/A',
      publisher: item.publisher?.name || 'Unknown publisher',
      coverDate: item.cover_date || 'Unknown date',
      description: item.description || 'No summary available yet.',
      image: item.image?.original_url || item.image?.thumb_url || '',
      detailUrl: item.site_detail_url || '',
    }));

    if (year) {
      results = results.filter((item) => item.coverDate.startsWith(String(year)));
    }

    res.json({ results });
  } catch (error) {
    console.error('Comic Vine search failed:', error);
    res.status(500).json({ error: 'Comic Vine lookup failed. Please try again.' });
  }
});

app.get('/api/run-list', async (_req, res) => {
  try {
    const rows = await sheetDbFetch('');
    res.json(rows);
  } catch (error) {
    console.error('SheetDB read failed:', error);
    res.status(500).json({ error: 'Could not load the run list right now.' });
  }
});

app.post('/api/run-list', async (req, res) => {
  try {
    const payload = {
      title: req.body.title || 'Untitled issue',
      issue_number: req.body.issueNumber || '',
      publisher: req.body.publisher || '',
      cover_date: req.body.coverDate || '',
      description: req.body.description || '',
      image_url: req.body.image || req.body.image_url || '',
      detail_url: req.body.detailUrl || '',
      list_name: req.body.list_name || 'Main Run List',
      status: 'Run List',
      added_at: new Date().toISOString(),
      comicvine_id: req.body.comicvineId || '',
    };

    const result = await sheetDbFetch('', {
      method: 'POST',
      body: JSON.stringify([payload]),
    });

    res.status(201).json(result);
  } catch (error) {
    console.error('SheetDB create failed:', error);
    res.status(500).json({ error: 'Could not add the title to the run list.' });
  }
});

app.patch('/api/run-list/:id', async (req, res) => {
  try {
    const update = {
      status: 'Bought',
      bought_at: new Date().toISOString(),
    };

    const result = await sheetDbFetch(`/id/${req.params.id}`, {
      method: 'PATCH',
      body: JSON.stringify(update),
    });

    res.json(result);
  } catch (error) {
    console.error('SheetDB update failed:', error);
    res.status(500).json({ error: 'Could not mark that issue as bought.' });
  }
});

app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Comic run list app is running on http://localhost:${PORT}`);
});
