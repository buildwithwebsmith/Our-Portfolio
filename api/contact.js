import nodemailer from 'nodemailer';

const RECIPIENT = 'buildwithwebsmith@gmail.com';
const DELIVERY_ERROR = 'We couldn’t confirm delivery. Please try again.';

export function getMailConfig() {
  // A Gmail app password belongs only to the Websmith Gmail account.
  const appPassword = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, '');
  if (appPassword) {
    return {
      host: 'smtp.gmail.com',
      port: 465,
      user: RECIPIENT,
      pass: appPassword,
      from: `Websmith Leads <${RECIPIENT}>`,
      recipient: RECIPIENT,
    };
  }

  const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
  const pass = process.env.SMTP_PASS?.trim() || '';
  const user = process.env.SMTP_USER?.trim() || RECIPIENT;
  return {
    host,
    port: Number(process.env.SMTP_PORT || 465),
    user,
    pass: host === 'smtp.gmail.com' ? pass.replace(/\s/g, '') : pass,
    from: process.env.LEAD_FROM_EMAIL?.trim() || `Websmith Leads <${user}>`,
    recipient: RECIPIENT,
  };
}

const limits = {
  name: 120, email: 254, phone: 40, businessName: 200,
  city: 120, serviceType: 120, message: 5000,
};

function parseEnquiry(body) {
  const lead = {};
  for (const [field, limit] of Object.entries(limits)) {
    const value = body?.[field] ?? '';
    if (typeof value !== 'string' || value.length > limit) return null;
    if (field !== 'message' && /[\r\n\0]/.test(value)) return null;
    lead[field] = value.trim();
  }
  if (!lead.name || !lead.phone || !lead.city) return null;
  if (!/^[^\s@<>,;:"]+@[^\s@<>,;:"]+\.[^\s@<>,;:"]+$/.test(lead.email)) return null;
  return lead;
}

function escapeHtml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function buildEmail(lead) {
  const rows = [
    ['Submitted at', new Date().toISOString()],
    ['Name', lead.name],
    ['Email', lead.email],
    ['Phone', lead.phone],
    ['Business name', lead.businessName || 'N/A'],
    ['City', lead.city],
    ['Service type', lead.serviceType || 'N/A'],
    ['Message', lead.message || 'N/A'],
  ];
  return {
    to: RECIPIENT,
    replyTo: { address: lead.email },
    subject: `New Websmith lead: ${lead.name} (${lead.serviceType || 'Website enquiry'})`,
    text: rows.map(([key, value]) => key + ': ' + value).join('\n'),
    html: '<h2>New Websmith lead</h2><table cellpadding="8">' + rows.map(([key, value]) =>
      '<tr><th align="left">' + key + '</th><td style="white-space:pre-wrap">' + escapeHtml(value) + '</td></tr>'
    ).join('') + '</table>',
  };
}

// Vercel invokes this function directly. Express uses the same handler locally.
export default async function contact(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const config = getMailConfig();
  const preview = !config.pass && !process.env.VERCEL && process.env.NODE_ENV !== 'production'
    && process.env.CONTACT_FALLBACK_MODE === 'ethereal';
  if (req.method === 'GET') {
    return res.status(200).json({ configured: Boolean(config.pass || preview) });
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ ok: false, error: 'Use POST to submit an enquiry.' });
  }
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    return res.status(415).json({ ok: false, error: 'Expected a JSON enquiry.' });
  }

  const lead = parseEnquiry(req.body);
  if (!lead) {
    return res.status(400).json({ ok: false, error: 'Check your name, email, phone, city and message length.' });
  }

  if (!config.pass && !preview) {
    console.error('Contact delivery requires GMAIL_APP_PASSWORD or SMTP_PASS.');
    return res.status(503).json({ ok: false, error: DELIVERY_ERROR });
  }

  try {
    const account = preview ? await nodemailer.createTestAccount() : config;
    const port = preview ? 587 : config.port;
    const transport = nodemailer.createTransport({
      host: preview ? 'smtp.ethereal.email' : config.host,
      port,
      secure: port === 465,
      requireTLS: true,
      auth: { user: account.user, pass: account.pass },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
    const info = await transport.sendMail({
      from: preview ? account.user : config.from,
      ...buildEmail(lead),
    });
    if (!info.accepted?.includes(RECIPIENT)) {
      throw new Error('Recipient not accepted');
    }

    return res.status(200).json({
      ok: true,
      delivery: preview ? 'ethereal' : 'smtp',
      recipient: RECIPIENT,
      message: preview ? 'Sent to the local test mailbox.' : 'Your enquiry has been sent to ' + RECIPIENT + '.',
      previewUrl: preview ? nodemailer.getTestMessageUrl(info) : null,
      messageId: info.messageId,
    });
  } catch (error) {
    console.error('Contact delivery failed', error.code, error.responseCode);
    return res.status(502).json({ ok: false, error: DELIVERY_ERROR });
  }
}
