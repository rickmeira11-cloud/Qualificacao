---
name: verify
description: Como verificar de ponta a ponta o fallback de IA da ia-sugestao antes de confiar numa mudança nela (deploy, modo automático/rotina sem supervisão)
---

# Verify — ia-sugestao (fallback entre provedores de IA)

Por quê este skill existe: `tests/*.test.mjs` cobre formatação de prompt, parsing de
resposta e regras de negócio — mas **nenhum teste existente valida a lógica de fallback em
si** (ordem da cascata, retry, 429/Retry-After, erro não-retentável). Essa lógica só era
"testada" rodando em produção contra o Supabase real. Este skill é o procedimento pra
verificar essa parte antes de confiar numa mudança nela — não só rodar `npm test` e seguir.

Use isto antes de:
- Mudar `ORDEM_FALLBACK`, os provedores, ou a lógica de retry/timeout em `ia-fallback.ts`.
- Deixar esta função rodar em modo automático / sem supervisão direta.
- Fazer deploy de uma mudança aqui sem ter visto, de verdade, o comportamento sob falha.

## O que é verificado (e por quê não dá pra confiar só nos testes de prompt)

`supabase/functions/ia-sugestao/ia-fallback.ts` concentra toda a lógica de chamada aos
provedores (Anthropic, OpenAI, Gemini, Groq) e é independente do Supabase — por isso dá
pra testar sem subir o `Deno.serve` nem tocar em dado real de lead.
`ia-fallback.test.ts` substitui `globalThis.fetch` por um mock programável e verifica,
contra respostas simuladas dos provedores:
1. A ordem da cascata (anthropic → openai → gemini → groq) e que ela realmente cai pro
   próximo provedor quando o anterior esgota as tentativas.
2. Que Groq só é chamado como último recurso (4º nível), nunca na frente.
3. Que um erro 4xx que não seja 429 (ex.: chave inválida) **não** é repetido — cai direto
   pro próximo provedor.
4. Que um 5xx (temporário) **é** repetido no mesmo provedor antes de desistir dele.
5. Que o cabeçalho `Retry-After` de um 429 é respeitado, inclusive o caso `Retry-After: 0`.
6. Que um provedor fixo (escolhido pela empresa em `empresa_ia`, ou via `IA_PROVEDOR`)
   **não** cai pro fallback automático mesmo se ele falhar.
7. Que sem nenhuma `*_API_KEY` configurada, o erro agregado lista o motivo de cada provedor.
8. Que o gate de privacidade `IA_FALLBACK_EXTERNO` funciona: desligado (padrão), uma falha no
   anthropic não propaga os dados do lead pra openai/gemini/groq — a chamada simplesmente
   falha; ligado, a cascata completa funciona como antes. E que o gate não afeta um provedor
   fixo escolhido pela empresa (isso já é consentimento explícito, não a cascata automática).

## Rodar

```bash
cd supabase/functions/ia-sugestao
deno test --allow-env --no-remote ia-fallback.test.ts
```

`--no-remote` evita que o Deno tente baixar imports remotos (o sandbox/CI pode não ter
acesso a `deno.land`/`jsr.io` — por isso o teste usa só asserts locais, sem dependência
externa). Rodar também o type-check do par index.ts + ia-fallback.ts:

```bash
deno check supabase/functions/ia-sugestao/index.ts supabase/functions/ia-sugestao/ia-fallback.ts
```

E os testes de negócio existentes (não tocam na lógica de fallback, mas garantem que nada
mais quebrou):

```bash
node --test tests/*.test.mjs
```

## Ao mudar a cascata, o retry ou adicionar um provedor

1. Edite só `ia-fallback.ts` (nunca duplique a lógica de volta em `index.ts` — ele só deve
   importar de lá).
2. Adicione um `Deno.test` novo cobrindo o caso específico (ex.: um provedor a mais, uma
   nova condição de retry). Use `instalarFetchMock` do próprio arquivo de teste — ele já
   faz o roteamento por host e a contagem de chamadas.
3. Rode a suíte. Se o teste pegar um comportamento inesperado, **não ajuste o mock pra
   fazer passar sem entender por quê** — ou é um bug real (como o `esperaMs || backoff`
   tratando `Retry-After: 0` como ausente, achado ao construir este skill) ou o mock está
   simulando a resposta errada do provedor.
4. Só então rode `node --test` e `deno check` antes de considerar a mudança pronta pra PR.

## Limitação conhecida

Isto verifica a lógica de fallback, não a integração real com Supabase (leitura do lead,
RLS, `empresa_ia`) nem a resposta de verdade de cada provedor — o sandbox não tem acesso a
`api.anthropic.com`/`api.openai.com`/`googleapis.com`/`api.groq.com`, e mesmo que tivesse,
chamar de verdade custaria dinheiro e não teria nada a mais pra verificar aqui (o contrato
HTTP de cada provedor é estável e documentado). Pra validar a leitura do lead e o RLS,
ainda é preciso um teste manual (ou futuro) contra um branch/projeto de teste do Supabase.
