# run_capped(cmd, cap, **popen) runs cmd in a process of its own and reads its
# resident set every 100 ms: from /proc/<pid>/status where there is one, as on
# the CI runners, and from ps elsewhere. A process whose resident set passes
# cap bytes is killed. The result holds its exit code, the largest resident
# set read and, when it was killed, the resident set that passed the cap.
import collections, os, subprocess
from pathlib import Path

POLL_SECONDS = 0.1
PROC = Path('/proc/self/status').exists()
Capped = collections.namedtuple('Capped', 'returncode peak killed_at')


def half_of_memory():
    return os.sysconf('SC_PAGE_SIZE') * os.sysconf('SC_PHYS_PAGES') // 2


def resident(pid):
    if not PROC:
        kib = subprocess.run(['ps', '-o', 'rss=', '-p', str(pid)], capture_output=True, text=True).stdout.strip()
        return int(kib) * 1024 if kib else 0
    try:
        for line in Path(f'/proc/{pid}/status').read_text().splitlines():
            if line.startswith('VmRSS:'):
                return int(line.split()[1]) * 1024
    except FileNotFoundError:
        return 0
    return 0


def run_capped(cmd, cap, **popen):
    process = subprocess.Popen(cmd, **popen)
    peak = 0
    while True:
        try:
            return Capped(process.wait(timeout=POLL_SECONDS), peak, None)
        except subprocess.TimeoutExpired:
            pass
        size = resident(process.pid)
        peak = max(peak, size)
        if size > cap:
            process.kill()
            return Capped(process.wait(), peak, size)
