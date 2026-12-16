# Security Policy

## Supported versions

Only the latest published version of `@nemoking1210/hermes-plugin-preview` receives security
fixes.

| Version        | Supported |
| -------------- | --------- |
| latest `0.x`   | ✅        |
| older releases | ❌        |

## Reporting a vulnerability

Please report suspected security vulnerabilities **privately** — do not open a public issue,
discussion or pull request.

Preferred channel: open a private report through GitHub's
[security advisory form](https://github.com/NemoKing1210/hermes-plugin-preview/security/advisories/new).
If that is unavailable, contact the maintainer [@NemoKing1210](https://github.com/NemoKing1210)
via GitHub.

Include as much of the following as you can:

- a short description of the issue and its potential impact;
- affected version(s) and environment (OS, Node.js, Python, browser);
- step-by-step reproduction or a proof of concept;
- any suggested fix or mitigation.

Please avoid including real secrets, credentials or personal data in your report.

## What to expect

- Acknowledgement of the report as soon as reasonably possible.
- Triage and a plan for a fix, with status updates while it is being worked on.
- Credit in the release notes if you would like to be acknowledged (opt-out is fine).

Please allow time for a fix and a patched release before any public disclosure.

## Scope

This project is a local development preview framework and a static preview builder. In scope are
issues such as:

- path traversal or unintended file reads in the dev server or static build;
- arbitrary command execution through `backend.command` or adapter loading configurable by an
  untrusted source;
- unsafe HTML/CSS/script injection in the preview shell or generated static output;
- dependency vulnerabilities with a realistic exploit path.

The dev server is intended for local, trusted use and binds only to `localhost`. Exposing a
development preview server to an untrusted network is out of scope; static previews contain
mock data and are not a security boundary.
