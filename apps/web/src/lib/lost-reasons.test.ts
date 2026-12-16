import { describe, expect, it } from 'vitest'
import { lostReasonOptions, lostReasonPayload } from './lost-reasons'

describe('lostReasonOptions', () => {
  it('lists the organization reasons with "Outro" last (once)', () => {
    expect(lostReasonOptions(['Preço', 'Outro', 'Desistiu'])).toEqual([
      'Preço',
      'Desistiu',
      'Outro',
    ])
    expect(lostReasonOptions(undefined)).toEqual(['Outro'])
  })
})

describe('lostReasonPayload', () => {
  it('sends the chosen reason from the list', () => {
    expect(lostReasonPayload({ reason: 'Preço', other: 'ignorado' })).toEqual({
      lostReason: 'Preço',
    })
  })

  it('sends "Outro" with the trimmed free text, and waits for the text', () => {
    expect(lostReasonPayload({ reason: 'Outro', other: '  Mudou de cidade ' })).toEqual({
      lostReason: 'Outro',
      lostReasonOther: 'Mudou de cidade',
    })
    expect(lostReasonPayload({ reason: 'Outro', other: '  ' })).toBeNull()
  })

  it('is null while no reason was chosen', () => {
    expect(lostReasonPayload({ reason: '', other: '' })).toBeNull()
  })
})
