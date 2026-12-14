require('dotenv').config();
const express = require('express');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const cookieParser = require('cookie-parser');
const db = require('./db');
const { sendSantaMail, hasSmtp } = require('./mailer');

const app = express();
const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(cookieParser());

const token = () => crypto.randomBytes(16).toString('hex');

function getAdminGame(req) {
  const id = req.cookies.admin_game;
  if (!id) return null;
  return db.prepare('SELECT * FROM games WHERE id = ?').get(id);
}

function requireAdmin(req, res, next) {
  const g = getAdminGame(req);
  if (!g) return res.redirect('/admin/login');
  req.game = g;
  next();
}

// случайный свободный номер в рамках игры (без верхнего лимита)
function assignNumber(gameId) {
  const used = new Set(
    db.prepare('SELECT number FROM participants WHERE game_id = ?').all(gameId).map(r => r.number)
  );
  // берём случайный из свободных в разумном диапазоне
  let n;
  do {
    n = 1 + Math.floor(Math.random() * 9999);
  } while (used.has(n));
  return n;
}

app.get('/', (req, res) => res.render('index', { hasSmtp }));

app.post('/create', (req, res) => {
  const title = (req.body.title || '').trim();
  const password = (req.body.password || '').trim();
  if (!title || !password) return res.status(400).render('error', { message: 'Заполни название и пароль.' });
  const hash = bcrypt.hashSync(password, 10);
  const jt = token();
  const info = db.prepare('INSERT INTO games (title, admin_password_hash, join_token) VALUES (?, ?, ?)')
    .run(title, hash, jt);
  res.render('created', {
    gameId: info.lastInsertRowid,
    joinToken: jt,
    baseUrl: process.env.BASE_URL || `http://localhost:${PORT}`
  });
});

app.get('/join/:jt', (req, res) => {
  const game = db.prepare('SELECT * FROM games WHERE join_token = ?').get(req.params.jt);
  if (!game) return res.status(404).render('error', { message: 'Игра не найдена.' });
  if (game.status === 'drawn') {
    return res.status(400).render('error', { message: 'Жеребьёвка уже проведена, регистрация закрыта.' });
  }
  res.render('join', { game, error: null });
});

app.post('/join/:jt', (req, res) => {
  const game = db.prepare('SELECT * FROM games WHERE join_token = ?').get(req.params.jt);
  if (!game) return res.status(404).render('error', { message: 'Игра не найдена.' });
  if (game.status === 'drawn') {
    return res.status(400).render('error', { message: 'Жеребьёвка уже проведена, регистрация закрыта.' });
  }
  const name = (req.body.name || '').trim();
  const email = (req.body.email || '').trim();
  const wish = (req.body.wish || '').trim();
  if (!name || !email || !wish) {
    return res.status(400).render('join', { game, error: 'Заполни все поля.' });
  }
  const num = assignNumber(game.id);
  const pt = token();
  db.prepare('INSERT INTO participants (game_id, number, name, email, wish, personal_token) VALUES (?, ?, ?, ?, ?, ?)')
    .run(game.id, num, name, email, wish, pt);

  // страница «спасибо» без личного кабинета
  res.render('thanks', { name, number: num, game });
});

app.get('/admin/login', (req, res) => res.render('admin-login', { error: null }));

app.post('/admin/login', (req, res) => {
  const id = (req.body.gameId || '').trim();
  const password = (req.body.password || '').trim();
  const game = db.prepare('SELECT * FROM games WHERE id = ?').get(id);
  if (!game || !bcrypt.compareSync(password, game.admin_password_hash)) {
    return res.status(401).render('admin-login', { error: 'Неверный ID игры или пароль.' });
  }
  res.cookie('admin_game', String(game.id), { httpOnly: true, sameSite: 'lax' });
  res.redirect('/admin');
});

app.post('/admin/logout', (req, res) => {
  res.clearCookie('admin_game');
  res.redirect('/');
});

app.get('/admin', requireAdmin, (req, res) => {
  const game = req.game;
  const participants = db.prepare('SELECT * FROM participants WHERE game_id = ? ORDER BY number').all(game.id);
  const pairs = db.prepare(`
    SELECT p.number AS giverNum, r.number AS receiverNum, r.wish AS wish, r.name AS receiverName
    FROM participants p
    JOIN participants r ON r.id = p.giver_id
    WHERE p.game_id = ? AND p.giver_id IS NOT NULL
    ORDER BY p.number
  `).all(game.id);
  res.render('admin', {
    game, participants, pairs,
    baseUrl: process.env.BASE_URL || `http://localhost:${PORT}`,
    message: req.query.msg || null,
    hasSmtp
  });
});

function draw(gameId) {
  const list = db.prepare('SELECT id FROM participants WHERE game_id = ?').all(gameId).map(r => r.id);
  if (list.length < 2) throw new Error('Нужно минимум 2 участника.');
  for (let attempt = 0; attempt < 1000; attempt++) {
    const targets = [...list];
    for (let i = targets.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [targets[i], targets[j]] = [targets[j], targets[i]];
    }
    if (targets.every((t, i) => t !== list[i])) {
      const update = db.prepare('UPDATE participants SET giver_id = ? WHERE id = ?');
      const tx = db.transaction(() => {
        for (let i = 0; i < list.length; i++) update.run(targets[i], list[i]);
        db.prepare("UPDATE games SET status = 'drawn' WHERE id = ?").run(gameId);
      });
      tx();
      return;
    }
  }
  throw new Error('Не удалось распределить, попробуй ещё раз.');
}

app.post('/admin/draw', requireAdmin, (req, res) => {
  try {
    draw(req.game.id);
    res.redirect('/admin?msg=' + encodeURIComponent('Жеребьёвка проведена!'));
  } catch (e) {
    res.redirect('/admin?msg=' + encodeURIComponent('Ошибка: ' + e.message));
  }
});

app.post('/admin/reset', requireAdmin, (req, res) => {
  db.prepare('UPDATE participants SET giver_id = NULL WHERE game_id = ?').run(req.game.id);
  db.prepare("UPDATE games SET status = 'open' WHERE id = ?").run(req.game.id);
  res.redirect('/admin?msg=' + encodeURIComponent('Жеребьёвка сброшена.'));
});

app.post('/admin/send', requireAdmin, (req, res) => {
  const game = req.game;
  const rows = db.prepare(`
    SELECT p.email AS giverEmail, p.number AS number,
           r.number AS recipientNumber, r.wish AS wish
    FROM participants p
    JOIN participants r ON r.id = p.giver_id
    WHERE p.game_id = ? AND p.giver_id IS NOT NULL
  `).all(game.id);
  if (!rows.length) {
    return res.redirect('/admin?msg=' + encodeURIComponent('Сначала проведи жеребьёвку.'));
  }
  (async () => {
    let ok = 0, fail = 0;
    for (const r of rows) {
      const r2 = await sendSantaMail({
        to: r.giverEmail,
        wish: r.wish,
        gameTitle: game.title,
        number: r.number,
        recipientNumber: r.recipientNumber
      });
      r2.ok ? ok++ : fail++;
    }
    const msg = hasSmtp
      ? `Письма: отправлено ${ok}, ошибок ${fail}.`
      : `SMTP не настроен — письма (${ok}) выведены в консоль сервера.`;
    res.redirect('/admin?msg=' + encodeURIComponent(msg));
  })();
});

app.use((req, res) => res.status(404).render('error', { message: 'Страница не найдена.' }));

app.listen(PORT, () => {
  console.log(`🎅 Secret Santa: http://localhost:${PORT}`);
  console.log(hasSmtp ? 'SMTP настроен.' : 'SMTP не настроен — письма в консоль.');
});