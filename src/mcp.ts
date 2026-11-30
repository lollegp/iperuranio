import {createInterface} from 'node:readline';
import {records, search, draft, fail, publish, config, loadPending, render, pendingIds} from './core.ts';

const definitions = [
  ['memory_search', 'Search project decisions', {query: 'string'}, ['query']],
  ['memory_save', 'Stage a concise English summary as pending', {
    text: 'string',
    reason: 'string',
    ticket: 'string',
    source: 'string',
    kind: 'string',
    supersedes: 'string'
  }, ['text']],
  ['memory_publish', 'Publish a completed decision whose implementation was authorized beforehand', {id: 'string'}, ['id']],
  ['memory_explain', 'Read the evidence for a decision', {id: 'string'}, ['id']],
  ['memory_get_history', 'Follow linked records', {id: 'string'}, ['id']],
  ['memory_get_handoff', 'Search project handoffs', {query: 'string'}, ['query']],
  ['memory_challenge', 'Stage a challenge to a decision', {
    id: 'string',
    text: 'string',
    reason: 'string'
  }, ['id', 'text']]
];

export function invoke(root: string, name: string, a: any) {
  if (name === 'memory_search') return search(root, a.query);
  if (name === 'memory_publish') return publish(root, a.id);
  if (name === 'memory_save') return draft(root, a);
  if (name === 'memory_challenge') return draft(root, {
    text: a.text,
    reason: a.reason,
    target: a.id,
    kind: 'challenge'
  });
  if (name === 'memory_get_handoff') return search(root, a.query, '', '', 'handoff');
  const all = records(root);
  const r = all.find(x => x.id === a.id);
  if (!r && name === 'memory_explain' && pendingIds(config(root).pending).includes(a.id)) {
    const {data} = loadPending(root, a.id);
    return {id: a.id, status: 'pending', body: render(data)};
  }
  if (!r) fail('Unknown record');
  if (name === 'memory_explain') return r;
  if (name !== 'memory_get_history') fail('Unknown tool');
  const related = new Set([r.id]);
  for (let size = -1; size !== related.size;) {
    size = related.size;
    for (const row of all) for (const link of row.body.matchAll(/^(?:supersedes|target): ([a-f0-9]{24})$/gm))
      if (related.has(row.id) || related.has(link[1])) {
        related.add(row.id);
        related.add(link[1]);
      }
  }
  return all.filter(x => related.has(x.id));
}

export async function serve(root: string) {
  for await(const line of createInterface({input: process.stdin})) {
    let id = null;
    try {
      const m = JSON.parse(line);
      if (m.id === undefined) continue;
      id = m.id;
      let result;
      if (m.method === 'initialize') result = {
        protocolVersion: '2025-06-18',
        capabilities: {tools: {}},
        instructions: 'Search project decisions before related edits. Open relevant records to check rationale and sources. Stage English candidates during the turn. Use memory_publish only for verified work authorized before implementation when enabled.',
        serverInfo: {name: 'iperuranio', version: '0.1.0'}
      };
      else if (m.method === 'ping') result = {};
      else if (m.method === 'tools/list') result = {
        tools: definitions.filter(([name]) => name !== 'memory_publish' || config(root).local.agentPublish === true).map(([name, description, props, required]) => ({
          name,
          description,
          inputSchema: {
            type: 'object',
            properties: Object.fromEntries(Object.entries(props).map(([k, type]) => [k, {type}])),
            required,
            additionalProperties: false
          }
        }))
      };
      else if (m.method === 'tools/call') result = {
        content: [{
          type: 'text',
          text: JSON.stringify(invoke(root, m.params.name, m.params.arguments ?? {}))
        }]
      };
      else {
        console.log(JSON.stringify({jsonrpc: '2.0', id, error: {code: -32601, message: 'Method not found'}}));
        continue;
      }
      console.log(JSON.stringify({jsonrpc: '2.0', id, result}));
    } catch {
      console.log(JSON.stringify({
        jsonrpc: '2.0',
        id,
        error: {code: -32602, message: 'Invalid request or unavailable record'}
      }));
    }
  }
}
