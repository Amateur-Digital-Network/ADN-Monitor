"""A connection MySQL closed must not stay in the adbapi pool."""

from __future__ import annotations

import sys
import types

import pytest

from adn_monitor.infrastructure.persistence.db_pool import create_pool


class OperationalError(Exception):
    pass


class _Conn:
    def __init__(self) -> None:
        self.dead = False

    def _check(self) -> None:
        if self.dead:
            raise OperationalError(2006, "Server has gone away")

    def cursor(self) -> _Conn:
        return self

    def execute(self, *_args: object) -> None:
        self._check()

    def commit(self) -> None:
        self._check()

    def rollback(self) -> None:
        self._check()

    def close(self) -> None:
        pass


@pytest.fixture
def mysql(monkeypatch: pytest.MonkeyPatch) -> list[_Conn]:
    opened: list[_Conn] = []

    def connect(**_kw: object) -> _Conn:
        opened.append(_Conn())
        return opened[-1]

    module = types.ModuleType("MySQLdb")
    module.connect = connect
    module.OperationalError = OperationalError
    monkeypatch.setitem(sys.modules, "MySQLdb", module)
    return opened


def test_a_connection_closed_by_mysql_fails_once_then_is_replaced(mysql: list[_Conn]) -> None:
    pool = create_pool("localhost", "u", "p", "hbmon", 3306)

    def delete() -> None:
        pool._runInteraction(pool._runOperation, "DELETE FROM last_heard")

    delete()
    mysql[0].dead = True  # wait_timeout or a MySQL restart
    with pytest.raises(OperationalError):
        delete()
    delete()
    assert len(mysql) == 2
