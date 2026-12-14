# Contributing to AI Quota & Spend Dashboard

Thanks for your interest in contributing. Note: the implementation lives on the `main` branch; `master` is the initial placeholder branch, so base contributions on `main`.

## Getting started

```bash
git checkout main
npm install
npm test
npm run typecheck
npm run build
```

## Making changes

1. Fork the repository and create a feature branch.
2. Make focused changes; avoid unrelated reformatting.
3. Run the checks before opening a pull request:

```bash
npm test
npm run typecheck
npm run build
```

4. Open a pull request describing what changed and how you verified it. Screenshots are welcome for UI changes.
5. For bugs and feature requests, please use the issue templates.

## Code style

Match the style of the surrounding code. Keep pure logic separate from platform/UI code where the project already does so, and add or update tests for behaviour changes.

## Licence

By contributing, you agree that your contributions will be licensed under the [MIT Licence](LICENSE).
