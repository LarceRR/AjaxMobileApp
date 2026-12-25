# Project context

## Product

AjaxMobileApp is being developed as a **native iOS smart-home application**. The UI is intended to be implemented with SwiftUI and native Apple frameworks.

The current product brief is intentionally small:

- Build the native application foundation.
- Establish a maintainable feature-oriented source structure.
- Add a native navigation shell and separate destination screens.
- The first screen implementations may contain only native headings while the product structure is being agreed.

This repository is an early scaffold, not a finished smart-home product. Do not invent device behavior, backend contracts, integrations, or screens.

## Confirmed technical facts

Snapshot of the repository on 2026-12-26:

- Repository: `LarceRR/AjaxMobileApp`
- Build/package system: Swift Package Manager, used with xtool in the current development workflow.
- Package name: `Hello`
- Library product and target: `Hello`
- Swift tools version declared in `Package.swift`: `6.0`
- Declared minimum platform: iOS 17.
- App entry point: `Sources/Hello/HelloApp.swift` (`@main`, `HelloApp: App`).
- Current root screen: `Sources/Hello/ContentView.swift`.
- xtool configuration: `xtool.yml`.
- Current bundle identifier in `xtool.yml`: `com.example.Hello`.

The current source tree contains only the app entry point and the placeholder root view. There is no established feature, domain, networking, persistence, design-system, or test structure yet.

## Explicit constraints

- Use native SwiftUI for application screens and standard iOS navigation unless a requirement demonstrates that a custom solution is necessary.
- Keep the existing iOS 17 deployment baseline unless a deliberate platform decision changes it.
- Keep the app buildable through the existing SwiftPM/xtool workflow.
- Prefer Apple's built-in frameworks before adding third-party dependencies.
- Keep the architecture proportionate to the current stage. Static heading-only screens do not need repositories, use cases, persistence, or a ViewModel merely for appearance.

## Candidate product areas — not yet approved

The following are plausible smart-home areas to consider when defining product navigation:

- Home / Dashboard
- Rooms
- Devices
- Scenes
- Automations
- Activity / History
- Settings

These are discussion candidates only. Their names, count, grouping, and priority must be confirmed from product requirements before they become implementation contracts.

## Open product and technical decisions

Do not silently make these decisions:

1. Which destinations belong in the primary navigation, and which are detail screens?
2. Is the primary navigation a tab bar, another native navigation pattern, or something else?
3. What is the backend/API contract, if any?
4. Which device ecosystem or protocols are in scope (for example HomeKit, Matter, or a proprietary API)?
5. Is offline operation required? What data must persist locally?
6. What authentication and account model is required?
7. What visual language, localization, and accessibility requirements have been agreed?
8. What should the production app name and bundle identifier be? Current values are scaffold placeholders.

Until these questions are answered, build only the agreed structural foundation and avoid embedding assumptions in models or service interfaces.
