#if canImport(UIKit)
import RealityKit
import SwiftUI
import UIKit

@MainActor
struct HomeFloorPlanSceneView: UIViewRepresentable {
    let controller: HomeFloorPlanSceneController
    let aspectRatio: Float

    func makeUIView(context: Context) -> ARView {
        let view = ARView(
            frame: .zero,
            cameraMode: .nonAR,
            automaticallyConfigureSession: false
        )
        view.backgroundColor = UIColor(
            red: 0.02,
            green: 0.035,
            blue: 0.035,
            alpha: 1
        )

        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("-show-realitykit-stats") {
            view.debugOptions.insert(.showStatistics)
        }
        #endif

        controller.install(in: view)
        controller.updateViewport(aspectRatio: aspectRatio)
        context.coordinator.installGestures(on: view)
        return view
    }

    func updateUIView(_ uiView: ARView, context: Context) {
        controller.updateViewport(aspectRatio: aspectRatio)
    }

    static func dismantleUIView(_ uiView: ARView, coordinator: Coordinator) {
        coordinator.controller.stopAnimations()
    }

    func makeCoordinator() -> Coordinator {
        Coordinator(controller: controller)
    }

    @MainActor
    final class Coordinator: NSObject, UIGestureRecognizerDelegate {
        let controller: HomeFloorPlanSceneController

        init(controller: HomeFloorPlanSceneController) {
            self.controller = controller
        }

        func installGestures(on view: ARView) {
            let orbit = UIPanGestureRecognizer(
                target: self,
                action: #selector(handleOrbit(_:))
            )
            orbit.minimumNumberOfTouches = 1
            orbit.maximumNumberOfTouches = 1
            orbit.delegate = self
            view.addGestureRecognizer(orbit)

            let zoom = UIPinchGestureRecognizer(
                target: self,
                action: #selector(handleZoom(_:))
            )
            zoom.delegate = self
            view.addGestureRecognizer(zoom)

            let selection = UITapGestureRecognizer(
                target: self,
                action: #selector(handleSelection(_:))
            )
            selection.delegate = self
            view.addGestureRecognizer(selection)
        }

        func gestureRecognizer(
            _ gestureRecognizer: UIGestureRecognizer,
            shouldRecognizeSimultaneouslyWith otherGestureRecognizer: UIGestureRecognizer
        ) -> Bool {
            true
        }

        @objc
        private func handleOrbit(_ gesture: UIPanGestureRecognizer) {
            guard let view = gesture.view else { return }
            let translation = gesture.translation(in: view)

            controller.orbit(
                horizontal: Float(translation.x),
                vertical: Float(translation.y)
            )
            gesture.setTranslation(.zero, in: view)
        }

        @objc
        private func handleZoom(_ gesture: UIPinchGestureRecognizer) {
            controller.zoom(by: Float(gesture.scale))
            gesture.scale = 1
        }

        @objc
        private func handleSelection(_ gesture: UITapGestureRecognizer) {
            guard gesture.state == .ended,
                  let view = gesture.view as? ARView,
                  let entity = view.entity(at: gesture.location(in: view)) else {
                return
            }
            controller.selectRoom(named: entity.name)
        }
    }
}
#endif
