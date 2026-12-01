// AjudaPage — manual de uso do SyloCRM (/app/ajuda).
//
// Só desenha: o conteúdo vem de help-content.ts e já chega podado pro papel
// de quem está logado (useHelpManual → help-filter). Índice lateral, busca e
// as seções com os passos.

import { EmptyState, Skeleton } from '@sylocrm/ui'
import { AppLayout } from '../../components/layout/AppLayout'
import styles from './AjudaPage.module.css'
import { AlertIcon, HelpIcon, InfoIcon, SearchIcon } from './HelpIcon'
import { parseEmphasis } from './help-filter'
import type { HelpBlock, HelpSection, HelpTopic } from './help-types'
import { useHelpManual } from './useHelpManual'

function RichText({ text }: { text: string }) {
  return (
    <>
      {parseEmphasis(text).map((part, index) =>
        part.strong ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: trechos fixos de um texto estático
          <strong key={index}>{part.text}</strong>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: trechos fixos de um texto estático
          <span key={index}>{part.text}</span>
        ),
      )}
    </>
  )
}

function Block({ block }: { block: HelpBlock }) {
  switch (block.kind) {
    case 'paragraph':
      return (
        <p className={styles.paragraph}>
          <RichText text={block.text} />
        </p>
      )
    case 'steps':
      return (
        <div className={styles.group}>
          {block.title && (
            <p className={styles.groupTitle}>
              <RichText text={block.title} />
            </p>
          )}
          <ol className={styles.steps}>
            {block.steps.map((step) => (
              <li key={step.text} className={styles.step}>
                <RichText text={step.text} />
              </li>
            ))}
          </ol>
        </div>
      )
    case 'list':
      return (
        <div className={styles.group}>
          {block.title && (
            <p className={styles.groupTitle}>
              <RichText text={block.title} />
            </p>
          )}
          <ul className={styles.list}>
            {block.items.map((item) => (
              <li key={item.text}>
                <RichText text={item.text} />
              </li>
            ))}
          </ul>
        </div>
      )
    case 'tip':
      return (
        <div className={styles.tip}>
          <InfoIcon />
          <p>
            <RichText text={block.text} />
          </p>
        </div>
      )
    case 'warning':
      return (
        <div className={styles.warning}>
          <AlertIcon />
          <p>
            <RichText text={block.text} />
          </p>
        </div>
      )
  }
}

function Topic({ sectionId, topic }: { sectionId: string; topic: HelpTopic }) {
  return (
    <article className={styles.topic} id={`${sectionId}-${topic.id}`}>
      <h3 className={styles.topicTitle}>{topic.title}</h3>
      {topic.blocks.map((block, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: blocos estáticos, na ordem do conteúdo
        <Block key={index} block={block} />
      ))}
    </article>
  )
}

function Section({ section }: { section: HelpSection }) {
  return (
    <section
      className={styles.section}
      id={`ajuda-${section.id}`}
      aria-labelledby={`ajuda-${section.id}-t`}
    >
      <header className={styles.sectionHeader}>
        <span className={styles.sectionIcon}>
          <HelpIcon name={section.icon} size={20} />
        </span>
        <div>
          <h2 className={styles.sectionTitle} id={`ajuda-${section.id}-t`}>
            {section.title}
          </h2>
          <p className={styles.sectionSummary}>{section.summary}</p>
        </div>
      </header>
      <div className={styles.topics}>
        {section.topics.map((topic) => (
          <Topic key={topic.id} sectionId={section.id} topic={topic} />
        ))}
      </div>
    </section>
  )
}

function HelpSkeleton() {
  return (
    <div className={styles.layout} aria-busy="true" aria-label="Carregando o manual">
      <div className={styles.index}>
        {Array.from({ length: 10 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: placeholders sem identidade
          <Skeleton key={i} width="100%" height={32} />
        ))}
      </div>
      <div className={styles.content}>
        {Array.from({ length: 3 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: placeholders sem identidade
          <div key={i} className={styles.section}>
            <Skeleton width={220} height={24} />
            <Skeleton width="70%" height={14} />
            <Skeleton width="100%" height={120} />
          </div>
        ))}
      </div>
    </div>
  )
}

export function AjudaPage() {
  const {
    isLoading,
    hasError,
    roleLabel,
    sections,
    results,
    query,
    setQuery,
    activeSectionId,
    setActiveSectionId,
  } = useHelpManual()

  const resultIds = new Set(results.map((section) => section.id))

  function goToSection(id: string) {
    setActiveSectionId(id)
    document.getElementById(`ajuda-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <AppLayout>
      <div className={styles.page}>
        <header className={styles.header}>
          <div>
            <h1 className={styles.title}>Ajuda</h1>
            <p className={styles.subtitle}>
              Manual de uso do SyloCRM, passo a passo.
              {roleLabel && (
                <>
                  {' '}
                  Mostrando o que você pode fazer como <strong>{roleLabel}</strong>.
                </>
              )}
            </p>
          </div>
          <label className={styles.search}>
            <SearchIcon />
            <span className={styles.srOnly}>Buscar no manual</span>
            <input
              type="search"
              className={styles.searchInput}
              placeholder="Buscar no manual (ex: comissão, proposta, fila)"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        </header>

        {isLoading ? (
          <HelpSkeleton />
        ) : hasError ? (
          <EmptyState
            title="Não foi possível carregar o manual"
            description="Confira a sua conexão e recarregue a página."
          />
        ) : (
          <div className={styles.layout}>
            <nav className={styles.index} aria-label="Índice do manual">
              {sections.map((section) => {
                const dimmed = query.trim() !== '' && !resultIds.has(section.id)
                const active = activeSectionId === section.id
                return (
                  <button
                    key={section.id}
                    type="button"
                    className={[
                      styles.indexItem,
                      active ? styles.indexItemActive : '',
                      dimmed ? styles.indexItemDimmed : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    aria-current={active ? 'true' : undefined}
                    disabled={dimmed}
                    onClick={() => goToSection(section.id)}
                  >
                    <HelpIcon name={section.icon} size={16} />
                    <span>{section.title}</span>
                  </button>
                )
              })}
            </nav>

            <div className={styles.content}>
              {results.length === 0 ? (
                <EmptyState
                  icon={<SearchIcon />}
                  title="Nada encontrado"
                  description={`Nenhum tópico do seu manual fala de "${query.trim()}". Tente outra palavra.`}
                />
              ) : (
                results.map((section) => <Section key={section.id} section={section} />)
              )}
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  )
}
