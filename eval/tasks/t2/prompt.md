Bug report: on machines with a low open-file limit (for example `ulimit -n 64`), closing a workspace can fail with `EMFILE: too many open files, open '/proc/<pid>/stat'`, and session cleanup aborts. The failing code is in `src/infrastructure/instrumentation/session-cleanup.ts`.

Fix it without changing the signature or the behavior of `stopSessionProcess`, and add a regression test.

Leave your changes uncommitted in the working tree. When you are done, summarize what you changed in a few lines.
