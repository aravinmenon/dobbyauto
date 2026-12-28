const { liveEmailEnabled } = require('./emailService');

function emailSetupPageHtml() {
  const ready = liveEmailEnabled();
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>TN Ride free email OTP</title>
  <style>
    body { font-family: Arial, sans-serif; background: #fffdf5; color: #111827; margin: 0; padding: 24px; }
    .wrap { max-width: 720px; margin: 0 auto; display: grid; gap: 16px; }
    .card { background: #fff; border-radius: 16px; padding: 20px; box-shadow: 0 8px 24px rgba(0,0,0,.08); display: grid; gap: 10px; }
    h1, h2 { margin: 0; }
    p, li { line-height: 1.5; }
    ol { margin: 0; padding-left: 20px; }
    a.btn { display: inline-block; text-decoration: none; font-weight: 800; padding: 10px 14px; border-radius: 999px; color: #111827; background: linear-gradient(135deg, #facc15, #f59e0b); }
    .ok { color: #166534; font-weight: 700; margin: 0; }
    .wait { color: #92400e; font-weight: 700; margin: 0; }
    pre { background: #111827; color: #f9fafb; padding: 12px; border-radius: 12px; overflow: auto; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <h1>Free email OTP and bills</h1>
      <p class="${ready ? 'ok' : 'wait'}">${ready ? 'SMTP email is ready. Enter your email on login to receive the 4-digit OTP.' : 'SMTP email is not set yet. Gmail App Passwords are free and can send login OTP and invoices.'}</p>
      <p>Enter your email on the TN Ride login screen, then tap Login / Sign in. The OTP goes to that inbox when SMTP is saved.</p>
    </div>

    <div class="card">
      <h2>Create a free Gmail App Password</h2>
      <ol>
        <li>Sign in to the Gmail account that should send TN Ride mail.</li>
        <li>Turn on 2-Step Verification.</li>
        <li>Open App Passwords and create one named TN Ride.</li>
        <li>Copy the 16-character password. Do not use the normal Gmail password.</li>
      </ol>
      <a class="btn" href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer">Open Gmail App Passwords</a>
    </div>

    <div class="card">
      <h2>Save SMTP on Render</h2>
      <p>Add these in Render Environment, then wait for the deploy:</p>
      <pre>SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-gmail@gmail.com
SMTP_PASS=your-16-character-app-password
SMTP_FROM=TN Ride &lt;your-gmail@gmail.com&gt;</pre>
      <a class="btn" href="https://dobbyauto.onrender.com">Back to TN Ride</a>
    </div>
  </div>
</body>
</html>`;
}

module.exports = { emailSetupPageHtml };
