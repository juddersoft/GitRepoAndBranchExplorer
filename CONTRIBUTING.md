# Contributing

Community pull requests are very welcome. This project is maintained by one person, and `main` receives tagged solo-maintainer releases only after the full typecheck and test suite passes.

## Security and privacy invariants

- Preserve zero telemetry, zero analytics, zero user accounts, and zero unrequested external network calls.
- Preserve Workspace Trust. `capabilities.untrustedWorkspaces.supported` must remain `false` in `package.json`, and `vscode.workspace.isTrusted` checks must be preserved for all Git and filesystem operations.
- Use `child_process.spawn` with argument arrays and `shell: false` for Git commands. Preserve `-c protocol.ext.allow=never`, strict reference and path validation, and byte caps.
- Keep browser-safe code under `src/webview/ui/` with no Node or `vscode` imports. Use DOM APIs such as `createElement` and `textContent`; never use `.innerHTML`, `.outerHTML`, `insertAdjacentHTML`, `eval`, or inline HTML `style="..."`. These rules are enforced by static checks in `tests/security.test.ts`.
- Avoid adding new runtime dependencies unless strictly justified.

## Before opening a pull request

Run all of the following locally:

```bash
npm install
npm run typecheck
npm run compile
npm test
git diff --check
```
