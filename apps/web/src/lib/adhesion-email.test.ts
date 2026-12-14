import { describe, expect, it } from 'vitest'
import { type AdhesionForm, emptyQuota } from './adhesion-checklist'
import { adhesionEmailContent, buildAdhesionEmail } from './adhesion-email'
import { findAdministrator, parseEmails } from './administrators-api'

const MODEL_FORM: AdhesionForm = {
  sellerUserId: 'u1',
  name: 'Maria Leticia de Araujo Silva',
  profession: 'Autônoma',
  income: '5.000,00',
  email: 'maria@exemplo.com',
  birthplace: 'Goiânia/GO',
  maritalStatus: 'Solteiro(a)',
  spouseName: '',
  phone: '(62) 99999-0000',
  phone2: '',
  address: 'Rua A, 10',
  zipCode: '74000-000',
  preferredAdministrator: 'ÂNCORA',
  contactHours: '14:00H ÀS 18H',
  notes: 'A consorciada fez o pagamento para a representação.',
  quotas: [
    {
      ...emptyQuota(),
      administrator: 'Âncora',
      assetValue: '120.000,00',
      planTable: 'ANCORA 5 - REDUZIDA IMOVEL',
      assetType: 'Imóvel',
      paymentMethod: 'Boleto',
      termMonths: '200',
      installments: [{ from: '1', to: '200', value: '534,92' }],
      contractNumber: '202602072',
      contractDate: '2026-12-07',
      paymentDate: '2026-12-08',
      paidAmount: '13.694,92',
      embeddedPercent: '30',
      commissionPercent: '1,5',
    },
  ],
}

describe('e-mail da ficha', () => {
  it('follows the model the administradora receives', () => {
    const { subject, body } = adhesionEmailContent({
      form: MODEL_FORM,
      organizationName: 'JCL CREDLAR LTDA',
      sellerName: 'VITÓRIA BORGES',
    })
    expect(subject).toBe('MARIA LETICIA DE ARAUJO SILVA - 202602072')
    expect(body).toBe(
      [
        'Representação: JCL CREDLAR LTDA',
        '',
        'Vendedor (a): VITÓRIA BORGES',
        '',
        'Tabela: ANCORA 5 - REDUZIDA IMOVEL',
        '',
        'Plano: ANCORA 5 - REDUZIDA IMOVEL',
        'Duração: 200M',
        'Crédito: R$ 120.000,00',
        '',
        'Parcelas aproximadas: R$ 534,92',
        '',
        'Data do contrato: 07/12/2026',
        'Data do pagamento: 08/12/2026',
        '',
        'Valor pago: R$ 13.694,92',
        'LANCE: 0,00',
        'Embutido: 30%',
        'Recursos próprios: ',
        '',
        'Horário para ligações: 14:00H ÀS 18H',
        '',
        'Preferência de alocação: ÂNCORA',
        '',
        'Obs.: A consorciada fez o pagamento para a representação.',
      ].join('\n'),
    )
    // Dados pessoais vão nos anexos, não no corpo.
    expect(body).not.toContain('74000-000')
  })

  it('opens the mail program with subject and body, or asks to paste a long one', () => {
    const email = buildAdhesionEmail({
      emails: ['cadastro@porto.com.br', 'ops@porto.com.br'],
      form: MODEL_FORM,
      organizationName: 'Sylo',
      sellerName: 'Ana',
    })
    expect(email.href.startsWith('mailto:cadastro%40porto.com.br,ops%40porto.com.br?')).toBe(true)
    const params = new URLSearchParams(email.href.split('?')[1])
    expect(params.get('subject')).toBe('MARIA LETICIA DE ARAUJO SILVA - 202602072')

    const long = buildAdhesionEmail({
      emails: ['a@b.com'],
      form: { ...MODEL_FORM, notes: 'x'.repeat(3000) },
      organizationName: 'Sylo',
      sellerName: 'Ana',
    })
    expect(long.bodyTruncated).toBe(true)
  })
})

describe('administrators helpers', () => {
  it('parses comma, space and line separated e-mails', () => {
    expect(parseEmails('a@x.com, b@x.com;c@x.com\nd@x.com')).toEqual([
      'a@x.com',
      'b@x.com',
      'c@x.com',
      'd@x.com',
    ])
  })

  it('finds an administrator ignoring case and spaces', () => {
    const porto = { id: '1', name: 'Porto Seguro', emails: [], createdAt: '', updatedAt: '' }
    expect(findAdministrator([porto], '  porto seguro ')).toBe(porto)
    expect(findAdministrator([porto], 'Embracon')).toBeNull()
    expect(findAdministrator([porto], '')).toBeNull()
  })
})
