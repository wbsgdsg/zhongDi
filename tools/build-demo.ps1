[CmdletBinding()]
param(
    [string]$Creator = $env:COCOS_CREATOR,
    [switch]$DebugBuild
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$version = (Get-Content -LiteralPath "$root\package.json" -Raw | ConvertFrom-Json).creator.version
if (-not $Creator) {
    $Creator = Get-Process -Name CocosCreator -ErrorAction SilentlyContinue |
        Where-Object { $_.Path -like "*\$version\CocosCreator.exe" } |
        Select-Object -First 1 -ExpandProperty Path
}
if (-not $Creator) { $Creator = "D:\cocos\cocosEditor\Creator\$version\CocosCreator.exe" }
if (-not (Test-Path -LiteralPath $Creator -PathType Leaf)) {
    throw "Specify the path to Cocos Creator $version using -Creator <path to CocosCreator.exe>."
}

# Build a private snapshot, even when Creator already has the real project open.
$work = Join-Path $root ("temp\farm-build-" + [Guid]::NewGuid().ToString('N'))
New-Item -Path $work -ItemType Directory -Force | Out-Null
foreach ($item in 'assets','settings','package.json','tsconfig.json','build-templates') {
    $source = Join-Path $root $item
    if (Test-Path -LiteralPath $source) {
        Copy-Item -LiteralPath $source -Destination $work -Recurse
    }
}
$sceneId = (Get-Content -LiteralPath "$work\assets\Farm.scene.meta" -Raw | ConvertFrom-Json).uuid
$options = @{
    platform = 'web-mobile'
    taskName = 'Farm'
    outputName = 'web-mobile'
    buildPath = 'project://build'
    debug = [bool]$DebugBuild
    mainBundleCompressionType = 'merge_dep'
    startScene = $sceneId
    scenes = @(@{ url = 'db://assets/Farm.scene'; uuid = $sceneId })
    packages = @{ 'web-mobile' = @{ __version__ = '1.0.1'; orientation = 'landscape'; embedWebDebugger = $false } }
}
[IO.File]::WriteAllText("$work\options.json", ($options | ConvertTo-Json -Depth 6))
$log = "$work\build.log"
$errors = "$work\errors.log"
Write-Host "Building Farm.scene (Creator $version). Log: $log"
$arguments = '--project "{0}" --build "configPath={0}\options.json"' -f $work
$process = Start-Process -FilePath $Creator -ArgumentList $arguments -WindowStyle Hidden -Wait -PassThru `
    -RedirectStandardOutput $log -RedirectStandardError $errors

# Cocos Creator's CLI reports a successful build with exit code 36.
$result = "$work\build\web-mobile"
if ($process.ExitCode -notin 0,36 -or !(Test-Path -LiteralPath "$result\index.html") -or
    (Select-String -LiteralPath $errors -Pattern 'Missing class:|is missing or invalid' -Quiet)) {
    Get-Content -LiteralPath $log,$errors -Tail 15
    throw "Creator failed (exit $($process.ExitCode)). See $log and $errors."
}
$settings = Get-Content -LiteralPath "$result\src\settings.json" -Raw -Encoding UTF8 | ConvertFrom-Json
if ($settings.screen.orientation -ne 'landscape' -or $settings.launch.launchScene -ne 'db://assets/Farm.scene') {
    throw "Unexpected launch scene or screen orientation. See $log."
}
$html = [IO.File]::ReadAllText("$result\index.html")
$html = $html.Replace('<title>Cocos Creator | zhongDi</title>', '<title>芽爪农场</title>')
$html = $html.Replace('</head>', '<link rel="icon" type="image/svg+xml" href="./sprout.svg"></head>')
[IO.File]::WriteAllText("$result\index.html", $html)
Copy-Item -LiteralPath "$PSScriptRoot\sprout.svg" -Destination $result
$dest = Join-Path $root 'build\web-mobile'
New-Item -ItemType Directory -Path $dest -Force | Out-Null
Get-ChildItem -LiteralPath $result -Force | Copy-Item -Destination $dest -Recurse -Force
Write-Host "Built $dest"
Write-Host "Preview: python tools/preview.py"
