# Project context

## Product

AjaxMobileApp is being developed as a **native iOS smart-home application**. The UI is intended to be implemented with SwiftUI and native Apple frameworks.

The current product brief is intentionally small:

- Build a native iOS smart-home application with SwiftUI.
- Establish a maintainable feature-oriented source structure.
- Provide a native bottom tab bar with separate destination screens.
- Keep the initial destinations as heading-only placeholders while the product experience is being designed.

The first navigation scaffold contains five top-level tabs: **Дом**, **Комнаты**, **Устройства**, **Автоматизации**, and **Настройки**. This is the agreed implementation scope for the initial shell, not a claim that the final product information architecture is complete. Scenes are grouped under Automations for now; Activity/History is not part of this first navigation pass.

This repository is still an early scaffold, not a finished smart-home product. Do not invent device behavior, backend contracts, integrations, or screens.

## Confirmed technical facts

Snapshot of the repository on 2026-12-26:

- Repository: `LarceRR/AjaxMobileApp`
- Build/package system: Swift Package Manager, used with xtool in the current development workflow.
- Package name: `Hello`
- Library product and target: `Hello`
- Swift tools version declared in `Package.swift`: `6.0`
- Declared minimum platform: iOS 17.
- App entry point: `Sources/Hello/App/HelloApp.swift` (`@main`, `HelloApp: App`).
- App navigation root: `Sources/Hello/App/AppRootView.swift`.
- Tab identifiers and labels: `Sources/Hello/App/Navigation/AppTab.swift`.
- Feature screens: `Sources/Hello/Features/<Feature>/Presentation/<Feature>Screen.swift`.
- xtool configuration: `xtool.yml`.
- Current bundle identifier in `xtool.yml`: `com.example.Hello`.

The source tree now contains the native navigation shell and five heading-only feature screens. Domain models, networking, persistence, design-system components, and test targets have not yet been introduced.

## Explicit constraints

- Use native SwiftUI for application screens and standard iOS navigation unless a requirement demonstrates that a custom solution is necessary.
- Keep the existing iOS 17 deployment baseline unless a deliberate platform decision changes it.
- Keep the app buildable through the existing SwiftPM/xtool workflow.
- Prefer Apple's built-in frameworks before adding third-party dependencies.
- Keep the architecture proportionate to the current stage. Static heading-only screens do not need repositories, use cases, persistence, or a ViewModel merely for appearance.

## Current navigation scaffold

The initial top-level destinations are:

1. **Дом** — the primary home overview placeholder.
2. **Комнаты** — the rooms area placeholder.
3. **Устройства** — the device catalogue/control area placeholder.
4. **Автоматизации** — the automations area; scenes may live here until product requirements say otherwise.
5. **Настройки** — app and account settings placeholder.

Each tab owns its own native `NavigationStack`. The current screens contain only a native SwiftUI heading. There are no device controls, sample device data, or automation behaviors yet.

This five-tab arrangement is a starting point for the prototype. Revisit the final information architecture after the user has reviewed the first running navigation shell. Activity/History and a standalone Scenes destination remain possible future areas, not current requirements.

## Open product and technical decisions

Do not silently make these decisions:

1. What are the detailed subpages and drill-down flows inside each top-level section?
2. Should Scenes eventually remain inside Automations or become a separate destination?
3. Does the product need an Activity/History destination, and where should it live?
4. What is the backend/API contract, if any?
5. Which device ecosystem or protocols are in scope (for example HomeKit, Matter, or a proprietary API)?
6. Is offline operation required? What data must persist locally?
7. What authentication and account model is required?
8. What visual language, localization, and accessibility requirements have been agreed?
9. What should the production app name and bundle identifier be? Current values are scaffold placeholders? are answered, build only the agreed structural foundation and avoid embedding assumptions in models or service interfaces.
