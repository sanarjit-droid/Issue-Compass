# Issue Compass

A read-only Jira Forge issue panel that helps teams understand blockers, linked work, owners and workflow inconsistencies without opening every linked ticket.

## Features
- Highlights incoming open blockers and relevant ownership information.
- Detects an issue marked Blocked when all visible incoming prerequisites are complete.
- Handles incomplete, restricted or rate-limited reads conservatively; it does not diagnose automation failures or change Jira.
- Includes a standalone, synthetic-data preview and automated logic/UI tests.

## Try the demo without Jira

[Download the source and offline demo (ZIP)](https://github.com/sanarjit-droid/Issue-Compass/archive/refs/heads/main.zip). Extract the archive and open `docs/index.html` in any modern web browser. It is a complete, interactive single-file demo built with fictional Jira issues. No accounts, installation, API token, network connection or hosting subscription required.

The demo shows a blocker being resolved and reopened, incomplete links, retry behavior, and a workflow-status warning. Controls are simulated; this is not a live Jira installation.
## Local development
Requires Node.js compatible with the pinned Forge CLI (Node 24 was used locally). In the repository root:

```sh
npm ci --ignore-scripts
npm test
npm run preview
```

Open `preview/Issue-Compass-Preview.html` to explore the sample scenarios. This preview uses fictional data and does not connect to Jira.

## Forge deployment
This portfolio copy deliberately omits the original app ID, site-specific deployment scripts and installation link. To deploy your own copy, register your own Forge app, check dependency audit and tooling, run Forge lint, and test on an authorized disposable Jira project before deployment. See the [Forge documentation](https://developer.atlassian.com/platform/forge/).

## Verification and limitations
The original development project passed 38 local tests and the live Jira blocker/reopening and workflow consistency checks. The December 2026 release review identified eight high-severity production dependency findings in an editor chain not used by the panel; exact production bundle verification was incomplete. Review current dependency advisories and verify installed versions before deploying. `npm run check:tooling` checks patched tooling resolution and may fail if an install restores the original Forge shrinkwrap dependencies. Do not bypass it.

Only visible Jira data is read; hidden links and incomplete responses can prevent a definitive result. The app uses the `read:jira-work` permission and does not modify issues. No credentials, private test data or live installation links are included.

