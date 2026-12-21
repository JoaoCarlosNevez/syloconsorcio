// LegalPage — Termos de Uso (/termos) e Política de Privacidade
// (/privacidade). Públicas: abrem sem login (cliente da proposta também lê).

import { Link } from 'react-router-dom'
import styles from './LegalPage.module.css'
import { LEGAL_DOCUMENTS, LEGAL_UPDATED_AT } from './legal-content'

export function LegalPage({ kind }: { kind: keyof typeof LEGAL_DOCUMENTS }) {
  const document = LEGAL_DOCUMENTS[kind]
  const other = kind === 'termos' ? LEGAL_DOCUMENTS.privacidade : LEGAL_DOCUMENTS.termos
  return (
    <div className={styles.page}>
      <article className={styles.doc}>
        <p className={styles.eyebrow}>SyloCRM</p>
        <h1 className={styles.title}>{document.title}</h1>
        <p className={styles.updated}>Última atualização: {LEGAL_UPDATED_AT}</p>
        <p className={styles.intro}>{document.intro}</p>
        {document.sections.map((section) => (
          <section key={section.title} className={styles.section}>
            <h2 className={styles.sectionTitle}>{section.title}</h2>
            {section.paragraphs?.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            {section.items && (
              <ul className={styles.list}>
                {section.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
        <footer className={styles.footer}>
          <Link to={`/${other.slug}`}>{other.title}</Link>
          <Link to="/login">Entrar no SyloCRM</Link>
        </footer>
      </article>
    </div>
  )
}
