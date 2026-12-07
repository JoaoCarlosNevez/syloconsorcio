// AdhesionDocuments — anexos da ficha de adesão: livres e nomeados. O vendedor
// anexa quantos arquivos quiser e dá um nome a cada um ("RG do cônjuge",
// "Contrato social"…); dá pra renomear e apagar. Os anexos não contam no
// progresso da ficha nem travam o Ganho. Os arquivos ficam num bucket privado;
// o "Abrir" usa um link temporário gerado pela API.

import { Button, Modal, Skeleton, useToast } from '@sylocrm/ui'
import { useRef, useState } from 'react'
import {
  useAdhesionDocumentsQuery,
  useDeleteAdhesionDocument,
  useRenameAdhesionDocument,
  useUploadAdhesionDocument,
} from '../../hooks/useLeads'
import {
  ADHESION_DOCUMENT_NAME_MAX,
  ADHESION_DOCUMENT_NAME_SUGGESTIONS,
  documentBaseName,
} from '../../lib/adhesion-checklist'
import type { AdhesionDocument } from '../../lib/leads-api'
import styles from './AdhesionTab.module.css'

const ACCEPT = 'application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif'
const MAX_BYTES = 10 * 1024 * 1024

export function formatDocumentSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
}

export function formatDocumentDate(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

function errorDescription(error: unknown): string | undefined {
  return error instanceof Error ? error.message : undefined
}

export function FileIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  )
}

function UploadIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  )
}

/** Janela do nome: ao anexar (com o arquivo escolhido) ou ao renomear. */
type NameDraft =
  | { mode: 'upload'; file: File; name: string }
  | { mode: 'rename'; document: AdhesionDocument; name: string }

export function AdhesionDocuments({
  organizationId,
  leadId,
}: {
  organizationId: string | null
  leadId: string
}) {
  const { data, isLoading } = useAdhesionDocumentsQuery(organizationId, leadId)
  const upload = useUploadAdhesionDocument(organizationId, leadId)
  const rename = useRenameAdhesionDocument(organizationId, leadId)
  const remove = useDeleteAdhesionDocument(organizationId, leadId)
  const { toast } = useToast()
  const input = useRef<HTMLInputElement | null>(null)
  const [draft, setDraft] = useState<NameDraft | null>(null)
  const [confirmingId, setConfirmingId] = useState<string | null>(null)

  const saving = upload.isPending || rename.isPending
  const draftName = draft?.name.trim() ?? ''

  function handlePick(file: File | undefined) {
    if (!file) return
    if (file.size > MAX_BYTES) {
      toast({ type: 'warning', title: 'Arquivo grande demais', description: 'Envie até 10 MB.' })
      return
    }
    setDraft({ mode: 'upload', file, name: documentBaseName(file.name) })
  }

  async function handleConfirm() {
    if (!draft || !draftName) return
    try {
      if (draft.mode === 'upload') {
        await upload.mutateAsync({ name: draftName, file: draft.file })
        toast({ type: 'success', title: 'Arquivo anexado' })
      } else {
        await rename.mutateAsync({ documentId: draft.document.id, name: draftName })
        toast({ type: 'success', title: 'Anexo renomeado' })
      }
      setDraft(null)
    } catch (error) {
      toast({
        type: 'error',
        title: draft.mode === 'upload' ? 'Não foi possível anexar' : 'Não foi possível renomear',
        description: errorDescription(error),
      })
    }
  }

  async function handleDelete(documentId: string) {
    try {
      await remove.mutateAsync(documentId)
      setConfirmingId(null)
    } catch (error) {
      toast({
        type: 'error',
        title: 'Não foi possível apagar',
        description: errorDescription(error),
      })
    }
  }

  if (isLoading) {
    return (
      <div className={styles.documents}>
        <Skeleton width="100%" height={56} />
        <Skeleton width="100%" height={56} />
      </div>
    )
  }

  const documents = data?.documents ?? []

  return (
    <div className={styles.documents}>
      {documents.length === 0 ? (
        <p className={styles.attachmentsEmpty}>
          Nenhum anexo ainda. Anexe os documentos que a administradora pedir.
        </p>
      ) : (
        documents.map((document) => (
          <div key={document.id} className={styles.documentRow}>
            <span className={styles.attachmentIcon}>
              <FileIcon />
            </span>
            <div className={styles.documentInfo}>
              <span className={styles.documentLabel}>{document.name}</span>
              <span className={styles.documentFile}>
                <span className={styles.documentName}>{document.fileName}</span>
                <span className={styles.documentSize}>
                  {formatDocumentSize(document.sizeBytes)} ·{' '}
                  {formatDocumentDate(document.createdAt)}
                </span>
              </span>
            </div>
            <div className={styles.documentActions}>
              {confirmingId === document.id ? (
                <>
                  <button
                    type="button"
                    className={styles.linkBtn}
                    onClick={() => setConfirmingId(null)}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className={styles.dangerBtn}
                    onClick={() => handleDelete(document.id)}
                    disabled={remove.isPending}
                  >
                    {remove.isPending ? 'Apagando…' : 'Apagar'}
                  </button>
                </>
              ) : (
                <>
                  {document.url && (
                    <a
                      className={styles.linkBtn}
                      href={document.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Abrir
                    </a>
                  )}
                  <button
                    type="button"
                    className={styles.linkBtn}
                    onClick={() => setDraft({ mode: 'rename', document, name: document.name })}
                  >
                    Renomear
                  </button>
                  <button
                    type="button"
                    className={styles.linkBtn}
                    onClick={() => setConfirmingId(document.id)}
                  >
                    Apagar
                  </button>
                </>
              )}
            </div>
          </div>
        ))
      )}

      <div className={styles.documentsFooter}>
        <button
          type="button"
          className={styles.uploadBtn}
          onClick={() => input.current?.click()}
          disabled={upload.isPending}
        >
          <UploadIcon />
          {upload.isPending ? 'Enviando…' : 'Anexar arquivo'}
        </button>
        <p className={styles.documentNote}>
          PDF ou foto (JPG, PNG, WEBP, HEIC), até 10 MB. Arquivos privados — só quem vê o lead
          consegue abrir.
        </p>
        <input
          ref={input}
          type="file"
          accept={ACCEPT}
          hidden
          onChange={(e) => {
            handlePick(e.target.files?.[0])
            // Permite escolher o mesmo arquivo de novo depois.
            e.target.value = ''
          }}
        />
      </div>

      <Modal
        open={draft !== null}
        onClose={() => {
          if (!saving) setDraft(null)
        }}
        title={draft?.mode === 'rename' ? 'Renomear anexo' : 'Nome do anexo'}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDraft(null)} disabled={saving}>
              Cancelar
            </Button>
            <Button onClick={handleConfirm} loading={saving} disabled={!draftName}>
              {draft?.mode === 'rename' ? 'Salvar' : 'Anexar'}
            </Button>
          </>
        }
      >
        {draft && (
          <form
            className={styles.nameForm}
            onSubmit={(e) => {
              e.preventDefault()
              void handleConfirm()
            }}
          >
            {draft.mode === 'upload' && (
              <p className={styles.nameFile}>
                <FileIcon />
                <span className={styles.documentName}>{draft.file.name}</span>
                <span className={styles.documentSize}>{formatDocumentSize(draft.file.size)}</span>
              </p>
            )}
            <label className={styles.nameField}>
              <span>Nome do anexo</span>
              <input
                className={styles.input}
                value={draft.name}
                maxLength={ADHESION_DOCUMENT_NAME_MAX}
                placeholder="Ex: RG do cônjuge"
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                aria-invalid={!draftName}
              />
              {!draftName && <small className={styles.nameError}>Dê um nome ao anexo.</small>}
            </label>
            <div className={styles.nameChips}>
              {ADHESION_DOCUMENT_NAME_SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  className={
                    draft.name === suggestion
                      ? `${styles.nameChip} ${styles.nameChipActive}`
                      : styles.nameChip
                  }
                  aria-pressed={draft.name === suggestion}
                  onClick={() => setDraft({ ...draft, name: suggestion })}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}
