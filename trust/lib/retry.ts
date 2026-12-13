export async function retry(
  work: () => Promise<void>,
  wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms)),
) {
  for (let n = 0; ; n++)
    try {
      return await work();
    } catch (e) {
      if (n === 4) throw e;
      await wait(1000 * 2 ** n);
    }
}
