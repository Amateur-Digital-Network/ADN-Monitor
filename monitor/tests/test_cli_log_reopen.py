"""logrotate: SIGUSR2 makes the running monitor write to a new log file."""

from __future__ import annotations

import logging
import os
import signal
import sys

import pytest
import uvicorn

from adn_monitor import cli


@pytest.fixture
def restore_process_state():
    root = logging.getLogger()
    handlers, level = root.handlers[:], root.level
    # Ignored, not default: without the monitor's handler the test must fail, not kill pytest.
    previous = signal.signal(signal.SIGUSR2, signal.SIG_IGN)
    yield
    signal.signal(signal.SIGUSR2, previous)
    for handler in set(root.handlers) - set(handlers):
        handler.close()
    root.handlers[:] = handlers
    root.setLevel(level)


def test_sigusr2_reopens_the_log(tmp_path, monkeypatch, restore_process_state):
    log_file = tmp_path / "adn-monitor.log"
    rotated = tmp_path / "adn-monitor.log-2026-12-27"
    config = tmp_path / "adn-monitor.yaml"
    config.write_text(f"LOGGER:\n  LOG_PATH: {tmp_path}\n  LOG_FILE: {log_file.name}\n")

    def serve_through_a_rotation(*_args, **_kwargs):
        logging.warning("before")
        log_file.rename(rotated)
        os.kill(os.getpid(), signal.SIGUSR2)
        logging.warning("after")

    monkeypatch.setattr(uvicorn, "run", serve_through_a_rotation)
    monkeypatch.setattr(sys, "argv", ["adn-monitor", "-c", str(config)])
    cli.main()

    assert "before" in rotated.read_text()
    assert "after" not in rotated.read_text()
    assert "after" in log_file.read_text()
