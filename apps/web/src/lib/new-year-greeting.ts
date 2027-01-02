// Mensagem de Ano Novo: aparece uma vez por pessoa, nos primeiros dias de
// janeiro, no computador e no app do celular. Cada aparelho lembra sozinho
// (localStorage) que a pessoa já viu.

/** Até que dia de janeiro a mensagem ainda aparece. */
export const NEW_YEAR_GREETING_LAST_DAY = 10

export function newYearGreetingYear(now: Date): number | null {
  if (now.getMonth() !== 0 || now.getDate() > NEW_YEAR_GREETING_LAST_DAY) return null
  return now.getFullYear()
}

export function newYearGreetingKey(year: number, userId: string): string {
  return `sylo:new-year-greeting:${year}:${userId}`
}

export function firstName(name: string | null): string | null {
  const first = name?.trim().split(/\s+/)[0]
  return first ? first : null
}

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem'>

export function hasSeenGreeting(storage: KeyValueStorage, key: string): boolean {
  try {
    return storage.getItem(key) !== null
  } catch (error) {
    // Navegador sem storage (aba anônima restrita): melhor não mostrar a
    // mensagem a cada tela do que travar.
    console.warn('[new-year-greeting] storage indisponível', error)
    return true
  }
}

export function markGreetingSeen(storage: KeyValueStorage, key: string): void {
  try {
    storage.setItem(key, new Date().toISOString())
  } catch (error) {
    console.warn('[new-year-greeting] não deu pra lembrar que a mensagem foi vista', error)
  }
}
