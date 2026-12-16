// mapWithConcurrency — como Promise.all(items.map(fn)), mas com no máximo
// `limit` chamadas em andamento ao mesmo tempo. O resultado sai na ordem dos
// itens. Usado onde cada item dispara muitas consultas (ex.: o painel de uma
// Representação faz ~20), pra uma tela não tomar o pool de conexões inteiro.
//
// Se alguma chamada falhar, rejeita com o primeiro erro (como Promise.all);
// as que já estavam em andamento terminam, mas nenhuma nova começa.

export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError(`limit deve ser um inteiro >= 1 (recebido: ${limit})`)
  }
  const results = new Array<R>(items.length)
  let next = 0
  let failed = false

  async function worker(): Promise<void> {
    while (!failed && next < items.length) {
      const index = next++
      try {
        results[index] = await fn(items[index] as T, index)
      } catch (error) {
        failed = true
        throw error
      }
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker())
  await Promise.all(workers)
  return results
}
