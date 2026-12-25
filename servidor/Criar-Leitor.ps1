# Cria o usuário que só lê, para o backup das contas, e copia o endereço dele.
# Rodar de novo troca a senha, e o endereço antigo para de valer.
# Nenhum dos dois endereços aparece na tela ou fica guardado.
param([string]$Site = 'https://organizalis.onrender.com')
$ErrorActionPreference = 'Stop'
$programa = Join-Path $PSScriptRoot 'target\release\servidor.exe'
if (-not (Test-Path $programa)) { throw 'Falta compilar: cargo build --release, na pasta servidor.' }
Add-Type -AssemblyName System.Windows.Forms

$segredo = Read-Host 'Cole o endereço do dono do banco das contas (começa com postgresql://)' -AsSecureString
try {
    $env:ORGANIZALIS_CONTAS = [System.Net.NetworkCredential]::new('', $segredo).Password
    $env:ORGANIZALIS_SITE = $Site
    $endereco = & $programa criar-leitor
    if ($LASTEXITCODE -ne 0) { throw 'O usuário do backup não ficou pronto. O motivo está acima.' }
} finally {
    Remove-Item Env:ORGANIZALIS_CONTAS, Env:ORGANIZALIS_SITE -ErrorAction SilentlyContinue
}

# Esta marca deixa o endereço fora do histórico da área de transferência (Windows+V).
$copia = [System.Windows.Forms.DataObject]::new()
$copia.SetText([string]$endereco)
$copia.SetData('ExcludeClipboardContentFromMonitorProcessing', [System.IO.MemoryStream]::new([byte[]](1, 0, 0, 0)))
try {
    [System.Windows.Forms.Clipboard]::SetDataObject($copia, $true, 20, 250)
} catch {
    throw 'O usuário foi criado, mas outro programa está usando a área de transferência. Rode de novo.'
}
try {
    Write-Host 'Pronto. O endereço do backup está copiado.'
    Write-Host 'No app, entre na sua conta e cole em Configurações > Dados > Backup das contas > Configurar.'
    Read-Host 'Depois de colar, aperte Enter para limpar a área de transferência' | Out-Null
} finally {
    if ([System.Windows.Forms.Clipboard]::GetText() -eq $endereco) { [System.Windows.Forms.Clipboard]::Clear() }
    Remove-Variable endereco, copia, segredo -ErrorAction SilentlyContinue
}
