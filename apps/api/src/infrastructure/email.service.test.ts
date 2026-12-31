import * as net from 'node:net';
import { describe, expect, it } from 'vitest';
import { sendPlainSmtp } from './email.service';

async function startMockSmtp(handler: (socket: net.Socket, line: string, state: { inData: boolean; cmds: string[] }) => void) {
  const cmds: string[] = [];
  const server = net.createServer((socket) => {
    const state = { inData: false, cmds };
    socket.write('220 mock.local ESMTP ready\r\n');
    let buf = '';
    socket.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      const lines = buf.split('\r\n');
      buf = lines.pop() ?? '';
      for (const line of lines) {
        handler(socket, line, state);
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as net.AddressInfo).port;
  return {
    port,
    cmds,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

describe('sendPlainSmtp state machine', () => {
  it('completes a full SMTP dialogue, strips display name on toAddr, and dot-stuffs lone CR lines', async () => {
    const srv = await startMockSmtp((socket, line, state) => {
      if (state.inData) {
        state.cmds.push(`DATA_LINE:${line}`);
        if (line === '.') {
          state.inData = false;
          socket.write('250 OK queued\r\n');
        }
        return;
      }
      state.cmds.push(line);
      if (line.startsWith('EHLO')) socket.write('250-mock.local\r\n250 OK\r\n');
      else if (line.startsWith('MAIL FROM:')) socket.write('250 OK\r\n');
      else if (line.startsWith('RCPT TO:')) socket.write('250 OK\r\n');
      else if (line === 'DATA') {
        state.inData = true;
        socket.write('354 Start mail input\r\n');
      } else if (line === 'QUIT') socket.write('221 Bye\r\n');
    });
    try {
      await sendPlainSmtp({
        host: '127.0.0.1',
        port: srv.port,
        from: 'DearYear <noreply@example.com>',
        mail: { to: 'Mayur <mayur@example.com>', subject: 'Verify', text: 'line1\r.hidden\nline3' },
      });
      expect(srv.cmds).toContain('RCPT TO:<mayur@example.com>');
      expect(srv.cmds).toContain('DATA_LINE:..hidden');
    } finally {
      await srv.close();
    }
  });

  it('rejects non-354 DATA replies instead of writing message body as SMTP commands', async () => {
    const srv = await startMockSmtp((socket, line, state) => {
      state.cmds.push(line);
      if (line.startsWith('EHLO') || line.startsWith('MAIL') || line.startsWith('RCPT')) socket.write('250 OK\r\n');
      else if (line === 'DATA') socket.write('250 Wrong code\r\n');
    });
    try {
      await expect(
        sendPlainSmtp({
          host: '127.0.0.1',
          port: srv.port,
          from: 'noreply@example.com',
          mail: { to: 'user@example.com', subject: 'Test', text: 'Body' },
        }),
      ).rejects.toThrow(/354/);
    } finally {
      await srv.close();
    }
  });

  it('rejects blank/malformed lines and premature socket close without hanging', async () => {
    const srvBlank = await startMockSmtp((socket, line) => {
      if (line.startsWith('EHLO')) socket.write('   \r\n');
    });
    try {
      await expect(
        sendPlainSmtp({
          host: '127.0.0.1',
          port: srvBlank.port,
          from: 'noreply@example.com',
          mail: { to: 'user@example.com', subject: 'Test', text: 'Body' },
        }),
      ).rejects.toThrow(/Malformed/);
    } finally {
      await srvBlank.close();
    }

    const srvClose = await startMockSmtp((socket, line) => {
      if (line.startsWith('EHLO')) socket.end();
    });
    try {
      await expect(
        sendPlainSmtp({
          host: '127.0.0.1',
          port: srvClose.port,
          from: 'noreply@example.com',
          mail: { to: 'user@example.com', subject: 'Test', text: 'Body' },
        }),
      ).rejects.toThrow(/closed prematurely/);
    } finally {
      await srvClose.close();
    }
  });
});
