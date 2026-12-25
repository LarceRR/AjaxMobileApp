# Agent instructions

These rules apply to every AI agent and contributor working in this repository.

## Read before changing code

1. Read `docs/PROJECT_CONTEXT.md` to understand the product scope and what is confirmed versus undecided.
2. Read `docs/ARCHITECTURE.md` before adding files, dependencies, state management, or application flows.
3. Inspect the current implementation and the relevant call sites. Do not assume the repository still matches an earlier description.
4. For unfamiliar or version-sensitive Swift, SwiftUI, SDK, and Xcode behavior, verify the current official Apple or Swift documentation. Do not present guesses as facts.

## Product and platform constraints

- This is a native iOS smart-home application. Use Swift and SwiftUI as the default UI technology.
- Prefer native Apple frameworks and controls. Do not introduce web views, cross-platform UI frameworks, or third-party UI kits without an explicit product need and approval.
- The package currently targets iOS 17 or later. Do not raise or lower the deployment target without checking API availability and discussing the impact.
- Do not assume a backend, device protocol, HomeKit/Matter integration, authentication provider, persistence technology, or product navigation map that has not been agreed.
- Treat candidate feature names in the architecture document as planning suggestions, not implemented or final product requirements.

## Architecture rules

- Organize source code by product feature first. Keep each feature's presentation, domain, and data concerns close to that feature.
- Use `App` for application composition and navigation, `Features` for product capabilities, `Shared` for genuinely cross-feature UI/presentation utilities, and `Core` for cross-feature infrastructure.
- Do not create empty folders or layers just to satisfy a diagram.
- Keep feature-specific business logic inside its feature. Promote code to `Shared` or `Core` only when there is a real cross-feature need.
- Keep domain types and rules independent from SwiftUI, networking, and persistence frameworks.
- SwiftUI Views render state and forward user intent. Keep networking, persistence, and non-trivial business rules out of `body`.
- Do not create a ViewModel for every View. A simple static or presentational view can remain a plain `View`.
- Use protocols and dependency injection where they establish a useful boundary, enable testing, or isolate an external system. Avoid protocol wrappers and abstractions with no concrete benefit.
- Do not add a large architecture framework such as The Composable Architecture (TCA) by default. Propose it only if the product's state transitions and effects justify its added concepts and dependency.

## Swift and SwiftUI conventions

- Follow the official [Swift API Design Guidelines](https://www.swift.org/documentation/api-design-guidelines/): clarity at the point of use is more important than brevity.
- Use `UpperCamelCase` for types and `lowerCamelCase` for properties, functions, variables, and enum cases.
- Prefer value types (`struct` and `enum`) for models and immutable data. Use reference types when identity or shared mutable state is required.
- For new observable UI state on the current iOS 17+ baseline, prefer the Observation framework (`@Observable`) over introducing legacy `ObservableObject` patterns without a compatibility reason.
- Keep UI-facing observable state isolated to the main actor when appropriate; make concurrency boundaries explicit.
- Use `@State` for view-owned transient state, `@Binding` for an explicit child-to-parent state connection, and environment injection for genuinely shared dependencies/state. Keep one clear source of truth.
- Do not use `@State` as a substitute for durable persistence.
- Prefer structured concurrency (`async/await`, task groups, actors where needed). Avoid unowned fire-and-forget tasks and unsafe concurrency escape hatches.
- Keep SwiftUI `body` declarative and side-effect free. Use lifecycle tasks or explicit actions for effects, with cancellation and error handling considered.
- Prefer native navigation and controls. Do not build custom replacements for standard iOS behavior without a requirement.
- Preserve accessibility, Dynamic Type, and system interaction conventions when building UI.

## File and function size

These are review heuristics, not hard compiler limits or reasons to split code mechanically:

- Aim for small, single-purpose functions, commonly around 10–30 lines. Review functions above roughly 40 lines and split only when there is a meaningful responsibility boundary.
- Keep a SwiftUI `body` easy to scan. When it grows beyond roughly 30–50 lines or mixes unrelated sections, extract cohesive subviews.
- A source file around 200–300 lines is a useful point to review responsibility boundaries. A larger file is acceptable when the code is cohesive; a smaller file is not automatically better.
- Prefer one primary top-level type per file. Small private helper types that are tightly coupled to that type may stay beside it.
- Do not create a new file for every tiny expression or wrapper. Avoid both god files and excessive micro-files.
- Name files after their primary type or responsibility. Keep extensions in a separate file only when they form a coherent group of behavior.

## Dependencies, performance, and security

- Before adding a package, check whether Apple frameworks or an existing project dependency already solve the problem.
- Before adding a third-party package, verify its current maintenance, license, supported platforms, Swift compatibility, and transitive dependencies. Explain why the dependency is needed.
- Do not optimize based on intuition alone. First identify a measurable problem; use profiling/instruments where available.
- Avoid avoidable work in `body`, unstable list identity, unnecessary type erasure, duplicate state, and unbounded background tasks.
- Never commit API keys, passwords, signing material, private certificates, or personal tokens. Keep secrets in an appropriate secure store such as Keychain or the local environment.
- Do not log credentials, authorization headers, private device data, or sensitive payloads.
- Avoid force unwraps and silent error suppression. Handle expected failures explicitly and give useful diagnostics without exposing secrets.

## Required workflow for every task

1. **Inspect:** read relevant docs, inspect the existing implementation, dependencies, deployment target, and callers.
2. **Clarify evidence:** distinguish confirmed requirements from assumptions. Research unfamiliar APIs in official documentation.
3. **Plan:** state the intended files and responsibilities before a broad change. Prefer the smallest cohesive change.
4. **Implement:** preserve current behavior unless the task explicitly changes it. Do not do unrelated cleanup.
5. **Review:** check architecture boundaries, accessibility, concurrency, security, naming, complexity, and accidental duplication.
6. **Verify:** run the strongest relevant build, tests, and runtime checks available in the current environment. Do not claim a check passed if it was not run.
7. **Report:** summarize changed files, decisions, tests run, and anything not verified. Update project documentation when a lasting architectural decision changes.

When uncertain, stop and verify instead of inventing an API or introducing a speculative abstraction. If research cannot resolve a product decision, record it as an open question rather than silently deciding it.
