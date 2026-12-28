# ADN Monitor - infrastructure fastapi routes plugins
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

"""Static files of the enabled plugins (GET /api/plugins/{name}/web/...)."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request
from fastapi.staticfiles import StaticFiles
from starlette.responses import Response

router = APIRouter(tags=["plugins"])


@router.get("/api/plugins/{name}/web/{path:path}")
async def plugin_file(name: str, path: str, request: Request) -> Response:
    plugin = request.app.state.plugins.get(name)
    if plugin is None:
        raise HTTPException(status_code=404)
    # StaticFiles refuses paths and symlinks that leave web/, so config.yaml stays private.
    files = StaticFiles(directory=plugin.web_dir, check_dir=False)
    response = await files.get_response(path, request.scope)
    # Revalidated on every load: an updated plugin shows up without clearing the browser cache.
    response.headers["Cache-Control"] = "no-cache"
    return response
