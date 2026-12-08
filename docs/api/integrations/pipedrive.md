# Pipedrive

> **Status:** guia de integração usando a API do Mira. O Mira **não tem** código dedicado ao Pipedrive; use uma automação ([zapier-make.md](zapier-make.md)) ou um script seu. Confira campos e etapas no seu Pipedrive antes de ligar.

## Autenticação

- **Mira:** `client_id` + `client_secret` ([README](../README.md#autenticação)).
- **Pipedrive:** token de API pessoal (Configurações → Preferências pessoais → API) ou OAuth. Guarde no cofre da automação, nunca em código.

## Mapeamento de campos (Mira → Pipedrive)

| Mira | Pipedrive | Observação |
|---|---|---|
| `empresa` | Organization `name` e Deal `title` | |
| `contato`, `contato_email`, `contato_telefone` | Person `name`, `email`, `phone` | |
| `valor_oportunidade` | Deal `value` | |
| `classificacao`, `total` | campos personalizados do deal | crie antes (ex.: “Mira – classificação”, “Mira – pontuação”) |
| `etapa` / `status` | Deal `stage_id` / `status` (`open`, `won`, `lost`) | Ganha → `won`; Perdida/Descartada → `lost` (com `lost_reason`) |

## Fluxo de sincronização

1. **Gatilho:** webhook `lead.classificacao_alterada` ou `lead.status_alterado` do Mira, com assinatura validada.
2. A automação busca o lead completo: `GET /v1/leads/{lead_id}`.
3. Se `ids_externos.pipedrive_deal_id` existe, **atualiza**; senão **cria** Organization, Person e Deal.
4. Grava o id no Mira:

```bash
curl -u "<SEU_CLIENT_ID>:<SEU_CLIENT_SECRET>" -X PATCH -H "Content-Type: application/json" \
  -d '{"ids_externos":{"pipedrive_deal_id":"<ID_DO_DEAL>"}}' "$BASE/leads/<LEAD_ID>"
```

**Sentido inverso:** deal ganho/perdido no Pipedrive → `PATCH /v1/leads/{id}` com `status` (e `motivo_perda` quando perdida).

## Tratamento de erro

- Mira `401`/`422`/`429`: como no [README](../README.md#erros).
- Pipedrive `429` (limite) ou `5xx`: tentar de novo com espera crescente.
- Nunca reenvie “criar deal” sem antes checar `ids_externos`: é isso que evita duplicar.
