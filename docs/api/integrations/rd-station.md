# RD Station CRM

**Já implementado** na Edge Function [`rd-sync`](../../../supabase/functions/rd-sync/index.ts). Este guia descreve o que ela faz hoje (não é a API pública `/v1`: é uma integração de saída, Mira → RD Station, em um só sentido).

## Autenticação

- Token do RD Station CRM no secret **`RD_API_TOKEN`** (Supabase → Edge Functions → Secrets). Nunca no navegador nem no código.
- A função lê também `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` (injetados pelo Supabase).
- O token é enviado como parâmetro `?token=` nas chamadas a `https://crm.rdstation.com/api/v1/deals`.

```bash
supabase functions deploy rd-sync
supabase secrets set RD_API_TOKEN=<SEU_TOKEN_RD>
```

## Fluxo de sincronização

1. Na ficha do lead, o botão **Enviar ao RD CRM** chama `sb.functions.invoke('rd-sync', { body: { leadId } })` (`src/02-navegacao-modais.js`). Não há envio automático.
2. A função lê o lead no banco, monta o payload e decide:
   - **Primeiro envio** (`rd_deal_id` vazio): `POST /deals` com `deal` + `contacts`.
   - **Reenvio** (`rd_deal_id` preenchido): `PUT /deals/{rd_deal_id}` só com `deal` (evita duplicar).
3. Grava de volta na tabela `leads`: `rd_deal_id` (id da negociação) e `rd_enviado_em` (data/hora). Colunas criadas por `migration_rd_crm.sql`.

## Mapeamento de campos

| Mira (`leads`) | RD Station | Observação |
|---|---|---|
| `empresa` (ou `Lead <id>`) | `deal.name` e `deal.organization` | |
| `classificacao` | `deal.rating` | A → 5, B → 3, demais (C, I) → 1 |
| `total` | `deal.amount_total` | **É a pontuação (0–40), não o valor da oportunidade.** |
| `contato` (ou `empresa`) | `contacts[0].name` | |
| `contato_email` | `contacts[0].emails[].email` | só se preenchido |
| `contato_telefone` | `contacts[0].phones[].phone` | só se preenchido |
| — | `deal.deal_custom_fields` | enviado vazio |

## Tratamento de erro

- Falta de `RD_API_TOKEN`, `leadId` ausente ou lead inexistente: resposta `400` `{ "ok": false, "error": "…" }`.
- Erro do RD Station (status ≠ 2xx): `400` com `RD Station retornou erro (<status>): <corpo>`. O app mostra a mensagem na ficha.
- Se o RD aceitar mas a gravação de `rd_deal_id` falhar, o erro avisa (“Enviado ao RD, mas falhou salvar referência local”): reenviar pode duplicar a negociação.
- Sucesso: `{ "ok": true, "dealId": "…" }`.

## Pontos de atenção (achados na leitura do código)

- `amount_total` recebe a **pontuação**, não `valor_oportunidade`. Se a intenção for o valor da venda, é um ajuste de uma linha.
- A função usa a `service_role` e busca o lead só por `leadId`, **sem verificar a empresa de quem chamou**. No modelo multiempresa isso permite, em tese, enviar o lead de outra empresa se alguém conhecer o id. Recomenda-se checar que o lead pertence a uma empresa do usuário autenticado.
- O token vai na URL (`?token=`), que pode aparecer em logs de terceiros; se o RD aceitar, prefira cabeçalho.
