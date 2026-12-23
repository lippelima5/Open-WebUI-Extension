"""Gera a extensão e o ZIP de distribuição. Python 3.10+, sem dependências."""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time
import uuid
import zipfile

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "out"
ZIP = OUT / "open-webui-side-panel.zip"
# O monitor não adiciona arquivos ao pacote nem observa a própria saída.
TOKEN = hashlib.sha256(str(ROOT).encode()).hexdigest()[:12]
STATE = Path(tempfile.gettempdir()) / ("open-webui-build-" + TOKEN)
LOG = STATE.with_suffix(".log")
# A lista é explícita para não distribuir arquivos locais, mesmo quando são JSON ou JS.
PACKAGE = (
    "LICENSE", "manifest.json", "worker.js", "origem.js", "captura.js",
    "config.html", "config.js", "painel.html", "painel.js", "previa.js",
    "ponte.js", "transporte.js", "ui.css",
    "icons/16.png", "icons/32.png", "icons/48.png", "icons/128.png",
)


def snapshot():
    files = {}
    for name in PACKAGE:
        path = ROOT / name
        if path.is_symlink() or path.resolve() != path:
            raise ValueError(f"Link inesperado: {name}")
        if not path.is_file():
            raise ValueError(f"Arquivo ausente: {name}")
        files[name] = path.read_bytes()
    return files


def validate(files, tag=None):
    for name in PACKAGE:
        if not files.get(name):
            raise ValueError(f"Arquivo ausente ou vazio: {name}")
    manifest = json.loads(files["manifest.json"])
    if (not isinstance(manifest, dict) or manifest.get("manifest_version") != 3
            or not isinstance(manifest.get("icons"), dict)
            or not isinstance(manifest.get("version"), str) or not manifest["version"]):
        raise ValueError("Manifesto MV3 inválido.")
    version = manifest["version"]
    parts = version.split(".")
    if len(parts) != 3 or version == "0.0.0" or any(
        not re.fullmatch(r"0|[1-9][0-9]{0,4}", part) or int(part) > 65535 for part in parts
    ):
        raise ValueError(f"Versão inválida: {version}. Use X.Y.Z.")
    if tag is not None and tag != "v" + version:
        raise ValueError(f"Tag {tag} incompatível com manifest.json. Esperado: v{version}.")
    required = [manifest["background"]["service_worker"], manifest["options_page"],
                *manifest["icons"].values()]
    for name in required:
        if not files.get(name):
            raise ValueError(f"Arquivo ausente ou vazio: {name}")
    node = shutil.which("node")
    for name, data in files.items():
        if node and name.endswith(".js"):
            result = subprocess.run([node, "--input-type=module", "--check"], input=data,
                                    capture_output=True, cwd=ROOT)
            if result.returncode:
                raise ValueError(f"{name}: {result.stderr.decode(errors='replace')}")
    return version


def publish(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.is_file() and path.read_bytes() == data:
        return
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False, suffix=".tmp") as temp:
        temp.write(data)
    try:
        os.replace(temp.name, path)
    finally:
        Path(temp.name).unlink(missing_ok=True)


def build(files, tag=None):
    version = validate(files, tag)
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for name, data in files.items():
            info = zipfile.ZipInfo(name)
            info.create_system = 3  # Mesmos atributos de arquivo no Windows e no Linux.
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data)
    with zipfile.ZipFile(buffer) as archive:
        if any(archive.read(n) != data for n, data in files.items()):
            raise ValueError("Falha na conferência do ZIP.")
    if OUT.resolve() != OUT or OUT.is_symlink():
        raise ValueError("A saída deve ser uma pasta local.")
    for path in [ZIP, *(OUT / name for name in files)]:
        if path.is_symlink() or path.resolve() != path or path.exists() and not path.is_file():
            raise ValueError(f"Destino inválido: {path}")
    for name, data in files.items():
        publish(OUT / name, data)
    publish(ZIP, buffer.getvalue())
    print(f"{time.strftime('%H:%M:%S')}  v{version} · {len(files)} arquivos · {ZIP}", flush=True)


def active():
    try:
        return STATE.read_text() if time.time() - STATE.stat().st_mtime < 10 else None
    except FileNotFoundError:
        return None


def watch():
    if active():
        print("Monitor já ativo.")
        return
    owner = str(uuid.uuid4())
    STATE.write_text(owner)
    previous = pending = None
    try:
        while STATE.exists() and STATE.read_text() == owner:
            os.utime(STATE)
            try:
                files = snapshot()
                if files != previous and files == pending:
                    try:
                        build(files)
                    except (ValueError, KeyError, TypeError) as exc:
                        print(f"Build cancelado: {exc}", file=sys.stderr, flush=True)
                    previous = files
                pending = files
            except (OSError, ValueError, zipfile.BadZipFile) as exc:
                print(exc, file=sys.stderr, flush=True)
            time.sleep(0.45)
    except (KeyboardInterrupt, FileNotFoundError):
        pass
    finally:
        if active() == owner:
            STATE.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--tag", help="Exigir que a tag seja vX.Y.Z conforme o manifesto")
    mode.add_argument("--watch", action="store_true", help="Monitorar até Ctrl+C")
    mode.add_argument("--start", action="store_true", help="Monitorar em segundo plano")
    mode.add_argument("--stop", action="store_true", help="Parar o monitor desta pasta")
    mode.add_argument("--status", action="store_true", help="Consultar o monitor")
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    args = parser.parse_args()
    if args.start:
        if active():
            print("Monitor já ativo.")
            return
        options = ({"creationflags": subprocess.CREATE_NO_WINDOW | subprocess.CREATE_NEW_PROCESS_GROUP}
                   if os.name == "nt" else {"start_new_session": True})
        with LOG.open("wb") as stream:
            proc = subprocess.Popen([sys.executable, "-u", str(Path(__file__).resolve()), "--watch"],
                                    cwd=ROOT, stdin=subprocess.DEVNULL, stdout=stream,
                                    stderr=subprocess.STDOUT, **options)
        for _ in range(40):
            if active():
                print(f"Monitor iniciado (PID {proc.pid}). Log: {LOG}")
                return
            time.sleep(0.1)
        sys.exit(f"Não foi possível iniciar. Consulte {LOG}")
    elif args.stop:
        STATE.unlink(missing_ok=True)
        print("Parada solicitada.")
    elif args.status:
        print("Monitor ativo." if active() else "Monitor inativo.")
        if LOG.exists():
            print(LOG)
    elif args.watch:
        watch()
    else:
        try:
            build(snapshot(), args.tag)
        except (OSError, ValueError, KeyError, TypeError, zipfile.BadZipFile) as exc:
            sys.exit(f"Build cancelado: {exc}")


if __name__ == "__main__":
    main()
