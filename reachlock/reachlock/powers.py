"""Turn a raw recording into a short list of powers that a person can read."""

from __future__ import annotations

import ipaddress
import os
import re
import shutil
import stat
import struct
from collections.abc import Iterable
from dataclasses import dataclass, field
from functools import lru_cache

# The system's libraries and public settings, which any program reads while it starts. Listing them
# would bury the lines that matter, so a held tool may always read them.
SYSTEM = (
    "/sys/devices/system",
    "/selinux",  # An old place that programs still look in.
    "/lib",
    "/lib64",
    *(f"/usr/{x}" for x in ("lib", "lib32", "lib64", "share", "local/lib", "local/share")),
    "/etc/xdg",
    "/etc/vulkan",
    "/etc/gnutls/config",
    "/etc/fonts",
    # Not /etc/ssl/private.
    *(f"/etc/ssl/{x}" for x in ("certs", "cert.pem", "openssl.cnf", "ct_log_list.cnf")),
    "/etc/ca-certificates",
    "/etc/pki/ca-trust",
    "/etc/pki/tls/certs",
    "/etc/pki/tls/openssl.cnf",
    "/etc/ld.so.cache",
    "/etc/ld.so.preload",
    "/etc/localtime",
    "/etc/locale.alias",
    "/var/cache/fontconfig",
)
# Python's own start-up files, and what every program reads to look up an address. The host itself
# is listed instead.
QUIET = re.compile(
    r"/etc/(python3[.\d]*/sitecustomize\.py|host\.conf|hosts|netsvc\.conf|nsswitch\.conf|resolv\.conf|svc\.conf|gai\.conf)$"
    # Where /etc/resolv.conf leads on many systems, and what Ubuntu's OpenSSL looks at.
    r"|/run/(systemd/resolve/(stub-)?resolv|(NetworkManager|resolvconf)/resolv)\.conf$"
    r"|/etc/ubuntu-fips$"
    r"|/usr/(local/)?(bin/)?(python3[^/]*\._pth|pyvenv\.cfg|pybuilddir\.txt)$|/run/nscd/"
)
# Who uses a computer, what it holds in memory and what its keyboard types is nobody's business.
# The rest of /proc and these parts of /sys tell a program about itself and about the processor.
PRIVATE = re.compile(r"/proc/(kcore|kmsg|keys|key-users|kallsyms|mem|sched_debug|timer_list)$")
PUBLIC = re.compile(r"/sys/(fs/cgroup|kernel/mm|devices/system)(/|$)")
UNFINISHED = re.compile(r"<(unfinished|pid changed to \d+) \.\.\.>$")
# Sometimes strace was about to write something else on that line: "7 ???(7 +++ superseded ...".
SECOND_THREAD = re.compile(
    r"^(?:\d+ +\?\?\?\()?(\d+) +\+\+\+ superseded by execve in pid (\d+) \+\+\+"
)
LINE = re.compile(r"^(\d+) +(?:<\.\.\. )?(\w+)(\(| resumed>)(.*)$")
# The folder a path starts from, when strace gives one, and the path.
PATH = re.compile(r'(?:(AT_FDCWD|\d+)(?:<((?:[^>\\]|\\.)*)>)?, )?"((?:[^"\\]|\\.)*)"')
OPENED = re.compile(r"= \d+<(/[^>]*)>$")
WRITES = re.compile(r"O_WRONLY|O_RDWR|O_CREAT|O_TRUNC")
ADDRESS = re.compile(r'inet_(?:addr\(|pton\(AF_INET6, )"([^"]+)"')
# An IPv4 address without its kind, which the kernel takes as well. Two bytes of port come first.
UNNAMED = re.compile(r'sa_family=AF_UNSPEC, sa_data="((?:[^"\\]|\\.)*)"')
SOCKET = re.compile(r'sun_path="((?:[^"\\]|\\.)+)"')
ESCAPE = re.compile(r"\\([0-7]{1,3}|x[0-9a-f]{2}|.)")
DEVICES = [f"/dev/{x}" for x in ("null", "zero", "full", "tty", "ptmx", "pts", "shm")]
ORDINARY = [*DEVICES, *(f"/dev/{x}" for x in ("random", "urandom", "stdin", "stdout", "stderr"))]
ORDINARY += ["/dev/fd"]
OPENS = {"open", "openat", "openat2", "creat"}
STARTS = {"execve", "execveat"}
FORKS = {"clone", "clone3", "fork", "vfork"}
MOVES = {"chdir", "fchdir"}
TALKS = {"connect", "sendto", "sendmsg", "sendmmsg"}
CHANGES = {"unlink", "unlinkat", "rmdir", "mkdir", "mkdirat", "truncate", "mknod", "mknodat"}
CHANGES |= {"chmod", "fchmodat", "fchmodat2", "chown", "lchown", "fchownat"}
CHANGES |= {"utime", "utimes", "futimesat", "utimensat", "setxattr", "lsetxattr", "setxattrat"}
CHANGES |= {"removexattr", "lremovexattr", "removexattrat", "bind"}
# These work on an open file, whose path strace adds.
BY_HANDLE = {"fchmod", "fchown", "fsetxattr", "fremovexattr", "ftruncate"}
CHANGES |= BY_HANDLE
TWO_PATHS = {"rename", "renameat", "renameat2", "link", "linkat"}
# The first path that a symlink names is only text. Following it later shows where it leads.
LINKS = {"symlink", "symlinkat"}
ON_LINKS = LINKS | TWO_PATHS | {"unlink", "unlinkat", "rmdir", "mkdir", "mkdirat", "lchown"}
WATCHED = sorted(OPENS | STARTS | FORKS | MOVES | TALKS | CHANGES | TWO_PATHS | LINKS)
OWN_CODE = "its own code"
# What you typed to start the tool. It may be elsewhere on another computer.
OWN_COMMAND = "its own command"
# What nearly every home has.
ORDINARY_HOME = (".cache", ".config", ".local/bin", ".local/share", ".local/state")
ORDINARY_FOLDERS = {"~", "~/.local", *(f"~/{x}" for x in ORDINARY_HOME)}
# The last words of a call to make a folder that was there already.
WAS_THERE = re.compile(r"\) += -1 EEXIST \([^()\"]*\)$")
# A path that goes through an open file or a process. Its text doesn't say where it ends, so it is
# listed as what it is.
AROUND = re.compile(r"/proc/(self|thread-self|\d+)(/task/\d+)?/(fd/\d+|cwd|root)/")
# A program that runs already, so it is on the list.
RUNNING = re.compile(r"/proc/(self|thread-self|\d+)(/task/\d+)?/exe")
OPEN_FILE = re.compile(r"/(dev/fd|proc/(self|thread-self|\d+)(/task/\d+)?/fd)/\d+")
PROCESS = re.compile(r"/proc/(self|thread-self|\d+)(/|$)")


@dataclass
class Powers:
    hosts: set[str] = field(default_factory=set)
    reads: set[str] = field(default_factory=set)
    writes: set[str] = field(default_factory=set)
    programs: set[str] = field(default_factory=set)
    # Folders that the tool only made. They count as a write where nothing below says enough.
    made: set[str] = field(default_factory=set)

    def changes(self) -> set[str]:
        """A program makes ~/.a before it makes ~/.a/b. That isn't a wish to change all of ~/.a,
        where somebody else may have files, unless it puts files of its own right there."""
        both = self.writes | self.made
        its_own = {os.path.dirname(x) for x in self.writes - self.made} - ORDINARY_FOLDERS
        on_the_way = {x for x in self.made for y in both if y != x and is_inside(y, x)}
        return self.writes | (self.made - (on_the_way - its_own))

    def lines(self) -> set[str]:
        return (
            {f"host {x}" for x in self.hosts}
            | {f"read {x}" for x in self.reads}
            | {f"write {x}" for x in self.changes()}
            | {f"run {x}" for x in self.programs}
        )

    def as_dict(self) -> dict[str, list[str]]:
        found = {"hosts": self.hosts, "reads": self.reads, "writes": self.changes()}
        return {k: sorted(v) for k, v in {**found, "programs": self.programs}.items()}

    @classmethod
    def from_dict(cls, data: dict[str, list[str]]) -> Powers:
        return cls(**{k: set(data.get(k, [])) for k in ("hosts", "reads", "writes", "programs")})


def is_inside(path: str, folder: str) -> bool:
    return path == folder or path.startswith(folder.rstrip("/") + "/")


def steady(path: str) -> str:
    """Names that are random on every run would look like a new power every time."""

    def one(match: re.Match[str]) -> str:
        # Words such as TelegramDesktop are somebody's choice, and aBcD3f is not.
        word = re.fullmatch(r"[a-z]*([A-Z]+[a-z]{2,})*[A-Z]*|[^A-Z]*|[^a-z]*", match[0])
        return match[0] if word else "*"

    path = re.sub(r"[0-9a-f]{8}-[0-9a-f-]{20,}|[0-9a-f]{12,}|\d{4,}", "*", path)
    return re.sub(r"(?<=[-_.])[A-Za-z0-9]{6,}(?=$|/|\.)", one, path)


def show(text: str) -> str:
    """For a terminal: a tool chooses these names, and must not be able to rewrite the screen."""
    return "".join(x if x.isprintable() else repr(x)[1:-1] for x in text)


def _special(path: str, writes: bool) -> str | None:
    """The name of something in /dev, /proc or /sys."""
    if path in ("/proc", "/sys", "/dev") and not writes:
        return None
    if path.startswith("/dev"):
        return None if any(is_inside(path, x) for x in ORDINARY) else steady(path)
    if process := PROCESS.match(path):
        # read_trace knows which numbers are the tool's own.
        return None if process[1].endswith("self") else f"/proc/{process[1]}"
    if path.startswith("/proc"):
        return path if writes or PRIVATE.match(path) else None
    # Two folders deep: /sys/class/net says enough.
    return None if PUBLIC.match(path) and not writes else steady("/".join(path.split("/")[:4]))


@lru_cache(100_000)
def _link(path: str) -> str:
    try:
        return "" if path.startswith(("/proc/", "/sys/", "/dev/")) else os.readlink(path)
    except OSError:
        return ""


def name_path(path: str, home: str, ignore: Iterable[str], writes: bool = False) -> str | None:
    """The name a path gets in the lock, or None when it says nothing about the tool."""
    path = re.sub(r"/(\./|/)+", "/", path)
    if AROUND.search(re.sub(r"/dev/fd(?=/)", "/proc/self/fd", path)):
        return "/proc/self/fd"
    path = os.path.normpath(path)
    if any(is_inside(path, x) for x in ("/dev", "/proc", "/sys")):
        return _special(path, writes)
    # A link into another folder is a way to reach that folder.
    path = path if is_inside(path, home) else os.path.realpath(path)
    if is_inside(path, home):
        rest = os.path.relpath(path, home)
        # The home folder itself, and two levels below it, are enough to judge a tool by. In
        # ~/.local/share, each program has a folder one level further down.
        parts = rest.split("/")
        deep = 3 if parts[0] == ".local" else 2
        return "~" if rest == "." else "~/" + steady("/".join(parts[:deep]))
    if any(is_inside(path, folder) for folder in ignore):
        return None
    if is_inside(path, "/tmp") or is_inside(path, "/var/tmp"):
        return "/tmp"
    if is_inside(path, "/opt") and path != "/opt" and not writes:
        return "/".join(path.split("/")[:3])  # Each program there has a folder of its own.
    if not writes and (
        any(is_inside(path, folder) for folder in SYSTEM)
        or QUIET.match(path)
        or path in ("/", "/etc", "/opt", "/etc/ssl")
    ):
        return None
    return steady(path)


def _bytes(text: str) -> bytes:
    """Undo strace's escapes."""

    def one(match: re.Match[str]) -> str:
        code = match[1]
        if code[0] in "01234567":
            return chr(int(code, 8) & 255)
        if code[0] == "x" and len(code) == 3:
            return chr(int(code[1:], 16))
        return {"n": "\n", "t": "\t", "r": "\r", "v": "\v", "f": "\f"}.get(code, code)

    return ESCAPE.sub(one, text).encode("latin1", "replace")


def _plain(text: str) -> str:
    """Such as \\303\\251 for é."""
    return _bytes(text).decode(errors="replace") if "\\" in text else text


def interpreters(program: str, depth: int = 0) -> set[str]:
    """What the kernel starts on its own for a script: the program on its first line, by the name
    it has there."""
    try:
        handle = os.open(program, os.O_RDONLY | os.O_NONBLOCK | os.O_NOCTTY)
        with open(handle, "rb") as file:
            if not stat.S_ISREG(os.fstat(handle).st_mode):
                return set()
            first = file.readline(256)
    except OSError:
        return set()
    words = first[2:].split()
    if not first.startswith(b"#!") or not words or depth > 3:
        return set()
    one = os.path.join(os.getcwd(), words[0].decode(errors="replace"))
    found = {one}
    # env starts the next word, which it looks up in PATH.
    if os.path.basename(os.path.realpath(one)) == "env" and len(words) > 1:
        found |= {x for w in words[1:] if (x := shutil.which(w.decode(errors="replace")))}
    return found | interpreters(one, depth + 1)


def _is_this_machine(address: str) -> bool:
    try:
        one = ipaddress.ip_address(address)
    except ValueError:
        return False
    one = getattr(one, "ipv4_mapped", None) or one
    return one.is_loopback or one.is_unspecified


class _Folders:
    """The folder each process works in. Threads that share one share the list here too."""

    def __init__(self, start: str) -> None:
        self.start = start
        self.of: dict[str, list[str]] = {}
        self.parent = ""  # the last process that began to start another

    def get(self, pid: str) -> list[str]:
        if pid not in self.of:
            # The first lines of a new process can come before the call that started it returns.
            source = self.of.get(self.parent)
            self.of[pid] = list(source) if source else [self.start]
        return self.of[pid]

    def started(self, pid: str, text: str) -> None:
        child = re.search(r"\) *= (\d+)(<[^>]*>)?$", text)
        if not child:
            self.parent = pid
        elif "CLONE_FS" in text:
            self.of[child[1]] = self.get(pid)
        elif child[1] not in self.of:
            self.of[child[1]] = list(self.get(pid))


def read_trace(
    trace: Iterable[str],
    hosts: Iterable[str],
    home: str,
    ignore: Iterable[str],
    start: str = "/",
    runtimes: Iterable[str] = (),
    home_files: str = "",
    code: str = "",
    command: str = "",
) -> Powers:
    """`start` is the folder the tool was started in. Reading `runtimes`, where its
    interpreter lives, says nothing about the tool. Changing them does. `home_files` is where the
    made-up home can be read now. A tool that changes its `code` can become another tool. `command`
    is the program that you started, unless it belongs to the tool."""
    ignore, runtimes = list(ignore), list(runtimes)
    code = os.path.realpath(code) if code else ""
    command = os.path.realpath(command) if command else ""
    found = Powers(hosts={h.strip().lower().rstrip(".") for h in hosts if h.strip()})
    folders = _Folders(start)
    unfinished: dict[str, str] = {}
    links: dict[str, str] = {}
    others: dict[bool, set[str]] = {True: set(), False: set()}
    seen: set[str] = set()
    tried: dict[str, set[str]] = {}
    started: set[str] = set()

    def follow(path: str) -> str:
        """Where a path ends, through the links that the tool made and those of the system."""
        at, rest, count = "/", path.split("/"), 0
        while rest:
            step = rest.pop(0)
            if step in ("", ".", ".."):
                at = os.path.dirname(at) if step == ".." else at
                continue
            near = os.path.join(at, step)
            to = links.get(near) or _link(near)
            if to and count < 40:
                count += 1
                rest = to.split("/") + rest
                at = "/" if to.startswith("/") else at
            else:
                at = near
        return at

    def real(path: str) -> str:
        """Without the links on the way. The last part can be a link itself."""
        folder, last = os.path.split(os.path.normpath(path))
        return os.path.join(follow(folder), last)

    def move(old: str, new: str, swap: bool, keep: bool) -> None:
        """The tool renamed something, or gave it a second name, and links came along."""
        there = {x: to for x, to in links.items() if swap and is_inside(x, new)}
        # Also a link that isn't of the tool's making.
        here = {x: to for x, to in links.items() if is_inside(x, old)}
        if to := _link(old):
            here.setdefault(old, os.path.join(os.path.dirname(old), to))
        for link in {**there, **({} if keep else here)}:
            links.pop(link, None)
        links.update({new + x[len(old) :]: to for x, to in here.items()})
        links.update({old + x[len(new) :]: to for x, to in there.items()})

    def add(path: str, writes: bool, makes: bool = False) -> None:
        if writes and code and is_inside(os.path.realpath(path), code):
            found.writes.add(OWN_CODE)
            return
        label = name_path(path, home, ignore if writes else [*ignore, *runtimes], writes)
        if label and (number := re.fullmatch(r"/proc/(\d+)", label)):
            others[writes].add(number[1])
        elif label is not None:
            (found.made if makes else found.writes if writes else found.reads).add(label)

    def program_name(path: str) -> str:
        if code and is_inside(path, code):
            return f"{OWN_CODE}/{steady(os.path.relpath(path, code))}"
        if path == command:
            return OWN_COMMAND
        return path

    for raw in trace:
        if joined := SECOND_THREAD.match(raw):
            # It started a program, which goes on under the number of the first thread.
            unfinished[joined[1]] = unfinished.pop(joined[2], "")
            folders.of[joined[1]] = folders.get(joined[2])
            continue
        line = LINE.match(raw.rstrip("\n"))
        if not line:
            continue
        pid, name, how, text = line.groups()
        seen.add(pid)
        if how != "(":
            if not unfinished.get(pid):
                raise ValueError("a part of the recording is missing")
            text = unfinished.pop(pid) + text
        elif stop := UNFINISHED.search(text):
            text = text[: stop.start()]
            unfinished[pid] = text
            if name in FORKS:
                folders.started(pid, text)
            continue
        if name in FORKS:
            if "CLONE_UNTRACED" in text:
                raise ValueError("the tool started a program that hides from the recording")
            folders.started(pid, text)
            continue
        if name in TALKS or name == "bind":
            if "}, ...]" in text:
                found.hosts.add("more addresses than the recording shows")
            at_hosts = ADDRESS.findall(text)
            for data in UNNAMED.findall(text):
                four = _bytes(data)[2:6].ljust(4, b"\0")
                at_hosts.append(str(ipaddress.IPv4Address(struct.unpack(">I", four)[0])))
            found.hosts |= {x for x in at_hosts if not _is_this_machine(x)}
            for at in SOCKET.findall(text):
                # One that starts with @ or a zero byte isn't a file.
                if not at.startswith(("@", "\\0")):
                    add(os.path.join(folders.get(pid)[0], _plain(at)), name == "bind")
            continue
        if name in BY_HANDLE or (name == "utimensat" and not PATH.search(text)):
            if opened := re.match(r"\d+<(/[^>]*)>", text):
                at = _plain(opened[1]).removesuffix(" (deleted)")
                if not at.startswith("/memfd:"):
                    add(at, True)
            continue
        folder = folders.get(pid)
        paths = []
        for handle, near, path in PATH.findall(text)[: 2 if name in TWO_PATHS | LINKS else 1]:
            if near.startswith("/") and handle == "AT_FDCWD":
                folder[0] = _plain(near)
            paths.append(os.path.join(_plain(near) or folder[0], _plain(path)))
        if name in MOVES:
            if re.search(r"= 0$", text):
                by_handle = re.match(r"\d+<(/[^>]*)>", text)
                folder[0] = _plain(by_handle[1]) if by_handle else paths[0] if paths else folder[0]
            continue
        if name in STARTS:
            worked = bool(re.search(r"= 0$", text))
            if paths and not worked and not paths[0].startswith(("/proc/", "/dev/")):
                tried.setdefault(os.path.basename(paths[0]), set()).add(os.path.normpath(paths[0]))
            if paths and worked:
                program = os.path.normpath(paths[0])
                started.add(os.path.basename(program))
                if RUNNING.fullmatch(paths[0]):  # As written: a `..` in it can lead elsewhere.
                    continue
                if program.startswith(("/proc/", "/dev/")):
                    found.programs.add("/proc/self/fd")
                    continue
                # Also through a link that the tool made in the box.
                program = os.path.realpath(follow(program))
                label, file = program, program
                if is_inside(program, home):
                    inner = os.path.relpath(program, home)
                    label, file = "~/" + steady(inner), os.path.join(home_files, inner)
                found.programs |= {
                    program_name(x)
                    for x in {label} | {os.path.realpath(x) for x in interpreters(file)}
                }
            continue
        makes = name.startswith("mkdir")
        if makes and WAS_THERE.search(text):
            continue  # It was there already, and nothing changed.
        if name in LINKS and len(paths) == 2:
            written = PATH.findall(text)[0][2]
            # Such a link may exist only in the box, so it has to be followed here.
            links[real(paths[1])] = os.path.join(os.path.dirname(real(paths[1])), written)
            paths = paths[1:]
        if name in TWO_PATHS and len(paths) == 2 and re.search(r"= 0$", text):
            old, new = (real(x) for x in paths)
            old = follow(old) if "AT_SYMLINK_FOLLOW" in text else old
            move(old, new, "RENAME_EXCHANGE" in text, name.startswith("link"))
        if name in OPENS and (opened := OPENED.search(text)):
            # Where it really ended up, after any links.
            paths.append(_plain(opened[1]).removesuffix(" (deleted)"))
        if name not in OPENS and any(OPEN_FILE.fullmatch(x) for x in paths):
            found.writes.add("/proc/self/fd")
        writes = name not in OPENS or name == "creat" or bool(WRITES.search(text))
        # A file that isn't there still counts: the tool asked for it.
        for path in paths:
            add(path, writes, makes)
            # Some calls change a link itself, and never what it leads to.
            near, last = os.path.split(path)
            leads = os.path.join(follow(near), last) if name in ON_LINKS else follow(path)
            if leads != path:
                add(leads, writes, makes)
    # It wanted these, and they weren't there to start. Where it looked in more than one place, such
    # as in all of PATH, only the name says something.
    for program, places in tried.items():
        if program not in started:
            one = next(iter(places)) if len(places) == 1 else program
            if is_inside(one, home):
                one = "~/" + steady(os.path.relpath(one, home))
            found.programs.add(program_name(one))
    for writes, numbers in others.items():
        if numbers - seen:
            (found.writes if writes else found.reads).add("/proc of other programs")
    return found


def new_powers(locked: Powers, now: Powers) -> list[str]:
    # One recording shows less than another, and making a folder for what is listed isn't news.
    known = {f"write {x}" for x in now.made - now.writes for y in locked.writes if is_inside(y, x)}
    return sorted(now.lines() - locked.lines() - known)
