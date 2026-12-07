// Tests: ResendMailSender — payload e erro da API do Resend.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { ResendMailSender, buildResendPayload } from '@sylocrm/infrastructure'

const MAIL = {
  fromName: 'Ana Souza via SyloCRM',
  to: ['cadastro@porto.com.br'],
  cc: ['ana@outlook.com'],
  replyTo: 'ana@outlook.com',
  subject: 'Ficha de adesão — Maria',
  text: 'Segue a ficha.',
  attachments: [{ filename: 'rg.jpg', contentType: 'image/jpeg', data: Buffer.from('abc') }],
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('buildResendPayload', () => {
  it('uses the verified address with the sender name, reply-to, copy and base64 files', () => {
    expect(buildResendPayload('fichas@sylocrm.com.br', MAIL)).toEqual({
      from: 'Ana Souza via SyloCRM <fichas@sylocrm.com.br>',
      to: ['cadastro@porto.com.br'],
      cc: ['ana@outlook.com'],
      reply_to: 'ana@outlook.com',
      subject: 'Ficha de adesão — Maria',
      text: 'Segue a ficha.',
      attachments: [{ filename: 'rg.jpg', content: 'YWJj', content_type: 'image/jpeg' }],
    })
  })

  it('leaves out empty copy, reply-to and attachments', () => {
    const payload = buildResendPayload('fichas@sylocrm.com.br', {
      ...MAIL,
      cc: [],
      replyTo: null,
      attachments: [],
    })
    expect(payload).not.toHaveProperty('cc')
    expect(payload).not.toHaveProperty('reply_to')
    expect(payload).not.toHaveProperty('attachments')
  })
})

describe('ResendMailSender.send', () => {
  it('posts with the API key and throws with the reason when Resend refuses', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response('{"message":"The sylocrm.com.br domain is not verified"}', { status: 403 }),
      )
    vi.stubGlobal('fetch', fetchMock)
    const sender = new ResendMailSender({ apiKey: 're_test', fromAddress: 'fichas@sylocrm.com.br' })
    await expect(sender.send(MAIL)).rejects.toThrow('not verified')
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.resend.com/emails')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer re_test')
  })

  it('resolves when Resend accepts', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"id":"1"}', { status: 200 })))
    const sender = new ResendMailSender({ apiKey: 're_test', fromAddress: 'fichas@sylocrm.com.br' })
    await expect(sender.send(MAIL)).resolves.toBeUndefined()
  })
})
