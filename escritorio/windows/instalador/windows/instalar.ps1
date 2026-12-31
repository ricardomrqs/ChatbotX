# Instala ou atualiza o robô do WhatsApp neste computador, com Docker Desktop.
# Pode rodar de novo: as senhas, as conversas e a configuração são mantidas.
param([switch]$TrocarSenha, [switch]$NovaPessoa, [switch]$Videos, [string]$Destino, [switch]$SemAtalhos)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$Origem = Split-Path -Parent $PSScriptRoot
# O Docker não aceita bem pastas com acento; por isso o robô mora em AppData.
if (-not $Destino) { $Destino = Join-Path $env:LOCALAPPDATA 'RoboWhatsApp' }
$Endereco = 'http://localhost:3123'
$Utf8 = New-Object System.Text.UTF8Encoding($false)
# O PowerShell do Windows põe uma marca invisível (BOM) antes do texto que manda a outro programa.
# Aqui ela é desligada e, por garantia, o "sed" a tira antes de o robô ler.
try { [Console]::InputEncoding = $Utf8 } catch { }
$Preparar = @('sh', '-c', '"LC_ALL=C sed ''1s/^\xef\xbb\xbf//'' | node node_modules/.pnpm/preparar.mjs"')

function Passo($texto) { Write-Host ''; Write-Host "> $texto" -ForegroundColor Cyan }
function Grava($arquivo, $texto) { [IO.File]::WriteAllText($arquivo, ($texto -replace "`r`n", "`n"), $Utf8) }

# Roda um programa sem que os avisos dele virem erro do PowerShell.
function Roda([string]$programa, [string[]]$argumentos, [switch]$Quieto) {
  $antes = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    if ($Quieto) { & $programa @argumentos 2>&1 | Out-Null } else { & $programa @argumentos 2>&1 | ForEach-Object { Write-Host "  $_" } }
    return $LASTEXITCODE
  } catch { return 1 } finally { $ErrorActionPreference = $antes }
}

# Roda uma parte demorada e mostra que ela continua andando.
function Roda-Demorado([string]$programa, [string[]]$argumentos) {
  $registro = Join-Path $Destino 'instalacao.log'
  $p = Start-Process $programa -ArgumentList $argumentos -WorkingDirectory $Destino -NoNewWindow -PassThru -RedirectStandardOutput $registro -RedirectStandardError "$registro.erros"
  [void]$p.Handle # sem isto, o PowerShell 5 perde o código de saída
  $inicio = Get-Date
  while (-not $p.WaitForExit(20000)) {
    Write-Host ("  trabalhando há {0:0.0} min; pode demorar, deixe esta janela aberta" -f ((Get-Date) - $inicio).TotalMinutes)
  }
  $p.WaitForExit()
  if ($p.ExitCode -ne 0) { Get-Content "$registro.erros" -Tail 15 -Encoding UTF8 | ForEach-Object { Write-Host "  $_" } }
  return $p.ExitCode
}

# Roda um comando dentro do robô, com texto UTF-8 na entrada, e devolve a saída.
function No-Robo([string[]]$comando, [string]$entrada = '') {
  $i = New-Object System.Diagnostics.ProcessStartInfo
  $i.FileName = (Get-Command docker -CommandType Application | Select-Object -First 1).Source
  $i.Arguments = (@('compose', 'exec', '-T') + $comando) -join ' '
  $i.WorkingDirectory = $Destino
  $i.UseShellExecute = $false
  $i.RedirectStandardInput = $true
  $i.RedirectStandardOutput = $true
  $i.RedirectStandardError = $true
  $i.StandardOutputEncoding = $Utf8
  $i.StandardErrorEncoding = $Utf8
  $p = [Diagnostics.Process]::Start($i)
  $erro = $p.StandardError.ReadToEndAsync()
  $bytes = $Utf8.GetBytes($entrada)
  $p.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length)
  $p.StandardInput.BaseStream.Close()
  $saida = $p.StandardOutput.ReadToEnd()
  $p.WaitForExit()
  if ($p.ExitCode -ne 0) { throw "Um passo dentro do robô falhou: $($erro.Result.Trim())" }
  return $saida
}

function Senha-Nova {
  $b = New-Object byte[] 32
  $r = [Security.Cryptography.RandomNumberGenerator]::Create()
  $r.GetBytes($b); $r.Dispose()
  return -join ($b | ForEach-Object { $_.ToString('x2') })
}

function Pede-Senha {
  while ($true) {
    $a = Read-Host 'Crie uma senha para o robô (8 letras ou mais)' -AsSecureString
    $b = Read-Host 'Digite a mesma senha de novo' -AsSecureString
    $a = (New-Object System.Net.NetworkCredential('', $a)).Password
    $b = (New-Object System.Net.NetworkCredential('', $b)).Password
    if ($a.Length -lt 8) { Write-Host 'A senha ficou curta. Vamos de novo.' -ForegroundColor Yellow; continue }
    if ($a -cne $b) { Write-Host 'As duas não ficaram iguais. Vamos de novo.' -ForegroundColor Yellow; continue }
    return $a
  }
}

function Acha-Docker {
  if (Get-Command docker -CommandType Application -ErrorAction SilentlyContinue) { return $true }
  $bin = Join-Path $env:ProgramFiles 'Docker\Docker\resources\bin'
  if (Test-Path (Join-Path $bin 'docker.exe')) { $env:Path = "$bin;$env:Path"; return $true }
  return $false
}

function Instala-Docker {
  Passo 'O robô precisa do Docker Desktop, que ainda não está neste computador'
  $pc = Get-CimInstance Win32_ComputerSystem
  $cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
  if (-not $pc.HypervisorPresent -and -not $cpu.VirtualizationFirmwareEnabled) {
    throw 'A "virtualização" está desligada na BIOS deste computador. Me mande esta mensagem no chat, que eu explico como ligar no seu modelo.'
  }
  Write-Host 'Ele é gratuito para empresas pequenas (menos de 250 pessoas e de US$ 10 milhões por ano).'
  Write-Host 'Os termos estão em https://www.docker.com/legal/docker-subscription-service-agreement'
  $ok = Read-Host 'Posso baixar e instalar agora? (cerca de 600 MB) Digite S e Enter'
  if ($ok -notmatch '^[sS]') { throw 'Sem o Docker Desktop o robô não funciona. Nada foi instalado.' }
  Write-Host 'O Windows vai pedir a sua permissão. Clique em Sim.'
  if ((Roda 'wsl.exe' @('--status') -Quieto) -ne 0) {
    Passo 'Ligando o recurso do Windows que o Docker usa (WSL)'
    Start-Process wsl.exe -ArgumentList '--install', '--no-distribution' -Verb RunAs -Wait
  }
  $exe = Join-Path ([IO.Path]::GetTempPath()) 'DockerDesktopInstaller.exe'
  Passo 'Baixando o Docker Desktop do site oficial'
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  Invoke-WebRequest -Uri 'https://desktop.docker.com/win/main/amd64/Docker%20Desktop%20Installer.exe' -OutFile $exe -UseBasicParsing
  $assinatura = Get-AuthenticodeSignature $exe
  if ($assinatura.Status -ne 'Valid' -or $assinatura.SignerCertificate.Subject -notmatch 'O="?Docker Inc') {
    throw 'O arquivo do Docker não veio com a assinatura oficial. Nada foi instalado.'
  }
  Passo 'Instalando o Docker Desktop (alguns minutos)'
  $p = Start-Process $exe -ArgumentList 'install', '--quiet' -Verb RunAs -Wait -PassThru
  if ($p.ExitCode -notin 0, 3010) { throw "A instalação do Docker Desktop terminou com o código $($p.ExitCode)." }
  Write-Host ''
  Write-Host 'Docker instalado. Agora REINICIE o computador e dê dois cliques em "Instalar robô" de novo.' -ForegroundColor Green
}

function Liga-Docker {
  if ((Roda 'docker' @('info') -Quieto) -eq 0) { return }
  Passo 'Abrindo o Docker Desktop'
  Write-Host 'Se ele mostrar os termos de uso, leia e clique em "Accept". Não precisa criar conta: use "Skip".'
  $exe = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
  if (Test-Path $exe) { Start-Process $exe }
  $limite = (Get-Date).AddMinutes(10)
  while ((Roda 'docker' @('info') -Quieto) -ne 0) {
    if ((Get-Date) -gt $limite) { throw 'O Docker Desktop não ligou em 10 minutos. Abra o Docker Desktop, veja o que ele pede e rode de novo.' }
    Start-Sleep -Seconds 5
  }
}

# A versão nova pode mudar o banco; esta cópia permite voltar à anterior.
function Guarda-Antes-De-Trocar {
  Passo 'Guardando uma cópia das conversas antes de trocar a versão'
  Push-Location $Destino
  try {
    $ligou = Roda 'docker' @('compose', 'up', '-d', '--no-recreate', '--wait', '--wait-timeout', '180', 'banco') -Quieto
    if (($ligou -ne 0) -or ((Roda 'docker' @('compose', 'run', '--rm', '--no-deps', '-T', 'copia', 'antes')) -ne 0)) {
      throw 'Não consegui guardar a cópia, então não troquei a versão: nada mudou. Me mande uma foto desta janela no chat.'
    }
  } finally { Pop-Location }
}

function Copia-Programa {
  $programa = Join-Path $Origem 'programa'
  $certo = (Get-Content (Join-Path $programa 'app.sha256') -Raw).Trim()
  $marca = Join-Path $Destino 'app.sha256'
  New-Item -ItemType Directory -Force (Join-Path $Destino 'escritorio') | Out-Null
  foreach ($f in 'Dockerfile', 'docker-compose.yml', 'Caddyfile', 'copiar.sh', 'escritorio/montar.mjs', 'escritorio/videos.mjs', 'escritorio/escritorio.json') {
    Grava (Join-Path $Destino $f) ([IO.File]::ReadAllText((Join-Path $programa $f), $Utf8))
  }
  if ((Test-Path $marca) -and ((Get-Content $marca -Raw).Trim() -eq $certo) -and (Test-Path (Join-Path $Destino 'app.tar.gz'))) { return }
  if (Test-Path (Join-Path $Destino 'conta.json')) { Guarda-Antes-De-Trocar }
  Passo 'Copiando o programa'
  $novo = Join-Path $Destino 'app.novo'
  $s = [IO.File]::Create($novo)
  try {
    foreach ($parte in Get-ChildItem (Join-Path $programa 'app.tar.gz.*') | Sort-Object Name) {
      $e = [IO.File]::OpenRead($parte.FullName)
      try { $e.CopyTo($s) } finally { $e.Dispose() }
    }
  } finally { $s.Dispose() }
  if ((Get-FileHash $novo -Algorithm SHA256).Hash -ne $certo) { throw 'Os arquivos do programa vieram incompletos. Me avise no chat, que eu envio de novo.' }
  Move-Item $novo (Join-Path $Destino 'app.tar.gz') -Force
  Grava $marca $certo
}

function Cria-Senhas($email) {
  $banco = Senha-Nova
  $arquivos = Senha-Nova
  Grava (Join-Path $Destino 'robo.env') @"
BETTER_AUTH_SECRET=$(Senha-Nova)
BETTER_AUTH_URL=$Endereco
ENCRYPTION_KEY=$(Senha-Nova)
REALTIME_BROADCAST_SECRET=$(Senha-Nova)
JAVASCRIPT_EXECUTOR_URL=http://127.0.0.1:3210
JAVASCRIPT_EXECUTOR_TOKEN=$(Senha-Nova)
DATABASE_URL=postgresql://chatbotx:$banco@banco:5432/chatbotx?schema=public
REDIS_URL=redis://fila:6379
NEXT_PUBLIC_BUILDER_URL=$Endereco
NEXT_PUBLIC_EDITION=community
PLATFORM_ADMIN_EMAIL=$email
AUTH_DISABLE_SIGNUP=true
S3_ENDPOINT=http://localhost:9100
S3_ACCESS_KEY_ID=chatbotx
S3_SECRET_ACCESS_KEY=$arquivos
S3_BUCKET=chatbotx
S3_REGION=us-west-2
NEXT_PUBLIC_INTERNAL_STORAGE_URL=$Endereco/storage/
SCHEDULER_BUCKET_RANGE=0-255
BOT_PAUSE_DAYS_AFTER_APP_REPLY=7
BOT_PAUSE_IGNORED_APP_REPLIES=Olá! Este é um aviso automático da Bessa Advocacia. Recebemos sua mensagem. Nosso atendimento é de segunda a sexta, das 9h às 11h e das 13h às 17h, e vamos responder no próximo horário.
AI_HISTORY_LOOKBACK_HOURS=12
SMTP_SERVER=smtp://localhost:25
SMTP_FROM=robo@localhost
"@
  Grava (Join-Path $Destino '.env') "SENHA_BANCO=$banco`nSENHA_ARQUIVOS=$arquivos`n"
}

function Protege-Pasta($pasta) {
  $eu = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
  if ((Roda 'icacls.exe' @($pasta, '/inheritance:r', '/grant:r', "*${eu}:(OI)(CI)F", '*S-1-5-18:(OI)(CI)F', '*S-1-5-32-544:(OI)(CI)F', '/Q') -Quieto) -ne 0) {
    Write-Host 'Aviso: não consegui restringir a pasta do robô a este usuário do Windows.' -ForegroundColor Yellow
  }
}

function Pede-Email($pergunta) {
  $lido = ''
  while ($lido -notmatch '^[^@\s"]+@[^@\s"]+\.[^@\s"]+$') { $lido = (Read-Host $pergunta).Trim().ToLower() }
  return $lido
}

function Prepara-Conta($email, $senha) {
  $pedido = @{ email = $email; nome = 'Bessa Advocacia' }
  if ($senha) { $pedido.senha = $senha }
  $saida = No-Robo (@('robo') + $Preparar) ($pedido | ConvertTo-Json -Compress)
  $linha = $saida -split "`n" | Where-Object { $_ -like 'PREPARADO *' } | Select-Object -Last 1
  if (-not $linha) { throw 'A conta não foi criada.' }
  return $linha.Substring(10) | ConvertFrom-Json
}

function Roda-No-Escritorio($conta, [string[]]$programa) {
  return No-Robo (@('-e', 'CHATBOTX_URL=http://127.0.0.1:3123', '-e', "CHATBOTX_TOKEN=$($conta.token)", 'robo', 'node') + $programa)
}

# Preparar a conta troca a chave do robô; por isso o CRM recebe a nova logo em seguida.
# Ele lê este arquivo, guarda a ligação e apaga o arquivo.
function Entrega-Ligacao($conta) {
  $crm = Join-Path (Split-Path -Parent $Origem) 'CRM Bessa Advocacia'
  if (-not (Test-Path $crm)) { return }
  $temporario = Join-Path $crm 'ligacao-robo.novo'
  Grava $temporario (@{ url = $Endereco; token = $conta.token } | ConvertTo-Json -Compress)
  Move-Item $temporario (Join-Path $crm 'ligacao-robo.json') -Force
  Write-Host '  Ligação com o CRM entregue. Ele passa a usar em alguns minutos.'
}

# O vídeo mais novo de cada pasta vai para o robô. Pasta vazia mantém o que já estava lá.
function Coloca-Videos {
  $lugares = [ordered]@{ '1 Boas-vindas' = 'boasVindas'; '2 De longe' = 'deLonge'; '3 Não é golpe' = 'naoEGolpe'; '4 Como assinar' = 'comoAssinar' }
  $pastaVideos = Join-Path $Origem 'Vídeos'
  $separados = Join-Path $Destino 'videos'
  if (Test-Path $separados) { Remove-Item $separados -Recurse -Force }
  New-Item -ItemType Directory -Force $separados | Out-Null
  try {
    $achados = 0
    foreach ($nome in $lugares.Keys) {
      $pasta = Join-Path $pastaVideos $nome
      New-Item -ItemType Directory -Force $pasta | Out-Null
      $video = Get-ChildItem -LiteralPath $pasta -File | Where-Object { $_.Extension -match '^\.(mp4|mov|m4v|webm|3gp|mkv|avi)$' } | Sort-Object LastWriteTime -Descending | Select-Object -First 1
      if (-not $video) { continue }
      Write-Host "  ${nome}: $($video.Name)"
      Copy-Item -LiteralPath $video.FullName (Join-Path $separados ($lugares[$nome] + $video.Extension.ToLower()))
      $achados++
    }
    if (-not $achados) {
      if (-not $SemAtalhos) { Start-Process $pastaVideos }
      throw 'Não achei nenhum vídeo. Coloque cada um na pasta dele, dentro de "Vídeos", e abra de novo.'
    }
    Passo 'Ligando o robô'
    if ((Roda 'docker' @('compose', 'up', '-d', '--wait', '--wait-timeout', '600') -Quieto) -ne 0) { throw 'O robô não ligou. Me mande uma foto desta janela no chat.' }
    Passo 'Ajustando os vídeos para o WhatsApp (pode levar alguns minutos)'
    if ((Roda 'docker' @('compose', 'exec', '-T', 'robo', 'rm', '-rf', '/tmp/videos') -Quieto) -ne 0) { throw 'O robô não respondeu. Rode de novo em um minuto.' }
    if ((Roda 'docker' @('compose', 'cp', 'videos', 'robo:/tmp/videos') -Quieto) -ne 0) { throw 'Não consegui copiar os vídeos para o robô.' }
    $conta = Prepara-Conta $email $null
    Entrega-Ligacao $conta
    $saida = Roda-No-Escritorio $conta @('escritorio/videos.mjs', '/tmp/videos')
    $saida -split "`n" | Where-Object { $_ -like 'VIDEO *' } | ForEach-Object { Write-Host "  $($_.Substring(6))" }
    Passo 'Colocando os vídeos nas conversas'
    [void](Roda-No-Escritorio $conta @('escritorio/montar.mjs'))
    if ($saida -notmatch 'VIDEOS_FALHAS 0') { throw 'Algum vídeo não entrou; o motivo está acima. Os outros já estão no robô.' }
  } finally { Remove-Item $separados -Recurse -Force -ErrorAction SilentlyContinue }
}

function Cria-Atalho($nome, $url) {
  $s = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) "$nome.url"))
  $s.TargetPath = $url
  $s.Save()
}

# Liga o Docker, e com ele o robô, quando o Windows abre.
function Liga-Com-O-Windows {
  $s = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath('Startup')) 'Robô do WhatsApp.lnk'))
  $s.TargetPath = (Get-Command docker -CommandType Application | Select-Object -First 1).Source
  $s.Arguments = 'desktop start'
  $s.WindowStyle = 7
  $s.Save()
}

try {
  if (-not (Acha-Docker)) { Instala-Docker; exit 0 }
  Liga-Docker
  New-Item -ItemType Directory -Force (Join-Path $Destino 'copias') | Out-Null
  $contaArquivo = Join-Path $Destino 'conta.json'
  $email = $null
  if (Test-Path $contaArquivo) { $email = ([IO.File]::ReadAllText($contaArquivo, $Utf8) | ConvertFrom-Json).email }

  if ($TrocarSenha) {
    if (-not $email) { throw 'O robô ainda não foi instalado.' }
    Set-Location $Destino
    [void](No-Robo (@('-e', 'SO_SENHA=1', 'robo') + $Preparar) (@{ email = $email; nome = ''; senha = (Pede-Senha) } | ConvertTo-Json -Compress))
    Write-Host "Senha trocada. O seu usuário é $email" -ForegroundColor Green
    exit 0
  }

  if ($NovaPessoa) {
    if (-not $email) { throw 'O robô ainda não foi instalado.' }
    Set-Location $Destino
    $nome = ''
    while (-not $nome) { $nome = (Read-Host 'Nome da pessoa, como vai aparecer nas conversas').Trim() }
    $pessoa = Pede-Email 'E-mail que ela vai usar para entrar'
    if ($pessoa -eq $email) { throw 'Esse e-mail já é o seu. Use outro para a pessoa.' }
    $saida = No-Robo (@('robo') + $Preparar) (@{ dono = $email; email = $pessoa; nome = $nome; senha = (Pede-Senha) } | ConvertTo-Json -Compress)
    if ($saida -notmatch 'PREPARADO ') { throw 'O acesso não foi criado.' }
    Write-Host "Pronto. $nome entra em $Endereco com $pessoa e a senha criada agora." -ForegroundColor Green
    exit 0
  }

  if ($Videos) {
    if (-not $email) { throw 'O robô ainda não foi instalado.' }
    if (-not (Test-Path (Join-Path $Destino 'escritorio/videos.mjs'))) { throw 'Abra primeiro "Instalar robô", para atualizar, e depois volte aqui.' }
    Set-Location $Destino
    Coloca-Videos
    Write-Host ''
    Write-Host 'Pronto. Os vídeos já entram nas próximas conversas. Veja no "Chat de teste do robô".' -ForegroundColor Green
    exit 0
  }

  $senha = $null
  if (-not $email) {
    Passo 'Seu acesso ao robô (fica só neste computador)'
    # Se uma tentativa anterior parou no meio, o e-mail já foi escolhido.
    $config = Join-Path $Destino 'robo.env'
    if ((Test-Path $config) -and ([IO.File]::ReadAllText($config, $Utf8) -match '(?m)^PLATFORM_ADMIN_EMAIL=(\S+)')) {
      $email = $Matches[1]
      Write-Host "Seu e-mail de entrada: $email"
    } else {
      $email = Pede-Email 'Qual e-mail você quer usar para entrar?'
    }
    $senha = Pede-Senha
    if (-not $SemAtalhos) { Protege-Pasta $Destino }
  }
  if (-not (Test-Path (Join-Path $Destino 'robo.env'))) { Cria-Senhas $email }
  Copia-Programa
  Set-Location $Destino

  Passo 'Baixando os programas do robô (na primeira vez são cerca de 2 GB; em internet lenta, pode passar de meia hora)'
  if ((Roda-Demorado 'docker' @('compose', 'pull', '--ignore-buildable')) -ne 0) { throw 'Não consegui baixar os programas. Confira a internet e rode de novo.' }
  Passo 'Montando o robô (na primeira vez, é a parte mais demorada)'
  if ((Roda-Demorado 'docker' @('compose', '--progress', 'plain', 'up', '-d', '--build', '--wait', '--wait-timeout', '900')) -ne 0) {
    [void](Roda 'docker' @('compose', 'logs', '--tail', '30', 'robo'))
    throw 'O robô não ligou. Me mande uma foto desta janela no chat.'
  }

  Passo 'Montando o atendimento do escritório'
  $conta = Prepara-Conta $email $senha
  Grava $contaArquivo (@{ email = $email } | ConvertTo-Json -Compress)
  [void](Roda-No-Escritorio $conta @('escritorio/montar.mjs'))
  $cabecalho = @{ Authorization = "Bearer $($conta.token)" }
  $chats = Invoke-RestMethod "$Endereco/api/v1/webchats?perPage=50" -Headers $cabecalho
  $chat = $chats.data | Where-Object { $_.name -eq 'Chat de teste' } | Select-Object -First 1
  if (-not $chat) {
    $corpo = '{"name":"Chat de teste","brandColor":"#15803d","conversationStarters":[],"persistentMenus":[]}'
    $chat = Invoke-RestMethod "$Endereco/api/v1/webchats" -Method Post -Headers $cabecalho -ContentType 'application/json' -Body $corpo
  }
  $chatUrl = "$Endereco/webchat?workspaceId=$($conta.espaco)&webchatId=$($chat.id)"

  Entrega-Ligacao $conta

  if (-not $SemAtalhos) {
    Cria-Atalho 'Robô do WhatsApp' "$Endereco/"
    Cria-Atalho 'Chat de teste do robô' $chatUrl
    Liga-Com-O-Windows
    Start-Process $chatUrl
  }
  Write-Host ''
  Write-Host 'Pronto. O robô está ligado e há dois atalhos na área de trabalho.' -ForegroundColor Green
  Write-Host "Para entrar no sistema, use $email e a senha que você criou."
  Write-Host 'O seu número do WhatsApp ainda não está ligado.'
} catch {
  Write-Host ''
  Write-Host "Não deu certo: $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
