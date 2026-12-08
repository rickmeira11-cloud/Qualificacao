#!/usr/bin/env bash
# Teste de fumaça da API com curl. Uso:
#   BASE="https://<PROJECT_REF>.supabase.co/functions/v1/api-leads/v1" MIRA_ID="<client_id>" MIRA_SECRET="<client_secret>" bash docs/api/smoke.sh
# Opcional: MIRA_OUTRA_ID / MIRA_OUTRA_SECRET (credencial de OUTRA empresa) para provar o isolamento.
set -u
: "${BASE:?defina BASE}"; : "${MIRA_ID:?defina MIRA_ID}"; : "${MIRA_SECRET:?defina MIRA_SECRET}"
AUTH=(-u "$MIRA_ID:$MIRA_SECRET"); fail=0
chk() { if [ "$2" = "$3" ]; then echo "ok    $1 ($3)"; else echo "FALHA $1 (esperado $2, veio $3)"; fail=1; fi; }
code() { curl -s -o /tmp/mira_resp.json -w '%{http_code}' "$@"; }

chk "sem credencial = 401"            401 "$(code "$BASE/leads")"
chk "secret errado = 401"             401 "$(code -u "$MIRA_ID:errado" "$BASE/leads")"
chk "GET /leads"                      200 "$(code "${AUTH[@]}" "$BASE/leads?por_pagina=5")"
chk "POST /leads inválido = 422"      422 "$(code "${AUTH[@]}" -H 'Content-Type: application/json' -d '{"status":"X"}' "$BASE/leads")"
chk "POST /leads"                     201 "$(code "${AUTH[@]}" -H 'Content-Type: application/json' -d '{"empresa":"Teste API (apagar)","canal":"Site","criterios":{"perfil":2,"complexidade":2,"dor":2,"momento":2,"decisor":2,"investimento":2,"maturidade":2,"porte":2}}' "$BASE/leads")"
ID=$(sed -n 's/.*"id":"\([0-9a-f-]\{36\}\)".*/\1/p' /tmp/mira_resp.json | head -1); echo "      lead criado: $ID"
chk "GET /leads/{id}"                 200 "$(code "${AUTH[@]}" "$BASE/leads/$ID")"
grep -q '"classificacao":"A"' /tmp/mira_resp.json && echo "ok    classificação A calculada" || { echo "FALHA classificação"; fail=1; }
chk "PATCH /leads/{id}"               200 "$(code "${AUTH[@]}" -X PATCH -H 'Content-Type: application/json' -d '{"status":"Em andamento","ids_externos":{"teste":"1"}}' "$BASE/leads/$ID")"
chk "PATCH perdida sem motivo = 422"  422 "$(code "${AUTH[@]}" -X PATCH -H 'Content-Type: application/json' -d '{"status":"Perdida"}' "$BASE/leads/$ID")"
chk "GET /webhooks"                   200 "$(code "${AUTH[@]}" "$BASE/webhooks")"
if [ -n "${MIRA_OUTRA_ID:-}" ]; then
  chk "ISOLAMENTO: outra empresa não vê o lead" 404 "$(code -u "$MIRA_OUTRA_ID:${MIRA_OUTRA_SECRET:?}" "$BASE/leads/$ID")"
fi
echo "Lembrete: apague o lead de teste no app (Histórico) se não quiser mantê-lo."
exit $fail
