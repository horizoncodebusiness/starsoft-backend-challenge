import { sleep } from './sleep';

describe('sleep', () => {
  it('deve aguardar o tempo especificado', async () => {
    const start = Date.now();
    await sleep(50);
    const elapsed = Date.now() - start;
    expect(elapsed).toBeGreaterThanOrEqual(45);
  });

  it('deve resolver sem valor', async () => {
    const result = await sleep(0);
    expect(result).toBeUndefined();
  });
});
