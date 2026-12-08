# Teste de fumaça da API no Windows (PowerShell, sem instalar nada além do curl.exe que já vem no Windows 10/11).
# Uso: abra o PowerShell, cole o conteúdo deste arquivo e responda às perguntas (o secret não aparece na tela).
$BASE = "https://aoyfuceyzjlvjnnhuloy.supabase.co/functions/v1/api-leads/v1"
$ID = Read-Host "client_id"
$sec = Read-Host "client_secret" -AsSecureString
$SECRET = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
$OID = Read-Host "client_id de OUTRA empresa (Enter para pular o teste de isolamento)"
if ($OID) { $osec = Read-Host "client_secret da outra empresa" -AsSecureString; $OSECRET = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($osec)) }
$tmp = Join-Path $env:TEMP "mira_resp.json"; $script:falhas = 0

function Chamar($metodo, $url, $usuario, $senha, $corpo) {
  $a = @("-s", "-o", $tmp, "-w", "%{http_code}", "-X", $metodo)
  if ($usuario) { $a += @("-u", "${usuario}:${senha}") }
  if ($corpo) { $f = Join-Path $env:TEMP "mira_body.json"; [IO.File]::WriteAllText($f, $corpo, (New-Object Text.UTF8Encoding $false)); $a += @("-H", "Content-Type: application/json", "--data-binary", "@$f") }
  return (& curl.exe @a $url)
}
function Checar($nome, $esperado, $obtido) {
  if ("$esperado" -eq "$obtido") { Write-Host "ok    $nome ($obtido)" -ForegroundColor Green }
  else { Write-Host "FALHA $nome (esperado $esperado, veio $obtido)" -ForegroundColor Red; $script:falhas++ }
}

Checar "sem credencial = 401"       401 (Chamar GET "$BASE/leads" $null $null $null)
Checar "secret errado = 401"        401 (Chamar GET "$BASE/leads" $ID "errado" $null)
Checar "GET /leads"                 200 (Chamar GET "$BASE/leads?por_pagina=5" $ID $SECRET $null)
Checar "POST /leads invalido = 422" 422 (Chamar POST "$BASE/leads" $ID $SECRET '{"status":"X"}')
$crit = '{"perfil":2,"complexidade":2,"dor":2,"momento":2,"decisor":2,"investimento":2,"maturidade":2,"porte":2}'
Checar "POST /leads"                201 (Chamar POST "$BASE/leads" $ID $SECRET ('{"empresa":"Teste API (apagar)","canal":"Site","criterios":' + $crit + '}'))
$txt = Get-Content $tmp -Raw
$leadId = [regex]::Match($txt, '"id":"([0-9a-f-]{36})"').Groups[1].Value
Write-Host "      lead criado: $leadId"
if ($txt -match '"classificacao":"A"') { Write-Host "ok    classificacao A calculada" -ForegroundColor Green } else { Write-Host "FALHA classificacao" -ForegroundColor Red; $script:falhas++ }
Checar "GET /leads/{id}"            200 (Chamar GET "$BASE/leads/$leadId" $ID $SECRET $null)
Checar "PATCH /leads/{id}"          200 (Chamar PATCH "$BASE/leads/$leadId" $ID $SECRET '{"status":"Em andamento","ids_externos":{"teste":"1"}}')
Checar "PATCH perdida sem motivo = 422" 422 (Chamar PATCH "$BASE/leads/$leadId" $ID $SECRET '{"status":"Perdida"}')
Checar "GET /webhooks"              200 (Chamar GET "$BASE/webhooks" $ID $SECRET $null)
if ($OID) { Checar "ISOLAMENTO: outra empresa nao ve o lead" 404 (Chamar GET "$BASE/leads/$leadId" $OID $OSECRET $null) }
Write-Host ""
if ($script:falhas -eq 0) { Write-Host "Tudo certo." -ForegroundColor Green } else { Write-Host "$($script:falhas) falha(s)." -ForegroundColor Red }
Write-Host "Apague o lead 'Teste API (apagar)' no Historico do app."
$SECRET = $null; $OSECRET = $null
