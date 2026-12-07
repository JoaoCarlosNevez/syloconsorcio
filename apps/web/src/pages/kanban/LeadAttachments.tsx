// LeadAttachments — aba "Anexos" do lead: os anexos da ficha (livres e
// nomeados), só pra ver. Anexar, renomear e apagar ficam na aba Adesão.

import { Skeleton } from '@sylocrm/ui'
import { useAdhesionDocumentsQuery } from '../../hooks/useLeads'
import { FileIcon, formatDocumentDate, formatDocumentSize } from './AdhesionDocuments'
import styles from './AdhesionTab.module.css'

export function LeadAttachments({
  organizationId,
  leadId,
}: {
  organizationId: string | null
  leadId: string
}) {
  const { data, isLoading } = useAdhesionDocumentsQuery(organizationId, leadId)

  if (isLoading) {
    return (
      <div className={styles.documents}>
        <Skeleton width="100%" height={56} />
        <Skeleton width="100%" height={56} />
      </div>
    )
  }

  const documents = data?.documents ?? []
  if (documents.length === 0) {
    return (
      <p className={styles.attachmentsEmpty}>
        Nenhum anexo ainda. Os anexos da ficha (com o nome que você der) entram pela aba Adesão.
      </p>
    )
  }

  return (
    <div className={styles.documents}>
      {documents.map((document) => (
        <div key={document.id} className={styles.documentRow}>
          <span className={styles.attachmentIcon}>
            <FileIcon />
          </span>
          <div className={styles.documentInfo}>
            <span className={styles.documentLabel}>{document.name}</span>
            <span className={styles.documentFile}>
              <span className={styles.documentName}>{document.fileName}</span>
              <span className={styles.documentSize}>
                {formatDocumentSize(document.sizeBytes)} · {formatDocumentDate(document.createdAt)}
              </span>
            </span>
          </div>
          {document.url && (
            <a
              className={styles.uploadBtn}
              href={document.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              Abrir
            </a>
          )}
        </div>
      ))}
    </div>
  )
}
