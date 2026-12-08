# Zapier / Make (qualquer ferramenta que fale HTTP)

Não há conector específico: o Mira expõe **webhooks** (gatilho) e **endpoints REST** (ação). Isso cobre qualquer destino que o Zapier ou o Make alcancem, incluindo [HubSpot](hubspot.md) e [Pipedrive](pipedrive.md).

## Autenticação

Credenciais da sua empresa: `client_id` + `client_secret` ([README](../README.md#autenticação)). Em ambos os serviços, use o módulo **HTTP/Webhooks** com:

- *Zapier:* “Webhooks by Zapier” → Custom Request → Basic Auth (`client_id|client_secret`) ou cabeçalhos `X-Mira-Client-Id` / `X-Mira-Client-Secret`.
- *Make:* módulo “HTTP → Make a request”, “Authentication type: Basic auth” (ou cabeçalhos).

Guarde o secret na conexão/cofre da ferramenta, não em campos de texto do cenário.

## Gatilho: Mira avisa quando algo muda

1. No Zapier (*Catch Hook*) ou Make (*Custom webhook*), copie a URL `https://…` gerada.
2. Registre no Mira:

```bash
curl -u "<SEU_CLIENT_ID>:<SEU_CLIENT_SECRET>" -H "Content-Type: application/json" \
  -d '{"url":"<URL_DO_ZAPIER_OU_MAKE>","eventos":["lead.classificacao_alterada","lead.status_alterado"]}' "$BASE/webhooks"
```

3. Guarde o `segredo` devolvido (aparece só uma vez) se for validar a assinatura. O Zapier/Make não valida HMAC sozinho; num passo de código compare `X-Mira-Signature` conforme o [README](../README.md#webhooks). Sem essa validação, qualquer um que descubra a URL pode forjar eventos.
4. Evento recebido: `lead_id`, `evento`, `timestamp` e `dados` (resumo do lead). Para o lead completo, faça `GET /v1/leads/{lead_id}`.

Entrega em até ~1 min, com novas tentativas se a URL falhar. A URL do Zapier/Make deve estar sempre ativa (cenário ligado).

## Ação: criar e atualizar leads no Mira

- **Criar:** `POST /v1/leads` com `empresa` (obrigatório) e o que mais tiver (contato, canal, UF, `gatilho`, `criterios`…). Use `ids_externos` para guardar o id do sistema de origem. Veja o [OpenAPI](../openapi.yaml).
- **Atualizar:** `PATCH /v1/leads/{id}` só com os campos que mudam (ex.: `status`, `etapa`, `proxima_contato`).
- **Procurar antes de criar:** `GET /v1/leads?q=<empresa>` evita duplicar.

## Tratamento de erro

- `401`: credencial errada/revogada. `422`: veja `error.details` (campo + problema). `429`: respeite `Retry-After`.
- Ative nova tentativa automática (Make: *Break/Resume*; Zapier: *Autoreplay*) e alerta por e-mail em falha repetida.
- Respeite o limite padrão de 60 req/min: em cargas em massa, use filas ou pausas entre lotes.
