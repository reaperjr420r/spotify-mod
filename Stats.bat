@echo off
cd /d "%~dp0"
echo Version   Downloads
gh api "repos/{owner}/{repo}/releases" --jq ".[] | [.tag_name, ([.assets[] | select(.name == \"Bleaktify-Setup.exe\") | .download_count] | add // 0)] | @tsv"
pause
