$ErrorActionPreference = "Stop"
if ($args.Count) { throw "No arguments expected." }
$node = (Get-Command node.exe -CommandType Application).Source
Write-Host "Two live OpenAI calls maximum. Public sample: Cloud Tumbler. No database access."
Write-Host "Models: gpt-6-luna and gpt-5.4-mini. Max output: 1200 tokens each."
if ((Read-Host "Type LIVE to authorize paid testing, or Enter to cancel") -cne "LIVE") { return }
$secret = Read-Host "Restricted OpenAI key (hidden)" -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
try {
    [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) | & $node "$PSScriptRoot\check-copy.mjs" --live
    if ($LASTEXITCODE -ne 0) { Write-Host "Test stopped. No automatic retries." }
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
    $secret.Dispose()
}
