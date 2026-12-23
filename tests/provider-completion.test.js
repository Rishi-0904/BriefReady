import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';

test('provider completion and bounded recovery', async (t) => {
  let replies = [];
  let calls = [];
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    calls.push(JSON.parse(body));
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(replies.shift()));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  process.env.ADAPTION_API_KEY = 'test-key';
  process.env.ADAPTION_BASE_URL = 'http://127.0.0.1:' + server.address().port + '/v1';
  process.env.ADAPTION_MAX_OUTPUT_TOKENS = '8192';
  process.env.ADAPTION_RECOVERY_MAX_OUTPUT_TOKENS = '12288';
  const { analyzeRequest } = await import('../server/analysis.js');
  const complete = { status: 'completed', output_text: JSON.stringify({ points: [], decisions: [] }) };
  const incomplete = { ...complete, status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } };
  await t.test('retries a token limit once and completes both passes', async () => {
    replies = [incomplete, complete, complete];
    calls = [];
    const result = await analyzeRequest('Build a website.');
    assert.equal(result.mode, 'ai');
    assert.deepEqual(calls.map((call) => call.max_output_tokens), [8192, 12288, 8192]);
  });
  await t.test('shares the retry limit across passes', async () => {
    replies = [incomplete, complete, incomplete];
    calls = [];
    await assert.rejects(analyzeRequest('Build a website.'), { code: 'incomplete_max_output_tokens' });
    assert.equal(calls.length, 3);
  });
  await t.test('retries a completed response with invalid format once', async () => {
    replies = [{ status: 'completed', output_text: '{"points":[{"category":"invalid"}],"decisions":[]}' }, complete, complete];
    calls = [];
    const result = await analyzeRequest('Build a website.');
    assert.equal(result.mode, 'ai');
    assert.deepEqual(calls.map((call) => call.max_output_tokens), [8192, 8192, 8192]);
  });
  await t.test('rejects incomplete responses even with valid JSON', async () => {
    replies = [{ ...incomplete, incomplete_details: { reason: 'other' } }];
    calls = [];
    await assert.rejects(analyzeRequest('Build a website.'), { code: 'incomplete_other' });
    assert.equal(calls.length, 1);
  });
});
