// Tests: CpfCipher — CPF criptografado (reversível) e HMAC (busca/duplicado).

import { randomBytes } from 'node:crypto'
import { CpfCipher } from '@sylocrm/infrastructure'
import { describe, expect, it } from 'vitest'

const key = () => randomBytes(32).toString('base64')
const cipher = new CpfCipher({ encryptionKey: key(), hashKey: key() })

describe('CpfCipher', () => {
  it('encrypts and decrypts back, with a fresh IV each time', () => {
    const a = cipher.encrypt('123.456.789-09')
    const b = cipher.encrypt('123.456.789-09')
    expect(a).toMatch(/^v1:/)
    expect(a).not.toContain('123')
    expect(a).not.toBe(b)
    expect(cipher.decrypt(a)).toBe('123.456.789-09')
  })

  it('refuses a tampered value', () => {
    const value = cipher.encrypt('12345678909')
    // Troca um caractere do meio por outro diferente (trocar o fim às vezes
    // não mudava nada: os bits finais do base64 podem ser só preenchimento).
    const middle = Math.floor(value.length / 2)
    const swapped = value[middle] === 'A' ? 'B' : 'A'
    const tampered = `${value.slice(0, middle)}${swapped}${value.slice(middle + 1)}`
    expect(() => cipher.decrypt(tampered)).toThrow()
  })

  it('does not open with another key', () => {
    const other = new CpfCipher({ encryptionKey: key(), hashKey: key() })
    expect(() => other.decrypt(cipher.encrypt('12345678909'))).toThrow()
  })

  it('hashes the digits only, so the mask does not matter', () => {
    expect(cipher.hash('123.456.789-09')).toBe(cipher.hash('12345678909'))
    expect(cipher.hash('123.456.789-09')).not.toBe(cipher.hash('123.456.789-10'))
    expect(cipher.hash('---')).toBeNull()
  })

  it('the hash depends on the secret key (not a plain SHA-256)', () => {
    const other = new CpfCipher({ encryptionKey: key(), hashKey: key() })
    expect(other.hash('12345678909')).not.toBe(cipher.hash('12345678909'))
  })

  it('rejects short keys', () => {
    expect(() => new CpfCipher({ encryptionKey: 'abc', hashKey: key() })).toThrow('32 bytes')
  })
})
