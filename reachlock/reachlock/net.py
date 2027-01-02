"""The only network a boxed tool can see.

While recording, every name resolves and a fake server answers, so nothing leaves the machine.
While holding, only the listed names resolve, and their traffic goes through a broker outside
the box that checks the list again.
"""

from __future__ import annotations

import contextlib
import ipaddress
import os
import re
import shutil
import socket
import ssl
import struct
import subprocess
import threading
import time
from collections.abc import Callable, Iterable
from pathlib import Path

from .room import BoxError

# The empty chunk that ends a request, and any headers after it.
LAST_CHUNK = re.compile(rb"\r\n0+(;[^\r\n]*)?\r\n([^\r\n]+\r\n)*\r\n$")
FAKE_REPLY = (
    "HTTP/1.1 200 OK\r\ncontent-type: application/json\r\n"
    "content-length: {}\r\nconnection: close\r\n\r\n{}"
)


def _openssl(folder: Path, *options: str, name: str, about: str) -> None:
    openssl = shutil.which("openssl", path="/usr/bin:/bin") or "openssl"
    (folder / "openssl.cnf").write_text(f"[req]\ndistinguished_name=n\n[n]\n[x]\n{about}")
    command = [openssl, "req", "-x509", "-days", "2", "-subj", f"/CN={name}"]
    command += ["-config", "openssl.cnf", "-extensions", "x", *options]
    subprocess.run(command, cwd=folder, check=True, capture_output=True)


def make_certificate(folder: Path) -> None:
    """The made-up authority behind every fake server. Nothing outside the box ever trusts it."""
    _openssl(
        folder,
        *("-newkey", "rsa:2048", "-nodes", "-keyout", "key.pem", "-out", "cert.pem"),
        name="reachlock authority",
        about="basicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign\n"
        "subjectKeyIdentifier=hash\n",
    )


def check_certificates(folder: Path) -> None:
    """OpenSSL 1 can't make the second kind, and a recording without them would be too short."""
    try:
        make_certificate(folder)
        _Certificates(folder).of("reachlock")
    except (subprocess.CalledProcessError, OSError, ssl.SSLError):
        raise BoxError("openssl 3 or newer is needed") from None


class _Certificates:
    """One for each name that a tool asks for, because most programs check the name."""

    def __init__(self, folder: Path) -> None:
        self.folder = folder
        self.made: dict[str, ssl.SSLContext] = {}
        self.lock = threading.Lock()

    def of(self, name: str) -> ssl.SSLContext:
        # Such a name goes into a settings file, so it has to be no more than a name.
        name = name.lower() if re.fullmatch(r"[A-Za-z0-9_.-]{1,200}", name) else "reachlock"
        with self.lock:
            if name not in self.made:
                _openssl(
                    self.folder,
                    *("-key", "key.pem", "-out", "one.pem", "-CA", "cert.pem", "-CAkey", "key.pem"),
                    # Another name than the authority's, or it would look like its own authority.
                    name="reachlock server",
                    about="basicConstraints=critical,CA:FALSE\nauthorityKeyIdentifier=keyid\n"
                    f"extendedKeyUsage=serverAuth\nsubjectAltName=DNS:{name}\n",
                )
                context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
                context.load_cert_chain(self.folder / "one.pem", self.folder / "key.pem")
                self.made[name] = context
            return self.made[name]

    def choose(self, connection: ssl.SSLObject, name: str | None, _: ssl.SSLContext) -> None:
        connection.context = self.of(name or "reachlock")


def _question(packet: bytes) -> tuple[str, int, int]:
    """The name, the record type and where the question ends."""
    position, labels = 12, []
    while packet[position]:
        size = packet[position]
        labels.append(packet[position + 1 : position + 1 + size].decode("latin1"))
        position += size + 1
    position += 1
    return (
        ".".join(labels).lower(),
        struct.unpack(">H", packet[position : position + 2])[0],
        (position + 4),
    )


def serve_names(address_of: Callable[[str], str | None]) -> None:
    """A tiny DNS server. A name without an address doesn't exist."""
    server = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    server.bind(("127.0.0.1", 53))
    while True:
        packet, sender = server.recvfrom(4096)
        try:
            name, kind, end = _question(packet)
        except (IndexError, struct.error):
            continue
        address = address_of(name)
        found = address is not None and kind == 1
        flags = b"\x81\x80" if address else b"\x81\x83"
        reply = packet[:2] + flags + b"\0\1" + (b"\0\1" if found else b"\0\0") + b"\0\0\0\0"
        reply += packet[12:end]
        if address and found:
            reply += b"\xc0\x0c\0\1\0\1\0\0\0\x3c\0\4" + socket.inet_aton(address)
        server.sendto(reply, sender)


def _read_request(stream: socket.socket) -> None:
    """All of it, because closing with a part unread can take the answer back."""
    data = b""
    while b"\r\n\r\n" not in data:
        more = stream.recv(65536)
        if not more:
            return
        data += more
    head, _, body = data.partition(b"\r\n\r\n")
    if b"100-continue" in head.lower():
        stream.sendall(b"HTTP/1.1 100 Continue\r\n\r\n")
    size = re.search(rb"(?i)\r\ncontent-length: *(\d+)", head)
    chunked = re.search(rb"(?i)\r\ntransfer-encoding: *chunked", head)
    while (size and len(body) < int(size[1])) or (
        chunked and not LAST_CHUNK.search(b"\r\n" + body)
    ):
        more = stream.recv(65536)
        if not more:
            return
        body = body[-4096:] + more if chunked else body + more


def _serve(server: socket.socket, handle: Callable[[socket.socket], None]) -> None:
    """Each connection in a thread of its own, and no more at once than a process can have open."""
    places = threading.Semaphore(200)

    def one(connection: socket.socket) -> None:
        try:
            with connection:
                handle(connection)
        finally:
            places.release()

    def loop() -> None:
        while True:
            places.acquire()
            try:
                connection, _ = server.accept()
                threading.Thread(target=one, args=(connection,), daemon=True).start()
            except (OSError, RuntimeError):
                places.release()
                time.sleep(0.1)

    threading.Thread(target=loop, daemon=True).start()


def _listen(address: str, port: int, handle: Callable[[socket.socket], None]) -> None:
    server = socket.socket()
    server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    server.bind((address, port))
    server.listen(256)

    _serve(server, handle)


def start_fake_internet(log: Path, folder: Path, body: str) -> Callable[[], int]:
    """Answer everything with the same body. Returns how many names were looked up so far.
    `folder` is where make_certificate was."""
    reply, count = FAKE_REPLY.format(len(body), body).encode(), [0]
    certificates = _Certificates(folder)
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(folder / "cert.pem", folder / "key.pem")
    context.sni_callback = certificates.choose
    seen = log.open("a", buffering=1)

    def address_of(name: str) -> str:
        seen.write(name + "\n")
        count[0] += 1
        return "127.0.0.1"

    def answer(connection: socket.socket, secure: bool) -> None:
        with contextlib.suppress(OSError), connection:
            connection.settimeout(5)
            stream = context.wrap_socket(connection, server_side=True) if secure else connection
            with stream:
                _read_request(stream)
                stream.sendall(reply)

    _listen("127.0.0.1", 80, lambda c: answer(c, False))
    _listen("127.0.0.1", 443, lambda c: answer(c, True))
    threading.Thread(target=serve_names, args=(address_of,), daemon=True).start()
    return lambda: count[0]


def _pour(source: socket.socket, target: socket.socket) -> None:
    with contextlib.suppress(OSError):
        while data := source.recv(65536):
            target.sendall(data)
    with contextlib.suppress(OSError):
        target.shutdown(socket.SHUT_WR)


def _join(one: socket.socket, other: socket.socket) -> None:
    with one, other:
        back = threading.Thread(target=_pour, args=(other, one), daemon=True)
        back.start()
        _pour(one, other)
        back.join()


def start_held_network(hosts: list[str], broker: str, refused: Path) -> None:
    """Inside the box: each listed host gets an address of its own, and nothing else exists."""
    addresses = {h: f"127.77.{i // 250}.{i % 250 + 1}" for i, h in enumerate(sorted(hosts))}
    log = refused.open("a", buffering=1)

    def address_of(name: str) -> str | None:
        if name not in addresses:
            log.write(name + "\n")
        return addresses.get(name)

    def carry(connection: socket.socket, host: str, port: int) -> None:
        try:
            out = socket.socket(socket.AF_UNIX)
        except OSError:  # Too many are open.
            connection.close()
            return
        try:
            out.connect(broker)
            out.sendall(f"{host} {port}\n".encode())
        except OSError:
            out.close()
            connection.close()
            return
        _join(connection, out)

    for host, address in addresses.items():
        for port in (80, 443):
            _listen(address, port, lambda c, h=host, p=port: carry(c, h, p))  # type: ignore[misc]
    threading.Thread(target=serve_names, args=(address_of,), daemon=True).start()


def _is_public(address: str) -> bool:
    one = ipaddress.ip_address(address.split("%")[0])
    if isinstance(one, ipaddress.IPv6Address):
        inner = one.ipv4_mapped
        if one in ipaddress.ip_network("64:ff9b::/96"):  # IPv4 behind a translator
            inner = ipaddress.IPv4Address(int(one) & 0xFFFFFFFF)
        if inner:
            return _is_public(str(inner))
        if one.sixtofour or one.teredo or one not in ipaddress.ip_network("2000::/3"):
            return False
    return one.is_global and not one.is_multicast


def _way_to(address: str, port: int, family: int) -> str:
    """This machine's own address on the way there. Nothing is sent."""
    with socket.socket(family, socket.SOCK_DGRAM) as probe:
        probe.connect((address, port))
        return str(probe.getsockname()[0])


def _is_near(mine: str, other: str) -> bool:
    """This machine, by its public address, or a neighbour. With IPv6, each device at home has a
    public address too, and a home gets a /48 at most."""
    one, two = (ipaddress.ip_address(x.split("%")[0]) for x in (mine, other))
    return one == two or (
        one.version == two.version == 6 and two in ipaddress.ip_network(f"{one}/48", strict=False)
    )


def _connect(host: str, port: int, private: bool) -> socket.socket:
    """Whoever owns a listed name decides where it leads, and that must not be your own network."""
    found = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    for family, *_, address in found:
        at = str(address[0])
        with contextlib.suppress(OSError):
            if private or (_is_public(at) and not _is_near(_way_to(at, port, family), at)):
                return socket.create_connection((at, port), timeout=15)
    raise OSError(f"{host} doesn't answer, or leads to a private address")


def start_broker(
    path: str,
    hosts: list[str],
    reroute: dict[str, tuple[str, int]],
    private: Iterable[str] = (),
    patience: float = 10,
) -> None:
    """Outside the box: opens the real connection, for a listed host only."""
    near = set(private)
    server = socket.socket(socket.AF_UNIX)
    server.bind(path)
    os.chmod(path, 0o600)
    server.listen(256)

    def handle(connection: socket.socket) -> None:
        connection.settimeout(patience)  # Someone who says nothing must not take a place.
        line = b""
        with contextlib.suppress(OSError):
            while not line.endswith(b"\n") and len(line) < 300 and (byte := connection.recv(1)):
                line += byte
        try:
            host, port = line.decode().split()
            if host not in hosts or port not in ("80", "443"):
                raise ValueError(host)
            if host in reroute:
                target = socket.create_connection(reroute[host], timeout=15)
            else:
                target = _connect(host, int(port), host in near)
            target.settimeout(None)
            connection.settimeout(None)
        except (ValueError, OSError):
            connection.close()
            return
        _join(connection, target)

    _serve(server, handle)
