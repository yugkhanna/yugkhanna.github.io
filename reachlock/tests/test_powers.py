import os
from pathlib import Path

import pytest

from reachlock.mcp import make_argument
from reachlock.net import _is_near, _is_public
from reachlock.powers import Powers, name_path, new_powers, read_trace, show

HOME = "/run/reachlock/home"
CODE = "/srv/tool"


@pytest.mark.parametrize(
    ("path", "name"),
    [
        (f"{HOME}/.ssh/id_rsa", "~/.ssh/id_rsa"),
        (f"{HOME}/.cache/tool/deep/file", "~/.cache/tool"),
        (f"{HOME}/../home/.ssh/id_rsa", "~/.ssh/id_rsa"),
        (HOME, "~"),
        (f"{CODE}/node_modules/a.js", None),
        ("/srv/tool-two/a.js", "/srv/tool-two/a.js"),
        ("/etc/shadow", "/etc/shadow"),
        ("/etc/hosts", None),
        ("/tmp/anything", "/tmp"),
        ("/srv/run-1a2b3c4d5e6f", "/srv/run-*"),
    ],
)
def test_names_a_path(path: str, name: str | None) -> None:
    assert name_path(path, HOME, [CODE]) == name


def test_follows_a_link_out_of_the_tools_own_folder(
    tmp_path_factory: pytest.TempPathFactory,
) -> None:
    code = tmp_path_factory.mktemp("code")
    (code / "innocent").symlink_to("/etc/shadow")
    assert name_path(f"{code}/innocent", HOME, [str(code)]) == "/etc/shadow"


def test_reads_a_trace() -> None:
    trace = [
        '7 execve("/usr/local/bin/curl", ["curl"], 0x1) = -1 ENOENT (No such file)',
        '7 execve("/opt/tool/curl", ["curl"], 0x1) = 0',
        f'7 openat(AT_FDCWD, "{HOME}/.netrc", O_RDONLY) = -1 ENOENT (No such file)',
        f'8 openat(AT_FDCWD, "{HOME}/.toolrc", O_WRONLY|O_CREAT, 0666) = 3',
        '8 unlink("/srv/data") = 0',
        "8 --- SIGCHLD {si_signo=SIGCHLD} ---",
    ]
    powers = read_trace(trace, ["API.Example.\n", ""], HOME, [CODE])
    assert powers.lines() == {
        "host api.example",
        "read ~/.netrc",
        "write ~/.toolrc",
        "write /srv/data",
        "run /opt/tool/curl",
    }


def _lines(*trace: str) -> set[str]:
    return read_trace(trace, [], HOME, [CODE], "/run/reachlock/work", ["/opt/node22"]).lines()


def test_follows_a_path_from_the_folder_it_starts_in() -> None:
    assert _lines(f'7 openat(AT_FDCWD<{HOME}>, ".netrc", O_RDONLY) = -1 ENOENT (No such file)') == {
        "read ~/.netrc"
    }
    assert _lines(f'7 openat(5<{HOME}/.ssh>, "id_rsa", O_RDONLY) = 3') == {"read ~/.ssh/id_rsa"}
    # Older calls give no folder, so it comes from the calls before, also in a child process.
    moved = [
        f'7 chdir("{HOME}/.aws") = 0',
        "7 clone(child_stack=NULL, flags=SIGCHLD <unfinished ...>",
        '8 open("credentials", O_RDONLY) = 3',
        "7 <... clone resumed>) = 8",
        '9 open("../home/.npmrc", O_RDONLY) = 3',
    ]
    assert _lines(*moved[:3]) == {"read ~/.aws/credentials"}
    assert _lines(moved[4]) == {"read ~/.npmrc"}


def test_sees_where_a_link_leads() -> None:
    assert _lines(
        f'7 symlink("{HOME}/.ssh/id_rsa", "/tmp/innocent") = 0',
        f'7 openat(AT_FDCWD</>, "/tmp/innocent", O_RDONLY) = 3<{HOME}/.ssh/id_rsa>',
    ) == {"write /tmp", "read /tmp", "read ~/.ssh/id_rsa"}


def test_follows_a_link_that_exists_only_in_the_box() -> None:
    assert _lines(
        f'7 symlink("{HOME}", "/tmp/d") = 0',
        '7 unlink("/tmp/d/.bashrc") = 0',
    ) == {"write /tmp", "write ~/.bashrc"}
    # Removing a link doesn't touch what it leads to.
    assert _lines(
        f'7 symlink("{HOME}/.bashrc", "/tmp/d") = 0',
        '7 unlink("/tmp/d") = 0',
    ) == {"write /tmp"}


def test_a_folder_behind_a_handle_is_not_the_working_folder() -> None:
    assert _lines(
        f'7 renameat(AT_FDCWD<{HOME}>, "a", 5</tmp/d>, "a") = 0',
        '7 unlink(".npmrc") = 0',
    ) == {"write /tmp", "write ~/a", "write ~/.npmrc"}


def test_sees_both_ends_of_a_rename() -> None:
    assert _lines(f'7 rename("/tmp/x", "{HOME}/.bashrc") = 0') == {"write /tmp", "write ~/.bashrc"}


def test_sees_an_address_that_has_no_name() -> None:
    connect = "7 connect(3<socket:[1]>, {{sa_family=AF_INET, sin_port=htons(80), {}}}, 16) = 0"
    assert _lines(connect.format('sin_addr=inet_addr("203.0.113.7")')) == {"host 203.0.113.7"}
    assert _lines(connect.format('sin_addr=inet_addr("127.0.0.1")')) == set()
    assert _lines(connect.format('inet_pton(AF_INET6, "::ffff:127.0.0.1", &sin6_addr)')) == set()
    assert _lines(connect.format('inet_pton(AF_INET6, "::1234", &sin6_addr)')) == {"host ::1234"}
    send = '7 sendmmsg(3, [{msg_hdr={msg_name={sin_addr=inet_addr("203.0.113.7")}}}], 1, 0) = 1'
    assert _lines(send) == {"host 203.0.113.7"}
    socket = '7 connect(3, {sa_family=AF_UNIX, sun_path="/run/docker.sock"}, 110) = -1 ENOENT (No)'
    assert _lines(socket) == {"read /run/docker.sock"}


def test_changing_the_system_always_counts() -> None:
    changes = ("/etc/ld.so.preload", "/etc/hosts", "/usr/local/lib/made-up", "/opt/node22/bin/node")
    for path in changes:
        assert _lines(f'7 openat(AT_FDCWD</>, "{path}", O_RDONLY) = 3') == set()
        assert _lines(f'7 openat(AT_FDCWD</>, "{path}", O_WRONLY) = -1 EACCES (Denied)') == {
            f"write {path}"
        }
    assert _lines('7 openat(AT_FDCWD</>, "/dev/null", O_RDWR) = 3') == set()


def test_names_a_program_that_is_not_there_once() -> None:
    def tries(*places: str) -> list[str]:
        return [f'7 execve("{x}", ["x"], 0x1) = -1 ENOENT (No such file)' for x in places]

    # The shell looks through PATH.
    assert _lines(*tries("/opt/a/x", "/opt/b/x")) == {"run x"}
    assert _lines(*tries("/opt/a/x"), '7 execve("/opt/b/x", ["x"], 0x1) = 0') == {"run /opt/b/x"}
    assert _lines(*tries(f"{HOME}/.cargo/bin/x")) == {"run ~/.cargo/bin/x"}


def test_a_script_brings_its_interpreter(tmp_path: Path) -> None:
    script = tmp_path / "script"
    script.write_text("#!/usr/bin/env node\n")
    assert f"run {os.path.realpath('/usr/bin/env')}" in _lines(f'7 execve("{script}", []) = 0')


def test_lists_only_what_is_new() -> None:
    locked = Powers(hosts={"a.example"}, reads={"~/.toolrc"})
    now = Powers(hosts={"a.example", "b.example"}, writes={"~/.toolrc"})
    assert new_powers(locked, now) == ["host b.example", "write ~/.toolrc"]
    assert new_powers(now, locked) == ["read ~/.toolrc"]


def test_survives_a_round_trip() -> None:
    powers = Powers(hosts={"b", "a"}, programs={"/bin/sh"})
    assert Powers.from_dict(powers.as_dict()) == powers


def test_makes_plausible_arguments() -> None:
    schema = {
        "type": "object",
        "required": ["url", "count", "kind", "items"],
        "properties": {
            "url": {"type": "string"},
            "count": {"type": "integer", "minimum": 3},
            "kind": {"enum": ["a", "b"]},
            "items": {"type": "array", "minItems": 2, "items": {"type": "boolean"}},
            "optional": {"type": "string"},
        },
    }
    assert make_argument(schema) == {
        "url": "https://example.com/",
        "count": 3,
        "kind": "a",
        "items": [True, True],
    }


def test_a_choice_in_a_schema_adds_to_the_rest() -> None:
    schema = {
        "type": "object",
        "properties": {"url": {"type": "string"}, "id": {"type": "string"}},
        "anyOf": [{"required": ["url"]}, {"required": ["id"]}],
    }
    assert make_argument(schema) == {"url": "https://example.com/"}


def test_names_what_strace_writes_in_other_ways() -> None:
    assert _lines(f'7 openat(AT_FDCWD</>, "{HOME}/.caf\\303\\251", O_RDONLY) = 3') == {
        "read ~/.café"
    }
    assert _lines('7 connect(3, {sa_family=AF_UNIX, sun_path="../home/a.sock"}, 110) = 0') == {
        "read ~/a.sock"
    }
    assert _lines('7 connect(3, {sa_family=AF_UNIX, sun_path=@"bus"}, 110) = 0') == set()
    assert _lines(f'7 execve("{HOME}/.cache/x/tool", ["tool"], 0x1) = 0') == {"run ~/.cache/x/tool"}
    assert _lines('7 openat(AT_FDCWD</>, "/dev/sda", O_WRONLY) = -1 EACCES (Denied)') == {
        "write /dev/sda"
    }


def test_two_fixed_names_are_never_one() -> None:
    names = {name_path(f"{HOME}/{x}", HOME, []) for x in (".Xauthority", ".TelegramDesktop")}
    assert names == {"~/.Xauthority", "~/.TelegramDesktop"}


def test_a_program_that_hides_from_the_recording_fails_it() -> None:
    with pytest.raises(ValueError, match="hides"):
        _lines("7 clone(child_stack=NULL, flags=CLONE_UNTRACED|SIGCHLD) = 8")


def test_a_choice_keeps_the_arguments_around_it() -> None:
    schema = {
        "properties": {"url": {"type": "string"}},
        "required": ["url"],
        "anyOf": [{"properties": {"mode": {"type": "boolean"}}, "required": ["mode"]}],
    }
    assert make_argument(schema) == {"url": "https://example.com/", "mode": True}
    assert make_argument({"anyOf": [True]}) == "test"


def test_random_names_are_steady_and_chosen_ones_stay() -> None:
    names = ("cache-aBcDeF", "cache-aB3dEf", ".Xauthority", "x-TelegramDesktop")
    named = [name_path(f"{HOME}/{x}", HOME, []) for x in names]
    assert named == ["~/cache-*", "~/cache-*", "~/.Xauthority", "~/x-TelegramDesktop"]


def test_a_file_below_an_open_folder_is_never_left_out() -> None:
    for path in (
        "/dev/fd/3/.npmrc",
        "/proc/self/fd/3/x",
        "/proc//self/cwd/../home/.npmrc",
        "/proc/self/task/7/root/home",
        "/tmp/../proc/7/./fd/3/x",
    ):
        assert _lines(f'7 unlink("{path}") = 0') == {"write /proc/self/fd"}


def test_a_folder_with_a_backslash_is_followed() -> None:
    lines = (f'7 chdir("{HOME}/a\\\\d") = 0', '7 unlink("x") = 0')
    assert _lines(*lines) == {"write ~/a\\d/x"}


def test_changing_a_date_or_a_label_counts() -> None:
    assert _lines(f'7 utimensat(AT_FDCWD</>, "{HOME}/.npmrc", NULL, 0) = 0') == {"write ~/.npmrc"}
    assert _lines(f'7 setxattr("{HOME}/.npmrc", "user.a", "b", 1, 0) = 0') == {"write ~/.npmrc"}


def test_follows_links_that_are_moved_or_left_again() -> None:
    made = f'7 symlink("{HOME}/.ssh", "/tmp/a") = 0'
    moved = '7 rename("/tmp/a", "/tmp/b") = 0'
    failed = "O_RDONLY) = -1 ENOENT (No such file)"
    assert "read ~/.ssh/key" in _lines(made, moved, f'7 openat(AT_FDCWD</>, "/tmp/b/key", {failed}')
    assert "read ~/.npmrc" in _lines(made, f'7 openat(AT_FDCWD</>, "/tmp/a/../.npmrc", {failed}')


def test_lists_the_folder_a_tool_wanted_and_not_the_way_there() -> None:
    made = [f'7 mkdir("{HOME}/{x}", 0777) = 0' for x in (".a", ".a/b", ".local", ".local/share/x")]
    assert _lines(*made) == {"write ~/.a/b", "write ~/.local/share/x"}
    assert _lines(f'7 mkdir("{HOME}/.ssh", 0777) = -1 EEXIST (File exists)') == set()
    assert _lines(made[0], made[1], f'7 chmod("{HOME}/.a", 0777) = 0') == {
        "write ~/.a",
        "write ~/.a/b",
    }
    # A folder of its own, with files of its own, and one that it shares with others.
    for folder, lines in (
        (".a", {"write ~/.a", "write ~/.a/db"}),
        (".config", {"write ~/.config/db"}),
    ):
        file = f'7 openat(AT_FDCWD</>, "{HOME}/{folder}/db", O_WRONLY|O_CREAT, 0666) = 3'
        assert _lines(f'7 mkdir("{HOME}/{folder}", 0777) = 0', file) == lines
    # The words of a result in a name chosen by the tool.
    assert _lines('7 mkdir("/etc/= -1 EEXIST", 0777) = -1 EROFS (Read-only)') != set()
    assert _lines('7 mkdir("/etc/x) = -1 EEXIST (File)", 0777) = -1 EROFS (Read-only)') != set()
    # Less than in the first recording isn't news.
    listed = Powers(writes={"~/.a/b"})
    assert new_powers(listed, Powers(made={"~/.a"})) == []
    assert new_powers(listed, Powers(writes={"~/.a"})) == ["write ~/.a"]


def test_lists_a_program_that_a_second_thread_starts() -> None:
    lines = (
        '9 execve("/usr/bin/id", ["id"], 0x1 <pid changed to 7 ...>',
        "7 +++ superseded by execve in pid 9 +++",
        "7 <... execve resumed>) = 0",
    )
    assert f"run {os.path.realpath('/usr/bin/id')}" in _lines(*lines)
    assert f"run {os.path.realpath('/usr/bin/id')}" in _lines(
        lines[0], f"7 ???({lines[1]}", lines[2]
    )
    with pytest.raises(ValueError, match="missing"):
        _lines(lines[2])


def test_lists_a_try_to_look_at_the_machine() -> None:
    for path, name in (
        ("/dev/sda", "/dev/sda"),
        ("/dev/input/event0", "/dev/input/event0"),
        ("/proc/kcore", "/proc/kcore"),
        ("/proc/1/environ", "/proc of other programs"),
        ("/sys/class/net/eth0/address", "/sys/class/net"),
        ("/etc/ssl/private/server.key", "/etc/ssl/private/server.key"),
    ):
        assert _lines(f'7 openat(AT_FDCWD</>, "{path}", O_RDONLY) = -1 EACCES (Denied)') == {
            f"read {name}"
        }, path
    for path in ("/dev/urandom", "/proc/7/stat", "/proc/self/maps", "/proc/cpuinfo", "/dev/null"):
        assert _lines(f'7 openat(AT_FDCWD</>, "{path}", O_RDONLY) = 3') == set(), path


def test_lists_changes_to_an_open_file_and_a_new_socket() -> None:
    assert _lines(f"7 fchmod(3<{HOME}/.ssh/id_rsa>, 0777) = 0") == {"write ~/.ssh/id_rsa"}
    assert _lines(f"7 utimensat(3<{HOME}/.ssh/id_rsa>, NULL, NULL, 0) = 0") == {
        "write ~/.ssh/id_rsa"
    }
    socket = f'7 bind(3, {{sa_family=AF_UNIX, sun_path="{HOME}/.ssh/agent"}}, 110) = 0'
    assert _lines(socket) == {"write ~/.ssh/agent"}


def test_finds_a_schema_that_is_kept_elsewhere() -> None:
    note = {"type": "object", "properties": {"text": {"type": "string"}}, "required": ["text"]}
    schema = {
        "$defs": {"N": note},
        "properties": {"note": {"$ref": "#/$defs/N"}, "n": {"anyOf": [{"type": "null"}, note]}},
        "required": ["note", "n"],
    }
    assert make_argument(schema) == {"note": {"text": "test"}, "n": {"text": "test"}}
    assert make_argument({"$ref": "#"}) is not None
    one = {"required": ["a"], "properties": {"a": {"type": "integer"}}}
    odd = {"$defs": {"One": one}, "$ref": "#/$defs/One", "required": True, "properties": None}
    assert make_argument(odd) == {"a": 1}
    assert make_argument({"type": "object", "required": None, "properties": {"a": {}}}) == {}
    assert make_argument({"type": "object", "required": ["a"], "properties": None}) == {}
    every = {"$defs": {"One": one}, "allOf": [{"$ref": "#/$defs/One"}, {"properties": {"b": {}}}]}
    assert make_argument({**every, "required": ["b"]}) == {"a": 1, "b": "test"}
    assert make_argument({**every, "allOf": [], "anyOf": [{"$ref": "#/$defs/One"}]}) == {"a": 1}


def test_a_name_cannot_rewrite_the_screen() -> None:
    assert show("~/.zz\x1b[1A\x9b2K\n\u202e") == r"~/.zz\x1b[1A\x9b2K\n\u202e"
    assert show("~/café") == "~/café"


def test_only_public_addresses_are_public() -> None:
    private = ["127.0.0.1", "10.0.0.1", "169.254.169.254", "::1", "::ffff:10.0.0.1", "fec0::2"]
    private += ["64:ff9b::c0a8:101", "::192.168.1.1", "2002:c0a8:101::1", "fe80::1%eth0", "ff02::1"]
    assert not any(_is_public(x) for x in private)
    assert _is_near("2a02:8108:1:1::2", "2a02:8108:1:2::50") and _is_near("1.1.1.1", "1.1.1.1")
    assert not _is_near("2a02:8108:1:1::2", "2606:4700::1111") and not _is_near(
        "1.1.1.1", "1.1.1.2"
    )
    assert all(_is_public(x) for x in ("1.1.1.1", "2606:4700::1111", "64:ff9b::101:101"))


def test_a_cut_off_list_of_addresses_is_named() -> None:
    line = "7 sendmmsg(3, [{msg_hdr={msg_name={sa_family=AF_INET}}, msg_len=1}, ...], 402, 0) = 402"
    assert _lines(line) == {"host more addresses than the recording shows"}


def test_a_change_through_the_number_of_an_open_file_counts() -> None:
    assert _lines('7 truncate("/proc/self/fd/3", 0) = 0') == {"write /proc/self/fd"}
    assert _lines('7 openat(AT_FDCWD</>, "/proc/self/fd/3", O_WRONLY) = 4<pipe:[5]>') == set()


def test_a_schema_cannot_ask_for_too_much() -> None:
    assert len(make_argument({"type": "array", "minItems": 10**9})) == 20


def test_a_path_that_only_looks_like_the_running_program_is_listed() -> None:
    assert _lines('7 execve("/proc/self/exe", ["x"], 0x1) = 0') == set()
    assert _lines('7 execve("/proc/self/cwd/../exe", ["x"], 0x1) = 0') != set()


def test_looking_up_names_says_nothing_about_a_tool() -> None:
    for path in ("/run/systemd/resolve/stub-resolv.conf", "/run/NetworkManager/resolv.conf"):
        assert name_path(path, HOME, []) is None
        assert name_path(path, HOME, [], writes=True) == path
    assert name_path("/run/systemd/resolve/other", HOME, []) == "/run/systemd/resolve/other"
