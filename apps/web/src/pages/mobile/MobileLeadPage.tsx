// Ficha do lead no celular: ligar/WhatsApp, etapa do funil, registrar
// ligação e visita, reenviar a proposta, histórico com comentário e
// ganho/perdido, editar os dados do lead (contato, crédito, cotas e ficha de
// qualificação) e criar tarefa. Nos funis ADM e Pós-venda, o checklist (e a
// parcela pagou/não pagou) no lugar de ganho/perdido; pra Dono, Supervisor e
// ADM, a troca de responsável. O checklist de adesão (documentos com foto e a
// ficha) abre numa tela própria (MobileAdhesionPage).

import { Skeleton } from '@sylocrm/ui'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useCelebration } from '../../components/celebration'
import { SendAboutClientModal } from '../../components/chat/SendAboutClientModal'
import { MaskedCpf } from '../../components/cpf/MaskedCpf'
import { useOpenClientConversation } from '../../hooks/useChat'
import { type CallResult, useMobileLead } from '../../hooks/useMobileLead'
import { useActiveOrganization } from '../../hooks/useOrganization'
import { useOrganizationSettingsQuery } from '../../hooks/useOrganizationSettings'
import { adhesionMissingFromError, wonBlockers } from '../../lib/adhesion-checklist'
import type { LeadProposal } from '../../lib/leads-api'
import {
  EMPTY_LOST_REASON_DRAFT,
  type LostReasonDraft,
  OTHER_LOST_REASON,
  lostReasonOptions,
  lostReasonPayload,
} from '../../lib/lost-reasons'
import { formatMoney, telLink, whatsappLink } from '../../lib/mobile'
import { LEAD_LOAD_MESSAGES, leadLoadProblem } from '../../lib/mobile-lead-error'
import { formatPercent } from '../../lib/mobile-profile'
import { describeProposalViews } from '../../lib/proposal-share'
import styles from './Mobile.module.css'
import { MobileLeadEditSheet } from './MobileLeadEditSheet'
import polish from './MobilePolish.module.css'
import { MobileTaskSheet } from './MobileTaskSheet'
import { BackBar, Sheet, useToast } from './MobileUi'
import { TaskRow } from './TaskRow'
import {
  CameraIcon,
  ChatIcon,
  CheckSquareIcon,
  PhoneIcon,
  ShareIcon,
  TickIcon,
  UsersIcon,
  WhatsappIcon,
} from './icons'

const ROLE_LABEL = {
  ADMIN: 'Dono',
  MANAGER: 'Supervisor',
  BACKOFFICE: 'ADM',
  SELLER: 'Vendedor',
} as const

/** Quantos itens faltando a folha lista antes do "e mais N". */
const MISSING_SHOWN = 8

/** O que o wonBlockers devolve quando o lead não tem ficha salva. */
const NO_ADHESION = wonBlockers(null)

function isNoAdhesion(missing: string[]): boolean {
  return missing.length === NO_ADHESION.length && missing.every((m, i) => m === NO_ADHESION[i])
}

type SheetState =
  | { kind: 'call' }
  | { kind: 'stage' }
  | { kind: 'lost'; draft: LostReasonDraft }
  | { kind: 'share'; proposal: LeadProposal; url: string }
  | { kind: 'won' }
  /** Ganho barrado: a ficha de adesão ainda tem campos obrigatórios vazios. */
  | { kind: 'incomplete'; missing: string[] }
  | { kind: 'assign' }
  | { kind: 'edit' }
  | { kind: 'task' }

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** Depois de tocar em Ligar, a volta pro app (o discador fecha) abre a
 * pergunta "como foi?". */
function useReturnFromCall(onReturn: () => void) {
  const pending = useRef(false)
  useEffect(() => {
    function onVisibility() {
      if (document.visibilityState === 'visible' && pending.current) {
        pending.current = false
        onReturn()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [onReturn])
  return () => {
    pending.current = true
  }
}

function CheckIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  )
}

function XIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  )
}

export function MobileLeadPage() {
  const { id = '' } = useParams()
  const m = useMobileLead(id)
  const toast = useToast()
  const [sheet, setSheet] = useState<SheetState | null>(null)
  const [scheduleReturn, setScheduleReturn] = useState(false)
  const [comment, setComment] = useState('')
  const armCall = useReturnFromCall(() => setSheet({ kind: 'call' }))
  const navigate = useNavigate()
  const { organizationId } = useActiveOrganization()
  const openClientChat = useOpenClientConversation(organizationId)
  const orgSettings = useOrganizationSettingsQuery(organizationId)
  const [sendingAboutClient, setSendingAboutClient] = useState(false)
  const { celebrate } = useCelebration()

  const lead = m.lead.data
  if (m.lead.isLoading) {
    return (
      <main className={styles.content}>
        <BackBar />
        <Skeleton width="100%" height={120} />
        <Skeleton width="100%" height={48} />
        <Skeleton width="100%" height={90} />
      </main>
    )
  }
  if (!lead) {
    const problem = leadLoadProblem(id, m.lead.error)
    const message = LEAD_LOAD_MESSAGES[problem]
    return (
      <main className={styles.content}>
        <BackBar />
        <div className={polish.leadProblem} role="alert">
          <p className={polish.leadProblemTitle}>{message.title}</p>
          <p className={polish.leadProblemDetail}>{message.detail}</p>
          {problem === 'falha' && (
            <button
              type="button"
              className={polish.retryButton}
              onClick={() => void m.lead.refetch()}
              disabled={m.lead.isFetching}
            >
              {m.lead.isFetching ? 'Tentando…' : 'Tentar de novo'}
            </button>
          )}
        </div>
      </main>
    )
  }

  const closed = Boolean(lead.wonAt || lead.lostAt)
  const checklist = m.checklist.data
  const stage = m.stages[m.stageIndex]
  const proposals = m.proposals.data?.proposals ?? []
  const firstName = lead.name.split(' ')[0] ?? lead.name
  const checklistDone = checklist?.items.filter((item) => item.checked).length ?? 0
  const checklistTotal = checklist?.items.length ?? 0
  const clientFacts = [
    { label: 'E-mail', value: lead.email },
    { label: 'Cotas', value: String(lead.quotaCount) },
    { label: 'Profissão', value: lead.profession },
    { label: 'Renda', value: lead.incomeCents != null ? formatMoney(lead.incomeCents) : null },
    { label: 'Estado civil', value: lead.maritalStatus },
    { label: 'CPF', value: lead.cpf ? <MaskedCpf cpf={lead.cpf} /> : null },
  ]

  async function run(action: () => Promise<unknown>, success: string) {
    try {
      await action()
      setSheet(null)
      toast.show(success)
    } catch (error) {
      toast.show(error instanceof Error ? error.message : 'Não deu certo. Tente de novo.')
    }
  }

  /** Marca Ganho; se a API barrar pela ficha incompleta (400
   * ADHESION_INCOMPLETE), mostra o que falta em vez do erro. */
  async function onConfirmWon() {
    try {
      await m.markWon()
      setSheet(null)
      toast.show('Venda registrada')
      celebrate(`Parabéns! Venda fechada com ${firstName}.`)
    } catch (error) {
      const missing = adhesionMissingFromError(error)
      if (missing) {
        setSheet({ kind: 'incomplete', missing })
        return
      }
      toast.show(error instanceof Error ? error.message : 'Não deu certo. Tente de novo.')
    }
  }

  async function onCallResult(result: CallResult) {
    await run(
      () => m.registerCall(result, scheduleReturn),
      scheduleReturn ? 'Ligação registrada e retorno marcado' : 'Ligação registrada',
    )
    setScheduleReturn(false)
  }

  async function openShare(proposal: LeadProposal) {
    try {
      const url = await m.proposalLink(proposal.id, proposal.shareToken)
      setSheet({ kind: 'share', proposal, url })
    } catch (error) {
      toast.show(error instanceof Error ? error.message : 'Não deu pra gerar o link.')
    }
  }

  async function onComment(event: FormEvent) {
    event.preventDefault()
    const text = comment.trim()
    if (!text) return
    await run(() => m.addComment(text), 'Anotação salva')
    setComment('')
  }

  const historyItems = [
    ...(m.history.data?.comments ?? []).map((c) => ({ id: c.id, text: c.text, at: c.createdAt })),
    ...(m.history.data?.stageChanges ?? []).map((s) => ({
      id: s.id,
      text: `Etapa: ${s.fromStage ?? '—'} → ${s.toStage ?? '—'}`,
      at: s.changedAt,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at))

  return (
    <main className={styles.content}>
      <BackBar fallback="/m/leads" />

      <section className={`${styles.card} ${styles.hero}`}>
        <p className={styles.eyebrow}>
          {lead.segment} · origem {lead.source}
        </p>
        <div className={styles.sectionHead}>
          <h1 className={styles.title}>{lead.name}</h1>
          {!m.isFollowOnly && (
            <button
              type="button"
              className={styles.link}
              onClick={() => setSheet({ kind: 'edit' })}
            >
              Editar
            </button>
          )}
        </div>
        <div className={styles.phoneNumber}>{lead.phone}</div>
        <div className={styles.meta}>
          <span className={styles.pill}>{formatMoney(lead.valueCents)}</span>
          {lead.wonAt && <span className={`${styles.pill} ${styles.pillWon}`}>Ganho</span>}
          {lead.lostAt && <span className={`${styles.pill} ${styles.pillLost}`}>Perdido</span>}
        </div>
      </section>

      <div className={styles.two}>
        <a
          href={telLink(lead.phone)}
          className={`${styles.btn} ${styles.btnPrimary}`}
          onClick={armCall}
        >
          <PhoneIcon />
          Ligar
        </a>
        <a
          href={whatsappLink(lead.phone)}
          target="_blank"
          rel="noreferrer"
          className={`${styles.btn} ${styles.btnWhatsapp}`}
        >
          <WhatsappIcon />
          WhatsApp
        </a>
      </div>

      <section>
        <h2 className={styles.sectionTitle}>Dados do cliente</h2>
        <dl className={`${styles.card} ${styles.facts}`}>
          {clientFacts.map((fact) => (
            <div key={fact.label}>
              <dt>{fact.label}</dt>
              <dd>{fact.value || '—'}</dd>
            </div>
          ))}
        </dl>
      </section>

      {m.canAssign && (
        <section className={styles.card}>
          <div className={styles.row}>
            <div className={styles.grow}>
              <span className={styles.statLabel}>Responsável</span>
              <span className={styles.rowTitle}>
                {m.assigneeName(lead.assignedUserId) ?? 'Sem responsável'}
              </span>
            </div>
            {!closed && (
              <button
                type="button"
                className={styles.link}
                onClick={() => setSheet({ kind: 'assign' })}
              >
                Trocar
              </button>
            )}
          </div>
        </section>
      )}

      {m.stages.length > 0 && (
        <section>
          <h2 className={styles.sectionTitle}>Etapa · {m.funnel?.name}</h2>
          <div className={styles.card}>
            <div
              className={styles.stepper}
              style={{ gridTemplateColumns: `repeat(${m.stages.length}, 1fr)` }}
            >
              {m.stages.map((s, i) => (
                <div
                  key={s.id}
                  className={`${styles.step} ${i <= m.stageIndex && !lead.lostAt ? styles.stepDone : ''}`}
                />
              ))}
            </div>
            <div className={styles.stepperLabel}>
              <b>{lead.lostAt ? 'Perdido' : (stage?.name ?? '—')}</b>
              {!closed && !m.isFollowOnly && (
                <button
                  type="button"
                  className={styles.link}
                  onClick={() => setSheet({ kind: 'stage' })}
                >
                  Mudar etapa
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      <section>
        <h2 className={styles.sectionTitle}>Registrar</h2>
        {!closed && (
          <div className={styles.two}>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnGhost}`}
              disabled={m.isSaving}
              onClick={() => setSheet({ kind: 'call' })}
            >
              <PhoneIcon />
              Ligação feita
            </button>
            {!m.isSystemFunnel && (
              <button
                type="button"
                className={`${styles.btn} ${styles.btnGhost}`}
                disabled={m.isSaving}
                onClick={() => run(m.registerVisit, 'Visita registrada')}
              >
                <UsersIcon size={18} />
                Visita feita
              </button>
            )}
          </div>
        )}
        <button
          type="button"
          className={`${styles.btn} ${styles.btnLine} ${styles.fullWidth} ${closed ? '' : styles.stackGap}`}
          onClick={() => setSheet({ kind: 'task' })}
        >
          <CheckSquareIcon />
          Nova tarefa pra {firstName}
        </button>
      </section>

      <section>
        <h2 className={styles.sectionTitle}>Equipe</h2>
        <button
          type="button"
          className={`${styles.card} ${styles.row}`}
          disabled={openClientChat.isPending}
          onClick={() =>
            openClientChat.mutate(lead.id, {
              onSuccess: (conversation) => navigate(`/m/chat/${conversation.id}`),
            })
          }
        >
          <span className={styles.grow}>
            <span className={styles.rowTitle}>Chat do cliente</span>
            <span className={styles.rowSub}>Fale com ADM e pós-venda, peça uma checagem</span>
          </span>
          <ChatIcon />
        </button>
        {organizationId && (
          <button
            type="button"
            className={`${styles.card} ${styles.row}`}
            onClick={() => setSendingAboutClient(true)}
          >
            <span className={styles.grow}>
              <span className={styles.rowTitle}>Mandar pra alguém</span>
              <span className={styles.rowSub}>Mensagem direta com este cliente anexado</span>
            </span>
            <ChatIcon />
          </button>
        )}
        {sendingAboutClient && organizationId && (
          <SendAboutClientModal
            organizationId={organizationId}
            leadId={lead.id}
            leadName={lead.name}
            onClose={() => setSendingAboutClient(false)}
          />
        )}
      </section>

      <section>
        <h2 className={styles.sectionTitle}>Adesão</h2>
        <Link to={`/m/leads/${lead.id}/adesao`} className={`${styles.card} ${styles.row}`}>
          <span className={styles.grow}>
            <span className={styles.rowTitle}>Checklist de adesão</span>
            <span className={styles.rowSub}>Fotos dos documentos e dados da ficha</span>
          </span>
          <CameraIcon />
        </Link>
      </section>

      {m.isSystemFunnel && (
        <section>
          <h2 className={styles.sectionTitle}>
            Checklist {checklist?.funnelKind === 'POST_SALE' ? 'do Pós-venda' : 'do ADM'}
            {checklistTotal > 0 && (
              <small>
                {checklistDone} de {checklistTotal} ·{' '}
                {formatPercent(Math.round((checklistDone / checklistTotal) * 100))}
              </small>
            )}
          </h2>
          {checklistTotal > 0 && (
            <div className={styles.goalTrack}>
              <div
                className={styles.goalFill}
                style={{ width: `${Math.round((checklistDone / checklistTotal) * 100)}%` }}
              />
            </div>
          )}
          <p className={styles.note}>
            {checklist?.funnelKind === 'POST_SALE'
              ? 'Marcar "1ª parcela paga" leva o card pra "Em dia"; "Contemplado" leva pra Contemplado.'
              : 'O Ganho (Efetivado) só é liberado com todos os itens marcados.'}
            {m.isFollowOnly && ' Você acompanha — quem marca é o Administrativo.'}
          </p>
          {checklist?.pendingPayment && (
            <div className={`${styles.card} ${styles.pushCard}`}>
              <b>{checklist.pendingPayment.title}</b>
              <p className={styles.note}>
                Venceu em {new Date(checklist.pendingPayment.dueAt).toLocaleDateString('pt-BR')}. O
                cliente pagou?
              </p>
              <div className={styles.two}>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnLine}`}
                  disabled={m.isAnsweringPayment}
                  onClick={() => run(() => m.answerPayment(false), 'Marcado como atrasado')}
                >
                  Não pagou
                </button>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnSuccess}`}
                  disabled={m.isAnsweringPayment}
                  onClick={() => run(() => m.answerPayment(true), 'Pagamento registrado')}
                >
                  Pagou
                </button>
              </div>
            </div>
          )}
          <div className={`${styles.card} ${styles.list}`}>
            {m.checklist.isLoading ? (
              <div className={styles.row}>
                <Skeleton width="100%" height={36} />
              </div>
            ) : (
              checklist?.items.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={styles.checkItem}
                  disabled={m.isTogglingChecklist || m.isFollowOnly}
                  onClick={() =>
                    run(
                      () => m.toggleChecklistItem({ itemKey: item.key, checked: !item.checked }),
                      item.checked ? 'Item desmarcado' : 'Item marcado',
                    )
                  }
                >
                  <span className={`${styles.check} ${item.checked ? styles.checkOn : ''}`}>
                    {item.checked ? <TickIcon /> : null}
                  </span>
                  <span className={styles.grow}>
                    {item.label}
                    {item.checked && item.checkedAt && (
                      <span className={styles.checkWho}>
                        Marcado em {new Date(item.checkedAt).toLocaleDateString('pt-BR')}
                        {m.memberName(item.checkedByUserId)
                          ? ` por ${m.memberName(item.checkedByUserId)}`
                          : ''}
                      </span>
                    )}
                  </span>
                </button>
              ))
            )}
          </div>
        </section>
      )}

      {proposals.length > 0 && (
        <section>
          <h2 className={styles.sectionTitle}>Proposta</h2>
          <div className={styles.list}>
            {proposals.map((proposal) => {
              const views = describeProposalViews(proposal)
              return (
                <div key={proposal.id} className={`${styles.card} ${styles.proposal}`}>
                  <div className={styles.values}>
                    <div>
                      Crédito<strong>{formatMoney(lead.valueCents)}</strong>
                    </div>
                    <div>
                      Prazo<strong>{proposal.termMonths} meses</strong>
                    </div>
                    <div>
                      Entrada<strong>{formatMoney(proposal.downPaymentCents)}</strong>
                    </div>
                  </div>
                  <p className={styles.note}>{views ?? 'Link ainda não enviado ao cliente'}</p>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnLine}`}
                    onClick={() => openShare(proposal)}
                  >
                    <ShareIcon />
                    {proposal.shareToken ? 'Reenviar link da proposta' : 'Enviar link da proposta'}
                  </button>
                </div>
              )
            })}
          </div>
        </section>
      )}

      <section>
        <div className={styles.sectionHead}>
          <h2 className={styles.sectionTitle}>Próximas tarefas</h2>
          <button type="button" className={styles.link} onClick={() => setSheet({ kind: 'task' })}>
            + Nova tarefa
          </button>
        </div>
        {(m.openTasks.data?.items.length ?? 0) > 0 ? (
          <div className={`${styles.card} ${styles.list}`}>
            {m.openTasks.data?.items.map((task) => (
              <TaskRow key={task.id} task={task} now={new Date()} />
            ))}
          </div>
        ) : (
          <p className={styles.note}>Nenhuma tarefa aberta pra {firstName}.</p>
        )}
      </section>

      <section>
        <h2 className={styles.sectionTitle}>Histórico</h2>
        <div className={styles.card}>
          <div className={styles.history}>
            {m.history.isLoading ? (
              <Skeleton width="100%" height={40} />
            ) : historyItems.length === 0 ? (
              <p className={styles.note}>Nada registrado ainda.</p>
            ) : (
              historyItems.slice(0, 15).map((item) => (
                <div key={item.id} className={styles.historyItem}>
                  <i />
                  <div>
                    {item.text}
                    <small>{formatWhen(item.at)}</small>
                  </div>
                </div>
              ))
            )}
          </div>
          <form className={styles.commentForm} onSubmit={onComment}>
            <input
              className={styles.input}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder="Anotar algo sobre a conversa…"
              aria-label="Anotação"
            />
            <button
              type="submit"
              className={`${styles.btn} ${styles.btnGhost}`}
              disabled={m.isCommenting || !comment.trim()}
            >
              Salvar
            </button>
          </form>
        </div>
      </section>

      {!closed && !m.isSystemFunnel && (
        <div className={styles.two}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnDangerLine} ${styles.btnIcon}`}
            onClick={() => setSheet({ kind: 'lost', draft: EMPTY_LOST_REASON_DRAFT })}
          >
            <XIcon />
            Perdido
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnSuccess} ${styles.btnIcon}`}
            onClick={() =>
              setSheet(
                m.wonBlockers && m.wonBlockers.length > 0
                  ? { kind: 'incomplete', missing: m.wonBlockers }
                  : { kind: 'won' },
              )
            }
          >
            <CheckIcon />
            Venda fechada
          </button>
        </div>
      )}

      {sheet?.kind === 'call' && (
        <Sheet onClose={() => setSheet(null)}>
          <h3>Como foi a ligação com {firstName}?</h3>
          <p className={styles.note}>Fica no histórico do lead e conta na sua ofensiva.</p>
          <label className={styles.checkLabel}>
            <input
              type="checkbox"
              checked={scheduleReturn}
              onChange={(event) => setScheduleReturn(event.target.checked)}
            />
            Criar tarefa de retorno pra amanhã, 10h
          </label>
          <div className={styles.two}>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnLine}`}
              disabled={m.isSaving}
              onClick={() => onCallResult('nao_atendeu')}
            >
              Não atendeu
            </button>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnPrimary}`}
              disabled={m.isSaving}
              onClick={() => onCallResult('atendeu')}
            >
              Atendeu
            </button>
          </div>
          <button type="button" className={styles.link} onClick={() => setSheet(null)}>
            Não registrar
          </button>
        </Sheet>
      )}

      {sheet?.kind === 'stage' && (
        <Sheet onClose={() => setSheet(null)}>
          <h3>Mudar etapa</h3>
          <div className={styles.options}>
            {m.stages.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`${styles.option} ${s.id === lead.stageId ? styles.optionOn : ''}`}
                disabled={m.isSaving}
                onClick={() => run(() => m.moveToStage(s.id), `Movido pra ${s.name}`)}
              >
                {s.name}
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {sheet?.kind === 'assign' && (
        <Sheet onClose={() => setSheet(null)}>
          <h3>Passar {firstName} pra quem?</h3>
          <div className={styles.options}>
            {m.assignees.map((member) => (
              <button
                key={member.userId}
                type="button"
                className={`${styles.option} ${member.userId === lead.assignedUserId ? styles.optionOn : ''}`}
                disabled={m.isSaving}
                onClick={() =>
                  run(() => m.assignTo(member.userId), `Agora com ${member.name ?? member.email}`)
                }
              >
                {member.name ?? member.email}
                <small>{ROLE_LABEL[member.role]}</small>
              </button>
            ))}
            <button
              type="button"
              className={styles.option}
              disabled={m.isSaving || !lead.assignedUserId}
              onClick={() => run(() => m.assignTo(null), 'Lead sem responsável')}
            >
              Sem responsável
            </button>
          </div>
        </Sheet>
      )}

      {sheet?.kind === 'won' && (
        <Sheet onClose={() => setSheet(null)}>
          <h3>Fechou a venda com {firstName}?</h3>
          <p className={styles.note}>
            O lead vira Ganho e uma cópia vai pro funil ADM, como no computador. Cada cota da ficha
            vira uma comissão prevista na aba Comissões.
          </p>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnSuccess}`}
            disabled={m.isSaving}
            onClick={() => void onConfirmWon()}
          >
            Marcar como ganho
          </button>
        </Sheet>
      )}

      {sheet?.kind === 'incomplete' && (
        <Sheet onClose={() => setSheet(null)}>
          <h3>Falta completar a ficha de adesão</h3>
          {isNoAdhesion(sheet.missing) ? (
            <p className={styles.note}>
              A ficha de adesão de {firstName} ainda não foi preenchida. Pra marcar Ganho, preencha
              os dados pessoais, da venda e de cada cota (com a Comissão %).
            </p>
          ) : (
            <>
              <p className={styles.note}>
                Pra marcar a venda de {firstName} como Ganho, preencha na ficha:
              </p>
              <ul className={styles.missingList}>
                {sheet.missing.slice(0, MISSING_SHOWN).map((label) => (
                  <li key={label}>{label}</li>
                ))}
              </ul>
              {sheet.missing.length > MISSING_SHOWN && (
                <p className={styles.note}>e mais {sheet.missing.length - MISSING_SHOWN}.</p>
              )}
            </>
          )}
          <p className={styles.note}>Os documentos anexados não travam o Ganho.</p>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={() => navigate(`/m/leads/${lead.id}/adesao`)}
          >
            Abrir a ficha de adesão
          </button>
        </Sheet>
      )}

      {sheet?.kind === 'lost' && (
        <Sheet onClose={() => setSheet(null)}>
          <h3>Por que {firstName} foi perdido?</h3>
          <div className={styles.options}>
            {lostReasonOptions(orgSettings.data?.organization.lostReasons).map((reason) => (
              <button
                key={reason}
                type="button"
                className={`${styles.option} ${sheet.draft.reason === reason ? styles.optionOn : ''}`}
                onClick={() => setSheet({ kind: 'lost', draft: { ...sheet.draft, reason } })}
              >
                {reason}
              </button>
            ))}
          </div>
          {sheet.draft.reason === OTHER_LOST_REASON && (
            <textarea
              className={`${styles.input} ${styles.textarea}`}
              rows={3}
              maxLength={500}
              value={sheet.draft.other}
              onChange={(event) =>
                setSheet({ kind: 'lost', draft: { ...sheet.draft, other: event.target.value } })
              }
              placeholder="Descreva o motivo…"
              aria-label="Descreva o motivo da perda"
            />
          )}
          <p className={styles.note}>Só o gestor consegue reabrir um lead perdido.</p>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnDanger}`}
            disabled={!lostReasonPayload(sheet.draft) || m.isSaving}
            onClick={() => {
              const reason = lostReasonPayload(sheet.draft)
              if (reason) run(() => m.markLost(reason), 'Lead marcado como perdido')
            }}
          >
            Marcar como perdido
          </button>
        </Sheet>
      )}

      {sheet?.kind === 'share' && (
        <Sheet onClose={() => setSheet(null)}>
          <h3>Enviar proposta</h3>
          <p className={styles.note}>Quando o cliente abrir o link, você recebe um aviso.</p>
          <div className={`${styles.card} ${styles.proposal}`}>{sheet.url}</div>
          <div className={styles.two}>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnLine}`}
              onClick={() =>
                navigator.clipboard
                  .writeText(sheet.url)
                  .then(() => toast.show('Link copiado'))
                  .catch(() => toast.show('Não deu pra copiar'))
              }
            >
              Copiar link
            </button>
            <a
              href={whatsappLink(lead.phone, `Oi ${firstName}! Segue sua proposta: ${sheet.url}`)}
              target="_blank"
              rel="noreferrer"
              className={`${styles.btn} ${styles.btnWhatsapp}`}
            >
              <WhatsappIcon />
              WhatsApp
            </a>
          </div>
        </Sheet>
      )}

      {sheet?.kind === 'edit' && (
        <MobileLeadEditSheet
          lead={lead}
          onClose={() => setSheet(null)}
          onSaved={() => {
            setSheet(null)
            toast.show('Lead atualizado')
          }}
        />
      )}

      {sheet?.kind === 'task' && (
        <MobileTaskSheet
          lead={{ id: lead.id, name: lead.name }}
          onClose={() => setSheet(null)}
          onCreated={() => {
            setSheet(null)
            toast.show('Tarefa criada')
          }}
        />
      )}

      {toast.node}
    </main>
  )
}
