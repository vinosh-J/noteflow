const express = require('express');
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new Database(path.join(DATA_DIR, 'noteflow.sqlite'));
db.pragma('journal_mode = WAL');
db.exec(`
  CREATE TABLE IF NOT EXISTS notebooks (
    id TEXT PRIMARY KEY, title TEXT NOT NULL, subject TEXT DEFAULT '', color TEXT DEFAULT '#e8e4ff',
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS notes (
    id TEXT PRIMARY KEY, notebook_id TEXT NOT NULL, title TEXT NOT NULL, content TEXT DEFAULT '',
    strokes TEXT DEFAULT '[]', updated_at TEXT NOT NULL,
    FOREIGN KEY(notebook_id) REFERENCES notebooks(id) ON DELETE CASCADE
  );
`);
app.use(express.json({ limit: '15mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const now = () => new Date().toISOString();
app.get('/api/health', (_req, res) => res.json({ ok: true, app: 'NoteFlow', storage: 'SQLite' }));
app.get('/api/notebooks', (_req, res) => {
  const rows = db.prepare(`SELECT n.*, (SELECT COUNT(*) FROM notes WHERE notebook_id=n.id) AS note_count FROM notebooks n ORDER BY updated_at DESC`).all();
  res.json(rows);
});
app.post('/api/notebooks', (req, res) => {
  const { id, title, subject = '', color = '#e8e4ff' } = req.body || {};
  if (!title || !String(title).trim()) return res.status(400).json({ error: 'Notebook title is required.' });
  const key = id || cryptoId(); const stamp = now();
  db.prepare('INSERT INTO notebooks (id,title,subject,color,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(key, String(title).trim(), String(subject), color, stamp, stamp);
  res.status(201).json(db.prepare('SELECT * FROM notebooks WHERE id=?').get(key));
});
app.patch('/api/notebooks/:id', (req, res) => {
  const old = db.prepare('SELECT * FROM notebooks WHERE id=?').get(req.params.id);
  if (!old) return res.status(404).json({ error: 'Notebook not found.' });
  const title = req.body.title ?? old.title; const subject = req.body.subject ?? old.subject; const color = req.body.color ?? old.color;
  db.prepare('UPDATE notebooks SET title=?,subject=?,color=?,updated_at=? WHERE id=?').run(title, subject, color, now(), old.id);
  res.json(db.prepare('SELECT * FROM notebooks WHERE id=?').get(old.id));
});
app.delete('/api/notebooks/:id', (req, res) => {
  db.prepare('DELETE FROM notes WHERE notebook_id=?').run(req.params.id);
  const info = db.prepare('DELETE FROM notebooks WHERE id=?').run(req.params.id);
  res.json({ deleted: info.changes > 0 });
});
app.get('/api/notebooks/:id/notes', (req, res) => res.json(db.prepare('SELECT id,notebook_id,title,content,updated_at FROM notes WHERE notebook_id=? ORDER BY updated_at DESC').all(req.params.id)));
app.get('/api/notes/:id', (req, res) => {
  const note = db.prepare('SELECT * FROM notes WHERE id=?').get(req.params.id);
  if (!note) return res.status(404).json({ error: 'Note not found.' });
  res.json(note);
});
app.post('/api/notes', (req, res) => {
  const { id, notebook_id, title = 'Untitled note', content = '', strokes = [] } = req.body || {};
  if (!notebook_id || !db.prepare('SELECT id FROM notebooks WHERE id=?').get(notebook_id)) return res.status(400).json({ error: 'Choose a valid notebook.' });
  const key = id || cryptoId(); const stamp = now();
  db.prepare('INSERT INTO notes (id,notebook_id,title,content,strokes,updated_at) VALUES (?,?,?,?,?,?)').run(key, notebook_id, title, content, JSON.stringify(strokes), stamp);
  db.prepare('UPDATE notebooks SET updated_at=? WHERE id=?').run(stamp, notebook_id);
  res.status(201).json(db.prepare('SELECT * FROM notes WHERE id=?').get(key));
});
app.put('/api/notes/:id', (req, res) => {
  const old = db.prepare('SELECT * FROM notes WHERE id=?').get(req.params.id);
  if (!old) return res.status(404).json({ error: 'Note not found.' });
  const title = req.body.title ?? old.title; const content = req.body.content ?? old.content;
  const strokes = req.body.strokes === undefined ? old.strokes : JSON.stringify(req.body.strokes);
  const stamp = now();
  db.prepare('UPDATE notes SET title=?,content=?,strokes=?,updated_at=? WHERE id=?').run(title, content, strokes, stamp, old.id);
  db.prepare('UPDATE notebooks SET updated_at=? WHERE id=?').run(stamp, old.notebook_id);
  res.json(db.prepare('SELECT * FROM notes WHERE id=?').get(old.id));
});
app.delete('/api/notes/:id', (req, res) => res.json({ deleted: db.prepare('DELETE FROM notes WHERE id=?').run(req.params.id).changes > 0 }));
function cryptoId() { return require('crypto').randomUUID(); }
app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
module.exports = app;

if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NoteFlow running on http://localhost:${PORT}`);
  });
}
