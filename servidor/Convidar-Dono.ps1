# Mostra o link para criar a conta de quem cuida do servidor.
# O endereço do banco é pedido na hora, não aparece na tela e não fica guardado.
param(
    [Parameter(Mandatory)][string]$Site,
    [Parameter(Mandatory)][string]$Email
)
$ErrorActionPreference = 'Stop'
$programa = Join-Path $PSScriptRoot 'target\release\servidor.exe'
if (-not (Test-Path $programa)) { throw 'Falta compilar: cargo build --release, na pasta servidor.' }

$segredo = Read-Host 'Cole o endereço do banco das contas (começa com postgresql://)' -AsSecureString
try {
    $env:ORGANIZALIS_CONTAS = [System.Net.NetworkCredential]::new('', $segredo).Password
    $env:ORGANIZALIS_SITE = $Site
    & $programa convidar-dono $Email
} finally {
    Remove-Item Env:ORGANIZALIS_CONTAS, Env:ORGANIZALIS_SITE -ErrorAction SilentlyContinue
}
