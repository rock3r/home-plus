#!/usr/bin/env python3
"""Build a Home+ IPK whose service runs on webOS 4's Node 0.12.

This takes the upstream IPK (pinned to v0.30.0 by default), transpiles the service with
Babel to ES5 for Node 0.12, adds tools/legacy-c9/polyfills.js and a current CA root bundle,
and repacks the IPK. The native launcher and QML are left untouched.

Usage: python3 tools/legacy-c9/build.py [--ipk PATH] [--ca PATH] [--out PATH]
"""
from __future__ import annotations

import argparse
import hashlib
import os
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.request

VERSION = "0.30.0"
IPK_URL = (
    "https://github.com/pbalazaar/home-plus/releases/download/"
    f"v{VERSION}/com.github.pbalazaar.homeplus_{VERSION}_all.ipk"
)
IPK_SHA256 = "6238b78a30ad26887834ba1c294b1f056bdf35845ee71555de01c7b7f794bbc5"
CA_URL = "https://curl.se/ca/cacert.pem"
CA_SHA256 = "e356a5219f234da64b8589947e3a6f1ed9fc0906358c8d354d804bf3c0ff2f12"
CA_BUNDLE_NAME = "ca-certs.pem"
SERVICE_REL = "usr/palm/services/com.github.pbalazaar.homeplus.service"
OUT_NAME = "homeplus-0.30.0-c9-patched.ipk"

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CACHE = os.environ.get("HOMEPLUS_LEGACY_CACHE") or os.path.join(ROOT, ".cache", "legacy-c9")


def sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def fetch(url: str, dest: str, expected: str) -> str:
    if os.path.isfile(dest) and sha256(dest) == expected:
        return dest
    print(f"fetching {url}", flush=True)
    tmp = dest + ".tmp"
    req = urllib.request.Request(url, headers={"User-Agent": "home-plus-legacy-c9"})
    with urllib.request.urlopen(req, timeout=120) as r, open(tmp, "wb") as f:
        shutil.copyfileobj(r, f)
    actual = sha256(tmp)
    if actual != expected:
        os.unlink(tmp)
        raise SystemExit(f"sha256 mismatch for {url}: got {actual}, expected {expected}")
    os.replace(tmp, dest)
    return dest


def ensure_babel() -> str:
    babel = os.path.join(HERE, "node_modules", ".bin", "babel")
    stamp = os.path.join(HERE, "node_modules", ".package-lock.json")
    lock = os.path.join(HERE, "package-lock.json")
    if not os.path.isfile(babel) or not os.path.isfile(stamp) or os.path.getmtime(stamp) < os.path.getmtime(lock):
        print("installing Babel toolchain (npm ci)", flush=True)
        subprocess.run(
            ["npm", "ci", "--no-audit", "--no-fund"],
            cwd=HERE,
            check=True,
        )
    if not os.path.isfile(babel):
        raise SystemExit("Babel CLI not found after npm ci")
    return babel


def read_ar(path: str) -> list[tuple[str, bytes]]:
    data = open(path, "rb").read()
    if not data.startswith(b"!<arch>\n"):
        raise SystemExit(f"{path}: not an ar archive")
    members: list[tuple[str, bytes]] = []
    pos = 8
    while pos + 60 <= len(data):
        hdr = data[pos : pos + 60]
        pos += 60
        name = hdr[:16].decode("ascii", "replace").strip().rstrip("/")
        size = int(hdr[48:58].decode("ascii").strip())
        members.append((name, data[pos : pos + size]))
        pos += size + (size % 2)
    return members


def write_ar(path: str, members: list[tuple[str, bytes]]) -> None:
    def member(name: str, data: bytes) -> bytes:
        header = (
            name.ljust(16)
            + str(int(time.time())).ljust(12)
            + "0".ljust(6)
            + "0".ljust(6)
            + "100644".ljust(8)
            + str(len(data)).ljust(10)
            + "`\n"
        )
        assert len(header) == 60
        out = header.encode("ascii") + data
        if len(data) % 2:
            out += b"\n"
        return out

    with open(path, "wb") as f:
        f.write(b"!<arch>\n")
        for name, data in members:
            f.write(member(name, data))


def extract_tar_gz(path: str, dest: str) -> None:
    os.makedirs(dest, exist_ok=True)
    with tarfile.open(path, "r:gz") as tf:
        for m in tf.getmembers():
            name = os.path.normpath(m.name)
            if name.startswith("..") or os.path.isabs(name):
                raise SystemExit(f"refusing archive member {m.name!r}")
            target = os.path.join(dest, name)
            mode = m.mode & 0o777
            if m.isdir():
                os.makedirs(target, mode=mode, exist_ok=True)
                os.chmod(target, mode)
            elif m.isfile():
                os.makedirs(os.path.dirname(target), exist_ok=True)
                with tf.extractfile(m) as src, open(target, "wb") as out:
                    shutil.copyfileobj(src, out)
                os.chmod(target, mode)
                os.utime(target, (m.mtime, m.mtime))
            elif m.issym():
                os.makedirs(os.path.dirname(target), exist_ok=True)
                if os.path.lexists(target):
                    os.unlink(target)
                os.symlink(m.linkname, target)
            elif m.islnk():
                os.makedirs(os.path.dirname(target), exist_ok=True)
                if os.path.lexists(target):
                    os.unlink(target)
                os.link(os.path.join(dest, os.path.normpath(m.linkname)), target)
            else:
                raise SystemExit(f"unsupported tar member type: {m.name}")


def make_tar_gz(data_dir: str, out_path: str) -> None:
    """Same shape as upstream's data.tar.gz: paths without a leading './'."""
    with tarfile.open(out_path, "w:gz", format=tarfile.GNU_FORMAT) as tf:
        for root, dirs, files in os.walk(data_dir):
            dirs.sort()
            files.sort()
            rel = os.path.relpath(root, data_dir)
            if rel != ".":
                st = os.stat(root)
                ti = tarfile.TarInfo(rel + "/")
                ti.type = tarfile.DIRTYPE
                ti.mode = st.st_mode & 0o777
                ti.mtime = int(st.st_mtime)
                ti.uid = ti.gid = 0
                tf.addfile(ti)
            for name in files:
                full = os.path.join(root, name)
                arc = name if rel == "." else os.path.join(rel, name)
                st = os.lstat(full)
                ti = tarfile.TarInfo(arc)
                ti.mode = st.st_mode & 0o777
                ti.mtime = int(st.st_mtime)
                ti.uid = ti.gid = 0
                if os.path.islink(full):
                    ti.type = tarfile.SYMTYPE
                    ti.linkname = os.readlink(full)
                    tf.addfile(ti)
                else:
                    ti.size = st.st_size
                    with open(full, "rb") as f:
                        tf.addfile(ti, f)


def build(ipk: str, ca: str, out: str, native: str | None = None) -> None:
    babel = ensure_babel()
    with tempfile.TemporaryDirectory(prefix="homeplus-c9-") as work:
        members = read_ar(ipk)
        by_name = dict(members)
        for needed in ("debian-binary", "control.tar.gz", "data.tar.gz"):
            if needed not in by_name:
                raise SystemExit(f"{ipk}: missing {needed}")
        data_tgz = os.path.join(work, "data.tar.gz")
        with open(data_tgz, "wb") as f:
            f.write(by_name["data.tar.gz"])
        data_dir = os.path.join(work, "data")
        extract_tar_gz(data_tgz, data_dir)

        svc = os.path.join(data_dir, SERVICE_REL)
        if not os.path.isdir(svc):
            raise SystemExit(f"service directory not found in IPK: {SERVICE_REL}")
        if native:
            app_dir = os.path.join(data_dir, "usr/palm/applications/com.github.pbalazaar.homeplus")
            shutil.copyfile(native, os.path.join(app_dir, "homeplus"))
            os.chmod(os.path.join(app_dir, "homeplus"), 0o755)
            print(f"native launcher: {native}")
        # Use this fork's service sources (webOS 4/Node 0.12 compatibility tweaks), then transpile.
        repo_svc = os.path.join(ROOT, "service")
        for name in sorted(os.listdir(repo_svc)):
            if name.endswith(".js"):
                shutil.copyfile(os.path.join(repo_svc, name), os.path.join(svc, name))
                os.chmod(os.path.join(svc, name), 0o644)
        es5 = os.path.join(work, "es5")
        os.makedirs(es5)
        cfg = os.path.join(HERE, "babel.config.json")
        subprocess.run(
            [babel, svc, "--out-dir", es5, "--config-file", cfg],
            cwd=HERE,
            check=True,
            stdout=subprocess.DEVNULL,
        )
        for name in sorted(os.listdir(es5)):
            if name.endswith(".js"):
                shutil.copyfile(os.path.join(es5, name), os.path.join(svc, name))
                os.chmod(os.path.join(svc, name), 0o644)
        shutil.copyfile(os.path.join(HERE, "polyfills.js"), os.path.join(svc, "polyfills.js"))
        os.chmod(os.path.join(svc, "polyfills.js"), 0o644)
        shutil.copyfile(ca, os.path.join(svc, CA_BUNDLE_NAME))
        os.chmod(os.path.join(svc, CA_BUNDLE_NAME), 0o644)

        service_js = os.path.join(svc, "service.js")
        with open(service_js, "r", encoding="utf-8") as f:
            source = f.read()
        marker = "require('./polyfills');"
        if not source.startswith(marker):
            with open(service_js, "w", encoding="utf-8") as f:
                f.write(marker + "\n" + source)

        new_data = os.path.join(work, "new-data.tar.gz")
        make_tar_gz(data_dir, new_data)
        with open(new_data, "rb") as f:
            new_data_bytes = f.read()
        out_members = []
        for name, data in members:
            if name == "data.tar.gz":
                out_members.append((name, new_data_bytes))
            else:
                out_members.append((name, data))
        os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
        write_ar(out, out_members)
    print(f"wrote {out} ({os.path.getsize(out)} bytes)")
    print(f"sha256 {sha256(out)}")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--ipk", help="use this upstream IPK instead of downloading v0.30.0")
    ap.add_argument("--ca", help="use this PEM CA bundle instead of the pinned one")
    ap.add_argument("--out", default=os.path.join(ROOT, "build", "legacy-c9", OUT_NAME))
    ap.add_argument("--native", help="patched native launcher binary (default: native/build/webos/homeplus if built)")
    args = ap.parse_args()
    os.makedirs(CACHE, exist_ok=True)
    if args.ipk:
        ipk = os.path.abspath(args.ipk)
    else:
        ipk = fetch(IPK_URL, os.path.join(CACHE, f"home-plus-{VERSION}.ipk"), IPK_SHA256)
    if args.ca:
        ca = os.path.abspath(args.ca)
    else:
        ca = fetch(CA_URL, os.path.join(CACHE, "cacert.pem"), CA_SHA256)
    native = os.path.abspath(args.native) if args.native else None
    if not native:
        candidate = os.path.join(ROOT, "native", "build", "webos", "homeplus")
        if os.path.isfile(candidate):
            native = candidate
    build(ipk, ca, os.path.abspath(args.out), native)


if __name__ == "__main__":
    main()
