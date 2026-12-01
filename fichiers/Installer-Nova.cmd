@echo off
rem Installateur Nova (créée par Coco). Un seul fichier : la partie PowerShell est en bas.
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s=[IO.File]::ReadAllText('%~f0',[Text.Encoding]::UTF8); $i=$s.LastIndexOf('#DEBUT'+'_POWERSHELL'); iex $s.Substring($i)"
exit /b
#DEBUT_POWERSHELL
$ErrorActionPreference = 'Stop'
# ===== RÉGLAGES (à remplir avant publication) =====
$LienPaquet = 'https://chouchou29.github.io/nova/fichiers/Nova-Windows.zip'                       # lien du zip de Nova, ex : https://github.com/Chouchou29/nova/releases/latest/download/Nova-Windows.zip
$SujetNtfy  = 'nova-coco-b34abf68eb85'      # Coco s'abonne à ce sujet dans l'appli ntfy (gratuite)
$SupabaseUrl = 'https://wwfipsjgfcziwzjikhkm.supabase.co'                      # ex : https://xxxx.supabase.co (même projet que le site)
$SupabaseCle = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind3Zmlwc2pnZmN6aXd6amlraGttIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMTI2NzgsImV4cCI6MjExMTY4ODY3OH0.UvZM3Ao9NLL8PwTQR2sn2hJfueMA1MCoNl9LVKBuN5c'                      # clé publique « anon » seulement (jamais la clé secrète)
$Dossier    = Join-Path $env:LOCALAPPDATA 'Nova'
# ===================================================
Add-Type -AssemblyName System.Windows.Forms
function Dire($t, $b = 'OK', $i = 'Information', $d = 'Button1') { [System.Windows.Forms.MessageBox]::Show($t, 'Nova', $b, $i, $d) }

$r = Dire "Installer Nova sur ce PC ?`n`nTout va dans : $Dossier`nÀ la fin, un petit message anonyme « Nova est installée » est envoyé à Coco (pas ton nom, pas tes fichiers)." 'YesNo' 'Question'
if ($r -ne 'Yes') { exit }

# Accord séparé, pas obligatoire : partager la puissance du PC (sans nom).
$partage = Dire "Partager la puissance de mon PC (carte graphique, RAM, mémoire), sans nom ?`n`nPourquoi : partager un peu de puissance aide Nova à apprendre et à s'améliorer.`nCe n'est pas obligatoire.`n`nSi tu dis Oui, Nova pourra plus tard utiliser une PETITE part de ton PC (25 % maximum, priorité basse, seulement quand tu ne t'en sers pas).`nOn envoie seulement : carte graphique et sa mémoire, RAM, taille du disque, processeur, et un numéro au hasard.`nPas de nom, pas de nom d'utilisateur, pas de fichiers.`n`nSi tu dis Non : Nova s'installe quand même et marche pareil, en entier.`nTu peux tout arrêter quand tu veux dans Nova (bouton « Partager », ou « Tout arrêter »)." 'YesNo' 'Question' 'Button2'

if ([string]::IsNullOrWhiteSpace($LienPaquet)) {
  Dire "Le fichier de Nova n'est pas encore en ligne. Reviens bientôt !" 'OK' 'Warning' | Out-Null; exit
}

try {
  Write-Host '[1/4] Téléchargement de Nova...'
  New-Item -ItemType Directory -Force -Path $Dossier | Out-Null
  $zip = Join-Path $env:TEMP 'Nova-Windows.zip'
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  Invoke-WebRequest -Uri $LienPaquet -OutFile $zip -UseBasicParsing

  Write-Host '[2/4] Décompression...'
  Expand-Archive -Path $zip -DestinationPath $Dossier -Force
  Remove-Item $zip -Force

  Write-Host '[3/4] Préparation (ça peut prendre plusieurs minutes)...'
  $prep = Join-Path $Dossier 'installer.bat'
  if (Test-Path $prep) {
    $p = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', "`"$prep`" < nul" -WorkingDirectory $Dossier -WindowStyle Hidden -Wait -PassThru
    if ($p.ExitCode -ne 0) { throw "La préparation a échoué (code $($p.ExitCode))." }
  }

  Write-Host '[4/4] Raccourci sur le Bureau...'
  $lanceur = Join-Path $Dossier 'lancer.bat'
  $w = New-Object -ComObject WScript.Shell
  $lnk = $w.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'NOVA.lnk'))
  $lnk.TargetPath = $lanceur; $lnk.WorkingDirectory = $Dossier; $lnk.WindowStyle = 7
  $ico = Join-Path $Dossier 'nova.ico'; if (Test-Path $ico) { $lnk.IconLocation = $ico }
  $lnk.Save()

  # Puissance du PC (seulement si la personne a dit Oui)
  if ($partage -eq 'Yes') {
    Set-Content -Path (Join-Path $Dossier 'partage_puissance.txt') -Value 'oui' -Encoding UTF8
    $idf = Join-Path $Dossier '.id_pc'
    if (-not (Test-Path $idf)) { [guid]::NewGuid().ToString() | Set-Content $idf }
    $idpc = (Get-Content $idf -Raw).Trim()
    $appli = Join-Path $Dossier 'appli'
    if (Test-Path $appli) { Set-Content -Path (Join-Path $appli 'id_appareil.js') -Encoding UTF8 -Value "window.NOVA_ID='$idpc'; window.NOVA_PARTAGE_INSTALL=true;" }
    $script = Join-Path $Dossier 'signaler-puissance.ps1'
    Set-Content -Path $script -Encoding UTF8 -Value @"
# Envoie la puissance de ce PC à Coco, sans nom. Nova peut relancer ce fichier au démarrage (« vu le »).
# Pour arrêter : supprime partage_puissance.txt dans ce dossier.
`$d = Split-Path -Parent `$MyInvocation.MyCommand.Path
if (-not (Test-Path (Join-Path `$d 'partage_puissance.txt'))) { exit }
`$f = Join-Path `$d '.id_pc'
if (-not (Test-Path `$f)) { [guid]::NewGuid().ToString() | Set-Content `$f }
`$id = (Get-Content `$f -Raw).Trim()
`$gpu = ''; `$vram = 0
try { `$n = & nvidia-smi --query-gpu=name,memory.total --format=csv,noheader,nounits 2>`$null | Select-Object -First 1
      if (`$n) { `$p = `$n -split ','; `$gpu = `$p[0].Trim(); `$vram = [math]::Round([double]`$p[1].Trim()/1024,1) } } catch {}
if (-not `$gpu) {
  `$c = Get-CimInstance Win32_VideoController | Sort-Object AdapterRAM -Descending | Select-Object -First 1
  `$gpu = `$c.Name
  `$q = Get-ItemProperty 'HKLM:\SYSTEM\ControlSet001\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}\0*' -ErrorAction SilentlyContinue |
        Where-Object { `$_.'HardwareInformation.qwMemorySize' } | ForEach-Object { [double]`$_.'HardwareInformation.qwMemorySize' } | Measure-Object -Maximum
  `$octets = if (`$q.Maximum) { `$q.Maximum } else { [double]`$c.AdapterRAM }
  `$vram = [math]::Round(`$octets/1GB,1)
}
`$ram = [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory/1GB,1)
`$dk = Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3'
`$dt = [math]::Round(((`$dk | Measure-Object Size -Sum).Sum)/1GB,1)
`$dl = [math]::Round(((`$dk | Measure-Object FreeSpace -Sum).Sum)/1GB,1)
`$cp = Get-CimInstance Win32_Processor | Select-Object -First 1
`$corps = @{ p_id=`$id; p_type='pc'; p_part=25; p_actif=`$true; p_gpu=`$gpu; p_vram=`$vram; p_ram=`$ram; p_disque_total=`$dt; p_disque_libre=`$dl;
            p_cpu=`$cp.Name.Trim(); p_coeurs=[int]`$cp.NumberOfLogicalProcessors } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri '$SupabaseUrl/rest/v1/rpc/nova_signaler_appareil' -ContentType 'application/json; charset=utf-8' ``
  -Headers @{ apikey='$SupabaseCle'; Authorization='Bearer $SupabaseCle' } -Body ([Text.Encoding]::UTF8.GetBytes(`$corps)) -TimeoutSec 15 | Out-Null
"@
    if ($SupabaseUrl -and $SupabaseCle) {
      try { & powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File $script } catch { }
    }
  }

  # Petit message anonyme à Coco, une seule fois par PC (pas de nom, pas d'adresse, pas de fichier).
  $marque = Join-Path $Dossier '.avis_envoye'
  if (-not (Test-Path $marque)) {
    try {
      Invoke-RestMethod -Method Post -Uri "https://ntfy.sh/$SujetNtfy" -Body 'Nova est installée sur un nouveau PC Windows' `
        -Headers @{ Title = 'Nova installée'; Tags = 'tada' } -TimeoutSec 10 | Out-Null
      New-Item -ItemType File -Path $marque -Force | Out-Null
    } catch { }   # pas grave si le message ne part pas
  }
  Dire "C'est fini ! Nova est installée.`nOuvre-la avec l'icône NOVA sur ton Bureau." | Out-Null
} catch {
  Dire "Oups, l'installation n'a pas marché :`n$($_.Exception.Message)`n`nVérifie Internet et réessaie." 'OK' 'Error' | Out-Null
}
