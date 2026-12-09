# Mira API (v1)

> Documentação interativa pública: **https://qualificacaosys.vercel.app/docs/api/**

API REST para integrar o Mira a CRMs e automações. Contrato completo: [`openapi.yaml`](openapi.yaml).

**Cada empresa só acessa os dados da própria empresa.** A credencial (`client_id` + `client_secret`) pertence a uma empresa e o servidor filtra tudo por ela: ler, criar ou alterar um lead de outra empresa devolve `404`.

## Base URL

```
https://<SEU_PROJECT_REF>.supabase.co/functions/v1/api-leads/v1
```

## Autenticação

Cada integração recebe um par:

- `client_id` (ex.: `mira_59cb12e4bc704acf`): identifica a credencial.
- `client_secret` (ex.: `mira_sk_…`): a senha. **Aparece uma única vez, na criação.** Guarde em cofre/variável de ambiente; nunca no código nem em commit.

Envie de uma das duas formas:

```bash
# 1) HTTP Basic (usuário = client_id, senha = client_secret)
curl -u "<SEU_CLIENT_ID>:<SEU_CLIENT_SECRET>" "$BASE/leads"

# 2) Cabeçalhos
curl -H "X-Mira-Client-Id: <SEU_CLIENT_ID>" -H "X-Mira-Client-Secret: <SEU_CLIENT_SECRET>" "$BASE/leads"
```

### Como obter as credenciais

Rode no **SQL Editor** do Supabase (ou, logado como gestor, via RPC `criar_api_key`). Substitua o id da empresa e o nome da integração:

```sql
select * from public.criar_api_key(
  (select id from public.empresas where codigo = '<CODIGO_DA_EMPRESA>'),
  'Zapier',      -- nome da integração (aparece como "vendedor" dos leads criados sem vendedor_email)
  60             -- limite de requisições por minuto (opcional, padrão 60)
);
-- devolve client_id e client_secret. Copie agora: o secret não pode ser recuperado depois.
```

Para revogar: `select public.revogar_api_key('<id da credencial em api_keys>');`. Para trocar o secret, revogue e crie outra credencial.

## Limite de requisições

Padrão de **60 por minuto por credencial**. Toda resposta autenticada traz:

| Cabeçalho | Significado |
|---|---|
| `X-RateLimit-Limit` | requisições permitidas por minuto |
| `X-RateLimit-Remaining` | quantas ainda restam na janela |
| `X-RateLimit-Reset` | fim da janela (epoch, segundos) |

Ao passar do limite: `429` com `Retry-After` (segundos). Espere e tente de novo.

## Endpoints

| Método | Rota | O que faz |
|---|---|---|
| GET | `/v1/leads` | Lista (filtros `status`, `classificacao`, `criado_de`, `criado_ate`, `atualizado_desde`, `q`; paginação `pagina`, `por_pagina` ≤ 100) |
| GET | `/v1/leads/{id}` | Detalhe, com nota de cada critério e pontuação |
| POST | `/v1/leads` | Cria lead (classificação calculada pelo servidor) |
| PATCH | `/v1/leads/{id}` | Atualiza campos (`ids_externos` é mesclado) |
| GET/POST | `/v1/webhooks` | Lista / registra webhook |
| DELETE | `/v1/webhooks/{id}` | Remove webhook |

### Pontuação e classificação

O Mira pontua 8 critérios com nota 0, 1 ou 2 e pesos (dor, decisor, investimento e porte = 3; perfil, complexidade, momento e maturidade = 2). Máximo **40**. **A** ≥ 33, **B** ≥ 23, abaixo disso **C**; qualquer flag de corte (`flag_financeiro`, `flag_aderencia`) ⇒ **C**; critério sem nota ⇒ **I** (Incompleta). Você envia as notas em `criterios`; `total` e `classificacao` não são editáveis.

### Quem é o dono do lead

Sem `vendedor_email`, o lead criado pela API fica sem dono: **só o gestor o vê** até ser reatribuído no app (Histórico → Reatribuir). Passe `vendedor_email` (membro ativo da empresa) para já nascer na carteira certa.

## Erros

Sempre neste formato:

```json
{ "error": { "code": "validacao", "message": "Dados inválidos.", "details": [{ "campo": "status", "problema": "valor inválido; use um de: ..." }] } }
```

| HTTP | `code` | Quando |
|---|---|---|
| 400 | `parametro_invalido`, `json_invalido`, `corpo_invalido` | consulta ou JSON malformado |
| 401 | `nao_autenticado`, `credencial_invalida` | sem credencial, secret errado ou revogada |
| 404 | `nao_encontrado`, `rota_inexistente` | lead/webhook inexistente **ou de outra empresa** |
| 405 | `metodo_nao_permitido` | método não suportado na rota |
| 422 | `validacao` | campo inválido ou desconhecido (lista em `details`) |
| 429 | `limite_excedido` | passou do limite por minuto |
| 500 | `erro_interno` | falha inesperada |

## Webhooks

Registre uma URL `https://` pública e receba avisos quando o lead for **criado**, **mudar de classificação** ou **mudar de status**:

```bash
curl -u "<SEU_CLIENT_ID>:<SEU_CLIENT_SECRET>" -H "Content-Type: application/json" \
  -d '{"url":"https://seu-sistema.com/hooks/mira","eventos":["lead.classificacao_alterada","lead.status_alterado"]}' "$BASE/webhooks"
# resposta traz "segredo": "whsec_…" (aparece só agora)
```

Payload:

```json
{ "lead_id": "…", "evento": "lead.classificacao_alterada", "timestamp": "2026-12-08T19:44:39Z",
  "dados": { "empresa": "Têxtil Alfa", "classificacao": "A", "classificacao_anterior": "B", "status": "Em andamento", "etapa": null, "total": 34, "vendedor": "Ana", "valor_oportunidade": null, "ids_externos": {} } }
```

**Valide a assinatura** antes de confiar no corpo. Cabeçalhos: `X-Mira-Timestamp` (segundos), `X-Mira-Signature: sha256=<hex>`, `X-Mira-Event`, `X-Mira-Delivery`. O hex é `HMAC-SHA256(segredo, timestamp + "." + corpo_bruto)`:

```js
const esperado = 'sha256=' + crypto.createHmac('sha256', SEGREDO).update(ts + '.' + corpoBruto).digest('hex');
const ok = crypto.timingSafeEqual(Buffer.from(esperado), Buffer.from(assinaturaRecebida));
// rejeite se |agora - ts| > 5 min (replay)
```

Responda `2xx` em até 8 s. Falhas são reenviadas após 1, 5, 15, 60 e 240 min (6 tentativas). A entrega usa fila + `pg_cron` a cada minuto, então o aviso chega em até ~1 min. Não existe ordem garantida entre eventos: use `timestamp`.

## Publicar (uma vez)

1. SQL Editor: rodar [`migration_api_keys.sql`](../../migration_api_keys.sql).
2. `supabase functions deploy api-leads --no-verify-jwt` (a autenticação é por client_id/secret, não por JWT do Supabase).
3. Webhooks: `supabase secrets set CRON_SECRET=<valor>` e rodar [`migration_api_webhooks_cron.sql`](../../migration_api_webhooks_cron.sql) trocando `<PROJECT_REF>` e `<CRON_SECRET>`.
4. Criar a credencial (acima) e testar com [`smoke.sh`](smoke.sh).

## Guias de integração

[RD Station CRM](integrations/rd-station.md) · [HubSpot](integrations/hubspot.md) · [Pipedrive](integrations/pipedrive.md) · [Zapier / Make](integrations/zapier-make.md)
