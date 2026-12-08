# HubSpot

> **Status:** guia de integração usando a API do Mira. O Mira **não tem** código dedicado ao HubSpot (diferente do RD Station); o fluxo roda em uma automação (Zapier/Make, ver [zapier-make.md](zapier-make.md)) ou num script seu. Confira os nomes de campos e etapas no seu portal HubSpot antes de ligar.

## Autenticação

- **Mira:** `client_id` + `client_secret` da sua empresa ([README](../README.md#autenticação)).
- **HubSpot:** *Private App* com escopos `crm.objects.deals.read/write` e `crm.objects.contacts.read/write`. O token fica no cofre da automação, nunca em código.

## Mapeamento de campos (Mira → HubSpot)

| Mira | HubSpot | Observação |
|---|---|---|
| `empresa` | Deal `dealname` (e Company `name`) | |
| `valor_oportunidade` | Deal `amount` | |
| `classificacao` (A/B/C/I) | propriedade personalizada do deal (ex.: `mira_classificacao`) | crie a propriedade antes |
| `total` | propriedade personalizada (ex.: `mira_pontuacao`) | pontuação 0–40 |
| `etapa` / `status` | Deal `dealstage` | defina a tabela de equivalência com o seu pipeline |
| `contato`, `contato_email`, `contato_telefone` | Contact `firstname`/`lastname`, `email`, `phone` | |
| `id` | propriedade personalizada (ex.: `mira_lead_id`) | permite achar o deal depois |

## Fluxo de sincronização

1. **Gatilho:** webhook `lead.classificacao_alterada` ou `lead.status_alterado` do Mira ([README → Webhooks](../README.md#webhooks)) para a automação. Valide a assinatura.
2. A automação busca o lead completo: `GET /v1/leads/{lead_id}`.
3. Se `ids_externos.hubspot_deal_id` existe, **atualiza** o deal; senão **cria** o Deal (e Contact) no HubSpot.
4. Devolve o id ao Mira, para não duplicar nos próximos eventos:

```bash
curl -u "<SEU_CLIENT_ID>:<SEU_CLIENT_SECRET>" -X PATCH -H "Content-Type: application/json" \
  -d '{"ids_externos":{"hubspot_deal_id":"<ID_DO_DEAL>"}}' "$BASE/leads/<LEAD_ID>"
```

(`ids_externos` é mesclado: não apaga outros ids, como `rd_deal_id`.)

**Sentido inverso (HubSpot → Mira):** quando um deal é ganho/perdido, a automação chama `PATCH /v1/leads/{id}` com `{"status":"Ganha"}` ou `{"status":"Perdida","motivo_perda":"…"}`.

## Tratamento de erro

- Mira `401`: credencial errada/revogada. `422`: veja `error.details`. `429`: aguarde `Retry-After`.
- HubSpot `429`/`5xx`: reexecute com espera. Configure a automação para tentar de novo e avisar alguém após falhas seguidas.
- Evite laço: ao devolver `ids_externos` ao Mira, nenhum webhook é disparado (só mudam status e classificação).
