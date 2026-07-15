import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ConfigService } from '@nestjs/config';

import { LocalEmailProvider } from './local-email.provider';

describe('LocalEmailProvider', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'salary-email-preview-'));
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('writes one private idempotent preview and keeps PII out of logs', async () => {
    const logger = { log: jest.fn() };
    const provider = new LocalEmailProvider(
      logger as never,
      new ConfigService({ LOCAL_EMAIL_PREVIEW_PATH: directory }),
    );
    const message = {
      to: 'private@example.test',
      subject: 'Private reset subject',
      text: 'private reset body',
      html: '<p>private reset body</p>',
      idempotencyKey: 'a'.repeat(64),
    };

    await provider.send(message);
    await provider.send(message);

    const files = await readdir(directory);
    expect(files).toEqual([`${message.idempotencyKey}.json`]);
    await expect(readFile(join(directory, files[0] ?? ''), 'utf8')).resolves.toContain(
      message.text,
    );
    expect(logger.log).toHaveBeenLastCalledWith(
      { idempotencyKey: message.idempotencyKey },
      'local_email_preview_idempotent_skip',
    );
    const logs = JSON.stringify(logger.log.mock.calls);
    expect(logs).not.toContain(message.to);
    expect(logs).not.toContain(message.subject);
    expect(logs).not.toContain(message.text);
  });
});
