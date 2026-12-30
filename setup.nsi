; Bleaktify-Setup.exe: unpacks into the mod's home folder (with its own Node) and opens the installer page.
Unicode true
Name "Bleaktify"
OutFile "Bleaktify-Setup.exe"
RequestExecutionLevel user
SilentInstall silent
SetCompressor /SOLID lzma
InstallDir "$APPDATA\SpotifyMod"

Section
  SetOutPath "$INSTDIR"
  ; A running updater keeps node.exe locked; keep the old copy in that case.
  SetOverwrite try
  File "stage\node.exe"
  SetOverwrite on
  File /r /x node.exe "stage\Bleaktify\*"
  ExecShell "open" "$INSTDIR\node.exe" '"$INSTDIR\installer\server.js"' SW_HIDE
SectionEnd
