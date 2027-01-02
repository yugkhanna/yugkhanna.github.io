"""Give up every right that a tool doesn't need, and then become the tool. Linux 5.13 or newer.

The box decides what a tool can see. This is the second wall: a list of files that the kernel
checks (Landlock), no special rights at all, and no system calls that reach around the box.
"""

from __future__ import annotations

import ctypes
import json
import os
import platform
import signal
import struct
import sys
from collections.abc import Iterable, Mapping
from typing import Any

CREATE_RULESET, ADD_RULE, RESTRICT_SELF = 444, 445, 446
SECCOMP, DROP_BOUND, NO_NEW_PRIVILEGES = 22, 24, 38  # for prctl
EXECUTE, WRITE_FILE, READ_FILE, READ_DIR = 1, 2, 4, 8
ALL_BY_VERSION = {1: 13, 2: 14, 3: 15}  # how many file rights each kernel version knows
READ = READ_FILE | READ_DIR
FILE_ONLY = EXECUTE | WRITE_FILE | READ_FILE | 1 << 14
NOT_PERMITTED, NOT_THERE, NO_SUCH_KIND = 1, 38, 97  # the errors that a refused call gives

# System calls by name, for the two kinds of processor: the keys of your login, debugging, other
# programs' memory, the kernel's own log and measurements, and building another box.
CALLS: dict[str, dict[str, Any]] = {
    "x86_64": {
        "arch": 0xC000003E, "clone": 56, "sockets": [41, 53], "ioctl": 16, "pivot_root": 155,
        "prlimit": 302, "memfd": 319,
        "modes": {90: 1, 91: 1, 268: 2, 452: 2, 85: 1, 133: 1, 259: 2}, "opens": {2: 1, 257: 2},
        "refused": [101, 103, 161, 165, 166, 155, 248, 249, 250, 272, 298, 304, 308, 310, 311,
                    321, 323],
    },
    "aarch64": {
        "arch": 0xC00000B7, "clone": 220, "sockets": [198, 199], "ioctl": 29, "pivot_root": 41,
        "prlimit": 261, "memfd": 279,
        "modes": {52: 1, 53: 2, 452: 2, 33: 2}, "opens": {56: 2},
        "refused": [117, 116, 51, 40, 39, 41, 217, 218, 219, 97, 241, 265, 268, 270, 271,
                    280, 282],
    },
}  # fmt: skip
# The same number on both: new ways to mount, and taking an open file from another process.
REFUSED = [428, 429, 430, 431, 432, 433, 438, 442]
# Work handed over in a ring, or a start whose flags can't be checked. Programs then use the old
# way.
MISSING = [425, 426, 427, 435, 437]
# A program that runs with the rights of its owner, whoever starts it. "modes" has the calls that
# set a mode and where it is in them. "opens" has where the flags are, just before the mode.
RUNS_AS_OWNER, CREATES = 0o6000, 0o100 | 0o20000000  # a file with a name, or without one yet
# New boxes of its own, and a child that hides from the recording.
CLONE_FLAGS = 0x7E020000 | 0x00800000
SOCKET_KINDS = [1, 2, 10, 16]  # files, IPv4, IPv6 and asking about them
TERMINAL_TRICKS = [0x5412, 0x541C]  # typing into a terminal on somebody's behalf

_libc = ctypes.CDLL(None, use_errno=True)


def call(*arguments: object) -> int:
    return check(int(_libc.syscall(*arguments)))


def check(result: int) -> int:
    if result < 0:
        number = ctypes.get_errno()
        raise OSError(number, os.strerror(number))
    return result


def _hold_files(reads: Iterable[str], writes: Iterable[str], programs: Iterable[str]) -> None:
    version = call(CREATE_RULESET, None, 0, 1)
    every = (1 << ALL_BY_VERSION.get(version, 15)) - 1
    # No network rule is needed: the box has no way out except the broker. Newer kernels can also
    # stop signals to programs outside.
    wanted = struct.pack("QQQ", every, 0, 3) if version >= 6 else struct.pack("Q", every)
    ruleset = call(CREATE_RULESET, wanted, len(wanted), 0)

    def allow(path: str, rights: int) -> None:
        try:
            handle = os.open(path, os.O_PATH | os.O_CLOEXEC)
        except OSError:
            return  # Not there, so there is nothing to allow.
        if not os.path.isdir(path):
            rights &= FILE_ONLY
        rule = struct.pack("=Qi", rights & every, handle)
        call(ADD_RULE, ruleset, 1, rule, 0)
        os.close(handle)

    for path in reads:
        allow(path, READ)
    for path in writes:
        allow(path, every & ~EXECUTE)
    for path in programs:
        allow(path, READ | EXECUTE)
    call(RESTRICT_SELF, ruleset, 0)
    os.close(ruleset)


def _drop_rights() -> None:
    with open("/proc/sys/kernel/cap_last_cap") as file:
        last = int(file.read())
    for right in range(last + 1):
        check(_libc.prctl(DROP_BOUND, right, 0, 0, 0))
    check(_libc.capset(struct.pack("Ii", 0x20080522, 0), struct.pack("6I", *[0] * 6)))


def _filter() -> bytes:
    """A small program that the kernel runs before each system call."""
    calls = CALLS[platform.machine()]
    load, same, above, any_of, give = 0x20, 0x15, 0x35, 0x45, 0x06
    allow = [(give, 0, 0, 0x7FFF0000)]
    steps: list[tuple[int, int, int, int]] = []

    def refuse(error: int) -> tuple[int, int, int, int]:
        return (give, 0, 0, 0x00050000 | error)

    # Calls in the style of another processor have other numbers.
    steps += [(load, 0, 0, 4), (same, 1, 0, calls["arch"]), refuse(NOT_THERE), (load, 0, 0, 0)]
    steps += [(above, 0, 1, 0x40000000), refuse(NOT_THERE)]
    for numbers, error in (
        # A file that exists only in memory could hold a program that nothing checks.
        ([calls["memfd"], *MISSING], NOT_THERE),
        ([*calls["refused"], *REFUSED], NOT_PERMITTED),
    ):
        for number in numbers:
            steps += [(same, 0, 1, number), refuse(error)]
    checks: list[tuple[int, list[tuple[int, int, int, int]]]] = [
        (
            calls["clone"],
            [(load, 0, 0, 16), (any_of, 0, 1, CLONE_FLAGS), refuse(NOT_PERMITTED), *allow],
        ),
        # Nobody else's limits. Zero stands for the program itself.
        (calls["prlimit"], [(load, 0, 0, 16), (same, 1, 0, 0), refuse(NOT_PERMITTED), *allow]),
        *(
            (
                number,
                [
                    (load, 0, 0, 16),
                    *(x for kind in SOCKET_KINDS for x in ((same, 0, 1, kind), *allow)),
                    refuse(NO_SUCH_KIND),
                ],
            )
            for number in calls["sockets"]
        ),
        (
            calls["ioctl"],
            [
                (load, 0, 0, 24),
                *(x for t in TERMINAL_TRICKS for x in ((same, 0, 1, t), refuse(NOT_PERMITTED))),
                *allow,
            ],
        ),
    ]
    for number, place in calls["modes"].items():
        check_mode = [(any_of, 0, 1, RUNS_AS_OWNER), refuse(NOT_PERMITTED), *allow]
        checks.append((number, [(load, 0, 0, 16 + 8 * place), *check_mode]))
    for number, place in calls["opens"].items():
        # Without the flag to create a file, the mode can be anything.
        creates = [(load, 0, 0, 16 + 8 * place), (any_of, 1, 0, CREATES), *allow]
        checks.append((number, [*creates, (load, 0, 0, 24 + 8 * place), *check_mode]))
    for number, body in checks:
        steps += [(same, 0, len(body), number), *body]
    return b"".join(struct.pack("HBBI", *step) for step in [*steps, *allow])


def seal(files: Mapping[str, Iterable[str]]) -> None:
    """`files` has the lists "reads", "writes" and "programs". There is no way back."""
    rules = ctypes.create_string_buffer(_filter())
    program = struct.pack("HxxxxxxP", (len(rules) - 1) // 8, ctypes.addressof(rules))
    check(_libc.prctl(NO_NEW_PRIVILEGES, 1, 0, 0, 0))
    _hold_files(files["reads"], files["writes"], files["programs"])
    _drop_rights()
    check(_libc.prctl(SECCOMP, 2, program, 0, 0))


def become(command: list[str]) -> None:
    """Python ignores these two signals, and a program would inherit that."""
    for number in (signal.SIGPIPE, signal.SIGXFSZ):
        signal.signal(number, signal.SIG_DFL)
    os.execv(command[0], command)


if __name__ == "__main__":
    # While recording. What strace writes to must not stay open in the tool.
    os.closerange(3, 1024)
    seal(json.loads(sys.argv[1]))
    become(sys.argv[2:])
