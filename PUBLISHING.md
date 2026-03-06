# Publishing Guide

## 1) Prepare GitHub Repository

1. Initialize the repository and push to GitHub.
2. Update real repository URLs in `package.json`:
- `homepage`
- `repository.url`
- `bugs.url`

## 2) Local Pre-Publish Checks

```bash
npm install
npm run clean
npm run build
npm run typecheck
npm pack
```

Verify that the packed tarball contains only:
- `dist/**/*`
- `README.md`
- `LICENSE`

## 3) Publish to npm

```bash
npm login
npm publish
```

For first-time public publish of a scoped package:

```bash
npm publish --access public
```

## 4) Versioning Strategy

Use semantic versioning:
- `fix` -> patch
- backward-compatible feature -> minor
- breaking change -> major

Example:

```bash
npm version patch
npm publish
```
