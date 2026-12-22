// API client — wrapper de fetch para a API backend.
//
// Injeta automaticamente o Bearer token de autenticação em todas as requisições.
// Todas as chamadas à API passam por aqui — nunca fetch() direto para a API.
//
// O token é obtido da sessão Supabase ativa. Se não houver sessão,
// requisições autenticadas retornarão 401.

import { supabase } from './supabase'

/** Base da API — também exibida na documentação do webhook (Integrações).
 * Sem VITE_API_URL (ou vazio), usa o mesmo host em que o site foi aberto, na
 * porta 3001: assim o CRM aberto pelo IP da máquina (celular/outro PC na rede)
 * fala com a API dessa mesma máquina, mesmo se o IP mudar. Em produção
 * VITE_API_URL é sempre definido. */
export const API_URL =
  (import.meta.env.VITE_API_URL as string | undefined) ||
  `${window.location.protocol}//${window.location.hostname}:3001`

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    /** Corpo JSON do erro (ex: `missing` do ADHESION_INCOMPLETE). */
    public readonly body: Record<string, unknown> = {},
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

async function getAccessToken(): Promise<string | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession()
  return session?.access_token ?? null
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown
  organizationId?: string
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, organizationId, ...fetchOptions } = options

  // FormData (upload de arquivo) define seu próprio Content-Type com boundary —
  // o navegador cuida disso; nunca serializar como JSON nesse caso.
  const isFormData = body instanceof FormData

  const headers: Record<string, string> = {
    // Sem body (ex: DELETE), não declarar Content-Type: application/json —
    // o parser do Fastify rejeita corpo vazio com esse header (FST_ERR_CTP_EMPTY_JSON_BODY).
    ...(isFormData || body === undefined ? {} : { 'Content-Type': 'application/json' }),
    ...(fetchOptions.headers as Record<string, string>),
  }

  const token = await getAccessToken()
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  if (organizationId) {
    headers['X-Organization-Id'] = organizationId
  }

  const response = await fetch(`${API_URL}${path}`, {
    // Fora do cache HTTP do navegador (quem guarda é o TanStack Query): sem
    // isso o Chrome enfileira GETs pra mesma URL que só mudam de
    // X-Organization-Id — o board ADM da rede carregava uma Representação
    // por vez.
    cache: 'no-store',
    ...fetchOptions,
    headers,
    body: isFormData ? (body as FormData) : body !== undefined ? JSON.stringify(body) : undefined,
  })

  if (!response.ok) {
    const errorData = (await response.json().catch(() => ({}))) as Record<string, unknown> & {
      error?: string
      code?: string
    }
    throw new ApiError(
      response.status,
      errorData.code ?? 'UNKNOWN_ERROR',
      errorData.error ?? `Request failed with status ${String(response.status)}`,
      errorData,
    )
  }

  // 204 No Content (ex: DELETE) não tem corpo — response.json() rejeitaria.
  if (response.status === 204) {
    return undefined as T
  }

  return response.json() as Promise<T>
}

export const apiClient = {
  get: <T>(path: string, options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'GET' }),

  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'POST', body }),

  put: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'PUT', body }),

  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'PATCH', body }),

  delete: <T>(path: string, options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'DELETE' }),
}
