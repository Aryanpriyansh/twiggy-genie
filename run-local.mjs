
import { spawn } from 'node:child_process'
import {
  access,
  copyFile,
  readFile,
  writeFile
} from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// --------------------------------------------------
// 1. Project configuration
// --------------------------------------------------

const root = resolve(fileURLToPath(new URL('.', import.meta.url)))
const serverDirectory = resolve(root, 'server')
const clientDirectory = resolve(root, 'client')
const isWindows = process.platform === 'win32'

// --------------------------------------------------
// 2. Check whether a file or directory exists
// --------------------------------------------------

async function exists(path) {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

// --------------------------------------------------
// 3. Run a command and return its exit code
// --------------------------------------------------

function run(command, args, cwd) {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(command, args, {
      cwd,
      stdio: 'inherit',

      // Only use the shell for Windows .cmd files.
      shell: isWindows && command.toLowerCase().endsWith('.cmd'),

      windowsHide: true
    })

    child.once('error', (error) => {
      rejectRun(error)
    })

    child.once('close', (code, signal) => {
      resolveRun({
        code: code ?? (signal ? 1 : 0)
      })
    })
  })
}

// --------------------------------------------------
// 4. Check Node.js version
// --------------------------------------------------

if (Number(process.versions.node.split('.')[0]) < 20) {
  console.error(
    'Twiggy Genie needs Node.js 20 or newer.'
  )

  process.exit(1)
}

// --------------------------------------------------
// 5. Configure server environment
// --------------------------------------------------

const serverEnvPath = resolve(serverDirectory, '.env')

if (!(await exists(serverEnvPath))) {
  const examplePath = resolve(serverDirectory, '.env.example')

  let contents = await readFile(examplePath, 'utf8')

  contents = contents.replace(
    /^JWT_SECRET=.*$/m,
    `JWT_SECRET=${randomBytes(48).toString('base64url')}`
  )

  await writeFile(serverEnvPath, contents, {
    flag: 'wx'
  })

  console.log(
    'Created server/.env and generated a local JWT secret.'
  )
}

// --------------------------------------------------
// 6. Configure client environment
// --------------------------------------------------

const clientEnvPath = resolve(clientDirectory, '.env')

if (!(await exists(clientEnvPath))) {
  await copyFile(
    resolve(clientDirectory, '.env.example'),
    clientEnvPath
  )
}

// --------------------------------------------------
// 7. Validate environment variables
// --------------------------------------------------

const serverEnv = await readFile(serverEnvPath, 'utf8')

if (!/^GEMINI_API_KEY=\S+/m.test(serverEnv)) {
  console.error(
    'Add your Gemini API key to server/.env on the GEMINI_API_KEY= line.'
  )

  process.exit(1)
}

if (!/^JWT_SECRET=.{32,}$/m.test(serverEnv)) {
  console.error(
    'Set JWT_SECRET in server/.env to at least 32 characters.'
  )

  process.exit(1)
}

// --------------------------------------------------
// 8. Install dependencies if necessary
// --------------------------------------------------

const npmCommand = isWindows ? 'npm.cmd' : 'npm'

for (const directory of [
  serverDirectory,
  clientDirectory
]) {
  if (!(await exists(resolve(directory, 'node_modules')))) {
    const name =
      directory === serverDirectory ? 'server' : 'client'

    console.log(`Installing dependencies in ${name}...`)

    const installed = await run(
      npmCommand,
      ['install'],
      directory
    )

    if (!installed || installed.code !== 0) {
      console.error(`Dependency installation failed in ${name}.`)
      process.exit(installed?.code ?? 1)
    }
  }
}

// --------------------------------------------------
// 9. Seed the MongoDB dataset
// --------------------------------------------------

console.log(
  'Seeding the supplied 120-restaurant, 3,000-dish dataset...'
)

let seeded

try {
  seeded = await run(
    process.execPath,
    ['scripts/seedDataset.js'],
    serverDirectory
  )
} catch (error) {
  console.error(
    'Could not start the dataset seeding process:',
    error.message
  )

  process.exit(1)
}

if (!seeded || typeof seeded.code !== 'number') {
  console.error(
    'Dataset seeding did not return a valid exit code.'
  )

  process.exit(1)
}

if (seeded.code !== 0) {
  console.error(
    'Dataset seeding failed. Check MongoDB and MONGODB_URI in server/.env.'
  )

  process.exit(seeded.code)
}

console.log('Dataset seeding completed successfully!')

// --------------------------------------------------
// 10. Start backend and frontend
// --------------------------------------------------

console.log(
  'Starting Twiggy API on http://localhost:3001'
)

console.log(
  'Starting Twiggy web app on http://localhost:5173'
)

console.log(
  'Open http://localhost:5173/genie'
)

console.log(
  'Press Ctrl+C here to stop both servers.'
)

const children = [
  spawn(
    process.execPath,
    ['src/server.js'],
    {
      cwd: serverDirectory,
      stdio: 'inherit',
      windowsHide: true
    }
  ),

  spawn(
    process.execPath,
    ['node_modules/vite/bin/vite.js', '--host', '0.0.0.0'],
    {
      cwd: clientDirectory,
      stdio: 'inherit',
      windowsHide: true
    }
  )
]

// --------------------------------------------------
// 11. Stop both services safely
// --------------------------------------------------

let stopping = false

const stopChildren = async (code) => {
  if (stopping) return

  stopping = true

  for (const child of children) {
    if (
      child.exitCode == null &&
      child.signalCode == null
    ) {
      child.kill()
    }
  }

  await Promise.all(
    children.map((child) => {
      return new Promise((resolveExit) => {
        if (
          child.exitCode != null ||
          child.signalCode != null
        ) {
          resolveExit()
          return
        }

        child.once('close', resolveExit)
      })
    })
  )

  process.exitCode = code
}

// --------------------------------------------------
// 12. Handle shutdown signals
// --------------------------------------------------

process.once('SIGINT', () => {
  void stopChildren(0)
})

process.once('SIGTERM', () => {
  void stopChildren(0)
})

// --------------------------------------------------
// 13. Monitor both services
// --------------------------------------------------

const firstExit = await Promise.race(
  children.map((child) => {
    return new Promise((resolveExit) => {
      child.once('close', (code, signal) => {
        resolveExit({
          code: code ?? (signal ? 1 : 0)
        })
      })

      child.once('error', (error) => {
        console.error(
          `A Twiggy service failed to start: ${error.message}`
        )

        resolveExit({
          code: 1
        })
      })
    })
  })
)

await stopChildren(firstExit.code)
