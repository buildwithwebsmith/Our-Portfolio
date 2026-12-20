import assert from 'node:assert/strict';
import test from 'node:test';
import nodemailer from 'nodemailer';
import contact from '../api/contact.js';

const inbox = 'buildwithwebsmith@gmail.com';
const lead = {
  name: 'Test Visitor', email: 'visitor@example.com', phone: '0000000000',
  businessName: 'Example & Co', city: 'Mumbai', serviceType: 'Not sure yet',
  message: 'First line\n<second line>',
};

async function submit(body, method = 'POST') {
  const res = {
    setHeader() {},
    status(code) { this.code = code; return this; },
    json(payload) { return { status: this.code, ...payload }; },
  };
  return contact({ method, headers: { 'content-type': 'application/json' }, body }, res);
}

test('rejects invalid submissions before starting mail delivery', async (t) => {
  const create = t.mock.method(nodemailer, 'createTransport', () => assert.fail());
  assert.equal((await submit(lead, 'PUT')).status, 405);
  for (const body of [{}, { ...lead, city: ' ' }, { ...lead, email: 'bad' },
    { ...lead, email: 'a@example.com,b@example.com' }, { ...lead, name: 'a\nb' },
    { ...lead, message: { path: 'file' } }]) {
    assert.equal((await submit(body)).status, 400);
  }
  assert.equal(create.mock.callCount(), 0);
});

test('production never reports success without mail credentials', async (t) => {
  process.env.VERCEL = '1';
  process.env.CONTACT_FALLBACK_MODE = 'ethereal';
  process.env.GMAIL_APP_PASSWORD = '';
  process.env.SMTP_PASS = '';
  const preview = t.mock.method(nodemailer, 'createTestAccount', () => assert.fail());
  assert.deepEqual(await submit(null, 'GET'), { status: 200, configured: false });
  const result = await submit(lead);
  assert.equal(result.status, 503);
  assert.equal(result.ok, false);
  assert.equal(preview.mock.callCount(), 0);
});

test('only confirms accepted mail and sends all fields to the fixed inbox', async (t) => {
  process.env.GMAIL_APP_PASSWORD = 'fake test only';
  process.env.SMTP_HOST = 'other.example.com';
  process.env.SMTP_USER = 'other@example.com';
  process.env.LEAD_TO_EMAIL = 'wrong@example.com';
  const sendMail = t.mock.fn(async () => ({ accepted: [inbox] }));
  const transport = t.mock.method(nodemailer, 'createTransport', () => ({ sendMail }));
  assert.deepEqual(await submit(null, 'GET'), { status: 200, configured: true });
  sendMail.mock.mockImplementationOnce(async () => { throw new Error('private SMTP details'); });
  sendMail.mock.mockImplementationOnce(async () => ({ accepted: [] }), 1);
  for (let i = 0; i < 2; i++) {
    const failed = await submit(lead);
    assert.equal(failed.status, 502);
    assert.equal(failed.ok, false);
    assert.doesNotMatch(failed.error, /private SMTP details/);
  }
  const result = await submit({ ...lead, to: 'wrong@example.com', bcc: 'wrong@example.com' });
  assert.equal(result.status, 200);
  assert.equal(result.ok, true);
  const [settings] = transport.mock.calls[2].arguments;
  assert.equal(settings.host, 'smtp.gmail.com');
  assert.equal(settings.port, 465);
  assert.equal(settings.secure, true);
  assert.deepEqual(settings.auth, { user: inbox, pass: 'faketestonly' });
  const [email] = sendMail.mock.calls[2].arguments;
  assert.equal(email.from, `Websmith Leads <${inbox}>`);
  assert.equal(email.to, inbox);
  assert.equal(email.bcc, undefined);
  assert.equal(email.replyTo.address, lead.email);
  for (const value of Object.values(lead)) assert.ok(email.text.includes(value));
  assert.match(email.html, /&lt;second line&gt;/);
});
