const nodemailer = require('nodemailer');

const hasSmtp = !!(process.env.SMTP_HOST && process.env.SMTP_USER);

let transporter = null;
if (hasSmtp) {
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
  });
}

async function sendSantaMail({ to, wish, gameTitle, number, recipientNumber }) {
  const subject = `🎅 Твой номер ${number} — Тайный Бодхи-Санта`;

  const text =
`Приветствую тебя, Тайный Бодхи-Санта!

Настало время чудес, когда привычная суета отступает, а сердце открывается для бескорыстного служения. Вселенная (и организаторы игры) выбрали именно тебя, чтобы ты примерил мантию Тайного Бодхи-Санты.

В этом круге Сансары мы встретились, чтобы подарить друг другу не просто подарки, а капли радости, которые способны согреть мир. Помни: истинное даяние — это не просто передача вещи, это передача света.

Твой номер в игре: ${number}

Твое сакральное задание:

Ты даришь участнику №${recipientNumber}.

Вот желание, которое было загадано в тишине медитации и доверено твоему попечению:

«${wish}»

Как действовать?

Здесь нет строгих правил, есть лишь простор для творчества. Тебе нужно исполнить это желание так, как подсказывает твое сердце. Прислушайся к внутреннему голосу — он не ошибается.
Пусть твой ум будет ясным, а намерение — чистым. Сегодня ты — рука помощи и источник улыбки для своего подопечного.

Помни о Пути:

• Не привязывайся к результату: сделай подарок и отпусти его, как птицу в небо. Радость дарящего — уже награда.
• Действуй с любовью: пусть каждое твое действие будет пропитано добротой и заботой.
• Сохраняй тайну: пусть интрига станет частью волшебства.

📍 Подарки вручаем 31 декабря в Тай Бэе, на общей встрече.

Пусть твоя практика дарения принесет тебе столько же счастья, сколько ты подаришь другому. Пусть эта игра станет еще одной ступенью к твоему собственному пробуждению и радости!
`;

  const html = `
  <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:28px;background:#fdf7f2;border-radius:16px;color:#2b1d1d;line-height:1.55">
    <h2 style="color:#b91c1c;margin-top:0;font-size:22px">Приветствую тебя, Тайный Бодхи-Санта!</h2>
    <p>Настало время чудес, когда привычная суета отступает, а сердце открывается для бескорыстного служения. Вселенная (и организаторы игры) выбрали именно тебя, чтобы ты примерил мантию Тайного Бодхи-Санты.</p>
    <p>В этом круге Сансары мы встретились, чтобы подарить друг другу не просто подарки, а капли радости, которые способны согреть мир. Помни: истинное даяние — это не просто передача вещи, это передача света.</p>

    <div style="background:#fff;border-radius:12px;padding:16px;margin:18px 0;border:1px solid #f0e0da">
      <div style="font-size:14px;color:#7a6a6a">Твой номер в игре</div>
      <div style="font-size:28px;font-weight:700;color:#b91c1c">${number}</div>
    </div>

    <h3 style="color:#991b1b;margin-bottom:6px">Твое сакральное задание</h3>
    <p>Ты даришь участнику <b>№${recipientNumber}</b>.</p>
    <p>Вот желание, которое было загадано в тишине медитации и доверено твоему попечению:</p>

    <div style="background:#fff;border:2px dashed #b91c1c;border-radius:14px;padding:18px;margin:16px 0">
      <div style="font-size:13px;color:#7a6a6a;margin-bottom:8px;text-transform:uppercase;letter-spacing:.04em">Пожелание</div>
      <div style="font-size:17px;white-space:pre-wrap">${escapeHtml(wish)}</div>
    </div>

    <h3 style="color:#991b1b;margin-bottom:6px">Как действовать?</h3>
    <p>Здесь нет строгих правил, есть лишь простор для творчества. Тебе нужно исполнить это желание так, как подсказывает твое сердце. Прислушайся к внутреннему голосу — он не ошибается.<br>
    Пусть твой ум будет ясным, а намерение — чистым. Сегодня ты — рука помощи и источник улыбки для своего подопечного.</p>

    <h3 style="color:#991b1b;margin-bottom:6px">Помни о Пути</h3>
    <ul style="padding-left:20px">
      <li><b>Не привязывайся к результату:</b> сделай подарок и отпусти его, как птицу в небо. Радость дарящего — уже награда.</li>
      <li><b>Действуй с любовью:</b> пусть каждое твое действие будет пропитано добротой и заботой.</li>
      <li><b>Сохраняй тайну:</b> пусть интрига станет частью волшебства.</li>
    </ul>

    <div style="background:#fff7f4;border-radius:12px;padding:14px;margin:16px 0">
      📍 Подарки вручаем <b>31 декабря в Тай Бэе</b>, на общей встрече.
    </div>

    <p style="margin-top:22px">Пусть твоя практика дарения принесет тебе столько же счастья, сколько ты подаришь другому. Пусть эта игра станет еще одной ступенью к твоему собственному пробуждению и радости!</p>
  </div>`;

  if (!transporter) {
    console.log('\n=== [MAIL — SMTP не настроен, письмо в консоль] ===');
    console.log('To:', to);
    console.log('Subject:', subject);
    console.log(text);
    console.log('=== [END MAIL] ===\n');
    return { ok: true, logged: true };
  }

  try {
    await transporter.sendMail({
      from: process.env.MAIL_FROM || process.env.SMTP_USER,
      to, subject, text, html
    });
    return { ok: true };
  } catch (e) {
    console.error('Mail error for', to, e.message);
    return { ok: false, error: e.message };
  }
}

function escapeHtml(s = '') {
  return String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

module.exports = { sendSantaMail, hasSmtp };