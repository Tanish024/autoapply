---
trigger: always_on
---

# Auto-Push Policy

After completing any file edits for a user prompt in this workspace:

1. Check `git status` for modified, added, or deleted files.
2. Stage the changes (`git add -A`), commit with a clear, concise commit message describing the changes, and push to `origin` (`https://github.com/Tanish024/autoapply.git`) on the current branch before finishing the response.
3. Verify that `git push` succeeded and report the commit hash/branch in the final response.
4. Never commit secrets, `.env` files, or credentials.
