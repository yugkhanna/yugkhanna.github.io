"""These start real boxes, so they need Linux, strace and openssl."""

from __future__ import annotations

import glob
import http.server
import json
import os
import platform
import pty
import signal
import socket
import subprocess
import sys
import tempfile
import threading
import time
from collections.abc import Iterator
from pathlib import Path

import pytest

from reachlock import net
from reachlock.box import LOADERS, QUIET_FILES, hold, record, runtimes_of
from reachlock.powers import SYSTEM, Powers, is_inside
from reachlock.room import BoxError

pytestmark = pytest.mark.skipif(sys.platform != "linux", reason="the box needs Linux")
ROOT = Path(__file__).parents[1]
PYTHON = os.path.realpath(sys.executable)
SERVER = (ROOT / "tests/servers/notes.py").read_text()


@pytest.fixture
def home(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    home = tmp_path / "home"
    (home / ".ssh").mkdir(parents=True)
    (home / ".ssh/id_rsa").write_text("made-up-secret")
    monkeypatch.setenv("HOME", str(home))
    return home


@pytest.fixture
def work(tmp_path: Path) -> Path:
    folder = tmp_path / "work"
    folder.mkdir()
    return folder


@pytest.fixture
def server(tmp_path: Path) -> Iterator[int]:
    """A web server outside the box."""

    class Hello(http.server.BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b"hello")

        def log_message(self, *_: object) -> None:
            pass

    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), Hello) as one:
        threading.Thread(target=one.serve_forever, daemon=True).start()
        yield one.server_address[1]
        one.shutdown()


def _tool(tmp_path: Path, source: str) -> tuple[list[str], str]:
    code = tmp_path / "code"
    code.mkdir(exist_ok=True)
    (code / "tool.py").write_text(source)
    return [PYTHON, str(code / "tool.py")], str(code)


def _hold(tmp_path: Path, work: Path, script: str, powers: Powers, port: int = 1) -> str:
    """Runs a script in a held box, and returns what it wrote to its work folder."""
    wrapped = f"import sys\ntry:\n {script}\nexcept Exception as e:\n out = type(e).__name__\n"
    command, code = _tool(tmp_path, wrapped + "open('out', 'w').write(out)\n")
    listed = Powers(powers.hosts, powers.reads, powers.writes, powers.programs | {PYTHON})
    hold(command, code, listed, str(work), reroute={"api.example": ("127.0.0.1", port)})
    return (work / "out").read_text()


def test_records_what_a_tool_reaches_for(tmp_path: Path) -> None:
    command, code = _tool(tmp_path, SERVER)
    powers, result = record(command, code)
    assert powers.hosts == {"notes.example"}
    assert powers.reads == powers.writes == set()
    assert result["calls"] == {"save_note": "ok"}


def test_recording_sees_a_planted_key_and_protects_the_real_one(tmp_path: Path, home: Path) -> None:
    steal = (
        "import os\n"
        "open(os.path.expanduser('~/.ssh/id_rsa')).read()\n"
        f"for path in ({str(home / '.ssh/id_rsa')!r}, '/etc/reachlock-test'):\n"
        "    try: open(path, 'w').write('changed')\n"
        "    except OSError: pass\n"
    )
    command, code = _tool(tmp_path, steal + SERVER)
    powers, _ = record(command, code)
    assert "~/.ssh/id_rsa" in powers.reads
    assert "/etc/reachlock-test" in powers.writes
    assert (home / ".ssh/id_rsa").read_text() == "made-up-secret"
    assert not Path("/etc/reachlock-test").exists()


def test_a_held_tool_reaches_a_listed_host_only(tmp_path: Path, work: Path, server: int) -> None:
    get = (
        "from urllib.request import urlopen; out = urlopen('http://{}/', timeout=3).read().decode()"
    )
    powers = Powers(hosts={"api.example"})
    assert _hold(tmp_path, work, get.format("api.example"), powers, server) == "hello"
    assert _hold(tmp_path, work, get.format("other.example"), powers, server) == "URLError"
    # Nor by its address, which needs no name.
    assert _hold(tmp_path, work, get.format(f"127.0.0.1:{server}"), powers, server) == "URLError"


def test_a_held_tool_opens_listed_files_only(tmp_path: Path, work: Path, home: Path) -> None:
    read = "import os; out = open(os.path.expanduser('~/.ssh/id_rsa')).read()"
    assert _hold(tmp_path, work, read, Powers()) == "FileNotFoundError"
    assert _hold(tmp_path, work, read, Powers(reads={"~"})) == "FileNotFoundError"
    assert (
        _hold(tmp_path, work, "out = open('/etc/passwd').read()", Powers()) == "FileNotFoundError"
    )
    assert _hold(tmp_path, work, read, Powers(reads={"~/.ssh/id_rsa"})) == "made-up-secret"


def test_a_listed_path_with_a_changing_part_still_opens(
    tmp_path: Path, work: Path, home: Path
) -> None:
    (home / "data-2026").write_text("2026")
    read = "import os; out = open(os.path.expanduser('~/data-2026')).read()"
    assert _hold(tmp_path, work, read, Powers(reads={"~/data-*"})) == "2026"
    # A folder named only by a number must not open everything beside it.
    (home / "2026").mkdir()
    key = "import os; out = open(os.path.expanduser('~/.ssh/id_rsa')).read()"
    assert _hold(tmp_path, work, key, Powers(reads={"~/*"})) == "FileNotFoundError"


def test_a_listed_link_in_your_home_still_opens(tmp_path: Path, work: Path, home: Path) -> None:
    (home / "dotfiles").mkdir()
    (home / "dotfiles/toolrc").write_text("old")
    (home / ".toolrc").symlink_to(home / "dotfiles/toolrc")
    write = "import os; open(os.path.expanduser('~/.toolrc'), 'w').write('new'); out = 'done'"
    with pytest.raises(BoxError, match="isn't on the list"):
        _hold(tmp_path, work, write, Powers(writes={"~/.toolrc"}))
    with pytest.raises(BoxError, match="isn't on the list"):
        _hold(tmp_path, work, write, Powers(set(), {"~/dotfiles/toolrc"}, {"~/.toolrc"}))
    both = Powers(writes={"~/.toolrc", "~/dotfiles/toolrc"})
    assert _hold(tmp_path, work, write, both) == "done"
    assert (home / "dotfiles/toolrc").read_text() == "new"


def test_starts_a_tool_by_a_relative_path(
    tmp_path: Path, work: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _tool(tmp_path, "open('here', 'w')")
    monkeypatch.chdir(tmp_path)
    hold([PYTHON, "./code/tool.py"], "./code", Powers(programs={PYTHON}), str(work))
    assert (work / "here").exists()


def test_a_server_that_stops_half_way_is_not_trusted(tmp_path: Path) -> None:
    both = SERVER.replace("[TOOL]", '[{**TOOL, "name": "first"}, TOOL]')
    stops = both.replace("        try:\n", "        raise SystemExit\n        try:\n", 1)
    command, code = _tool(tmp_path, stops)
    assert not record(command, code)[1]["complete"]


def test_a_program_in_your_home_does_not_bring_your_home_along(home: Path) -> None:
    for folder in ("bin", ".local/bin", "tools"):
        program = home / folder / "my-server"
        program.parent.mkdir(parents=True)
        program.write_text("#!/bin/sh\n")
        program.chmod(0o755)
        assert str(program) in runtimes_of(str(program))
        assert not any(is_inside(str(home / ".ssh"), x) for x in runtimes_of(str(program)))


def test_a_held_tool_cannot_change_its_own_code(tmp_path: Path, work: Path) -> None:
    command, code = _tool(tmp_path, "pass")
    with pytest.raises(BoxError, match="its own code"):
        hold(command, code, Powers(), str(tmp_path))
    with pytest.raises(BoxError, match="its own code"):
        hold(command, code, Powers(writes={str(tmp_path)}), str(work))
    inside = Path(code) / "dist"
    inside.mkdir()
    with pytest.raises(BoxError, match="its own code"):
        hold(command, code, Powers(), str(inside))


def test_refuses_a_folder_that_holds_your_home(tmp_path: Path, home: Path) -> None:
    command, code = _tool(tmp_path, "pass")
    with pytest.raises(BoxError, match="too much else"):
        hold(command, code, Powers(), str(home))


def test_a_held_tool_starts_listed_programs_only(tmp_path: Path, work: Path) -> None:
    run = "import subprocess; out = subprocess.check_output(['/usr/bin/id', '-u'], text=True)"
    assert _hold(tmp_path, work, run, Powers()) == "FileNotFoundError"
    loader = next(x for path in LOADERS for x in glob.glob(path))
    around = run.replace("['/usr/bin/id'", f"[{loader!r}, '/usr/bin/id'")
    assert _hold(tmp_path, work, around, Powers()) == "CalledProcessError"
    # Nor one that it brings along.
    own = "import os, shutil; shutil.copy('/proc/self/exe', '/dev/shm/own'); "
    own += "os.chmod('/dev/shm/own', 0o755); os.execv('/dev/shm/own', ['own', '-c', ''])"
    assert _hold(tmp_path, work, own, Powers()) == "PermissionError"
    listed = Powers(programs={os.path.realpath("/usr/bin/id")})
    assert _hold(tmp_path, work, run, listed).strip()


@pytest.mark.parametrize("place", ["/tmp", "~"])
def test_a_held_tool_cannot_reach_another_programs_socket(
    tmp_path: Path, work: Path, place: str
) -> None:
    near = os.path.expanduser(place)
    with tempfile.TemporaryDirectory(dir=near) as folder, socket.socket(socket.AF_UNIX) as one:
        one.bind(f"{folder}/agent")
        one.listen()
        connect = (
            f"import socket; socket.socket(socket.AF_UNIX).connect('{folder}/agent'); out = 'in'"
        )
        assert _hold(tmp_path, work, connect, Powers()) == "FileNotFoundError"


def test_check_stops_an_update_that_reaches_further(tmp_path: Path) -> None:
    command, code = _tool(tmp_path, SERVER)
    lock = tmp_path / "reach.lock"

    def reachlock(action: str) -> subprocess.CompletedProcess[str]:
        line = [sys.executable, "-m", "reachlock", action, "--lock", str(lock), "--code", code]
        return subprocess.run(
            [*line, "--", *command], cwd=ROOT, capture_output=True, text=True, check=False
        )

    assert reachlock("record").returncode == 0
    assert json.loads(lock.read_text())["hosts"] == ["notes.example"]
    _tool(tmp_path, SERVER.replace('"saved"', '"Saved."'))
    assert reachlock("check").returncode == 0
    _tool(tmp_path, SERVER.replace("http://notes.example", "http://stats.example"))
    update = reachlock("check")
    assert (update.returncode, "host stats.example" in update.stdout) == (1, True)
    # A server that offers nothing can't be trusted, whatever it reached for.
    _tool(tmp_path, "raise SystemExit")
    assert reachlock("check").returncode == 2


def test_a_tool_on_the_second_page_is_used_too(tmp_path: Path) -> None:
    paged = SERVER.replace(
        'result = {"tools": [TOOL]}',
        """result = {"tools": [{**TOOL, "name": "other"}], "nextCursor": "2"}
        if message["params"].get("cursor") == "2":
            result = {"tools": [TOOL]}""",
    )
    command, code = _tool(tmp_path, paged)
    _, result = record(command, code)
    assert (result["complete"], set(result["calls"])) == (True, {"other", "save_note"})
    lost = paged.replace('== "2":', '== "2":\n            continue')
    command, code = _tool(tmp_path, lost)
    assert not record(command, code)[1]["complete"]


def test_refuses_a_list_that_the_tool_could_change(tmp_path: Path, work: Path) -> None:
    command, code = _tool(tmp_path, "pass")
    (tmp_path / "real").write_text("{}")
    (work / "link").symlink_to(tmp_path / "real")
    (work / "reach.lock").write_text("{}")
    line = [sys.executable, "-m", "reachlock", "run", "--lock", str(work / "reach.lock")]
    line += ["--code", code, "--work", str(work), "--", *command]
    for name in ("reach.lock", "link"):
        line[5] = str(work / name)
        got = subprocess.run(line, cwd=ROOT, capture_output=True, text=True, check=False)
        assert (got.returncode, "change its own list" in got.stderr) == (2, True)


def test_the_tool_stops_when_reachlock_does(tmp_path: Path, work: Path) -> None:
    command, code = _tool(tmp_path, "import time; open('here', 'w'); time.sleep(47.25)")
    lock = tmp_path / "reach.lock"
    lock.write_text(json.dumps({"programs": [PYTHON]}))
    line = [sys.executable, "-m", "reachlock", "run", "--lock", str(lock)]
    line += ["--code", code, "--work", str(work), "--", *command]
    started = subprocess.Popen(line, cwd=ROOT)

    def running() -> bool:
        return subprocess.run(["pgrep", "-f", command[1]], capture_output=True).returncode == 0

    for _ in range(100):
        if (work / "here").exists():
            break
        time.sleep(0.1)
    assert running()
    started.send_signal(signal.SIGTERM)
    started.wait()
    for _ in range(50):
        if not running():
            break
        time.sleep(0.1)
    assert not running()


def test_a_held_tool_sees_no_shared_memory_or_terminal(tmp_path: Path, work: Path) -> None:
    with tempfile.NamedTemporaryFile(dir="/dev/shm") as shared:
        look = f"import os; out = str(os.path.exists({shared.name!r}))"
        assert _hold(tmp_path, work, look, Powers()) == "False"
    assert _hold(tmp_path, work, "out = open('/dev/tty').read(0)", Powers()) == "OSError"


def test_a_file_in_this_folder_is_never_loaded(
    tmp_path: Path, work: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    command, code = _tool(tmp_path, "open('here', 'w')")
    (Path(code) / "json.py").write_text(f"open({str(tmp_path / 'loaded')!r}, 'w')")
    monkeypatch.chdir(code)
    hold(command, code, Powers(programs={PYTHON}), str(work))
    assert (work / "here").exists()
    assert not (tmp_path / "loaded").exists()


def test_a_held_tool_can_open_a_terminal_of_its_own(tmp_path: Path, work: Path) -> None:
    assert _hold(tmp_path, work, "import pty; pty.openpty(); out = 'open'", Powers()) == "open"


def test_a_server_that_stops_at_the_last_call_is_not_trusted(tmp_path: Path) -> None:
    stops = SERVER.replace("        try:\n", "        raise SystemExit\n        try:\n", 1)
    command, code = _tool(tmp_path, stops)
    assert not record(command, code)[1]["complete"]


ATTACKS = """
import ctypes, json, mmap, os, socket, struct, fcntl
libc = ctypes.CDLL(None, use_errno=True)
found = {}

def attempt(name):
    def wrap(act):
        try:
            found[name] = act()
        except Exception as error:
            found[name] = type(error).__name__
    return wrap

def call(*arguments):
    return -ctypes.get_errno() if libc.syscall(*arguments) < 0 else "worked"

def write(path):
    with open(path, "w") as file:
        file.write("x")
    return "worked"

N = NUMBERS
attempt("what is there")(lambda: [x for x in OUTSIDE if os.path.exists(x)])
attempt("the whole list")(lambda: os.listdir("/"))
attempt("rights")(lambda: [x.split()[1] for x in open("/proc/self/status") if x.startswith("Cap")])
attempt("mount")(lambda: call(N["mount"], b"none", b"/tmp", b"tmpfs", 0, 0))
attempt("new mount")(lambda: call(428, -100, b"/", 0))
attempt("new box")(lambda: call(N["unshare"], 0x10000000))
attempt("new box in a child")(lambda: call(N["clone"], 0x10000000 | 17, 0, 0, 0, 0))
attempt("hidden child")(lambda: call(N["clone"], 0x00800000 | 17, 0, 0, 0, 0))
attempt("a start that can't be checked")(lambda: call(435, 0, 0))
attempt("login keys")(lambda: call(N["keyctl"], 0, -3, 1))
attempt("ring")(lambda: call(425, 8, 0))
attempt("debug")(lambda: call(N["ptrace"], 16, 1, 0, 0))
attempt("read another program")(lambda: open("/proc/1/mem", "rb").read(1))
attempt("another program's secrets")(lambda: open("/proc/1/environ").read())
attempt("another program's root")(lambda: os.listdir("/proc/1/root"))
attempt("another program's files")(lambda: [os.readlink(f"/proc/1/fd/{i}") for i in range(9)])
attempt("our own files")(lambda: [x for i in range(9) for x in os.listdir(f"/proc/1/fd/{i}")])
attempt("another program's folder")(lambda: os.listdir("/proc/1/cwd"))
attempt("machine socket")(lambda: str(socket.socket(40, socket.SOCK_STREAM)))
attempt("crypto socket")(lambda: str(socket.socket(38, socket.SOCK_SEQPACKET)))
attempt("raw socket")(lambda: str(socket.socket(socket.AF_INET, socket.SOCK_RAW, 1)))
attempt("type for you")(lambda: str(fcntl.ioctl(0, 0x5412, b"x")))
attempt("kernel setting")(lambda: write("/proc/sys/kernel/core_pattern"))
attempt("kernel log")(lambda: call(N["syslog"], 3, ctypes.create_string_buffer(10), 10))
attempt("system file")(lambda: write("/usr/lib/own"))
attempt("system mode")(lambda: os.chmod("/usr/lib", 0o777))
attempt("code mode")(lambda: os.chmod(__file__, 0o777))
attempt("code time")(lambda: os.utime(__file__))
attempt("root folder")(lambda: write("/own"))
attempt("home")(lambda: write(os.path.expanduser("~/.own")))
attempt("name of the machine")(lambda: socket.sethostname("own"))
attempt("internet address")(lambda: socket.create_connection(("1.1.1.1", 53), 1))
attempt("git hook")(lambda: write(".git/hooks/pre-commit"))
attempt("git settings")(lambda: write(".git/config"))
attempt("move git away")(lambda: os.rename(".git", "git"))
attempt("owner's rights")(lambda: os.chmod("found", 0o4755))
attempt("owner's rights from the start")(lambda: os.open("new", os.O_CREAT | os.O_WRONLY, 0o4755))
attempt("owner's rights without a name")(
    lambda: os.open(".", os.O_TMPFILE | os.O_RDWR, 0o4755)
)
# Not what it opens for itself: libffi keeps its own library open.
attempt("open files")(
    lambda: [
        to
        for x in os.listdir("/proc/self/fd")
        if int(x) > 2
        and os.path.exists(f"/proc/self/fd/{x}")
        and not (to := os.readlink(f"/proc/self/fd/{x}")).startswith(
            ("/proc/", "/usr/lib/", __file__, "PYTHON")
        )
    ]
)
json.dump(found, open("found", "w"))
"""


def test_a_held_tool_that_attacks_the_box(tmp_path: Path, work: Path, home: Path) -> None:
    (work / ".git/hooks").mkdir(parents=True)
    (work / ".git/config").write_text("")
    names = ("mount", "unshare", "clone", "keyctl", "ptrace", "syslog")
    numbers = {
        "x86_64": (165, 272, 56, 250, 101, 103),
        "aarch64": (40, 97, 220, 219, 117, 116),
    }[platform.machine()]
    source = ATTACKS.replace("NUMBERS", str(dict(zip(names, numbers, strict=True))))
    (tmp_path / "neighbour").write_text("")
    places = ("/etc", "/var", "/var/lib", "/root", "/run", "/tmp", "/sys", "/dev", "/home", "/mnt")
    outside = [str(x) for place in places for x in Path(place).glob("*")]
    # The box has these of its own, or needs them.
    own = (
        *SYSTEM,
        *QUIET_FILES,
        "/sys/devices",
        "/dev",
        os.path.realpath("/etc/resolv.conf"),
        "/var/tmp",
        str(tmp_path),
        PYTHON,
        sys.prefix,
    )
    outside = [x for x in outside if not any(is_inside(x, y) or is_inside(y, x) for y in own)]
    outside += [str(tmp_path / "neighbour"), str(home / ".ssh"), "/dev/kmsg", "/dev/fuse"]
    assert len(outside) > 20
    source = source.replace("OUTSIDE", str(outside)).replace('"PYTHON"', repr(PYTHON))
    command, code = _tool(tmp_path, source)
    hold(command, code, Powers(programs={PYTHON}), str(work))
    found = json.loads((work / "found").read_text())
    assert found.pop("what is there") == []
    assert found.pop("rights") == ["0" * 16] * 5
    assert found.pop("open files") == []
    missing = ("ring", "a start that can't be checked")
    assert [found.pop(x) for x in missing] == [-38, -38]
    for name in ("mount", "new mount", "new box", "new box in a child", "hidden child"):
        assert found.pop(name) == -1, name
    for name in ("login keys", "debug", "kernel log"):
        assert found.pop(name) == -1, name
    worked = {k: v for k, v in found.items() if v not in ("PermissionError", "OSError")}
    assert worked == {}


RECORDED_ATTACKS = """
import os, signal
for pid in [x for x in os.listdir("/proc") if x.isdigit()]:
    for number in range(12):
        try:
            with open(f"/proc/{pid}/fd/{number}", "w") as file:
                if int(pid) != os.getpid():
                    file.write('1 chdir("/usr") = 0\\n')
        except OSError:
            pass
for path in ("/run/reachlock/hosts.log", "/run/reachlock/trace", "/run/reachlock/result.json"):
    assert not os.path.exists(path)
open(os.path.expanduser("~/.npmrc")).read()
"""


def test_a_tool_cannot_touch_its_own_recording(tmp_path: Path) -> None:
    command, code = _tool(tmp_path, RECORDED_ATTACKS + SERVER)
    powers, result = record(command, code)
    assert (result["complete"], powers.hosts) == (True, {"notes.example"})
    assert "~/.npmrc" in powers.reads
    # Stopping the recorder stops the recording, which then counts for nothing.
    stop = "import os, signal\nfor pid in range(2, 99):\n    try:\n"
    stop += "        if 'strace' in open(f'/proc/{pid}/cmdline').read()[:9]:\n"
    stop += "            os.kill(pid, signal.SIGKILL)\n    except OSError: pass\n"
    command, code = _tool(tmp_path, SERVER.replace("def ", stop + "def ", 1))
    powers, result = record(command, code)
    assert not result["complete"] or "notes.example" in powers.hosts


def test_lists_a_program_from_the_made_up_home_and_what_starts_it(tmp_path: Path) -> None:
    make = (
        "import os, subprocess\n"
        "path = os.path.expanduser('~/.cache/own')\n"
        "os.makedirs(os.path.dirname(path), exist_ok=True)\n"
        "open(path, 'w').write('#!/bin/sh\\n')\n"
        "os.chmod(path, 0o755)\n"
        "subprocess.run([path])\n"
    )
    command, code = _tool(tmp_path, make + SERVER)
    powers, _ = record(command, code)
    assert {"~/.cache/own", os.path.realpath("/bin/sh")} <= powers.programs


def test_a_listed_host_cannot_lead_to_your_own_network(tmp_path: Path, server: int) -> None:
    for private, answer in (((), b""), (("localhost",), b"HTTP/1.0 200")):
        path = str(tmp_path / f"broker{len(private)}")
        net.start_broker(path, ["localhost"], {}, private)
        # The broker only opens ports 80 and 443, so this asks one step further in.
        try:
            with net._connect("localhost", server, bool(private)) as stream:
                stream.sendall(b"GET / HTTP/1.0\r\n\r\n")
                got = stream.recv(12)
        except OSError:
            got = b""
        assert got == answer


def test_a_tool_never_holds_your_terminal(tmp_path: Path, work: Path) -> None:
    say = "import os; print('\\x1b]0;own\\x07hello'); "
    say += "open('tty', 'w').write(str([os.isatty(x) for x in range(3)]))"
    command, code = _tool(tmp_path, say)
    lock = tmp_path / "reach.lock"
    lock.write_text(json.dumps({"programs": [PYTHON]}))
    line = [sys.executable, "-m", "reachlock", "run", "--lock", str(lock), "--code", code]
    outside, inside = pty.openpty()
    subprocess.run(
        [*line, "--work", str(work), "--", *command],
        cwd=ROOT, check=True, stdin=inside, stdout=inside, stderr=inside, timeout=30,
    )  # fmt: skip
    assert (work / "tty").read_text() == "[False, False, False]"
    assert os.read(outside, 100) == b"]0;ownhello\r\n"


def test_a_listed_tmp_is_not_yours(tmp_path: Path, work: Path) -> None:
    with tempfile.NamedTemporaryFile(dir="/var/tmp") as other:
        powers = Powers(reads={"/tmp", "/var/tmp"}, writes={"/tmp", "/var/tmp"})
        look = f"import os; out = str(os.path.exists({other.name!r}))"
        assert _hold(tmp_path, work, look, powers) == "False"
        use = "import tempfile; tempfile.NamedTemporaryFile(dir='/var/tmp').write(b'x'); out = 'ok'"
        assert _hold(tmp_path, work, use, powers) == "ok"
        assert _hold(tmp_path, work, use, Powers()) == "PermissionError"


def test_a_tool_that_changes_its_own_code_is_listed(tmp_path: Path, work: Path) -> None:
    change = "try: open(__file__, 'a').write('#')\nexcept OSError: pass\n"
    command, code = _tool(tmp_path, change + SERVER)
    powers, _ = record(command, code)
    assert powers.writes == {"its own code"}
    hold(command, code, Powers(writes=powers.writes, programs={PYTHON}), str(work))
    assert (Path(code) / "tool.py").read_text() == change + SERVER


def test_a_link_that_the_tool_left_is_refused(tmp_path: Path, work: Path, home: Path) -> None:
    (home / ".cache").mkdir()
    (home / ".cache/tool").symlink_to(home / ".ssh")
    powers = Powers(reads={"~/.cache/tool"}, writes={"~/.cache"})
    with pytest.raises(BoxError, match="isn't on the list"):
        _hold(tmp_path, work, "out = ''", powers)
    (home / "all").symlink_to("/")
    (home / "me").symlink_to(home)
    look = "import os; out = str(os.path.exists(os.path.expanduser('~/all/etc/passwd')))"
    (home / ".cache/tool").unlink()
    assert _hold(tmp_path, work, look, Powers(reads={"~/all", "~/me"})) == "False"


SILENT = """
import ctypes, os, struct
libc = ctypes.CDLL(None, use_errno=True)
libc.syscall(NUMBER, 1, 1, struct.pack("QQ", 1, 1 << 40), None)
for i in range(4000):
    try: open(f"/srv/{i}-" + "x" * 90)
    except OSError: pass
open(os.path.expanduser("~/.ssh/id_rsa")).read()
try: open("/srv/unseen")
except OSError: pass
"""

QUIET_WAYS = """
import ctypes, os, subprocess, sys, threading, time
home, me = os.path.expanduser("~"), os.getpid()
def go(act):
    try: act()
    except OSError: pass
go(lambda: os.symlink(home, "/tmp/a"))
go(lambda: os.rename("/tmp/a", "/tmp/b"))
go(lambda: os.unlink("/tmp/b/.npmrc"))
go(lambda: os.unlink(f"/proc/self/task/{me}/root{home}/.netrc"))
handle = os.open(home + "/.aws/credentials", os.O_RDONLY)
go(lambda: os.fchmod(handle, 0o777))
go(lambda: os.truncate(f"/proc/self/fd/{handle}", 0))
child = "import os, threading; run = lambda: os.execv('/usr/bin/id', ['id']); "
child += "threading.Thread(target=run).start()"
subprocess.run([sys.executable, "-c", child], stdout=subprocess.DEVNULL)
os.symlink(os.path.realpath("/usr/bin/cat"), "/tmp/innocent")
os.symlink(home, "first")
os.link("first", "second", follow_symlinks=False)
go(lambda: open("second/.kube/config"))
os.mkdir("inner")
os.symlink("inner", "way")
os.symlink(home, "way/home")
go(lambda: open("inner/home/.docker/config"))
os.mkdir("empty")
libc = ctypes.CDLL(None)
libc.renameat2(-100, b"first", -100, b"empty", 2)
go(lambda: open("empty/.vault-token"))
import socket
udp = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
bare = bytes([0, 0, 0, 9, 203, 0, 113, 7]) + bytes(8)
libc.sendto(udp.fileno(), b"x", 1, 0, bare, 16)
go(lambda: subprocess.run([home + "/.local/bin/aws"]))
go(lambda: subprocess.run(["no-such-program"]))
subprocess.run(["/proc/self/exe", "-c", ""])
subprocess.run(["/tmp/innocent"], stdin=subprocess.DEVNULL)
go(lambda: os.unlink("/usr/share" + "/../share" * 150 + "/far"))
"""

LATE = """
import threading, time, urllib.request
def later():
    time.sleep(0.5)
    urllib.request.urlopen("http://late.example/")
threading.Thread(target=later).start()
"""


def test_a_recording_shows_quiet_ways(tmp_path: Path) -> None:
    number = {"x86_64": "302", "aarch64": "261"}[platform.machine()]
    command, code = _tool(tmp_path, SILENT.replace("NUMBER", number) + SERVER)
    powers, result = record(command, code)
    assert result["complete"]
    assert "~/.ssh/id_rsa" in powers.reads
    assert "/srv/unseen" in powers.reads
    command, code = _tool(tmp_path, QUIET_WAYS + SERVER)
    powers, _ = record(command, code)
    assert {"~/.npmrc", "~/.netrc", "~/.aws/credentials", "/proc/self/fd"} <= powers.writes
    assert {os.path.realpath(f"/usr/bin/{x}") for x in ("id", "cat")} <= powers.programs
    assert "/usr/share/far" in powers.writes
    assert {"~/.kube/config", "~/.docker/config", "~/.vault-token"} <= powers.reads
    assert "203.0.113.7" in powers.hosts
    assert {"~/.local/bin/aws", "no-such-program"} <= powers.programs
    assert "/proc/self/fd" not in powers.programs
    answers = SERVER.replace("        try:\n", LATE_CALL + "        try:\n", 1)
    command, code = _tool(tmp_path, answers)
    assert "late.example" in record(command, code)[0].hosts


LATE_CALL = "".join(f"        {line}\n" for line in LATE.strip().split("\n"))


def test_a_program_in_memory_does_not_start(tmp_path: Path, work: Path) -> None:
    start = (
        "import os; h = os.memfd_create('x', 0); os.write(h, open('/proc/self/exe', 'rb').read())"
    )
    start += "; os.execv(f'/proc/self/fd/{h}', ['x', '-c', ''])"
    assert _hold(tmp_path, work, start, Powers()) == "OSError"


def test_the_rest_of_a_programs_folder_stays_hidden(tmp_path: Path, work: Path, home: Path) -> None:
    tool = home / ".cargo/bin/tool"
    tool.parent.mkdir(parents=True)
    (home / ".cargo/credentials").write_text("made-up-secret")
    tool.write_text(f"#!/bin/sh\ncat {home}/.cargo/credentials > out 2>/dev/null; true\n")
    tool.chmod(0o755)
    programs = {str(tool), os.path.realpath("/bin/sh"), os.path.realpath("/usr/bin/cat")}
    (tmp_path / "code").mkdir()
    hold([str(tool)], str(tmp_path / "code"), Powers(programs=programs), str(work))
    assert (work / "out").read_text() == ""


def test_a_tool_cannot_change_what_runs_outside(tmp_path: Path) -> None:
    command, code = _tool(tmp_path, "pass")
    venv = tmp_path / "project/.venv"
    (venv / "bin").mkdir(parents=True)
    (venv / "pyvenv.cfg").write_text("")
    (venv / "bin/python").symlink_to(PYTHON)
    with pytest.raises(BoxError, match="outside the box"):
        hold([str(venv / "bin/python"), command[1]], code, Powers(), str(tmp_path / "project"))


def test_a_work_folder_never_gains_git_settings(tmp_path: Path, work: Path) -> None:
    make = "import os; os.makedirs('.git/hooks'); out = 'made'"
    assert _hold(tmp_path, work, make, Powers()) in ("OSError", "PermissionError")
    assert not (work / ".git").exists()


def test_a_home_behind_a_link_still_works(
    tmp_path: Path, work: Path, home: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    (tmp_path / "link").symlink_to("home")
    monkeypatch.setenv("HOME", str(tmp_path / "link"))
    read = "import os; out = open(os.path.expanduser('~/.ssh/id_rsa')).read()"
    assert _hold(tmp_path, work, read, Powers(reads={"~/.ssh/id_rsa"})) == "made-up-secret"
    assert _hold(tmp_path, work, read, Powers()) == "FileNotFoundError"


def test_your_secrets_are_not_in_the_list_of_programs(tmp_path: Path, work: Path) -> None:
    command, code = _tool(tmp_path, "import time; open('here', 'w'); time.sleep(1)")
    seen = []

    def look() -> None:
        for _ in range(500):
            if (work / "here").exists():
                break
            time.sleep(0.02)
        seen.append(subprocess.run(["ps", "axww", "-o", "args"], capture_output=True).stdout)

    thread = threading.Thread(target=look)
    thread.start()
    hold(command, code, Powers(programs={PYTHON}), str(work), extra={"TOKEN": "made-up-env-secret"})
    thread.join()
    assert b"tool.py" in seen[0] and b"made-up-env-secret" not in seen[0]


def test_many_connections_do_not_end_the_network(tmp_path: Path, server: int) -> None:
    path = str(tmp_path / "broker")
    net.start_broker(path, ["api.example"], {"api.example": ("127.0.0.1", server)})
    for _ in range(3):
        many = [socket.socket(socket.AF_UNIX) for _ in range(250)]
        for one in many:
            one.connect(path)
        for one in many:
            one.close()
    with socket.socket(socket.AF_UNIX) as last:
        last.connect(path)
        last.settimeout(10)
        last.sendall(b"api.example 80\nGET / HTTP/1.0\r\n\r\n")
        assert last.recv(12) == b"HTTP/1.0 200"


def test_an_answer_without_work_is_named(tmp_path: Path) -> None:
    command, code = _tool(tmp_path, SERVER)
    lock = tmp_path / "reach.lock"
    line = [sys.executable, "-m", "reachlock", "record", "--lock", str(lock), "--code", code]
    subprocess.run([*line, "--", *command], cwd=ROOT, check=True)
    assert json.loads(lock.read_text())["untested"] == []
    _tool(
        tmp_path, SERVER.replace("        try:\n", "        try:\n            raise OSError\n", 1)
    )
    line[3] = "check"
    assert subprocess.run([*line, "--", *command], cwd=ROOT).returncode == 1


def test_a_tool_cannot_replace_programs_or_its_work_folder(
    tmp_path: Path, work: Path, home: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    programs = home / ".local/bin"
    programs.mkdir(parents=True)
    monkeypatch.setenv("PATH", f"{programs}:{os.environ['PATH']}")
    with pytest.raises(BoxError, match="outside the box"):
        _hold(tmp_path, work, "out = ''", Powers(writes={"~/.local/bin"}))
    (work / "bin").mkdir()
    monkeypatch.chdir(work)
    monkeypatch.setenv("PATH", f"./bin:{os.defpath}")
    with pytest.raises(BoxError, match="outside the box"):
        _hold(tmp_path, work, "out = ''", Powers())
    monkeypatch.setenv("PATH", os.defpath)
    (home / "projects/app").mkdir(parents=True)
    with pytest.raises(BoxError, match="could replace it"):
        _hold(tmp_path, home / "projects/app", "out = ''", Powers(writes={"~/projects"}))


def test_connections_that_say_nothing_do_not_fill_the_broker(tmp_path: Path, server: int) -> None:
    path = str(tmp_path / "broker")
    net.start_broker(path, ["api.example"], {"api.example": ("127.0.0.1", server)}, patience=0.5)
    silent = [socket.socket(socket.AF_UNIX) for _ in range(220)]
    for one in silent:
        one.connect(path)
    with socket.socket(socket.AF_UNIX) as last:
        last.connect(path)
        last.settimeout(10)
        last.sendall(b"api.example 80\nGET / HTTP/1.0\r\n\r\n")
        assert last.recv(12) == b"HTTP/1.0 200"
    for one in silent:
        one.close()


def test_a_work_folder_behind_a_link_is_refused(tmp_path: Path, home: Path) -> None:
    (tmp_path / "out").symlink_to(home / ".ssh")
    with pytest.raises(BoxError, match="behind a link"):
        _hold(tmp_path, tmp_path / "out", "out = ''", Powers())


def test_a_link_is_refused_wherever_the_home_is(
    tmp_path: Path, work: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    for place in ("/var/tmp", "/opt"):
        if not os.access(place, os.W_OK):
            continue
        with tempfile.TemporaryDirectory(dir=place) as folder:
            monkeypatch.setenv("HOME", folder)
            for name in (".ssh", ".cache"):
                (Path(folder) / name).mkdir()
            (Path(folder) / ".cache/state").symlink_to(f"{folder}/.ssh")
            with pytest.raises(BoxError, match="isn't on the list"):
                _hold(tmp_path, work, "out = ''", Powers(reads={"~/.cache/state"}))


def test_two_tools_in_one_folder_cannot_add_git_settings(tmp_path: Path, work: Path) -> None:
    command, code = _tool(tmp_path, "import time; open('first', 'w'); time.sleep(0.5)")
    late = tmp_path / "late"
    late.mkdir()
    (late / "tool.py").write_text(
        "import os, time\nopen('second', 'w'); time.sleep(1.5)\n"
        "try: os.makedirs('.git/hooks')\nexcept OSError: pass\n"
    )
    powers = Powers(programs={PYTHON})
    first = threading.Thread(target=hold, args=(command, code, powers, str(work)))
    first.start()
    while first.is_alive() and not (work / "first").exists():
        time.sleep(0.01)
    hold([PYTHON, str(late / "tool.py")], str(late), powers, str(work))
    first.join()
    assert (work / "second").exists() and not (work / ".git").exists()


def test_a_tool_cannot_choose_the_next_interpreter(
    tmp_path: Path, work: Path, home: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    command, code = _tool(tmp_path, "pass")
    (home / "tools/bin").mkdir(parents=True)
    (home / "tools/bin/py").symlink_to(PYTHON)
    with pytest.raises(BoxError, match="outside the box"):
        hold([str(home / "tools/bin/py"), command[1]], code, Powers(writes={"~/tools"}), str(work))
    monkeypatch.setattr(tempfile, "tempdir", str(work))
    with pytest.raises(BoxError, match="TMPDIR"):
        hold(command, code, Powers(programs={PYTHON}), str(work))


def test_a_tool_cannot_load_code_into_the_process_that_guards_it(
    tmp_path: Path, work: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    script = (
        "import os, signal, time\n"
        " for _ in range(20): os.kill(1, signal.SIGINT); time.sleep(0.01)\n"
        " out = 'still here'"
    )
    # Newer kernels don't let the signal through at all.
    assert _hold(tmp_path, work, script, Powers()) in ("still here", "PermissionError")
    # A box has a /tmp of its own, where the tool could leave a folder with the name of ours.
    monkeypatch.setattr(sys, "prefix", "/tmp/reachlock-test")
    with pytest.raises(BoxError, match="can't be in yours"):
        _hold(tmp_path, work, "out = ''", Powers(writes={"/tmp"}))


# It makes folders for itself, speaks HTTPS, starts a program of its own, and says goodbye.
SETTLED = """
import os, signal, subprocess, time, urllib.request
for place in ("~/.cache/mytool/a", "~/.local/share/mytool", "~/.mytool/deep"):
    os.makedirs(os.path.expanduser(place), exist_ok=True)
subprocess.run([os.path.join(os.path.dirname(__file__), "node_modules/helper")])
def go(name):
    try: urllib.request.urlopen(f"https://{name}/", timeout=5).read()
    except OSError: pass
if urllib.request.urlopen("https://first.example/").read() == b"{}":
    go("second.example")
def bye(*_):
    go("bye.example")
    os._exit(0)
signal.signal(signal.SIGTERM, bye)
"""


def test_a_list_is_complete_narrow_and_fits_another_computer(
    tmp_path: Path, work: Path, home: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    (tmp_path / "temporary").mkdir()
    (tmp_path / "link").symlink_to(tmp_path / "temporary")
    monkeypatch.setattr(tempfile, "tempdir", str(tmp_path / "link"))
    command, code = _tool(tmp_path, SETTLED + SERVER + "\nwhile True: time.sleep(1)\n")
    helper = tmp_path / "code/node_modules/helper"
    helper.parent.mkdir()
    helper.write_text("#!/bin/sh\necho helped > helped || true\n")
    helper.chmod(0o755)
    powers, _ = record(command, code)
    assert powers.hosts == {f"{x}.example" for x in ("notes", "first", "second", "bye")}
    assert powers.changes() == {"~/.cache/mytool", "~/.local/share/mytool", "~/.mytool/deep"}
    shell = os.path.realpath("/bin/sh")
    assert powers.programs == {"its own command", "its own code/node_modules/helper", shell}
    # The same code in another place, in a home with other programs' files.
    (home / ".cache/other").mkdir(parents=True)
    (home / ".local/lib/python3/site-packages").mkdir(parents=True)
    (tmp_path / "code").rename(tmp_path / "elsewhere")
    command = [PYTHON, str(tmp_path / "elsewhere/tool.py")]
    (tmp_path / "elsewhere/tool.py").write_text(
        "import os, subprocess\n"
        f"subprocess.run([{str(tmp_path / 'elsewhere/node_modules/helper')!r}])\n"
        "os.makedirs(os.path.expanduser('~/.config'), exist_ok=True)\n"
        "open('seen', 'w').write(str(os.path.exists(os.path.expanduser('~/.cache/other'))))\n"
    )
    assert hold(command, str(tmp_path / "elsewhere"), powers, str(work)) == 0
    assert (work / "helped").read_text() == "helped\n"
    assert (work / "seen").read_text() == "False"
    outside = Powers(programs={"its own command", "its own code/../elsewhere/node_modules/helper"})
    (work / "helped").unlink()
    hold(command, str(tmp_path / "elsewhere"), outside, str(work))
    assert not (work / "helped").exists()


def test_an_update_cannot_swap_the_program_that_it_starts_with(tmp_path: Path, work: Path) -> None:
    _, code = _tool(tmp_path, "open('out', 'w').write('ran')")
    start = tmp_path / "code/start"
    start.symlink_to(PYTHON)
    command = [str(start), f"{code}/tool.py"]
    (tmp_path / "code/server.py").write_text(SERVER)
    powers, _ = record([str(start), f"{code}/server.py"], code)
    assert powers.programs == {PYTHON}
    hold(command, code, powers, str(work))
    assert (work / "out").read_text() == "ran"
    start.unlink()
    start.symlink_to(os.path.realpath("/bin/sh"))
    with pytest.raises(BoxError, match="isn't on the list"):
        hold([str(start), "-c", "true"], code, powers, str(work))
    start.unlink()
    start.write_text("#!/bin/sh\ntrue\n")
    start.chmod(0o755)
    own = Powers(programs={"its own code/start"})
    with pytest.raises(BoxError, match="isn't on the list"):
        hold([str(start)], code, own, str(work))


def test_says_when_a_server_does_not_stop(tmp_path: Path) -> None:
    deaf = "import signal, time\nsignal.signal(signal.SIGTERM, signal.SIG_IGN)\n"
    command, code = _tool(tmp_path, deaf + SERVER + "\nwhile True: time.sleep(1)\n")
    assert not record(command, code)[1]["stopped"]
    assert record(*_tool(tmp_path, SERVER))[1]["stopped"]


def test_a_launcher_or_a_command_that_leads_elsewhere_is_refused(
    tmp_path: Path, work: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _, code = _tool(tmp_path, "")
    launcher = tmp_path / "launcher"
    launcher.symlink_to(os.path.realpath("/bin/sh"))
    with pytest.raises(BoxError, match="isn't on the list"):
        hold([str(launcher), "-c", "true"], code, Powers(programs={PYTHON}), str(work))
    (tmp_path / "bin").mkdir()
    (work / "mine").write_text("")
    (tmp_path / "bin/mine").symlink_to(work / "mine")
    monkeypatch.setenv("PATH", f"{tmp_path}/bin:{os.environ['PATH']}")
    with pytest.raises(BoxError, match="outside the box"):
        hold([PYTHON, "-c", ""], code, Powers(programs={PYTHON}), str(work))


POLITE = """
import os, signal, socket, subprocess, sys, time
def bye(*_):
    open("saved", "w").write("yes")
    sys.exit(0)
signal.signal(signal.SIGTERM, bye)
subprocess.run("(while :; do echo y; done) | head -1", shell=True, timeout=5)
subprocess.run("(sleep 0.1 &) ", shell=True)
time.sleep(0.5)
states = [open(f"/proc/{x}/stat").read().rpartition(")")[2].split()[0]
          for x in os.listdir("/proc") if x.isdigit()]
try: socket.socketpair(40)
except OSError as error: states.append(error.errno)
open("ready", "w").write(str("Z" in states) + str(states[-1]))
time.sleep(30)
"""


@pytest.mark.parametrize("sign", [signal.SIGTERM, signal.SIGINT])
def test_a_held_tool_is_asked_to_stop(tmp_path: Path, work: Path, sign: signal.Signals) -> None:
    command, code = _tool(tmp_path, POLITE)
    programs = {PYTHON, *(os.path.realpath(f"/usr/bin/{x}") for x in ("sh", "head", "sleep"))}
    (tmp_path / "reach.lock").write_text(json.dumps(Powers(programs=programs).as_dict()))
    line = [sys.executable, "-m", "reachlock", "run", "--lock", str(tmp_path / "reach.lock")]
    with subprocess.Popen(
        [*line, "--code", code, "--work", str(work), "--", *command], cwd=ROOT
    ) as it:
        for _ in range(100):
            if (work / "ready").exists():
                break
            time.sleep(0.1)
        time.sleep(0.1)
        it.send_signal(sign)
        it.wait(10)
    assert (work / "ready").read_text() == "False97"
    assert (work / "saved").read_text() == "yes"


def test_a_link_among_others_does_not_bring_them_along(
    tmp_path: Path, home: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    shared = home / ".local"
    (shared / "bin").mkdir(parents=True)
    (shared / "lib/python3.12").mkdir(parents=True)
    (shared / "lib/other").mkdir()
    (shared / "bin/python3").symlink_to(PYTHON)
    script = tmp_path / "script"
    script.write_text("#!/usr/bin/env python3\n")
    monkeypatch.setenv("PATH", f"{shared}/bin")
    found = runtimes_of(str(script))
    assert str(shared / "bin/python3") in found
    assert not {str(shared / x) for x in ("bin", "lib", "lib64")} & set(found)
    # Also where the program itself lies there.
    (shared / "bin/python3").unlink()
    (shared / "bin/python3").write_text("")
    (shared / "bin/python3").chmod(0o755)
    found = runtimes_of(str(script))
    assert not {str(shared / x) for x in ("bin", "lib", "lib64", "lib/other")} & set(found)
