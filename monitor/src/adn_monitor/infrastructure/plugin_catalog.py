# ADN Monitor - infrastructure plugin catalog
#
# Copyright (C) 2026  Rodrigo Pérez, CE5RPY <ce5rpy@qmd.cl>
#
###############################################################################
#   This program is free software; you can redistribute it and/or modify
#   it under the terms of the GNU General Public License as published by
#   the Free Software Foundation; either version 3 of the License, or
#   (at your option) any later version.
#
#   This program is distributed in the hope that it will be useful,
#   but WITHOUT ANY WARRANTY; without even the implied warranty of
#   MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
#   GNU General Public License for more details.
#
#   You should have received a copy of the GNU General Public License
#   along with this program; if not, write to the Free Software Foundation,
#   Inc., 51 Franklin Street, Fifth Floor, Boston, MA 02110-1301  USA
###############################################################################

"""Drop-in dashboard plugins: ``plugins/<name>/config.yaml`` plus the files in ``web/``."""

from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml

logger = logging.getLogger(__name__)

# The folder name becomes part of a URL.
_NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]*")


@dataclass(frozen=True)
class MonitorPlugin:
    name: str
    web_dir: Path
    web_config: dict[str, Any]
    pages: list[Any]
    panels: list[Any]

    def manifest(self) -> dict[str, Any]:
        """What every visitor's browser gets to know about the plugin."""
        return {
            "name": self.name,
            "config": self.web_config,
            "pages": self.pages,
            "panels": self.panels,
            "script": (self.web_dir / "index.js").is_file(),
        }


class PluginCatalog:
    """Enabled plugins, read from disk on demand: installing or enabling one needs no restart."""

    def __init__(self, directory: Path) -> None:
        self._directory = directory
        self._read: dict[str, tuple[int, MonitorPlugin | None]] = {}

    def enabled(self) -> list[MonitorPlugin]:
        try:
            names = sorted(child.name for child in self._directory.iterdir())
        except OSError:
            return []
        return [plugin for name in names if (plugin := self.get(name)) is not None]

    def get(self, name: str) -> MonitorPlugin | None:
        if not _NAME.fullmatch(name):
            return None
        config_path = self._directory / name / "config.yaml"
        try:
            mtime = config_path.stat().st_mtime_ns
        except OSError:
            return None
        cached = self._read.get(name)
        if cached is None or cached[0] != mtime:
            cached = self._read[name] = (mtime, self._load(name, config_path))
        return cached[1]

    @staticmethod
    def _load(name: str, config_path: Path) -> MonitorPlugin | None:
        try:
            raw = yaml.safe_load(config_path.read_text(encoding="utf-8")) or {}
            if not isinstance(raw, dict):
                raise ValueError("config.yaml is not a mapping")
            if raw.get("enabled") is not True:
                return None
            public = {"web": raw.get("web") or {}, "pages": raw.get("pages") or [], "panels": raw.get("panels") or []}
            if not isinstance(public["web"], dict):
                raise ValueError("web: is not a mapping")
            for key in ("pages", "panels"):
                if not isinstance(public[key], list):
                    raise ValueError(f"{key}: is not a list")
            # It travels inside the dashboard JSON: a value JSON cannot carry would take the dashboard down.
            public = json.loads(json.dumps(public, default=str, allow_nan=False))
        except (OSError, ValueError, TypeError, RecursionError, yaml.YAMLError) as exc:
            logger.warning("Plugin %s skipped: %s", name, exc)
            return None
        return MonitorPlugin(
            name=name,
            web_dir=config_path.parent / "web",
            web_config=public["web"],
            pages=public["pages"],
            panels=public["panels"],
        )
