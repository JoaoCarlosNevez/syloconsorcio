// Frase do push de cada notificação — a mesma do sininho (lib/notification-
// format.ts no front), montada aqui porque o push sai do servidor. O toque
// abre o app do celular (/m) na tela certa, já na organização da notificação.

import { MEMBER_SECTOR_LABELS, isMemberSector } from '@sylocrm/domain'
import type { NotificationMetadata } from '../ports/notification.repository'
import type { PendingPush, PushMessage } from '../ports/push.ports'
import { BUSINESS_TIME_ZONE } from '../shared/business-time-zone'

const TIME_ZONE = BUSINESS_TIME_ZONE

function dayKey(date: Date): string {
  return date.toLocaleDateString('pt-BR', { timeZone: TIME_ZONE })
}

/** "hoje às 14:30", "amanhã às 09:00" ou "05/11 às 10:00" — no fuso de Brasília. */
export function formatPushDate(iso: string, now: Date): string {
  const date = new Date(iso)
  const time = date.toLocaleTimeString('pt-BR', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
  })
  if (dayKey(date) === dayKey(now)) return `hoje às ${time}`
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000)
  if (dayKey(date) === dayKey(tomorrow)) return `amanhã às ${time}`
  const day = date.toLocaleDateString('pt-BR', {
    timeZone: TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
  })
  return `${day} às ${time}`
}

function text(metadata: NotificationMetadata, key: string): string | null {
  const value = metadata[key]
  return typeof value === 'string' ? value : null
}

function sectorName(value: string | number | boolean | null): string {
  return typeof value === 'string' && isMemberSector(value) ? MEMBER_SECTOR_LABELS[value] : 'certo'
}

function headline(push: PendingPush): string {
  const actor = push.actorName ?? 'Alguém'
  switch (push.type) {
    case 'task.assigned':
      return push.metadata.sector
        ? `${actor} mandou uma tarefa pro setor ${sectorName(push.metadata.sector)}`
        : `${actor} atribuiu uma tarefa a você`
    case 'task.due_soon':
      return 'Tarefa vence em breve'
    case 'task.overdue':
      return 'Tarefa atrasada'
    case 'task.completed':
      return `${actor} concluiu uma tarefa que você criou`
    case 'lead.received':
      if (push.metadata.queueExhausted === true) return 'Ninguém da fila aceitou o lead'
      return push.metadata.assignedToYou === true
        ? 'Novo lead atribuído a você'
        : 'Novo lead recebido, sem responsável'
    case 'lead.offered':
      return 'Novo lead pra você na fila'
    case 'lead.backoffice_arrived':
      return 'Novo card no ADM'
    case 'proposal.viewed':
      return 'Cliente abriu a proposta'
    case 'chat.message': {
      const client = text(push.metadata, 'clientName')
      return client ? `${actor} · ${client}` : actor
    }
    case 'commission.due':
      return push.metadata.audience === 'team' ? 'Comissões de hoje' : 'Sua comissão de hoje'
  }
}

function detail(push: PendingPush, now: Date): string | null {
  const dueAt = text(push.metadata, 'dueAt')
  switch (push.type) {
    case 'task.assigned':
      if (dueAt) return `Prazo: ${formatPushDate(dueAt, now)}`
      return push.metadata.sector ? 'Quem pegar primeiro fica com ela' : null
    case 'task.due_soon':
      return dueAt ? `Vence ${formatPushDate(dueAt, now)}` : null
    case 'task.overdue':
      return dueAt ? `Venceu ${formatPushDate(dueAt, now)}` : null
    case 'task.completed':
      return null
    case 'lead.received': {
      const source = text(push.metadata, 'source')
      return source ? `Origem: ${source}` : null
    }
    case 'lead.offered': {
      const expiresAt = text(push.metadata, 'expiresAt')
      return expiresAt ? `Aceite até ${formatPushDate(expiresAt, now)}` : null
    }
    case 'proposal.viewed':
      return 'É a melhor hora pra ligar'
    case 'lead.backoffice_arrived':
      return text(push.metadata, 'representationName')
    case 'chat.message':
      return null
    case 'commission.due':
      return 'Valor estimado, sujeito à confirmação'
  }
}

function target(push: PendingPush): string {
  const org = `?org=${encodeURIComponent(push.organizationId)}`
  const leadId = text(push.metadata, 'leadId')
  if (push.type === 'lead.offered') {
    const offerId = text(push.metadata, 'offerId')
    return offerId ? `/m/oferta/${encodeURIComponent(offerId)}${org}` : `/m${org}`
  }
  if ((push.type === 'lead.received' || push.type === 'proposal.viewed') && leadId) {
    return `/m/leads/${encodeURIComponent(leadId)}${org}`
  }
  if (push.type === 'lead.backoffice_arrived') {
    // Kanban ADM da rede (web), já abrindo o card na Representação dele.
    const representationId = text(push.metadata, 'representationId')
    return leadId && representationId
      ? `/app/adm-rede${org}&rep=${encodeURIComponent(representationId)}&lead=${encodeURIComponent(leadId)}`
      : `/app/adm-rede${org}`
  }
  if (push.type === 'chat.message') {
    const conversationId = text(push.metadata, 'conversationId')
    return conversationId ? `/m/chat/${encodeURIComponent(conversationId)}${org}` : `/m/chat${org}`
  }
  if (push.type.startsWith('task.')) return `/m/tarefas${org}`
  if (push.type === 'commission.due') {
    // Dono/Supervisor abrem direto na visão da equipe.
    return push.metadata.audience === 'team'
      ? `/m/comissoes${org}&visao=equipe`
      : `/m/comissoes${org}`
  }
  return `/m/avisos${org}`
}

/** A oferta mais curta que ainda vale mandar (segundos). */
const MIN_OFFER_TTL_SECONDS = 30

function minutesLeft(iso: string, now: Date): number {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - now.getTime()) / 60_000))
}

export function buildPushMessage(push: PendingPush, now: Date = new Date()): PushMessage {
  if (push.type === 'chat.message') {
    // Uma notificação por conversa: a mensagem nova substitui a anterior.
    const conversationId = text(push.metadata, 'conversationId')
    return {
      title: headline(push),
      body: text(push.metadata, 'preview') ?? push.title,
      url: target(push),
      tag: conversationId ? `chat:${conversationId}` : push.id,
    }
  }
  const extra = detail(push, now)
  const message: PushMessage = {
    title: headline(push),
    body: extra ? `${push.title} · ${extra}` : push.title,
    url: target(push),
    tag: push.id,
  }
  const expiresAt = text(push.metadata, 'expiresAt')
  if (push.type === 'lead.offered' && expiresAt) {
    const seconds = Math.floor((new Date(expiresAt).getTime() - now.getTime()) / 1000)
    message.body = `${message.body} (${minutesLeft(expiresAt, now)} min)`
    message.requireInteraction = true
    message.ttlSeconds = Math.max(MIN_OFFER_TTL_SECONDS, seconds)
  }
  return message
}
