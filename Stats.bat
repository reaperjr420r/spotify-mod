@echo off
cd /d "%~dp0"
echo Version   Downloads
gh api "repos/{owner}/{repo}/releases" --jq ".[] | [.tag_name, (.assets[0].download_count // 0)] | @tsv"
pause
