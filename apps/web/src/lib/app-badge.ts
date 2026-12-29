// Selo do ícone do app (a bolinha vermelha na tela inicial do celular).
// Badging API: Android/Chrome e iPhone com o app instalado (iOS 16.4+). Onde
// não existe, não faz nada.

type BadgingNavigator = {
  setAppBadge?: (count?: number) => Promise<void>
  clearAppBadge?: () => Promise<void>
}

export async function syncAppBadge(
  count: number,
  nav: BadgingNavigator = navigator,
): Promise<void> {
  try {
    if (count > 0) await nav.setAppBadge?.(count)
    else await nav.clearAppBadge?.()
  } catch (error) {
    // Sem permissão de notificação o navegador recusa o selo: só não mostra.
    console.warn('[app-badge] não deu pra atualizar o selo do ícone', error)
  }
}
