import { Injectable, Logger } from '@nestjs/common';
import * as net from 'node:net';
import { getEnv } from '../common/env.schema';

export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
}

function sanitizeHeader(value: string): string {
  return value.replace(/[\r\n\0]/g, ' ').trim();
}

function extractAddress(raw: string): string {
  const cleaned = sanitizeHeader(raw);
  const match = cleaned.match(/<([^<>]+)>/);
  const addr = (match ? match[1] ?? cleaned : cleaned).replace(/[<>]/g, '').trim();
  if (!addr || /\s/.test(addr) || !addr.includes('@')) {
    throw new Error('Invalid SMTP email address.');
  }
  return addr;
}

/**
 * Minimal unauthenticated SMTP sender for local Mailpit / private relay without extra dependencies.
 * Production TLS/AUTH delivery should use EMAIL_DRIVER=resend (HTTPS API).
 */
export async function sendPlainSmtp(opts: {
  host: string;
  port: number;
  from: string;
  mail: OutgoingEmail;
}): Promise<void> {
  const fromAddr = extractAddress(opts.from);
  const toAddr = extractAddress(opts.mail.to);
  const subject = sanitizeHeader(opts.mail.subject);
  const safeBody = opts.mail.text.replace(/\r\n|\r|\n/g, '\r\n').replace(/^\./gm, '..');

  const steps: Array<{ cmd: string; expectPrefix: '2' | '354' | '220' | '221' }> = [
    { cmd: 'EHLO localhost', expectPrefix: '2' },
    { cmd: `MAIL FROM:<${fromAddr}>`, expectPrefix: '2' },
    { cmd: `RCPT TO:<${toAddr}>`, expectPrefix: '2' },
    { cmd: 'DATA', expectPrefix: '354' },
    {
      cmd: `From: ${sanitizeHeader(opts.from)}\r\nTo: ${toAddr}\r\nSubject: ${subject}\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${safeBody}\r\n.`,
      expectPrefix: '2',
    },
    { cmd: 'QUIT', expectPrefix: '221' },
  ];

  await new Promise<void>((resolve, reject) => {
    const socket = net.createConnection({ host: opts.host, port: opts.port });
    let stepIdx = -1; // -1 awaits initial 220 server greeting
    let buffer = '';
    let settled = false;

    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.removeAllListeners();
      socket.destroy();
      if (err) reject(err);
      else resolve();
    };

    const timer = setTimeout(() => finish(new Error('SMTP connection timed out.')), 5000);
    socket.on('error', (err) => finish(err));
    socket.on('close', () => {
      if (!settled) finish(new Error('SMTP connection closed prematurely.'));
    });

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (/^\d{3}-/.test(line)) continue; // Wait for final line of multi-line reply
        if (!/^\d{3}(?: |$)/.test(line)) {
          finish(new Error('Malformed SMTP reply.'));
          return;
        }
        const codeStr = line.slice(0, 3);
        const expected = stepIdx === -1 ? '220' : steps[stepIdx]!.expectPrefix;
        if (expected === '2' ? !codeStr.startsWith('2') : codeStr !== expected) {
          finish(new Error(`SMTP unexpected reply ${codeStr} (expected ${expected}).`));
          return;
        }
        stepIdx++;
        if (stepIdx >= steps.length) {
          finish();
          return;
        }
        socket.write(`${steps[stepIdx]!.cmd}\r\n`);
      }
    });
  });
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  async send(mail: OutgoingEmail): Promise<void> {
    const env = getEnv();
    if (env.EMAIL_DRIVER === 'console') {
      if (env.NODE_ENV !== 'production') {
        this.logger.debug(`Email queued via console adapter: subject="${sanitizeHeader(mail.subject)}"`);
      }
      return;
    }

    if (env.EMAIL_DRIVER === 'resend') {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: env.EMAIL_FROM,
          to: [mail.to],
          subject: mail.subject,
          text: mail.text,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        throw new Error(`Resend API error (${res.status}).`);
      }
      return;
    }

    await sendPlainSmtp({
      host: env.SMTP_HOST ?? 'localhost',
      port: env.SMTP_PORT,
      from: env.EMAIL_FROM,
      mail,
    });
  }
}
