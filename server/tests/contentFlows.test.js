const test = require('node:test');
const assert = require('node:assert/strict');
const Project = require('../models/Project');
const Note = require('../models/Note');
const { getProjects } = require('../controllers/projectController');
const { searchNotes, getNoteById } = require('../controllers/noteController');

const makeResponse = () => ({
  statusCode: 200,
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; },
});

test('trending projects include tech stack in search and rank before limiting', async (t) => {
  let pipeline;
  const projects = [{ title: 'Example' }];
  t.mock.method(Project, 'aggregate', async (stages) => { pipeline = stages; return projects; });
  t.mock.method(Project, 'populate', async (items) => items);
  const res = makeResponse();
  await getProjects({ query: { search: 'React', sort: 'trending' } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body, projects);
  assert.ok(pipeline[0].$match.$or.some((field) => field.techStack?.$regex === 'React'));
  assert.equal(pipeline.find((stage) => stage.$sort).$sort.likeCount, -1);
  assert.ok(pipeline.findIndex((stage) => stage.$sort) < pipeline.findIndex((stage) => stage.$limit));
});

test('trending notes apply category filters before ranking and limiting', async (t) => {
  let pipeline;
  t.mock.method(Note, 'aggregate', async (stages) => { pipeline = stages; return []; });
  t.mock.method(Note, 'populate', async (items) => items);
  const res = makeResponse();
  await searchNotes({ query: { q: 'Systems', sort: 'trending' } }, res);
  assert.equal(res.statusCode, 200);
  assert.ok(pipeline[0].$match.$or.some((field) => field.course?.$regex === 'Systems'));
  assert.equal(pipeline.find((stage) => stage.$sort).$sort.likeCount, -1);
  assert.ok(pipeline.findIndex((stage) => stage.$sort) < pipeline.findIndex((stage) => stage.$limit));
});

test('an invalid shared note ID returns a bad-request response', async (t) => {
  t.mock.method(Note, 'findById', () => ({ populate: async () => null }));
  const res = makeResponse();
  await getNoteById({ params: { id: 'missing' } }, res);
  assert.equal(res.statusCode, 400);
});
