import express from 'express';
import {
  deleteProjectFromDb,
  getProjectByIdFromDb,
  listProjectsFromDb,
  saveProjectToDb,
} from '../db/sqlite';
import type { OrbcutProject } from '../../src/types/project';

const router = express.Router();
const SAFE_ID_RE = /^[a-zA-Z0-9_-]+$/;

router.get('/', (_req, res) => {
  try {
    const projects = listProjectsFromDb();
    res.json({ projects });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list projects' });
  }
});

router.get('/:id', (req, res) => {
  const { id } = req.params;
  if (!SAFE_ID_RE.test(id)) {
    res.status(400).json({ error: 'Invalid project ID' });
    return;
  }
  const project = getProjectByIdFromDb(id);
  if (!project) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }
  res.json({ project });
});

router.post('/', (req, res) => {
  try {
    const project = req.body?.project as OrbcutProject | undefined;
    if (!project || !project.id || !SAFE_ID_RE.test(project.id)) {
      res.status(400).json({ error: 'Invalid project payload' });
      return;
    }
    saveProjectToDb(project);
    res.json({ saved: true, updatedAt: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save project' });
  }
});

router.delete('/:id', (req, res) => {
  const { id } = req.params;
  if (!SAFE_ID_RE.test(id)) {
    res.status(400).json({ error: 'Invalid project ID' });
    return;
  }
  deleteProjectFromDb(id);
  res.json({ deleted: true });
});

export default router;
