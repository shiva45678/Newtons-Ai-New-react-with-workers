import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const REPO_URL = 'https://github.com/shiva45678/Newtons-Ai-New-react-with-workers.git';
const DIST_DIR = resolve('dist');

const run = (cmd, args) =>
  execFileSync(cmd, args, { stdio: 'inherit' });

const git = (cwd, args) =>
  execFileSync('git', args, { cwd, stdio: 'inherit' });

// 1. Install dependencies
console.log('Installing dependencies...');
run('npm', ['install']);

// 2. Build frontend
console.log('Building frontend...');
run('npm', ['run', 'build']);

if (!existsSync(DIST_DIR)) {
  console.error('dist folder not found — build failed.');
  process.exit(1);
}

const workDir = mkdtempSync(join(tmpdir(), 'newtons-deploy-'));

try {
  console.log(`Cloning ${REPO_URL} ...`);
  try {
    git(workDir, ['clone', '--depth', '1', REPO_URL, '.']);
  } catch {
    // Repo may be empty or unreachable via clone depth; retry without depth
    git(workDir, ['clone', REPO_URL, '.']);
  }

  // Ensure we are on the main branch (handles empty repos / other default branches)
  try {
    git(workDir, ['checkout', '-B', 'main']);
  } catch {
    git(workDir, ['checkout', '-b', 'main']);
  }

  // Only wipe the assets folder in the repo; other files are left untouched
  const assetsDir = join(workDir, 'assets');
  rmSync(assetsDir, { recursive: true, force: true });
  mkdirSync(assetsDir, { recursive: true });

  // Copy all build output into the repo root
  cpSync(DIST_DIR, workDir, { recursive: true });

  const status = execFileSync('git', ['status', '--porcelain'], { cwd: workDir, encoding: 'utf8' });
  if (!status.trim()) {
    console.log('No changes to deploy.');
    process.exit(0);
  }

  const gitOut = (args) => {
    try {
      return execFileSync('git', args, { cwd: workDir, encoding: 'utf8' }).trim();
    } catch {
      return '';
    }
  };
  const name = gitOut(['config', 'user.name']) || 'frontend-deploy';
  const email = gitOut(['config', 'user.email']) || 'deploy@localhost';

  git(workDir, ['add', '-A']);
  git(workDir, ['-c', `user.name=${name}`, '-c', `user.email=${email}`, 'commit', '-m', 'Deploy frontend build']);
  git(workDir, ['push', 'origin', 'main']);

  console.log('Deployed dist/ to the root of main branch of Newtons-Ai-New-react-with-workers.');
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
