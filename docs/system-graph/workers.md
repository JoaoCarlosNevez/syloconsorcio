# Workers (jobs em background)

Os workers rodam dentro do processo da API e são iniciados em `apps/api/src/main.ts` **depois** do `app.listen`. Todos seguem o mesmo padrão:

- `setInterval` com guarda `running`, para não empilhar ticks;
- devolvem `() => clearInterval(timer)`;
- essa função é chamada no hook `onClose`.

Não existe `apps/worker` separado.

| Worker | Intervalo | Executa | Sobe só se… |
|---|---|---|---|
| `lead-offer-expiry` | 15 s | `ProcessExpiredLeadOffersUseCase` | houver repositórios de fila, lead e membership |
| `post-sale-payments` | 1 h, com tick ao subir | `GeneratePostSalePaymentTasksUseCase` | houver o repositório de pós-venda |
| `push-notifications` | 5 s | `DispatchPushNotificationsUseCase` | VAPID estiver configurado |
| `commission-notices` | ver [comissoes.md](comissoes.md) | aviso de comissões da sexta | ver [comissoes.md](comissoes.md) |

```mermaid
flowchart LR
  M[main.ts após listen] --> W1[lead-offer-expiry] --> U1[ProcessExpiredLeadOffers] -->|claimExpiredOffers| T1[(lead_offers)]
  U1 -->|lead.offered / lead.received| N[(notifications)]
  M --> W2[post-sale-payments] --> U2[GeneratePostSalePaymentTasks] --> T2[(tasks auto_key)]
  M --> W3[push-notifications] --> U3[DispatchPushNotifications]
  N -->|pushed_at nulo| U3
  T2 -->|lembretes de prazo| U3
  M --> W4[commission-notices] --> U4[comissões]
  U4 --> N
```

## Nós

| id | kind | caminho:linha | nota |
|---|---|---|---|
| `worker:lead-offer-expiry` | worker | `apps/api/src/workers/lead-offer-expiry.ts:13` | `LEAD_OFFER_EXPIRY_INTERVAL_MS` :11 |
| `worker:push-notifications` | worker | `apps/api/src/workers/push-notifications.ts:15` | `PUSH_DISPATCH_INTERVAL_MS` :13 |
| `lib:main.ts` | lib | `apps/api/src/main.ts:161` | stoppers :161-187, `onClose` :165, starts :179-242 |

`worker:post-sale-payments` está em [pos-venda.md](pos-venda.md); `worker:commission-notices`, em [comissoes.md](comissoes.md).

## Arestas

- `lib:main.ts` → `worker:lead-offer-expiry` (triggers)
- `lib:main.ts` → `worker:post-sale-payments` (triggers)
- `lib:main.ts` → `worker:push-notifications` (triggers)
- `worker:lead-offer-expiry` → `uc:ProcessExpiredLeadOffersUseCase` (executes)
- `worker:push-notifications` → `uc:DispatchPushNotificationsUseCase` (executes)
- `uc:ProcessExpiredLeadOffersUseCase` → `port:ILeadQueueRepository` (depends)
- `uc:ProcessExpiredLeadOffersUseCase` → `port:INotificationRepository` (emits)
- `worker:post-sale-payments` → `table:tasks` (writes)

## Permissões

Os workers não checam permissão: varrem todas as organizações.

## Para mudar X, toque em…

- **Intervalo**: há uma constante exportada em cada arquivo de worker. Outra opção é passar `intervalMs` em `main.ts`.
- **Novo worker**:
  1. Crie o arquivo em `apps/api/src/workers/`, seguindo o padrão `running` + `clearInterval`.
  2. Em `main.ts`, faça o import e declare o stopper.
  3. Chame o stopper no `onClose`.
  4. Faça o start condicionado, depois do `listen`.
- **Desligar o push num ambiente**: não defina `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`.
