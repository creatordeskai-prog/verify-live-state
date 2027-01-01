# Homebrew release gate (draft only)

No tap or formula has been published. The adjacent `verifylivestate.rb.in` is a non-installable template, deliberately missing the approved immutable source distribution URL, semver, SHA-256 and release-specific build resources. Do not copy it into a public tap as-is.

After the CLI source and Python package release are reviewed and published:

1. Obtain the approved distribution artifact from the immutable release and verify its exact digest; use that URL and SHA-256, not a moving branch URL.
2. Fill the placeholders and pin any build resources needed by the tested Homebrew Python build. Formula installation must not use network dependency resolution. Do not include credentials or optional LangChain/CrewAI dependencies.
3. Test `brew audit --strict --online`, `brew install --build-from-source` and `brew test` in a legitimate Homebrew environment. The formula test is offline: help, version, and rejection of an invalid nonpublic URL.
4. Only after real install/test evidence, put the formula at `Formula/verifylivestate.rb` in an approved public repository named `homebrew-verifylivestate` under the existing Creator Desk GitHub account. The proposed installation command at that point is `brew install creatordeskai-prog/verifylivestate/verifylivestate`. This is not currently available.

Official guidance: [tap creation](https://docs.brew.sh/How-to-Create-and-Maintain-a-Tap), [checksums](https://docs.brew.sh/Checksum-Requirements), [Python formulae](https://docs.brew.sh/Language-Specific-Formulae). No paid tiers, package uploads or new tap repositories are needed for this source template.
