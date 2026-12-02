// Vercel serverless function — proxies CurseForge so the API key stays on the server.
// Env vars (Vercel → Project → Settings → Environment Variables):
//   CURSEFORGE_API_KEY   (required)
//   CURSEFORGE_MOD_IDS   (optional) comma-separated project IDs, e.g. "123456,234567"
//                        If set, only these projects are returned (most reliable).

const API = 'https://api.curseforge.com/v1';
const GAME_ID = 432; // Minecraft
const OWNER = 'nonkungch';
const CLASS_IDS = [6, 12, 17, 4471, 5]; // mods, resource packs, worlds, modpacks, bukkit plugins

async function cf(path, options = {}) {
  const res = await fetch(API + path, {
    ...options,
    headers: {
      Accept: 'application/json',
      'x-api-key': process.env.CURSEFORGE_API_KEY,
      ...(options.headers || {})
    },
    signal: AbortSignal.timeout(8000)
  });
  if (!res.ok) throw new Error(`CurseForge ${res.status}`);
  return res.json();
}

module.exports = async (req, res) => {
  if (!process.env.CURSEFORGE_API_KEY) {
    return res.status(500).json({ error: 'CURSEFORGE_API_KEY is not set' });
  }

  const { action, id } = req.query;

  try {
    let payload;

    if (action === 'mods') {
      const ids = (process.env.CURSEFORGE_MOD_IDS || '')
        .split(',').map(s => s.trim()).filter(s => /^\d+$/.test(s)).map(Number);

      if (ids.length) {
        payload = await cf('/mods', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ modIds: ids })
        });
      } else {
        const lists = await Promise.all(CLASS_IDS.map(classId =>
          cf(`/mods/search?gameId=${GAME_ID}&classId=${classId}&searchFilter=${OWNER}&pageSize=50`)
            .then(r => r.data || []).catch(() => [])
        ));
        const mine = lists.flat().filter(m =>
          (m.authors || []).some(a => (a.name || '').toLowerCase() === OWNER));
        payload = { data: mine };
      }
    } else if (action === 'files' && /^\d+$/.test(id || '')) {
      payload = await cf(`/mods/${id}/files?pageSize=15`);
    } else {
      return res.status(400).json({ error: 'bad request' });
    }

    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    return res.status(200).json(payload);
  } catch (e) {
    return res.status(502).json({ error: 'upstream failed' });
  }
};
