"""Serve only the Web Mobile game files. Use --lan on a trusted Wi-Fi network."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import socket
import webbrowser
from urllib.request import urlopen

class GameServer(ThreadingHTTPServer):
    request_queue_size = 128
    allow_reuse_address = False


class GameFiles(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"


def main():
    parser = argparse.ArgumentParser(description="芽爪农场 Web Mobile 预览")
    parser.add_argument("--lan", action="store_true", help="允许同局域网设备访问游戏")
    parser.add_argument("--port", type=int)
    parser.add_argument("--no-open", action="store_true")
    args = parser.parse_args()
    folder = Path(__file__).resolve().parent
    if not (folder / "index.html").exists():
        folder = folder.parent / "build" / "web-mobile"
    if not (folder / "index.html").exists():
        parser.error("请先运行 tools/build-demo.ps1 生成游戏包")
    port = args.port or (8190 if args.lan else 8189)
    local = f"http://127.0.0.1:{port}/"
    handler = partial(GameFiles, directory=str(folder))
    # Windows permits a second bind with SO_REUSEADDR. Check for the existing preview first.
    with socket.socket() as probe:
        probe.settimeout(0.5)
        if probe.connect_ex(("127.0.0.1", port)) == 0:
            with urlopen(local, timeout=2) as page:
                if "芽爪农场" not in page.read(3000).decode("utf8"):
                    parser.error("端口已被其他应用使用，请指定 --port")
            print("预览已在运行", local)
            if not args.no_open:
                webbrowser.open(local)
            return
    try:
        server = GameServer(("0.0.0.0" if args.lan else "127.0.0.1", port), handler)
    except OSError as error:
        parser.error(str(error))
    with server:
        print("本机访问", local)
        if args.lan:
            for ip in sorted(set(socket.gethostbyname_ex(socket.gethostname())[2])):
                if not ip.startswith(("127.", "169.254.")):
                    print(f"同一局域网下手机访问 http://{ip}:{port}/")
        print("按 Ctrl+C 结束预览")
        if not args.no_open:
            webbrowser.open(local)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass

if __name__ == "__main__":
    main()
