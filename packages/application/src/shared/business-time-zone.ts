// Fuso do negócio — a base de todo recorte por dia/semana/mês (painel, metas,
// ranking, comissões, Pós-venda, pushes). Fonte única: não espalhar o nome do
// fuso nem o deslocamento pelo código.
//
// America/Recife: UTC-3 fixo, sem horário de verão. Mesmo horário que
// America/Sao_Paulo hoje (São Paulo não tem horário de verão desde 2019), mas
// não muda se o horário de verão voltar em São Paulo — e é o que permite usar
// o deslocamento fixo abaixo sem consultar a base de fusos.

export const BUSINESS_TIME_ZONE = 'America/Recife'

/** Horas a somar ao horário local pra chegar em UTC (local 00:00 = 03:00 UTC). */
export const BUSINESS_UTC_OFFSET_HOURS = 3
