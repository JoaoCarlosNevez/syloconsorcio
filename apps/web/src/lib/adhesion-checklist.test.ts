import { describe, expect, it } from 'vitest'
import type { CardData } from '../data/kanban-mock'
import {
  ADHESION_FIELD_OPTIONS,
  type AdhesionForm,
  MAX_QUOTAS,
  type QuotaForm,
  adhesionFields,
  adhesionMissingFromError,
  adhesionProgress,
  adhesionText,
  buildAdhesionForm,
  documentBaseName,
  emptyQuota,
  formatPercentInput,
  formatZipCode,
  installmentTiers,
  installmentsText,
  isCommissionLocked,
  leadChanges,
  needsSpouse,
  parsePercent,
  quotaInstallmentTiers,
  withQuotaAdded,
  withQuotaRemoved,
  withTermMonths,
  withTierAdded,
  withTierChanged,
  wonBlockers,
} from './adhesion-checklist'
import { ApiError } from './api-client'

const CARD = {
  id: 'lead-01',
  name: 'Maria Souza',
  phone: '(62) 99999-0000',
  email: null,
  segment: 'Imóvel',
  valueCents: 350_000_00,
  quotaCount: 1,
  assignedUserId: 'ana',
  profession: 'Enfermeira',
  incomeCents: 8_000_00,
  maritalStatus: 'Solteiro(a)',
} as CardData

function filledQuota(overrides: Partial<QuotaForm> = {}): QuotaForm {
  return {
    ...emptyQuota(),
    administrator: 'Porto Seguro',
    assetValue: '350.000,00',
    planTable: 'Imóvel 200',
    assetType: 'Imóvel',
    paymentMethod: 'Boleto',
    termMonths: '200',
    installments: [{ from: '1', to: '200', value: '534,92' }],
    commissionPercent: '1,5',
    ...overrides,
  }
}

function filledForm(overrides: Partial<AdhesionForm> = {}): AdhesionForm {
  return {
    ...buildAdhesionForm(CARD, null, null),
    email: 'maria@email.com',
    birthplace: 'Goiânia/GO',
    address: 'Rua A, 10 — Centro, Goiânia/GO',
    zipCode: '74000-000',
    quotas: [filledQuota()],
    ...overrides,
  }
}

describe('needsSpouse', () => {
  it('asks for the spouse only when married or in a stable union', () => {
    expect(needsSpouse('Casado(a)')).toBe(true)
    expect(needsSpouse('União Estável')).toBe(true)
    expect(needsSpouse('Solteiro(a)')).toBe(false)
    expect(needsSpouse('')).toBe(false)
  })
})

describe('buildAdhesionForm', () => {
  it('suggests seller and one quota from the lead and the latest proposal', () => {
    const form = buildAdhesionForm(CARD, null, {
      tableName: 'Imóvel 200',
      downPaymentCents: 20_000_00,
    } as never)

    expect(form).toMatchObject({
      sellerUserId: 'ana',
      name: 'Maria Souza',
      profession: 'Enfermeira',
    })
    expect(form.quotas).toEqual([
      expect.objectContaining({
        assetValue: '350.000,00',
        assetType: 'Imóvel',
        planTable: 'Imóvel 200',
        downPayment: '20.000,00',
      }),
    ])
  })
})

describe('adhesionProgress', () => {
  it('counts the required items and lists the missing ones', () => {
    const progress = adhesionProgress(buildAdhesionForm(CARD, null, null))

    // 10 da venda/pessoais + 8 da cota; os anexos não contam.
    expect(progress.total).toBe(18)
    expect(progress.missing).toEqual([
      'Administradora / intermediação',
      'Tabela / plano',
      'Prazo (meses)',
      'Parcelas',
      'Forma de pagamento',
      'Comissão (%)',
      'E-mail',
      'Naturalidade',
      'Endereço',
      'CEP atualizado',
    ])
  })

  it('requires the plan fields of every quota, naming the quota', () => {
    const progress = adhesionProgress(
      filledForm({ quotas: [filledQuota(), filledQuota({ planTable: '', groupCode: '5678' })] }),
    )

    expect(progress.total).toBe(26)
    expect(progress.missing).toEqual(['Cota 2: Tabela / plano'])
  })

  it('requires the spouse for married clients', () => {
    const progress = adhesionProgress(filledForm({ maritalStatus: 'Casado(a)' }))

    expect(progress.missing).toEqual(['Cônjuge'])
  })

  it('is complete when every required item is filled', () => {
    expect(adhesionProgress(filledForm())).toMatchObject({
      done: 18,
      total: 18,
      missing: [],
    })
  })
})

describe('wonBlockers', () => {
  it('blocks when the lead has no adhesion form', () => {
    expect(wonBlockers(null)).toEqual(['Ficha de adesão'])
  })

  it('ignores the documents: a filled form can be won', () => {
    expect(wonBlockers(filledForm())).toEqual([])
  })

  it('lists missing fields and quota items, commission included', () => {
    const blockers = wonBlockers(
      filledForm({
        email: '',
        quotas: [filledQuota(), filledQuota({ commissionPercent: '', paymentMethod: '' })],
      }),
    )

    expect(blockers).toEqual(['Cota 2: Forma de pagamento', 'Cota 2: Comissão (%)', 'E-mail'])
  })

  it('treats an invalid percent as missing', () => {
    expect(wonBlockers(filledForm({ quotas: [filledQuota({ commissionPercent: '0' })] }))).toEqual([
      'Comissão (%)',
    ])
  })

  it('requires the spouse for married clients', () => {
    expect(wonBlockers(filledForm({ maritalStatus: 'União Estável' }))).toEqual(['Cônjuge'])
  })
})

describe('adhesionMissingFromError', () => {
  it('reads the missing list of ADHESION_INCOMPLETE', () => {
    const error = new ApiError(400, 'ADHESION_INCOMPLETE', 'Ficha incompleta', {
      missing: ['Nome', 'Cota 2: Comissão (%)'],
    })
    expect(adhesionMissingFromError(error)).toEqual(['Nome', 'Cota 2: Comissão (%)'])
  })

  it('returns null for other errors', () => {
    expect(adhesionMissingFromError(new ApiError(400, 'VALIDATION_ERROR', 'x'))).toBeNull()
    expect(adhesionMissingFromError(new Error('x'))).toBeNull()
  })
})

describe('adhesionFields / leadChanges', () => {
  it('converts each quota: money to cents, empty texts to null', () => {
    const fields = adhesionFields(
      filledForm({
        spouseName: 'João',
        quotas: [
          filledQuota({ prepaidInstallments: '3', installmentDueDay: '10' }),
          filledQuota({ assetValue: '150.000,00', groupCode: '5678', quotaNumber: '0123' }),
        ],
      }),
    )

    expect(fields.spouseName).toBeNull() // solteira
    expect(fields.quotas).toEqual([
      expect.objectContaining({
        assetValueCents: 350_000_00,
        assetCode: null,
        prepaidInstallments: 3,
        installmentDueDay: 10,
      }),
      expect.objectContaining({
        assetValueCents: 150_000_00,
        groupCode: '5678',
        quotaNumber: '0123',
      }),
    ])
  })

  it('updates the lead value with the sum of the quotas and the quota count', () => {
    const changes = leadChanges(
      filledForm({
        quotas: [
          filledQuota({ assetValue: '200.000,00' }),
          filledQuota({ assetValue: '150.000,00' }),
        ],
      }),
      CARD,
    )

    // 200 + 150 mil = o valor que o lead já tinha → não muda; a quantidade muda.
    expect(changes.valueCents).toBeUndefined()
    expect(changes.quotaCount).toBe(2)

    const bigger = leadChanges(
      filledForm({
        quotas: [
          filledQuota({ assetValue: '300.000,00' }),
          filledQuota({ assetValue: '150.000,00' }),
        ],
      }),
      CARD,
    )
    expect(bigger.valueCents).toBe(450_000_00)
  })

  it('changes the value only when every quota has one', () => {
    const changes = leadChanges(
      filledForm({
        quotas: [filledQuota({ assetValue: '500.000,00' }), filledQuota({ assetValue: '' })],
      }),
      CARD,
    )

    expect(changes.valueCents).toBeUndefined()
    expect(changes.quotaCount).toBe(2)
  })
})

describe('formatZipCode', () => {
  it('keeps only digits with the hyphen', () => {
    expect(formatZipCode('74000000')).toBe('74000-000')
    expect(formatZipCode('740')).toBe('740')
  })
})

describe('adhesionText', () => {
  it('lists every quota in its own block', () => {
    const text = adhesionText(
      filledForm({
        quotas: [filledQuota({ groupCode: '1234' }), filledQuota({ groupCode: '5678' })],
      }),
      { organizationName: 'Sylo', sellerName: 'Ana' },
    )

    expect(text).toContain('COTA 1 DE 2')
    expect(text).toContain('COTA 2 DE 2')
    expect(text).toContain('Grupo: 5678')
    expect(text).toContain('Representação: Sylo')
    expect(text).toContain('Vendedor: Ana')
  })
})

describe('parcelas em faixas', () => {
  it('converts tiers to the API and writes them in the ficha', () => {
    const quota = filledQuota({
      installments: [
        { from: '1', to: '12', value: '800,00' },
        { from: '13', to: '200', value: '534,92' },
      ],
    })
    expect(installmentTiers(quota.installments)).toEqual([
      { from: 1, to: 12, valueCents: 800_00 },
      { from: 13, to: 200, valueCents: 534_92 },
    ])
    const text = adhesionText(filledForm({ quotas: [quota] }), {
      organizationName: 'Sylo',
      sellerName: 'Ana',
    })
    expect(text).toContain('Prazo (meses): 200')
    expect(text).toContain('Parcelas: 1ª a 12ª: R$ 800,00 · 13ª a 200ª: R$ 534,92')
  })

  it('a fixed installment is a single tier', () => {
    expect(installmentsText([{ from: 1, to: 200, valueCents: 534_92 }])).toBe('R$ 534,92')
  })

  it('rejects gaps, overlaps and tiers without value', () => {
    expect(
      installmentTiers([
        { from: '1', to: '12', value: '800,00' },
        { from: '14', to: '200', value: '1,00' },
      ]),
    ).toBeNull()
    expect(
      installmentTiers([
        { from: '1', to: '12', value: '800,00' },
        { from: '12', to: '200', value: '1,00' },
      ]),
    ).toBeNull()
    expect(installmentTiers([{ from: '1', to: '200', value: '' }])).toBeNull()
    expect(installmentTiers([{ from: '', to: '', value: '' }])).toEqual([])
  })

  it('the last tier follows the term, and a new tier splits the rest', () => {
    const withTerm = withTermMonths(emptyQuota(), '200')
    expect(withTerm.installments).toEqual([{ from: '1', to: '200', value: '' }])
    const split = withTierAdded(withTerm)
    expect(split.installments).toEqual([
      { from: '1', to: '', value: '' },
      { from: '', to: '200', value: '' },
    ])
    const typed = withTierChanged(split, 0, 'to', '12', (raw) => raw)
    expect(typed.installments[1]?.from).toBe('13')
  })
})

describe('withQuotaAdded / withQuotaRemoved', () => {
  it('adds a quota that repeats the administrator, type, payment and due day', () => {
    const form = filledForm({ quotas: [filledQuota({ installmentDueDay: '10', groupCode: 'G1' })] })
    const next = withQuotaAdded(form)
    expect(next.quotas).toHaveLength(2)
    expect(next.quotas[1]).toEqual({
      ...emptyQuota(),
      administrator: 'Porto Seguro',
      assetType: 'Imóvel',
      paymentMethod: 'Boleto',
      installmentDueDay: '10',
      termMonths: '200',
      installments: [{ from: '1', to: '200', value: '534,92' }],
      commissionPercent: '1,5',
    })
  })

  it('stops at the quota limit', () => {
    const form = filledForm({ quotas: Array.from({ length: MAX_QUOTAS }, () => filledQuota()) })
    expect(withQuotaAdded(form)).toBe(form)
  })

  it('removes a quota but always keeps one', () => {
    const form = filledForm({
      quotas: [filledQuota({ groupCode: 'A' }), filledQuota({ groupCode: 'B' })],
    })
    expect(withQuotaRemoved(form, 0).quotas.map((q) => q.groupCode)).toEqual(['B'])
    const single = filledForm()
    expect(withQuotaRemoved(single, 0)).toBe(single)
    expect(withQuotaRemoved(form, 5)).toBe(form)
  })
})

describe('commission percent', () => {
  it('parses what the seller types and rejects out of range values', () => {
    expect(parsePercent('1,5')).toBe(1.5)
    expect(parsePercent('2.25%')).toBe(2.25)
    expect(parsePercent('1,234')).toBe(1.23)
    expect(parsePercent('')).toBeNull()
    expect(parsePercent('0')).toBeNull()
    expect(parsePercent('101')).toBeNull()
    expect(parsePercent('abc')).toBeNull()
  })

  it('masks the input to digits and one comma with two decimals', () => {
    expect(formatPercentInput('1.5')).toBe('1,5')
    expect(formatPercentInput('1,567')).toBe('1,56')
    expect(formatPercentInput(',5')).toBe('0,5')
    expect(formatPercentInput('12a3,4,5')).toBe('123,45')
  })

  it('goes to the API as a number and comes back as text', () => {
    const fields = adhesionFields(
      filledForm({ quotas: [filledQuota({ commissionPercent: '1,5' })] }),
    )
    expect(fields.quotas[0]?.commissionPercent).toBe(1.5)
    const form = buildAdhesionForm(
      CARD,
      {
        ...fields,
        quotas: [
          {
            ...(fields.quotas[0] as (typeof fields.quotas)[0]),
            commissionConfirmedAt: '2026-11-28T10:00:00Z',
          },
        ],
        leadId: 'lead-01',
        organizationId: 'org',
        updatedByUserId: null,
        createdAt: '',
        updatedAt: '',
      },
      null,
    )
    expect(form.quotas[0]?.commissionPercent).toBe('1,5')
    expect(form.quotas[0]?.commissionConfirmedAt).toBe('2026-11-28T10:00:00Z')
  })

  it('locks a confirmed commission only for who cannot manage commissions', () => {
    const confirmed = filledQuota({ commissionConfirmedAt: '2026-11-28T10:00:00Z' })
    expect(isCommissionLocked(confirmed, false)).toBe(true)
    expect(isCommissionLocked(confirmed, true)).toBe(false)
    expect(isCommissionLocked(filledQuota(), false)).toBe(false)
  })

  it('is optional and stays out of the adhesion text', () => {
    const form = filledForm({ quotas: [filledQuota({ commissionPercent: '2' })] })
    expect(adhesionProgress(form).missing).toEqual([])
    expect(adhesionText(form, { organizationName: 'Sylo', sellerName: 'Ana' })).not.toContain(
      'Comissão',
    )
  })
})

describe('documentBaseName', () => {
  it('drops the extension to suggest the attachment name', () => {
    expect(documentBaseName('RG frente.pdf')).toBe('RG frente')
    expect(documentBaseName('comprovante.luz.jpeg')).toBe('comprovante.luz')
    expect(documentBaseName('.env')).toBe('.env')
    expect(documentBaseName('semextensao')).toBe('semextensao')
    expect(documentBaseName(`${'a'.repeat(130)}.pdf`)).toHaveLength(120)
  })
})

describe('campos escondidos no funil', () => {
  const HIDDEN = ['birthplace', 'maritalStatus', 'quota.commissionPercent', 'quota.groupCode']

  it('saem do progresso e não travam o Ganho', () => {
    const form = filledForm({
      birthplace: '',
      maritalStatus: 'Casado(a)',
      spouseName: '',
      quotas: [filledQuota({ commissionPercent: '' })],
    })

    expect(wonBlockers(form)).toEqual(['Comissão (%)', 'Naturalidade', 'Cônjuge'])
    expect(wonBlockers(form, HIDDEN)).toEqual([])
    const full = adhesionProgress(form)
    const trimmed = adhesionProgress(form, HIDDEN)
    expect(trimmed.missing).toEqual([])
    // Naturalidade, Estado civil, Cônjuge e Comissão saem do total
    expect(trimmed.total).toBe(full.total - 4)
  })

  it('saem do texto pra administradora', () => {
    const text = adhesionText(
      filledForm({ quotas: [filledQuota({ groupCode: '1234' })] }),
      { organizationName: 'Sylo', sellerName: 'Ana' },
      HIDDEN,
    )
    expect(text).not.toContain('Naturalidade')
    expect(text).not.toContain('Estado civil')
    expect(text).not.toContain('Grupo:')
    expect(text).toContain('Administradora / intermediação: Porto Seguro')
  })

  it('a lista de opções não inclui Vendedor nem Nome', () => {
    const keys = ADHESION_FIELD_OPTIONS.map((option) => option.key)
    expect(keys).not.toContain('sellerUserId')
    expect(keys).not.toContain('name')
    expect(keys).toContain('quota.commissionPercent')
  })
})

describe('valor das parcelas da ficha', () => {
  it('saves a fixed installment typed with the "até" blank, up to the term', () => {
    const quota = {
      ...emptyQuota(),
      termMonths: '200',
      installments: [{ from: '1', to: '', value: '534,92' }],
    }
    expect(quotaInstallmentTiers(quota)).toEqual([{ from: 1, to: 200, valueCents: 53492 }])
  })

  it('fills the installments from the latest proposal', () => {
    const proposal = {
      id: 'p1',
      leadId: 'l1',
      downPaymentCents: 0,
      termMonths: 200,
      tableName: null,
      installments: [
        { from: 1, to: 12, amountCents: 80000 },
        { from: 13, to: 200, amountCents: 53492 },
      ],
      createdByUserId: null,
      shareToken: null,
      viewCount: 0,
      lastViewedAt: null,
      createdAt: '2026-12-01T00:00:00Z',
    }
    const form = buildAdhesionForm(CARD, null, proposal)
    expect(form.quotas[0]?.termMonths).toBe('200')
    expect(form.quotas[0]?.installments).toEqual([
      { from: '1', to: '12', value: '800,00' },
      { from: '13', to: '200', value: '534,92' },
    ])
  })
})
