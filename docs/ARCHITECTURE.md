# Architecture

## 1. Architectural direction

Use a **feature-first SwiftUI architecture with pragmatic MVVM and native state management**.

This borrows the useful organizing principle of Feature-Sliced Design — code is grouped around product capabilities — without mechanically copying a React/web architecture into Swift. SwiftUI already provides view composition, state observation, bindings, and navigation primitives. The project should use those capabilities instead of adding layers by habit.

The architecture has four top-level areas:

- **App** — application entry point, composition root, and navigation.
- **Features** — user-facing product capabilities and their local presentation/domain/data code.
- **Shared** — small reusable UI primitives and utilities genuinely used by multiple features.
- **Core** — cross-feature infrastructure such as networking, persistence, logging, and external integrations.

Do not create all subfolders immediately. Add a directory when there is code that belongs there.

### Why not full Clean Architecture or TCA immediately?

The current app is a small SwiftUI scaffold. A static heading screen does not benefit from a repository, use case, ViewModel, reducer, and store all at once.

Introduce boundaries when there is real complexity: external data sources, business rules, multiple consumers, shared state transitions, or a meaningful testing seam. TCA or another state-management framework can be evaluated later if the app develops complex coordinated workflows; it is not the default for this project.

## 2. Current repository state

The repository currently has one SwiftPM library product and one target named `Hello`, declares Swift tools 6.0 and iOS 17, and is built through the existing xtool workflow.

Current source structure:

- `Sources/Hello/App/HelloApp.swift` — `@main` app entry point.
- `Sources/Hello/App/AppRootView.swift` — native tab navigation composition.
- `Sources/Hello/App/Navigation/AppTab.swift` — tab identity, labels, and system symbols.
- `Sources/Hello/Features/<Feature>/Presentation/<Feature>Screen.swift` — feature screens; Home hosts the full-screen RealityKit example floor plan; Rooms, Devices, and Settings remain heading-only, and Automations is retained but not currently exposed.
- `Sources/Hello/Features/Home/Domain/FloorPlanGeometry.swift` — pure Swift source geometry, room shapes, and doorway segmentation.
- `Sources/Hello/Features/Home/Presentation/HomeFloorPlanSceneView.swift` and `HomeFloorPlanSceneController.swift` — SwiftUI/UIViewRepresentable bridge, iOS 17 non-AR `ARView`, touch gesture coordination, and RealityKit scene construction/rendering.
- `Tests/HelloTests/FloorPlanGeometryTests.swift` — deterministic tests for the example floor-plan geometry.

The Home feature now contains the pure-Swift example floor-plan geometry and native RealityKit scene. The package has a Swift Testing target for deterministic geometry checks. There are still no backend repositories, networking or persistence layers, or shared design-system components. The current bundle identifier `com.example.Hello` and package naming are scaffold values; do not rename them without confirming the intended production identity.

## 3. Target source layout

As the app grows, evolve toward this structure:

```text
Sources/Hello/
├── App/
│   ├── HelloApp.swift
│   ├── AppRootView.swift
│   └── Navigation/
│       └── AppTab.swift
│
├── Features/
│   ├── Home/
│   │   ├── Domain/
│   │   │   └── FloorPlanGeometry.swift
│   │   └── Presentation/
│   │       ├── HomeScreen.swift
│   │       ├── HomeFloorPlanSceneView.swift
│   │       └── HomeFloorPlanSceneController.swift
│   ├── Rooms/
│   │   ├── Domain/
│   │   │   └── FloorPlanGeometry.swift
│   │   └── Presentation/
│   │       ├── RoomsScreen.swift
│   │       ├── FloorPlanSceneView.swift
│   │       └── HomeFloorPlanSceneController.swift
│   ├── Devices/
│   │   └── Presentation/
│   │       └── DevicesScreen.swift
│   ├── Automations/
│   │   └── Presentation/
│   │       └── AutomationsScreen.swift
│   └── Settings/
│       └── Presentation/
│           └── SettingsScreen.swift
│
├── Shared/
│   ├── UI/
│   ├── Formatting/
│   └── Extensions/
│
└── Core/
    ├── Networking/
    ├── Persistence/
    ├── Logging/
    └── Integrations/
```

The feature folders shown above contain the initial screens. Four screens are connected to the primary navigation. Home renders the supplied static six-room example with a pure Swift geometry model and a native RealityKit renderer. Rooms, Devices, and Settings remain heading-only. The Automations feature and its screen remain in the source tree, but are intentionally not registered as a tab. Keep it available for future routing; do not delete the page. Do not create additional features such as Scenes or Activity until their product role is confirmed.

A feature starts simple. When it becomes non-trivial, expand that feature locally:

```text
Features/Devices/
├── Presentation/
│   ├── DevicesScreen.swift
│   ├── DevicesViewModel.swift
│   └── Components/
├── Domain/
│   ├── Device.swift
│   ├── DeviceRepository.swift
│   └── UseCases/
└── Data/
    ├── DTOs/
    ├── Mappers/
    ├── DataSources/
    └── Repositories/
```

Do not create empty `Domain`, `Data`, or `ViewModels` folders for a feature that currently contains only a heading.

## 4. Dependency boundaries

Keep dependencies flowing inward toward stable business rules:

- `App` composes features and supplies app-wide dependencies.
- `Features/<Name>/Presentation` may depend on that feature's domain interfaces/models and on shared UI.
- `Features/<Name>/Data` implements data access required by that feature's domain.
- `Features/<Name>/Domain` contains pure Swift business models, rules, and interfaces. It must not import SwiftUI, SwiftData, or networking frameworks.
- `Shared` must not depend on a feature.
- `Core` must not depend on a feature or contain feature-specific business rules.
- Features should not reach into another feature's private implementation. If two features need the same concept, decide whether it is genuinely shared or whether one feature should expose a narrow interface.

The current SwiftPM target is a single module: folder boundaries are architectural conventions, not separate compiler-enforced modules. Split into separate Swift packages/targets only when a clear build, ownership, reuse, or dependency-isolation benefit appears.

### What belongs where?

| Area | Responsibility | Examples |
|---|---|---|
| App | Composition and application flow | app entry, root view, tab/route definitions |
| Feature Presentation | Screens and UI state | SwiftUI screens, feature components, optional ViewModel |
| Feature Domain | Business concepts and rules | device/room value types, repository interfaces, use cases |
| Feature Data | External data representation and implementation | API DTOs, mapping, repository implementations |
| Shared | Reusable cross-feature presentation code | buttons, typography tokens, formatting |
| Core | Shared technical infrastructure | API transport, persistence adapters, logging, platform integrations |

Do not create a generic `Helpers`, `Managers`, or `Common` dumping ground. Name utilities by what they do and place them at the narrowest valid scope.

## 5. SwiftUI presentation and state

### Views

A View should primarily:

- Describe UI from the current state.
- Compose native SwiftUI controls and smaller cohesive views.
- Forward user actions to a model/action handler.
- Expose accessibility information.

A View should not own API calls, persistence implementation, complex business rules, or large transformations in its `body`.

Do not make every visual subview a separate file. Keep tightly coupled, small private subviews near their parent. Move a component to its own file when it is reusable, independently understandable, or large enough to obscure the parent.

### ViewModel: use when it earns its place

Use a ViewModel or feature model when a screen/feature has meaningful presentation state, orchestration, validation, asynchronous loading, or non-trivial actions.

For new iOS 17+ code, prefer the Observation framework:

```swift
import Observation

@MainActor
@Observable
final class DevicesViewModel {
    private(set) var devices: [Device] = []
    private(set) var isLoading = false
    var errorMessage: String?

    // Feature actions and state transitions live here.
}
```

This is a pattern example, not a requirement to add a ViewModel to simple screens. Avoid pass-through ViewModels whose only job is to forward every property and action.

### Choose the right state owner

- `@State`: transient state owned by a View or an observable model whose lifetime is owned by that View.
- `@Binding`: explicit read/write connection to state owned by an ancestor.
- Plain properties: read-only data passed down the view hierarchy.
- `@Environment`: dependencies or state that are intentionally shared through a subtree; do not use it as an uncontrolled global service locator.
- `@Observable`: reference-type models whose changes should be tracked by SwiftUI.
- Durable storage: use an appropriate persistence service/framework. `@State` is not durable storage; `@AppStorage` is for small preferences, not the primary domain database.

Keep one source of truth. Derive values when they can be computed instead of storing duplicate state.

## 6. Navigation

Prefer native SwiftUI navigation:

- The initial iPhone shell uses four native `TabView` destinations: Дом, Комнаты, Устройства, and Настройки.
- Each top-level tab is wrapped in its own `NavigationStack`, so future drill-down flows can remain independent when users switch tabs.
- Tab identity, labels, and SF Symbols are defined in `App/Navigation/AppTab.swift`; the root composition lives in `App/AppRootView.swift`.
- Keep feature screens inside their feature folders. Do not put feature page implementations into the app root.
- Use `NavigationLink` for user-driven transitions and `navigationDestination` for typed destinations when detail flows are added.
- Add a small `Hashable` route enum only when programmatic navigation is genuinely needed. There is no route enum yet because the current pages have no detail destinations.
- Prefer a typed collection for a homogeneous navigation path. Use `NavigationPath` only when a heterogeneous path is actually needed.
- Pass stable identifiers or route values, not large mutable domain objects, through navigation state.
- Do not build a custom hamburger/sidebar menu merely because a web app might use one; use native platform navigation unless product requirements justify another pattern.

The four tabs are the initial prototype information architecture, not an irrevocable final taxonomy. The Automations screen remains implemented but is not exposed in the tab bar. Scenes may later be grouped under Automations; Activity/History is not in this first shell. Revisit those choices after reviewing the prototype.

## 7. Data and domain

Only introduce the layers that the feature needs.

When a feature starts receiving real data:

1. Define a domain model that represents the app's concepts, not the backend's JSON shape.
2. Define a repository interface when the feature needs an external data boundary or a meaningful test seam.
3. Put API DTOs and mapping in the Data layer.
4. Keep URLSession, HTTP details, decoding, persistence frameworks, and vendor SDK types outside the Domain layer.
5. Map external errors into useful app-level errors at the boundary.
6. Inject implementations from the app composition root.

Do not invent API endpoints, device protocols, authentication, offline behavior, or persistence choices before they are specified. HomeKit, Matter, and vendor-specific integrations must be treated as separate product/technical decisions.

## 8. Concurrency

- Prefer `async/await` and structured concurrency.
- Use actors when they protect shared mutable state or serialize access to a resource; do not create actors automatically for every service.
- Keep UI-observed state on the main actor where appropriate.
- Make data crossing concurrency boundaries safe and explicit. Respect `Sendable` diagnostics.
- Prefer lifecycle-bound SwiftUI tasks for screen work and consider cancellation when a view disappears or its input changes.
- Avoid detached tasks, untracked fire-and-forget work, global mutable state, and unsafe escape hatches such as `@unchecked Sendable` unless a reviewed low-level requirement justifies them.
- Do not perform network calls, expensive parsing, or blocking work synchronously in `body` or on the main actor.

## 9. Native UI, accessibility, and performance

- Prefer SwiftUI controls, system symbols, semantic colors, native navigation, and platform conventions.
- Support Dynamic Type and meaningful accessibility labels/values/traits.
- Use stable identifiers in dynamic collections.
- Avoid hard-coded screen dimensions when adaptive layout can solve the problem.
- Avoid expensive filtering/sorting/reformatting in frequently recomputed view bodies; move non-trivial work to an appropriate model/service.
- Do not add `AnyView` or custom layout systems without a concrete reason.
- The Home feature uses a narrow `UIViewRepresentable` bridge for `ARView` in `.nonAR` mode because the project targets iOS 17; keep this bridge and its UIKit gesture recognizers local to the feature. Set `automaticallyConfigureSession` to false for this virtual-only scene.
- Batch static geometry by material using `MeshDescriptor`, share unit `MeshResource` instances across repeated primitives, and reuse collision shapes. Avoid per-frame MainActor animation loops; use RealityKit's native transform animation APIs.
- Build all selected-room outline meshes before enabling interaction and toggle cached groups so a room tap never triggers mesh generation. In debug builds, RealityKit frame statistics can be enabled with the `-show-realitykit-stats` launch argument.
- Do not optimize speculatively. Measure performance problems with profiling tools before introducing complexity.

## 10. Code size, naming, and file boundaries

Use these as review prompts, not inflexible limits:

- Functions commonly fit in 10–30 lines. Review a function around 40+ lines for mixed responsibilities.
- A View's `body` should be easy to scan; around 30–50 lines is a useful point to consider extracting cohesive subviews.
- Review files around 200–300 lines for multiple responsibilities. Keep a longer file when it is cohesive and splitting it would make navigation worse.
- Prefer one primary top-level type per file. Closely related private helper views may remain in the same file.
- Avoid both one-file-per-line micro-fragmentation and giant files containing unrelated screens or logic.
- Use `UpperCamelCase` for types and `lowerCamelCase` for members and values.
- Name files after their primary type/responsibility. Keep extensions cohesive and purposeful.
- Follow Swift API Design Guidelines: clarity at the call site wins over clever abbreviations and unnecessary brevity.

## 11. Dependencies and security

Before adding a package or SDK:

1. Check whether a native Apple framework already covers the requirement.
2. Check current maintenance activity, license, supported OS versions, Swift compatibility, and transitive dependencies.
3. Explain what problem it solves and why the project cannot reasonably solve it with its existing stack.
4. Keep the dependency surface as small as practical.

Security baseline:

- Never commit credentials, private signing keys/certificates, tokens, or secrets.
- Use Keychain or an appropriate secure credential mechanism for secrets that must exist on-device.
- Do not write tokens or private payloads to logs.
- Validate external data at system boundaries.
- Handle errors explicitly; do not hide meaningful failures with blanket `try?` or force unwraps.

## 12. Testing and verification

Use a testing pyramid:

- Unit tests for deterministic business rules, model transformations, validation, and mapping.
- Integration tests for repository/data-source wiring and persistence/network boundaries where practical.
- UI tests for critical navigation and user journeys, not every tiny visual detail.

Prefer Swift Testing for new unit/integration tests when the toolchain and environment support it. Use XCTest/XCUIAutomation where appropriate for UI automation.

When implementing UI:

- Build with the project's existing xtool/SwiftPM workflow.
- Run relevant tests where supported.
- Check the result in the simulator or on the connected iPhone when available.
- For UI changes, verify layout, navigation behavior, Dynamic Type/accessibility basics, and regression of existing screens.
- Keep the Peek Hot Reload workflow working; do not modify its signing, proxy, or networking setup as part of unrelated app work.

Do not claim a build, test, or runtime check passed unless it was actually run.

## 13. Research and decisions

For unfamiliar or current APIs, use official Apple Developer Documentation and Swift.org first. Check availability against the iOS deployment target and current toolchain. Community examples can provide context but do not override official API contracts.

If a decision is uncertain:

- State what is known.
- Identify the missing requirement.
- Research current technical facts when possible.
- Record product decisions as open questions.
- Do not invent dependencies, patterns, or behavior to make an implementation look complete.

Update this document or `docs/PROJECT_CONTEXT.md` when a lasting project convention or product constraint changes.
