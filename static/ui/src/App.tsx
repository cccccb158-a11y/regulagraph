import React, { useEffect, useState } from 'react';
import { detectHostContext, HostContext } from './api/client';
import { IssuePanelView } from './components/IssuePanelView';
import { ProjectDashboard } from './components/ProjectDashboard';

export const App: React.FC = () => {
  const [host, setHost] = useState<HostContext | null>(null);

  useEffect(() => {
    detectHostContext().then(setHost);
  }, []);

  if (!host) {
    return (
      <div style={{ padding: 32, textAlign: 'center', color: '#64748b' }}>
        Connecting to Atlassian Forge context…
      </div>
    );
  }

  const togglePreviewView = () => {
    setHost((prev) =>
      prev
        ? {
            ...prev,
            moduleKey:
              prev.moduleKey === 'regulagraph-project-page'
                ? 'regulagraph-issue-panel'
                : 'regulagraph-project-page',
          }
        : prev
    );
  };

  if (host.moduleKey === 'regulagraph-issue-panel') {
    return (
      <IssuePanelView
        host={host}
        onSwitchMode={host.isPreviewMode ? togglePreviewView : undefined}
      />
    );
  }

  return (
    <ProjectDashboard
      host={host}
      onSwitchMode={host.isPreviewMode ? togglePreviewView : undefined}
    />
  );
};
