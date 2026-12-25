# Project context

## Product

AjaxMobileApp is being developed as a **native iOS smart-home application**. The UI is intended to be implemented with SwiftUI and native Apple frameworks.

The current product brief is intentionally small:

- Build a native iOS smart-home application with SwiftUI.
- Establish a maintainable feature-oriented source structure.
- Provide a native bottom tab bar with separate destination screens.
- Provide a full-screen interactive 3D sample floor plan on the Home destination using native RealityKit.

The current navigation contains four top-level destinations. Home renders the static six-room 3D sample; Rooms, Devices, and Settings remain placeholder destinations. The Automations screen remains in the feature source tree but is intentionally not exposed as a tab. This does not finalize the long-term product information architecture.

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

The source tree contains the native navigation shell and feature screens. Four screens are connected to the tab bar; the Automations screen is retained but currently hidden from primary navigation. The Home feature contains a pure-Swift floor-plan geometry model and a RealityKit presentation layer for the supplied static example plan. The package includes a Swift Testing target for deterministic geometry checks. No networking, persistence, or external 3D dependency has been introduced.

## Explicit constraints

- Use native SwiftUI for application screens and standard iOS navigation unless a requirement demonstrates that a custom solution is necessary.
- Keep the existing iOS 17 deployment baseline unless a deliberate platform decision changes it.
- Keep the app buildable through the existing SwiftPM/xtool workflow.
- Prefer Apple's built-in frameworks before adding third-party dependencies.
- Keep the 3D floor-plan rendering native: RealityKit owns scene entities, materials, and camera. On the iOS 17 baseline, the Home presentation embeds an `ARView` in `.nonAR` mode through a narrow `UIViewRepresentable` bridge. SwiftUI owns screen composition and lifecycle; the source geometry remains separate from rendering code.
- The current Home model represents the example SVG supplied with the 3D reference. It is not an SVG importer or a connection to real room/device data. The room geometry is rendered on the Home tab; the Rooms tab remains a separate future destination.
- Use layered emissive materials for the selected-room glow. This is a native glow approximation, not a pixel-identical replacement for the reference's post-processing bloom.
- Keep static RealityKit geometry batched by material. Reuse shared primitive MeshResource and ShapeResource instances, prebuild and cache every room-outline mesh before enabling selection, and use RealityKit transform animations instead of frame-timed main-thread tasks.
- The 3D sample ARView is virtual-only; set automaticallyConfigureSession to false so it does not start and manage an AR session.
- Keep the architecture proportionate to the current stage. Static heading-only screens do not need repositories, use cases, persistence, or a ViewModel merely for appearance.

## Current navigation scaffold

The initial top-level destinations are:

1. **Дом** — the primary home overview placeholder.
2. **Комнаты** — the rooms destination for future room-specific controls and details.
3. **Устройства** — the device catalogue/control area placeholder.
4. **Настройки** — app and account settings placeholder.

Each visible tab owns its own native `NavigationStack`. The Home screen uses RealityKit to render the sample plan edge-to-edge, including the status-bar and bottom safe areas, with one-finger orbit, pinch zoom, tap-to-select rooms, prebuilt emissive outlines, flat numbered room markers, white corner points, and a staged floor-then-wall intro animation. The grid remains a single batched mesh and the room floor tiles share one render mesh. Rooms, Devices, and Settings remain placeholders. There are no device controls or live device data yet.

The **Automations** feature screen remains at `Features/Automations/Presentation/AutomationsScreen.swift`, but it is not registered in the tab bar. Keep the screen file; removing it from primary navigation does not mean deleting the feature. Activity/History and a standalone Scenes destination remain possible future areas, not current requirements.

This four-tab arrangement is a starting point for the prototype. Revisit the final information architecture after the user has reviewed the running navigation shell.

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
9. What should the production app name and bundle identifier be? Current values are scaffold placeholders.

Until these questions are answered, build only the agreed structural foundation and avoid embedding assumptions in models or service interfaces.
