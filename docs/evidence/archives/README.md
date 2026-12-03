# Sanitized evidence archives

Created from local Eval artifacts and reports on 2026-12-02 and 2026-12-03. Archives exclude databases, provider configuration, environment dumps and credentials. Each ZIP contains README.md, inventory.csv and SHA-256SUMS.

| Archive | Bytes | SHA-256 |
| --- | ---: | --- |
| [official-120-run-2026-12-02.zip](official-120-run-2026-12-02.zip) | 3706364 | `e58ecc8e3d0c1c4c55de1630410088db86e321d55951e8f03f44d3583a4092a9` |
| [native-2026-12-02.zip](native-2026-12-02.zip) | 68933 | `bcef4895b5d07adaad3f72c0ffe75493c8b07022a70da876a0c2be274f625362` |
| [recovery-unknown-2026-12-02.zip](recovery-unknown-2026-12-02.zip) | 24683 | `755bf44d2752ee2eb875e297f950daf623c0d52b0c1bb0f792429952bbf3b296` |
| [compaction-trigger-2026-12-02.zip](compaction-trigger-2026-12-02.zip) | 255543 | `32e4276939595a823796dcb778f0db0d5eaa2226a6ce004514226c419c02cd82` |
| [diagnosis-agent-2026-12-02.zip](diagnosis-agent-2026-12-02.zip) | 7625 | `cf58363cb1e616ec037be7503b26189ff066d6fbff3e3adbb5fbd8fd7ac5952f` |
| [harbor-results-2026-12-02.zip](harbor-results-2026-12-02.zip) | 16120 | `1b0fa1674f9187ba0f066c5f82c0af089bc36db7786084947852a5ed2237a660` |
| [harbor-jobs-sanitized-2026-12-02.zip](harbor-jobs-sanitized-2026-12-02.zip) | 1320467 | `45ec757bf65468488cdf5a5ed050de1c244cfa8cb6db1ee5dc4bc99a18334948` |
| [long-horizon-2026-12-03.zip](long-horizon-2026-12-03.zip) | 34760 | `e32374144a76b23be211553685a640d33fa756bee841de8ff3bd446930f500d2` |
| [native-repetition-2026-12-03.zip](native-repetition-2026-12-03.zip) | 70889 | `f6c2dee598571b7761ed0107d9197fce33905267d4af5ee11fcae56636e3e45b` |
| [desktop-repetition-2026-12-03.zip](desktop-repetition-2026-12-03.zip) | 86142 | `901771d1683cb599dd520ca10bcc101550698bba98449cc0eaf1176e8a2f6d94` |
| [controlled-compaction-2026-12-03.zip](controlled-compaction-2026-12-03.zip) | 769633 | `9981b5ddbe4cab2640c72f996b883a023b8ab0f8f3dce7d30c7ed82e4d76852f` |
| [diagnosis-known-root-2026-12-03.zip](diagnosis-known-root-2026-12-03.zip) | 89033 | `f87e5a2de59f8f677a85a745dc8c393ad824db3c59d865515a039e49ef968b4a` |
| [official-codex-5-2026-12-03.zip](official-codex-5-2026-12-03.zip) | 43622 | `a314821f2792478cfa5daf128c68e74a4ff8f6f0c22a784cea73ec5f13960a84` |

## Relationship to published work

| Archive | Scope |
| --- | --- |
| official-120-run | Published matrix only. New experiments never overwrite it. |
| native | Final smoke cases plus invalid ancestors retained for regression. |
| recovery-unknown | Eval-level unknown recovery, not pass/fail. |
| compaction-trigger | Trigger proof and invalid ancestor, not a benefit estimate. |
| diagnosis-agent | Sanitized diagnosis API export and report. |
| harbor-results | Report-level extraction retained separately for quick audit. |
| harbor-jobs-sanitized | All six locally available Harbor job directories, including trial logs, exceptions and verifier artifacts; credentials and secret-pattern values redacted. |
| long-horizon-2026-12-03 | Two corrected LONG-STRESS-01 terminal runs, partitioned by experiment and run; each has four verifier stages totaling 600-900 seconds. Both are `needs_review` with objective 100, not strict passes. |
| native-repetition-2026-12-03 | Nine same-provider Native runs for CODE-01, DOC-01 and CAL-02, three repetitions each. Costs are derived from the documented pricing snapshot. |
| desktop-repetition-2026-12-03 | Ten real desktop runs across DESK-01 through DESK-05, two repetitions each. Deterministic Markdown/CSV tests are recorded separately from this real-agent result. |
| controlled-compaction-2026-12-03 | Twelve paired LONG-COMPACT-01/02 runs under identical limits, with the recorded seed-42 paired bootstrap analysis. |
| diagnosis-known-root-2026-12-03 | Six preregistered samples, five valid diagnosis reports, one explicit unavailable sample, label revision, source paths and one clean manual LONG-TOOL-02 rerun. |
| official-codex-5-2026-12-03 | Official Terminal-Bench 2.1 five-task Codex attempt, all five retained trial directories and infrastructure errors, plus the 89-image disk feasibility estimate. No reward or model tokens were produced. |

## Archive verification

On 2026-12-02 all seven archives were extracted into temporary staging directories. Their archive-level SHA-256 values matched, all 2,430 entries listed in the internal `SHA-256SUMS` files were present with matching hashes, and a secret-pattern scan found no OpenAI keys, bearer tokens, generic API-key assignments, GitHub tokens, AWS access-key identifiers or private-key headers.

On 2026-12-03 the six new ZIP files were extracted independently into `D:/Temp/hearth-evidence-verify-20261203-1621-7f`. All 321 entries listed in their internal `SHA-256SUMS` files were present with matching hashes. All extracted text-format files were scanned and none contained OpenAI keys, bearer tokens, generic secret assignments, GitHub tokens, AWS access-key identifiers or private-key headers. Run evidence uses `runs/<experiment-id>/<case>/r<repetition>/<run-id>/artifacts`; Harbor evidence preserves each trial under `trials/<trial-name>`.

These are sanitized evidence archives. They support audit of the reported results but are not a claim that every raw trace, binary, database or credential-bearing runtime file was published.
