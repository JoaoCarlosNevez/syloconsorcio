// Níveis de rede — organizações que acompanham Representações abaixo delas:
// o Master (as Representações dele) e a Diretoria (INCORPORADORA no banco:
// os Masters dela e as Representações desses Masters).

export type NetworkLevel = 'MASTER' | 'INCORPORADORA'

/** A organização é um nível de rede (Master ou Diretoria)? */
export function isNetworkOrganization(type: string | null | undefined): type is NetworkLevel {
  return type === 'MASTER' || type === 'INCORPORADORA'
}

/** Nome do nível na tela: "Master" ou "Diretoria". */
export function networkLevelName(type: string | null | undefined): string {
  return type === 'INCORPORADORA' ? 'Diretoria' : 'Master'
}

/** "do Master" / "da Diretoria". */
export function ofNetworkLevel(type: string | null | undefined): string {
  return type === 'INCORPORADORA' ? 'da Diretoria' : 'do Master'
}
