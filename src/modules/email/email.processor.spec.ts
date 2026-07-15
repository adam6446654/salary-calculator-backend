import { EmailProcessor } from './email.processor';

const message = {
  to: 'private@example.test',
  subject: 'Verify account',
  text: 'private body',
  html: '<p>private body</p>',
  idempotencyKey: 'safe-idempotency-key',
};

describe('EmailProcessor', () => {
  it('delivers through the provider and logs no recipient or message body', async () => {
    const provider = { send: jest.fn().mockResolvedValue(undefined) };
    const logger = { log: jest.fn(), error: jest.fn() };
    const processor = new EmailProcessor(provider, logger as never);

    await processor.process({ id: 'job-1', name: 'send', data: message } as never);

    expect(provider.send).toHaveBeenCalledWith(message);
    expect(logger.log).toHaveBeenLastCalledWith(
      {
        queue: 'email',
        jobName: 'send',
        jobId: 'job-1',
        idempotencyKey: message.idempotencyKey,
      },
      'background_job_completed',
    );
    expect(JSON.stringify(logger.log.mock.calls)).not.toContain(message.to);
    expect(JSON.stringify(logger.log.mock.calls)).not.toContain(message.text);
  });

  it('logs provider failure and rethrows so BullMQ can retry', async () => {
    const error = new Error('provider unavailable');
    const provider = { send: jest.fn().mockRejectedValue(error) };
    const logger = { log: jest.fn(), error: jest.fn() };
    const processor = new EmailProcessor(provider, logger as never);

    await expect(
      processor.process({ id: 'job-1', name: 'send', data: message } as never),
    ).rejects.toBe(error);
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ err: error, idempotencyKey: message.idempotencyKey }),
      'background_job_failed',
    );
  });
});
