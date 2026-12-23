# CI pipeline

One workflow, `.github/workflows/ci.yml`, that runs the commands from `CODEBASE.md` on every PR. For a remote that isn't GitHub, write the same jobs for that host's CI.

## Rules

- **Same commands as local.** Each `run:` line is a command from `CODEBASE.md`, so a red check can be reproduced by pasting it.
- **Run each command first.** If the toolchain isn't here (Swift in a Linux container, say), mark the job unverified in the draft; its first CI run is the test.
- **Only tools the repo already uses.** A linter or formatter with no config and no history in the repo is a suggestion for the user.
- **One job per toolchain**, so a Swift failure and a Python failure show up separately.
- **No secrets in PR jobs.** When a build needs a secrets file, create it from the committed example file. If the build needs real values, leave that build out and say so.
- **Pin the runner** when the toolchain depends on its version. Look up which image has it at `https://raw.githubusercontent.com/actions/runner-images/main/README.md`.
- **Use each action's newest major version**: `git ls-remote --tags https://github.com/actions/checkout`. The majors below were current on 2026-12-22.
- **Cost:** standard runners are free for public repos. In a private repo they use the plan's minutes, and macOS costs several times more than Linux, so ask before adding a macOS job there.

## Existing CI

Leave working workflows as they are. If none runs the tests, propose one job in the existing file, or a new `ci.yml` if that file does something unrelated (a deploy, a schedule).

## Skeleton

```yaml
name: ci
on:
  pull_request:
  push:
    branches: [main] # the repo's default branch
permissions:
  contents: read
concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true
jobs:
  # one or more of the jobs below
```

## Jobs

Set `working-directory` when the package isn't at the repo root.

**Rust**

```yaml
  rust:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v7
      - run: rustup toolchain install stable --profile minimal --component rustfmt,clippy
      - run: cargo fmt --check
      - run: cargo clippy --all-targets -- -D warnings
      - run: cargo test
```

With a `rust-toolchain.toml`, that file picks the toolchain: replace the `rustup` line with `rustup show`.

**Swift package**

```yaml
  swift:
    runs-on: xcode-27 # must have the swift-tools-version in Package.swift
    timeout-minutes: 30
    steps:
      - uses: actions/checkout@v7
      - run: swift --version
      - run: swift test
```

**iOS app from XcodeGen** (add to the Swift job, or make it a second job)

```yaml
      - run: brew install xcodegen
      - run: cp Config/Secrets.example.xcconfig Config/Secrets.xcconfig
      - run: xcodegen
      - run: xcodebuild -project <App>.xcodeproj -scheme <App> -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
```

This proves the app compiles. Anything that needs a real phone (Live Activities, push) stays a manual check; list those in `CODEBASE.md`.

**Node** (use the package manager whose lockfile is there)

```yaml
  node:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 22 # match .nvmrc or "engines"
          cache: npm
      - run: npm ci
      - run: npm test
```

Add `npm run lint`, `npm run typecheck` and `npm run build` for the scripts that exist in `package.json`.

**Python**

```yaml
  python:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-python@v7
        with:
          python-version: "3.12" # match requires-python
      - run: pip install -r requirements.txt
      - run: python -m pytest
```

Drop the install line for a standard-library-only project, and use its own test command (`python -m unittest discover`, say).

**No code to test** (a docs or config repo): check what can break, such as JSON and YAML that must parse or scripts that must pass `bash -n`. If nothing can, skip CI and say why.
