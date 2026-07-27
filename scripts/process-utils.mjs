import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const npmCommand = 'dependency-weather-map:npm';

function resolveCommand(command, arguments_, cwd) {
  if (command === 'git' && cwd) {
    return {
      command,
      arguments_: ['-c', `safe.directory=${path.resolve(cwd)}`, ...arguments_],
    };
  }
  if (command !== npmCommand) return { command, arguments_ };
  const bundledCli =
    process.env.npm_execpath ??
    path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
  if (existsSync(bundledCli)) {
    return {
      command: process.execPath,
      arguments_: [bundledCli, ...arguments_],
    };
  }
  return {
    command: process.platform === 'win32' ? 'npm.cmd' : 'npm',
    arguments_,
  };
}

export function run(command, arguments_, options = {}) {
  return new Promise((resolve, reject) => {
    const resolved = resolveCommand(command, arguments_, options.cwd);
    const child = spawn(resolved.command, resolved.arguments_, {
      cwd: options.cwd,
      env: options.env,
      shell: false,
      stdio: 'inherit',
    });
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(
        new Error(
          `${command} ${arguments_.join(' ')} failed with ${
            signal ? `signal ${signal}` : `exit code ${String(code)}`
          }.`,
        ),
      );
    });
  });
}

export async function capture(command, arguments_, options = {}) {
  const resolved = resolveCommand(command, arguments_, options.cwd);
  const result = await execFileAsync(resolved.command, resolved.arguments_, {
    cwd: options.cwd,
    encoding: 'utf8',
    env: options.env,
    maxBuffer: 16 * 1024 * 1024,
  });
  return {
    stdout: result.stdout,
    stderr: result.stderr,
  };
}
