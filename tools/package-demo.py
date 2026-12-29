"""Create a portable Windows preview folder in a ZIP without shipping the editor project."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

project = Path(__file__).resolve().parents[1]
build = project / 'build' / 'web-mobile'
archive = project / 'build' / 'SproutPaw-Demo.zip'
assert (build / 'index.html').is_file(), "Run tools/build-demo.ps1 first"
with ZipFile(archive, 'w', compression=ZIP_DEFLATED, compresslevel=6) as out:
    for file in sorted(build.rglob('*')):
        if file.is_file():
            out.write(file, file.relative_to(project))
    out.write(project / 'tools' / 'preview.py', 'tools/preview.py')
    for key, flags in [('Play', ''), ('Play-LAN', ' --lan')]:
        out.writestr(key + '.cmd', '@echo off\r\ncd /d "%~dp0"\r\npython tools\\preview.py' + flags + '\r\nif errorlevel 1 pause\r\n')
    guide = (project / 'README.md').read_text(encoding='utf8')
    out.writestr('试玩说明.txt', ('芽爪农场  ·  横屏试玩包\n\n'
        '请先解压。Windows 安装 Python 3 后，双击 Play.cmd 打开本机游戏。\n'
        '如要让同一局域网里的手机访问，请只在可信网络里运行 Play-LAN.cmd。\n'
        '用手机浏览器打开命令窗口显示的局域网地址，横过手机游玩。\n'
        '按 Ctrl+C 停止服务。存档保存在当前浏览器。\n\n'
        + guide[guide.index('### 先从摆放开始'):guide.index('## 在 Creator 中微调')].replace('### ', '')).encode('utf-8-sig'))
with ZipFile(archive) as demo:
    assert demo.testzip() is None
    print(archive.name, len(demo.namelist()), "files,", archive.stat().st_size, "bytes")

