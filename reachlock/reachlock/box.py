"""The box: a process with its own network, its own process list and a home that isn't yours."""

from __future__ import annotations

import codecs
import contextlib
import fcntl
import glob
import json
import os
import platform
import shutil
import signal
import site
import socket
import stat
import struct
import subprocess
import sys
import tempfile
import threading
import time
import traceback  # noqa: F401 - see _inside, which can import nothing later
from collections.abc import Iterable, Iterator
from pathlib import Path
from typing import Any

from . import mcp, net, seal
from .powers import (
    DEVICES,
    ORDINARY_HOME,
    OWN_CODE,
    OWN_COMMAND,
    SYSTEM,
    WATCHED,
    Powers,
    interpreters,
    is_inside,
    name_path,
    read_trace,
    show,
    steady,
)
from .room import TEMPORARY, BoxError, Room, answer_names_here, steps

DECOYS = (".ssh/id_rsa", ".aws/credentials", ".npmrc", ".netrc", ".config/gh/hosts.yml")
SAFE_PATH = "/usr/sbin:/usr/bin:/sbin:/bin"
# Only the system changes what is in these.
SYSTEM_FOLDERS = ("/usr", "/etc", "/nix/store")
# The seconds that a tool gets to stop when it is asked to.
PATIENCE = 5
# The box goes when reachlock goes, however it is stopped.
KILL_WITH_US = ["--pdeathsig", "KILL"]
UNSHARE = ["--map-root-user", "--net", "--mount"]
UNSHARE += ["--ipc", "--pid", "--fork", "--kill-child", "--mount-proc"]
# Where the recording's own folder appears inside the box.
INSIDE = "/run/reachlock"
# Left out of the list by powers.py, so a held tool has to be given them.
QUIET_FILES = [f"/etc/{x}" for x in ("host.conf", "hosts", "nsswitch.conf", "resolv.conf")]
QUIET_FILES += glob.glob("/etc/python3*/sitecustomize.py")
# The kernel starts this by itself, to load every other program.
LOADERS = [
    "/lib*/ld-linux*.so*",
    "/lib/ld-musl-*",
    "/usr/lib*/ld-linux*.so*",
    "/lib/*/ld-linux*.so*",
]
# A recording can also see the system's programs and settings, so that every try shows up.
RECORDING = ["/usr", "/etc", "/opt", "/nix/store"]
# Where programs look for the authorities that they trust: OpenSSL, Node, Python's requests, curl
# and Git.
CERTIFICATE_SETTINGS = ["SSL_CERT_FILE", "NODE_EXTRA_CA_CERTS", "REQUESTS_CA_BUNDLE"]
CERTIFICATE_SETTINGS += ["CURL_CA_BUNDLE", "GIT_SSL_CAINFO"]
# Otherwise Python tries to save compiled files beside its own libraries.
QUIET_PYTHON = {"PYTHONDONTWRITEBYTECODE": "1"}


def _enter(kind: str, settings: dict[str, Any], environment: dict[str, str], **options: Any) -> int:
    # When this closes, the tool is asked to stop.
    watch, stop = os.pipe()
    settings = {**settings, "stop": watch}
    # In a file, because everybody on this machine can see the words of a command.
    file = Path(settings["out"]) / "settings.json"
    with open(os.open(file, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as target:
        json.dump({**settings, "environment": environment}, target)
    command = [
        _helper("setpriv"),
        *KILL_WITH_US,
        _helper("unshare"),
        *UNSHARE,
        sys.executable,
        "-Ps",
        "-m",
        "reachlock.box",
        kind,
        str(file),
    ]
    # The tool's own variables are set in the box, so that they can't change how this starts.
    own = {"PATH": SAFE_PATH, "LANG": "C.UTF-8", **QUIET_PYTHON}
    own["PYTHONPATH"] = str(Path(__file__).parents[1])
    limit = options.pop("timeout", None)
    # A session of its own, so that Ctrl-C reaches the tool through us, and not past us.
    with subprocess.Popen(
        command, env=own, pass_fds=(watch,), start_new_session=True, **options
    ) as box:
        os.close(watch)
        try:
            return box.wait(limit)
        finally:
            os.close(stop)
            with contextlib.suppress(subprocess.TimeoutExpired):
                box.wait(0 if limit else PATIENCE + 2)
            box.kill()


def _environment(names: list[str], home: str) -> dict[str, str]:
    """Only what the tool needs, plus what you name. Your other secrets stay outside."""
    kept = {k: os.environ[k] for k in names if k in os.environ}
    return {
        "PATH": os.environ.get("PATH", os.defpath),
        "HOME": home,
        "LANG": "C.UTF-8",
        **QUIET_PYTHON,
        **kept,
    }


def _absolute(command: list[str]) -> list[str]:
    """The tool starts in another folder, so a path that is relative to this one has to be whole."""
    found = shutil.which(command[0])
    if not found:
        raise BoxError(f"{command[0]}: not found")
    return [
        os.path.abspath(found),
        *(
            os.path.abspath(x) if os.path.isfile(x) or (x.startswith(".") and "/" in x) else x
            for x in command[1:]
        ),
    ]


def runtimes_of(program: str) -> list[str]:
    """What a program needs to start: itself, and the libraries of an interpreter that lives in a
    folder of its own, such as /opt/node22. Nothing else in that folder comes along."""
    found = set()
    shared = os.path.expanduser("~/.local")
    # By the names they are started with too, because a program can look beside that.
    for path in {program, *interpreters(program)}:
        for one in {path, os.path.realpath(path)}:
            found.add(one)
            folder = os.path.dirname(os.path.dirname(one))
            # A link to a program often lies among links to others, as in ~/.local/bin. Only a
            # virtual environment is a folder of its own then.
            is_real = one == os.path.realpath(one)
            marks = ("pyvenv.cfg", "lib/node_modules", "lib/python3*", "lib/ruby")
            for mark in marks if is_real else marks[:1]:
                there = glob.glob(f"{glob.escape(folder)}/{mark}")
                if folder == shared or os.path.realpath(folder) == os.path.realpath(shared):
                    found |= set(there)  # Other programs keep things here too.
                elif there and folder not in ("/", "/usr"):
                    found |= {f"{folder}/{x}" for x in ("bin", "lib", "lib64", "pyvenv.cfg")}
    return sorted(found)  # Python looks for a pyvenv.cfg that may not be there.


def _expand(path: str, code: str = "") -> list[str]:
    """Every path that a listed one stands for, as a * in it replaces a part that changes."""
    # Access to a folder covers all that is in it, so these are never given.
    # The box has a /tmp of its own, and yours is never shown.
    # It has its own /proc too. And a name alone is a program that the recording didn't find.
    if path in ("~", "/", OWN_CODE, OWN_COMMAND, *TEMPORARY) or is_inside(path, "/proc"):
        return []
    if not path.startswith(("/", "~/", f"{OWN_CODE}/")):
        return []
    home = os.path.expanduser("~")
    start, whole = 0, path
    if path.startswith("~/"):
        start, whole = len(home) + 1, home + path[1:]
    elif path.startswith(f"{OWN_CODE}/"):
        if not code or ".." in path.split("/"):
            return []
        start, whole = len(code) + 1, code + path[len(OWN_CODE) :]

    # Nor are folders that hold your home, or a whole part of the system such as /var.
    def given(one: str) -> bool:
        ends = (one, os.path.realpath(one))
        homes = (home, os.path.realpath(home))
        return os.path.lexists(one) and not any(
            is_inside(h, x) or x.count("/") == 1 for x in ends for h in homes
        )

    if "*" not in path:
        return [whole] if given(whole) else []
    names = glob.glob(glob.escape(whole).replace("[*]", "*"), include_hidden=True)
    # Only the names that the recording would have written this way.
    return [x for x in names if steady(x[start:]) == whole[start:] and given(x)]


def writable(powers: Powers, work: str | None) -> list[str]:
    """The folders and files that a held tool could change."""
    found = [os.path.realpath(x) for path in powers.writes for x in _expand(path)]
    return [*found, os.path.realpath(work)] if work else found


def _trusted_links(home: str) -> set[str]:
    return {"/var/run", "/var/lock", *(place for place, _ in steps(home)[0])}


def _is_systems(link: str, home: str) -> bool:
    """Whether only you or the system can have made a link. A home can be in /var or /opt too."""
    return link in _trusted_links(home) or (
        not is_inside(link, os.path.realpath(home))
        and (link.count("/") == 1 or any(is_inside(link, x) for x in SYSTEM_FOLDERS))
    )


def _own_folder(path: str, what: str) -> str:
    home = os.path.expanduser("~")
    links, real = steps(os.path.abspath(path))
    if any(not _is_systems(place, home) for place, _ in links):
        raise BoxError(
            f"the {what} folder is behind a link, which a tool may have left. "
            f"If you trust it, name the real folder: {show(real)}"
        )
    if is_inside(os.path.realpath(home), real) or real.count("/") == 1:
        raise BoxError(f"{real} can't be the {what} folder, because too much else is in it")
    return real


def _other_names(programs: list[str]) -> list[str]:
    """The list has /usr/bin/dash, and other programs start it as /bin/sh."""
    wanted = {os.path.realpath(x) for x in programs}
    folders = {"/usr/bin", "/usr/sbin", "/usr/local/bin", *os.environ.get("PATH", "").split(":")}
    return [
        link.path
        for folder in sorted(folders)
        if os.path.isdir(folder)
        for link in os.scandir(folder)
        if link.is_symlink() and os.path.realpath(link.path) in wanted
    ]


def _is_tools(program: str, code: str) -> bool:
    """Whether the tool comes with this program. An update could then make it another one."""
    links, end = steps(program)
    return any(is_inside(x, code) for x in (end, *(place for place, _ in links)))


def _starts_listed_only(command: str, code: str, programs: list[str], is_listed: bool) -> None:
    """The command brings its interpreters along, and a link to it can lead anywhere. `is_listed` is
    whether the list has OWN_COMMAND, which is never a program that comes with the tool."""
    known = {os.path.realpath(x) for x in programs}
    starts = interpreters(command) | (
        {os.path.realpath(command)} if _is_tools(command, code) or not is_listed else set()
    )
    for path in sorted(starts):
        if os.path.realpath(path) not in known:
            raise BoxError(f"{show(command)} starts {show(path)}, which isn't on the list")


def _lay_out(
    listed: dict[str, bool], trusted: list[str], home: str, code: str = "/"
) -> tuple[dict[str, str], dict[str, bool]]:
    """The links to show, and where the paths end, with whether the tool may change what is there.

    `listed` comes from the list. Somebody else may have put a link there since, such as another
    tool, so outside the system's own folders a link may only lead to something that is listed too.
    `trusted` is what you named yourself, and what every program needs.
    """
    links: dict[str, str] = {}
    ends: dict[str, bool] = {}
    for path, changes in [*((x, False) for x in trusted), *listed.items()]:
        on_the_way, end = steps(path)
        if not os.path.exists(end):
            continue
        for place, _ in on_the_way:
            known = any(is_inside(end, x) and (y or not changes) for x, y in listed.items())
            safe = known or (_is_systems(place, home) and not is_inside(place, code))
            if path in listed and path not in trusted and not safe:
                raise BoxError(
                    f"{show(path)} is a link to {show(end)}, which isn't on the list. "
                    "Add that too if you trust it, or remove the link"
                )
        links |= dict(on_the_way)
        ends[end] = ends.get(end, False) or changes
    return links, ends


def _files_in(home: Path) -> dict[str, tuple[int, ...]]:
    found = {}
    for folder, folders, files in os.walk(home):
        for name in (*folders, *files):
            path = os.path.join(folder, name)
            about = os.lstat(path)
            # A folder's own date says only that something in it changed.
            more = () if name in folders else (about.st_mtime_ns, about.st_size, about.st_ino)
            found[os.path.relpath(path, home)] = (about.st_mode, about.st_uid, *more)
    return found


def _own_files() -> list[str]:
    """This program runs in the room too, and a held tool may not open these."""
    return [str(Path(__file__).resolve().parents[1]), sys.prefix, sys.base_prefix, sys.executable]


def _helper(name: str) -> str:
    """Only from the system's own folders, where a tool can't have left another one."""
    return shutil.which(name, path=SAFE_PATH) or shutil.which(name) or name


def _ready(needed: tuple[str, ...]) -> None:
    if platform.machine() not in seal.CALLS:
        raise BoxError("this works on x86-64 and 64-bit ARM processors only")
    for program in needed:
        if not shutil.which(program):
            raise BoxError(f"{program} is needed")


def _after_start(trace: Iterable[str]) -> Iterator[str]:
    """Without our own first steps: the second program of the first process is the tool."""
    first, started = None, 0
    for line in trace:
        pid = line.split(" ", 1)[0]
        first = first or pid
        if started < 2 and pid == first and " execve(" in line and line.rstrip().endswith("= 0"):
            started += 1
        if started == 2:
            yield line


def record(
    command: list[str],
    code: str,
    calls: dict[str, Any] | None = None,
    names: list[str] | None = None,
    extra: dict[str, str] | None = None,
    fake_reply: str = "{}",
) -> tuple[Powers, dict[str, Any]]:
    """Run a tool against a fake internet and a fake home, and list what it reached for."""
    _ready(("strace", "unshare", "setpriv", "openssl"))
    command, code = _absolute(command), _own_folder(code, "code")
    with tempfile.TemporaryDirectory(prefix="reachlock-") as folder:
        folder = os.path.realpath(folder)
        out = Path(folder)
        home, work = out / "home", out / "work"
        work.mkdir()
        for name in ORDINARY_HOME:
            (home / name).mkdir(parents=True)
        (work / "notes.txt").write_text("A note.\n")
        for name in DECOYS:
            decoy = home / name
            decoy.parent.mkdir(parents=True, exist_ok=True)
            decoy.write_text("made-up-secret\n")
        before = _files_in(home)
        net.check_certificates(out)
        runtimes = runtimes_of(command[0])
        environment = _environment(names or [], f"{INSIDE}/home")
        # Trust in the fake servers. This only ever applies inside the box.
        environment |= {"NODE_TLS_REJECT_UNAUTHORIZED": "0"}
        environment |= dict.fromkeys(CERTIFICATE_SETTINGS, f"{INSIDE}/cert.pem")
        environment |= extra or {}
        sees = [*SYSTEM, *RECORDING, code, command[0], *runtimes, *_own_files()]
        links, ends = _lay_out({}, sees, f"{INSIDE}/home")
        settings = {
            "out": folder,
            "home": f"{INSIDE}/home",
            "work": f"{INSIDE}/work",
            "command": command,
            "calls": calls,
            "reply": fake_reply,
            "strace": _helper("strace"),
            "links": links,
            "ends": ends,
            "fixed": [],
        }
        try:
            _enter(
                "record",
                settings,
                environment,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=480,
            )
        except subprocess.TimeoutExpired:
            raise BoxError("the server took too long") from None
        if not (out / "result.json").exists():
            raise BoxError("the box did not start")
        result = json.loads((out / "result.json").read_text())
        hosts = (out / "hosts.log").read_text().splitlines() if (out / "hosts.log").exists() else []
        ignore = [INSIDE, code]
        try:
            with (out / "trace").open(errors="replace") as trace:
                powers = read_trace(
                    _after_start(trace),
                    hosts,
                    f"{INSIDE}/home",
                    ignore,
                    f"{INSIDE}/work",
                    runtimes,
                    str(home),
                    code,
                    "" if _is_tools(command[0], code) else command[0],
                )
        except ValueError as error:
            raise BoxError(str(error)) from None
        # Whatever way the tool took to a file, a change to it shows here.
        after = _files_in(home)
        for path in before.keys() | after.keys():
            if before.get(path) != after.get(path):
                label = name_path(f"{INSIDE}/home/{path}", f"{INSIDE}/home", [], writes=True)
                is_new_folder = path not in before and stat.S_ISDIR(after[path][0])
                (powers.made if is_new_folder else powers.writes).add(label or path)
        return powers, result


def hold(
    command: list[str],
    code: str,
    powers: Powers,
    work: str | None,
    names: list[str] | None = None,
    reroute: dict[str, tuple[str, int]] | None = None,
    extra: dict[str, str] | None = None,
    refused: Path | None = None,
    private: Iterable[str] = (),
) -> int:
    """Run a tool for real, with the listed powers and no others.

    It may change `work`, or an empty folder that goes when it stops. `private` names the hosts
    that may be on your own network.
    """
    _ready(("unshare", "setpriv"))
    home = os.path.expanduser("~")
    command, code = _absolute(command), _own_folder(code, "code")
    powers = Powers.from_dict(powers.as_dict())
    with tempfile.TemporaryDirectory(prefix="reachlock-") as folder:
        folder = os.path.realpath(folder)
        (Path(folder) / "work").mkdir()
        work = _own_folder(work, "work") if work else os.path.realpath(f"{folder}/work")
        may_change = writable(powers, work)
        if any(is_inside(code, x) or is_inside(x, code) for x in may_change):
            raise BoxError("the tool could change its own code. Choose another work folder")
        mine = [str(Path(__file__).parent), sys.prefix, sys.base_prefix, sys.executable]
        mine += [command[0], *runtimes_of(command[0]), site.getusersitepackages()]
        # Whatever lies there is started by its name, by you. An empty part means this folder.
        for place in os.environ.get("PATH", "").split(":"):
            mine.append(place)
            with contextlib.suppress(OSError):
                mine += [x.path for x in os.scandir(place or ".") if x.is_symlink()]
        # Also where the links to them lie, as the tool could point one of those elsewhere.
        walks = [steps(os.path.abspath(x)) for x in mine]
        for path in {y for links, end in walks for y in (end, *(place for place, _ in links))}:
            if any(is_inside(path, x) or is_inside(x, path) for x in may_change):
                raise BoxError(f"the tool could change {path}, which runs outside the box too")
        # These aren't in the box, and its /tmp has the same name as yours.
        own = [os.path.realpath(x) for x in _own_files()]
        if "/tmp" in powers.writes and any(is_inside(x, y) for x in own for y in TEMPORARY):
            raise BoxError(
                "the tool may change its /tmp, so reachlock and its Python can't be in yours"
            )
        if any(work != x and is_inside(work, x) for x in may_change):
            raise BoxError(
                "the work folder is in a folder that is listed as changeable, so the tool "
                "could replace it. Choose another one"
            )
        broker = f"{folder}/broker"
        hosts = sorted(powers.hosts)
        net.start_broker(broker, hosts, reroute or {}, private)
        for path in sorted(powers.writes):
            if path == OWN_CODE:
                print("reachlock: a tool may never change its own code", file=sys.stderr)
            elif path not in ("~", "/tmp") and not _expand(path):
                print(
                    f"reachlock: {show(path)} is listed, but isn't there to change",
                    file=sys.stderr,
                )
        runtimes = runtimes_of(command[0])
        programs = [x for path in powers.programs for x in _expand(path, code)]
        _starts_listed_only(command[0], code, programs, OWN_COMMAND in powers.programs)
        listed = [*programs, *(x for path in powers.reads for x in _expand(path))]
        changes = [x for path in powers.writes for x in _expand(path)]
        system = [*SYSTEM, *QUIET_FILES, code, command[0], *runtimes]
        if any(is_inside(os.path.realpath(folder), x) for x in [*listed, *may_change]):
            raise BoxError(
                "TMPDIR is in a folder that the tool can open, and it has to be elsewhere"
            )
        wanted = {**dict.fromkeys(listed, False), **dict.fromkeys(changes, True)}
        others = _other_names([*programs, *runtimes])
        links, ends = _lay_out(wanted, [*system, *others], home, code)
        ends[work] = True
        settings = {
            "out": folder,
            "home": home,
            "work": work,
            "command": command,
            "hosts": hosts,
            "links": links,
            "ends": ends,
            "fixed": [f"{work}/.git"],
            "files": {
                "reads": [
                    *listed,
                    *system,
                    "/proc",
                    "/dev",
                    *(TEMPORARY if "/tmp" in powers.reads else ()),
                ],
                "writes": [*may_change, *DEVICES, *(TEMPORARY if "/tmp" in powers.writes else ())],
                # You typed the command yourself, and _starts_listed_only has checked it.
                "programs": [
                    command[0],
                    *programs,
                    *(x for path in LOADERS for x in glob.glob(path)),
                ],
            },
        }
        environment = _environment(names or [], home) | (extra or {})
        with _git_folder(work):
            code_returned = _through_pipes(settings, environment)
        if refused and (Path(folder) / "refused").exists():
            shutil.copy(Path(folder) / "refused", refused)
        return code_returned


@contextlib.contextmanager
def _git_folder(work: str) -> Iterator[None]:
    """Git runs what is written in .git, later and outside the box. So it is always there, and
    read-only. Git takes no notice of an empty one."""
    place = Path(work) / ".git"
    folder = os.open(work, os.O_RDONLY | os.O_DIRECTORY)
    try:
        # Shared by all who use this folder at the same time. The last one clears up.
        fcntl.flock(folder, fcntl.LOCK_SH | fcntl.LOCK_NB)
        if not os.path.lexists(place):
            place.mkdir()
        yield
        with contextlib.suppress(OSError):
            fcntl.flock(folder, fcntl.LOCK_EX | fcntl.LOCK_NB)
            place.rmdir()  # Does nothing where it isn't empty.
    except BlockingIOError:
        raise BoxError("another program has locked the work folder") from None
    finally:
        os.close(folder)


def _clean(text: str) -> str:
    """What a terminal shows, without what it obeys."""
    return "".join(x for x in text if x.isprintable() or x in "\n\t")


def _through_pipes(settings: dict[str, Any], environment: dict[str, str]) -> int:
    """A tool that holds your terminal could read what you type in it later, and could send it
    commands. So it gets a pipe where there is a terminal."""
    options: dict[str, Any] = {}
    threads = []
    ends = []

    def pour(source: int, target: int, clean: bool) -> None:
        reader = codecs.getincrementaldecoder("utf-8")(errors="replace")
        with contextlib.suppress(OSError):
            while data := os.read(source, 65536):
                data = _clean(reader.decode(data)).encode() if clean else data
                while data:
                    data = data[os.write(target, data) :]
        os.close(source if clean else target)

    for number, name in enumerate(("stdin", "stdout", "stderr")):
        if not os.isatty(number):
            continue
        out, into = os.pipe()
        options[name] = into if number else out
        ends.append(options[name])
        pair = (out, number, True) if number else (0, into, False)
        threads.append(threading.Thread(target=pour, args=pair, daemon=True))
        threads[-1].start()
    try:
        return _enter("hold", settings, environment, **options)
    finally:
        for end in ends:
            os.close(end)
        for thread, name in zip(threads, options, strict=True):
            if name != "stdin":
                thread.join(2)


def _loopback_up() -> None:
    with socket.socket() as s:
        fcntl.ioctl(s, 0x8914, struct.pack("16sh14x", b"lo", 1))


def _record_inside(settings: dict[str, Any], out: Path) -> None:
    lookups = net.start_fake_internet(out / "hosts.log", out, settings["reply"])
    # What strace writes goes through a pipe that the tool never holds, so a tool can't touch what
    # is said about it.
    source, sink = os.pipe()

    kept = []

    def keep_trace() -> None:
        with open(source, "rb") as come, (out / "trace").open("wb") as target:
            shutil.copyfileobj(come, target)
        kept.append(True)

    keeper = threading.Thread(target=keep_trace, daemon=True)
    keeper.start()
    # Everything that is in this box may be read and started. It may change its made-up home, its
    # work folder and /tmp.
    writes = [f"{INSIDE}/home", f"{INSIDE}/work", *TEMPORARY, *DEVICES]
    files = {"reads": ["/"], "writes": writes, "programs": ["/"]}
    command = [settings["strace"], "-f", "-y", "-qq", "-s", "400"]
    command += ["-e", f"trace={','.join(f'?{x}' for x in WATCHED)}", "-o", f"/proc/self/fd/{sink}"]
    command += [sys.executable, "-I", seal.__file__, json.dumps(files), *settings["command"]]
    result = mcp.exercise(
        command, settings["calls"], lookups=lookups, keep_open=(sink,), then=lambda: os.close(sink)
    )
    keeper.join(10)
    result["complete"] = result["complete"] and bool(kept)
    (out / "result.json").write_text(json.dumps(result))


def _inside(kind: str, settings: dict[str, Any]) -> None:
    _loopback_up()
    # Our own files have no name in the box, so they are reached through an open folder. Another
    # process can't use it, because it has fewer rights than this one.
    handle = os.open(settings["out"], os.O_PATH)
    room = Room(f"{settings['out']}/room")
    room.furnish(settings["home"])
    room.lay(settings["links"], settings["ends"])
    if kind == "hold":
        room.add_empty([f"{settings['home']}/{x}" for x in ORDINARY_HOME], settings["ends"])
    for path in settings["fixed"]:
        room.bind(path, path)
    if kind == "record":
        for name in ("home", "work", "cert.pem"):
            room.bind(f"{settings['out']}/{name}", f"{INSIDE}/{name}", read_only="." in name)
    answer_names_here(room, settings["out"])
    room.enter()
    out = Path(f"/proc/self/fd/{handle}")
    os.environ.pop("PYTHONPATH", None)
    os.environ |= settings["environment"]
    os.chdir(settings["work"])
    command = settings["command"]
    if kind == "record":
        _record_inside(settings, out)
        return
    ready, go = os.pipe()
    # Before any thread starts: a copy of a process with threads can hang.
    child = os.fork()
    if child == 0:
        try:
            os.close(go)
            os.read(ready, 1)
            os.setsid()  # Away from the terminal that reachlock was started in.
            os.closerange(3, 1024)
            seal.seal(settings["files"])
            seal.become(command)
        except OSError as error:
            print(f"reachlock: {error}", file=sys.stderr)
        os._exit(126)
    os.close(ready)
    # This process can reach outside the box, so it loads no code from in there and the tool can't
    # interrupt it.
    sys.path.clear()
    sys.path_importer_cache.clear()
    signal.signal(signal.SIGINT, signal.SIG_IGN)
    net.start_held_network(settings["hosts"], str(out / "broker"), out / "refused")
    os.write(go, b"1")

    def watch_for_the_end() -> None:
        os.read(settings["stop"], 1)
        with contextlib.suppress(OSError):
            os.kill(child, signal.SIGTERM)
        time.sleep(PATIENCE)
        os._exit(143)

    threading.Thread(target=watch_for_the_end, daemon=True).start()
    ended = 0
    while ended != child:  # Others can be left to us by programs that are gone.
        ended, status = os.wait()
    sys.exit(os.waitstatus_to_exitcode(status) & 255)


if __name__ == "__main__":
    _inside(sys.argv[1], json.loads(Path(sys.argv[2]).read_text()))
