import { useEffect } from 'react';
import { useUIStore } from './stores/uiStore';
import { useProjectStore } from './stores/projectStore';
import WorkspaceLayout from './components/layout/WorkspaceLayout';
import Home from './routes/Home';
import EditorPage from './routes/EditorPage';
import NotebookPage from './routes/NotebookPage';
import ChatPage from './routes/ChatPage';
import ResearchPage from './routes/ResearchPage';
import DocumentationPage from './routes/DocumentationPage';
import LearningPage from './routes/LearningPage';
import TimelinePage from './routes/TimelinePage';

function WorkspaceContent() {
  const activeView = useUIStore((s) => s.activeView);

  switch (activeView) {
    case 'explorer':
      return <Home />;
    case 'editor':
      return <EditorPage />;
    case 'notebook':
      return <NotebookPage />;
    case 'chat':
      return <ChatPage />;
    case 'research':
      return <ResearchPage />;
    case 'documentation':
      return <DocumentationPage />;
    case 'learning':
      return <LearningPage />;
    case 'timeline':
      return <TimelinePage />;
    case 'reports':
      return <DocumentationPage />;
    default:
      return <Home />;
  }
}

export default function App() {
  const initialize = useProjectStore((s) => s.initialize);
  const isHydrated = useProjectStore((s) => s.isHydrated);

  useEffect(() => {
    initialize();
  }, [initialize]);

  return (
    <WorkspaceLayout>
      <WorkspaceContent />
    </WorkspaceLayout>
  );
}