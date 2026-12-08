import { useCallback, useState } from 'react';
import type { OrbcutProject } from '../types/project';

interface HistoryState {
  past: OrbcutProject[];
  present: OrbcutProject;
  future: OrbcutProject[];
}

const MAX_HISTORY = 50;

export function useProjectHistory(initialProject: OrbcutProject) {
  const [history, setHistory] = useState<HistoryState>({
    past: [],
    present: initialProject,
    future: [],
  });

  const commit = useCallback((updater: (prev: OrbcutProject) => OrbcutProject) => {
    setHistory((curr) => {
      const next = updater(curr.present);
      if (next === curr.present) return curr;
      const nextPast = [...curr.past, curr.present].slice(-MAX_HISTORY);
      return {
        past: nextPast,
        present: { ...next, updatedAt: new Date().toISOString() },
        future: [],
      };
    });
  }, []);

  const resetHistory = useCallback((nextProject: OrbcutProject) => {
    setHistory({
      past: [],
      present: nextProject,
      future: [],
    });
  }, []);

  const undo = useCallback(() => {
    setHistory((curr) => {
      if (curr.past.length === 0) return curr;
      const previous = curr.past[curr.past.length - 1];
      const nextPast = curr.past.slice(0, -1);
      return {
        past: nextPast,
        present: previous,
        future: [curr.present, ...curr.future],
      };
    });
  }, []);

  const redo = useCallback(() => {
    setHistory((curr) => {
      if (curr.future.length === 0) return curr;
      const [next, ...rest] = curr.future;
      return {
        past: [...curr.past, curr.present].slice(-MAX_HISTORY),
        present: next,
        future: rest,
      };
    });
  }, []);

  return {
    project: history.present,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    commit,
    resetHistory,
    undo,
    redo,
  };
}
