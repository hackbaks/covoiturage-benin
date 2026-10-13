import { TripArchiveJob } from './trip-archive.job';

const job = (enabled: boolean, autoArchive: jest.Mock) =>
  new TripArchiveJob({ autoArchive } as never, { get: () => enabled } as never);

describe("tâche d'archivage automatique", () => {
  it('ne fait rien quand les tâches de fond sont désactivées', async () => {
    const autoArchive = jest.fn();
    await job(false, autoArchive).tick();
    expect(autoArchive).not.toHaveBeenCalled();
  });

  it('archive quand les tâches sont actives', async () => {
    const autoArchive = jest.fn().mockResolvedValue(3);
    await job(true, autoArchive).tick();
    expect(autoArchive).toHaveBeenCalledTimes(1);
  });

  it("n'interrompt pas le planificateur si l'archivage échoue", async () => {
    const autoArchive = jest.fn().mockRejectedValue(new Error('base occupée'));
    await expect(job(true, autoArchive).tick()).resolves.toBeUndefined();
  });
});
