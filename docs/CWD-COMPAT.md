# cwd template compatibility fix

This fix is included in Purge Community `1.2.0`; the initial local compatibility package was `1.1.71-compat.cwd.1`. This release only fixes a missing-variable error in prompt rendering; it does not extend or re-apply host patches.

Related upstream issue #114 and PR #115 (the original upstream repository is no longer reachable; the numbers are kept for historical record only). The local DSH 0.2.1-rc.1 likewise only registers provider/model, and injecting `Your working directory is {{cwd}}.` raises an error before the request is sent.

- The configured template personaSuffix is empty, so the configuration layer does not require a variable that does not exist.
- At runtime, the dynamic suffix or the static fallback is selected based on whether `cwd` exists in `assembled.variables` and is not undefined.
- The user's prompt file is not modified, a non-default custom suffix is not overwritten, and the host assembly is not changed in place; repeated processing is idempotent.
- The model interface, the rest of the identity/rule handling logic, existing settings and standalone UI plugins are not changed.

Run the regression test using the target DSH's real system-prompt module:

```sh
node test/cwd-compat.mjs /absolute/path/to/dsh-system-prompt/lib/index.js
```

The test covers missing, undefined, valid path and empty string; each is then tested for a missing suffix, a legacy cwd suffix and a custom suffix, for 12 scenarios in total. Passing the rendering test does not mean that all Purge patches have been verified compatible with the new DSH; native conversation acceptance must be checked separately after reloading the plugin.
