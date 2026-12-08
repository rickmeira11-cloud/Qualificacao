# RD Station CRM

**Já implementado** na Edge Function [`rd-sync`](../../../supabase/functions/rd-sync/index.ts). Este guia descreve o que ela faz hoje (não é a API pública `/v1`: é uma integração de saída, Mira → RD Station, em um só sentido).

## Autenticação

- Token do RD Station CRM no secret **`RD_API_TOKEN`** (Supabase → Edge Functions → Secrets). Nunca no navegador nem no código.
- A função lê também `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` (injetados pelo Supabase).
- **Quem chama precisa estar logado:** a ficha é lida com o login de quem clicou (cabeçalho `Authorization` que o app já envia), então o RLS decide se ela pode ser enviada. A `service_role` só grava `rd_deal_id`/`rd_enviado_em` depois dessa checagem.
- O token é enviado como parâmetro `?token=` nas chamadas a `https://crm.rdstation.com/api/v1/deals`.

```bash
supabase functions deploy rd-sync
supabase secrets set RD_API_TOKEN=<SEU_TOKEN_RD>
```

## Fluxo de sincronização

1. Na ficha do lead, o botão **Enviar ao RD CRM** chama `sb.functions.invoke('rd-sync', { body: { leadId } })` (`src/02-navegacao-modais.js`). Não há envio automático.
2. A função lê o lead **com o login do usuário** (um lead de outra empresa, ou que o usuário não pode ver, resulta em “Ficha não encontrada”), monta o payload e decide:
   - **Primeiro envio** (`rd_deal_id` vazio): `POST /deals` com `deal` + `contacts`.
   - **Reenvio** (`rd_deal_id` preenchido): `PUT /deals/{rd_deal_id}` só com `deal` (evita duplicar).
3. Grava de volta na tabela `leads`: `rd_deal_id` (id da negociação) e `rd_enviado_em` (data/hora). Colunas criadas por `migration_rd_crm.sql`.

## Mapeamento de campos

| Mira (`leads`) | RD Station | Observação |
|---|---|---|
| `empresa` (ou `Lead <id>`) | `deal.name` e `deal.organization` | |
| `classificacao` | `deal.rating` | A → 5, B → 3, demais (C, I) → 1 |
| `valor_oportunidade` | `deal.amount_total` | Só enviado se > 0; sem valor, o campo é omitido (não zera o valor existente no RD). |
| `contato` (ou `empresa`) | `contacts[0].name` | |
| `contato_email` | `contacts[0].emails[].email` | só se preenchido |
| `contato_telefone` | `contacts[0].phones[].phone` | só se preenchido |
| — | `deal.deal_custom_fields` | enviado vazio |

## Tratamento de erro

- Falta de `RD_API_TOKEN`, `leadId` ausente ou lead inexistente: resposta `400` `{ "ok": false, "error": "…" }`.
- Erro do RD Station (status ≠ 2xx): `400` com `RD Station retornou erro (<status>): <corpo>`. O app mostra a mensagem na ficha.
- Se o RD aceitar mas a gravação de `rd_deal_id` falhar, o erro avisa (“Enviado ao RD, mas falhou salvar referência local”): reenviar pode duplicar a negociação.
- Sucesso: `{ "ok": true, "dealId": "…" }`.

## Pontos de atenção

- Corrigido: antes, `amount_total` recebia a pontuação (`total`) e a função lia qualquer lead pelo id usando a `service_role`, sem checar a empresa de quem chamava. Agora usa `valor_oportunidade` e respeita o RLS do usuário.
- O token do RD vai na URL (`?token=`), que pode aparecer em logs de terceiros; se o RD aceitar, prefira cabeçalho (não verificado aqui).
- A pontuação e a classificação do Mira só chegam ao RD via `rating` (A/B/C). Para enviar a pontuação, crie um campo personalizado no RD e inclua o id em `deal_custom_fields`.
