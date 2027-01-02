"""The room that a boxed tool lives in. It starts empty, and holds only what is laid down in it."""

from __future__ import annotations

import contextlib
import ctypes
import os
import platform
import struct
from collections.abc import Iterable
from pathlib import Path

from . import seal
from .powers import is_inside

# Each room has its own, and the list calls both /tmp.
TEMPORARY = ("/tmp", "/var/tmp")
# For the mount system calls.
READ_ONLY, NO_SETUID, NO_DEVICES, REMOUNT, BIND, RECURSIVE, DETACH = 1, 2, 4, 32, 4096, 16384, 2
MOUNT_SETATTR, OPEN_WITHOUT, AT_FDCWD, AT_RECURSIVE, NO_LINKS = 442, 437, -100, 0x8000, 4
libc = ctypes.CDLL(None, use_errno=True)


class BoxError(Exception):
    pass


def mount(source: str, place: str, kind: str = "", flags: int = 0, data: str = "") -> None:
    texts = [os.fsencode(x) for x in (source, place, kind)]
    seal.check(libc.mount(*texts, flags, data.encode()))


def _set_read_only(place: str, more: int = NO_SETUID | NO_DEVICES) -> None:
    """With every mount below it."""
    change = struct.pack("QQQQ", READ_ONLY | more, 0, 0, 0)
    seal.call(MOUNT_SETATTR, AT_FDCWD, os.fsencode(place), AT_RECURSIVE, change, len(change))


def steps(path: str) -> tuple[list[tuple[str, str]], str]:
    """The links on the way to a path, and where it ends up."""
    links: list[tuple[str, str]] = []
    at, rest = "/", [x for x in path.split("/") if x]
    while rest:
        step = rest.pop(0)
        if step in (".", ".."):
            at = os.path.dirname(at) if step == ".." else at
            continue
        near = os.path.join(at, step)
        if os.path.islink(near) and len(links) < 40:
            to = os.readlink(near)
            links.append((near, to))
            rest = [x for x in to.split("/") if x] + rest
            at = "/" if to.startswith("/") else at
        else:
            at = near
    return links, at


class Room:
    """An empty root folder, in which only what is laid down exists."""

    def __init__(self, folder: str) -> None:
        self.top = folder
        os.mkdir(folder)
        mount("tmpfs", folder, "tmpfs", NO_SETUID | NO_DEVICES, "mode=0755")
        for name in os.listdir("/"):  # /bin is often a link to /usr/bin.
            if os.path.islink(f"/{name}"):
                os.symlink(os.readlink(f"/{name}"), f"{folder}/{name}")

    def bind(self, source: str, place: str, read_only: bool = True, device: bool = False) -> None:
        target = self.top + place
        if os.path.isdir(source):
            os.makedirs(target, exist_ok=True)
        elif not os.path.exists(target):
            os.makedirs(os.path.dirname(target), exist_ok=True)
            Path(target).touch()
        # If a tool that runs at this moment puts a link in the way, this fails.
        how = struct.pack("QQQ", os.O_PATH | os.O_CLOEXEC, 0, NO_LINKS)
        handle = seal.call(OPEN_WITHOUT, AT_FDCWD, os.fsencode(source), how, len(how))
        mount(f"/proc/self/fd/{handle}", target, "", BIND | RECURSIVE)
        os.close(handle)
        if read_only:
            _set_read_only(target, 0 if device else NO_SETUID | NO_DEVICES)

    def lay(self, links: dict[str, str], ends: dict[str, bool]) -> None:
        """Show files and folders at these real places, writable where it says so, and the links
        that lead to them."""
        done: dict[str, bool] = {}
        for end, changes in sorted(ends.items(), key=lambda x: len(x[0])):
            around = max((x for x in done if is_inside(end, x)), key=len, default=None)
            if around is None or (changes and not done[around]):
                self.bind(end, end, read_only=not changes)
                done[end] = changes
        self._add_links(links)

    def add_empty(self, folders: Iterable[str], ends: Iterable[str]) -> None:
        """Folders that programs expect, without what is in them. Never below a place that is laid
        down, because that would make them for real."""
        for folder in folders:
            links, end = steps(folder)
            if not any(is_inside(end, x) for x in ends):
                self._add_links(dict(links))
                os.makedirs(self.top + end, exist_ok=True)

    def _add_links(self, links: dict[str, str]) -> None:
        for place, to in links.items():
            target = self.top + place
            if not os.path.lexists(target):
                os.makedirs(os.path.dirname(target), exist_ok=True)
                os.symlink(to, target)

    def furnish(self, home: str) -> None:
        """What every program expects: /proc, /dev, /tmp and a home."""
        for folder in ("/run", "/dev", *TEMPORARY):
            os.makedirs(self.top + folder, exist_ok=True)
        for folder in TEMPORARY:
            mount("tmpfs", self.top + folder, "tmpfs", NO_SETUID | NO_DEVICES, "mode=1777")
        links, end = steps(home)
        os.makedirs(self.top + end, exist_ok=True)
        self._add_links(dict(links))
        self.bind("/proc", "/proc", read_only=False)
        for part in ("sys", "sysrq-trigger", "irq", "bus", "fs"):
            if os.path.exists(f"/proc/{part}"):
                self.bind(f"/proc/{part}", f"/proc/{part}")
        for part in ("kcore", "keys", "key-users", "timer_list", "sched_debug", "latency_stats"):
            if os.path.exists(f"/proc/{part}"):
                mount("/dev/null", f"{self.top}/proc/{part}", "", BIND)
        dev = f"{self.top}/dev"
        mount("tmpfs", dev, "tmpfs", NO_SETUID, "mode=0755")
        for name in ("null", "zero", "full", "random", "urandom", "tty"):
            # A device can be written to on a read-only mount, and this protects its mode.
            self.bind(f"/dev/{name}", f"/dev/{name}", device=True)
        for folder in ("pts", "shm"):
            os.mkdir(f"{dev}/{folder}")
        mount("devpts", f"{dev}/pts", "devpts", NO_SETUID, "newinstance,ptmxmode=0666")
        mount("tmpfs", f"{dev}/shm", "tmpfs", NO_SETUID | NO_DEVICES, "mode=1777")
        for name, to in (("ptmx", "pts/ptmx"), ("fd", "/proc/self/fd"), ("stdin", "fd/0")):
            os.symlink(to, f"{dev}/{name}")
        for name, to in (("stdout", "fd/1"), ("stderr", "fd/2")):
            os.symlink(to, f"{dev}/{name}")

    def enter(self) -> None:
        """From here on, nothing else exists."""
        for place in ("", "/dev"):  # Only these two themselves, not what is mounted below them.
            flags = REMOUNT | BIND | READ_ONLY | NO_SETUID | (0 if place else NO_DEVICES)
            mount("", self.top + place, "", flags)
        os.chdir(self.top)
        seal.call(seal.CALLS[platform.machine()]["pivot_root"], b".", b".")
        seal.check(libc.umount2(b".", DETACH))
        os.chdir("/")


def answer_names_here(room: Room, out: str) -> None:
    """Names are answered in the box. Your own list of them stays outside."""
    for name, text in (
        ("resolv.conf", "nameserver 127.0.0.1\n"),
        ("hosts", "127.0.0.1 localhost\n::1 localhost\n"),
    ):
        source = f"{out}/{name}"
        Path(source).write_text(text)
        end = steps(f"/etc/{name}")[1]
        # Where there is nothing to cover and no way to add it, programs ask this machine anyway.
        there = os.path.exists(room.top + end)
        with contextlib.nullcontext() if there else contextlib.suppress(OSError):
            room.bind(source, end)
