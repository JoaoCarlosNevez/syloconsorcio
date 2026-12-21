// CpfCipher — protege o CPF do cliente no banco (LGPD).
//
// Duas formas, cada uma com a sua chave (no .env da API, nunca no banco):
//   - encrypt/decrypt: AES-256-GCM. É o que permite mostrar o CPF na ficha.
//     Formato: "v1:<iv>.<tag>.<texto cifrado>" (base64url). O "v1" é a versão
//     da chave — dá pra trocar de chave no futuro sem perder os antigos.
//   - hash: HMAC-SHA256 dos dígitos. Serve pra achar o mesmo CPF (duplicado,
//     busca) sem abrir o original. Hash puro (SHA-256) não serve: só existem
//     ~1 bilhão de CPFs e dá pra testar todos em minutos; com a chave secreta,
//     não.

import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto'

const VERSION = 'v1'
const IV_BYTES = 12

export interface CpfCipherKeys {
  /** 32 bytes em base64 (ex.: `openssl rand -base64 32`). */
  encryptionKey: string
  /** Chave do HMAC, em base64 (32 bytes ou mais). */
  hashKey: string
}

function decodeKey(value: string, name: string): Buffer {
  const key = Buffer.from(value, 'base64')
  if (key.length < 32) {
    throw new Error(`${name} precisa ter 32 bytes em base64 (openssl rand -base64 32).`)
  }
  return key
}

/** Só os dígitos do CPF (o hash não pode depender da máscara). */
export function cpfDigits(cpf: string): string {
  return cpf.replace(/\D/g, '')
}

export class CpfCipher {
  private readonly encryptionKey: Buffer
  private readonly hashKey: Buffer

  constructor(keys: CpfCipherKeys) {
    this.encryptionKey = decodeKey(keys.encryptionKey, 'CPF_ENCRYPTION_KEY').subarray(0, 32)
    this.hashKey = decodeKey(keys.hashKey, 'CPF_HASH_KEY')
  }

  encrypt(cpf: string): string {
    const iv = randomBytes(IV_BYTES)
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey, iv)
    const encrypted = Buffer.concat([cipher.update(cpf, 'utf8'), cipher.final()])
    const tag = cipher.getAuthTag()
    return `${VERSION}:${[iv, tag, encrypted].map((part) => part.toString('base64url')).join('.')}`
  }

  decrypt(payload: string): string {
    const [version, body] = payload.split(':', 2)
    if (version !== VERSION || !body) throw new Error('CPF criptografado em formato desconhecido.')
    const [iv, tag, encrypted] = body.split('.').map((part) => Buffer.from(part, 'base64url'))
    if (!iv || !tag || !encrypted) throw new Error('CPF criptografado incompleto.')
    const decipher = createDecipheriv('aes-256-gcm', this.encryptionKey, iv)
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8')
  }

  /** HMAC dos dígitos; null quando não sobra dígito nenhum. */
  hash(cpf: string): string | null {
    const digits = cpfDigits(cpf)
    if (!digits) return null
    return `${VERSION}:${createHmac('sha256', this.hashKey).update(digits).digest('base64url')}`
  }
}
