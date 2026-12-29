# Project rules
- This is a Manifest V3 Chrome extension written in plain JavaScript.
- No build step, no npm dependencies, no frameworks, no TypeScript, no ES modules in content scripts.
- The extension currently works. Never change behavior unless the task asks for it.
- Make small, targeted edits. Do not rewrite whole files.
- Code, comments, UI text and commit messages are in English.
- Never write API keys into the repository.
- After editing, run `node --check` on every changed .js file.
- At the end, list changed files and what I should test manually.
