param(
  [int]$Page = 2,
  [int]$PerForum = 15,
  [string]$OutputPath = ''
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$forums = [ordered]@{
  'Security and communications' = 'alarms-cctv-telephones'
  'Appliances' = 'appliances'
  'Audio visual' = 'audio-visual'
  'Building regulations and planning' = 'building-regs-planning'
  'Building' = 'building'
  'Decorating' = 'decorating'
  'DIY disasters' = 'diy-disasters'
  'Electrics' = 'electrics'
  'Floors stairs and lofts' = 'floors-stairs-lofts'
  'Garden' = 'garden'
  'General DIY' = 'general-diy'
  'Hardware' = 'hardware'
  'Home automation' = 'home-automation'
  'Plastering and rendering' = 'plastering-rendering'
  'Plumbing and heating' = 'plumbing'
  'Roofing and guttering' = 'roofing-guttering'
  'Tiling' = 'tiling'
  'Tools and materials' = 'tools-materials'
  'Windows and doors' = 'windows-doors'
  'Woodwork' = 'woodwork'
}

$results = foreach ($entry in $forums.GetEnumerator()) {
  $indexUrl = "https://www.diynot.com/diy/forums/$($entry.Value)/page-$Page"
  $response = Invoke-WebRequest -Uri $indexUrl -Headers @{'User-Agent'='Mozilla/5.0 Here4HomesResearch'}
  $seen = @{}
  $canonicalLinks = foreach ($link in $response.Links) {
    $href = [string]$link.href
    if ($href -match '^/diy/threads/([a-z0-9-]+)\.(\d+)/$' -and -not $seen.ContainsKey($href)) {
      $seen[$href] = $true
      [pscustomobject]@{
        Category = $entry.Key
        Forum = $entry.Value
        Page = $Page
        Theme = ($Matches[1] -replace '-', ' ')
        SourceUrl = "https://www.diynot.com$href"
      }
    }
  }
  $canonicalLinks | Select-Object -First $PerForum
  Start-Sleep -Milliseconds 250
}

$json = $results | ConvertTo-Json -Depth 4
if ($OutputPath) {
  [System.IO.File]::WriteAllText((Join-Path (Get-Location) $OutputPath), $json, [System.Text.UTF8Encoding]::new($false))
  Write-Output "Wrote $($results.Count) public topic links to $OutputPath"
} else {
  $json
}
