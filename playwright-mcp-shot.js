const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const nodePath = 'C:\\Users\\CristianAlbornoz\\AppData\\Local\\Programs\\nodejs\\node.exe';
const cliPath = 'C:\\Users\\CristianAlbornoz\\AppData\\Local\\Programs\\nodejs\\node_modules\\@playwright\\mcp\\cli.js';
const outputPath = path.resolve('c:/Users/CristianAlbornoz/Desktop/test/akzio-screenshot.png');

function encodeMessage(message) {
  const json = JSON.stringify(message);
  return `Content-Length: ${Buffer.byteLength(json, 'utf8')}\r\n\r\n${json}`;
}

function createClient(command, args) {
  const child = spawn(command, args, { stdio: ['pipe', 'pipe', 'pipe'] });
  const pending = new Map();
  let nextId = 1;
  let buffer = Buffer.alloc(0);

  child.stdout.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (true) {
      const headerEnd = buffer.indexOf('\r\n\r\n');
      if (headerEnd === -1) break;
      const header = buffer.slice(0, headerEnd).toString('utf8');
      const match = header.match(/Content-Length: (\d+)/i);
      if (!match) throw new Error(`Missing Content-Length header: ${header}`);
      const length = Number(match[1]);
      const totalLength = headerEnd + 4 + length;
      if (buffer.length < totalLength) break;
      const body = buffer.slice(headerEnd + 4, totalLength).toString('utf8');
      buffer = buffer.slice(totalLength);
      const message = JSON.parse(body);
      if (message.id && pending.has(message.id)) {
        const { resolve, reject } = pending.get(message.id);
        pending.delete(message.id);
        if (message.error) reject(new Error(JSON.stringify(message.error)));
        else resolve(message.result);
      }
    }
  });

  child.stderr.on('data', (chunk) => {
    process.stderr.write(chunk);
  });

  child.on('exit', (code) => {
    if (code !== 0) {
      for (const [, { reject }] of pending) {
        reject(new Error(`MCP server exited with code ${code}`));
      }
      pending.clear();
    }
  });

  function request(method, params) {
    return new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      child.stdin.write(encodeMessage({ jsonrpc: '2.0', id, method, params }));
    });
  }

  function notify(method, params) {
    child.stdin.write(encodeMessage({ jsonrpc: '2.0', method, params }));
  }

  function close() {
    child.kill();
  }

  return { child, request, notify, close };
}

async function main() {
  const client = createClient(nodePath, [cliPath]);
  try {
    const initResult = await client.request('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'copilot-cli', version: '1.0.0' },
    });
    client.notify('notifications/initialized', {});

    const tools = await client.request('tools/list', {});
    console.log('TOOLS');
    console.log(JSON.stringify(tools, null, 2));

    const navigateTool = tools.tools.find((tool) => /navigate/i.test(tool.name));
    const screenshotTool = tools.tools.find((tool) => /screenshot/i.test(tool.name));

    if (!navigateTool || !screenshotTool) {
      throw new Error(`Expected navigate and screenshot tools. Found: ${tools.tools.map((tool) => tool.name).join(', ')}`);
    }

    console.log(`Using tools: ${navigateTool.name}, ${screenshotTool.name}`);

    const navigateResult = await client.request('tools/call', {
      name: navigateTool.name,
      arguments: { url: 'https://akzio.cl' },
    });
    console.log('NAVIGATE_RESULT');
    console.log(JSON.stringify(navigateResult, null, 2));

    const screenshotResult = await client.request('tools/call', {
      name: screenshotTool.name,
      arguments: {
        path: outputPath,
        fullPage: true,
        type: 'png',
      },
    });
    console.log('SCREENSHOT_RESULT');
    console.log(JSON.stringify(screenshotResult, null, 2));

    if (!fs.existsSync(outputPath)) {
      throw new Error(`Screenshot not found at ${outputPath}`);
    }

    const stats = fs.statSync(outputPath);
    console.log(`Saved screenshot to ${outputPath} (${stats.size} bytes)`);
  } finally {
    client.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
