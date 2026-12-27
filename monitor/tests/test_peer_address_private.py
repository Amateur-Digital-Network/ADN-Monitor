"""The dashboard feed is public: it tells IPv6 hotspots apart without giving anyone's address."""

from __future__ import annotations

import json
from unittest.mock import MagicMock

import pytest

from adn_monitor.application.hblink_table import add_hb_peer
from adn_monitor.application.monitor_controller import MonitorState, process_report_json
from adn_monitor.application.ws_ctable_views import ctable_for_lnksys, ctable_for_main


@pytest.mark.parametrize(
    ("address", "ipv6"),
    [("2001:db8::1", True), ("203.0.113.7", False), ("::ffff:203.0.113.7", False), ("", False)],
)
def test_only_an_ipv6_hotspot_is_flagged_and_its_address_is_left_out(address: str, ipv6: bool) -> None:
    table: dict = {}
    add_hb_peer({"IP": address, "PORT": 54321}, table, 7300444, lambda *_: "", int)
    peer = table[7300444]
    assert peer.get("IPV6", False) is ipv6
    assert "54321" not in json.dumps(peer)
    assert not address or address not in json.dumps(peer)


def test_no_hotspot_address_reaches_the_pages() -> None:
    state = MonitorState()
    peer = {"id": 7300444, "connected": True, "ip": "2001:db8::1", "port": 54321, "connected_at": 1700000000}
    payload = {
        "type": "dashboard_state",
        "ts": 1.0,
        "ctable": {"MASTERS": {"SYSTEM": {"mode": "MASTER", "peers": {7300444: peer}}}},
    }
    process_report_json(
        payload, state, MagicMock(), MagicMock(), MagicMock(), MagicMock(), None, {"BRDG_INC": True, "HB_INC": True},
    )
    for view in (ctable_for_main(state.CTABLE), ctable_for_lnksys(state.CTABLE)):
        assert view["MASTERS"]["SYSTEM"]["PEERS"][7300444]["IPV6"] is True
        assert "2001:db8::1" not in json.dumps(view, default=str)
        assert "54321" not in json.dumps(view, default=str)
