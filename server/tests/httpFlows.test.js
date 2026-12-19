const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { getStats } = require('../controllers/statsController');
const { getProjects } = require('../controllers/projectController');
const { listComments } = require('../controllers/commentController');
const Project = require('../models/Project');
const Note = require('../models/Note');
const User = require('../models/User');
const Comment = require('../models/Comment');

test('HTTP browsing flow returns counts, paged projects and discussions', async (t) => {
  const id = '507f1f77bcf86cd799439011';
  t.mock.method(Project, 'countDocuments', async () => 3);
  t.mock.method(Note, 'countDocuments', async () => 2);
  t.mock.method(User, 'countDocuments', async () => 5);
  t.mock.method(Project, 'aggregate', async (pipeline) => {
    assert.equal(pipeline.find((stage) => stage.$skip).$skip, 2);
    return [{ _id: id, title: 'Third project' }];
  });
  t.mock.method(Project, 'populate', async (items) => items);
  t.mock.method(Project, 'findById', () => ({ select: async () => ({ _id: id }) }));
  t.mock.method(Comment, 'find', () => ({ populate() { return this; }, sort: async () => [{ _id: id, text: 'Hello' }] }));
  const app = express();
  app.get('/api/stats', getStats);
  app.get('/api/projects', getProjects);
  app.get('/api/comments/:type/:id', listComments);
  const server = await new Promise((resolve) => { const instance = app.listen(0, '127.0.0.1', () => resolve(instance)); });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const stats = await fetch(`${base}/stats`).then((res) => res.json());
  assert.deepEqual(stats, { projects: 3, notes: 2, students: 5 });
  const projects = await fetch(`${base}/projects?sort=trending&page=2&limit=2`).then((res) => res.json());
  assert.equal(projects.page, 2);
  assert.equal(projects.items[0].title, 'Third project');
  const comments = await fetch(`${base}/comments/project/${id}`).then((res) => res.json());
  assert.equal(comments[0].text, 'Hello');
});
