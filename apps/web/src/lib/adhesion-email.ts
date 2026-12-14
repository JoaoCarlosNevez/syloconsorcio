// Monta o e-mail da ficha de adesão pra administradora — sem servidor: abre o
// programa de e-mail do usuário (mailto:) com destinatário, assunto e a ficha
// no corpo. Os documentos a pessoa anexa na mão.
//
// Links mailto: muito longos são cortados por alguns programas (Outlook ~2 mil
// caracteres). Ficha grande vai com um corpo curto pedindo pra colar — a ficha
// inteira fica copiada na área de transferência.

import {
  type AdhesionForm,
  type HiddenAdhesionFields,
  adhesionEmailSubject,
  adhesionEmailText,
} from './adhesion-checklist'

/** Acima disso o corpo do mailto: vira só o aviso pra colar a ficha. */
export const MAILTO_MAX_LENGTH = 1800

export interface AdhesionEmail {
  href: string
  /** true = o corpo não coube; a pessoa cola a ficha (já copiada). */
  bodyTruncated: boolean
}

/** Assunto e corpo do e-mail da ficha (envio pelo CRM ou mailto:). */
export function adhesionEmailContent(input: {
  form: AdhesionForm
  organizationName: string
  sellerName: string | null
  hidden?: HiddenAdhesionFields
}): { subject: string; body: string } {
  return {
    subject: adhesionEmailSubject(input.form),
    body: adhesionEmailText(
      input.form,
      { organizationName: input.organizationName, sellerName: input.sellerName },
      input.hidden,
    ),
  }
}

export function buildAdhesionEmail(input: {
  emails: readonly string[]
  form: AdhesionForm
  organizationName: string
  sellerName: string | null
  hidden?: HiddenAdhesionFields
}): AdhesionEmail {
  const to = input.emails.map(encodeURIComponent).join(',')
  const { subject, body: fullBody } = adhesionEmailContent(input)
  const build = (body: string) =>
    `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  const full = build(fullBody)
  if (full.length <= MAILTO_MAX_LENGTH) return { href: full, bodyTruncated: false }
  return { href: build('[cole a ficha aqui]'), bodyTruncated: true }
}
