/*
 * ADN Monitor - Dashboard and backend for ADN Systems.
 * Copyright (C) 2026  Rodrigo Pérez, CE5RPY <ce5rpy@qmd.cl>
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */

import { Fragment, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Box, CircularProgress, Typography, useTheme } from '@mui/material';
import type { PanelArea, PanelSlot, Plugin, PluginPage, PluginPanel } from './definition';
import { mountPlugin } from './mount';
import { usePlugins } from './PluginsContext';

function Unavailable() {
  const { t } = useTranslation();
  return (
    <Typography color="text.secondary" sx={{ py: 2 }}>
      {t('plugin_unavailable', { defaultValue: 'This page is not available' })}
    </Typography>
  );
}

type PluginViewProps = { plugin: Plugin; view: PluginPage | PluginPanel; fallback?: React.ReactNode };

function PluginView({ plugin, view, fallback = null }: PluginViewProps) {
  const { i18n } = useTranslation();
  const { palette } = useTheme();
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const container = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const language = i18n.language.split(/[-_]/)[0];
  const darkMode = palette.mode === 'dark';
  const look = view.fixed ? '' : `${language}/${darkMode}`;

  useEffect(() => {
    setFailed(false);
    // A new element each time: a late answer to the previous mount cannot write over this one.
    const element = document.createElement('div');
    container.current?.appendChild(element);
    const unmount = mountPlugin(
      view.mount,
      element,
      {
        plugin: plugin.name,
        config: plugin.config,
        language,
        darkMode,
        navigate: (path) => navigateRef.current(path),
      },
      () => {
        element.remove();
        setFailed(true);
      },
    );
    return () => {
      unmount();
      element.remove();
    };
  }, [plugin, view, look]);

  return (
    <>
      {failed ? fallback : null}
      <Box
        ref={container}
        sx={{
          '--adn-primary': palette.primary.main,
          '--adn-text': palette.text.primary,
          '--adn-text-secondary': palette.text.secondary,
          '--adn-background': palette.background.default,
          '--adn-paper': palette.background.paper,
          '--adn-divider': palette.divider,
        }}
      />
    </>
  );
}

export function PluginPageRoute() {
  const { plugin: pluginName, page: pageId } = useParams();
  const { plugins, pending } = usePlugins();
  if (pending === null || pending.includes(pluginName ?? '')) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
        <CircularProgress />
      </Box>
    );
  }
  const plugin = plugins.find(({ name }) => name === pluginName);
  const page = plugin?.pages.find(({ id }) => id === pageId);
  if (!plugin || !page) return <Unavailable />;
  return <PluginView key={`${plugin.name}/${page.id}`} plugin={plugin} view={page} fallback={<Unavailable />} />;
}

function PluginPanels({ slot }: { slot: PanelSlot }) {
  const { plugins } = usePlugins();
  return (
    <>
      {plugins.map((plugin) => (
        <Fragment key={plugin.name}>
          {plugin.panels.map((panel, index) =>
            panel.slot === slot ? <PluginView key={index} plugin={plugin} view={panel} /> : null,
          )}
        </Fragment>
      ))}
    </>
  );
}

export function WithPanels({ area, children }: { area: PanelArea; children: React.ReactNode }) {
  return (
    <>
      <PluginPanels slot={`${area}.top`} />
      {children}
      <PluginPanels slot={`${area}.bottom`} />
    </>
  );
}
