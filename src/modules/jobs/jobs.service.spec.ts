import { JobsService } from './jobs.service';

describe('JobsService', () => {
  const previous = process.env.OPENAPI_GENERATION;

  afterEach(() => {
    if (previous === undefined) delete process.env.OPENAPI_GENERATION;
    else process.env.OPENAPI_GENERATION = previous;
  });

  it('registers every recurring job with bounded exponential retry and retained failures', async () => {
    delete process.env.OPENAPI_GENERATION;
    const queue = { upsertJobScheduler: jest.fn().mockResolvedValue({}) };
    const service = new JobsService(queue as never);

    await service.onModuleInit();

    expect(queue.upsertJobScheduler).toHaveBeenCalledTimes(4);
    for (const call of queue.upsertJobScheduler.mock.calls) {
      expect(call[2]).toEqual(
        expect.objectContaining({
          opts: {
            attempts: 4,
            backoff: { type: 'exponential', delay: 5_000 },
            removeOnComplete: 1_000,
            removeOnFail: false,
          },
        }),
      );
    }
  });

  it('does not connect to queues during offline OpenAPI generation', async () => {
    process.env.OPENAPI_GENERATION = 'true';
    const queue = { upsertJobScheduler: jest.fn() };

    await new JobsService(queue as never).onModuleInit();

    expect(queue.upsertJobScheduler).not.toHaveBeenCalled();
  });
});
