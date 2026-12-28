"""Dashboard plugins: discovery, what reaches the browser, and what must not."""

from __future__ import annotations

import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from adn_monitor.infrastructure.fastapi import create_app
from adn_monitor.infrastructure.plugin_catalog import PluginCatalog


@pytest.fixture
def plugins(tmp_path: Path) -> Path:
    return tmp_path / "plugins"


def _install(plugins: Path, name: str, config: str) -> Path:
    web = plugins / name / "web"
    web.mkdir(parents=True)
    (web / "index.js").write_text("export const apiVersion = 1;\n")
    (plugins / name / "config.yaml").write_text(config)
    return plugins / name


def _client(plugins: Path) -> TestClient:
    config = {"APP": {"AUTO_START_INGEST": False}, "DASHBOARD": {"DASHTITLE": "Test"}}
    return TestClient(create_app(config, plugins_dir=plugins))


def _listed(client: TestClient) -> list[dict]:
    response = client.get("/api/config/dashboard")
    assert response.status_code == 200
    assert response.json()["title"] == "Test"
    return response.json()["plugins"]


def test_no_plugins_folder(plugins):
    assert _listed(_client(plugins)) == []


def test_pages_and_panels_declared_without_a_script(plugins):
    page = {"id": "news", "title": "News", "html": "news.html"}
    plugin = _install(plugins, "demo", f"enabled: true\npages: [{page}]\npanels:\n")
    (plugin / "web" / "index.js").unlink()
    (listed,) = _listed(_client(plugins))
    assert (listed["pages"], listed["panels"], listed["script"]) == ([page], [], False)


def test_only_the_web_section_reaches_the_browser(plugins):
    _install(plugins, "demo", "enabled: true\ntoken: hush\nweb:\n  title: Hi\n")
    client = _client(plugins)
    assert _listed(client) == [
        {"name": "demo", "config": {"title": "Hi"}, "pages": [], "panels": [], "script": True}
    ]
    assert "hush" not in client.get("/api/config/dashboard").text


@pytest.mark.parametrize(
    "config",
    [
        "enabled: false\n",
        "web: {}\n",
        "enabled: 'true'\n",
        "- enabled\n",
        "enabled: true\nweb: [1]\n",
        "enabled: true\npages: {a: 1}\n",
        "enabled: true\npanels: text\n",
        "enabled: true\npages: [.inf]\n",
        "enabled: true\nweb: {x: .nan}\n",
        "enabled: true\nweb: {x: [\n",
    ],
)
def test_disabled_or_broken_plugin_leaves_the_others_working(plugins, config):
    _install(plugins, "bad", config)
    _install(plugins, "good", "enabled: true\n")
    client = _client(plugins)
    assert [p["name"] for p in _listed(client)] == ["good"]
    assert client.get("/api/plugins/bad/web/index.js").status_code == 404
    assert client.get("/api/plugins/good/web/index.js").status_code == 200


def test_example_config_is_never_read(plugins):
    plugin = _install(plugins, "demo", "enabled: true\n")
    (plugin / "config.yaml").rename(plugin / "config.example.yaml")
    assert _listed(_client(plugins)) == []


def test_enabling_needs_no_restart(plugins):
    plugin = _install(plugins, "demo", "enabled: false\n")
    client = _client(plugins)
    assert _listed(client) == []
    (plugin / "config.yaml").write_text("enabled: true\n")
    os.utime(plugin / "config.yaml", ns=(1, 1))
    assert [p["name"] for p in _listed(client)] == ["demo"]


def test_script_is_served_as_javascript_and_revalidated(plugins):
    _install(plugins, "demo", "enabled: true\n")
    client = _client(plugins)
    first = client.get("/api/plugins/demo/web/index.js")
    assert "javascript" in first.headers["content-type"]
    assert first.headers["cache-control"] == "no-cache"
    again = client.get("/api/plugins/demo/web/index.js", headers={"If-None-Match": first.headers["etag"]})
    assert again.status_code == 304


@pytest.mark.parametrize(
    "path",
    ["%2e%2e/config.yaml", "..%2fconfig.yaml", "x/%2e%2e/%2e%2e/config.yaml", "%2fetc%2fpasswd", "link.yaml", "nope.js", ""],
)
def test_nothing_outside_web_is_served(plugins, path):
    plugin = _install(plugins, "demo", "enabled: true\ntoken: hush\n")
    (plugin / "web" / "link.yaml").symlink_to(plugin / "config.yaml")
    assert _client(plugins).get(f"/api/plugins/demo/web/{path}").status_code == 404


def test_only_folder_names_fit_for_a_url_are_plugins(plugins):
    _install(plugins, "MyPlugin", "enabled: true\n")
    _install(plugins, "my plugin", "enabled: true\n")
    _install(plugins.parent, "plugins/..", "enabled: true\n")
    catalog = PluginCatalog(plugins)
    assert [p.name for p in catalog.enabled()] == ["MyPlugin"]
    assert catalog.get("..") is None
