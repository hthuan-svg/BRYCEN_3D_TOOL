$token = $env:BRYCEN_BPO3D_TOKEN
$headers = @{
    "Authorization" = "Bearer $token"
    "Content-Type" = "application/json"
}

# Test GET with /data path (Linux container path)
$r = Invoke-WebRequest -Uri "http://192.168.249.75:8770/api/browse?path=/data" -Method GET -Headers $headers -UseBasicParsing -TimeoutSec 10
Write-Host "Status: $($r.StatusCode)"
Write-Host "Content: $($r.Content)"